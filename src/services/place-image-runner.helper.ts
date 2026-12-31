import {
    extractCanonicalMediaFilenameKey, extractDistinctFoodDishQueries, extractEnglishQueryName,
    extractFoodSearchKeyword, extractFoodStreetRootName, extractNativeScriptName, hasValidCoords,
    isAcceptableRealPhotoUrl, isContradictingImageUrlForPlace, isFoodStreetEntity,
    isForeignDestination, isStandaloneAmbiguousQuery, normalizeEnglishDestination,
    normalizeImageText, splitCompoundPlaceEntities
} from '../common';
import { isOfflineOrDataSaverMode } from '../core';
import { writePlaceImageCache, type PlaceImageSource } from './place-image-cache.helper';
import { resolveCompoundPlaceImages, resolveFoodStreetImages } from './place-image-compound.helper';
import {
    fetchMapillaryStreetPhoto, fetchWikidataCategoryAndGeo, fetchWikidataP18Image,
    fetchWikimediaCategoryFiles, fetchWikimediaCommonsByTitle, fetchWikipediaArticleGallery,
    fetchWikipediaPageDetail, geosearchWikimediaCommons, searchWikidataEntityImages,
    searchWikimediaCommons
} from './place-image-providers.helper';
import { cleanPrimaryName, isGenericDestinationQuery } from './wikimedia-batch-images.helper';
import type { PlaceImageQuery, PlaceImageResolution, PlaceImageResolveOptions } from './place-image.helper';

export interface PlaceImageResolutionContext {
    input: PlaceImageQuery;
    opts: PlaceImageResolveOptions;
    cacheKey: string;
    now: number;
    targetCount: number;
    tags: Record<string, string>;
    negativeCache: Set<string>;
}

function resolveMapillaryToken(explicit?: string): string {
    if (explicit && explicit.trim()) return explicit.trim();
    if (typeof __TP_MAPILLARY_TOKEN__ !== 'undefined' && __TP_MAPILLARY_TOKEN__) return String(__TP_MAPILLARY_TOKEN__).trim();
    if (typeof localStorage !== 'undefined') {
        try { return String(localStorage.getItem('tp_mapillary_token') || '').trim(); } catch { return ''; }
    }
    return '';
}

