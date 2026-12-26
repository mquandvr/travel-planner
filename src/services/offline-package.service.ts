import { fetchWithTimeout, openIndexedDb, runIndexedDbRead, runIndexedDbWrite } from '../common';
import type { TripPlan } from '../core';
import { FAIL_FAST_TIMEOUT_MS } from '../core';
import { getCachedImageBlobUrl, saveImageBlobOffline } from './place-image-cache.helper';

export interface RouteStopCoord {
    id: string;
    name: string;
    lat: number;
    lng: number;
}

export interface OfflineDayRouteCoords {
    day: number;
    stops: RouteStopCoord[];
}

export interface OfflinePackageRecord {
    tripId: string;
    savedAt: string;
    destination: string;
    planJson: string;
    routeCoords: OfflineDayRouteCoords[];
    imageBlobs: Record<string, Blob>;
    tileBlobs: Record<string, Blob>;
    totalBytes: number;
}

export interface OfflinePackageSummary {
    tripId: string;
    savedAt: string;
    imageCount: number;
    tileCount: number;
    routeStopCount: number;
    totalBytes: number;
}

export interface OfflinePackageOptions {
    fetchFn?: (input: string, init?: RequestInit) => Promise<Response>;
    signal?: AbortSignal;
    maxImages?: number;
    maxTiles?: number;
    tileUrlBuilder?: (z: number, x: number, y: number) => string;
}

const OFFLINE_DB_NAME = 'travel-planner-offline-v1';
const OFFLINE_DB_VERSION = 1;
const STORE_PACKAGES = 'packages';
const MEDIA_CACHE_NAME = 'tp-offline-media-v1';

const memoryStore = new Map<string, OfflinePackageRecord>();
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

function openOfflineDb(): Promise<IDBDatabase | null> {
    return openIndexedDb(OFFLINE_DB_NAME, OFFLINE_DB_VERSION, db => {
        if (!db.objectStoreNames.contains(STORE_PACKAGES)) {
            db.createObjectStore(STORE_PACKAGES, { keyPath: 'tripId' });
        }
    });
}

function latLngToTileXY(lat: number, lng: number, zoom: number): { x: number; y: number } {
    const n = Math.pow(2, zoom);
    const x = Math.floor(((lng + 180) / 360) * n);
    const rad = (lat * Math.PI) / 180;
    const y = Math.floor(((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n);
    return { x: ((x % n) + n) % n, y: Math.max(0, Math.min(n - 1, y)) };
}

export function extractPlanRouteCoords(plan: TripPlan): OfflineDayRouteCoords[] {
    const byDay = new Map<number, RouteStopCoord[]>();
    for (const p of plan.places || []) {
        if (!Number.isFinite(p.lat) || !Number.isFinite(p.lng)) continue;
        const days = Array.isArray(p.days) && p.days.length > 0 ? p.days : [p.day || 1];
        for (const d of days) {
            const list = byDay.get(d) || [];
            if (!list.some(s => s.id === p.id)) {
                list.push({ id: p.id, name: p.name, lat: p.lat, lng: p.lng });
            }
            byDay.set(d, list);
        }
    }
    return [...byDay.entries()]
        .sort((a, b) => a[0] - b[0])
        .map(([day, stops]) => ({ day, stops }));
}

export function computeTripTileKeys(plan: TripPlan, maxTiles = 24): Array<{ z: number; x: number; y: number; key: string }> {
    const pts: Array<{ lat: number; lng: number }> = [];
    for (const p of plan.places || []) {
        if (Number.isFinite(p.lat) && Number.isFinite(p.lng)) pts.push({ lat: p.lat, lng: p.lng });
    }
    for (const h of plan.hotels || []) {
        if (Number.isFinite(h.lat) && Number.isFinite(h.lng)) pts.push({ lat: h.lat!, lng: h.lng! });
    }
    if (pts.length === 0) return [];
    const avgLat = pts.reduce((s, p) => s + p.lat, 0) / pts.length;
    const avgLng = pts.reduce((s, p) => s + p.lng, 0) / pts.length;
    const keys: Array<{ z: number; x: number; y: number; key: string }> = [];
    const seen = new Set<string>();
    for (const z of [12, 13, 14]) {
        const c = latLngToTileXY(avgLat, avgLng, z);
        for (let dx = -1; dx <= 1; dx++) {
            for (let dy = -1; dy <= 1; dy++) {
                if (keys.length >= maxTiles) return keys;
                const n = Math.pow(2, z);
                const tx = ((c.x + dx) % n + n) % n;
                const ty = Math.max(0, Math.min(n - 1, c.y + dy));
                const key = `${z}/${tx}/${ty}`;
                if (!seen.has(key)) {
                    seen.add(key);
                    keys.push({ z, x: tx, y: ty, key });
                }
            }
        }
    }
    return keys;
}

async function fetchBinaryBlob(
    url: string,
    doFetch: (input: string, init?: RequestInit) => Promise<Response>,
    signal?: AbortSignal
): Promise<Blob | null> {
    try {
        const res = await fetchWithTimeout(url, { signal, mode: 'cors' }, FAIL_FAST_TIMEOUT_MS, doFetch);
        if (!res.ok) return null;
        const blob = await res.blob();
        if (typeof caches !== 'undefined') {
            try {
                const cache = await caches.open(MEDIA_CACHE_NAME);
                await cache.put(url, new Response(blob, { headers: { 'Content-Type': blob.type || 'application/octet-stream' } }));
            } catch {
                // Ignore Cache API errors (e.g. opaque/quota).
            }
        }
        return blob;
    } catch {
        return null;
    }
}

export async function saveOfflinePackageRecord(record: OfflinePackageRecord): Promise<void> {
    memoryStore.set(record.tripId, record);
    const db = await openOfflineDb();
    if (!db) return;
    await runIndexedDbWrite(db, STORE_PACKAGES, tx => {
        tx.objectStore(STORE_PACKAGES).put(record);
    });
}

export async function loadTripOfflinePackage(tripId: string): Promise<OfflinePackageRecord | null> {
    const mem = memoryStore.get(tripId);
    if (mem) return mem;
    const db = await openOfflineDb();
    if (!db) return null;
    const val = await runIndexedDbRead<OfflinePackageRecord | undefined>(
        db,
        STORE_PACKAGES,
        store => store.get(tripId),
        undefined
    );
    if (val) {
        memoryStore.set(tripId, val);
        return val;
    }
    return null;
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
    return { tripId: plan.id, savedAt, imageCount: Object.keys(imageBlobs).length, tileCount: Object.keys(tileBlobs).length, routeStopCount, totalBytes };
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
    memoryStore.delete(tripId);
    const prefix = `${tripId}|`;
    for (const [key, url] of blobUrlCache.entries()) {
        if (!key.startsWith(prefix)) continue;
        try { URL.revokeObjectURL(url); } catch { /* ignore */ }
        blobUrlCache.delete(key);
        reverseBlobUrlMap.delete(url);
    }
    const db = await openOfflineDb();
    if (!db) return;
    await runIndexedDbWrite(db, STORE_PACKAGES, tx => {
        tx.objectStore(STORE_PACKAGES).delete(tripId);
    });
}

export function clearOfflinePackageMemoryCache(): void { memoryStore.clear(); blobUrlCache.clear(); reverseBlobUrlMap.clear(); }
