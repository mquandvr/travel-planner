import type {
    BilingualMap, FlightOption, HotelBilingualFields, HotelOption,
    ItineraryBlock, ItineraryDay, PlaceBilingualFields, TripPlace
} from '../core';

const DATA_OR_BLOB_URL_RE = /^(data:|blob:)/i;
const EMBEDDED_BASE64_RE = /;base64,/i;
const LQIP_URL_RE = /(?:[?&](?:w|width)=56(?:&|$)|\/56px-|lqip)/i;
const MAX_HTTP_URL_LEN = 320;

export function isHeavyStringValue(val: string): boolean {
    const trimmed = val.trim();
    return DATA_OR_BLOB_URL_RE.test(trimmed) || EMBEDDED_BASE64_RE.test(trimmed) || trimmed.length > 4096;
}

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

function cleanShortText(raw: unknown, maxLen: number): string | undefined {
    if (typeof raw !== 'string') return undefined;
    const trimmed = raw.trim();
    if (!trimmed || isHeavyStringValue(trimmed)) return undefined;
    return trimmed.slice(0, maxLen);
}

function sanitizeBilingualTextMap(
    raw: BilingualMap<string> | undefined,
    maxLen: number
): BilingualMap<string> | undefined {
    if (!raw || typeof raw !== 'object') return undefined;
    const vi = cleanShortText(raw.vi, maxLen);
    const en = cleanShortText(raw.en, maxLen);
    if (!vi && !en) return undefined;
    const out: BilingualMap<string> = {};
    if (vi) out.vi = vi;
    if (en) out.en = en;
    return out;
}

function sanitizeBilingualListMap(
    raw: BilingualMap<string[]> | undefined,
    maxItems: number,
    maxItemLen: number
): BilingualMap<string[]> | undefined {
    if (!raw || typeof raw !== 'object') return undefined;
    const cleanArr = (arr: unknown): string[] | undefined => {
        if (!Array.isArray(arr)) return undefined;
        const items = arr
            .slice(0, maxItems)
            .map(entry => cleanShortText(entry, maxItemLen))
            .filter((entry): entry is string => Boolean(entry));
        return items.length > 0 ? items : undefined;
    };
    const vi = cleanArr(raw.vi);
    const en = cleanArr(raw.en);
    if (!vi && !en) return undefined;
    const out: BilingualMap<string[]> = {};
    if (vi) out.vi = vi;
    if (en) out.en = en;
    return out;
}

function sanitizePlaceBilingual(raw: PlaceBilingualFields | undefined): PlaceBilingualFields | undefined {
    if (!raw || typeof raw !== 'object') return undefined;
    const name = sanitizeBilingualTextMap(raw.name, 120);
    const area = sanitizeBilingualTextMap(raw.area, 80);
    const address = sanitizeBilingualTextMap(raw.address, 180);
    const highlight = sanitizeBilingualTextMap(raw.highlight, 160);
    const signatureItems = sanitizeBilingualListMap(raw.signatureItems, 6, 48);
    const transportHint = sanitizeBilingualTextMap(raw.transportHint, 100);
    if (!name && !area && !address && !highlight && !signatureItems && !transportHint) return undefined;
    const out: PlaceBilingualFields = {};
    if (name) out.name = name;
    if (area) out.area = area;
    if (address) out.address = address;
    if (highlight) out.highlight = highlight;
    if (signatureItems) out.signatureItems = signatureItems;
    if (transportHint) out.transportHint = transportHint;
    return out;
}

function sanitizeHotelBilingual(raw: HotelBilingualFields | undefined): HotelBilingualFields | undefined {
    if (!raw || typeof raw !== 'object') return undefined;
    const name = sanitizeBilingualTextMap(raw.name, 120);
    const area = sanitizeBilingualTextMap(raw.area, 80);
    const address = sanitizeBilingualTextMap(raw.address, 180);
    const reason = sanitizeBilingualTextMap(raw.reason, 120);
    const amenities = sanitizeBilingualListMap(raw.amenities, 8, 48);
    if (!name && !area && !address && !reason && !amenities) return undefined;
    const out: HotelBilingualFields = {};
    if (name) out.name = name;
    if (area) out.area = area;
    if (address) out.address = address;
    if (reason) out.reason = reason;
    if (amenities) out.amenities = amenities;
    return out;
}

