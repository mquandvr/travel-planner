import { FAIL_FAST_TIMEOUT_MS, fetchWithFailFastTimeout } from '../../../core';
import {
    DEFAULT_PRECACHE_MARGIN_KM, buildTileKey, computeCachedZoomRangeForBounds,
    computePaddedBounds, enumerateTilesForBounds, filterCachedKeysInBounds
} from '../domain/map-tile-bounds.helper';
import type { CachedZoomRange, GeoBounds, LatLngPoint } from '../domain/map-tile-bounds.helper';
import { DEFAULT_OVERZOOM_MAX_DEPTH, SMART_PRECACHE_MAX_TILES, enumerateSmartTripTiles } from '../domain/map-smart-tiles.helper';
import { clearOverzoomTileCache, resolveOverzoomTile } from './map-tile-overzoom.helper';
import type { ResolvedTileResult } from './map-tile-overzoom.helper';
import {
    OFFLINE_MAPS_DB_NAME, clearTileStores, deleteTilesAndRegionFromStores, loadTileIndexFromIdb,
    readRegionMetaFromIdb, readTileBlobFromStores, writeRegionMetaToIdb, writeTileBlobToStores
} from './map-tile-idb.store';
import type { OfflineMapRegionMeta } from './map-tile-idb.store';

export { OFFLINE_MAPS_DB_NAME };
export type { OfflineMapRegionMeta, ResolvedTileResult };

export interface PrecacheProgress {
    completed: number;
    total: number;
    percent: number;
    savedBytes: number;
    failed: number;
}

export interface PrecacheResult extends PrecacheProgress {
    cancelled: boolean;
    range: CachedZoomRange | null;
    regionMeta: OfflineMapRegionMeta | null;
}

export interface PrecacheOptions {
    tripId?: string;
    marginKm?: number;
    detailRadiusKm?: number;
    zooms?: readonly number[];
    overviewZooms?: readonly number[];
    detailZooms?: readonly number[];
    maxTiles?: number;
    batchSize?: number;
    batchDelayMs?: number;
    signal?: AbortSignal;
    onProgress?: (progress: PrecacheProgress) => void;
    fetchFn?: (input: string, init?: RequestInit) => Promise<Response>;
    delayFn?: (ms: number) => Promise<void>;
    tileUrlBuilder?: (z: number, x: number, y: number) => string;
}

const memoryBlobs = new Map<string, Blob>();
const keySizeMap = new Map<string, number>();
const regionMetaMap = new Map<string, OfflineMapRegionMeta>();
const blobUrlMap = new Map<string, string>();
const inFlightMap = new Map<string, Promise<number>>();
let indexHydrated = false;
let indexHydratePromise: Promise<void> | null = null;

export function isLocalTileProxy(): boolean {
    const isProdBuild = typeof __TP_PROD_BUILD__ !== 'undefined' && Boolean(__TP_PROD_BUILD__);
    return !isProdBuild && typeof location !== 'undefined' && /^(localhost|127\.0\.0\.1)$/i.test(location.hostname);
}

