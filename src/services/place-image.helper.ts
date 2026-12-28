import {
    extractFoodSearchKeyword, isAcceptableRealPhotoUrl, isContradictingImageUrlForPlace,
    scoreImageRelevance, type ImageRelevanceScore, type PlaceImageEntityProfile, type WikimediaFileMeta
} from '../common';
import type { PlaceCategory, TripPlace } from '../core';
import { isOfflineOrDataSaverMode } from '../core';
import {
    buildPlaceImageCacheKey, clearPlaceImageCache as clearPlaceImageCacheStore, findCachedPlaceImageUrlSync,
    readPlaceImageCache, stableHash, writePlaceImageCache, type PlaceImageSource
} from './place-image-cache.helper';
import {
    fetchMapillaryStreetPhoto, fetchWikidataP18Image, fetchWikimediaCommonsByTitle, fetchWikipediaPageImage,
    geosearchWikimediaCommons, searchWikidataEntityImages, searchWikimediaCommons, type FetchLike
} from './place-image-providers.helper';
import {
    batchPreResolveWikipediaImages as batchPreResolveWiki,
    cleanPrimaryName,
    isGenericDestinationQuery
} from './wikimedia-batch-images.helper';

export type { ImageRelevanceScore, PlaceImageEntityProfile, PlaceImageSource, WikimediaFileMeta };
export {
    buildPlaceImageCacheKey, cleanPrimaryName, extractFoodSearchKeyword,
    findCachedPlaceImageUrlSync, isAcceptableRealPhotoUrl,
    isContradictingImageUrlForPlace, isGenericDestinationQuery, scoreImageRelevance, stableHash
};

export const TARGET_GALLERY_PHOTOS = 4;

export interface PlaceImageQuery extends PlaceImageEntityProfile {
    category?: PlaceCategory | 'restaurant' | 'cafe' | 'street_food';
    lat?: number;
    lng?: number;
}

export interface PlaceImageResolution {
    url: string;
    urls: string[];
    source: PlaceImageSource;
    isCached: boolean;
}

export interface PlaceImageResolveOptions {
    fetchFn?: FetchLike;
    signal?: AbortSignal;
    nowFn?: () => number;
    mapillaryToken?: string;
    targetCount?: number;
    concurrency?: number;
    onItemResolved?: (place: TripPlace, resolution: PlaceImageResolution) => void;
    onItemExhausted?: (place: TripPlace) => void;
}

const negativeImageCache = new Set<string>();

export function clearPlaceImageCache(): void {
    negativeImageCache.clear();
    clearPlaceImageCacheStore();
}

export async function batchPreResolveWikipediaImages(
    items: PlaceImageQuery[],
    destination: string,
    opts: PlaceImageResolveOptions = {}
): Promise<Map<string, string[]>> {
    return batchPreResolveWiki(items, destination, {
        fetchFn: opts.fetchFn,
        signal: opts.signal,
        nowFn: opts.nowFn,
        negativeCache: negativeImageCache
    });
}

function resolveMapillaryToken(explicit?: string): string {
    if (explicit && explicit.trim()) return explicit.trim();
    if (typeof __TP_MAPILLARY_TOKEN__ !== 'undefined' && __TP_MAPILLARY_TOKEN__) return String(__TP_MAPILLARY_TOKEN__).trim();
    if (typeof localStorage !== 'undefined') {
        try { return String(localStorage.getItem('tp_mapillary_token') || '').trim(); } catch { return ''; }
    }
    return '';
}

const inFlightPlaceImages = new Map<string, Promise<PlaceImageResolution | null>>();

export async function resolvePlaceRealImage(input: PlaceImageQuery, opts: PlaceImageResolveOptions = {}): Promise<PlaceImageResolution | null> {
    const now = (opts.nowFn || (() => Date.now()))();
    const targetCount = Math.max(1, Math.min(8, opts.targetCount ?? TARGET_GALLERY_PHOTOS));
    const tags = input.osmTags || {};
    const cacheKey = buildPlaceImageCacheKey({
        category: input.category,
        name: input.name,
        destination: input.destination,
        lat: input.lat,
        lng: input.lng,
        osmTags: tags
    });
    const cached = await readPlaceImageCache(cacheKey, now);
    if (cached) {
        const cachedUrls = (Array.isArray(cached.urls) && cached.urls.length > 0 ? cached.urls : [cached.url])
            .filter(u => isAcceptableRealPhotoUrl(u) && !isContradictingImageUrlForPlace(u, input));
        if (cachedUrls.length > 0) return { url: cachedUrls[0], urls: cachedUrls, source: cached.source, isCached: true };
    }
    if (targetCount === 1 && !opts.fetchFn && negativeImageCache.has(cacheKey)) {
        return null;
    }
    const shouldUseInFlight = !opts.fetchFn && !opts.signal;
    if (shouldUseInFlight) {
        const pending = inFlightPlaceImages.get(cacheKey);
        if (pending) return pending;
    }
    const work = runPlaceImageResolution({ input, opts, cacheKey, now, targetCount, tags });
    if (!shouldUseInFlight) return work;
    inFlightPlaceImages.set(cacheKey, work);
    try { return await work; } finally { inFlightPlaceImages.delete(cacheKey); }
}

