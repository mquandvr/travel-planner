import { formatOverpassAddress } from '../../../core';
import type { HotelOption, LangCode, TripPlace } from '../../../core';

export interface RawOverpassElement {
    id: number | string;
    type: string;
    lat?: number;
    lon?: number;
    center?: { lat: number; lon: number };
    tags?: Record<string, string>;
}

export interface NormalizedOsmDestination {
    places: TripPlace[];
    hotels: HotelOption[];
    osmTagsByHotelId: Record<string, Record<string, string>>;
    osmTagsByPlaceId: Record<string, Record<string, string>>;
}

export function normalizeOsmDestinationElements(
    elements: RawOverpassElement[],
    destination: string,
    days: number,
    nights: number,
    rooms: number,
    lang: LangCode
): NormalizedOsmDestination {
    const isEn = lang === 'en';
    const seen = new Set<string>();
    const places: TripPlace[] = [];
    const hotels: HotelOption[] = [];
    const osmTagsByHotelId: Record<string, Record<string, string>> = {};
    const osmTagsByPlaceId: Record<string, Record<string, string>> = {};

    for (const el of elements) {
        const tags = el.tags || {};
        const name = (isEn ? (tags['name:en'] || tags.name) : (tags['name:vi'] || tags.name || tags['name:en']))?.trim();
        if (!name || name.length < 2) continue;
        const rawLat = Number.isFinite(el.lat) ? el.lat : el.center?.lat;
        const rawLng = Number.isFinite(el.lon) ? el.lon : el.center?.lon;
        if (typeof rawLat !== 'number' || typeof rawLng !== 'number' || !Number.isFinite(rawLat) || !Number.isFinite(rawLng)) continue;
        const lat = rawLat;
        const lng = rawLng;
        const dedupeKey = `${name.toLowerCase()}@${lat.toFixed(3)},${lng.toFixed(3)}`;
        if (seen.has(dedupeKey)) continue;
        seen.add(dedupeKey);

        const { address, area } = formatOverpassAddress(tags, destination, lang);
        const tourism = tags.tourism || '';
        const amenity = tags.amenity || '';

        if (/^(hotel|resort|guest_house|hostel)$/.test(tourism)) {
            const id = `osm-ht-${el.type}-${el.id}`;
            const parsedStars = Number(String(tags.stars || '').replace(/[^\d]/g, ''));
            const stars = parsedStars >= 3 && parsedStars <= 5 ? `${parsedStars}★` : (tourism === 'resort' ? '5★' : tourism === 'hostel' ? '3★' : '4★');
            const nightly = tourism === 'hostel' || tourism === 'guest_house' ? 680000 : (stars === '5★' ? 2850000 : 1450000);
            const gQuery = `${name} ${destination}`;
            const bookingUrl = `https://www.google.com/travel/hotels?q=${encodeURIComponent(gQuery)}&curr=VND`;
            const rawImg = /^https?:\/\/.+/i.test(String(tags.image || '').trim()) ? tags.image.trim() : undefined;
            osmTagsByHotelId[id] = tags;
            hotels.push({
                id,
                name,
                area,
                address,
                stars,
                propertyType: tourism === 'resort' ? 'Resort' : (tourism === 'hostel' || tourism === 'guest_house' ? 'Hostel' : 'Hotel'),
                rating: '',
                ratingLabel: '',
                estimatedNightlyVnd: nightly,
                totalEstimatedVnd: nightly * Math.max(1, nights) * Math.max(1, rooms),
                freeCancellation: true,
                breakfastIncluded: stars !== '3★',
                hasPool: stars === '5★' || tourism === 'resort',
                nearBeach: /beach|biển|coast/i.test(`${name} ${address}`),
                hasBidet: true,
                imageUrl: rawImg,
                images: rawImg ? [rawImg] : [],
                amenities: isEn ? ['Free Wi-Fi', 'AC', '24h front desk'] : ['Wi-Fi miễn phí', 'Điều hòa', 'Lễ tân 24h'],
                highlights: [isEn ? 'OpenStreetMap · live POI' : 'OpenStreetMap · địa điểm thực'],
                badge: '',
                reason: isEn ? `Real place from OpenStreetMap in ${area}.` : `Địa điểm thực từ OpenStreetMap tại ${area}.`,
                bookingUrl,
                lat,
                lng,
                selected: false
            });
            continue;
        }

        const isFood = /^(restaurant|cafe|fast_food)$/.test(amenity);
        const dayIdx = (places.length % Math.max(1, days)) + 1;
        const placeId = `osm-pl-${el.type}-${el.id}`;
        const rawPlaceImg = /^https?:\/\/.+/i.test(String(tags.image || '').trim()) ? tags.image.trim() : undefined;
        osmTagsByPlaceId[placeId] = tags;
        places.push({
            id: placeId,
            name,
            category: isFood ? 'food' : 'play',
            address,
            area,
            lat,
            lng,
            priceVnd: isFood ? 180000 : 0,
            priceNote: isFood ? '180.000đ' : (isEn ? 'Free / Ticket' : 'Miễn phí / Vé'),
            highlight: tags.cuisine
                ? `${isEn ? 'Cuisine' : 'Ẩm thực'}: ${tags.cuisine.replace(/;/g, ', ')}`
                : (isEn ? `OSM ${tourism || amenity || 'spot'} in ${area}` : `Địa điểm OSM (${tourism || amenity}) tại ${area}`),
            openHours: tags.opening_hours || (isFood ? '08:00–22:00' : '08:00–18:00'),
            imageUrl: rawPlaceImg,
            images: rawPlaceImg ? [rawPlaceImg] : undefined,
            transportHint: isEn ? 'Walk / Taxi' : 'Đi bộ / Taxi',
            durationMin: isFood ? 60 : 90,
            recommendedPeriod: isFood ? 'lunch' : 'morning',
            selected: false,
            day: dayIdx,
            days: []
        });
    }
    return { places, hotels, osmTagsByHotelId, osmTagsByPlaceId };
}
