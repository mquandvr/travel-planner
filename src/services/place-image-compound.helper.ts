import {
    extractCanonicalMediaFilenameKey, extractDistinctFoodDishQueries, hasValidCoords,
    interleaveRoundRobinUrls, isAcceptableRealPhotoUrl, isContradictingImageUrlForPlace,
    normalizeImageText, type FoodStreetInfo, type PlaceImageSubEntity
} from '../common';
import type { PlaceImageSource } from './place-image-cache.helper';
import {
    fetchWikidataCategoryAndGeo, fetchWikimediaCategoryFiles, fetchWikipediaArticleGallery,
    fetchWikipediaPageDetail, geosearchWikimediaCommons, searchWikimediaCommons, type FetchLike
} from './place-image-providers.helper';
import type { PlaceImageQuery } from './place-image.helper';

export interface CompoundResolveResult {
    urls: string[];
    source: PlaceImageSource | null;
    hasMatchedSubEntity: boolean;
}

function appendFilteredUrls(
    target: string[],
    seen: Set<string>,
    candidates: string[],
    profile: PlaceImageQuery,
    limit: number,
    usedCanonicalKeys?: Set<string>
): boolean {
    let hasAdded = false;
    for (const u of candidates) {
        const canon = extractCanonicalMediaFilenameKey(u);
        if (!canon || seen.has(canon) || usedCanonicalKeys?.has(canon)) continue;
        if (!isAcceptableRealPhotoUrl(u) || isContradictingImageUrlForPlace(u, profile)) continue;
        seen.add(canon);
        target.push(u);
        hasAdded = true;
        if (target.length >= limit) break;
    }
    return hasAdded;
}

function withDestination(name: string, destEn: string): string {
    if (!name || !destEn) return name;
    return normalizeImageText(name).includes(normalizeImageText(destEn)) ? name : `${name} ${destEn}`;
}

export async function resolveCompoundPlaceImages(opts: {
    input: PlaceImageQuery;
    subEntities: PlaceImageSubEntity[];
    destEn: string;
    doFetch: FetchLike;
    signal?: AbortSignal;
    targetCount: number;
    usedCanonicalKeys?: Set<string>;
}): Promise<CompoundResolveResult> {
    const { input, subEntities, destEn, doFetch, signal, targetCount, usedCanonicalKeys } = opts;
    const perSubTarget = Math.max(2, Math.ceil(targetCount / subEntities.length) + 1);
    const buckets: string[][] = [];
    let primarySource: PlaceImageSource | null = null;

    for (const sub of subEntities) {
        const bucket: string[] = [];
        const seen = new Set<string>();
        const subProfile: PlaceImageQuery = {
            ...input, name: sub.name, englishName: sub.name, nativeName: sub.nativeName || ''
        };
        const push = (list: string[], src: PlaceImageSource) => {
            if (appendFilteredUrls(bucket, seen, list, subProfile, perSubTarget, usedCanonicalKeys) && !primarySource) {
                primarySource = src;
            }
        };

        if (sub.commonsCategory) {
            push(await fetchWikimediaCategoryFiles(sub.commonsCategory, doFetch, signal, perSubTarget, subProfile), 'wikimedia-commons');
        }
        if (bucket.length < perSubTarget) {
            const enDetail = await fetchWikipediaPageDetail({
                lang: 'en', titleOrQuery: sub.name, isExactTitle: true,
                doFetch, signal, maxCount: perSubTarget, placeProfile: subProfile
            });
            push(enDetail.urls, 'wikipedia-en');
            if (bucket.length < perSubTarget && enDetail.wikibaseItem) {
                const catGeo = await fetchWikidataCategoryAndGeo(enDetail.wikibaseItem, doFetch, signal, subProfile, perSubTarget);
                if (!catGeo.isGeoRejected) push(catGeo.urls, 'wikipedia-en');
            }
            if (bucket.length < perSubTarget && enDetail.matchedTitle) {
                push(await fetchWikipediaArticleGallery('en', enDetail.matchedTitle, doFetch, signal, perSubTarget, subProfile), 'wikipedia-en');
            }
        }
        if (bucket.length < perSubTarget && sub.nativeName) {
            const zhDetail = await fetchWikipediaPageDetail({
                lang: 'zh', titleOrQuery: sub.nativeName, isExactTitle: false,
                doFetch, signal, maxCount: perSubTarget, placeProfile: subProfile
            });
            push(zhDetail.urls, 'wikipedia-zh');
            if (bucket.length < perSubTarget && zhDetail.wikibaseItem) {
                const catGeo = await fetchWikidataCategoryAndGeo(zhDetail.wikibaseItem, doFetch, signal, subProfile, perSubTarget);
                if (!catGeo.isGeoRejected) push(catGeo.urls, 'wikipedia-zh');
            }
        }
        if (bucket.length < perSubTarget) {
            const quotedSearch = destEn && !normalizeImageText(sub.name).includes(normalizeImageText(destEn))
                ? `"${sub.name}" ${destEn}` : sub.name;
            push(await searchWikimediaCommons(quotedSearch, doFetch, signal, perSubTarget, subProfile), 'wikimedia-commons');
        }
        if (bucket.length < perSubTarget && sub.nativeName) {
            push(await searchWikimediaCommons(sub.nativeName, doFetch, signal, perSubTarget, subProfile), 'wikimedia-commons');
        }
        buckets.push(bucket);
    }

    const urls = interleaveRoundRobinUrls(buckets, targetCount, usedCanonicalKeys);
    return { urls, source: primarySource, hasMatchedSubEntity: buckets.some(b => b.length > 0) };
}

