import type { BudgetItem, ChecklistItem, TripCitation, TripPlan, TripRequest } from '../core';
import {
    isHeavyStringValue,
    sanitizeCloudUrl,
    sanitizeFlightForCloud,
    sanitizeHotelForCloud,
    sanitizeItineraryForCloud,
    sanitizePlaceForCloud
} from './cloud-payload-entities.helper';

export { sanitizeCloudUrl } from './cloud-payload-entities.helper';
export {
    buildStableSyncFingerprint, CLOUD_BATCH_TARGET_BYTES, CLOUD_PAYLOAD_CHUNK_THRESHOLD_BYTES,
    CLOUD_PAYLOAD_MAX_BYTES, CLOUD_PAYLOAD_TARGET_BYTES, CLOUD_PAYLOAD_WARN_BYTES,
    CLOUD_SINGLE_TRIP_WARN_BYTES, compactTripForTightBudget, computePayloadHash,
    deduplicateTripsForCloud, fitTripsWithinByteBudget, formatBytesKb,
    getUtf8ByteLength, packTripsIntoBatches, trimTombstonesForCloud
} from './cloud-payload-budget.helper';

const STRIPPED_HEAVY_KEYS = new Set([
    'imageBlobs', 'tileBlobs', 'offlinePackage', 'offlineTiles', 'mapTiles', 'tiles',
    'rawOverpass', 'overpassCache', 'overpassRaw', 'overpassElements', 'osmRaw', 'osmCache',
    'osmTags', 'osmMeta', 'wikimediaRaw', 'wikimediaMeta', 'rawWikimedia', 'imageCache',
    'cachedImages', 'lqip', 'lqipUrl', 'thumbnailData', 'base64', 'rawCache', 'binaryData', 'blob'
]);

const HEAVY_KEY_RE = /(base64|lqip|blob|tile|offline|overpass|osmraw|osmmeta|osmtags|wikimedia|rawcache|imagecache|thumbnaildata)/i;

function isBinaryOrBlob(value: unknown): boolean {
    if (!value || typeof value !== 'object') return false;
    if (typeof Blob !== 'undefined' && value instanceof Blob) return true;
    if (value instanceof ArrayBuffer || ArrayBuffer.isView(value)) return true;
    const tag = Object.prototype.toString.call(value);
    return tag === '[object Blob]' || tag === '[object File]' || tag === '[object ArrayBuffer]';
}

export function stripHeavyValuesDeep<T>(input: T): T {
    if (input === null || input === undefined) return input;
    if (typeof input === 'string') {
        return (isHeavyStringValue(input) ? '' : input) as unknown as T;
    }
    if (typeof input !== 'object') return input;
    if (isBinaryOrBlob(input)) return undefined as unknown as T;
    if (Array.isArray(input)) {
        const out: unknown[] = [];
        for (const item of input) {
            if (isBinaryOrBlob(item)) continue;
            if (typeof item === 'string' && isHeavyStringValue(item)) continue;
            const cleaned = stripHeavyValuesDeep(item);
            if (cleaned !== undefined) out.push(cleaned);
        }
        return out as unknown as T;
    }
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(input as Record<string, unknown>)) {
        if (STRIPPED_HEAVY_KEYS.has(key) || HEAVY_KEY_RE.test(key)) continue;
        if (isBinaryOrBlob(val)) continue;
        if (typeof val === 'string' && isHeavyStringValue(val)) continue;
        const cleaned = stripHeavyValuesDeep(val);
        if (cleaned !== undefined) out[key] = cleaned;
    }
    return out as T;
}

function sanitizeRequestForCloud(req: TripRequest): TripRequest {
    const cleanText = (v: unknown, max = 140) => {
        const s = String(v || '').trim();
        return isHeavyStringValue(s) ? '' : s.slice(0, max);
    };
    const out: TripRequest = {
        origin: cleanText(req.origin, 80),
        destination: cleanText(req.destination, 80),
        departDate: cleanText(req.departDate, 20),
        returnDate: cleanText(req.returnDate, 20),
        days: Number(req.days) || 1,
        adults: Number(req.adults) || 1,
        children: Number(req.children) || 0,
        flightCabin: cleanText(req.flightCabin, 40),
        flightTime: cleanText(req.flightTime, 40),
        directOnly: Boolean(req.directOnly),
        flightNotes: cleanText(req.flightNotes, 120),
        hotelStars: cleanText(req.hotelStars, 20),
        hotelArea: cleanText(req.hotelArea, 80),
        hotelAmenities: cleanText(req.hotelAmenities, 120),
        hotelBudget: cleanText(req.hotelBudget, 60),
        tripStyle: cleanText(req.tripStyle, 40),
        extraNotes: cleanText(req.extraNotes, 160),
        lang: req.lang === 'en' ? 'en' : 'vi'
    };
    if (req.hotelPropertyType) out.hotelPropertyType = cleanText(req.hotelPropertyType, 40);
    if (Array.isArray(req.hotelPropertyTypes) && req.hotelPropertyTypes.length > 0) {
        out.hotelPropertyTypes = req.hotelPropertyTypes.slice(0, 6).map(x => cleanText(x, 32)).filter(Boolean);
    }
    if (req.hotelMinRating) out.hotelMinRating = cleanText(req.hotelMinRating, 16);
    if (req.hotelBedType) out.hotelBedType = cleanText(req.hotelBedType, 32);
    if (typeof req.hotelRooms === 'number' && Number.isFinite(req.hotelRooms)) out.hotelRooms = req.hotelRooms;
    if (Array.isArray(req.hotelPerks) && req.hotelPerks.length > 0) {
        out.hotelPerks = req.hotelPerks.slice(0, 8).map(x => cleanText(x, 32)).filter(Boolean);
    }
    if (Array.isArray(req.sideCities) && req.sideCities.length > 0) {
        out.sideCities = req.sideCities.slice(0, 8).map(x => cleanText(x, 32)).filter(Boolean);
    }
    return out;
}

