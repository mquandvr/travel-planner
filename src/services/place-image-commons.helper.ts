import {
    COMMONS_CIRRUS_EXCLUSION_FILTER, extractCanonicalMediaFilenameKey, hasValidCoords,
    hasWrongCityContradiction, hasWrongCountryOrForeignLanguageContradiction,
    haversineDistanceMeters, isAcceptableRealPhotoUrl, normalizeImageText, normalizeQueryString,
    resolvePreferredWikiThumbWidth, scoreImageRelevance,
    type PlaceImageEntityProfile, type WikimediaFileMeta
} from '../common';
import { FAIL_FAST_TIMEOUT_MS } from '../core';
import { loadUiPreferences } from '../core/ui/ui-preferences.store';
import { fetchWikimediaThrottled } from './wikimedia-rate-limiter.helper';

export { isAcceptableRealPhotoUrl, normalizeImageText as normalizeAscii };

export const WIKIMEDIA_API = 'https://commons.wikimedia.org/w/api.php';
export const WIKIDATA_API = 'https://www.wikidata.org/w/api.php';
const MAPILLARY_API = 'https://graph.mapillary.com/images';

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

interface WikimediaExtMetaEntry {
    value?: string;
}

interface WikimediaExtMetadata {
    // eslint-disable-next-line @typescript-eslint/naming-convention -- Wikimedia Commons API field names
    ImageDescription?: WikimediaExtMetaEntry;
    // eslint-disable-next-line @typescript-eslint/naming-convention -- Wikimedia Commons API field names
    ObjectName?: WikimediaExtMetaEntry;
    // eslint-disable-next-line @typescript-eslint/naming-convention -- Wikimedia Commons API field names
    Categories?: WikimediaExtMetaEntry;
    // eslint-disable-next-line @typescript-eslint/naming-convention -- Wikimedia Commons API field names
    GPSLatitude?: WikimediaExtMetaEntry;
    // eslint-disable-next-line @typescript-eslint/naming-convention -- Wikimedia Commons API field names
    GPSLongitude?: WikimediaExtMetaEntry;
}

export interface WikimediaPageInfo {
    title?: string;
    categories?: Array<{ title?: string }>;
    coordinates?: Array<{ lat?: number; lon?: number; dist?: number }>;
    imageinfo?: Array<{
        thumburl?: string;
        url?: string;
        mime?: string;
        width?: number;
        height?: number;
        extmetadata?: WikimediaExtMetadata;
    }>;
}

export function getPreferredThumbWidth(): number {
    return resolvePreferredWikiThumbWidth(loadUiPreferences().imageQuality);
}

