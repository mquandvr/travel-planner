import {
    DEFAULT_PRECACHE_MARGIN_KM, computeCachedZoomRangeForBounds,
    computePaddedBounds, enumerateTilesForBounds
} from '../domain/map-tile-bounds.helper';
import type { CachedZoomRange, GeoBounds, LatLngPoint, MapTileLang } from '../domain/map-tile-bounds.helper';
import { SMART_PRECACHE_MAX_TILES, enumerateSmartTripTiles } from '../domain/map-smart-tiles.helper';
import { writeRegionMetaToIndexedDb } from './map-tile-indexeddb.store';
import type { OfflineMapRegionMeta } from './map-tile-indexeddb.store';

export interface PrecacheProgress {
    completed: number;
    total: number;
    percent: number;
    savedBytes: number;
    failed: number;
}

export interface PrecacheResult extends PrecacheProgress {
    isCancelled: boolean;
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
    lang?: MapTileLang;
}

export function resolveRegionKey(bounds: GeoBounds, tripId?: string, lang?: MapTileLang): string {
    const base = tripId && tripId.trim()
        ? tripId.trim()
        : `area:${bounds.minLat.toFixed(3)},${bounds.minLng.toFixed(3)},${bounds.maxLat.toFixed(3)},${bounds.maxLng.toFixed(3)}`;
    return lang ? `${base}:${lang}` : base;
}

function defaultDelay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
}

export async function runAreaTilesPrecache(
    points: LatLngPoint[],
    opts: PrecacheOptions,
    deps: {
        keySizeMap: ReadonlyMap<string, number>;
        regionMetaMap: Map<string, OfflineMapRegionMeta>;
        fetchTile: (
            z: number,
            x: number,
            y: number,
            tileOpts?: {
                signal?: AbortSignal;
                fetchFn?: (input: string, init?: RequestInit) => Promise<Response>;
                tileUrlBuilder?: (z: number, x: number, y: number) => string;
                lang?: MapTileLang;
            }
        ) => Promise<number>;
    }
): Promise<PrecacheResult> {
    const marginKm = opts.marginKm ?? DEFAULT_PRECACHE_MARGIN_KM;
    const bounds = computePaddedBounds(points, marginKm);
    if (!bounds) {
        return { completed: 0, total: 0, percent: 100, savedBytes: 0, failed: 0, isCancelled: false, range: null, regionMeta: null };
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
    let isCancelled = false;

    const emit = () => {
        const percent = total > 0 ? Math.min(100, Math.round((completed / total) * 100)) : 100;
        opts.onProgress?.({ completed, total, percent, savedBytes, failed });
    };
    emit();

    for (let i = 0; i < total; i += batchSize) {
        if (opts.signal?.aborted) { isCancelled = true; break; }
        const slice = tiles.slice(i, i + batchSize);
        const sizes = await Promise.all(
            slice.map(tk => deps.fetchTile(tk.z, tk.x, tk.y, {
                signal: opts.signal,
                fetchFn: opts.fetchFn,
                tileUrlBuilder: opts.tileUrlBuilder,
                lang: opts.lang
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

    const range = computeCachedZoomRangeForBounds(deps.keySizeMap, bounds, 9, 18, opts.lang);
    let regionMeta: OfflineMapRegionMeta | null = null;
    if (range) {
        const regionKey = resolveRegionKey(bounds, opts.tripId, opts.lang);
        regionMeta = {
            tripId: regionKey,
            bounds,
            minZoom: range.minZoom,
            maxZoom: range.maxZoom,
            tileCount: range.count,
            sizeBytes: range.totalBytes,
            updatedAt: Date.now()
        };
        deps.regionMetaMap.set(regionKey, regionMeta);
        await writeRegionMetaToIndexedDb(regionMeta);
    }

    if (typeof window !== 'undefined' && completed > 0) {
        window.dispatchEvent(new CustomEvent('tp:map-tiles-updated'));
    }
    const percent = total > 0 ? Math.min(100, Math.round((completed / total) * 100)) : 100;
    return { completed, total, percent, savedBytes, failed, isCancelled, range, regionMeta };
}