function sanitizeBudgetItems(items: BudgetItem[]): BudgetItem[] {
    if (!Array.isArray(items)) return [];
    return items.map(item => ({
        label: String(item.label || '').slice(0, 80),
        amountVnd: Number(item.amountVnd) || 0,
        ...(Array.isArray(item.subItems) && item.subItems.length > 0
            ? { subItems: item.subItems.map(sub => ({ label: String(sub.label || '').slice(0, 80), amountVnd: Number(sub.amountVnd) || 0 })) }
            : {})
    }));
}

function sanitizeChecklist(items: ChecklistItem[]): ChecklistItem[] {
    return Array.isArray(items)
        ? items.slice(0, 30).map(item => ({ id: String(item.id || ''), text: String(item.text || '').slice(0, 120), done: Boolean(item.done) }))
        : [];
}

function sanitizeSources(sources: TripCitation[]): TripCitation[] {
    return Array.isArray(sources)
        ? sources.slice(0, 4).map(s => ({ title: String(s.title || '').slice(0, 100), url: sanitizeCloudUrl(s.url) || '', source: String(s.source || '').slice(0, 40) }))
        : [];
}

export function sanitizeTripForCloud(plan: TripPlan): TripPlan {
    const rawPlaces = Array.isArray(plan.places) ? plan.places : [];
    const keptPlaces = rawPlaces.filter(p => Boolean(p.selected || p.isCustom)).slice(0, 40).map(sanitizePlaceForCloud);
    const linkedPlaceIds = new Set(keptPlaces.map(p => p.id).filter(Boolean));
    const keepSelectedOrTop = <T extends { selected?: boolean }>(arr: T[] | undefined, fallbackCount: number): T[] => {
        const list = Array.isArray(arr) ? arr : [];
        const sel = list.filter(x => Boolean(x.selected));
        return sel.length > 0 ? sel : list.slice(0, fallbackCount);
    };
    const keptHotels = keepSelectedOrTop(plan.hotels, 2).map(sanitizeHotelForCloud);
    const keptFlights = keepSelectedOrTop(plan.flights, 2).map(sanitizeFlightForCloud);
    const keptReturnFlights = keepSelectedOrTop(plan.returnFlights, 1).map(sanitizeFlightForCloud);
    const keptTrains = keepSelectedOrTop(plan.trains, 2).map(sanitizeFlightForCloud);
    const keptReturnTrains = keepSelectedOrTop(plan.returnTrains, 1).map(sanitizeFlightForCloud);
    const sanitized: TripPlan = {
        id: String(plan.id || ''),
        mode: plan.mode || 'demo',
        createdAt: String(plan.createdAt || new Date().toISOString()),
        updatedAt: plan.updatedAt ? String(plan.updatedAt) : undefined,
        request: sanitizeRequestForCloud(plan.request),
        headline: String(plan.headline || '').slice(0, 140),
        summary: String(plan.summary || '').slice(0, 240),
        flights: keptFlights,
        hotels: keptHotels,
        places: keptPlaces,
        itinerary: sanitizeItineraryForCloud(plan.itinerary, linkedPlaceIds),
        budget: {
            currency: String(plan.budget?.currency || 'VND'),
            totalVnd: Number(plan.budget?.totalVnd) || 0,
            perPersonVnd: Number(plan.budget?.perPersonVnd) || 0,
            items: sanitizeBudgetItems(plan.budget?.items || [])
        },
        checklist: sanitizeChecklist(plan.checklist),
        sources: sanitizeSources(plan.sources),
        notebookSummary: String(plan.notebookSummary || '').slice(0, 200)
    };

    if (keptReturnFlights.length > 0) sanitized.returnFlights = keptReturnFlights;
    if (keptTrains.length > 0) sanitized.trains = keptTrains;
    if (keptReturnTrains.length > 0) sanitized.returnTrains = keptReturnTrains;
    if (Array.isArray(plan.interCityLegs) && plan.interCityLegs.length > 0) sanitized.interCityLegs = stripHeavyValuesDeep(plan.interCityLegs.slice(0, 12));
    if (plan.exchangeRates && typeof plan.exchangeRates === 'object') sanitized.exchangeRates = stripHeavyValuesDeep(plan.exchangeRates);
    if (Array.isArray(plan.bookedCosts) && plan.bookedCosts.length > 0) sanitized.bookedCosts = stripHeavyValuesDeep(plan.bookedCosts.slice(0, 20));
    if (typeof plan.excludeUnbookedHotelsInBudget === 'boolean') sanitized.excludeUnbookedHotelsInBudget = plan.excludeUnbookedHotelsInBudget;
    if (Array.isArray(plan.packingList) && plan.packingList.length > 0) sanitized.packingList = stripHeavyValuesDeep(plan.packingList.slice(0, 30));
    if (plan.guide && typeof plan.guide === 'object') sanitized.guide = stripHeavyValuesDeep(plan.guide);
    if (plan.dayRoutePrefs && typeof plan.dayRoutePrefs === 'object') sanitized.dayRoutePrefs = stripHeavyValuesDeep(plan.dayRoutePrefs);
    return sanitized;
}
