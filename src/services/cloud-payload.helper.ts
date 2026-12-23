import type {
    BudgetItem,
    ChecklistItem,
    FlightOption,
    HotelOption,
    ItineraryBlock,
    ItineraryDay,
    TripCitation,
    TripPlace,
    TripPlan
} from '../core';

export {
    CLOUD_BATCH_TARGET_BYTES,
    CLOUD_PAYLOAD_MAX_BYTES,
    CLOUD_PAYLOAD_WARN_BYTES,
    CLOUD_SINGLE_TRIP_WARN_BYTES,
    fitTripsWithinByteBudget,
    formatBytesKb,
    getUtf8ByteLength,
    packTripsIntoBatches
} from './cloud-payload-budget.helper';

const STRIPPED_HEAVY_KEYS = new Set([
    'imageBlobs',
    'tileBlobs',
    'offlinePackage',
    'offlineTiles',
    'mapTiles',
    'tiles',
    'rawOverpass',
    'overpassCache',
    'overpassRaw',
    'overpassElements',
    'osmRaw',
    'osmCache',
    'rawCache',
    'binaryData',
    'blob'
]);

const DATA_OR_BLOB_URL_RE = /^(data:|blob:)/i;
const MAX_HTTP_URL_LEN = 512;

export function sanitizeCloudUrl(raw: unknown): string | undefined {
    if (typeof raw !== 'string') return undefined;
    const trimmed = raw.trim();
    if (!trimmed) return undefined;
    if (DATA_OR_BLOB_URL_RE.test(trimmed)) return undefined;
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

export function stripHeavyValuesDeep<T>(input: T): T {
    if (input === null || input === undefined) return input;
    if (typeof input === 'string') {
        return (DATA_OR_BLOB_URL_RE.test(input.trim()) ? '' : input) as unknown as T;
    }
    if (typeof input !== 'object') return input;
    if (isBinaryOrBlob(input)) return undefined as unknown as T;
    if (Array.isArray(input)) {
        const out: unknown[] = [];
        for (const item of input) {
            if (isBinaryOrBlob(item)) continue;
            if (typeof item === 'string' && DATA_OR_BLOB_URL_RE.test(item.trim())) continue;
            const cleaned = stripHeavyValuesDeep(item);
            if (cleaned !== undefined) out.push(cleaned);
        }
        return out as unknown as T;
    }
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(input as Record<string, unknown>)) {
        if (STRIPPED_HEAVY_KEYS.has(key)) continue;
        if (isBinaryOrBlob(val)) continue;
        if (typeof val === 'string' && DATA_OR_BLOB_URL_RE.test(val.trim())) continue;
        const cleaned = stripHeavyValuesDeep(val);
        if (cleaned !== undefined) out[key] = cleaned;
    }
    return out as T;
}

function sanitizePlaceForCloud(place: TripPlace): TripPlace {
    const cleanUrl = sanitizeCloudUrl(place.imageUrl);
    const minimal: TripPlace = {
        id: String(place.id || ''),
        name: String(place.name || ''),
        category: place.category,
        address: String(place.address || ''),
        area: String(place.area || ''),
        lat: Number(place.lat) || 0,
        lng: Number(place.lng) || 0,
        priceVnd: Number(place.priceVnd) || 0,
        priceNote: String(place.priceNote || ''),
        highlight: String(place.highlight || '').slice(0, 240),
        transportHint: String(place.transportHint || '').slice(0, 160),
        durationMin: Number(place.durationMin) || 60,
        recommendedPeriod: place.recommendedPeriod || 'morning',
        selected: Boolean(place.selected),
        day: Number(place.day) || 1
    };
    if (Array.isArray(place.days) && place.days.length > 0) minimal.days = place.days.slice(0, 30);
    if (place.openHours) minimal.openHours = String(place.openHours).slice(0, 120);
    if (place.isCustom) minimal.isCustom = true;
    if (typeof place.rating === 'number' && Number.isFinite(place.rating)) minimal.rating = place.rating;
    if (typeof place.reviewCount === 'number' && Number.isFinite(place.reviewCount)) {
        minimal.reviewCount = place.reviewCount;
    }
    if (cleanUrl) minimal.imageUrl = cleanUrl;
    return minimal;
}

