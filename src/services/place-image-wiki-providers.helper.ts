import {
    extractCanonicalMediaFilenameKey, extractEntityTokens, extractNativeEntityTokens,
    hasValidCoords, hasWrongCityContradiction, haversineDistanceMeters, isAcceptableRealPhotoUrl,
    MAX_GEO_FENCE_METERS, MAX_WIKI_ARTICLE_GEO_METERS, NON_PLACE_WIKIDATA_DESC_RE,
    normalizeEnglishDestination, normalizeImageText, scoreImageRelevance,
    type PlaceImageEntityProfile
} from '../common';
import { FAIL_FAST_TIMEOUT_MS } from '../core';
import { fetchWikimediaThrottled } from './wikimedia-rate-limiter.helper';
import {
    fetchWikimediaCategoryFiles, fetchWikimediaCommonsByTitle, fetchWikimediaCommonsByTitlesBatch,
    getPreferredThumbWidth, searchWikimediaCommons, WIKIDATA_API, type FetchLike
} from './place-image-commons.helper';

interface WikidataClaimsMap {
    // eslint-disable-next-line @typescript-eslint/naming-convention -- Wikidata property IDs
    P18?: Array<{ mainsnak?: { datavalue?: { value?: string } } }>;
    // eslint-disable-next-line @typescript-eslint/naming-convention -- Wikidata property IDs
    P373?: Array<{ mainsnak?: { datavalue?: { value?: string } } }>;
    // eslint-disable-next-line @typescript-eslint/naming-convention -- Wikidata property IDs
    P625?: Array<{ mainsnak?: { datavalue?: { value?: { latitude?: number; longitude?: number } } } }>;
}

function appendUniqueUrls(target: string[], seenCanon: Set<string>, urls: string[], maxCount: number): void {
    for (const u of urls) {
        const canon = extractCanonicalMediaFilenameKey(u);
        if (!canon || seenCanon.has(canon)) continue;
        seenCanon.add(canon);
        target.push(u);
        if (target.length >= maxCount) break;
    }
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
    const data = (await res.json()) as { claims?: WikidataClaimsMap };
    const fileNames = (data.claims?.P18 || [])
        .map(c => c.mainsnak?.datavalue?.value)
        .filter((v): v is string => Boolean(v))
        .slice(0, 4);
    if (fileNames.length === 0) return [];
    if (fileNames.length === 1) {
        return fetchWikimediaCommonsByTitle(fileNames[0], doFetch, signal, placeProfile);
    }
    return fetchWikimediaCommonsByTitlesBatch(fileNames, doFetch, signal, 4, placeProfile, !placeProfile);
}

export async function fetchWikidataCategoryAndGeo(
    wikidataId: string,
    doFetch: FetchLike,
    signal?: AbortSignal,
    placeProfile?: PlaceImageEntityProfile,
    maxCount = 5
): Promise<{ urls: string[]; isGeoRejected: boolean }> {
    const qid = wikidataId.trim().toUpperCase();
    if (!/^Q\d+$/.test(qid)) return { urls: [], isGeoRejected: false };
    const params = new URLSearchParams({ action: 'wbgetentities', ids: qid, props: 'claims', format: 'json', origin: '*' });
    const res = await fetchWikimediaThrottled(`${WIKIDATA_API}?${params.toString()}`, { signal }, FAIL_FAST_TIMEOUT_MS, doFetch);
    if (!res.ok) return { urls: [], isGeoRejected: false };
    const data = (await res.json()) as { entities?: Record<string, { claims?: WikidataClaimsMap }> };
    const claims = data.entities?.[qid]?.claims;
    if (!claims) return { urls: [], isGeoRejected: false };

    const geoVal = claims.P625?.[0]?.mainsnak?.datavalue?.value;
    if (placeProfile && hasValidCoords(placeProfile.lat, placeProfile.lng) && hasValidCoords(geoVal?.latitude, geoVal?.longitude)) {
        const dist = haversineDistanceMeters(placeProfile.lat!, placeProfile.lng!, geoVal!.latitude!, geoVal!.longitude!);
        if (dist > MAX_GEO_FENCE_METERS) return { urls: [], isGeoRejected: true };
    }

    const out: string[] = [];
    const seen = new Set<string>();
    const p373 = String(claims.P373?.[0]?.mainsnak?.datavalue?.value || '').trim();
    if (p373) {
        appendUniqueUrls(out, seen, await fetchWikimediaCategoryFiles(p373, doFetch, signal, maxCount, placeProfile), maxCount);
    }
    return { urls: out, isGeoRejected: false };
}

