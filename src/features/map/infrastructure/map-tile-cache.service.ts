import { FAIL_FAST_TIMEOUT_MS, fetchWithFailFastTimeout } from '../../../core';
import {
    DEFAULT_PRECACHE_MARGIN_KM, buildLocalizedTileUrl, buildTileKey, computeCachedZoomRangeForBounds,
    computePaddedBounds, filterCachedKeysInBounds
} from '../domain/map-tile-bounds.helper';
import type { CachedZoomRange, LatLngPoint, MapTileLang } from '../domain/map-tile-bounds.helper';
import { DEFAULT_OVERZOOM_MAX_DEPTH } from '../domain/map-smart-tiles.helper';
import { clearOverzoomTileCache, resolveOverzoomTile } from './map-tile-overzoom.helper';
import type { ResolvedTileResult } from './map-tile-overzoom.helper';
import {
    OFFLINE_MAPS_DB_NAME, clearTileStores, deleteTilesAndRegionFromStores, loadTileIndexFromIndexedDb,
    readRegionMetaFromIndexedDb, readTileBlobFromStores, writeTileBlobToStores
} from './map-tile-indexeddb.store';
import type { OfflineMapRegionMeta } from './map-tile-indexeddb.store';
import {
    resolveRegionKey,
    runAreaTilesPrecache,
    type PrecacheOptions,
    type PrecacheProgress,
    type PrecacheResult
} from './map-tile-precache.helper';

export { OFFLINE_MAPS_DB_NAME };
export type { OfflineMapRegionMeta, PrecacheOptions, PrecacheProgress, PrecacheResult, ResolvedTileResult };

const memoryBlobs = new Map<string, Blob>();
const keySizeMap = new Map<string, number>();
const regionMetaMap = new Map<string, OfflineMapRegionMeta>();
const blobUrlMap = new Map<string, string>();
const inFlightMap = new Map<string, Promise<number>>();
let isIndexHydrated = false;
let indexHydratePromise: Promise<void> | null = null;

export function isLocalTileProxy(): boolean {
    const isProdBuild = typeof __TP_PROD_BUILD__ !== 'undefined' && Boolean(__TP_PROD_BUILD__);
    return !isProdBuild && typeof location !== 'undefined' && /^(localhost|127\.0\.0\.1)$/i.test(location.hostname);
}

export function buildTileFetchUrl(z: number, x: number, y: number, lang: MapTileLang = 'vi'): string {
    return buildLocalizedTileUrl(z, x, y, lang, isLocalTileProxy(), true);
}

async function ensureIndexHydrated(): Promise<void> {
    if (isIndexHydrated) return;
    if (indexHydratePromise) return indexHydratePromise;
    indexHydratePromise = loadTileIndexFromIndexedDb(keySizeMap)
        .then(() => { isIndexHydrated = true; })
        .finally(() => { indexHydratePromise = null; });
    return indexHydratePromise;
}

function getOrCreateObjectUrl(key: string, blob: Blob): string | null {
    const existing = blobUrlMap.get(key);
    if (existing) return existing;
    if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return null;
    const objUrl = URL.createObjectURL(blob);
    blobUrlMap.set(key, objUrl);
    return objUrl;
}

export async function getCachedTileBlob(z: number, x: number, y: number, lang?: MapTileLang): Promise<Blob | null> {
    const key = buildTileKey(z, x, y, lang);
    const mem = memoryBlobs.get(key);
    if (mem) return mem;
    const stored = await readTileBlobFromStores(key);
    if (stored) {
        memoryBlobs.set(key, stored);
        keySizeMap.set(key, stored.size);
    }
    return stored;
}

export function getCachedTileObjectUrlSync(z: number, x: number, y: number, lang?: MapTileLang): string | null {
    const key = buildTileKey(z, x, y, lang);
    const cachedUrl = blobUrlMap.get(key);
    if (cachedUrl) return cachedUrl;
    const blob = memoryBlobs.get(key);
    return blob ? getOrCreateObjectUrl(key, blob) : null;
}

export async function getCachedTileObjectUrl(z: number, x: number, y: number, lang?: MapTileLang): Promise<string | null> {
    const key = buildTileKey(z, x, y, lang);
    const cachedUrl = blobUrlMap.get(key);
    if (cachedUrl) return cachedUrl;
    const blob = await getCachedTileBlob(z, x, y, lang);
    if (!blob) return null;
    return getOrCreateObjectUrl(key, blob);
}

