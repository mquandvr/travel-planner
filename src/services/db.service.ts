import type { TripPlan } from '../core/types/models';

const DB_NAME = 'travel-planner-db';
const DB_VERSION = 1;
const STORE_TRIPS = 'trips';
const LEGACY_LS_KEY = 'tp_saved_trips_v1';
const MAX_SAVED_TRIPS = 50;
const CHANNEL_NAME = 'tp-sync-channel';

let _channel: BroadcastChannel | null = null;

function getChannel(): BroadcastChannel | null {
    if (typeof BroadcastChannel === 'undefined') return null;
    if (!_channel) {
        try {
            _channel = new BroadcastChannel(CHANNEL_NAME);
        } catch {
            return null;
        }
    }
    return _channel;
}

export function broadcastSync(type: 'trips-updated' | 'prefs-updated'): void {
    if (typeof BroadcastChannel === 'undefined') return;
    try {
        const ch = new BroadcastChannel(CHANNEL_NAME);
        ch.postMessage({ type, at: Date.now() });
        ch.close();
    } catch {

    }
}

export function subscribeSync(handler: (type: 'trips-updated' | 'prefs-updated') => void): () => void {
    const ch = getChannel();
    if (!ch) return () => {};
    const listener = (ev: MessageEvent) => {
        const type = ev?.data?.type;
        if (type === 'trips-updated' || type === 'prefs-updated') {
            handler(type);
        }
    };
    ch.addEventListener('message', listener);
    (ch as BroadcastChannel & { unref?: () => void }).unref?.();
    return () => ch.removeEventListener('message', listener);
}

export async function requestPersistentStorage(): Promise<boolean> {
    if (typeof navigator === 'undefined' || !navigator.storage?.persist) return false;
    try {
        const already = await navigator.storage.persisted?.();
        if (already) return true;
        return await navigator.storage.persist();
    } catch {
        return false;
    }
}

function openDb(): Promise<IDBDatabase | null> {
    if (typeof indexedDB === 'undefined') return Promise.resolve(null);
    return new Promise(resolve => {
        try {
            const req = indexedDB.open(DB_NAME, DB_VERSION);
            req.onupgradeneeded = () => {
                const db = req.result;
                if (!db.objectStoreNames.contains(STORE_TRIPS)) {
                    db.createObjectStore(STORE_TRIPS, { keyPath: 'id' });
                }
            };
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => resolve(null);
        } catch {
            resolve(null);
        }
    });
}

function readLegacyLocalTrips(): TripPlan[] {
    if (typeof localStorage === 'undefined') return [];
    try {
        const raw = localStorage.getItem(LEGACY_LS_KEY);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? (parsed as TripPlan[]) : [];
    } catch {
        return [];
    }
}

function writeLegacyLocalTrips(trips: TripPlan[]): void {
    if (typeof localStorage === 'undefined') return;
    try {
        localStorage.setItem(LEGACY_LS_KEY, JSON.stringify(trips.slice(0, MAX_SAVED_TRIPS)));
    } catch {

    }
}

export async function loadTripsFromDb(): Promise<TripPlan[]> {
    const legacy = readLegacyLocalTrips();
    const db = await openDb();
    if (!db) return legacy;

    let shouldSeedLegacy = false;
    const rows = await new Promise<TripPlan[] | null>(resolve => {
        let settled = false;
        const finish = (val: TripPlan[] | null) => {
            if (settled) return;
            settled = true;
            try { db.close(); } catch { /* ignore */ }
            resolve(val);
        };
        try {
            const tx = db.transaction(STORE_TRIPS, 'readonly');
            const store = tx.objectStore(STORE_TRIPS);
            const req = store.getAll();
            req.onsuccess = () => {
                const list = Array.isArray(req.result) ? (req.result as TripPlan[]) : [];
                if (list.length === 0 && legacy.length > 0) {
                    shouldSeedLegacy = true;
                }
                finish(list);
            };
            req.onerror = () => finish(null);
            tx.onabort = () => finish(null);
        } catch {
            finish(null);
        }
    });

    if (rows === null) return legacy;
    if (shouldSeedLegacy) {
        await saveAllTripsToDb(legacy);
        return legacy;
    }
    rows.sort((a, b) => String(b.updatedAt || b.createdAt).localeCompare(String(a.updatedAt || a.createdAt)));
    return rows.slice(0, MAX_SAVED_TRIPS);
}

export async function saveAllTripsToDb(trips: TripPlan[]): Promise<void> {
    const trimmed = trips.slice(0, MAX_SAVED_TRIPS);
    writeLegacyLocalTrips(trimmed);
    const db = await openDb();
    if (!db) return;

    await new Promise<void>(resolve => {
        let settled = false;
        const finish = () => {
            if (settled) return;
            settled = true;
            try { db.close(); } catch { /* ignore */ }
            resolve();
        };
        try {
            const tx = db.transaction(STORE_TRIPS, 'readwrite');
            const store = tx.objectStore(STORE_TRIPS);
            store.clear();
            for (const item of trimmed) {
                store.put(item);
            }
            tx.oncomplete = finish;
            tx.onerror = finish;
            tx.onabort = finish;
        } catch {
            finish();
        }
    });
}
