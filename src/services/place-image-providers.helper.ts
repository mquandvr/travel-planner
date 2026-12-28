import {
    extractEntityTokens, isAcceptableRealPhotoUrl, normalizeImageText,
    resolvePreferredWikiThumbWidth, scoreImageRelevance,
    type PlaceImageEntityProfile, type WikimediaFileMeta
} from '../common';
import { FAIL_FAST_TIMEOUT_MS } from '../core';
import { loadUiPreferences } from '../core/ui/ui-preferences.store';
import { fetchWikimediaThrottled } from './wikimedia-rate-limiter.helper';

export { isAcceptableRealPhotoUrl, normalizeImageText as normalizeAscii };

function getPreferredThumbWidth(): number {
    return resolvePreferredWikiThumbWidth(loadUiPreferences().imageQuality);
}

const WIKIMEDIA_API = 'https://commons.wikimedia.org/w/api.php';
const WIKIDATA_API = 'https://www.wikidata.org/w/api.php';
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
}

interface WikimediaPageInfo {
    title?: string;
    categories?: Array<{ title?: string }>;
    imageinfo?: Array<{
        thumburl?: string;
        url?: string;
        extmetadata?: WikimediaExtMetadata;
    }>;
}

function stripHtml(raw?: string): string {
    return String(raw || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function buildFileMeta(page: WikimediaPageInfo, fallbackTitle: string): WikimediaFileMeta {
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
    return { url, title, categories: [...catSet], caption };
}

function collectImageInfoUrls(
    pagesObj: Record<string, WikimediaPageInfo> | undefined,
    fallbackTitle = '',
    maxCount = 6,
    placeProfile?: PlaceImageEntityProfile
): string[] {
    const ranked: Array<{ url: string; score: number }> = [];
    const seen = new Set<string>();
    for (const page of Object.values(pagesObj || {})) {
        const meta = buildFileMeta(page, fallbackTitle);
        if (!meta.url || seen.has(meta.url)) continue;
        if (placeProfile) {
            const relevance = scoreImageRelevance(meta, placeProfile);
            if (!relevance.isAccepted) continue;
            seen.add(meta.url);
            ranked.push({ url: meta.url, score: relevance.score });
        } else {
            if (!isAcceptableRealPhotoUrl(meta.url, meta.title || '')) continue;
            seen.add(meta.url);
            ranked.push({ url: meta.url, score: 1 });
        }
    }
    ranked.sort((a, b) => b.score - a.score);
    return ranked.slice(0, maxCount).map(r => r.url);
}

export async function fetchWikimediaCommonsByTitle(
    title: string,
    doFetch: FetchLike,
    signal?: AbortSignal,
    placeProfile?: PlaceImageEntityProfile
): Promise<string[]> {
    const thumbWidth = getPreferredThumbWidth();
    if (thumbWidth <= 0) return [];
    const normalized = title.trim().startsWith('File:') ? title.trim() : `File:${title.trim()}`;
    const params = new URLSearchParams({
        action: 'query', format: 'json', origin: '*', titles: normalized,
        prop: 'imageinfo|categories', iiprop: 'url|extmetadata',
        iiextmetadatafilter: 'ImageDescription|ObjectName|Categories', cllimit: '10',
        iiurlwidth: String(thumbWidth)
    });
    const res = await fetchWikimediaThrottled(`${WIKIMEDIA_API}?${params.toString()}`, { signal }, FAIL_FAST_TIMEOUT_MS, doFetch);
    if (!res.ok) return [];
    const data = (await res.json()) as { query?: { pages?: Record<string, WikimediaPageInfo> } };
    return collectImageInfoUrls(data.query?.pages, normalized, 2, placeProfile);
}

export async function fetchWikidataP18Image(
    wikidataId: string,
    doFetch: FetchLike,
    signal?: AbortSignal,
    placeProfile?: PlaceImageEntityProfile
): Promise<string[]> {
    const qid = wikidataId.trim().toUpperCase();
    if (!/^Q\d+$/.test(qid)) return [];
    const params = new URLSearchParams({ action: 'wbgetclaims', entity: qid, property: 'P18', format: 'json', origin: '*' });
    const res = await fetchWikimediaThrottled(`${WIKIDATA_API}?${params.toString()}`, { signal }, FAIL_FAST_TIMEOUT_MS, doFetch);
    if (!res.ok) return [];
    const data = (await res.json()) as {
        // eslint-disable-next-line @typescript-eslint/naming-convention -- Wikidata API property ID
        claims?: { P18?: Array<{ mainsnak?: { datavalue?: { value?: string } } }> };
    };
    const fileNames = (data.claims?.P18 || [])
        .map(c => c.mainsnak?.datavalue?.value)
        .filter((v): v is string => Boolean(v))
        .slice(0, 3);
    const out: string[] = [];
    for (const fileName of fileNames) {
        const urls = await fetchWikimediaCommonsByTitle(fileName, doFetch, signal, placeProfile);
        for (const u of urls) {
            if (!out.includes(u)) out.push(u);
        }
    }
    return out;
}

export async function searchWikidataEntityImages(
    query: string,
    placeProfile: PlaceImageEntityProfile,
    doFetch: FetchLike,
    signal?: AbortSignal,
    maxCount = 4
): Promise<string[]> {
    const cleanQuery = String(query || '').trim();
    const entityTokens = extractEntityTokens(placeProfile);
    if (cleanQuery.length < 3 || entityTokens.length === 0) return [];
    const params = new URLSearchParams({ action: 'wbsearchentities', search: cleanQuery, language: 'en', limit: '4', format: 'json', origin: '*' });
    const res = await fetchWikimediaThrottled(`${WIKIDATA_API}?${params.toString()}`, { signal }, FAIL_FAST_TIMEOUT_MS, doFetch);
    if (!res.ok) return [];
    const data = (await res.json()) as { search?: Array<{ id?: string; label?: string; description?: string }> };
    const matched = (data.search || []).find(item => {
        if (!item.id || !/^Q\d+$/i.test(item.id)) return false;
        const bag = normalizeImageText(`${item.label || ''} ${item.description || ''}`);
        const words = new Set(bag.split(/[^a-z0-9]+/).filter(Boolean));
        const spaced = ` ${[...words].join(' ')} `;
        return entityTokens.some(tok => (tok.includes(' ') ? spaced.includes(` ${tok} `) : words.has(tok)));
    });
    if (!matched?.id) return [];
    const out = await fetchWikidataP18Image(matched.id, doFetch, signal, placeProfile);
    if (out.length < maxCount) {
        const depictsUrls = await searchWikimediaCommons(`haswbstatement:P180=${matched.id}`, doFetch, signal, maxCount, placeProfile);
        for (const u of depictsUrls) {
            if (!out.includes(u)) out.push(u);
            if (out.length >= maxCount) break;
        }
    }
    return out.slice(0, maxCount);
}

export async function geosearchWikimediaCommons(
    lat: number, lng: number, doFetch: FetchLike, signal?: AbortSignal, maxCount = 5, placeProfile?: PlaceImageEntityProfile
): Promise<string[]> {
    const thumbWidth = getPreferredThumbWidth();
    if (thumbWidth <= 0) return [];
    const params = new URLSearchParams({
        action: 'query', generator: 'geosearch', ggscoord: `${lat.toFixed(5)}|${lng.toFixed(5)}`,
        ggsradius: '250', ggsnamespace: '6', ggslimit: '10',
        prop: 'imageinfo|categories', iiprop: 'url|extmetadata',
        iiextmetadatafilter: 'ImageDescription|ObjectName|Categories', cllimit: '10',
        iiurlwidth: String(thumbWidth), format: 'json', origin: '*'
    });
    const res = await fetchWikimediaThrottled(`${WIKIMEDIA_API}?${params.toString()}`, { signal }, FAIL_FAST_TIMEOUT_MS, doFetch);
    if (!res.ok) return [];
    const data = (await res.json()) as { query?: { pages?: Record<string, WikimediaPageInfo> } };
    return collectImageInfoUrls(data.query?.pages, '', maxCount, placeProfile);
}

export async function searchWikimediaCommons(
    searchTerm: string, doFetch: FetchLike, signal?: AbortSignal, maxCount = 6, placeProfile?: PlaceImageEntityProfile
): Promise<string[]> {
    const thumbWidth = getPreferredThumbWidth();
    if (thumbWidth <= 0) return [];
    const params = new URLSearchParams({
        action: 'query', format: 'json', origin: '*', generator: 'search', gsrnamespace: '6', gsrlimit: '12',
        gsrsearch: searchTerm, prop: 'imageinfo|categories', iiprop: 'url|extmetadata',
        iiextmetadatafilter: 'ImageDescription|ObjectName|Categories', cllimit: '10', iiurlwidth: String(thumbWidth)
    });
    const res = await fetchWikimediaThrottled(`${WIKIMEDIA_API}?${params.toString()}`, { signal }, FAIL_FAST_TIMEOUT_MS, doFetch);
    if (!res.ok) return [];
    const data = (await res.json()) as { query?: { pages?: Record<string, WikimediaPageInfo> } };
    return collectImageInfoUrls(data.query?.pages, '', maxCount, placeProfile);
}

export interface WikipediaPageImageParams {
    lang: 'en' | 'vi';
    titleOrQuery: string;
    isExactTitle: boolean;
    doFetch: FetchLike;
    signal?: AbortSignal;
    maxCount?: number;
    placeProfile?: PlaceImageEntityProfile;
}

export async function fetchWikipediaPageImage({
    lang, titleOrQuery, isExactTitle, doFetch, signal, maxCount = 4, placeProfile
}: WikipediaPageImageParams): Promise<string[]> {
    const thumbWidth = getPreferredThumbWidth();
    if (thumbWidth <= 0) return [];
    const params = new URLSearchParams({ action: 'query', format: 'json', origin: '*', prop: 'pageimages', piprop: 'thumbnail', pithumbsize: String(thumbWidth) });
    if (isExactTitle) {
        params.set('titles', titleOrQuery);
    } else {
        params.set('generator', 'search');
        params.set('gsrlimit', '6');
        params.set('gsrsearch', titleOrQuery);
    }
    const res = await fetchWikimediaThrottled(`https://${lang}.wikipedia.org/w/api.php?${params.toString()}`, { signal }, FAIL_FAST_TIMEOUT_MS, doFetch);
    if (!res.ok) return [];
    const data = (await res.json()) as { query?: { pages?: Record<string, { title?: string; thumbnail?: { source?: string } }> } };
    const out: string[] = [];
    const seen = new Set<string>();
    for (const p of Object.values(data.query?.pages || {})) {
        const src = p.thumbnail?.source || '';
        const title = p.title || '';
        if (!src || seen.has(src)) continue;
        if (!isExactTitle && placeProfile) {
            if (!scoreImageRelevance({ url: src, title }, placeProfile).isAccepted) continue;
        } else if (!isAcceptableRealPhotoUrl(src, title)) {
            continue;
        }
        seen.add(src);
        out.push(src);
        if (out.length >= maxCount) break;
    }
    return out;
}

export async function fetchMapillaryStreetPhoto(
    lat: number, lng: number, token: string, doFetch: FetchLike, signal?: AbortSignal, maxCount = 4
): Promise<string[]> {
    if (!token) return [];
    const dLat = 50 / 111320;
    const dLng = 50 / Math.max(10000, 111320 * Math.cos((lat * Math.PI) / 180));
    const bbox = `${(lng - dLng).toFixed(6)},${(lat - dLat).toFixed(6)},${(lng + dLng).toFixed(6)},${(lat + dLat).toFixed(6)}`;
    const params = new URLSearchParams({ fields: 'id,thumb_1024_url,thumb_256_url', bbox, limit: '6', access_token: token });
    const res = await fetchWikimediaThrottled(`${MAPILLARY_API}?${params.toString()}`, { signal }, FAIL_FAST_TIMEOUT_MS, doFetch);
    if (!res.ok) return [];
    const data = (await res.json()) as { data?: Array<{ thumb_1024_url?: string; thumb_256_url?: string }> };
    const out: string[] = [];
    const seen = new Set<string>();
    for (const item of data.data || []) {
        const url = item.thumb_1024_url || item.thumb_256_url || '';
        if (!isAcceptableRealPhotoUrl(url) || seen.has(url)) continue;
        seen.add(url);
        out.push(url);
        if (out.length >= maxCount) break;
    }
    return out;
}

export { fetchWikipediaPageImagesBatch } from './wikimedia-batch-images.helper';
