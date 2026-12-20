import { FAIL_FAST_TIMEOUT_MS, fetchWithFailFastTimeout } from '../core';

export type PlaceImageSource =
    | 'osm-tag'
    | 'wikimedia-geosearch'
    | 'wikimedia-commons'
    | 'wikipedia-en'
    | 'wikipedia-vi'
    | 'food-keyword'
    | 'mapillary'
    | 'local-fallback';

export interface CachedPlaceImageEntry {
    ts: number;
    url: string;
    urls?: string[];
    source: PlaceImageSource;
}

const IMAGE_CACHE_KEY = 'tp_place_image_cache_v4';
const IMAGE_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_LOCAL_ENTRIES = 200;

const IDB_NAME = 'travel-planner-image-cache-v3';
const IDB_VERSION = 1;
const STORE_URLS = 'urls';
const STORE_BLOBS = 'blobs';
const MEDIA_CACHE_NAME = 'tp-offline-media-v1';

const memUrlCache = new Map<string, CachedPlaceImageEntry>();
const memBlobUrlCache = new Map<string, string>();

function openImageCacheDb(): Promise<IDBDatabase | null> {
    if (typeof indexedDB === 'undefined') return Promise.resolve(null);
    return new Promise(resolve => {
        try {
            const req = indexedDB.open(IDB_NAME, IDB_VERSION);
            req.onupgradeneeded = () => {
                const db = req.result;
                if (!db.objectStoreNames.contains(STORE_URLS)) {
                    db.createObjectStore(STORE_URLS, { keyPath: 'key' });
                }
                if (!db.objectStoreNames.contains(STORE_BLOBS)) {
                    db.createObjectStore(STORE_BLOBS, { keyPath: 'url' });
                }
            };
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => resolve(null);
        } catch {
            resolve(null);
        }
    });
}

function readLocalStorageEntry(storeKey: string, key: string, now: number): CachedPlaceImageEntry | null {
    if (typeof localStorage === 'undefined') return null;
    try {
        const raw = localStorage.getItem(storeKey);
        if (!raw) return null;
        const bag = JSON.parse(raw) as Record<string, CachedPlaceImageEntry>;
        const hit = bag[key];
        if (!hit || !hit.url || now - hit.ts >= IMAGE_CACHE_TTL_MS) return null;
        return hit;
    } catch {
        return null;
    }
}

export function readPlaceImageCacheSync(key: string, now: number): CachedPlaceImageEntry | null {
    const mem = memUrlCache.get(key);
    if (mem && now - mem.ts < IMAGE_CACHE_TTL_MS) return mem;
    const lsHit = readLocalStorageEntry(IMAGE_CACHE_KEY, key, now);
    if (lsHit) {
        memUrlCache.set(key, lsHit);
        return lsHit;
    }
    return null;
}

export async function readPlaceImageCache(key: string, now: number): Promise<CachedPlaceImageEntry | null> {
    const syncHit = readPlaceImageCacheSync(key, now);
    if (syncHit) return syncHit;

    const db = await openImageCacheDb();
    if (!db) return null;
    return new Promise(resolve => {
        let settled = false;
        const done = (val: CachedPlaceImageEntry | null) => {
            if (settled) return;
            settled = true;
            try { db.close(); } catch { /* ignore */ }
            if (val) memUrlCache.set(key, val);
            resolve(val);
        };
        try {
            const tx = db.transaction(STORE_URLS, 'readonly');
            const req = tx.objectStore(STORE_URLS).get(key);
            req.onsuccess = () => {
                const row = req.result as (CachedPlaceImageEntry & { key: string }) | undefined;
                if (row && row.url && now - row.ts < IMAGE_CACHE_TTL_MS) {
                    const urls = Array.isArray(row.urls) && row.urls.length > 0 ? row.urls : [row.url];
                    done({ ts: row.ts, url: row.url, urls, source: row.source });
                } else {
                    done(null);
                }
            };
            req.onerror = () => done(null);
            tx.onabort = () => done(null);
        } catch {
            done(null);
        }
    });
}

export function writePlaceImageCache(key: string, entry: CachedPlaceImageEntry): void {
    memUrlCache.set(key, entry);
    if (typeof localStorage !== 'undefined') {
        try {
            const raw = localStorage.getItem(IMAGE_CACHE_KEY);
            const bag = raw ? (JSON.parse(raw) as Record<string, CachedPlaceImageEntry>) : {};
            bag[key] = entry;
            const keys = Object.keys(bag);
            if (keys.length > MAX_LOCAL_ENTRIES) {
                keys.sort((a, b) => (bag[a]?.ts || 0) - (bag[b]?.ts || 0));
                for (const old of keys.slice(0, keys.length - MAX_LOCAL_ENTRIES)) delete bag[old];
            }
            localStorage.setItem(IMAGE_CACHE_KEY, JSON.stringify(bag));
        } catch {
            // Ignore storage quota errors.
        }
    }
    void openImageCacheDb().then(db => {
        if (!db) return;
        try {
            const tx = db.transaction(STORE_URLS, 'readwrite');
            tx.objectStore(STORE_URLS).put({ key, ...entry });
            tx.oncomplete = () => { try { db.close(); } catch { /* ignore */ } };
            tx.onerror = () => { try { db.close(); } catch { /* ignore */ } };
            tx.onabort = () => { try { db.close(); } catch { /* ignore */ } };
        } catch {
            try { db.close(); } catch { /* ignore */ }
        }
    });
}

