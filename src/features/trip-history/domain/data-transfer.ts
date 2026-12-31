import type { TripPlan } from '../../../core';

export const MAX_HISTORY_IMPORT_BYTES = 2 * 1024 * 1024;
export const MAX_HISTORY_IMPORT_CHARS = 2_000_000;
const MAX_IMPORT_TRIPS = 50;
const MAX_IMPORT_FLIGHTS = 50;
const MAX_IMPORT_HOTELS = 50;
const MAX_IMPORT_PLACES = 200;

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
    skippedCount?: number;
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

function sanitizeSafeHref(raw: unknown): string {
    if (typeof raw !== 'string') return '';
    const trimmed = raw.trim();
    return /^https?:\/\/.+/i.test(trimmed) ? trimmed : '';
}

function normalizeImageList(rawImageUrl: unknown, rawImages: unknown, rawImageUrls: unknown): string[] {
    const seen = new Set<string>();
    const out: string[] = [];
    const pushSafe = (candidate: unknown) => {
        if (typeof candidate !== 'string') return;
        const clean = candidate.trim();
        if (!clean || !/^(https?:\/\/|\.?\/?assets\/)/i.test(clean) || seen.has(clean)) return;
        seen.add(clean);
        out.push(clean);
    };
    if (Array.isArray(rawImageUrls)) rawImageUrls.forEach(pushSafe);
    if (Array.isArray(rawImages)) rawImages.forEach(pushSafe);
    pushSafe(rawImageUrl);
    return out;
}

function hasBinaryBytes(text: string): boolean {
    const limit = Math.min(text.length, 8192);
    let ctrl = 0;
    for (let i = 0; i < limit; i++) {
        const code = text.charCodeAt(i);
        if (code === 0) return true;
        if (code < 32 && code !== 9 && code !== 10 && code !== 13) ctrl++;
    }
    return limit > 0 && ctrl / limit > 0.05;
}

function stripJsonFence(raw: string): string {
    const trimmed = raw.trim();
    const fence = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
    return fence?.[1] ? fence[1].trim() : trimmed;
}

