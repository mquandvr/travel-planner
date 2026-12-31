import {
    claimCanonicalMediaKeys, extractCanonicalMediaFilenameKey, extractFoodSearchKeyword,
    filterCrossCardDuplicateUrls, isAcceptableRealPhotoUrl, isContradictingImageUrlForPlace,
    scoreImageRelevance, type ImageRelevanceScore, type PlaceImageEntityProfile, type WikimediaFileMeta
} from '../common';
import type { PlaceCategory, TripPlace } from '../core';
import {
    buildPlaceImageCacheKey, CACHE_VERSION, clearPlaceImageCache as clearPlaceImageCacheStore,
    findCachedPlaceImageUrlSync, readPlaceImageCache, stableHash, type PlaceImageSource
} from './place-image-cache.helper';
import type { FetchLike } from './place-image-providers.helper';
import { runPlaceImageResolution } from './place-image-runner.helper';
import {
    batchPreResolveWikipediaImages as batchPreResolveWiki,
    cleanPrimaryName, isGenericDestinationQuery
} from './wikimedia-batch-images.helper';

export type { ImageRelevanceScore, PlaceImageEntityProfile, PlaceImageSource, WikimediaFileMeta };
export {
    buildPlaceImageCacheKey, CACHE_VERSION, cleanPrimaryName, extractFoodSearchKeyword,
    findCachedPlaceImageUrlSync, isAcceptableRealPhotoUrl,
    isContradictingImageUrlForPlace, isGenericDestinationQuery, scoreImageRelevance, stableHash
};

export const TARGET_GALLERY_PHOTOS = 5;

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
    usedCanonicalKeys?: Set<string>;
    onItemResolved?: (place: TripPlace, resolution: PlaceImageResolution) => void;
    onItemExhausted?: (place: TripPlace) => void;
}

const negativeImageCache = new Set<string>();
const inFlightPlaceImages = new Map<string, Promise<PlaceImageResolution | null>>();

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
        fetchFn: opts.fetchFn, signal: opts.signal, nowFn: opts.nowFn, negativeCache: negativeImageCache
    });
}

function dedupeUniqueMediaUrls(urls: string[], profile: PlaceImageQuery): string[] {
    const out: string[] = [];
    const seen = new Set<string>();
    for (const u of urls) {
        const canon = extractCanonicalMediaFilenameKey(u);
        if (!canon || seen.has(canon) || !isAcceptableRealPhotoUrl(u) || isContradictingImageUrlForPlace(u, profile)) continue;
        seen.add(canon);
        out.push(u);
    }
    return out;
}

export async function resolvePlaceRealImage(input: PlaceImageQuery, opts: PlaceImageResolveOptions = {}): Promise<PlaceImageResolution | null> {
    const now = (opts.nowFn || (() => Date.now()))();
    const targetCount = Math.max(1, Math.min(8, opts.targetCount ?? TARGET_GALLERY_PHOTOS));
    const tags = input.osmTags || {};
    const cacheKey = buildPlaceImageCacheKey({
        category: input.category, name: input.name, destination: input.destination,
        lat: input.lat, lng: input.lng, osmTags: tags
    });
    const cached = await readPlaceImageCache(cacheKey, now);
    if (cached) {
        const rawCached = dedupeUniqueMediaUrls(
            Array.isArray(cached.urls) && cached.urls.length > 0 ? cached.urls : [cached.url],
            input
        );
        const cachedUrls = filterCrossCardDuplicateUrls(rawCached, opts.usedCanonicalKeys);
        if (cachedUrls.length > 0 && (!cached.isPartial || targetCount === 1 || cachedUrls.length >= targetCount)) {
            return { url: cachedUrls[0], urls: cachedUrls, source: cached.source, isCached: true };
        }
    }
    if (targetCount === 1 && !opts.fetchFn && negativeImageCache.has(cacheKey)) return null;
    const shouldUseInFlight = !opts.fetchFn && !opts.signal && !opts.usedCanonicalKeys;
    if (shouldUseInFlight) {
        const pending = inFlightPlaceImages.get(cacheKey);
        if (pending) return pending;
    }
    const work = runPlaceImageResolution({ input, opts, cacheKey, now, targetCount, tags, negativeCache: negativeImageCache });
    if (!shouldUseInFlight) return work;
    inFlightPlaceImages.set(cacheKey, work);
    try { return await work; } finally { inFlightPlaceImages.delete(cacheKey); }
}

