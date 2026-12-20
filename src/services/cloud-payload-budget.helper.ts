import type { TripPlan } from '../core';

export const CLOUD_SINGLE_TRIP_WARN_BYTES = 128 * 1024;
export const CLOUD_PAYLOAD_WARN_BYTES = 512 * 1024;
export const CLOUD_PAYLOAD_MAX_BYTES = 1500 * 1024;
export const CLOUD_BATCH_TARGET_BYTES = 350 * 1024;

export function getUtf8ByteLength(text: string): number {
    if (typeof TextEncoder !== 'undefined') {
        return new TextEncoder().encode(text).length;
    }
    return text.length * 2;
}

export function formatBytesKb(bytes: number): string {
    return `${(bytes / 1024).toFixed(1)} KB`;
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

export function fitTripsWithinByteBudget(
    trips: TripPlan[],
    tombstones: Record<string, string>,
    maxBytes: number = CLOUD_PAYLOAD_MAX_BYTES
): { trips: TripPlan[]; droppedCount: number; body: string; bytes: number } {
    const updatedAt = new Date().toISOString();
    const fullBody = JSON.stringify({ updatedAt, trips, tombstones });
    const fullBytes = getUtf8ByteLength(fullBody);
    if (fullBytes <= maxBytes) {
        return { trips, droppedCount: 0, body: fullBody, bytes: fullBytes };
    }

    const baseOverhead = getUtf8ByteLength(JSON.stringify({ updatedAt, trips: [], tombstones }));
    const kept: TripPlan[] = [];
    let acc = baseOverhead;
    for (const trip of trips) {
        const size = getUtf8ByteLength(JSON.stringify(trip)) + 1;
        if (acc + size > maxBytes) break;
        kept.push(trip);
        acc += size;
    }
    const body = JSON.stringify({ updatedAt, trips: kept, tombstones });
    return {
        trips: kept,
        droppedCount: trips.length - kept.length,
        body,
        bytes: getUtf8ByteLength(body)
    };
}