export async function searchWikidataEntityImages(
    query: string,
    placeProfile: PlaceImageEntityProfile,
    doFetch: FetchLike,
    signal?: AbortSignal,
    maxCount = 5,
    searchLang: 'en' | 'zh' = 'en'
): Promise<string[]> {
    const cleanQuery = String(query || '').trim();
    const entityTokens = extractEntityTokens(placeProfile);
    const nativeTokens = extractNativeEntityTokens(placeProfile);
    if (cleanQuery.length < 2 || (entityTokens.length === 0 && nativeTokens.length === 0)) return [];
    const params = new URLSearchParams({
        action: 'wbsearchentities', search: cleanQuery, language: searchLang, limit: '4', format: 'json', origin: '*'
    });
    const res = await fetchWikimediaThrottled(`${WIKIDATA_API}?${params.toString()}`, { signal }, FAIL_FAST_TIMEOUT_MS, doFetch);
    if (!res.ok) return [];
    const data = (await res.json()) as { search?: Array<{ id?: string; label?: string; description?: string }> };
    const destNorm = normalizeImageText(normalizeEnglishDestination(placeProfile.destination || ''));
    const scoredMatches = (data.search || []).filter(item => {
        if (!item.id || !/^Q\d+$/i.test(item.id)) return false;
        const desc = String(item.description || '');
        if (NON_PLACE_WIKIDATA_DESC_RE.test(desc)) return false;
        const rawBag = `${item.label || ''} ${desc}`;
        const bag = normalizeImageText(rawBag);
        const words = new Set(bag.split(/[^a-z0-9]+/).filter(Boolean));
        const spaced = ` ${[...words].join(' ')} `;
        if (hasWrongCityContradiction(spaced, placeProfile)) return false;
        if (nativeTokens.some(tok => rawBag.includes(tok))) return true;
        return entityTokens.some(tok => (tok.includes(' ') ? spaced.includes(` ${tok} `) : words.has(tok)));
    });
    const matched = (destNorm ? scoredMatches.find(m => normalizeImageText(`${m.label || ''} ${m.description || ''}`).includes(destNorm)) : undefined) || scoredMatches[0];
    if (!matched?.id) return [];

    const out: string[] = [];
    const seen = new Set<string>();
    const catGeo = await fetchWikidataCategoryAndGeo(matched.id, doFetch, signal, placeProfile, maxCount);
    if (catGeo.isGeoRejected) return [];
    appendUniqueUrls(out, seen, await fetchWikidataP18Image(matched.id, doFetch, signal, placeProfile), maxCount);
    appendUniqueUrls(out, seen, catGeo.urls, maxCount);
    if (out.length < maxCount) {
        const depicts = await searchWikimediaCommons(`haswbstatement:P180=${matched.id}`, doFetch, signal, maxCount, placeProfile);
        appendUniqueUrls(out, seen, depicts, maxCount);
    }
    return out.slice(0, maxCount);
}

export interface WikipediaPageImageParams {
    lang: 'en' | 'zh' | 'vi';
    titleOrQuery: string;
    isExactTitle: boolean;
    doFetch: FetchLike;
    signal?: AbortSignal;
    maxCount?: number;
    placeProfile?: PlaceImageEntityProfile;
}

export interface WikipediaPageDetailResult {
    urls: string[];
    matchedTitle?: string;
    wikibaseItem?: string;
}

interface WikiQueryPage {
    title?: string;
    thumbnail?: { source?: string; width?: number; height?: number };
    coordinates?: Array<{ lat?: number; lon?: number }>;
    pageprops?: { wikibase_item?: string };
}