export function buildTileFetchUrl(z: number, x: number, y: number): string {
    return isLocalTileProxy()
        ? `/api/map-tile/${z}/${x}/${y}.png?v=gm`
        : `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;
}

async function ensureIndexHydrated(): Promise<void> {
    if (indexHydrated) return;
    if (indexHydratePromise) return indexHydratePromise;
    indexHydratePromise = loadTileIndexFromIdb(keySizeMap)
        .then(() => { indexHydrated = true; })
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

export async function getCachedTileBlob(z: number, x: number, y: number): Promise<Blob | null> {
    const key = buildTileKey(z, x, y);
    const mem = memoryBlobs.get(key);
    if (mem) return mem;
    const stored = await readTileBlobFromStores(key);
    if (stored) {
        memoryBlobs.set(key, stored);
        keySizeMap.set(key, stored.size);
    }
    return stored;
}

export async function getCachedTileObjectUrl(z: number, x: number, y: number): Promise<string | null> {
    const key = buildTileKey(z, x, y);
    const cachedUrl = blobUrlMap.get(key);
    if (cachedUrl) return cachedUrl;
    const blob = await getCachedTileBlob(z, x, y);
    if (!blob) return null;
    return getOrCreateObjectUrl(key, blob);
}

export async function getOverzoomTile(z: number, x: number, y: number, maxDepth = DEFAULT_OVERZOOM_MAX_DEPTH): Promise<ResolvedTileResult | null> {
    await ensureIndexHydrated();
    return resolveOverzoomTile(keySizeMap, getCachedTileBlob, z, x, y, maxDepth);
}

export async function getCachedOrOverzoomTile(z: number, x: number, y: number, maxDepth = DEFAULT_OVERZOOM_MAX_DEPTH): Promise<ResolvedTileResult | null> {
    const exactUrl = await getCachedTileObjectUrl(z, x, y);
    if (exactUrl) return { url: exactUrl, overzoomed: false, parentZ: z, deltaZ: 0 };
    return getOverzoomTile(z, x, y, maxDepth);
}

export async function fetchAndCacheTile(
    z: number, x: number, y: number,
    opts?: { signal?: AbortSignal; fetchFn?: (input: string, init?: RequestInit) => Promise<Response>; tileUrlBuilder?: (z: number, x: number, y: number) => string }
): Promise<number> {
    await ensureIndexHydrated();
    const key = buildTileKey(z, x, y);
    const existingSize = keySizeMap.get(key);
    if (existingSize !== undefined && existingSize > 0) return existingSize;

    const pending = inFlightMap.get(key);
    if (pending) return pending;

    const doFetch = opts?.fetchFn || ((u: string, i?: RequestInit) => fetch(u, i));
    const url = (opts?.tileUrlBuilder || buildTileFetchUrl)(z, x, y);

    const task = (async () => {
        try {
            const res = await fetchWithFailFastTimeout(url, { signal: opts?.signal, mode: 'cors' }, FAIL_FAST_TIMEOUT_MS, doFetch);
            if (!res.ok) return 0;
            const blob = await res.blob();
            if (!blob || blob.size === 0) return 0;
            memoryBlobs.set(key, blob);
            keySizeMap.set(key, blob.size);
            await writeTileBlobToStores({ key, z, x, y, blob, size: blob.size, updatedAt: Date.now() });
            return blob.size;
        } catch {
            return 0;
        } finally {
            inFlightMap.delete(key);
        }
    })();

    inFlightMap.set(key, task);
    return task;
}

export async function runtimeCacheTile(z: number, x: number, y: number): Promise<void> {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    await fetchAndCacheTile(z, x, y);
}

function defaultDelay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
}

function resolveRegionKey(bounds: GeoBounds, tripId?: string): string {
    if (tripId && tripId.trim()) return tripId.trim();
    return `area:${bounds.minLat.toFixed(3)},${bounds.minLng.toFixed(3)},${bounds.maxLat.toFixed(3)},${bounds.maxLng.toFixed(3)}`;
}

export async function precacheAreaTiles(points: LatLngPoint[], opts: PrecacheOptions = {}): Promise<PrecacheResult> {
    await ensureIndexHydrated();
    const marginKm = opts.marginKm ?? DEFAULT_PRECACHE_MARGIN_KM;
    const bounds = computePaddedBounds(points, marginKm);
    if (!bounds) {
        return { completed: 0, total: 0, percent: 100, savedBytes: 0, failed: 0, cancelled: false, range: null, regionMeta: null };
    }

    const maxTiles = opts.maxTiles ?? SMART_PRECACHE_MAX_TILES;
    const tiles = opts.zooms
        ? enumerateTilesForBounds(bounds, opts.zooms, maxTiles)
        : enumerateSmartTripTiles(points, {
            overviewZooms: opts.overviewZooms,
            detailZooms: opts.detailZooms,
            overviewMarginKm: marginKm,
            detailRadiusKm: opts.detailRadiusKm,
            maxTiles
        });
    const total = tiles.length;
    const batchSize = Math.max(1, Math.min(8, opts.batchSize ?? 4));
    const batchDelayMs = Math.max(0, opts.batchDelayMs ?? 120);
    const wait = opts.delayFn || defaultDelay;

    let completed = 0;
    let savedBytes = 0;
    let failed = 0;
    let cancelled = false;

    const emit = () => {
        const percent = total > 0 ? Math.min(100, Math.round((completed / total) * 100)) : 100;
        opts.onProgress?.({ completed, total, percent, savedBytes, failed });
    };
    emit();

    for (let i = 0; i < total; i += batchSize) {
        if (opts.signal?.aborted) { cancelled = true; break; }
        const slice = tiles.slice(i, i + batchSize);
        const sizes = await Promise.all(
            slice.map(tk => fetchAndCacheTile(tk.z, tk.x, tk.y, {
                signal: opts.signal,
                fetchFn: opts.fetchFn,
                tileUrlBuilder: opts.tileUrlBuilder
            }))
        );
        for (const sz of sizes) {
            completed++;
            if (sz > 0) savedBytes += sz;
            else failed++;
        }
        emit();
        if (i + batchSize < total && batchDelayMs > 0 && !opts.signal?.aborted) await wait(batchDelayMs);
    }

    const range = computeCachedZoomRangeForBounds(keySizeMap, bounds);
    let regionMeta: OfflineMapRegionMeta | null = null;
    if (range) {
        const regionKey = resolveRegionKey(bounds, opts.tripId);
        regionMeta = {
            tripId: regionKey,
            bounds,
            minZoom: range.minZoom,
            maxZoom: range.maxZoom,
            tileCount: range.count,
            sizeBytes: range.totalBytes,
            updatedAt: Date.now()
        };
        regionMetaMap.set(regionKey, regionMeta);
        await writeRegionMetaToIdb(regionMeta);
    }

    if (typeof window !== 'undefined' && completed > 0) {
        window.dispatchEvent(new CustomEvent('tp:map-tiles-updated'));
    }
    const percent = total > 0 ? Math.min(100, Math.round((completed / total) * 100)) : 100;
    return { completed, total, percent, savedBytes, failed, cancelled, range, regionMeta };
}

export async function getRegionMeta(tripId: string): Promise<OfflineMapRegionMeta | null> {
    const mem = regionMetaMap.get(tripId);
    if (mem) return mem;
    const stored = await readRegionMetaFromIdb(tripId);
    if (stored) regionMetaMap.set(tripId, stored);
    return stored;
}

export async function inspectCachedArea(points: LatLngPoint[], marginKm = DEFAULT_PRECACHE_MARGIN_KM): Promise<CachedZoomRange | null> {
    await ensureIndexHydrated();
    const bounds = computePaddedBounds(points, marginKm);
    if (!bounds) return null;
    return computeCachedZoomRangeForBounds(keySizeMap, bounds);
}

function revokeObjectUrl(url: string): void {
    if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
        try { URL.revokeObjectURL(url); } catch { /* ignore */ }
    }
}

export async function deleteCachedArea(points: LatLngPoint[], tripId?: string, marginKm = DEFAULT_PRECACHE_MARGIN_KM): Promise<number> {
    await ensureIndexHydrated();
    const bounds = computePaddedBounds(points, marginKm);
    if (!bounds) return 0;

    const keysToDelete = filterCachedKeysInBounds(keySizeMap, bounds, 9, 18);
    const regionKey = resolveRegionKey(bounds, tripId);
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
    indexHydrated = false;
    await clearTileStores();
}
