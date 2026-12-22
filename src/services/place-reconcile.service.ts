import type {
    BilingualAttractionRecord,
    BilingualBaseRecord,
    BilingualDiningRecord,
    BilingualHotelRecord,
    BilingualMap
} from '../core';
import { stripDiacritics } from '../core';
import { patchCachedCatalogRegion } from './bilingual-catalog.service';
import { readCollectionRegion, toDestinationKey, upsertCollectionRegion } from './bilingual-store.service';
import { mergeAttractionRecord, mergeDiningRecord, mergeHotelRecord } from './place-reconcile.merge.helper';

export type ReconcileCollectionKey = 'hotels' | 'dining' | 'attractions';

export interface IncomingPlaceData {
    id?: string;
    name: string;
    nameEn?: string;
    nameVi?: string;
    area?: string;
    address?: string;
    description?: string;
    openHours?: string;
    lat: number;
    lng: number;
    stars?: string;
    rating?: number;
    estimatedNightlyVnd?: number;
    priceVnd?: number;
    durationMin?: number;
    imageUrl?: string;
    images?: string[];
    propertyType?: string;
    amenities?: string[];
    tags?: string[];
    freeCancellation?: boolean;
    breakfastIncluded?: boolean;
    hasPool?: boolean;
    nearBeach?: boolean;
    hasBidet?: boolean;
    recommendedPeriod?: 'morning' | 'lunch' | 'afternoon' | 'evening';
}

export interface ReconcileItemOutcome<T extends BilingualBaseRecord> {
    record: T;
    hasMatchedExisting: boolean;
}

export interface ReconcileResult<T extends BilingualBaseRecord> {
    destinationKey: string;
    records: T[];
    outcomes: ReconcileItemOutcome<T>[];
    matchedCount: number;
    createdCount: number;
}

export type NamedRecord = BilingualBaseRecord & { name: BilingualMap<string>; lat: number; lng: number };

const STOPWORDS_RE = /\b(khach san|nha hang|quan an|can ho|ca phe|the|hotel|hotels|ks|resort|hostel|homestay|villa|apartment|apartments|restaurant|dining|quan|cafe|coffee|bar|bistro|inn|suites|suite|residence|residences|lodging|motel|guest house|guesthouse)\b/gi;

export function normalizePlaceName(raw: string): string {
    return stripDiacritics(String(raw || ''))
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(STOPWORDS_RE, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

export function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
    if (!Number.isFinite(lat1) || !Number.isFinite(lng1) || !Number.isFinite(lat2) || !Number.isFinite(lng2)) {
        return Infinity;
    }
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const earthRadiusMeters = 6371000;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    return 2 * earthRadiusMeters * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
    return haversineMeters(lat1, lng1, lat2, lng2) / 1000;
}

export function findMatchingRecord<T extends NamedRecord>(
    existing: T[],
    candidate: { name: string; nameEn?: string; nameVi?: string; lat: number; lng: number }
): T | null {
    const normCandidates = new Set(
        [candidate.name, candidate.nameVi, candidate.nameEn]
            .map(v => normalizePlaceName(v || ''))
            .filter(v => v.length >= 2)
    );
    for (const rec of existing) {
        const recNames = [rec.name?.vi, rec.name?.en]
            .map(v => normalizePlaceName(v || ''))
            .filter(v => v.length >= 2);
        if (recNames.some(rn => normCandidates.has(rn))) return rec;
        if (haversineMeters(candidate.lat, candidate.lng, rec.lat, rec.lng) < 40) return rec;
    }
    return null;
}

export async function reconcileAndUpsertPlaces(
    collection: ReconcileCollectionKey,
    destination: string,
    incoming: IncomingPlaceData[],
    nowIso: string = new Date().toISOString()
): Promise<ReconcileResult<BilingualHotelRecord | BilingualDiningRecord | BilingualAttractionRecord>> {
    const destinationKey = toDestinationKey(destination);
    const existing = await readCollectionRegion<BilingualHotelRecord | BilingualDiningRecord | BilingualAttractionRecord>(
        collection,
        destinationKey
    );
    const working = [...existing];
    const outcomes: ReconcileItemOutcome<BilingualHotelRecord | BilingualDiningRecord | BilingualAttractionRecord>[] = [];
    const upserts: Array<BilingualHotelRecord | BilingualDiningRecord | BilingualAttractionRecord> = [];
    let matchedCount = 0;
    let createdCount = 0;

    for (let i = 0; i < incoming.length; i++) {
        const inc = incoming[i];
        if (!inc?.name || !Number.isFinite(inc.lat) || !Number.isFinite(inc.lng)) continue;
        const prev = findMatchingRecord(working as NamedRecord[], inc) as (BilingualHotelRecord | BilingualDiningRecord | BilingualAttractionRecord | null);
        const merged = collection === 'hotels'
            ? mergeHotelRecord(prev as BilingualHotelRecord | null, inc, destination, destinationKey, nowIso, i)
            : (collection === 'dining'
                ? mergeDiningRecord(prev as BilingualDiningRecord | null, inc, destination, destinationKey, nowIso)
                : mergeAttractionRecord(prev as BilingualAttractionRecord | null, inc, destination, destinationKey, nowIso));
        if (prev) {
            matchedCount++;
            const idx = working.findIndex(w => w.id === prev.id);
            if (idx >= 0) working[idx] = merged;
        } else {
            createdCount++;
            working.push(merged);
        }
        upserts.push(merged);
        outcomes.push({ record: merged, hasMatchedExisting: Boolean(prev) });
    }

    if (upserts.length > 0) {
        const persisted = await upsertCollectionRegion(collection, destinationKey, upserts);
        patchCachedCatalogRegion(collection, destinationKey, persisted);
    }

    return {
        destinationKey,
        records: outcomes.map(o => o.record),
        outcomes,
        matchedCount,
        createdCount
    };
}
