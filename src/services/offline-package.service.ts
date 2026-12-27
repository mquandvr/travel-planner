import type { TripPlan } from '../core';
import { getCachedImageBlobUrl, saveImageBlobOffline } from './place-image-cache.helper';
import {
    clearOfflinePackageStorage,
    computeTripTileKeys,
    deleteOfflinePackageRecord,
    extractPlanRouteCoords,
    fetchBinaryBlob,
    loadTripOfflinePackage,
    saveOfflinePackageRecord,
    type OfflinePackageOptions,
    type OfflinePackageSummary
} from './offline-package-storage.helper';

export {
    computeTripTileKeys,
    extractPlanRouteCoords,
    loadTripOfflinePackage,
    saveOfflinePackageRecord
} from './offline-package-storage.helper';
export type {
    OfflineDayRouteCoords,
    OfflinePackageOptions,
    OfflinePackageRecord,
    OfflinePackageSummary,
    RouteStopCoord
} from './offline-package-storage.helper';

const blobUrlCache = new Map<string, string>();
const reverseBlobUrlMap = new Map<string, string>();

export function restoreCanonicalUrlsFromOfflineBlobs(plan: TripPlan): TripPlan {
    if (reverseBlobUrlMap.size === 0) return plan;
    const restore = (url?: string): string | undefined => {
        if (!url || !url.startsWith('blob:')) return url;
        return reverseBlobUrlMap.get(url) ?? url;
    };
    const restoreItem = <T extends { imageUrl?: string; images?: string[] }>(item: T): T => {
        const nextUrl = restore(item.imageUrl);
        const nextImgs = Array.isArray(item.images) ? item.images.map(u => restore(u) || u) : item.images;
        if (nextUrl === item.imageUrl && (!nextImgs || nextImgs.every((u, i) => u === item.images?.[i]))) {
            return item;
        }
        return { ...item, imageUrl: nextUrl, images: nextImgs };
    };
    return {
        ...plan,
        hotels: (plan.hotels || []).map(restoreItem),
        places: (plan.places || []).map(restoreItem),
        itinerary: (plan.itinerary || []).map(day => ({
            ...day,
            blocks: (day.blocks || []).map(restoreItem)
        }))
    };
}

export async function downloadTripOfflinePackage(
    plan: TripPlan,
    opts: OfflinePackageOptions = {}
): Promise<OfflinePackageSummary> {
    const doFetch = opts.fetchFn || ((u: string, i?: RequestInit) => fetch(u, i));
    const maxImages = opts.maxImages ?? 48;
    const maxTiles = opts.maxTiles ?? 18;
    const tileUrlBuilder = opts.tileUrlBuilder || ((z: number, x: number, y: number) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`);

    const remoteImageUrls: string[] = [];
    const seenImgs = new Set<string>();
    const collectUrls = (items: Array<{ imageUrl?: string; images?: string[] }>) => {
        for (const item of items) {
            for (const raw of [item.imageUrl, ...(item.images || [])]) {
                const url = String(raw || '').trim();
                if (/^https?:\/\/.+/i.test(url) && !seenImgs.has(url)) {
                    seenImgs.add(url);
                    remoteImageUrls.push(url);
                    if (remoteImageUrls.length >= maxImages) return;
                }
            }
        }
    };
    collectUrls(plan.hotels || []);
    collectUrls(plan.places || []);

    const imageBlobs: Record<string, Blob> = {};
    let totalBytes = 0;
    await Promise.all(remoteImageUrls.map(async url => {
        const blob = await fetchBinaryBlob(url, doFetch, opts.signal);
        if (blob) {
            imageBlobs[url] = blob;
            totalBytes += blob.size;
            void saveImageBlobOffline(url, blob);
        }
    }));

    const tileKeys = computeTripTileKeys(plan, maxTiles);
    const tileBlobs: Record<string, Blob> = {};
    await Promise.all(tileKeys.map(async tk => {
        const blob = await fetchBinaryBlob(tileUrlBuilder(tk.z, tk.x, tk.y), doFetch, opts.signal);
        if (blob) {
            tileBlobs[tk.key] = blob;
            totalBytes += blob.size;
        }
    }));

    const routeCoords = extractPlanRouteCoords(plan);
    const planJson = JSON.stringify(plan);
    totalBytes += planJson.length;
    const savedAt = new Date().toISOString();

    await saveOfflinePackageRecord({
        tripId: plan.id, savedAt, destination: plan.request.destination,
        planJson, routeCoords, imageBlobs, tileBlobs, totalBytes
    });

    const routeStopCount = routeCoords.reduce((sum, d) => sum + d.stops.length, 0);
    return {
        tripId: plan.id,
        savedAt,
        imageCount: Object.keys(imageBlobs).length,
        tileCount: Object.keys(tileBlobs).length,
        routeStopCount,
        totalBytes
    };
}

export async function hydratePlanFromOfflinePackage(plan: TripPlan): Promise<TripPlan> {
    const pkg = await loadTripOfflinePackage(plan.id);
    if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return plan;
    const resolveUrl = async (remoteUrl?: string): Promise<string | undefined> => {
        if (!remoteUrl || remoteUrl.startsWith('blob:')) return remoteUrl;
        const blob = pkg?.imageBlobs[remoteUrl];
        if (blob) {
            const cacheKey = `${plan.id}|${remoteUrl}`;
            const existing = blobUrlCache.get(cacheKey);
            if (existing) {
                reverseBlobUrlMap.set(existing, remoteUrl);
                return existing;
            }
            const objUrl = URL.createObjectURL(blob);
            blobUrlCache.set(cacheKey, objUrl);
            reverseBlobUrlMap.set(objUrl, remoteUrl);
            return objUrl;
        }
        const cachedBlobUrl = await getCachedImageBlobUrl(remoteUrl);
        if (cachedBlobUrl) {
            reverseBlobUrlMap.set(cachedBlobUrl, remoteUrl);
            return cachedBlobUrl;
        }
        return remoteUrl;
    };
    const mapMedia = async <T extends { imageUrl?: string; images?: string[] }>(item: T): Promise<T> => ({
        ...item,
        imageUrl: await resolveUrl(item.imageUrl),
        images: Array.isArray(item.images) ? await Promise.all(item.images.map(async u => (await resolveUrl(u)) || u)) : item.images
    });
    const [hotels, places, itinerary] = await Promise.all([
        Promise.all((plan.hotels || []).map(mapMedia)),
        Promise.all((plan.places || []).map(mapMedia)),
        Promise.all((plan.itinerary || []).map(async day => ({ ...day, blocks: await Promise.all((day.blocks || []).map(mapMedia)) })))
    ]);
    return { ...plan, hotels, places, itinerary };
}

export async function deleteTripOfflinePackage(tripId: string): Promise<void> {
    if (!tripId) return;
    const prefix = `${tripId}|`;
    for (const [key, url] of blobUrlCache.entries()) {
        if (!key.startsWith(prefix)) continue;
        try { URL.revokeObjectURL(url); } catch { /* ignore */ }
        blobUrlCache.delete(key);
        reverseBlobUrlMap.delete(url);
    }
    await deleteOfflinePackageRecord(tripId);
}

export function clearOfflinePackageMemoryCache(): void {
    clearOfflinePackageStorage();
    blobUrlCache.clear();
    reverseBlobUrlMap.clear();
}