function stripHtml(raw?: string): string {
    return String(raw || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function parseFiniteNum(raw: unknown): number | undefined {
    const n = Number(raw);
    return Number.isFinite(n) ? n : undefined;
}

function buildFileMeta(page: WikimediaPageInfo, fallbackTitle: string, isGeosearch = false, isFreeSearch = false): WikimediaFileMeta {
    const info = page.imageinfo?.[0];
    const url = info?.thumburl || info?.url || '';
    const title = page.title || fallbackTitle;
    const catSet = new Set<string>();
    for (const c of page.categories || []) {
        const clean = String(c.title || '').replace(/^Category:/i, '').trim();
        if (clean) catSet.add(clean);
    }
    const extCats = String(info?.extmetadata?.Categories?.value || '');
    if (extCats) {
        for (const c of extCats.split('|')) {
            const clean = c.trim();
            if (clean) catSet.add(clean);
        }
    }
    const caption = [
        stripHtml(info?.extmetadata?.ObjectName?.value),
        stripHtml(info?.extmetadata?.ImageDescription?.value)
    ].filter(Boolean).join(' ');
    const coord = page.coordinates?.[0];
    const lat = parseFiniteNum(coord?.lat ?? info?.extmetadata?.GPSLatitude?.value);
    const lng = parseFiniteNum(coord?.lon ?? info?.extmetadata?.GPSLongitude?.value);
    return {
        url, title, categories: [...catSet], caption, mime: info?.mime, lat, lng,
        width: parseFiniteNum(info?.width), height: parseFiniteNum(info?.height),
        distMeters: parseFiniteNum(coord?.dist), isGeosearch, isFreeSearch
    };
}

export function collectImageInfoUrls(
    pagesObj: Record<string, WikimediaPageInfo> | WikimediaPageInfo[] | undefined,
    fallbackTitle = '',
    maxCount = 5,
    placeProfile?: PlaceImageEntityProfile,
    opts: { isGeosearch?: boolean; relaxEntityMatch?: boolean; isFreeSearch?: boolean } = {}
): string[] {
    const ranked: Array<{ url: string; score: number; dist: number }> = [];
    const seenCanon = new Set<string>();
    for (const page of Object.values(pagesObj || {})) {
        const meta = buildFileMeta(page, fallbackTitle, Boolean(opts.isGeosearch), Boolean(opts.isFreeSearch));
        if (!meta.url) continue;
        const canonKey = extractCanonicalMediaFilenameKey(meta.url);
        if (!canonKey || seenCanon.has(canonKey)) continue;
        let dist = typeof meta.distMeters === 'number' ? meta.distMeters : Number.POSITIVE_INFINITY;
        if (placeProfile && hasValidCoords(placeProfile.lat, placeProfile.lng) && hasValidCoords(meta.lat, meta.lng)) {
            dist = haversineDistanceMeters(placeProfile.lat!, placeProfile.lng!, meta.lat!, meta.lng!);
            meta.distMeters = dist;
        }
        if (placeProfile && !opts.relaxEntityMatch) {
            const relevance = scoreImageRelevance(meta, placeProfile);
            if (!relevance.isAccepted) continue;
            seenCanon.add(canonKey);
            ranked.push({ url: meta.url, score: relevance.score, dist });
        } else {
            if (!isAcceptableRealPhotoUrl(meta.url, meta.title || '', meta)) continue;
            if (placeProfile && Number.isFinite(dist) && dist > (opts.isGeosearch ? 300 : 1200)) continue;
            const rawBag = [meta.title || '', meta.url, ...(meta.categories || []), meta.caption || ''].join(' ');
            const normWords = normalizeImageText(rawBag).split(/[^a-z0-9]+/).filter(Boolean);
            const spaced = ` ${normWords.join(' ')} `;
            if (placeProfile && (hasWrongCityContradiction(spaced, placeProfile) || hasWrongCountryOrForeignLanguageContradiction(rawBag, spaced, placeProfile))) continue;
            seenCanon.add(canonKey);
            ranked.push({ url: meta.url, score: 1, dist });
        }
    }
    ranked.sort((a, b) => (b.score - a.score) || (a.dist - b.dist));
    return ranked.slice(0, maxCount).map(r => r.url);
}

export async function fetchWikimediaCommonsByTitlesBatch(
    titles: string[], doFetch: FetchLike, signal?: AbortSignal,
    maxCount = 5, placeProfile?: PlaceImageEntityProfile, shouldRelaxEntityMatch = false
): Promise<string[]> {
    const thumbWidth = getPreferredThumbWidth();
    if (thumbWidth <= 0 || titles.length === 0) return [];
    const normalized = [...new Set(
        titles.map(t => normalizeQueryString(t)).filter(Boolean).map(t => (t.startsWith('File:') ? t : `File:${t}`))
    )].slice(0, 30);
    if (normalized.length === 0) return [];
    const params = new URLSearchParams({
        action: 'query', format: 'json', formatversion: '2', origin: '*', titles: normalized.join('|'),
        prop: 'imageinfo|coordinates|categories', iiprop: 'url|size|mime|extmetadata',
        iiextmetadatafilter: 'ImageDescription|ObjectName|Categories|GPSLatitude|GPSLongitude',
        cllimit: '10', iiurlwidth: String(thumbWidth)
    });
    const res = await fetchWikimediaThrottled(`${WIKIMEDIA_API}?${params.toString()}`, { signal }, FAIL_FAST_TIMEOUT_MS, doFetch);
    if (!res.ok) return [];
    const data = (await res.json()) as { query?: { pages?: Record<string, WikimediaPageInfo> | WikimediaPageInfo[] } };
    return collectImageInfoUrls(data.query?.pages, normalized[0], maxCount, placeProfile, { relaxEntityMatch: shouldRelaxEntityMatch });
}

export async function fetchWikimediaCommonsByTitle(
    title: string, doFetch: FetchLike, signal?: AbortSignal, placeProfile?: PlaceImageEntityProfile
): Promise<string[]> {
    return fetchWikimediaCommonsByTitlesBatch([title], doFetch, signal, 2, placeProfile, !placeProfile);
}

export async function fetchWikimediaCategoryFiles(
    categoryTitle: string, doFetch: FetchLike, signal?: AbortSignal,
    maxCount = 5, placeProfile?: PlaceImageEntityProfile
): Promise<string[]> {
    const cleanCat = normalizeQueryString(categoryTitle).replace(/^Category:/i, '').trim();
    if (!cleanCat) return [];
    const params = new URLSearchParams({
        action: 'query', format: 'json', formatversion: '2', origin: '*', list: 'categorymembers',
        cmtitle: `Category:${cleanCat}`, cmtype: 'file', cmlimit: '12'
    });
    const res = await fetchWikimediaThrottled(`${WIKIMEDIA_API}?${params.toString()}`, { signal }, FAIL_FAST_TIMEOUT_MS, doFetch);
    if (!res.ok) return [];
    const data = (await res.json()) as { query?: { categorymembers?: Array<{ title?: string }> } };
    const candidateFiles = (data.query?.categorymembers || [])
        .map(m => String(m.title || '').trim())
        .filter(t => t && isAcceptableRealPhotoUrl(`https://commons.wikimedia.org/${encodeURIComponent(t)}`, t));
    if (candidateFiles.length === 0) return [];
    return fetchWikimediaCommonsByTitlesBatch(candidateFiles, doFetch, signal, maxCount, placeProfile, true);
}

export async function geosearchWikimediaCommons(
    lat: number, lng: number, doFetch: FetchLike, signal?: AbortSignal,
    maxCount = 5, placeProfile?: PlaceImageEntityProfile, radiusMeters?: number
): Promise<string[]> {
    const thumbWidth = getPreferredThumbWidth();
    if (thumbWidth <= 0) return [];
    const defaultRadius = placeProfile?.category === 'play' ? 250 : 120;
    const clampedRadius = Math.max(50, Math.min(250, radiusMeters ?? defaultRadius));
    const params = new URLSearchParams({
        action: 'query', generator: 'geosearch', ggscoord: `${lat.toFixed(5)}|${lng.toFixed(5)}`,
        ggsradius: String(clampedRadius), ggsprimary: 'all', ggsnamespace: '6', ggslimit: '12',
        prop: 'imageinfo|coordinates|categories', codistancefrompoint: `${lat.toFixed(5)}|${lng.toFixed(5)}`,
        iiprop: 'url|size|mime|extmetadata',
        iiextmetadatafilter: 'ImageDescription|ObjectName|Categories|GPSLatitude|GPSLongitude',
        cllimit: '10', iiurlwidth: String(thumbWidth), format: 'json', formatversion: '2', origin: '*'
    });
    const res = await fetchWikimediaThrottled(`${WIKIMEDIA_API}?${params.toString()}`, { signal }, FAIL_FAST_TIMEOUT_MS, doFetch);
    if (!res.ok) return [];
    const data = (await res.json()) as { query?: { pages?: Record<string, WikimediaPageInfo> | WikimediaPageInfo[] } };
    return collectImageInfoUrls(data.query?.pages, '', maxCount, placeProfile, { isGeosearch: true });
}

export async function searchWikimediaCommons(
    searchTerm: string, doFetch: FetchLike, signal?: AbortSignal,
    maxCount = 5, placeProfile?: PlaceImageEntityProfile
): Promise<string[]> {
    const thumbWidth = getPreferredThumbWidth();
    const cleanTerm = normalizeQueryString(searchTerm);
    if (thumbWidth <= 0 || !cleanTerm) return [];
    const params = new URLSearchParams({
        action: 'query', format: 'json', formatversion: '2', origin: '*', generator: 'search',
        gsrnamespace: '6', gsrlimit: '12',
        gsrsearch: `${cleanTerm} ${COMMONS_CIRRUS_EXCLUSION_FILTER}`,
        prop: 'imageinfo|coordinates|categories', iiprop: 'url|size|mime|extmetadata',
        iiextmetadatafilter: 'ImageDescription|ObjectName|Categories|GPSLatitude|GPSLongitude',
        cllimit: '10', iiurlwidth: String(thumbWidth)
    });
    const res = await fetchWikimediaThrottled(`${WIKIMEDIA_API}?${params.toString()}`, { signal }, FAIL_FAST_TIMEOUT_MS, doFetch);
    if (!res.ok) return [];
    const data = (await res.json()) as { query?: { pages?: Record<string, WikimediaPageInfo> | WikimediaPageInfo[] } };
    return collectImageInfoUrls(data.query?.pages, '', maxCount, placeProfile, { isFreeSearch: true });
}

function angularGap(a: number, b: number): number {
    const diff = Math.abs(a - b) % 360;
    return diff > 180 ? 360 - diff : diff;
}

export async function fetchMapillaryStreetPhoto(
    lat: number, lng: number, token: string, doFetch: FetchLike, signal?: AbortSignal, maxCount = 5
): Promise<string[]> {
    if (!token) return [];
    const dLat = 80 / 111320;
    const dLng = 80 / Math.max(10000, 111320 * Math.cos((lat * Math.PI) / 180));
    const bbox = `${(lng - dLng).toFixed(6)},${(lat - dLat).toFixed(6)},${(lng + dLng).toFixed(6)},${(lat + dLat).toFixed(6)}`;
    const params = new URLSearchParams({
        fields: 'id,thumb_1024_url,compass_angle,geometry,is_pano',
        bbox, limit: '12', access_token: token
    });
    const res = await fetchWikimediaThrottled(`${MAPILLARY_API}?${params.toString()}`, { signal }, FAIL_FAST_TIMEOUT_MS, doFetch);
    if (!res.ok) return [];
    const data = (await res.json()) as {
        data?: Array<{ thumb_1024_url?: string; thumb_256_url?: string; compass_angle?: number; is_pano?: boolean }>;
    };
    const out: string[] = [];
    const seen = new Set<string>();
    const chosenAngles: number[] = [];
    for (const item of data.data || []) {
        if (item.is_pano === true) continue;
        const url = item.thumb_1024_url || item.thumb_256_url || '';
        const canon = extractCanonicalMediaFilenameKey(url);
        if (!isAcceptableRealPhotoUrl(url) || !canon || seen.has(canon)) continue;
        const angle = typeof item.compass_angle === 'number' && Number.isFinite(item.compass_angle) ? item.compass_angle : null;
        if (angle !== null && chosenAngles.some(prev => angularGap(prev, angle) < 40)) continue;
        seen.add(canon);
        if (angle !== null) chosenAngles.push(angle);
        out.push(url);
        if (out.length >= maxCount) break;
    }
    return out;
}