interface PlaceImageResolutionContext {
    input: PlaceImageQuery;
    opts: PlaceImageResolveOptions;
    cacheKey: string;
    now: number;
    targetCount: number;
    tags: Record<string, string>;
}

async function runPlaceImageResolution({ input, opts, cacheKey, now, targetCount, tags }: PlaceImageResolutionContext): Promise<PlaceImageResolution | null> {
    const collected: string[] = [];
    const seen = new Set<string>();
    let primarySource: PlaceImageSource | null = null;
    const addUrls = (list: string[], src: PlaceImageSource) => {
        for (const u of list) {
            if (!isAcceptableRealPhotoUrl(u) || isContradictingImageUrlForPlace(u, input) || seen.has(u)) continue;
            seen.add(u);
            collected.push(u);
            if (!primarySource) primarySource = src;
            if (collected.length >= targetCount) break;
        }
    };
    const needMore = () => collected.length < targetCount;

    const rawDirectImg = String(tags.image || '').trim();
    if (isAcceptableRealPhotoUrl(rawDirectImg) && !isContradictingImageUrlForPlace(rawDirectImg, input)) {
        addUrls([rawDirectImg], 'osm-tag');
    }

    if (isOfflineOrDataSaverMode()) {
        if (collected.length > 0 && primarySource) {
            writePlaceImageCache(cacheKey, { ts: now, url: collected[0], urls: collected, source: primarySource });
            return { url: collected[0], urls: collected, source: primarySource, isCached: false };
        }
        return null;
    }

    const doFetch = opts.fetchFn || ((u: string, init?: RequestInit) => fetch(u, init));
    const isFood = input.category === 'food' || input.category === 'restaurant' || input.category === 'cafe' || input.category === 'street_food';
    const primaryName = cleanPrimaryName(input.name);
    const isGeneric = isGenericDestinationQuery(primaryName, input.destination);
    const searchQuery = isGeneric ? '' : [primaryName, input.destination].filter(Boolean).join(' ').trim();
    const hasCoords = typeof input.lat === 'number' && typeof input.lng === 'number'
        && Number.isFinite(input.lat) && Number.isFinite(input.lng)
        && (Math.abs(input.lat) > 0.001 || Math.abs(input.lng) > 0.001);
    let hasError = false;

    try {
        // Tier 1: Direct OSM tags (image, wikimedia_commons, wikipedia, wikidata P18)
        if (needMore() && rawDirectImg && /^File:/i.test(rawDirectImg)) {
            addUrls(await fetchWikimediaCommonsByTitle(rawDirectImg, doFetch, opts.signal), 'osm-tag');
        }
        const commonsTag = String(tags.wikimedia_commons || '').trim();
        if (needMore() && commonsTag) {
            const urls = commonsTag.startsWith('Category:')
                ? await searchWikimediaCommons(`incategory:"${commonsTag.slice(9).trim()}"`, doFetch, opts.signal, targetCount, input)
                : await fetchWikimediaCommonsByTitle(commonsTag, doFetch, opts.signal);
            addUrls(urls, 'osm-tag');
        }
        const wikiTag = String(tags.wikipedia || '').trim();
        if (needMore() && wikiTag) {
            const sep = wikiTag.indexOf(':');
            const wikiLang = sep > 0 && wikiTag.slice(0, sep).toLowerCase() === 'vi' ? 'vi' : 'en';
            addUrls(await fetchWikipediaPageImage({ lang: wikiLang, titleOrQuery: sep > 0 ? wikiTag.slice(sep + 1).trim() : wikiTag, isExactTitle: true, doFetch, signal: opts.signal }), 'osm-tag');
        }
        const wikidataTag = String(tags.wikidata || '').trim();
        if (needMore() && wikidataTag) {
            addUrls(await fetchWikidataP18Image(wikidataTag, doFetch, opts.signal), 'osm-tag');
            if (needMore()) {
                addUrls(await searchWikimediaCommons(`haswbstatement:P180=${wikidataTag.toUpperCase()}`, doFetch, opts.signal, targetCount, input), 'osm-tag');
            }
        }

        // Tier 1.5: Wikidata entity search (Q-ID -> P18 & Commons depicts) for exact entity match
        if (needMore() && primaryName && !isGeneric && !wikidataTag) {
            addUrls(await searchWikidataEntityImages(primaryName, input, doFetch, opts.signal, targetCount), 'wikidata-entity');
        }

        // Tier 2: Entity & Dish-Matched Wikimedia Commons (strictly gated by scoreImageRelevance)
        if (needMore() && hasCoords) {
            addUrls(await geosearchWikimediaCommons(input.lat!, input.lng!, doFetch, opts.signal, targetCount, input), 'wikimedia-geosearch');
        }
        if (needMore() && isFood) {
            const dishQuery = extractFoodSearchKeyword(input);
            if (dishQuery) {
                addUrls(await searchWikimediaCommons(dishQuery, doFetch, opts.signal, targetCount, input), 'food-keyword');
            }
        }
        if (needMore() && searchQuery) {
            addUrls(await searchWikimediaCommons(searchQuery, doFetch, opts.signal, targetCount, input), 'wikimedia-commons');
        }
        if (needMore() && searchQuery && !isFood) {
            addUrls(await fetchWikipediaPageImage({ lang: 'en', titleOrQuery: searchQuery, isExactTitle: false, doFetch, signal: opts.signal, maxCount: targetCount, placeProfile: input }), 'wikipedia-en');
        }
        if (needMore() && searchQuery && !isFood) {
            addUrls(await fetchWikipediaPageImage({ lang: 'vi', titleOrQuery: searchQuery, isExactTitle: false, doFetch, signal: opts.signal, maxCount: targetCount, placeProfile: input }), 'wikipedia-vi');
        }

        // Tier 3: Optional Mapillary street-level photos within 50m
        if (needMore() && hasCoords) {
            const token = resolveMapillaryToken(opts.mapillaryToken);
            if (token) addUrls(await fetchMapillaryStreetPhoto(input.lat!, input.lng!, token, doFetch, opts.signal, targetCount), 'mapillary');
        }
        // Zero Wrong-Photo Policy: NO generic category top-up. If no entity/dish photo matches,
        // return null so <trip-media-gallery> renders the topic SVG Placeholder.
    } catch {
        hasError = true;
    }

    if (collected.length > 0 && primarySource) {
        writePlaceImageCache(cacheKey, { ts: now, url: collected[0], urls: collected, source: primarySource });
        return { url: collected[0], urls: collected, source: primarySource, isCached: false };
    }
    if (!hasError && !opts.signal?.aborted && !opts.fetchFn) {
        negativeImageCache.add(cacheKey);
    }
    return null;
}

