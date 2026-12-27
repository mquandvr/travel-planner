import { fetchWithTimeout } from '../../../common';
import { extractLocalizedOsmName, formatLocalizedLocationText, formatLocalizedPlaceName, formatNominatimReverseAddress, formatOverpassAddress } from '../../../core';
import type { HotelOption, LangCode, PlaceCategory } from '../../../core';
import { haversineKm } from '../../../services/place-reconcile.service';
import { stableHash } from '../../../services/place-image.helper';
import { fetchAreaHotelElements } from '../../hotel';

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

function extractOsmRealImage(tags: Record<string, string>): string | undefined {
    const rawImg = String(tags.image || '').trim();
    if (/^https?:\/\/.+/i.test(rawImg)) return rawImg;
    return undefined;
}

function buildAreaFallbackHotels(
    bounds: MapBounds,
    destination: string,
    nights: number,
    rooms: number,
    lang: LangCode
): HotelOption[] {
    const isEn = lang === 'en';
    const midLat = (bounds.north + bounds.south) / 2;
    const midLng = (bounds.east + bounds.west) / 2;
    const dLat = Math.max(0.004, (bounds.north - bounds.south) * 0.22);
    const dLng = Math.max(0.004, (bounds.east - bounds.west) * 0.22);
    const safeNights = Math.max(1, nights);
    const safeRooms = Math.max(1, rooms);
    const specs: Array<[string, string, string, number, number, number]> = [
        [isEn ? `${destination} Area Boutique Hotel` : `Khách sạn Boutique Khu vực ${destination}`, '4★', 'Hotel', 1650000, -0.5, 0.4],
        [isEn ? `${destination} Central Suites` : `Căn hộ Central Suites ${destination}`, '4★', 'Apartment', 1420000, 0.6, -0.3],
        [isEn ? `${destination} Horizon Stay` : `Khách sạn Horizon ${destination}`, '5★', 'Hotel', 2680000, -0.3, -0.6],
        [isEn ? `${destination} Comfort Inn` : `Khách sạn Comfort Inn ${destination}`, '3★', 'Hotel', 980000, 0.4, 0.55]
    ];
    return specs.map((s, i) => {
        const lat = Number((midLat + dLat * s[4]).toFixed(5));
        const lng = Number((midLng + dLng * s[5]).toFixed(5));
        const gQuery = `${s[0]} ${destination}`;
        const bookingUrl = `https://www.google.com/travel/hotels?q=${encodeURIComponent(gQuery)}&curr=VND`;
        return {
            id: `fb-ht-${Math.round(lat * 1000)}-${Math.round(lng * 1000)}-${i + 1}`,
            name: s[0],
            area: destination,
            address: destination,
            stars: s[1],
            propertyType: s[2],
            rating: '',
            ratingLabel: '',
            estimatedNightlyVnd: s[3],
            totalEstimatedVnd: s[3] * safeNights * safeRooms,
            freeCancellation: true,
            breakfastIncluded: i % 2 === 0,
            hasBidet: i !== 3,
            hasPool: s[1] === '5★' || i === 0,
            nearBeach: false,
            imageUrl: undefined,
            images: [],
            amenities: isEn ? ['Free Wi-Fi', 'AC', '24h desk'] : ['Wi-Fi miễn phí', 'Điều hòa', 'Lễ tân 24h'],
            highlights: isEn ? ['Area fallback · est. price'] : ['Dữ liệu dự phòng theo khu vực'],
            badge: '',
            reason: isEn
                ? 'Estimated stay generated near the selected map viewport while map mirrors recover.'
                : 'Gợi ý lưu trú dự phòng quanh tâm bản đồ trong lúc máy chủ OSM quá tải.',
            bookingUrl,
            lat,
            lng,
            selected: false
        };
    });
}

