import type { HotelOption, LangCode, PlaceCategory } from '../../../core';

export interface MapBounds {
    south: number;
    west: number;
    north: number;
    east: number;
}

export interface PlaceSuggestion {
    id: string;
    name: string;
    category: PlaceCategory;
    area: string;
    address: string;
    lat: number;
    lng: number;
    typeLabel: string;
}

function stableHash(str: string): number {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
        h ^= str.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return Math.abs(h);
}

const HOTEL_PHOTOS = [
    'assets/hotels/hotel-city-design.webp',
    'assets/hotels/hotel-river-tower.webp',
    'assets/hotels/hotel-boutique-oldtown.webp',
    'assets/hotels/hotel-family-suite.webp',
    'assets/hotels/hotel-beach-infinity.webp',
    'assets/hotels/hotel-lobby-grand.webp'
];

export async function fetchHotelsInBounds(
    bounds: MapBounds,
    destination: string,
    nights: number,
    rooms: number,
    lang: LangCode,
    externalSignal?: AbortSignal
): Promise<{ ok: boolean; hotels: HotelOption[]; tooWide?: boolean; aborted?: boolean }> {
    const latSpan = Math.abs(bounds.north - bounds.south);
    const lngSpan = Math.abs(bounds.east - bounds.west);
    if (latSpan > 0.65 || lngSpan > 0.65) {
        return { ok: false, hotels: [], tooWide: true };
    }

    const s = bounds.south.toFixed(5);
    const w = bounds.west.toFixed(5);
    const n = bounds.north.toFixed(5);
    const e = bounds.east.toFixed(5);
    const query = `[out:json][timeout:12];(node["tourism"~"^(hotel|hostel|guest_house|apartment|motel|resort)$"](${s},${w},${n},${e});way["tourism"~"^(hotel|hostel|guest_house|apartment|motel|resort)$"](${s},${w},${n},${e}););out center 30;`;

    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const onExternalAbort = () => ctrl?.abort();
    if (externalSignal && ctrl) {
        if (externalSignal.aborted) return { ok: false, hotels: [], aborted: true };
        externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 11000) : null;
    try {
        const res = await fetch(`https://overpass-api.de/api/interpreter?data=${encodeURIComponent(query)}`, {
            signal: ctrl ? ctrl.signal : undefined
        });
        if (!res.ok) return { ok: false, hotels: [] };
        const data = await res.json() as {
            elements?: Array<{
                id: number;
                type: string;
                lat?: number;
                lon?: number;
                center?: { lat: number; lon: number };
                tags?: Record<string, string>;
            }>;
        };
        const isEn = lang === 'en';
        const seen = new Set<string>();
        const hotels: HotelOption[] = [];

        for (const el of data.elements || []) {
            const tags = el.tags || {};
            const name = (isEn ? (tags['name:en'] || tags.name) : (tags['name:vi'] || tags.name || tags['name:en']))?.trim();
            if (!name || name.length < 2) continue;
            const normName = name.toLowerCase();
            if (seen.has(normName)) continue;
            const lat = Number.isFinite(el.lat) ? el.lat! : el.center?.lat;
            const lng = Number.isFinite(el.lon) ? el.lon! : el.center?.lon;
            if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
            seen.add(normName);

            const h = stableHash(`${el.id}-${name}`);
            const tourism = tags.tourism || 'hotel';
            const parsedStars = Number(String(tags.stars || '').replace(/[^\d]/g, ''));
            const stars = parsedStars >= 3 && parsedStars <= 5 ? `${parsedStars}★` : `${3 + (h % 3)}★`;
            const propertyType = tourism === 'apartment'
                ? 'Apartment'
                : (tourism === 'guest_house' || tourism === 'hostel' || tourism === 'motel'
                    ? 'Hostel'
                    : (tourism === 'resort' ? 'Resort' : 'Hotel'));
            const addrParts = [tags['addr:housenumber'], tags['addr:street'], tags['addr:suburb'] || tags['addr:district']].filter(Boolean);
            const address = addrParts.length > 0 ? `${addrParts.join(' ')}, ${destination}` : destination;
            const area = tags['addr:suburb'] || tags['addr:district'] || destination;
            const baseNightly = tourism === 'hostel' || tourism === 'guest_house'
                ? (450000 + (h % 7) * 90000)
                : (parsedStars === 5 ? 2600000 + (h % 14) * 180000 : 1050000 + (h % 14) * 140000);
            const ratingNum = (8.1 + ((h % 17) * 0.1)).toFixed(1);
            const safeNights = Math.max(1, nights);
            const safeRooms = Math.max(1, rooms);
            const photo = HOTEL_PHOTOS[h % HOTEL_PHOTOS.length];
            const gQuery = `${name} ${destination}`;
            const bookingUrl = `https://www.google.com/travel/hotels?q=${encodeURIComponent(gQuery)}&curr=VND`;

            hotels.push({
                id: `osm-ht-${el.type}-${el.id}`,
                name,
                area,
                address,
                stars,
                propertyType,
                rating: `${ratingNum} / 10`,
                ratingLabel: Number(ratingNum) >= 9 ? (isEn ? 'Superb' : 'Xuất sắc') : (isEn ? 'Very good' : 'Rất tốt'),
                estimatedNightlyVnd: baseNightly,
                totalEstimatedVnd: baseNightly * safeNights * safeRooms,
                roomType: tourism === 'apartment'
                    ? (isEn ? 'Studio / 1BR Apartment' : 'Căn hộ Studio / 1PN')
                    : (isEn ? 'Superior King / Twin' : 'Phòng Superior King / Twin'),
                freeCancellation: h % 3 !== 0,
                breakfastIncluded: h % 2 === 0,
                hasBidet: h % 4 !== 0,
                hasPool: parsedStars >= 4 || h % 5 === 0,
                nearBeach: /beach|biển|coast|my khe|vo nguyen giap/i.test(`${name} ${address}`),
                imageUrl: photo,
                images: [photo, HOTEL_PHOTOS[(h + 1) % HOTEL_PHOTOS.length], HOTEL_PHOTOS[(h + 2) % HOTEL_PHOTOS.length]],
                amenities: isEn
                    ? ['Free Wi-Fi', 'Air conditioning', 'Daily housekeeping', '24h front desk']
                    : ['Wi-Fi miễn phí', 'Điều hòa', 'Dọn phòng hằng ngày', 'Lễ tân 24h'],
                highlights: isEn ? ['OpenStreetMap · est. price'] : ['OpenStreetMap · giá tham khảo'],
                badge: '',
                reason: isEn
                    ? `Located via OpenStreetMap near ${area}. Rates and perks are estimates; check OTA links for live availability.`
                    : `Vị trí từ bản đồ OpenStreetMap khu vực ${area}. Giá và tiện ích mang tính tham khảo; bấm OTA để xem trực tiếp.`,
                bookingUrl,
                otaLinks: {
                    googleHotels: bookingUrl,
                    trip: `https://www.trip.com/hotels/list?keyword=${encodeURIComponent(gQuery)}&curr=VND`,
                    booking: `https://www.booking.com/searchresults.html?ss=${encodeURIComponent(gQuery)}&selected_currency=VND`,
                    agoda: `https://www.agoda.com/search?textToSearch=${encodeURIComponent(gQuery)}&currencyCode=VND`
                },
                lat,
                lng,
                selected: false
            });
            if (hotels.length >= 28) break;
        }
        return { ok: true, hotels };
    } catch {
        return { ok: false, hotels: [], aborted: externalSignal?.aborted };
    } finally {
        if (timer) clearTimeout(timer);
        if (externalSignal) externalSignal.removeEventListener('abort', onExternalAbort);
    }
}