export async function resolveFoodStreetImages(opts: {
    input: PlaceImageQuery;
    streetInfo: FoodStreetInfo;
    destEn: string;
    doFetch: FetchLike;
    signal?: AbortSignal;
    targetCount: number;
    usedCanonicalKeys?: Set<string>;
}): Promise<{ urls: string[]; source: PlaceImageSource | null }> {
    const { input, streetInfo, destEn, doFetch, signal, targetCount, usedCanonicalKeys } = opts;
    const streetTarget = Math.min(2, targetCount);
    const streetUrls: string[] = [];
    const seen = new Set<string>();
    let primarySource: PlaceImageSource | null = null;
    const streetProfile: PlaceImageQuery = {
        ...input,
        name: streetInfo.englishStreet || input.name,
        englishName: streetInfo.englishStreet || input.englishName,
        nativeName: streetInfo.nativeStreet || input.nativeName,
        highlight: `${input.highlight || ''} Food Street`.trim()
    };
    const streetWithDest = withDestination(streetInfo.englishStreet, destEn);
    const pushStreet = (list: string[], src: PlaceImageSource) => {
        if (appendFilteredUrls(streetUrls, seen, list, streetProfile, streetTarget, usedCanonicalKeys) && !primarySource) {
            primarySource = src;
        }
    };

    if (streetInfo.commonsCategory) {
        pushStreet(await fetchWikimediaCategoryFiles(streetInfo.commonsCategory, doFetch, signal, streetTarget + 2, streetProfile), 'wikimedia-commons');
    }
    if (streetUrls.length < streetTarget && streetInfo.nativeStreet) {
        const zh = await fetchWikipediaPageDetail({
            lang: 'zh', titleOrQuery: streetInfo.nativeStreet, isExactTitle: false,
            doFetch, signal, maxCount: streetTarget + 1, placeProfile: streetProfile
        });
        pushStreet(zh.urls, 'wikipedia-zh');
    }
    if (streetUrls.length < streetTarget && streetWithDest) {
        const en = await fetchWikipediaPageDetail({
            lang: 'en', titleOrQuery: streetWithDest, isExactTitle: false,
            doFetch, signal, maxCount: streetTarget + 1, placeProfile: streetProfile
        });
        pushStreet(en.urls, 'wikipedia-en');
    }
    if (streetUrls.length < streetTarget && hasValidCoords(input.lat, input.lng)) {
        pushStreet(await geosearchWikimediaCommons(input.lat!, input.lng!, doFetch, signal, streetTarget + 2, streetProfile, 250), 'wikimedia-geosearch');
    }
    if (streetUrls.length < streetTarget && streetInfo.nativeStreet) {
        pushStreet(await searchWikimediaCommons(streetInfo.nativeStreet, doFetch, signal, streetTarget + 2, streetProfile), 'wikimedia-commons');
    }
    if (streetUrls.length < streetTarget && streetWithDest) {
        pushStreet(await searchWikimediaCommons(streetWithDest, doFetch, signal, streetTarget + 2, streetProfile), 'wikimedia-commons');
    }

    const combined = [...streetUrls];
    for (const dishQuery of extractDistinctFoodDishQueries(input).slice(0, 3)) {
        if (combined.length >= targetCount) break;
        const dishLimit = Math.min(targetCount, combined.length + 2);
        const found = await searchWikimediaCommons(dishQuery, doFetch, signal, 4, input);
        if (appendFilteredUrls(combined, seen, found, input, dishLimit, usedCanonicalKeys) && !primarySource) {
            primarySource = 'food-keyword';
        }
    }
    return { urls: combined.slice(0, targetCount), source: primarySource };
}