export async function getOverzoomTile(z: number, x: number, y: number, maxDepth = DEFAULT_OVERZOOM_MAX_DEPTH, lang?: MapTileLang): Promise<ResolvedTileResult | null> {
    await ensureIndexHydrated();
    return resolveOverzoomTile(keySizeMap, (pz, px, py) => getCachedTileBlob(pz, px, py, lang), z, x, y, maxDepth, lang);
}

export async function fetchAndCacheTile(
    z: number, x: number, y: number,
    opts?: { signal?: AbortSignal; fetchFn?: (input: string, init?: RequestInit) => Promise<Response>; tileUrlBuilder?: (z: number, x: number, y: number) => string; lang?: MapTileLang }
): Promise<number> {
    await ensureIndexHydrated();
    const key = buildTileKey(z, x, y, opts?.lang);
    const existingSize = keySizeMap.get(key);
    if (existingSize !== undefined && existingSize > 0) return existingSize;

    const pending = inFlightMap.get(key);
    if (pending) return pending;

    const doFetch = opts?.fetchFn || ((u: string, i?: RequestInit) => fetch(u, i));
    const url = opts?.tileUrlBuilder ? opts.tileUrlBuilder(z, x, y) : buildTileFetchUrl(z, x, y, opts?.lang);

    const task = (async () => {
        let size = 0;
        try {
            const res = await fetchWithFailFastTimeout(url, { signal: opts?.signal, mode: 'cors' }, FAIL_FAST_TIMEOUT_MS, doFetch);
            if (res.ok) {
                const blob = await res.blob();
                if (blob && blob.size > 0) {
                    memoryBlobs.set(key, blob);
                    keySizeMap.set(key, blob.size);
                    await writeTileBlobToStores({ key, z, x, y, blob, size: blob.size, updatedAt: Date.now() });
                    size = blob.size;
                }
            }
        } catch {
            size = 0;
        }
        inFlightMap.delete(key);
        return size;
    })();

    inFlightMap.set(key, task);
    return task;
}

export async function runtimeCacheTile(z: number, x: number, y: number, lang?: MapTileLang): Promise<void> {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    await fetchAndCacheTile(z, x, y, { lang });
}

export async function precacheAreaTiles(points: LatLngPoint[], opts: PrecacheOptions = {}): Promise<PrecacheResult> {
    await ensureIndexHydrated();
    return runAreaTilesPrecache(points, opts, {
        keySizeMap,
        regionMetaMap,
        fetchTile: fetchAndCacheTile
    });
}

export async function getRegionMeta(tripId: string): Promise<OfflineMapRegionMeta | null> {
    const mem = regionMetaMap.get(tripId);
    if (mem) return mem;
    const stored = await readRegionMetaFromIndexedDb(tripId);
    if (stored) regionMetaMap.set(tripId, stored);
    return stored;
}

export async function inspectCachedArea(points: LatLngPoint[], marginKm = DEFAULT_PRECACHE_MARGIN_KM, lang?: MapTileLang): Promise<CachedZoomRange | null> {
    await ensureIndexHydrated();
    const bounds = computePaddedBounds(points, marginKm);
    if (!bounds) return null;
    return computeCachedZoomRangeForBounds(keySizeMap, bounds, 9, 18, lang);
}

function revokeObjectUrl(url: string): void {
    if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
        try { URL.revokeObjectURL(url); } catch { /* ignore */ }
    }
}

export async function deleteCachedArea(points: LatLngPoint[], tripId?: string, marginKm = DEFAULT_PRECACHE_MARGIN_KM, lang?: MapTileLang): Promise<number> {
    await ensureIndexHydrated();
    const bounds = computePaddedBounds(points, marginKm);
    if (!bounds) return 0;

    const keysToDelete = filterCachedKeysInBounds(keySizeMap, bounds, 9, 18, lang);
    const regionKey = resolveRegionKey(bounds, tripId, lang);
    for (const key of keysToDelete) {
        const objUrl = blobUrlMap.get(key);
        if (objUrl) revokeObjectUrl(objUrl);
        blobUrlMap.delete(key);
        memoryBlobs.delete(key);
        keySizeMap.delete(key);
    }
    clearOverzoomTileCache();
    regionMetaMap.delete(regionKey);
    await deleteTilesAndRegionFromStores(keysToDelete, regionKey);
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('tp:map-tiles-updated'));
    return keysToDelete.length;
}

export async function clearMapTileCache(): Promise<void> {
    for (const url of blobUrlMap.values()) revokeObjectUrl(url);
    blobUrlMap.clear();
    memoryBlobs.clear();
    keySizeMap.clear();
    regionMetaMap.clear();
    inFlightMap.clear();
    clearOverzoomTileCache();
    isIndexHydrated = false;
    await clearTileStores();
}