export function sanitizePlaceForCloud(place: TripPlace): TripPlace {
    const cleanUrl = sanitizeCloudUrl(place.imageUrl);
    const addressEn = cleanShortText(place.addressEn, 180);
    const addressVi = cleanShortText(place.addressVi, 180);
    const addressLocal = cleanShortText(place.addressLocal, 180);
    const googlePlaceId = cleanShortText(place.googlePlaceId, 120);
    const bilingual = sanitizePlaceBilingual(place.bilingual);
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
    if (addressEn) minimal.addressEn = addressEn;
    if (addressVi) minimal.addressVi = addressVi;
    if (addressLocal) minimal.addressLocal = addressLocal;
    if (place.localName) minimal.localName = cleanShortText(place.localName, 80);
    if (place.city) minimal.city = cleanShortText(place.city, 48);
    if (place.lastEntry) minimal.lastEntry = cleanShortText(place.lastEntry, 24);
    if (place.bookingRule) minimal.bookingRule = cleanShortText(place.bookingRule, 140);
    if (place.crowdTips) minimal.crowdTips = cleanShortText(place.crowdTips, 140);
    if (typeof place.priceCny === 'number' && Number.isFinite(place.priceCny)) minimal.priceCny = place.priceCny;
    if (googlePlaceId) minimal.googlePlaceId = googlePlaceId;
    if (bilingual) minimal.bilingual = bilingual;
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

export function sanitizeBlockForCloud(block: ItineraryBlock, linkedPlaceIds: Set<string>): ItineraryBlock {
    const hasLinkedPlace = Boolean(block.placeId && linkedPlaceIds.has(String(block.placeId)));
    const cleanUrl = hasLinkedPlace ? undefined : sanitizeCloudUrl(block.imageUrl);
    const addressEn = cleanShortText(block.addressEn, 180);
    const addressVi = cleanShortText(block.addressVi, 180);
    const addressLocal = cleanShortText(block.addressLocal, 180);
    const googlePlaceId = cleanShortText(block.googlePlaceId, 120);
    const bilingual = sanitizePlaceBilingual(block.bilingual);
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
    if (addressEn) out.addressEn = addressEn;
    if (addressVi) out.addressVi = addressVi;
    if (addressLocal) out.addressLocal = addressLocal;
    if (block.localName) out.localName = cleanShortText(block.localName, 80);
    if (block.city) out.city = cleanShortText(block.city, 48);
    if (googlePlaceId) out.googlePlaceId = googlePlaceId;
    if (bilingual) out.bilingual = bilingual;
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

export function sanitizeItineraryForCloud(days: ItineraryDay[], linkedPlaceIds: Set<string>): ItineraryDay[] {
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

export function sanitizeHotelForCloud(hotel: HotelOption): HotelOption {
    const cleanUrl = sanitizeCloudUrl(hotel.imageUrl);
    const addressEn = cleanShortText(hotel.addressEn, 180);
    const addressVi = cleanShortText(hotel.addressVi, 180);
    const addressLocal = cleanShortText(hotel.addressLocal, 180);
    const googlePlaceId = cleanShortText(hotel.googlePlaceId, 120);
    const bilingual = sanitizeHotelBilingual(hotel.bilingual);
    const out: HotelOption = {
        id: String(hotel.id || ''), name: String(hotel.name || '').slice(0, 120),
        stars: String(hotel.stars || ''), area: String(hotel.area || '').slice(0, 80),
        rating: String(hotel.rating || ''),
        estimatedNightlyVnd: Number(hotel.estimatedNightlyVnd) || 0, totalEstimatedVnd: Number(hotel.totalEstimatedVnd) || 0,
        highlights: Array.isArray(hotel.highlights) ? hotel.highlights.slice(0, 3).map(h => String(h).slice(0, 60)) : [],
        badge: String(hotel.badge || '').slice(0, 40), reason: String(hotel.reason || '').slice(0, 120),
        bookingUrl: sanitizeCloudUrl(hotel.bookingUrl) || ''
    };
    if (hotel.address) out.address = String(hotel.address).slice(0, 150);
    if (addressEn) out.addressEn = addressEn;
    if (addressVi) out.addressVi = addressVi;
    if (addressLocal) out.addressLocal = addressLocal;
    if (hotel.localName) out.localName = cleanShortText(hotel.localName, 80);
    if (hotel.city) out.city = cleanShortText(hotel.city, 48);
    if (typeof hotel.stayNights === 'number' && Number.isFinite(hotel.stayNights)) out.stayNights = hotel.stayNights;
    if (googlePlaceId) out.googlePlaceId = googlePlaceId;
    if (bilingual) out.bilingual = bilingual;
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

export function sanitizeFlightForCloud(flight: FlightOption): FlightOption {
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