function sanitizeBlockForCloud(block: ItineraryBlock): ItineraryBlock {
    const cleanUrl = sanitizeCloudUrl(block.imageUrl);
    const out: ItineraryBlock = {
        period: String(block.period || ''),
        time: String(block.time || ''),
        place: String(block.place || ''),
        detail: String(block.detail || '').slice(0, 320),
        tip: String(block.tip || '').slice(0, 200)
    };
    if (block.category) out.category = block.category;
    if (block.placeId) out.placeId = String(block.placeId);
    if (block.address) out.address = String(block.address).slice(0, 200);
    if (block.openHours) out.openHours = String(block.openHours).slice(0, 100);
    if (block.dishOrActivity) out.dishOrActivity = String(block.dishOrActivity).slice(0, 160);
    if (typeof block.estimatedCostVnd === 'number') out.estimatedCostVnd = block.estimatedCostVnd;
    if (block.costNote) out.costNote = String(block.costNote).slice(0, 120);
    if (block.transport) out.transport = String(block.transport).slice(0, 120);
    if (typeof block.distanceKm === 'number') out.distanceKm = block.distanceKm;
    if (typeof block.lat === 'number' && Number.isFinite(block.lat)) out.lat = block.lat;
    if (typeof block.lng === 'number' && Number.isFinite(block.lng)) out.lng = block.lng;
    if (cleanUrl) out.imageUrl = cleanUrl;
    return out;
}

function sanitizeItineraryForCloud(days: ItineraryDay[]): ItineraryDay[] {
    if (!Array.isArray(days)) return [];
    return days.map(day => {
        const out: ItineraryDay = {
            day: Number(day.day) || 1,
            date: String(day.date || ''),
            title: String(day.title || ''),
            blocks: Array.isArray(day.blocks) ? day.blocks.map(sanitizeBlockForCloud) : []
        };
        if (typeof day.totalDistanceKm === 'number') out.totalDistanceKm = day.totalDistanceKm;
        if (typeof day.estimatedDayCostVnd === 'number') out.estimatedDayCostVnd = day.estimatedDayCostVnd;
        return out;
    });
}

function sanitizeHotelForCloud(hotel: HotelOption): HotelOption {
    const cleanUrl = sanitizeCloudUrl(hotel.imageUrl);
    const out: HotelOption = {
        id: String(hotel.id || ''),
        name: String(hotel.name || ''),
        stars: String(hotel.stars || ''),
        area: String(hotel.area || ''),
        rating: String(hotel.rating || ''),
        estimatedNightlyVnd: Number(hotel.estimatedNightlyVnd) || 0,
        totalEstimatedVnd: Number(hotel.totalEstimatedVnd) || 0,
        highlights: Array.isArray(hotel.highlights) ? hotel.highlights.slice(0, 4).map(h => String(h).slice(0, 80)) : [],
        badge: String(hotel.badge || ''),
        reason: String(hotel.reason || '').slice(0, 180),
        bookingUrl: sanitizeCloudUrl(hotel.bookingUrl) || ''
    };
    if (hotel.address) out.address = String(hotel.address).slice(0, 200);
    if (hotel.propertyType) out.propertyType = String(hotel.propertyType);
    if (hotel.checkInTime) out.checkInTime = String(hotel.checkInTime);
    if (hotel.checkOutTime) out.checkOutTime = String(hotel.checkOutTime);
    if (hotel.freeCancellation !== undefined) out.freeCancellation = Boolean(hotel.freeCancellation);
    if (hotel.breakfastIncluded !== undefined) out.breakfastIncluded = Boolean(hotel.breakfastIncluded);
    if (typeof hotel.lat === 'number' && Number.isFinite(hotel.lat)) out.lat = hotel.lat;
    if (typeof hotel.lng === 'number' && Number.isFinite(hotel.lng)) out.lng = hotel.lng;
    if (cleanUrl) out.imageUrl = cleanUrl;
    if (hotel.selected) out.selected = true;
    return out;
}