export function clearPlaceImageCache(): void {
    memUrlCache.clear();
    memBlobUrlCache.clear();
    if (typeof localStorage !== 'undefined') {
        try {
            localStorage.removeItem(IMAGE_CACHE_KEY);
        } catch {
            // Ignore storage errors.
        }
    }
}

export async function saveImageBlobOffline(url: string, blob: Blob): Promise<void> {
    if (typeof caches !== 'undefined') {
        try {
            const cache = await caches.open(MEDIA_CACHE_NAME);
            await cache.put(url, new Response(blob, { headers: { 'Content-Type': blob.type || 'image/jpeg' } }));
        } catch {
            // Ignore Cache API quota errors.
        }
    }
    const db = await openImageCacheDb();
    if (!db) return;
    await new Promise<void>(resolve => {
        let settled = false;
        const done = () => {
            if (settled) return;
            settled = true;
            try { db.close(); } catch { /* ignore */ }
            resolve();
        };
        try {
            const tx = db.transaction(STORE_BLOBS, 'readwrite');
            tx.objectStore(STORE_BLOBS).put({ url, blob, ts: Date.now() });
            tx.oncomplete = done;
            tx.onerror = done;
            tx.onabort = done;
        } catch {
            done();
        }
    });
}

export async function getCachedImageBlobUrl(remoteUrl: string): Promise<string | null> {
    const clean = String(remoteUrl || '').trim();
    if (!clean || clean.startsWith('blob:')) return clean || null;
    const hit = memBlobUrlCache.get(clean);
    if (hit) return hit;
    if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return null;

    const db = await openImageCacheDb();
    if (!db) return null;
    return new Promise(resolve => {
        let settled = false;
        const done = (val: string | null) => {
            if (settled) return;
            settled = true;
            try { db.close(); } catch { /* ignore */ }
            resolve(val);
        };
        try {
            const tx = db.transaction(STORE_BLOBS, 'readonly');
            const req = tx.objectStore(STORE_BLOBS).get(clean);
            req.onsuccess = () => {
                const row = req.result as { url: string; blob?: Blob } | undefined;
                if (row?.blob) {
                    const objUrl = URL.createObjectURL(row.blob);
                    memBlobUrlCache.set(clean, objUrl);
                    done(objUrl);
                } else {
                    done(null);
                }
            };
            req.onerror = () => done(null);
            tx.onabort = () => done(null);
        } catch {
            done(null);
        }
    });
}

export async function precachePlaceImageBlobs(
    urls: string[],
    opts: {
        fetchFn?: (input: string, init?: RequestInit) => Promise<Response>;
        signal?: AbortSignal;
        maxImages?: number;
    } = {}
): Promise<{ savedCount: number; savedBytes: number }> {
    const doFetch = opts.fetchFn || ((u: string, i?: RequestInit) => fetch(u, i));
    const maxImages = opts.maxImages ?? 30;
    const unique: string[] = [];
    const seen = new Set<string>();
    for (const raw of urls) {
        const clean = String(raw || '').trim();
        if (!/^https?:\/\/.+/i.test(clean) || seen.has(clean)) continue;
        seen.add(clean);
        unique.push(clean);
        if (unique.length >= maxImages) break;
    }
    if (unique.length === 0) return { savedCount: 0, savedBytes: 0 };

    let savedCount = 0;
    let savedBytes = 0;
    const queue = [...unique];
    const worker = async () => {
        while (queue.length > 0 && !opts.signal?.aborted) {
            const url = queue.shift();
            if (!url) break;
            try {
                const res = await fetchWithFailFastTimeout(url, { signal: opts.signal, mode: 'cors' }, FAIL_FAST_TIMEOUT_MS, doFetch);
                if (!res.ok) continue;
                const blob = await res.blob();
                if (!blob || blob.size === 0) continue;
                await saveImageBlobOffline(url, blob);
                savedCount++;
                savedBytes += blob.size;
            } catch {
                // Skip individual failed image fetch.
            }
        }
    };
    const concurrency = Math.min(4, unique.length);
    await Promise.all(Array.from({ length: concurrency }, () => worker()));
    return { savedCount, savedBytes };
}