function classifyNominatimCategory(cls: string, typ: string): PlaceCategory {
    const c = `${cls} ${typ}`.toLowerCase();
    if (/airport|aerodrome/.test(c)) return 'airport';
    if (/hotel|hostel|guest_house|apartment|motel|resort|lodging/.test(c)) return 'hotel';
    if (/restaurant|cafe|fast_food|bar|pub|food_court|bakery|ice_cream|street_food/.test(c)) return 'food';
    return 'play';
}

export async function searchPlacesInCity(
    rawQuery: string,
    destination: string,
    centerLat: number,
    centerLng: number,
    lang: LangCode,
    externalSignal?: AbortSignal
): Promise<PlaceSuggestion[]> {
    const q = rawQuery.trim();
    if (q.length < 2) return [];
    const span = 0.28;
    const west = (centerLng - span).toFixed(4);
    const north = (centerLat + span).toFixed(4);
    const east = (centerLng + span).toFixed(4);
    const south = (centerLat - span).toFixed(4);
    const params = new URLSearchParams({
        q,
        format: 'jsonv2',
        addressdetails: '1',
        limit: '8',
        viewbox: `${west},${north},${east},${south}`,
        bounded: '1',
        'accept-language': lang === 'en' ? 'en,vi' : 'vi,en'
    });
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const onExternalAbort = () => ctrl?.abort();
    if (externalSignal && ctrl) {
        if (externalSignal.aborted) return [];
        externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 7000) : null;
    try {
        const res = await fetch(`https://nominatim.openstreetmap.org/search?${params.toString()}`, {
            signal: ctrl ? ctrl.signal : undefined
        });
        if (!res.ok) return [];
        const items = await res.json() as Array<{
            place_id?: number;
            name?: string;
            display_name?: string;
            class?: string;
            type?: string;
            lat?: string;
            lon?: string;
            address?: Record<string, string>;
        }>;
        const isEn = lang === 'en';
        return (items || []).map((it, idx) => {
            const addr = it.address || {};
            const name = (it.name || String(it.display_name || '').split(',')[0] || q).trim();
            const cat = classifyNominatimCategory(it.class || '', it.type || '');
            const area = addr.suburb || addr.city_district || addr.quarter || addr.neighbourhood || addr.town || destination;
            const street = [addr.house_number, addr.road].filter(Boolean).join(' ');
            const fullAddr = street
                ? [street, area, destination].filter(Boolean).join(', ')
                : String(it.display_name || '').split(',').slice(0, 3).map(s => s.trim()).join(', ');
            const typeLabel = cat === 'food'
                ? (isEn ? 'Food & Drink' : 'Ăn uống')
                : cat === 'hotel'
                    ? (isEn ? 'Hotel / Stay' : 'Khách sạn')
                    : cat === 'airport'
                        ? (isEn ? 'Airport' : 'Sân bay')
                        : (isEn ? 'Attraction' : 'Tham quan');
            return {
                id: `nom-${it.place_id ?? idx}`,
                name,
                category: cat,
                area,
                address: fullAddr || destination,
                lat: it.lat !== undefined && it.lat !== '' ? Number(it.lat) : NaN,
                lng: it.lon !== undefined && it.lon !== '' ? Number(it.lon) : NaN,
                typeLabel
            };
        }).filter(s => Number.isFinite(s.lat) && Number.isFinite(s.lng));
    } catch {
        return [];
    } finally {
        if (timer) clearTimeout(timer);
        if (externalSignal) externalSignal.removeEventListener('abort', onExternalAbort);
    }
}