function sanitizeFlightForCloud(flight: FlightOption): FlightOption {
    const out: FlightOption = {
        id: String(flight.id || ''),
        airline: String(flight.airline || ''),
        route: String(flight.route || ''),
        departureTime: String(flight.departureTime || ''),
        arrivalTime: String(flight.arrivalTime || ''),
        duration: String(flight.duration || ''),
        stops: String(flight.stops || ''),
        cabin: String(flight.cabin || ''),
        estimatedPriceVnd: Number(flight.estimatedPriceVnd) || 0,
        badge: String(flight.badge || ''),
        reason: String(flight.reason || '').slice(0, 160),
        bookingUrl: sanitizeCloudUrl(flight.bookingUrl) || ''
    };
    if (flight.leg) out.leg = flight.leg;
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
        const out: BudgetItem = {
            label: String(item.label || ''),
            amountVnd: Number(item.amountVnd) || 0
        };
        if (Array.isArray(item.subItems) && item.subItems.length > 0) {
            out.subItems = item.subItems.map(sub => ({
                label: String(sub.label || ''),
                amountVnd: Number(sub.amountVnd) || 0
            }));
        }
        return out;
    });
}

function sanitizeChecklist(items: ChecklistItem[]): ChecklistItem[] {
    if (!Array.isArray(items)) return [];
    return items.map(item => ({
        id: String(item.id || ''),
        text: String(item.text || ''),
        done: Boolean(item.done)
    }));
}

function sanitizeSources(sources: TripCitation[]): TripCitation[] {
    if (!Array.isArray(sources)) return [];
    return sources.slice(0, 6).map(s => ({
        title: String(s.title || '').slice(0, 120),
        url: sanitizeCloudUrl(s.url) || '',
        source: String(s.source || '').slice(0, 60)
    }));
}

export function sanitizeTripForCloud(plan: TripPlan): TripPlan {
    const rawPlaces = Array.isArray(plan.places) ? plan.places : [];
    const keptPlaces = rawPlaces.filter(p => Boolean(p.selected || p.isCustom));
    const rawHotels = Array.isArray(plan.hotels) ? plan.hotels : [];
    const selectedHotels = rawHotels.filter(h => Boolean(h.selected));
    const keptHotels = selectedHotels.length > 0 ? selectedHotels : rawHotels.slice(0, 3);
    const rawFlights = Array.isArray(plan.flights) ? plan.flights : [];
    const selectedFlights = rawFlights.filter(f => Boolean(f.selected));
    const keptFlights = selectedFlights.length > 0 ? selectedFlights : rawFlights.slice(0, 2);
    const rawReturnFlights = Array.isArray(plan.returnFlights) ? plan.returnFlights : [];
    const selectedReturnFlights = rawReturnFlights.filter(f => Boolean(f.selected));
    const keptReturnFlights = selectedReturnFlights.length > 0
        ? selectedReturnFlights
        : rawReturnFlights.slice(0, 2);

    const sanitized: TripPlan = {
        id: String(plan.id || ''),
        mode: plan.mode || 'demo',
        createdAt: String(plan.createdAt || new Date().toISOString()),
        updatedAt: plan.updatedAt ? String(plan.updatedAt) : undefined,
        request: stripHeavyValuesDeep({ ...plan.request }),
        headline: String(plan.headline || ''),
        summary: String(plan.summary || '').slice(0, 400),
        flights: keptFlights.map(sanitizeFlightForCloud),
        hotels: keptHotels.map(sanitizeHotelForCloud),
        places: keptPlaces.map(sanitizePlaceForCloud),
        itinerary: sanitizeItineraryForCloud(plan.itinerary),
        budget: {
            currency: String(plan.budget?.currency || 'VND'),
            totalVnd: Number(plan.budget?.totalVnd) || 0,
            perPersonVnd: Number(plan.budget?.perPersonVnd) || 0,
            items: sanitizeBudgetItems(plan.budget?.items || [])
        },
        checklist: sanitizeChecklist(plan.checklist),
        sources: sanitizeSources(plan.sources),
        notebookSummary: String(plan.notebookSummary || '').slice(0, 300)
    };

    if (keptReturnFlights.length > 0) {
        sanitized.returnFlights = keptReturnFlights.map(sanitizeFlightForCloud);
    }
    if (plan.dayRoutePrefs && typeof plan.dayRoutePrefs === 'object') {
        sanitized.dayRoutePrefs = stripHeavyValuesDeep(plan.dayRoutePrefs);
    }
    return sanitized;
}
