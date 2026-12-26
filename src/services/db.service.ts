import { lsGetJson, lsSetJson, openIndexedDb, runIndexedDbRead, runIndexedDbWrite } from '../common';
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
        // oxlint-disable-next-line unicorn/require-post-message-target-origin -- BroadcastChannel.postMessage does not accept targetOrigin
        ch.postMessage({ type, at: Date.now() });
        ch.close();
    } catch {

    }
}

export function subscribeSync(handler: (type: 'trips-updated' | 'prefs-updated') => void): () => void {
    const ch = getChannel();
    if (!ch) return () => {};
    const handleDbMessage = (ev: MessageEvent) => {
        const type = ev?.data?.type;
        if (type === 'trips-updated' || type === 'prefs-updated') {
            handler(type);
        }
    };
    ch.addEventListener('message', handleDbMessage);
    (ch as BroadcastChannel & { unref?: () => void }).unref?.();
    return () => ch.removeEventListener('message', handleDbMessage);
}

export async function requestPersistentStorage(): Promise<boolean> {
    if (typeof navigator === 'undefined' || !navigator.storage?.persist) return false;
    try {
        const hasAlreadyProcessed = await navigator.storage.persisted?.();
        if (hasAlreadyProcessed) return true;
        return await navigator.storage.persist();
    } catch {
        return false;
    }
}

function openDb(): Promise<IDBDatabase | null> {
    return openIndexedDb(DB_NAME, DB_VERSION, db => {
        if (!db.objectStoreNames.contains(STORE_TRIPS)) {
            db.createObjectStore(STORE_TRIPS, { keyPath: 'id' });
        }
    });
}

function readLegacyLocalTrips(): TripPlan[] {
    const parsed = lsGetJson<unknown>(LEGACY_LS_KEY, []);
    return Array.isArray(parsed) ? (parsed as TripPlan[]) : [];
}

function writeLegacyLocalTrips(trips: TripPlan[]): void {
    lsSetJson(LEGACY_LS_KEY, trips.slice(0, MAX_SAVED_TRIPS));
}

export async function loadTripsFromDb(): Promise<TripPlan[]> {
    const legacy = readLegacyLocalTrips();
    const db = await openDb();
    if (!db) return legacy;

    const rawRows = await runIndexedDbRead<unknown[] | null>(
        db,
        STORE_TRIPS,
        store => store.getAll(),
        null
    );
    if (!Array.isArray(rawRows)) return legacy;
    const rows = rawRows as TripPlan[];
    if (rows.length === 0 && legacy.length > 0) {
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

    await runIndexedDbWrite(db, STORE_TRIPS, tx => {
        const store = tx.objectStore(STORE_TRIPS);
        store.clear();
        for (const item of trimmed) {
            store.put(item);
        }
    });
}
