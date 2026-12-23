import { resolvePreferredWikiThumbWidth } from '../common';
import { FAIL_FAST_TIMEOUT_MS, fetchWithFailFastTimeout } from '../core';
import { loadUiPreferences } from '../core/ui/ui-preferences.store';

function getPreferredThumbWidth(): number {
    return resolvePreferredWikiThumbWidth(loadUiPreferences().imageQuality);
}

const WIKIMEDIA_API = 'https://commons.wikimedia.org/w/api.php';
const WIKIDATA_API = 'https://www.wikidata.org/w/api.php';
const MAPILLARY_API = 'https://graph.mapillary.com/images';

const BAD_EXT_RE = /\.(svg|pdf|tif|tiff|ogg|ogv|webm|djvu|xcf|mid|midi|wav|mp3)(\?.*)?$/i;
const BAD_PHOTO_NAME_RE = /(^|[\s/_.-])(map|locator|diagram|logo|flag|coat[_ ]of[_ ]arms|icon|blank|blueprint|chart|schematic|route[_ ]map|symbol|emblem|seal|banner|wordmark)([\s/_.-]|$)/i;
const BAD_PERSONAL_OR_IRRELEVANT_RE = /(^|[\s/_.-])(portrait|selfie|person|people|man|woman|men|women|boy|girl|child|children|baby|family|wedding|bride|groom|face|headshot|avatar|profile|student|teacher|singer|actor|actress|politician|president|minister|mayor|speaker|author|artist|smiling|posing|group[_ ]photo|team[_ ]photo|crowd|audience|attendee|participant|visitor|opening|ceremony|conference|seminar|workshop|meeting|speech|interview|award|graduation|protest|rally|parade|propaganda|communist|poster|billboard|ubnd|uy[_ ]ban|committee|headquarters|police|army|military|soldier|grave|cemetery|funeral|hospital|clinic|classroom|exam|election|newspaper|magazine|book[_ ]cover|screenshot|ticket|receipt|stamp|coin|banknote|passport|license|specimen|herbarium|insect|larva|moth|beetle|spider|snail|shell|fossil|skeleton|microscope|x-ray|maker[_ ]innovation|innovation[_ ]space|nha[_ ]may|loc[_ ]dau|refinery|factory|industrial)([\s/_.-]|$)/i;
const INATURALIST_SPECIMEN_RE = /_\d{7,}\.(jpe?g|png)$/i;

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export function normalizeAscii(text: string): string {
    return String(text || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[đĐ]/g, 'd')
        .toLowerCase();
}

export function isAcceptableRealPhotoUrl(url: string, title = ''): boolean {
    const clean = String(url || '').trim();
    if (!/^https?:\/\/.+/i.test(clean)) return false;
    if (BAD_EXT_RE.test(clean) || BAD_EXT_RE.test(title)) return false;
    let decoded = clean;
    try { decoded = decodeURIComponent(clean); } catch { /* keep raw */ }
    const filePart = decoded.split('/').pop() || '';
    const normFile = normalizeAscii(filePart);
    const normTitle = normalizeAscii(title);
    if (BAD_PHOTO_NAME_RE.test(normFile) || BAD_PHOTO_NAME_RE.test(normTitle)) return false;
    if (BAD_PERSONAL_OR_IRRELEVANT_RE.test(normFile) || BAD_PERSONAL_OR_IRRELEVANT_RE.test(normTitle)) return false;
    if (INATURALIST_SPECIMEN_RE.test(filePart) || INATURALIST_SPECIMEN_RE.test(title)) return false;
    return true;
}

function scoreTitleRelevance(candidateUrl: string, title: string, relevanceTokens?: string[]): number {
    if (!relevanceTokens || relevanceTokens.length === 0) return 1;
    let decoded = candidateUrl;
    try { decoded = decodeURIComponent(candidateUrl); } catch { /* keep raw */ }
    const norm = normalizeAscii(`${title} ${decoded.split('/').pop() || ''}`);
    const words = new Set(norm.split(/[^a-z0-9]+/).filter(Boolean));
    const spaced = ` ${norm.replace(/[^a-z0-9]+/g, ' ').trim()} `;
    let score = 0;
    for (const token of relevanceTokens) {
        const clean = token.replace(/[^a-z0-9]+/g, ' ').trim();
        if (clean.length < 2) continue;
        if (clean.includes(' ')) {
            if (spaced.includes(` ${clean} `)) score += 2;
        } else if (words.has(clean)) {
            score++;
        }
    }
    return score;
}