export async function fetchHotelsInBounds(
    bounds: MapBounds,
    destination: string,
    nights: number,
    rooms: number,
    lang: LangCode,
    externalSignal?: AbortSignal
): Promise<{
    isOk: boolean;
    hotels: HotelOption[];
    osmTagsByHotelId?: Record<string, Record<string, string>>;
    isTooWide?: boolean;
    isAborted?: boolean;
    isUnavailable?: boolean;
    isFallback?: boolean;
}> {
    const midLat = (bounds.north + bounds.south) / 2;
    const midLng = (bounds.east + bounds.west) / 2;
    const widthKm = haversineKm(midLat, bounds.west, midLat, bounds.east);
    const heightKm = haversineKm(bounds.south, midLng, bounds.north, midLng);
    if (widthKm > 35 || heightKm > 35) {
        return { isOk: false, hotels: [], isTooWide: true };
    }

    if (externalSignal?.aborted) return { isOk: false, hotels: [], isAborted: true };
    const source = await fetchAreaHotelElements(bounds, lang, externalSignal);
    if (source.status === 'aborted') return { isOk: false, hotels: [], isAborted: true };
    if (source.status === 'unavailable') {
        return {
            isOk: true,
            hotels: buildAreaFallbackHotels(bounds, destination, nights, rooms, lang),
            isFallback: true
        };
    }
    const isEn = lang === 'en';
    const seen = new Set<string>();
    const hotels: HotelOption[] = [];
    const osmTagsByHotelId: Record<string, Record<string, string>> = {};

    for (const el of source.elements) {
        const tags = el.tags || {};
        const { name, bilingual: nameBi } = extractLocalizedOsmName(tags, lang);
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
        const { address, area } = formatOverpassAddress(tags, destination, lang);
        const { address: addressEn } = formatOverpassAddress(tags, destination, 'en');
        const { address: addressVi } = formatOverpassAddress(tags, destination, 'vi');
        const baseNightly = tourism === 'hostel' || tourism === 'guest_house'
            ? (450000 + (h % 7) * 90000)
            : (parsedStars === 5 ? 2600000 + (h % 14) * 180000 : 1050000 + (h % 14) * 140000);
        const safeNights = Math.max(1, nights);
        const safeRooms = Math.max(1, rooms);
        const realPhoto = extractOsmRealImage(tags);
        const gQuery = `${name} ${destination}`;
        const bookingUrl = `https://www.google.com/travel/hotels?q=${encodeURIComponent(gQuery)}&curr=VND`;

        const hotelId = `osm-ht-${el.type}-${el.id}`;
        osmTagsByHotelId[hotelId] = tags;
        hotels.push({
            id: hotelId,
            name,
            area,
            address,
            addressEn: formatLocalizedLocationText(addressEn, 'en'),
            addressVi: formatLocalizedLocationText(addressVi, 'vi'),
            stars,
            propertyType,
            rating: '',
            ratingLabel: '',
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
            imageUrl: realPhoto,
            images: realPhoto ? [realPhoto] : [],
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
            selected: false,
            bilingual: { name: nameBi, area: { vi: formatLocalizedLocationText(area, 'vi'), en: formatLocalizedLocationText(area, 'en') }, address: { vi: formatLocalizedLocationText(addressVi, 'vi'), en: formatLocalizedLocationText(addressEn, 'en') } }
        });
        if (hotels.length >= 45) break;
    }
    return { isOk: true, hotels, osmTagsByHotelId };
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
    try {
        const res = await fetchWithTimeout(
            `https://nominatim.openstreetmap.org/search?${params.toString()}`,
            { signal: externalSignal },
            7000
        );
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
            const name = formatLocalizedPlaceName((it.name || String(it.display_name || '').split(',')[0] || q).trim(), lang);
            const cat = classifyNominatimCategory(it.class || '', it.type || '');
            const { address: fullAddr, area } = formatNominatimReverseAddress(addr, it.display_name, destination);
            const localizedArea = formatLocalizedLocationText(area, lang);
            const localizedAddr = formatLocalizedLocationText(fullAddr || destination, lang);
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
                area: localizedArea,
                address: localizedAddr || destination,
                lat: it.lat !== undefined && it.lat !== '' ? Number(it.lat) : NaN,
                lng: it.lon !== undefined && it.lon !== '' ? Number(it.lon) : NaN,
                typeLabel
            };
        }).filter(s => Number.isFinite(s.lat) && Number.isFinite(s.lng));
    } catch {
        return [];
    }
}
