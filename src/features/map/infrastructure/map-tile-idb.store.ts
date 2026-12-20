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
const OFFLINE_MAPS_DB_VERSION = 1;
const STORE_TILES = 'tiles';
const STORE_REGIONS = 'regions';
const TILE_CACHE_API = 'tp-map-tiles-v1';

function openTileDb(): Promise<IDBDatabase | null> {
    if (typeof indexedDB === 'undefined') return Promise.resolve(null);
    return new Promise(resolve => {
        try {
            const req = indexedDB.open(OFFLINE_MAPS_DB_NAME, OFFLINE_MAPS_DB_VERSION);
            req.onupgradeneeded = () => {
                const db = req.result;
                if (!db.objectStoreNames.contains(STORE_TILES)) {
                    db.createObjectStore(STORE_TILES, { keyPath: 'key' });
                }
                if (!db.objectStoreNames.contains(STORE_REGIONS)) {
                    db.createObjectStore(STORE_REGIONS, { keyPath: 'tripId' });
                }
            };
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => resolve(null);
        } catch {
            resolve(null);
        }
    });
}

export async function loadTileIndexFromIdb(target: Map<string, number>): Promise<void> {
    const db = await openTileDb();
    if (!db) return;
    await new Promise<void>(resolve => {
        let done = false;
        const finish = () => {
            if (done) return;
            done = true;
            try { db.close(); } catch { /* ignore */ }
            resolve();
        };
        try {
            const tx = db.transaction(STORE_TILES, 'readonly');
            const req = tx.objectStore(STORE_TILES).openCursor();
            req.onsuccess = () => {
                const cursor = req.result;
                if (!cursor) { finish(); return; }
                const rec = cursor.value as Partial<TileRecord>;
                if (rec.key) target.set(rec.key, Number(rec.size || rec.blob?.size || 0));
                cursor.continue();
            };
            req.onerror = finish;
            tx.onabort = finish;
        } catch {
            finish();
        }
    });
}

export async function readTileBlobFromStores(key: string): Promise<Blob | null> {
    const db = await openTileDb();
    if (db) {
        const fromIdb = await new Promise<Blob | null>(resolve => {
            let done = false;
            const finish = (val: Blob | null) => {
                if (done) return;
                done = true;
                try { db.close(); } catch { /* ignore */ }
                resolve(val);
            };
            try {
                const tx = db.transaction(STORE_TILES, 'readonly');
                const req = tx.objectStore(STORE_TILES).get(key);
                req.onsuccess = () => {
                    const rec = req.result as TileRecord | undefined;
                    finish(rec?.blob instanceof Blob ? rec.blob : null);
                };
                req.onerror = () => finish(null);
                tx.onabort = () => finish(null);
            } catch {
                finish(null);
            }
        });
        if (fromIdb) return fromIdb;
    }

    if (typeof caches !== 'undefined') {
        try {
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
        await new Promise<void>(resolve => {
            let done = false;
            const finish = () => {
                if (done) return;
                done = true;
                try { db.close(); } catch { /* ignore */ }
                resolve();
            };
            try {
                const tx = db.transaction(STORE_TILES, 'readwrite');
                tx.objectStore(STORE_TILES).put(rec);
                tx.oncomplete = finish;
                tx.onerror = finish;
                tx.onabort = finish;
            } catch {
                finish();
            }
        });
    }

    if (typeof caches !== 'undefined') {
        try {
            const cache = await caches.open(TILE_CACHE_API);
            await cache.put(
                `https://tp-tile-cache.local/${rec.key}.png`,
                new Response(rec.blob, { headers: { 'Content-Type': rec.blob.type || 'image/png' } })
            );
        } catch { /* ignore */ }
    }
}

export async function writeRegionMetaToIdb(meta: OfflineMapRegionMeta): Promise<void> {
    const db = await openTileDb();
    if (!db) return;
    await new Promise<void>(resolve => {
        let done = false;
        const finish = () => {
            if (done) return;
            done = true;
            try { db.close(); } catch { /* ignore */ }
            resolve();
        };
        try {
            const tx = db.transaction(STORE_REGIONS, 'readwrite');
            tx.objectStore(STORE_REGIONS).put(meta);
            tx.oncomplete = finish;
            tx.onerror = finish;
            tx.onabort = finish;
        } catch {
            finish();
        }
    });
}

export async function readRegionMetaFromIdb(tripId: string): Promise<OfflineMapRegionMeta | null> {
    const db = await openTileDb();
    if (!db) return null;
    return new Promise<OfflineMapRegionMeta | null>(resolve => {
        let done = false;
        const finish = (val: OfflineMapRegionMeta | null) => {
            if (done) return;
            done = true;
            try { db.close(); } catch { /* ignore */ }
            resolve(val);
        };
        try {
            const tx = db.transaction(STORE_REGIONS, 'readonly');
            const req = tx.objectStore(STORE_REGIONS).get(tripId);
            req.onsuccess = () => finish((req.result as OfflineMapRegionMeta | undefined) || null);
            req.onerror = () => finish(null);
            tx.onabort = () => finish(null);
        } catch {
            finish(null);
        }
    });
}

export async function deleteTilesAndRegionFromStores(tileKeys: string[], tripId?: string): Promise<void> {
    const db = await openTileDb();
    if (db) {
        await new Promise<void>(resolve => {
            let done = false;
            const finish = () => {
                if (done) return;
                done = true;
                try { db.close(); } catch { /* ignore */ }
                resolve();
            };
            try {
                const tx = db.transaction([STORE_TILES, STORE_REGIONS], 'readwrite');
                const tileStore = tx.objectStore(STORE_TILES);
                for (const key of tileKeys) tileStore.delete(key);
                if (tripId) tx.objectStore(STORE_REGIONS).delete(tripId);
                tx.oncomplete = finish;
                tx.onerror = finish;
                tx.onabort = finish;
            } catch {
                finish();
            }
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
        await new Promise<void>(resolve => {
            let done = false;
            const finish = () => {
                if (done) return;
                done = true;
                try { db.close(); } catch { /* ignore */ }
                resolve();
            };
            try {
                const tx = db.transaction([STORE_TILES, STORE_REGIONS], 'readwrite');
                tx.objectStore(STORE_TILES).clear();
                tx.objectStore(STORE_REGIONS).clear();
                tx.oncomplete = finish;
                tx.onerror = finish;
                tx.onabort = finish;
            } catch {
                finish();
            }
        });
    }
    if (typeof caches !== 'undefined') {
        try { await caches.delete(TILE_CACHE_API); } catch { /* ignore */ }
    }
}
