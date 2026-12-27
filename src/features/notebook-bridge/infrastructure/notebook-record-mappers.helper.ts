import type {
    BilingualAttractionRecord, BilingualDiningRecord, BilingualHotelRecord,
    FlightOption, HotelOption, LangCode, TripCitation, TripPlace
} from '../../../core';
import { tField, tFieldList } from '../../../core';
import type {
    NotebookFlightRecord, NotebookHotelRecord, NotebookParsedBundle, NotebookPlaceRecord
} from '../domain/notebook-schema.types';

export function deterministicJitter(
    center: { lat: number; lng: number },
    seed: string
): { lat: number; lng: number } {
    let hash = 2166136261;
    for (let i = 0; i < seed.length; i++) hash = Math.imul(hash ^ seed.charCodeAt(i), 16777619);
    const angle = ((Math.abs(hash) % 360) * Math.PI) / 180;
    const radius = 0.008 + ((Math.abs(hash >> 8) % 100) / 100) * 0.015;
    return {
        lat: Math.round((center.lat + Math.sin(angle) * radius) * 10000) / 10000,
        lng: Math.round((center.lng + Math.cos(angle) * radius) * 10000) / 10000
    };
}

export function toFlightOption(rec: NotebookFlightRecord, lang: LangCode): FlightOption {
    const isTrain = rec.mode === 'train';
    const stops = tField(rec.stops, lang) || (isTrain ? (lang === 'en' ? 'Direct rail' : 'Chạy thẳng') : (lang === 'en' ? 'Nonstop' : 'Bay thẳng'));
    const cabin = tField(rec.cabin, lang) || (isTrain ? (rec.seatClass || 'soft_seat') : 'Economy');
    return {
        id: rec.id,
        mode: isTrain ? 'train' : 'flight',
        leg: rec.leg,
        airline: rec.airline,
        flightNumber: rec.flightNumber || rec.trainCode,
        aircraft: rec.aircraft,
        trainType: rec.trainType,
        trainCode: rec.trainCode,
        departureStation: rec.departureStation,
        arrivalStation: rec.arrivalStation,
        departureStationLat: rec.departureStationLat,
        departureStationLng: rec.departureStationLng,
        stationLat: rec.stationLat,
        stationLng: rec.stationLng,
        seatClass: rec.seatClass,
        maxSpeedKmh: rec.maxSpeedKmh,
        amenities: rec.amenities ? tFieldList(rec.amenities, lang) : undefined,
        route: rec.route,
        departureTime: rec.departureTime,
        arrivalTime: rec.arrivalTime,
        duration: rec.duration,
        stops,
        cabin,
        estimatedPriceVnd: rec.estimatedPriceVnd,
        badge: rec.badge ? tField(rec.badge, lang) : '',
        reason: rec.reason ? tField(rec.reason, lang) : '',
        bookingUrl: rec.bookingUrl || (isTrain ? 'https://dsvn.vn/' : `https://www.google.com/travel/flights?q=${encodeURIComponent(`${rec.airline} ${rec.route}`)}`),
        lat: rec.stationLat,
        lng: rec.stationLng,
        selected: false,
        verifiedSource: rec.verifiedSource,
        bilingual: { badge: rec.badge, reason: rec.reason, stops: rec.stops, cabin: rec.cabin }
    };
}

export function toHotelOption(
    rec: NotebookHotelRecord,
    lang: LangCode,
    nights: number,
    rooms: number
): HotelOption {
    const amenities = tFieldList(rec.amenities, lang);
    const name = tField(rec.name, lang);
    return {
        id: rec.id,
        name,
        stars: rec.stars,
        area: tField(rec.area, lang),
        address: tField(rec.address, lang),
        rating: `${rec.rating.toFixed(1)}/10`,
        imageUrl: rec.imageUrl,
        images: rec.images,
        propertyType: rec.propertyType,
        freeCancellation: rec.hasFreeCancellation,
        breakfastIncluded: rec.hasBreakfastIncluded,
        hasPool: rec.hasPool,
        nearBeach: rec.isNearBeach,
        hasBidet: rec.hasBidet,
        estimatedNightlyVnd: rec.estimatedNightlyVnd,
        totalEstimatedVnd: rec.estimatedNightlyVnd * nights * rooms,
        highlights: amenities.slice(0, 3),
        amenities,
        badge: rec.verifiedSource ? (lang === 'en' ? 'Verified' : 'Đã xác thực') : '',
        reason: tField(rec.description, lang),
        bookingUrl: rec.bookingUrl || `https://www.google.com/travel/hotels?q=${encodeURIComponent(name)}`,
        lat: rec.lat,
        lng: rec.lng,
        selected: false,
        verifiedSource: rec.verifiedSource,
        bilingual: { name: rec.name, area: rec.area, address: rec.address, reason: rec.description, amenities: rec.amenities }
    };
}