export async function runPlaceImageResolution({
    input, opts, cacheKey, now, targetCount, tags, negativeCache
}: PlaceImageResolutionContext): Promise<PlaceImageResolution | null> {
    const collected: string[] = [];
    const seenCanon = new Set<string>();
    let primarySource: PlaceImageSource | null = null;
    const usedCanonicalKeys = opts.usedCanonicalKeys;
    const addUrls = (list: string[], src: PlaceImageSource) => {
        for (const u of list) {
            const canon = extractCanonicalMediaFilenameKey(u);
            if (!canon || seenCanon.has(canon) || usedCanonicalKeys?.has(canon) || !isAcceptableRealPhotoUrl(u) || isContradictingImageUrlForPlace(u, input)) continue;
            seenCanon.add(canon);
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
            writePlaceImageCache(cacheKey, { ts: now, url: collected[0], urls: collected, source: primarySource, isPartial: false });
            return { url: collected[0], urls: collected, source: primarySource, isCached: false };
        }
        return null;
    }

    const doFetch = opts.fetchFn || ((u: string, init?: RequestInit) => fetch(u, init));
    const isFood = input.category === 'food' || input.category === 'restaurant' || input.category === 'cafe' || input.category === 'street_food';
    const isFoodStreet = isFood && isFoodStreetEntity(input);
    const isForeign = isForeignDestination(input);
    const nativeName = extractNativeScriptName(input);
    const englishName = extractEnglishQueryName(input);
    const fallbackPrimary = isForeign ? '' : cleanPrimaryName(input.name);
    const primaryQuery = englishName || fallbackPrimary;
    const destEn = normalizeEnglishDestination(input.destination || '');
    const primaryWithDest = primaryQuery && destEn && !normalizeImageText(primaryQuery).includes(normalizeImageText(destEn))
        ? `${primaryQuery} ${destEn}`
        : primaryQuery;
    const isAmbiguousStandalone = Boolean(primaryQuery) && isStandaloneAmbiguousQuery(primaryQuery, input.destination);
    const effectivePrimary = isAmbiguousStandalone ? (destEn ? primaryWithDest : '') : primaryQuery;
    const isGenericPrimary = !effectivePrimary || isGenericDestinationQuery(primaryQuery, input.destination);
    const isGenericNative = !nativeName || isGenericDestinationQuery(nativeName, input.destination);
    const hasCoords = hasValidCoords(input.lat, input.lng);
    let hasError = false;

    try {
        // Tier 1: Exact Entity Gallery (OSM tags, Wikidata P18 + P373 Commons Category, Exact Wikipedia)
        if (needMore() && rawDirectImg && /^File:/i.test(rawDirectImg)) {
            addUrls(await fetchWikimediaCommonsByTitle(rawDirectImg, doFetch, opts.signal), 'osm-tag');
        }
        const commonsTag = String(tags.wikimedia_commons || '').trim();
        if (needMore() && commonsTag) {
            const urls = commonsTag.startsWith('Category:')
                ? await fetchWikimediaCategoryFiles(commonsTag, doFetch, opts.signal, targetCount, input)
                : await fetchWikimediaCommonsByTitle(commonsTag, doFetch, opts.signal);
            addUrls(urls, 'osm-tag');
        }
        const wikiTag = String(tags.wikipedia || '').trim();
        if (needMore() && wikiTag) {
            const sep = wikiTag.indexOf(':');
            const rawLang = sep > 0 ? wikiTag.slice(0, sep).toLowerCase() : 'en';
            const wikiLang: 'en' | 'zh' | 'vi' = rawLang === 'zh' ? 'zh' : (rawLang === 'vi' ? 'vi' : 'en');
            const title = sep > 0 ? wikiTag.slice(sep + 1).trim() : wikiTag;
            const detail = await fetchWikipediaPageDetail({ lang: wikiLang, titleOrQuery: title, isExactTitle: true, doFetch, signal: opts.signal, maxCount: targetCount, placeProfile: input });
            addUrls(detail.urls, 'osm-tag');
            if (needMore() && detail.matchedTitle) {
                addUrls(await fetchWikipediaArticleGallery(wikiLang, detail.matchedTitle, doFetch, opts.signal, targetCount, input), 'osm-tag');
            }
        }
        const wikidataTag = String(tags.wikidata || '').trim();
        if (needMore() && wikidataTag) {
            if (hasCoords) {
                const catGeo = await fetchWikidataCategoryAndGeo(wikidataTag, doFetch, opts.signal, input, targetCount);
                if (!catGeo.isGeoRejected) {
                    addUrls(await fetchWikidataP18Image(wikidataTag, doFetch, opts.signal, input), 'osm-tag');
                    addUrls(catGeo.urls, 'osm-tag');
                    if (needMore()) addUrls(await searchWikimediaCommons(`haswbstatement:P180=${wikidataTag.toUpperCase()}`, doFetch, opts.signal, targetCount, input), 'osm-tag');
                }
            } else {
                addUrls(await fetchWikidataP18Image(wikidataTag, doFetch, opts.signal, input), 'osm-tag');
                if (needMore()) {
                    const catGeo = await fetchWikidataCategoryAndGeo(wikidataTag, doFetch, opts.signal, input, targetCount);
                    if (!catGeo.isGeoRejected) {
                        addUrls(catGeo.urls, 'osm-tag');
                        if (needMore()) addUrls(await searchWikimediaCommons(`haswbstatement:P180=${wikidataTag.toUpperCase()}`, doFetch, opts.signal, targetCount, input), 'osm-tag');
                    }
                }
            }
        }
        let shouldSkipFallbackToParent = false;
        const subEntities = !isFood && input.category !== 'hotel' ? splitCompoundPlaceEntities(input) : [];
        if (needMore() && subEntities.length >= 2) {
            const compound = await resolveCompoundPlaceImages({
                input, subEntities, destEn, doFetch, signal: opts.signal, targetCount, usedCanonicalKeys
            });
            if (compound.urls.length > 0 && compound.source) addUrls(compound.urls, compound.source);
            if (compound.hasMatchedSubEntity && collected.length >= 2) shouldSkipFallbackToParent = true;
        }

        const streetInfo = isFoodStreet ? extractFoodStreetRootName(input) : null;
        if (needMore() && streetInfo) {
            const streetRes = await resolveFoodStreetImages({
                input, streetInfo, destEn, doFetch, signal: opts.signal, targetCount, usedCanonicalKeys
            });
            if (streetRes.urls.length > 0 && streetRes.source) addUrls(streetRes.urls, streetRes.source);
        }

        if (needMore() && !shouldSkipFallbackToParent && !wikidataTag && !isGenericNative) {
            addUrls(await searchWikidataEntityImages(nativeName, input, doFetch, opts.signal, targetCount, 'zh'), 'wikidata-entity');
        }
        if (needMore() && !shouldSkipFallbackToParent && !wikidataTag && !isGenericPrimary) {
            addUrls(await searchWikidataEntityImages(effectivePrimary, input, doFetch, opts.signal, targetCount, 'en'), 'wikidata-entity');
            if (needMore() && primaryWithDest && primaryWithDest !== effectivePrimary) {
                addUrls(await searchWikidataEntityImages(primaryWithDest, input, doFetch, opts.signal, targetCount, 'en'), 'wikidata-entity');
            }
        }

        const tryWikiGallery = async (lang: 'zh' | 'en' | 'vi', query: string, src: PlaceImageSource) => {
            const detail = await fetchWikipediaPageDetail({ lang, titleOrQuery: query, isExactTitle: false, doFetch, signal: opts.signal, maxCount: targetCount, placeProfile: input });
            addUrls(detail.urls, src);
            if (needMore() && detail.wikibaseItem) {
                const catGeo = await fetchWikidataCategoryAndGeo(detail.wikibaseItem, doFetch, opts.signal, input, targetCount);
                if (!catGeo.isGeoRejected) addUrls(catGeo.urls, src);
            }
            if (needMore() && detail.matchedTitle) {
                addUrls(await fetchWikipediaArticleGallery(lang, detail.matchedTitle, doFetch, opts.signal, targetCount, input), src);
            }
        };
        if (needMore() && !shouldSkipFallbackToParent && !isFood && !isGenericNative) await tryWikiGallery('zh', nativeName, 'wikipedia-zh');
        if (needMore() && !shouldSkipFallbackToParent && !isFood && !isGenericPrimary) await tryWikiGallery('en', primaryWithDest || effectivePrimary, 'wikipedia-en');

        // Tier 2: Dish Match, Hotel Exact Commons (before noisy geosearch), Tight-Radius Geosearch (120m -> 250m), Entity Commons, Mapillary
        const isHotel = input.category === 'hotel';
        if (needMore() && isHotel && !shouldSkipFallbackToParent && !isGenericNative) {
            addUrls(await searchWikimediaCommons(nativeName, doFetch, opts.signal, targetCount, input), 'wikimedia-commons');
        }
        if (needMore() && isHotel && !shouldSkipFallbackToParent && !isGenericPrimary) {
            addUrls(await searchWikimediaCommons(primaryWithDest || effectivePrimary, doFetch, opts.signal, targetCount, input), 'wikimedia-commons');
        }
        if (needMore() && isFood && !isFoodStreet) {
            const dishQueries = new Set<string>(extractDistinctFoodDishQueries(input));
            const fallbackDish = extractFoodSearchKeyword(input);
            if (fallbackDish) dishQueries.add(fallbackDish);
            for (const dq of dishQueries) {
                if (!needMore()) break;
                addUrls(await searchWikimediaCommons(dq, doFetch, opts.signal, targetCount, input), 'food-keyword');
            }
        }
        const shouldSkipHotelGeo = isHotel && collected.length > 0;
        if (needMore() && !shouldSkipFallbackToParent && !shouldSkipHotelGeo && hasCoords) {
            const initRadius = input.category === 'play' || isFoodStreet ? 250 : 120;
            addUrls(await geosearchWikimediaCommons(input.lat!, input.lng!, doFetch, opts.signal, targetCount, input, initRadius), 'wikimedia-geosearch');
            if (needMore() && initRadius < 250 && (!isFood || isFoodStreet)) {
                addUrls(await geosearchWikimediaCommons(input.lat!, input.lng!, doFetch, opts.signal, targetCount, input, 250), 'wikimedia-geosearch');
            }
        }
        if (needMore() && isFoodStreet) {
            const dishQuery = extractFoodSearchKeyword(input);
            if (dishQuery) addUrls(await searchWikimediaCommons(dishQuery, doFetch, opts.signal, targetCount, input), 'food-keyword');
        }
        if (needMore() && !isHotel && !shouldSkipFallbackToParent && !isGenericNative) {
            addUrls(await searchWikimediaCommons(nativeName, doFetch, opts.signal, targetCount, input), 'wikimedia-commons');
        }
        if (needMore() && !isHotel && !shouldSkipFallbackToParent && !isGenericPrimary) {
            addUrls(await searchWikimediaCommons(primaryWithDest || effectivePrimary, doFetch, opts.signal, targetCount, input), 'wikimedia-commons');
        }
        if (needMore() && !shouldSkipFallbackToParent && !isFood && !isForeign && !isGenericPrimary) {
            await tryWikiGallery('vi', [primaryQuery, input.destination].filter(Boolean).join(' ').trim(), 'wikipedia-vi');
        }
        if (needMore() && !shouldSkipFallbackToParent && hasCoords) {
            const token = resolveMapillaryToken(opts.mapillaryToken);
            if (token) addUrls(await fetchMapillaryStreetPhoto(input.lat!, input.lng!, token, doFetch, opts.signal, targetCount), 'mapillary');
        }
    } catch {
        hasError = true;
    }

    if (collected.length > 0 && primarySource) {
        writePlaceImageCache(cacheKey, { ts: now, url: collected[0], urls: collected, source: primarySource, isPartial: false });
        return { url: collected[0], urls: collected, source: primarySource, isCached: false };
    }
    if (!hasError && !opts.signal?.aborted && !opts.fetchFn) negativeCache.add(cacheKey);
    return null;
}
