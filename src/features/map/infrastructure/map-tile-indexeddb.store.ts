import { openIndexedDb, runIndexedDbCursor, runIndexedDbRead, runIndexedDbWrite } from '../../../common';
import type { GeoBounds } from '../domain/map-tile-bounds.helper';

export interface TileRecord {
    key: string;
    z: number;
    x: number;
    y: number;
    blob: Blob;
    size: number;
    updatedAt: number;
}

export interface OfflineMapRegionMeta {
    tripId: string;
    bounds: GeoBounds;
    minZoom: number;
    maxZoom: number;
    tileCount: number;
    sizeBytes: number;
    updatedAt: number;
}

export const OFFLINE_MAPS_DB_NAME = 'du-hi-offline-maps';
export const OFFLINE_MAPS_DB_VERSION = 2;
const STORE_TILES = 'tiles';
const STORE_REGIONS = 'regions';
export const TILE_CACHE_API = 'tp-map-tiles-v2';
const LEGACY_TILE_CACHE_API = 'tp-map-tiles-v1';
let hasTileCacheStorage: boolean | null = null;
let tileCacheHasPromise: Promise<boolean> | null = null;

async function checkTileCacheExists(): Promise<boolean> {
    if (hasTileCacheStorage !== null) return hasTileCacheStorage;
    if (typeof caches === 'undefined' || typeof caches.has !== 'function') return true;
    if (!tileCacheHasPromise) {
        tileCacheHasPromise = caches.has(TILE_CACHE_API)
            .then(hasCache => { hasTileCacheStorage = hasCache; return hasCache; })
            .catch(() => false)
            .finally(() => { tileCacheHasPromise = null; });
    }
    return tileCacheHasPromise;
}

function openTileDb(): Promise<IDBDatabase | null> {
    return openIndexedDb(OFFLINE_MAPS_DB_NAME, OFFLINE_MAPS_DB_VERSION, (db, oldVersion) => {
        const isLegacyUpgrade = oldVersion > 0 && oldVersion < OFFLINE_MAPS_DB_VERSION;
        if (isLegacyUpgrade && typeof caches !== 'undefined' && typeof caches.delete === 'function') {
            caches.delete(LEGACY_TILE_CACHE_API).catch(() => undefined);
        }
        if (!db.objectStoreNames.contains(STORE_TILES)) {
            db.createObjectStore(STORE_TILES, { keyPath: 'key' });
        } else if (isLegacyUpgrade) {
            db.deleteObjectStore(STORE_TILES);
            db.createObjectStore(STORE_TILES, { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains(STORE_REGIONS)) {
            db.createObjectStore(STORE_REGIONS, { keyPath: 'tripId' });
        } else if (isLegacyUpgrade) {
            db.deleteObjectStore(STORE_REGIONS);
            db.createObjectStore(STORE_REGIONS, { keyPath: 'tripId' });
        }
    });
}

export async function loadTileIndexFromIndexedDb(target: Map<string, number>): Promise<void> {
    const db = await openTileDb();
    if (!db) return;
    await runIndexedDbCursor(db, STORE_TILES, value => {
        const rec = value as Partial<TileRecord>;
        if (rec.key) target.set(rec.key, Number(rec.size || rec.blob?.size || 0));
    });
}

export async function readTileBlobFromStores(key: string): Promise<Blob | null> {
    const db = await openTileDb();
    if (db) {
        const rec = await runIndexedDbRead<TileRecord | undefined>(
            db,
            STORE_TILES,
            store => store.get(key),
            undefined
        );
        if (rec?.blob instanceof Blob) return rec.blob;
    }

    if (typeof caches !== 'undefined') {
        try {
            if (!(await checkTileCacheExists())) return null;
            const cache = await caches.open(TILE_CACHE_API);
            const res = await cache.match(`https://tp-tile-cache.local/${key}.png`);
            if (res && res.ok) {
                const blob = await res.blob();
                if (blob.size > 0) return blob;
            }
        } catch { /* ignore */ }
    }
    return null;
}

export async function writeTileBlobToStores(rec: TileRecord): Promise<void> {
    const db = await openTileDb();
    if (db) {
        await runIndexedDbWrite(db, STORE_TILES, tx => {
            tx.objectStore(STORE_TILES).put(rec);
        });
    }

    if (typeof caches !== 'undefined') {
        try {
            hasTileCacheStorage = true;
            const cache = await caches.open(TILE_CACHE_API);
            await cache.put(
                `https://tp-tile-cache.local/${rec.key}.png`,
                new Response(rec.blob, { headers: { 'Content-Type': rec.blob.type || 'image/png' } })
            );
        } catch { /* ignore */ }
    }
}

export async function writeRegionMetaToIndexedDb(meta: OfflineMapRegionMeta): Promise<void> {
    const db = await openTileDb();
    if (!db) return;
    await runIndexedDbWrite(db, STORE_REGIONS, tx => {
        tx.objectStore(STORE_REGIONS).put(meta);
    });
}

export async function readRegionMetaFromIndexedDb(tripId: string): Promise<OfflineMapRegionMeta | null> {
    const db = await openTileDb();
    if (!db) return null;
    const rec = await runIndexedDbRead<OfflineMapRegionMeta | undefined>(
        db,
        STORE_REGIONS,
        store => store.get(tripId),
        undefined
    );
    return rec || null;
}

export async function deleteTilesAndRegionFromStores(tileKeys: string[], tripId?: string): Promise<void> {
    const db = await openTileDb();
    if (db) {
        await runIndexedDbWrite(db, [STORE_TILES, STORE_REGIONS], tx => {
            const tileStore = tx.objectStore(STORE_TILES);
            for (const key of tileKeys) tileStore.delete(key);
            if (tripId) tx.objectStore(STORE_REGIONS).delete(tripId);
        });
    }
    if (typeof caches !== 'undefined' && tileKeys.length > 0) {
        try {
            const cache = await caches.open(TILE_CACHE_API);
            await Promise.all(tileKeys.map(k => cache.delete(`https://tp-tile-cache.local/${k}.png`)));
        } catch { /* ignore */ }
    }
}

export async function clearTileStores(): Promise<void> {
    const db = await openTileDb();
    if (db) {
        await runIndexedDbWrite(db, [STORE_TILES, STORE_REGIONS], tx => {
            tx.objectStore(STORE_TILES).clear();
            tx.objectStore(STORE_REGIONS).clear();
        });
    }
    if (typeof caches !== 'undefined') {
        hasTileCacheStorage = false;
        try { await caches.delete(TILE_CACHE_API); } catch { /* ignore */ }
    }
}
