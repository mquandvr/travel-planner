import type { TripPlan } from '../core';

export const CLOUD_SINGLE_TRIP_WARN_BYTES = 128 * 1024;
export const CLOUD_PAYLOAD_TARGET_BYTES = 140 * 1024;
export const CLOUD_PAYLOAD_CHUNK_THRESHOLD_BYTES = 400 * 1024;
export const CLOUD_PAYLOAD_WARN_BYTES = 512 * 1024;
export const CLOUD_PAYLOAD_MAX_BYTES = CLOUD_PAYLOAD_TARGET_BYTES;
export const CLOUD_BATCH_TARGET_BYTES = 120 * 1024;

export function getUtf8ByteLength(text: string): number {
    if (typeof TextEncoder !== 'undefined') {
        return new TextEncoder().encode(text).length;
    }
    return text.length * 2;
}

export function formatBytesKb(bytes: number): string {
    return `${(bytes / 1024).toFixed(1)} KB`;
}

export function computePayloadHash(text: string): string {
    let h1 = 0x811c9dc5;
    let h2 = 0x9e3779b9;
    for (let i = 0; i < text.length; i++) {
        const ch = text.charCodeAt(i);
        h1 ^= ch;
        h1 = Math.imul(h1, 0x01000193) >>> 0;
        h2 ^= (ch + i) & 0xff;
        h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
    }
    return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

export function deduplicateTripsForCloud(trips: TripPlan[]): TripPlan[] {
    if (!Array.isArray(trips) || trips.length === 0) return [];
    const byId = new Map<string, TripPlan>();
    for (const trip of trips) {
        const id = String(trip?.id || '').trim();
        if (!id) continue;
        const existing = byId.get(id);
        if (!existing) {
            byId.set(id, trip);
            continue;
        }
        const prevTs = String(existing.updatedAt || existing.createdAt || '');
        const nextTs = String(trip.updatedAt || trip.createdAt || '');
        if (nextTs >= prevTs) {
            byId.set(id, trip);
        }
    }
    return [...byId.values()].sort((a, b) =>
        String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || ''))
    );
}

export function trimTombstonesForCloud(
    tombstones: Record<string, string>,
    maxEntries = 100
): Record<string, string> {
    const entries = Object.entries(tombstones || {})
        .filter(([k, v]) => Boolean(k && typeof v === 'string' && v))
        .sort((a, b) => b[1].localeCompare(a[1]))
        .slice(0, maxEntries);
    return Object.fromEntries(entries);
}

export function compactTripForTightBudget(trip: TripPlan): TripPlan {
    return {
        ...trip,
        summary: '',
        notebookSummary: '',
        sources: [],
        flights: (trip.flights || []).slice(0, 1).map(f => ({ ...f, reason: '', badge: '' })),
        ...(trip.returnFlights ? { returnFlights: trip.returnFlights.slice(0, 1).map(f => ({ ...f, reason: '', badge: '' })) } : {}),
        ...(trip.trains ? { trains: trip.trains.slice(0, 1).map(tr => ({ ...tr, reason: '', badge: '' })) } : {}),
        ...(trip.returnTrains ? { returnTrains: trip.returnTrains.slice(0, 1).map(tr => ({ ...tr, reason: '', badge: '' })) } : {}),
        hotels: (trip.hotels || []).slice(0, 1).map(h => ({ ...h, reason: '', highlights: h.highlights.slice(0, 2) })),
        places: (trip.places || []).slice(0, 20).map(p => ({ ...p, highlight: '', transportHint: '' })),
        itinerary: (trip.itinerary || []).map(day => ({
            ...day,
            blocks: (day.blocks || []).map(b => ({
                period: b.period,
                time: b.time,
                place: b.place,
                detail: '',
                tip: '',
                ...(b.placeId ? { placeId: b.placeId } : {}),
                ...(b.category ? { category: b.category } : {}),
                ...(b.addressEn ? { addressEn: b.addressEn } : {}),
                ...(b.googlePlaceId ? { googlePlaceId: b.googlePlaceId } : {}),
                ...(typeof b.estimatedCostVnd === 'number' ? { estimatedCostVnd: b.estimatedCostVnd } : {}),
                ...(typeof b.lat === 'number' ? { lat: b.lat } : {}),
                ...(typeof b.lng === 'number' ? { lng: b.lng } : {})
            }))
        }))
    };
}

export function packTripsIntoBatches(
    trips: TripPlan[],
    maxBatchBytes: number = CLOUD_BATCH_TARGET_BYTES
): TripPlan[][] {
    const batches: TripPlan[][] = [];
    let current: TripPlan[] = [];
    let currentBytes = 2;

    for (const trip of trips) {
        const tripBytes = getUtf8ByteLength(JSON.stringify(trip)) + 1;
        if (current.length > 0 && currentBytes + tripBytes > maxBatchBytes) {
            batches.push(current);
            current = [trip];
            currentBytes = 2 + tripBytes;
        } else {
            current.push(trip);
            currentBytes += tripBytes;
        }
    }
    if (current.length > 0) batches.push(current);
    return batches;
}

export function buildStableSyncFingerprint(
    trips: TripPlan[],
    tombstones: Record<string, string>
): string {
    const cleanTombstones = trimTombstonesForCloud(tombstones);
    return computePayloadHash(JSON.stringify({ trips, tombstones: cleanTombstones }));
}

export function fitTripsWithinByteBudget(
    trips: TripPlan[],
    tombstones: Record<string, string>,
    maxBytes: number = CLOUD_PAYLOAD_TARGET_BYTES
): { trips: TripPlan[]; droppedCount: number; body: string; bytes: number; shouldChunk: boolean } {
    const updatedAt = new Date().toISOString();
    const cleanTombstones = trimTombstonesForCloud(tombstones);
    const fullBody = JSON.stringify({ updatedAt, trips, tombstones: cleanTombstones });
    const fullBytes = getUtf8ByteLength(fullBody);
    if (fullBytes <= maxBytes) {
        return { trips, droppedCount: 0, body: fullBody, bytes: fullBytes, shouldChunk: fullBytes > CLOUD_PAYLOAD_CHUNK_THRESHOLD_BYTES };
    }

    const compactedTrips = trips.map(compactTripForTightBudget);
    const compactBody = JSON.stringify({ updatedAt, trips: compactedTrips, tombstones: cleanTombstones });
    const compactBytes = getUtf8ByteLength(compactBody);
    if (compactBytes <= maxBytes) {
        return { trips: compactedTrips, droppedCount: 0, body: compactBody, bytes: compactBytes, shouldChunk: compactBytes > CLOUD_PAYLOAD_CHUNK_THRESHOLD_BYTES };
    }

    const baseOverhead = getUtf8ByteLength(JSON.stringify({ updatedAt, trips: [], tombstones: cleanTombstones }));
    const kept: TripPlan[] = [];
    let acc = baseOverhead;
    for (const trip of compactedTrips) {
        const size = getUtf8ByteLength(JSON.stringify(trip)) + 1;
        if (acc + size > maxBytes) break;
        kept.push(trip);
        acc += size;
    }
    const body = JSON.stringify({ updatedAt, trips: kept, tombstones: cleanTombstones });
    return {
        trips: kept,
        droppedCount: trips.length - kept.length,
        body,
        bytes: getUtf8ByteLength(body),
        shouldChunk: fullBytes > CLOUD_PAYLOAD_CHUNK_THRESHOLD_BYTES
    };
}