export async function enrichPlacesWithRealImages(
    places: TripPlace[],
    destination: string,
    osmTagsByPlaceId: Record<string, Record<string, string>> = {},
    opts: PlaceImageResolveOptions = {},
    maxCount = 16
): Promise<TripPlace[]> {
    const usedKeysByCategory = new Map<string, Set<string>>();
    const getCategoryPool = (category?: string): Set<string> => {
        const key = String(category || 'play');
        let pool = usedKeysByCategory.get(key);
        if (!pool) {
            pool = new Set<string>(opts.usedCanonicalKeys ? [...opts.usedCanonicalKeys] : []);
            usedKeysByCategory.set(key, pool);
        }
        return pool;
    };
    const out = places.map(p => {
        const placeDest = p.city || destination;
        const profile: PlaceImageQuery = { ...p, destination: placeDest, englishName: p.bilingual?.name?.en };
        const pool = getCategoryPool(p.category);
        const cleanExisting = filterCrossCardDuplicateUrls(
            dedupeUniqueMediaUrls((p.images || []).filter(u => /^https?:\/\//i.test(String(u || ''))), profile),
            pool
        );
        const rawPrimary = p.imageUrl && /^https?:\/\//i.test(p.imageUrl) && !isContradictingImageUrlForPlace(p.imageUrl, profile) ? p.imageUrl : '';
        const filteredPrimary = rawPrimary ? filterCrossCardDuplicateUrls([rawPrimary], pool)[0] || '' : '';
        const cleanPrimary = filteredPrimary || cleanExisting[0] || '';
        const mergedInit = cleanExisting.length > 0 ? cleanExisting : (cleanPrimary ? [cleanPrimary] : []);
        claimCanonicalMediaKeys(mergedInit, pool);
        return { ...p, imageUrl: cleanPrimary, images: mergedInit };
    });
    const desiredCount = Math.max(1, Math.min(8, opts.targetCount ?? TARGET_GALLERY_PHOTOS));
    const targets = out.filter(p => (p.images?.length || 0) < desiredCount).slice(0, Math.max(0, maxCount));
    if (targets.length === 0) return out;
    await batchPreResolveWikipediaImages(
        targets.map(p => ({
            name: p.name, englishName: p.bilingual?.name?.en, destination: p.city || destination, category: p.category,
            lat: p.lat, lng: p.lng, address: p.addressEn || p.address, highlight: p.highlight,
            signatureItems: p.signatureItems, osmTags: osmTagsByPlaceId[p.id] || (p as TripPlace & { osmTags?: Record<string, string> }).osmTags
        })),
        destination, opts
    ).catch(() => undefined);
    const concurrency = Math.max(1, Math.min(3, opts.concurrency ?? 3));
    const resolveOne = async (place: TripPlace) => {
        if (opts.signal?.aborted) return null;
        const pool = getCategoryPool(place.category);
        const placeDest = place.city || destination;
        const resolved = await resolvePlaceRealImage({
            name: place.name, englishName: place.bilingual?.name?.en, destination: placeDest, category: place.category,
            lat: place.lat, lng: place.lng, address: place.addressEn || place.address, highlight: place.highlight,
            signatureItems: place.signatureItems,
            osmTags: osmTagsByPlaceId[place.id] || (place as TripPlace & { osmTags?: Record<string, string> }).osmTags
        }, { ...opts, targetCount: desiredCount, usedCanonicalKeys: pool });
        if (opts.signal?.aborted) return null;
        if (resolved?.urls.length) {
            const uniqueNew = filterCrossCardDuplicateUrls(resolved.urls, pool);
            if (uniqueNew.length > 0) {
                claimCanonicalMediaKeys(uniqueNew, pool);
                const merged = dedupeUniqueMediaUrls([...(place.images || []).filter(u => /^https?:\/\//i.test(u)), ...uniqueNew], { ...place, destination: placeDest });
                place.imageUrl = merged[0] || '';
                place.images = merged;
                opts.onItemResolved?.(place, { ...resolved, url: uniqueNew[0], urls: uniqueNew });
                return resolved;
            }
        }
        opts.onItemExhausted?.(place);
        return null;
    };
    for (let i = 0; i < targets.length; i += concurrency) {
        if (opts.signal?.aborted) break;
        await Promise.all(targets.slice(i, i + concurrency).map(place => resolveOne(place).catch(() => null)));
    }
    return out;
}