function collectImageInfoUrls(
    pagesObj: Record<string, { title?: string; imageinfo?: Array<{ thumburl?: string; url?: string }> }> | undefined,
    fallbackTitle = '',
    maxCount = 6,
    relevanceTokens?: string[]
): string[] {
    const ranked: Array<{ url: string; score: number }> = [];
    const seen = new Set<string>();
    const shouldRequireMatch = Array.isArray(relevanceTokens) && relevanceTokens.length > 0;
    for (const p of Object.values(pagesObj || {})) {
        const candidate = p.imageinfo?.[0]?.thumburl || p.imageinfo?.[0]?.url || '';
        const title = p.title || fallbackTitle;
        if (!isAcceptableRealPhotoUrl(candidate, title) || seen.has(candidate)) continue;
        const score = scoreTitleRelevance(candidate, title, relevanceTokens);
        if (shouldRequireMatch && score === 0) continue;
        seen.add(candidate);
        ranked.push({ url: candidate, score });
    }
    ranked.sort((a, b) => b.score - a.score);
    return ranked.slice(0, maxCount).map(r => r.url);
}

export async function fetchWikimediaCommonsByTitle(title: string, doFetch: FetchLike, signal?: AbortSignal): Promise<string[]> {
    const thumbWidth = getPreferredThumbWidth();
    if (thumbWidth <= 0) return [];
    const normalized = title.trim().startsWith('File:') ? title.trim() : `File:${title.trim()}`;
    const params = new URLSearchParams({ action: 'query', format: 'json', origin: '*', titles: normalized, prop: 'imageinfo', iiprop: 'url', iiurlwidth: String(thumbWidth) });
    const res = await fetchWithFailFastTimeout(`${WIKIMEDIA_API}?${params.toString()}`, { signal }, FAIL_FAST_TIMEOUT_MS, doFetch);
    if (!res.ok) return [];
    const data = (await res.json()) as { query?: { pages?: Record<string, { title?: string; imageinfo?: Array<{ thumburl?: string; url?: string }> }> } };
    return collectImageInfoUrls(data.query?.pages, normalized, 2);
}

export async function fetchWikidataP18Image(
    wikidataId: string,
    doFetch: FetchLike,
    signal?: AbortSignal
): Promise<string[]> {
    const qid = wikidataId.trim().toUpperCase();
    if (!/^Q\d+$/.test(qid)) return [];
    const params = new URLSearchParams({
        action: 'wbgetclaims',
        entity: qid,
        property: 'P18',
        format: 'json',
        origin: '*'
    });
    const res = await fetchWithFailFastTimeout(
        `${WIKIDATA_API}?${params.toString()}`,
        { signal },
        FAIL_FAST_TIMEOUT_MS,
        doFetch
    );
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
        const urls = await fetchWikimediaCommonsByTitle(fileName, doFetch, signal);
        for (const u of urls) {
            if (!out.includes(u)) out.push(u);
        }
    }
    return out;
}

export async function geosearchWikimediaCommons(
    lat: number, lng: number, doFetch: FetchLike, signal?: AbortSignal, maxCount = 5, relevanceTokens?: string[]
): Promise<string[]> {
    const thumbWidth = getPreferredThumbWidth();
    if (thumbWidth <= 0) return [];
    const params = new URLSearchParams({ action: 'query', generator: 'geosearch', ggscoord: `${lat.toFixed(5)}|${lng.toFixed(5)}`, ggsradius: '250', ggsnamespace: '6', ggslimit: '10', prop: 'imageinfo', iiprop: 'url', iiurlwidth: String(thumbWidth), format: 'json', origin: '*' });
    const res = await fetchWithFailFastTimeout(`${WIKIMEDIA_API}?${params.toString()}`, { signal }, FAIL_FAST_TIMEOUT_MS, doFetch);
    if (!res.ok) return [];
    const data = (await res.json()) as { query?: { pages?: Record<string, { title?: string; imageinfo?: Array<{ thumburl?: string; url?: string }> }> } };
    return collectImageInfoUrls(data.query?.pages, '', maxCount, relevanceTokens);
}

