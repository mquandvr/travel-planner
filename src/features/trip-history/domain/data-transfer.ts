import type { TripPlan } from '../../../core';

export interface TravelPlannerExportBundle {
    app: 'travel-planner';
    version: 1;
    exportedAt: string;
    trips: TripPlan[];
}

export interface ImportParseResult {
    isOk: boolean;
    trips: TripPlan[];
    errorKey?: string;
}

export function serializeTripsExport(trips: TripPlan[]): string {
    const payload: TravelPlannerExportBundle = {
        app: 'travel-planner',
        version: 1,
        exportedAt: new Date().toISOString(),
        trips
    };
    return JSON.stringify(payload, null, 2);
}

export function serializeSingleTripExport(plan: TripPlan): string {
    return serializeTripsExport([plan]);
}

function isValidTripPlan(raw: unknown): raw is TripPlan {
    if (!raw || typeof raw !== 'object') return false;
    const obj = raw as Record<string, unknown>;
    const req = obj.request as Record<string, unknown> | undefined;
    return typeof obj.id === 'string'
        && obj.id.trim().length > 0
        && typeof obj.headline === 'string'
        && Boolean(req && typeof req.destination === 'string')
        && Array.isArray(obj.itinerary);
}

export function parseImportedTrips(rawJson: string): ImportParseResult {
    let parsed: unknown;
    try {
        parsed = JSON.parse(String(rawJson || ''));
    } catch {
        return { isOk: false, trips: [], errorKey: 'io.errInvalidJson' };
    }

    let candidates: unknown[] = [];
    if (Array.isArray(parsed)) {
        candidates = parsed;
    } else if (parsed && typeof parsed === 'object') {
        const obj = parsed as Record<string, unknown>;
        if (Array.isArray(obj.trips)) {
            candidates = obj.trips;
        } else if (obj.trip && typeof obj.trip === 'object') {
            candidates = [obj.trip];
        } else if (isValidTripPlan(obj)) {
            candidates = [obj];
        }
    }

    const validTrips = candidates.filter(isValidTripPlan).map(t => ({
        ...t,
        flights: Array.isArray(t.flights) ? t.flights : [],
        hotels: Array.isArray(t.hotels) ? t.hotels : [],
        places: Array.isArray(t.places) ? t.places : [],
        checklist: Array.isArray(t.checklist) ? t.checklist : [],
        sources: Array.isArray(t.sources) ? t.sources : []
    }));

    if (validTrips.length === 0) {
        return { isOk: false, trips: [], errorKey: 'io.errNoTrips' };
    }

    return { isOk: true, trips: validTrips };
}

export function mergeTrips(
    existing: TripPlan[],
    incoming: TripPlan[],
    tombstones: Record<string, string> = {}
): TripPlan[] {
    const map = new Map<string, TripPlan>();
    const stampOf = (item: TripPlan): number => new Date(item.updatedAt || item.createdAt || 0).getTime() || 0;
    const isDeleted = (item: TripPlan): boolean => {
        const delIso = tombstones[item.id];
        if (!delIso) return false;
        const delTs = Date.parse(delIso) || 0;
        return delTs >= stampOf(item);
    };
    for (const item of existing) {
        if (!isDeleted(item)) map.set(item.id, item);
    }
    for (const item of incoming) {
        if (isDeleted(item)) continue;
        const prev = map.get(item.id);
        if (!prev || stampOf(item) > stampOf(prev)) {
            map.set(item.id, item);
        }
    }
    return Array.from(map.values()).sort((a, b) => stampOf(b) - stampOf(a));
}