export function parseImportedTrips(rawJson: string): ImportParseResult {
    const source = String(rawJson || '');
    if (source.length > MAX_HISTORY_IMPORT_CHARS) {
        return { isOk: false, trips: [], errorKey: 'io.errFileTooLarge' };
    }
    if (hasBinaryBytes(source)) {
        return { isOk: false, trips: [], errorKey: 'io.errInvalidFileType' };
    }
    let parsed: unknown;
    try {
        parsed = JSON.parse(stripJsonFence(source));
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

    const filtered = candidates.filter(isValidTripPlan);
    const capped = filtered.slice(0, MAX_IMPORT_TRIPS);
    const skippedCount = candidates.length - capped.length;
    const validTrips = capped.map(trip => ({
        ...trip,
        flights: Array.isArray(trip.flights)
            ? trip.flights.slice(0, MAX_IMPORT_FLIGHTS).map(fl => ({ ...fl, bookingUrl: sanitizeSafeHref(fl.bookingUrl) }))
            : [],
        returnFlights: Array.isArray(trip.returnFlights)
            ? trip.returnFlights.slice(0, MAX_IMPORT_FLIGHTS).map(fl => ({ ...fl, bookingUrl: sanitizeSafeHref(fl.bookingUrl) }))
            : undefined,
        trains: Array.isArray(trip.trains)
            ? trip.trains.slice(0, MAX_IMPORT_FLIGHTS).map(tr => ({ ...tr, bookingUrl: sanitizeSafeHref(tr.bookingUrl) }))
            : undefined,
        returnTrains: Array.isArray(trip.returnTrains)
            ? trip.returnTrains.slice(0, MAX_IMPORT_FLIGHTS).map(tr => ({ ...tr, bookingUrl: sanitizeSafeHref(tr.bookingUrl) }))
            : undefined,
        hotels: Array.isArray(trip.hotels)
            ? trip.hotels.slice(0, MAX_IMPORT_HOTELS).map(hotel => {
                const imgs = normalizeImageList(hotel.imageUrl, hotel.images, (hotel as { imageUrls?: unknown }).imageUrls);
                const safeBooking = sanitizeSafeHref(hotel.bookingUrl);
                const safeTripCom = sanitizeSafeHref(hotel.tripComUrl) || undefined;
                return {
                    ...hotel,
                    bookingUrl: safeBooking,
                    ...(safeTripCom ? { tripComUrl: safeTripCom } : { tripComUrl: undefined }),
                    ...(imgs.length > 0 ? { imageUrl: imgs[0], images: imgs } : { imageUrl: undefined, images: undefined })
                };
            })
            : [],
        places: Array.isArray(trip.places)
            ? trip.places.slice(0, MAX_IMPORT_PLACES).map(place => {
                const imgs = normalizeImageList(place.imageUrl, place.images, (place as { imageUrls?: unknown }).imageUrls);
                const safeSource = sanitizeSafeHref(place.sourceLink) || undefined;
                return {
                    ...place,
                    sourceLink: safeSource,
                    ...(imgs.length > 0 ? { imageUrl: imgs[0], images: imgs } : { imageUrl: undefined, images: undefined })
                };
            })
            : [],
        itinerary: trip.itinerary.map(day => ({
            ...day,
            blocks: Array.isArray(day.blocks)
                ? day.blocks.map(blk => {
                    const imgs = normalizeImageList(blk.imageUrl, blk.images, undefined);
                    const safeSource = sanitizeSafeHref(blk.sourceLink) || undefined;
                    return {
                        ...blk,
                        sourceLink: safeSource,
                        ...(imgs.length > 0 ? { imageUrl: imgs[0], images: imgs } : { imageUrl: undefined, images: undefined })
                    };
                })
                : []
        })),
        checklist: Array.isArray(trip.checklist) ? trip.checklist : [],
        sources: Array.isArray(trip.sources)
            ? trip.sources.map(src => ({ ...src, url: sanitizeSafeHref(src.url) || '#' }))
            : []
    }));

    if (validTrips.length === 0) {
        return { isOk: false, trips: [], errorKey: 'io.errNoTrips' };
    }

    return { isOk: true, trips: validTrips, skippedCount };
}

function normRouteKey(val?: string): string {
    return String(val || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
}

function mergeTransportCandidates<T extends { id: string; selected?: boolean }>(
    localList: T[] | undefined,
    incomingList: T[] | undefined
): T[] | undefined {
    const loc = Array.isArray(localList) ? localList : [];
    const inc = Array.isArray(incomingList) ? incomingList : [];
    if (loc.length <= inc.length) return incomingList;
    const selectedFromInc = inc.find(item => Boolean(item.selected)) || null;
    if (!selectedFromInc) return loc;
    const hasMatch = loc.some(item => item.id === selectedFromInc.id);
    const updated = loc.map(item => ({ ...item, selected: item.id === selectedFromInc.id }));
    return hasMatch ? updated : [selectedFromInc, ...updated.map(item => ({ ...item, selected: false }))];
}

export function preserveFlightCandidatesOnMerge(localTrip: TripPlan, incomingTrip: TripPlan): TripPlan {
    const isSameRoute = normRouteKey(localTrip.request?.origin) === normRouteKey(incomingTrip.request?.origin)
        && normRouteKey(localTrip.request?.destination) === normRouteKey(incomingTrip.request?.destination);
    if (!isSameRoute) return incomingTrip;
    const isSameDepart = String(localTrip.request?.departDate || '').trim() === String(incomingTrip.request?.departDate || '').trim();
    const isSameReturn = String(localTrip.request?.returnDate || '').trim() === String(incomingTrip.request?.returnDate || '').trim();
    return {
        ...incomingTrip,
        flights: isSameDepart ? (mergeTransportCandidates(localTrip.flights, incomingTrip.flights) || []) : incomingTrip.flights,
        ...(isSameReturn
            ? {
                returnFlights: mergeTransportCandidates(localTrip.returnFlights, incomingTrip.returnFlights),
                returnTrains: mergeTransportCandidates(localTrip.returnTrains, incomingTrip.returnTrains)
            }
            : {}),
        ...(isSameDepart ? { trains: mergeTransportCandidates(localTrip.trains, incomingTrip.trains) } : {})
    };
}

export function deduplicateTripsById(trips: TripPlan[]): TripPlan[] {
    const map = new Map<string, TripPlan>();
    const stampOf = (item: TripPlan): number => new Date(item.updatedAt || item.createdAt || 0).getTime() || 0;
    for (const item of trips) {
        if (!item?.id) continue;
        const prev = map.get(item.id);
        if (!prev || stampOf(item) >= stampOf(prev)) map.set(item.id, item);
    }
    return Array.from(map.values()).sort((a, b) => stampOf(b) - stampOf(a));
}

export function upsertImportedTrips(
    existing: TripPlan[],
    incoming: TripPlan[],
    nowIso: string = new Date().toISOString()
): TripPlan[] {
    const map = new Map<string, TripPlan>();
    for (const item of deduplicateTripsById(existing)) map.set(item.id, item);
    const baseMs = Date.parse(nowIso) || Date.now();
    incoming.forEach((raw, idx) => {
        if (!raw?.id) return;
        const normalized: TripPlan = {
            ...raw,
            budget: raw.budget || { currency: 'VND', totalVnd: 0, perPersonVnd: 0, items: [] },
            updatedAt: new Date(baseMs + (incoming.length - idx)).toISOString()
        };
        map.set(normalized.id, normalized);
    });
    return deduplicateTripsById(Array.from(map.values()));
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
        if (!prev) {
            map.set(item.id, item);
        } else if (stampOf(item) > stampOf(prev)) {
            map.set(item.id, preserveFlightCandidatesOnMerge(prev, item));
        } else {
            map.set(item.id, preserveFlightCandidatesOnMerge(item, prev));
        }
    }
    return Array.from(map.values()).sort((a, b) => stampOf(b) - stampOf(a));
}