export async function fetchWikipediaPageDetail({
    lang, titleOrQuery, isExactTitle, doFetch, signal, maxCount = 5, placeProfile
}: WikipediaPageImageParams): Promise<WikipediaPageDetailResult> {
    const thumbWidth = getPreferredThumbWidth();
    if (thumbWidth <= 0) return { urls: [] };
    const params = new URLSearchParams({
        action: 'query', format: 'json', origin: '*', redirects: '1',
        prop: 'pageimages|coordinates|pageprops', piprop: 'thumbnail',
        pithumbsize: String(thumbWidth), ppprop: 'wikibase_item'
    });
    if (isExactTitle) {
        params.set('titles', titleOrQuery);
    } else {
        params.set('generator', 'search');
        params.set('gsrlimit', '5');
        params.set('gsrsearch', titleOrQuery);
    }
    const res = await fetchWikimediaThrottled(`https://${lang}.wikipedia.org/w/api.php?${params.toString()}`, { signal }, FAIL_FAST_TIMEOUT_MS, doFetch);
    if (!res.ok) return { urls: [] };
    const data = (await res.json()) as { query?: { pages?: Record<string, WikiQueryPage> } };
    const urls: string[] = [];
    const seen = new Set<string>();
    let matchedTitle: string | undefined;
    let wikibaseItem: string | undefined;

    for (const p of Object.values(data.query?.pages || {})) {
        const title = p.title || '';
        const coord = p.coordinates?.[0];
        if (placeProfile && hasValidCoords(placeProfile.lat, placeProfile.lng) && hasValidCoords(coord?.lat, coord?.lon)) {
            const dist = haversineDistanceMeters(placeProfile.lat!, placeProfile.lng!, coord!.lat!, coord!.lon!);
            const limit = isExactTitle ? MAX_GEO_FENCE_METERS : MAX_WIKI_ARTICLE_GEO_METERS;
            if (dist > limit) continue;
        }
        const src = p.thumbnail?.source || '';
        if (!src) {
            if (!matchedTitle && title && (isExactTitle || (placeProfile && scoreImageRelevance({ url: 'https://upload.wikimedia.org/check.jpg', title }, placeProfile).isAccepted))) {
                matchedTitle = title;
                wikibaseItem = p.pageprops?.wikibase_item;
            }
            continue;
        }
        const canon = extractCanonicalMediaFilenameKey(src);
        if (!canon || seen.has(canon)) continue;
        const meta = { url: src, title, lat: coord?.lat, lng: coord?.lon, width: p.thumbnail?.width, height: p.thumbnail?.height };
        if (!isExactTitle && placeProfile) {
            if (!scoreImageRelevance(meta, placeProfile).isAccepted) continue;
        } else if (!isAcceptableRealPhotoUrl(src, title, meta)) {
            continue;
        }
        seen.add(canon);
        urls.push(src);
        if (!matchedTitle) {
            matchedTitle = title;
            wikibaseItem = p.pageprops?.wikibase_item;
        }
        if (urls.length >= maxCount) break;
    }
    return { urls, matchedTitle, wikibaseItem };
}

export async function fetchWikipediaPageImage(params: WikipediaPageImageParams): Promise<string[]> {
    return (await fetchWikipediaPageDetail(params)).urls;
}

export async function fetchWikipediaArticleGallery(
    lang: 'en' | 'zh' | 'vi',
    pageTitle: string,
    doFetch: FetchLike,
    signal?: AbortSignal,
    maxCount = 5,
    placeProfile?: PlaceImageEntityProfile
): Promise<string[]> {
    if (!pageTitle.trim()) return [];
    const params = new URLSearchParams({
        action: 'query', format: 'json', origin: '*', titles: pageTitle.trim(),
        prop: 'images', imlimit: '12'
    });
    const res = await fetchWikimediaThrottled(`https://${lang}.wikipedia.org/w/api.php?${params.toString()}`, { signal }, FAIL_FAST_TIMEOUT_MS, doFetch);
    if (!res.ok) return [];
    const data = (await res.json()) as { query?: { pages?: Record<string, { images?: Array<{ title?: string }> }> } };
    const files: string[] = [];
    for (const page of Object.values(data.query?.pages || {})) {
        for (const img of page.images || []) {
            const title = String(img.title || '').trim();
            if (title && isAcceptableRealPhotoUrl(`https://commons.wikimedia.org/${encodeURIComponent(title)}`, title)) {
                files.push(title);
            }
        }
    }
    if (files.length === 0) return [];
    return fetchWikimediaCommonsByTitlesBatch(files, doFetch, signal, maxCount, placeProfile, false);
}
