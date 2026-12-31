import {
    fetchWithTimeout,
    lsGetJson,
    lsReadTtlBagEntry,
    lsRemove,
    lsWriteTtlBagEntry,
    openIndexedDb,
    runIndexedDbRead,
    runIndexedDbWrite
} from '../common';
import { FAIL_FAST_TIMEOUT_MS } from '../core';

export type PlaceImageSource =
    | 'osm-tag'
    | 'wikidata-entity'
    | 'wikimedia-geosearch'
    | 'wikimedia-commons'
    | 'wikipedia-en'
    | 'wikipedia-zh'
    | 'wikipedia-vi'
    | 'food-keyword'
    | 'mapillary'
    | 'local-fallback';

export interface CachedPlaceImageEntry {
    ts: number;
    url: string;
    urls?: string[];
    source: PlaceImageSource;
    isPartial?: boolean;
}

export const CACHE_VERSION = 13;
const IMAGE_CACHE_KEY = `tp_place_image_cache_v${CACHE_VERSION}`;
const IMAGE_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_LOCAL_ENTRIES = 200;

const IDB_NAME = `travel-planner-image-cache-v${CACHE_VERSION}`;
const IDB_VERSION = 1;
const STORE_URLS = 'urls';
const STORE_BLOBS = 'blobs';
const MEDIA_CACHE_NAME = 'tp-offline-media-v1';

const memUrlCache = new Map<string, CachedPlaceImageEntry>();
const memBlobUrlCache = new Map<string, string>();

function openImageCacheDb(): Promise<IDBDatabase | null> {
    return openIndexedDb(IDB_NAME, IDB_VERSION, db => {
        if (!db.objectStoreNames.contains(STORE_URLS)) {
            db.createObjectStore(STORE_URLS, { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains(STORE_BLOBS)) {
            db.createObjectStore(STORE_BLOBS, { keyPath: 'url' });
        }
    });
}

function readLocalStorageEntry(storeKey: string, key: string, now: number): CachedPlaceImageEntry | null {
    const hit = lsReadTtlBagEntry<CachedPlaceImageEntry>(storeKey, key, IMAGE_CACHE_TTL_MS, now);
    return hit && hit.url ? hit : null;
}

export function stableHash(str: string): number {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
        h ^= str.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return Math.abs(h);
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

export function buildPlaceImageCacheKey(input: {
    category?: string;
    name: string;
    destination?: string;
    lat?: number;
    lng?: number;
    osmTags?: Record<string, string>;
}): string {
    const tags = input.osmTags || {};
    const coordKey = Number.isFinite(input.lat) && Number.isFinite(input.lng)
        ? `${Number(input.lat).toFixed(4)},${Number(input.lng).toFixed(4)}`
        : '';
    return [
        input.category || 'play',
        String(input.name || '').normalize('NFC').trim().toLowerCase(),
        String(input.destination || '').normalize('NFC').trim().toLowerCase(),
        coordKey,
        tags.image || '',
        tags.wikimedia_commons || '',
        tags.wikipedia || '',
        tags.wikidata || ''
    ].join('|');
}

export function findCachedPlaceImageUrlSync(
    name: string,
    destination = '',
    now: number = Date.now()
): string {
    const norm = (s: string) => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
    const targetName = norm(name);
    if (!targetName) return '';
    const targetDest = norm(destination);
    const searchBag = (entries: Iterable<[string, CachedPlaceImageEntry]>): string => {
        let bestUrl = '';
        for (const [key, entry] of entries) {
            if (!entry || now - entry.ts >= IMAGE_CACHE_TTL_MS) continue;
            const parts = key.split('|');
            if (norm(parts[1] || '') !== targetName) continue;
            const keyDest = norm(parts[2] || '');
            if (targetDest && keyDest && keyDest !== targetDest) continue;
            const candidate = (Array.isArray(entry.urls) && entry.urls[0]) || entry.url || '';
            if (/^(https?:\/\/|blob:)/i.test(candidate)) {
                if (targetDest && keyDest === targetDest) return candidate;
                if (!bestUrl) bestUrl = candidate;
            }
        }
        return bestUrl;
    };
    const memHit = searchBag(memUrlCache.entries());
    if (memHit) return memHit;
    const lsBag = lsGetJson<Record<string, CachedPlaceImageEntry>>(IMAGE_CACHE_KEY, {});
    const lsEntries = Object.entries(lsBag || {});
    if (lsEntries.length === 0) return '';
    const lsHit = searchBag(lsEntries);
    if (lsHit) {
        for (const [k, v] of lsEntries) {
            if (v && now - v.ts < IMAGE_CACHE_TTL_MS && !memUrlCache.has(k)) memUrlCache.set(k, v);
        }
    }
    return lsHit;
}

export async function readPlaceImageCache(key: string, now: number): Promise<CachedPlaceImageEntry | null> {
    const syncHit = readPlaceImageCacheSync(key, now);
    if (syncHit) return syncHit;

    const db = await openImageCacheDb();
    if (!db) return null;
    const row = await runIndexedDbRead<(CachedPlaceImageEntry & { key: string }) | undefined>(
        db,
        STORE_URLS,
        store => store.get(key),
        undefined
    );
    if (row && row.url && now - row.ts < IMAGE_CACHE_TTL_MS) {
        const urls = Array.isArray(row.urls) && row.urls.length > 0 ? row.urls : [row.url];
        const entry: CachedPlaceImageEntry = { ts: row.ts, url: row.url, urls, source: row.source };
        memUrlCache.set(key, entry);
        return entry;
    }
    return null;
}

export function writePlaceImageCache(key: string, entry: CachedPlaceImageEntry): void {
    memUrlCache.set(key, entry);
    lsWriteTtlBagEntry(IMAGE_CACHE_KEY, key, entry, MAX_LOCAL_ENTRIES);
    void openImageCacheDb().then(db => {
        if (!db) return;
        return runIndexedDbWrite(db, STORE_URLS, tx => {
            tx.objectStore(STORE_URLS).put({ key, ...entry });
        });
    });
}

export function clearPlaceImageCache(): void {
    memUrlCache.clear();
    memBlobUrlCache.clear();
    lsRemove(IMAGE_CACHE_KEY);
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
    await runIndexedDbWrite(db, STORE_BLOBS, tx => {
        tx.objectStore(STORE_BLOBS).put({ url, blob, ts: Date.now() });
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
    const row = await runIndexedDbRead<{ url: string; blob?: Blob } | undefined>(
        db,
        STORE_BLOBS,
        store => store.get(clean),
        undefined
    );
    if (row?.blob) {
        const objUrl = URL.createObjectURL(row.blob);
        memBlobUrlCache.set(clean, objUrl);
        return objUrl;
    }
    return null;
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
            const url = queue.shift()!;
            try {
                const res = await fetchWithTimeout(url, { signal: opts.signal, mode: 'cors' }, FAIL_FAST_TIMEOUT_MS, doFetch);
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
