import type { TripPlan } from '../../../core';
import { broadcastSync, saveAllTripsToDb } from '../../../services/db.service';

const STORAGE_KEY = 'tp_saved_trips_v1';
const MAX_SAVED_TRIPS = 50;

export function loadSavedTrips(storage: Storage | null = typeof localStorage !== 'undefined' ? localStorage : null): TripPlan[] {
    if (!storage) return [];
    try {
        const raw = storage.getItem(STORAGE_KEY);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? (parsed as TripPlan[]) : [];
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
    if (!destKey || !dep) return null;
    return existing.find(item =>
        item.id !== plan.id
        && normCityKey(item.request.destination) === destKey
        && normCityKey(item.request.origin) === origKey
        && String(item.request.departDate || '').trim() === dep
    ) || null;
}

export function saveTripPlan(plan: TripPlan, storage: Storage | null = typeof localStorage !== 'undefined' ? localStorage : null): TripPlan[] {
    const existing = loadSavedTrips(storage);
    const stamped: TripPlan = {
        ...plan,
        updatedAt: new Date().toISOString()
    };
    const next = [stamped, ...existing.filter(item => item.id !== plan.id)].slice(0, MAX_SAVED_TRIPS);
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
    const trimmed = trips.slice(0, MAX_SAVED_TRIPS);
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