export async function searchWikimediaCommons(
    searchTerm: string, doFetch: FetchLike, signal?: AbortSignal, maxCount = 6, relevanceTokens?: string[]
): Promise<string[]> {
    const thumbWidth = getPreferredThumbWidth();
    if (thumbWidth <= 0) return [];
    const params = new URLSearchParams({ action: 'query', format: 'json', origin: '*', generator: 'search', gsrnamespace: '6', gsrlimit: '12', gsrsearch: searchTerm, prop: 'imageinfo', iiprop: 'url', iiurlwidth: String(thumbWidth) });
    const res = await fetchWithFailFastTimeout(`${WIKIMEDIA_API}?${params.toString()}`, { signal }, FAIL_FAST_TIMEOUT_MS, doFetch);
    if (!res.ok) return [];
    const data = (await res.json()) as { query?: { pages?: Record<string, { title?: string; imageinfo?: Array<{ thumburl?: string; url?: string }> }> } };
    return collectImageInfoUrls(data.query?.pages, '', maxCount, relevanceTokens);
}

export interface WikipediaPageImageParams {
    lang: 'en' | 'vi';
    titleOrQuery: string;
    isExactTitle: boolean;
    doFetch: FetchLike;
    signal?: AbortSignal;
    maxCount?: number;
    relevanceTokens?: string[];
}

export async function fetchWikipediaPageImage({
    lang, titleOrQuery, isExactTitle, doFetch, signal, maxCount = 4, relevanceTokens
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
    const res = await fetchWithFailFastTimeout(
        `https://${lang}.wikipedia.org/w/api.php?${params.toString()}`,
        { signal },
        FAIL_FAST_TIMEOUT_MS,
        doFetch
    );
    if (!res.ok) return [];
    const data = (await res.json()) as {
        query?: { pages?: Record<string, { title?: string; thumbnail?: { source?: string } }> };
    };
    const out: string[] = [];
    const seen = new Set<string>();
    const shouldRequireMatch = !isExactTitle && Array.isArray(relevanceTokens) && relevanceTokens.length > 0;
    for (const p of Object.values(data.query?.pages || {})) {
        const src = p.thumbnail?.source || '';
        const title = p.title || '';
        if (!isAcceptableRealPhotoUrl(src, title) || seen.has(src)) continue;
        if (shouldRequireMatch && scoreTitleRelevance(src, title, relevanceTokens) === 0) continue;
        seen.add(src);
        out.push(src);
        if (out.length >= maxCount) break;
    }
    return out;
}

export async function fetchMapillaryStreetPhoto(
    lat: number,
    lng: number,
    token: string,
    doFetch: FetchLike,
    signal?: AbortSignal,
    maxCount = 4
): Promise<string[]> {
    if (!token) return [];
    const dLat = 50 / 111320;
    const dLng = 50 / Math.max(10000, 111320 * Math.cos((lat * Math.PI) / 180));
    const bbox = `${(lng - dLng).toFixed(6)},${(lat - dLat).toFixed(6)},${(lng + dLng).toFixed(6)},${(lat + dLat).toFixed(6)}`;
    const params = new URLSearchParams({
        fields: 'id,thumb_1024_url,thumb_256_url',
        bbox,
        limit: '6',
        access_token: token
    });
    const res = await fetchWithFailFastTimeout(
        `${MAPILLARY_API}?${params.toString()}`,
        { signal },
        FAIL_FAST_TIMEOUT_MS,
        doFetch
    );
    if (!res.ok) return [];
    const data = (await res.json()) as {
        data?: Array<{ thumb_1024_url?: string; thumb_256_url?: string }>;
    };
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
