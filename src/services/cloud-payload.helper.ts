import type {
    BudgetItem, ChecklistItem, FlightOption, HotelOption, ItineraryBlock,
    ItineraryDay, TripCitation, TripPlace, TripPlan, TripRequest
} from '../core';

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
const DATA_OR_BLOB_URL_RE = /^(data:|blob:)/i;
const EMBEDDED_BASE64_RE = /;base64,/i;
const LQIP_URL_RE = /(?:[?&](?:w|width)=56(?:&|$)|\/56px-|lqip)/i;
const MAX_HTTP_URL_LEN = 320;

export function sanitizeCloudUrl(raw: unknown): string | undefined {
    if (typeof raw !== 'string') return undefined;
    const trimmed = raw.trim();
    if (!trimmed) return undefined;
    if (DATA_OR_BLOB_URL_RE.test(trimmed) || EMBEDDED_BASE64_RE.test(trimmed) || LQIP_URL_RE.test(trimmed)) return undefined;
    if (/^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?(?:\/|$)/i.test(trimmed)) return undefined;
    if (/(?:^|\/)assets\/hotels\//i.test(trimmed)) return undefined;
    if (trimmed.length > MAX_HTTP_URL_LEN) return undefined;
    if (/^(https?:\/\/|\.\/|\/)/i.test(trimmed)) return trimmed;
    return undefined;
}

function isBinaryOrBlob(value: unknown): boolean {
    if (!value || typeof value !== 'object') return false;
    if (typeof Blob !== 'undefined' && value instanceof Blob) return true;
    if (value instanceof ArrayBuffer || ArrayBuffer.isView(value)) return true;
    const tag = Object.prototype.toString.call(value);
    return tag === '[object Blob]' || tag === '[object File]' || tag === '[object ArrayBuffer]';
}

function isHeavyStringValue(val: string): boolean {
    const trimmed = val.trim();
    return DATA_OR_BLOB_URL_RE.test(trimmed) || EMBEDDED_BASE64_RE.test(trimmed) || trimmed.length > 4096;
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
    return out;
}

function sanitizePlaceForCloud(place: TripPlace): TripPlace {
    const cleanUrl = sanitizeCloudUrl(place.imageUrl);
    const minimal: TripPlace = {
        id: String(place.id || ''),
        name: String(place.name || '').slice(0, 120),
        category: place.category,
        address: String(place.address || '').slice(0, 160),
        area: String(place.area || '').slice(0, 80),
        lat: Math.round((Number(place.lat) || 0) * 10000) / 10000,
        lng: Math.round((Number(place.lng) || 0) * 10000) / 10000,
        priceVnd: Number(place.priceVnd) || 0,
        priceNote: String(place.priceNote || '').slice(0, 80),
        highlight: String(place.highlight || '').slice(0, 160),
        transportHint: String(place.transportHint || '').slice(0, 100),
        durationMin: Number(place.durationMin) || 60,
        recommendedPeriod: place.recommendedPeriod || 'morning',
        selected: Boolean(place.selected),
        day: Number(place.day) || 1
    };
    if (Array.isArray(place.days) && place.days.length > 0) minimal.days = place.days.slice(0, 21);
    if (place.openHours) minimal.openHours = String(place.openHours).slice(0, 80);
    if (place.isCustom) minimal.isCustom = true;
    if (typeof place.rating === 'number' && Number.isFinite(place.rating)) minimal.rating = place.rating;
    if (typeof place.reviewCount === 'number' && Number.isFinite(place.reviewCount)) {
        minimal.reviewCount = place.reviewCount;
    }
    if (cleanUrl) minimal.imageUrl = cleanUrl;
    return minimal;
}

function sanitizeBlockForCloud(block: ItineraryBlock, linkedPlaceIds: Set<string>): ItineraryBlock {
    const hasLinkedPlace = Boolean(block.placeId && linkedPlaceIds.has(String(block.placeId)));
    const cleanUrl = hasLinkedPlace ? undefined : sanitizeCloudUrl(block.imageUrl);
    const out: ItineraryBlock = {
        period: String(block.period || ''),
        time: String(block.time || ''),
        place: String(block.place || '').slice(0, 120),
        detail: String(block.detail || '').slice(0, 180),
        tip: String(block.tip || '').slice(0, 120)
    };
    if (block.category) out.category = block.category;
    if (block.placeId) out.placeId = String(block.placeId);
    if (!hasLinkedPlace && block.address) out.address = String(block.address).slice(0, 140);
    if (!hasLinkedPlace && block.openHours) out.openHours = String(block.openHours).slice(0, 80);
    if (block.dishOrActivity) out.dishOrActivity = String(block.dishOrActivity).slice(0, 100);
    if (typeof block.estimatedCostVnd === 'number') out.estimatedCostVnd = block.estimatedCostVnd;
    if (block.costNote) out.costNote = String(block.costNote).slice(0, 80);
    if (block.transport) out.transport = String(block.transport).slice(0, 80);
    if (typeof block.distanceKm === 'number') out.distanceKm = Math.round(block.distanceKm * 100) / 100;
    if (typeof block.lat === 'number' && Number.isFinite(block.lat)) out.lat = Math.round(block.lat * 10000) / 10000;
    if (typeof block.lng === 'number' && Number.isFinite(block.lng)) out.lng = Math.round(block.lng * 10000) / 10000;
    if (cleanUrl) out.imageUrl = cleanUrl;
    return out;
}

function sanitizeItineraryForCloud(days: ItineraryDay[], linkedPlaceIds: Set<string>): ItineraryDay[] {
    if (!Array.isArray(days)) return [];
    return days.slice(0, 21).map(day => {
        const out: ItineraryDay = {
            day: Number(day.day) || 1,
            date: String(day.date || ''),
            title: String(day.title || '').slice(0, 100),
            blocks: Array.isArray(day.blocks) ? day.blocks.map(b => sanitizeBlockForCloud(b, linkedPlaceIds)) : []
        };
        if (typeof day.totalDistanceKm === 'number') out.totalDistanceKm = Math.round(day.totalDistanceKm * 100) / 100;
        if (typeof day.estimatedDayCostVnd === 'number') out.estimatedDayCostVnd = day.estimatedDayCostVnd;
        return out;
    });
}

function sanitizeHotelForCloud(hotel: HotelOption): HotelOption {
    const cleanUrl = sanitizeCloudUrl(hotel.imageUrl);
    const out: HotelOption = {
        id: String(hotel.id || ''),
        name: String(hotel.name || '').slice(0, 120),
        stars: String(hotel.stars || ''),
        area: String(hotel.area || '').slice(0, 80),
        rating: String(hotel.rating || ''),
        estimatedNightlyVnd: Number(hotel.estimatedNightlyVnd) || 0,
        totalEstimatedVnd: Number(hotel.totalEstimatedVnd) || 0,
        highlights: Array.isArray(hotel.highlights) ? hotel.highlights.slice(0, 3).map(h => String(h).slice(0, 60)) : [],
        badge: String(hotel.badge || '').slice(0, 40),
        reason: String(hotel.reason || '').slice(0, 120),
        bookingUrl: sanitizeCloudUrl(hotel.bookingUrl) || ''
    };
    if (hotel.address) out.address = String(hotel.address).slice(0, 150);
    if (hotel.propertyType) out.propertyType = String(hotel.propertyType);
    if (hotel.checkInTime) out.checkInTime = String(hotel.checkInTime);
    if (hotel.checkOutTime) out.checkOutTime = String(hotel.checkOutTime);
    if (hotel.freeCancellation !== undefined) out.freeCancellation = Boolean(hotel.freeCancellation);
    if (hotel.breakfastIncluded !== undefined) out.breakfastIncluded = Boolean(hotel.breakfastIncluded);
    if (typeof hotel.lat === 'number' && Number.isFinite(hotel.lat)) out.lat = Math.round(hotel.lat * 10000) / 10000;
    if (typeof hotel.lng === 'number' && Number.isFinite(hotel.lng)) out.lng = Math.round(hotel.lng * 10000) / 10000;
    if (cleanUrl) out.imageUrl = cleanUrl;
    if (hotel.selected) out.selected = true;
    return out;
}

function sanitizeFlightForCloud(flight: FlightOption): FlightOption {
    const out: FlightOption = {
        id: String(flight.id || ''),
        airline: String(flight.airline || '').slice(0, 60),
        route: String(flight.route || '').slice(0, 60),
        departureTime: String(flight.departureTime || ''),
        arrivalTime: String(flight.arrivalTime || ''),
        duration: String(flight.duration || ''),
        stops: String(flight.stops || ''),
        cabin: String(flight.cabin || ''),
        estimatedPriceVnd: Number(flight.estimatedPriceVnd) || 0,
        badge: String(flight.badge || '').slice(0, 40),
        reason: String(flight.reason || '').slice(0, 100),
        bookingUrl: sanitizeCloudUrl(flight.bookingUrl) || ''
    };
    if (flight.leg) out.leg = flight.leg;
    if (flight.mode) out.mode = flight.mode;
    if (flight.trainType) out.trainType = flight.trainType;
    if (flight.trainCode) out.trainCode = String(flight.trainCode).slice(0, 24);
    if (flight.departureStation) out.departureStation = String(flight.departureStation).slice(0, 80);
    if (flight.arrivalStation) out.arrivalStation = String(flight.arrivalStation).slice(0, 80);
    if (flight.seatClass) out.seatClass = String(flight.seatClass).slice(0, 40);
    if (flight.airlineCode) out.airlineCode = String(flight.airlineCode);
    if (flight.flightNumber) out.flightNumber = String(flight.flightNumber);
    if (flight.originAirport) out.originAirport = String(flight.originAirport);
    if (flight.destinationAirport) out.destinationAirport = String(flight.destinationAirport);
    if (flight.selected) out.selected = true;
    return out;
}

function sanitizeBudgetItems(items: BudgetItem[]): BudgetItem[] {
    if (!Array.isArray(items)) return [];
    return items.map(item => {
        const out: BudgetItem = { label: String(item.label || '').slice(0, 80), amountVnd: Number(item.amountVnd) || 0 };
        if (Array.isArray(item.subItems) && item.subItems.length > 0) {
            out.subItems = item.subItems.map(sub => ({ label: String(sub.label || '').slice(0, 80), amountVnd: Number(sub.amountVnd) || 0 }));
        }
        return out;
    });
}

function sanitizeChecklist(items: ChecklistItem[]): ChecklistItem[] {
    if (!Array.isArray(items)) return [];
    return items.slice(0, 30).map(item => ({ id: String(item.id || ''), text: String(item.text || '').slice(0, 120), done: Boolean(item.done) }));
}

function sanitizeSources(sources: TripCitation[]): TripCitation[] {
    if (!Array.isArray(sources)) return [];
    return sources.slice(0, 4).map(s => ({ title: String(s.title || '').slice(0, 100), url: sanitizeCloudUrl(s.url) || '', source: String(s.source || '').slice(0, 40) }));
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
        id: String(plan.id || ''), mode: plan.mode || 'demo',
        createdAt: String(plan.createdAt || new Date().toISOString()),
        updatedAt: plan.updatedAt ? String(plan.updatedAt) : undefined,
        request: sanitizeRequestForCloud(plan.request),
        headline: String(plan.headline || '').slice(0, 140),
        summary: String(plan.summary || '').slice(0, 240),
        flights: keptFlights, hotels: keptHotels, places: keptPlaces,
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
    if (plan.guide && typeof plan.guide === 'object') sanitized.guide = stripHeavyValuesDeep(plan.guide);
    if (plan.dayRoutePrefs && typeof plan.dayRoutePrefs === 'object') sanitized.dayRoutePrefs = stripHeavyValuesDeep(plan.dayRoutePrefs);
    return sanitized;
}