export function toTripPlace(rec: NotebookPlaceRecord, lang: LangCode): TripPlace {
    const recommendedPeriod: TripPlace['recommendedPeriod'] = rec.recommendedPeriod === 'dinner' ? 'evening' : rec.recommendedPeriod;
    return {
        id: rec.id,
        name: tField(rec.name, lang),
        category: rec.category,
        subCategory: rec.subCategory,
        address: tField(rec.address, lang),
        area: tField(rec.area, lang),
        lat: rec.lat ?? 0,
        lng: rec.lng ?? 0,
        priceVnd: rec.priceVnd,
        priceNote: rec.priceVnd > 0 ? `${rec.priceVnd.toLocaleString('vi-VN')}đ` : (lang === 'en' ? 'Free' : 'Miễn phí'),
        highlight: tField(rec.description, lang),
        openHours: rec.openingHours,
        signatureItems: tFieldList(rec.signatureItems, lang),
        imageUrl: rec.imageUrl,
        images: rec.images,
        transportHint: tField(rec.transportHint, lang) || (lang === 'en' ? 'Walk / Taxi' : 'Đi bộ / Taxi'),
        durationMin: rec.durationMin,
        recommendedPeriod,
        selected: false,
        day: 1,
        rating: rec.rating,
        sourceLink: rec.sourceLink,
        verifiedSource: rec.verifiedSource,
        bilingual: { name: rec.name, area: rec.area, address: rec.address, highlight: rec.description, signatureItems: rec.signatureItems, transportHint: rec.transportHint }
    };
}

export function buildBilingualRegionRecords(
    hotels: NotebookHotelRecord[],
    places: NotebookPlaceRecord[],
    destKey: string,
    nowIso: string,
    fallbackCenter: { lat: number; lng: number }
): {
    hotelRecords: BilingualHotelRecord[];
    diningRecords: BilingualDiningRecord[];
    actRecords: BilingualAttractionRecord[];
} {
    const hotelRecords: BilingualHotelRecord[] = hotels.map(h => ({
        id: h.id, destinationKey: destKey, updatedAt: nowIso, name: h.name, area: h.area,
        address: h.address, description: h.description, amenities: h.amenities, stars: h.stars,
        rating: h.rating, estimatedNightlyVnd: h.estimatedNightlyVnd, imageUrl: h.imageUrl || '',
        images: h.images, lat: h.lat ?? fallbackCenter.lat, lng: h.lng ?? fallbackCenter.lng,
        freeCancellation: h.hasFreeCancellation, breakfastIncluded: h.hasBreakfastIncluded,
        hasPool: h.hasPool, nearBeach: h.isNearBeach, hasBidet: h.hasBidet,
        propertyType: h.propertyType, verifiedSource: h.verifiedSource
    }));
    const diningRecords: BilingualDiningRecord[] = places.filter(p => p.category === 'food').map(p => ({
        id: p.id, destinationKey: destKey, updatedAt: nowIso, name: p.name, area: p.area,
        address: p.address, description: p.description,
        specialty: { vi: p.signature?.vi || p.signatureItems.vi?.[0] || '', en: p.signature?.en || p.signatureItems.en?.[0] || '' },
        tags: p.signatureItems, priceVnd: p.priceVnd, openHours: p.openingHours,
        imageUrl: p.imageUrl, images: p.images, lat: p.lat ?? fallbackCenter.lat, lng: p.lng ?? fallbackCenter.lng,
        recommendedPeriod: p.recommendedPeriod === 'dinner' ? 'evening' : p.recommendedPeriod,
        subCategory: p.subCategory, verifiedSource: p.verifiedSource, transportHint: p.transportHint
    }));
    const actRecords: BilingualAttractionRecord[] = places.filter(p => p.category === 'play').map(p => ({
        id: p.id, destinationKey: destKey, updatedAt: nowIso, name: p.name, area: p.area,
        address: p.address, description: p.description, tags: p.signatureItems, priceVnd: p.priceVnd,
        openHours: p.openingHours, durationMin: p.durationMin, imageUrl: p.imageUrl, images: p.images,
        lat: p.lat ?? fallbackCenter.lat, lng: p.lng ?? fallbackCenter.lng,
        recommendedPeriod: p.recommendedPeriod === 'dinner' ? 'evening' : p.recommendedPeriod,
        subCategory: p.subCategory, verifiedSource: p.verifiedSource, transportHint: p.transportHint
    }));
    return { hotelRecords, diningRecords, actRecords };
}

export function mergeNotebookCitations(
    existingSources: TripCitation[] | undefined,
    bundle: NotebookParsedBundle,
    hotels: NotebookHotelRecord[],
    places: NotebookPlaceRecord[]
): TripCitation[] {
    const citationMap = new Map<string, TripCitation>((existingSources || []).map(s => [s.title.toLowerCase(), s]));
    const pushCite = (title?: string, url = '#') => {
        const clean = String(title || '').trim();
        if (clean && !citationMap.has(clean.toLowerCase())) {
            citationMap.set(clean.toLowerCase(), { title: clean, url, source: 'NotebookLM' });
        }
    };
    bundle.sources.forEach(s => pushCite(s.title, s.url));
    [...bundle.flights, ...bundle.returnFlights, ...(bundle.trains || []), ...(bundle.returnTrains || []), ...hotels, ...places]
        .forEach(i => pushCite(i.verifiedSource));
    return [...citationMap.values()];
}