export async function enrichPlacesWithRealImages(
    places: TripPlace[],
    destination: string,
    osmTagsByPlaceId: Record<string, Record<string, string>> = {},
    opts: PlaceImageResolveOptions = {},
    maxCount = 16
): Promise<TripPlace[]> {
    const out = places.map(p => {
        const cleanExisting = (p.images || []).filter(u => /^https?:\/\//i.test(String(u || '')) && !isContradictingImageUrlForPlace(u, { ...p, destination }));
        const cleanPrimary = p.imageUrl && /^https?:\/\//i.test(p.imageUrl) && !isContradictingImageUrlForPlace(p.imageUrl, { ...p, destination }) ? p.imageUrl : (cleanExisting[0] || '');
        return { ...p, imageUrl: cleanPrimary, images: cleanExisting.length > 0 ? cleanExisting : (cleanPrimary ? [cleanPrimary] : []) };
    });
    const desiredCount = Math.max(1, Math.min(8, opts.targetCount ?? 1));
    const targets = out.filter(p => (p.images?.length || 0) < desiredCount).slice(0, Math.max(0, maxCount));
    if (targets.length === 0) return out;
    await batchPreResolveWikipediaImages(
        targets.map(p => ({ name: p.name, destination, category: p.category, lat: p.lat, lng: p.lng, highlight: p.highlight, signatureItems: p.signatureItems, osmTags: osmTagsByPlaceId[p.id] })),
        destination,
        opts
    ).catch(() => undefined);
    const perItemOpts: PlaceImageResolveOptions = { ...opts, targetCount: desiredCount };
    const concurrency = Math.max(1, Math.min(3, opts.concurrency ?? 3));
    const resolveOne = async (place: TripPlace) => {
        if (opts.signal?.aborted) return null;
        const resolved = await resolvePlaceRealImage({
            name: place.name, destination, category: place.category, lat: place.lat, lng: place.lng,
            highlight: place.highlight, signatureItems: place.signatureItems,
            osmTags: osmTagsByPlaceId[place.id] || (place as TripPlace & { osmTags?: Record<string, string> }).osmTags
        }, perItemOpts);
        if (opts.signal?.aborted) return null;
        if (resolved?.urls.length) {
            const merged = [...new Set([...(place.images || []).filter(u => /^https?:\/\//i.test(u)), ...resolved.urls])];
            place.imageUrl = merged[0];
            place.images = merged;
            opts.onItemResolved?.(place, resolved);
            return resolved;
        }
        opts.onItemExhausted?.(place);
        return null;
    };
    for (let i = 0; i < targets.length; i += concurrency) {
        if (opts.signal?.aborted) break;
        const chunk = targets.slice(i, i + concurrency);
        await Promise.all(chunk.map(place => resolveOne(place).catch(() => null)));
    }
    return out;
}
