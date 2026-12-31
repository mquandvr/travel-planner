import type { TripPlan } from '../../../core';
import { broadcastSync, saveAllTripsToDb } from '../../../services/db.service';
import { restoreCanonicalUrlsFromOfflineBlobs } from '../../../services/offline-package.service';
import { deduplicateTripsById } from '../domain/data-transfer';

const STORAGE_KEY = 'tp_saved_trips_v1';
const TOMBSTONE_KEY = 'tp_deleted_trips_v1';
const MAX_SAVED_TRIPS = 50;
const TOMBSTONE_TTL_MS = 60 * 24 * 60 * 60 * 1000;

let _memoryTrips: TripPlan[] | null = null;
let _memoryStorageRef: Storage | null = null;

export function resetMemoryTripsCache(): void {
    _memoryTrips = null;
    _memoryStorageRef = null;
}

export function loadDeletedTombstones(storage: Storage | null = typeof localStorage !== 'undefined' ? localStorage : null): Record<string, string> {
    if (!storage) return {};
    try {
        const raw = storage.getItem(TOMBSTONE_KEY);
        if (!raw) return {};
        const parsed = JSON.parse(raw) as Record<string, unknown>;
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
        const cutoff = Date.now() - TOMBSTONE_TTL_MS;
        const out: Record<string, string> = {};
        for (const [k, v] of Object.entries(parsed)) {
            if (typeof k === 'string' && typeof v === 'string') {
                const ts = Date.parse(v);
                if (Number.isFinite(ts) && ts >= cutoff) out[k] = v;
            }
        }
        return out;
    } catch {
        return {};
    }
}

export function saveDeletedTombstones(
    tombstones: Record<string, string>,
    storage: Storage | null = typeof localStorage !== 'undefined' ? localStorage : null
): Record<string, string> {
    const cutoff = Date.now() - TOMBSTONE_TTL_MS;
    const pruned: Record<string, string> = {};
    for (const [k, v] of Object.entries(tombstones || {})) {
        const ts = Date.parse(v);
        if (k && Number.isFinite(ts) && ts >= cutoff) pruned[k] = v;
    }
    if (storage) {
        try {
            storage.setItem(TOMBSTONE_KEY, JSON.stringify(pruned));
        } catch {

        }
    }
    return pruned;
}

export function mergeDeletedTombstones(
    localMap: Record<string, string>,
    incomingMap: Record<string, string>,
    storage: Storage | null = typeof localStorage !== 'undefined' ? localStorage : null
): Record<string, string> {
    const merged: Record<string, string> = { ...localMap };
    for (const [id, iso] of Object.entries(incomingMap || {})) {
        const prevTs = Date.parse(merged[id] || '') || 0;
        const nextTs = Date.parse(iso || '') || 0;
        if (nextTs > prevTs) merged[id] = iso;
    }
    return saveDeletedTombstones(merged, storage);
}

export function loadSavedTrips(storage: Storage | null = typeof localStorage !== 'undefined' ? localStorage : null): TripPlan[] {
    if (_memoryTrips && _memoryStorageRef === storage) {
        return _memoryTrips;
    }
    if (!storage) return [];
    try {
        const raw = storage.getItem(STORAGE_KEY);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? deduplicateTripsById(parsed as TripPlan[]) : [];
    } catch {
        return [];
    }
}

function normCityKey(val: string): string {
    return String(val || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .trim();
}

export function findDuplicateTrip(
    plan: TripPlan,
    existing: TripPlan[] = loadSavedTrips()
): TripPlan | null {
    const destKey = normCityKey(plan.request.destination);
    const origKey = normCityKey(plan.request.origin);
    const dep = String(plan.request.departDate || '').trim();
    const ret = String(plan.request.returnDate || '').trim();
    if (!destKey || !dep) return null;
    return existing.find(item =>
        item.id !== plan.id
        && normCityKey(item.request.destination) === destKey
        && normCityKey(item.request.origin) === origKey
        && String(item.request.departDate || '').trim() === dep
        && (!ret || !item.request.returnDate || String(item.request.returnDate).trim() === ret)
    ) || null;
}

export function saveTripPlan(plan: TripPlan, storage: Storage | null = typeof localStorage !== 'undefined' ? localStorage : null): TripPlan[] {
    const existing = loadSavedTrips(storage);
    const stamped: TripPlan = {
        ...restoreCanonicalUrlsFromOfflineBlobs(plan),
        updatedAt: new Date().toISOString()
    };
    const next = [stamped, ...existing.filter(item => item.id !== plan.id)].slice(0, MAX_SAVED_TRIPS);
    const tombstones = loadDeletedTombstones(storage);
    if (tombstones[plan.id]) {
        delete tombstones[plan.id];
        saveDeletedTombstones(tombstones, storage);
    }
    _memoryTrips = next;
    _memoryStorageRef = storage;
    if (storage) {
        try {
            storage.setItem(STORAGE_KEY, JSON.stringify(next));
        } catch {

        }
    }
    void saveAllTripsToDb(next);
    broadcastSync('trips-updated');
    return next;
}

export function saveAllTrips(trips: TripPlan[], storage: Storage | null = typeof localStorage !== 'undefined' ? localStorage : null): TripPlan[] {
    const trimmed = deduplicateTripsById(trips).slice(0, MAX_SAVED_TRIPS).map(restoreCanonicalUrlsFromOfflineBlobs);
    _memoryTrips = trimmed;
    _memoryStorageRef = storage;
    if (storage) {
        try {
            storage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
        } catch {

        }
    }
    void saveAllTripsToDb(trimmed);
    broadcastSync('trips-updated');
    return trimmed;
}

export function deleteTripPlan(id: string, storage: Storage | null = typeof localStorage !== 'undefined' ? localStorage : null): TripPlan[] {
    const next = loadSavedTrips(storage).filter(item => item.id !== id);
    const tombstones = loadDeletedTombstones(storage);
    tombstones[id] = new Date().toISOString();
    saveDeletedTombstones(tombstones, storage);
    _memoryTrips = next;
    _memoryStorageRef = storage;
    if (storage) {
        try {
            storage.setItem(STORAGE_KEY, JSON.stringify(next));
        } catch {

        }
    }
    void saveAllTripsToDb(next);
    broadcastSync('trips-updated');
    return next;
}

export function filterSavedTrips(trips: TripPlan[], query: string): TripPlan[] {
    const q = query.trim().toLowerCase();
    if (!q) return trips;
    return trips.filter(trip => {
        const hay = [
            trip.headline,
            trip.request.origin,
            trip.request.destination,
            trip.request.departDate,
            trip.request.returnDate
        ].join(' ').toLowerCase();
        return hay.includes(q);
    });
}
