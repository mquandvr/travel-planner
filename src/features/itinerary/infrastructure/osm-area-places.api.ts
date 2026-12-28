import { fetchWithTimeout } from '../../../common';
import { extractLocalizedOsmName, formatLocalizedLocationText, formatOverpassAddress } from '../../../core';
import type { LangCode, TripPlace } from '../../../core';
import { haversineKm } from '../../../services/place-reconcile.service';
import { stableHash } from '../../../services/place-image.helper';
import type { MapBounds } from './osm-places.api';

interface OverpassElement {
    type: string;
    id: number;
    lat?: number;
    lon?: number;
    center?: { lat: number; lon: number };
    tags?: Record<string, string>;
}

const OVERPASS_MIRRORS = [
    'https://overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter'
];

function buildAreaPlacesQuery(bounds: MapBounds, category: 'food' | 'play'): string {
    const bbox = `${bounds.south},${bounds.west},${bounds.north},${bounds.east}`;
    if (category === 'food') {
        return `[out:json][timeout:10];(node["amenity"~"restaurant|cafe|fast_food|bar|food_court|bakery"](${bbox});way["amenity"~"restaurant|cafe|fast_food|bar|food_court|bakery"](${bbox}););out center 35;`;
    }
    return `[out:json][timeout:10];(node["tourism"~"attraction|museum|viewpoint|gallery|theme_park|zoo"](${bbox});way["tourism"~"attraction|museum|viewpoint|gallery|theme_park|zoo"](${bbox});node["historic"~"monument|memorial|castle|ruins"](${bbox});node["leisure"~"park|garden"](${bbox}););out center 35;`;
}

function buildFallbackAreaPlaces(
    bounds: MapBounds,
    destination: string,
    category: 'food' | 'play',
    lang: LangCode
): TripPlace[] {
    const isEn = lang === 'en';
    const midLat = (bounds.north + bounds.south) / 2;
    const midLng = (bounds.east + bounds.west) / 2;
    const dLat = Math.max(0.003, (bounds.north - bounds.south) * 0.22);
    const dLng = Math.max(0.003, (bounds.east - bounds.west) * 0.22);
    const specs: Array<[string, number, number, number]> = category === 'food'
        ? [
            [isEn ? `${destination} Local Bistro` : `Quán ăn địa phương ${destination}`, 180000, -0.45, 0.35],
            [isEn ? `${destination} Corner Cafe` : `Cà phê góc phố ${destination}`, 75000, 0.5, -0.3],
            [isEn ? `${destination} Street Food Spot` : `Ẩm thực đường phố ${destination}`, 110000, -0.25, -0.55]
        ]
        : [
            [isEn ? `${destination} Scenic Viewpoint` : `Điểm ngắm cảnh ${destination}`, 0, -0.4, 0.4],
            [isEn ? `${destination} Heritage Corner` : `Di tích văn hóa ${destination}`, 100000, 0.5, -0.25],
            [isEn ? `${destination} City Park` : `Công viên trung tâm ${destination}`, 0, -0.3, -0.5]
        ];
    return specs.map(([name, priceVnd, latOff, lngOff], idx) => {
        const lat = Number((midLat + dLat * latOff).toFixed(5));
        const lng = Number((midLng + dLng * lngOff).toFixed(5));
        return {
            id: `fb-${category}-${Math.round(lat * 1000)}-${Math.round(lng * 1000)}-${idx + 1}`,
            name,
            category,
            address: destination,
            area: destination,
            lat: lat!,
            lng: lng!,
            priceVnd,
            priceNote: priceVnd > 0 ? `${priceVnd.toLocaleString('vi-VN')}đ` : (isEn ? 'Free' : 'Miễn phí'),
            highlight: isEn ? 'Suggested near the selected map viewport.' : 'Gợi ý quanh khung bản đồ đang xem.',
            openHours: category === 'food' ? '08:00-22:00' : '08:00-18:00',
            transportHint: isEn ? 'Walk / Taxi' : 'Đi bộ / Taxi',
            durationMin: category === 'food' ? 60 : 90,
            recommendedPeriod: category === 'food' ? 'lunch' : 'afternoon',
            selected: false,
            day: 1
        };
    });
}

export async function fetchPlacesInBounds(
    bounds: MapBounds,
    destination: string,
    category: 'food' | 'play',
    lang: LangCode,
    externalSignal?: AbortSignal,
    fetchFn?: (input: string, init?: RequestInit) => Promise<Response>
): Promise<{
    isOk: boolean;
    places: TripPlace[];
    osmTagsByPlaceId: Record<string, Record<string, string>>;
    isTooWide?: boolean;
    isAborted?: boolean;
    isFallback?: boolean;
}> {
    const midLat = (bounds.north + bounds.south) / 2;
    const midLng = (bounds.east + bounds.west) / 2;
    const widthKm = haversineKm(midLat, bounds.west, midLat, bounds.east);
    const heightKm = haversineKm(bounds.south, midLng, bounds.north, midLng);
    if (widthKm > 35 || heightKm > 35) {
        return { isOk: false, places: [], osmTagsByPlaceId: {}, isTooWide: true };
    }
    if (externalSignal?.aborted) {
        return { isOk: false, places: [], osmTagsByPlaceId: {}, isAborted: true };
    }

    const query = buildAreaPlacesQuery(bounds, category);
    const urls = OVERPASS_MIRRORS.map(base => `${base}?data=${encodeURIComponent(query)}`);
    let elements: OverpassElement[] = [];
    let hasResponse = false;
    for (const url of urls) {
        if (externalSignal?.aborted) {
            return { isOk: false, places: [], osmTagsByPlaceId: {}, isAborted: true };
        }
        try {
            const res = await fetchWithTimeout(url, { signal: externalSignal }, 6000, fetchFn);
            if (!res.ok) continue;
            const data = (await res.json()) as { elements?: OverpassElement[] };
            elements = Array.isArray(data.elements) ? data.elements : [];
            hasResponse = true;
            break;
        } catch {
            if (externalSignal?.aborted) {
                return { isOk: false, places: [], osmTagsByPlaceId: {}, isAborted: true };
            }
        }
    }
    if (!hasResponse) {
        return {
            isOk: true,
            places: buildFallbackAreaPlaces(bounds, destination, category, lang),
            osmTagsByPlaceId: {},
            isFallback: true
        };
    }

    const isEn = lang === 'en';
    const seen = new Set<string>();
    const places: TripPlace[] = [];
    const osmTagsByPlaceId: Record<string, Record<string, string>> = {};

    for (const el of elements) {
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
        const { address, area } = formatOverpassAddress(tags, destination, lang);
        const { address: addressEn } = formatOverpassAddress(tags, destination, 'en');
        const { address: addressVi } = formatOverpassAddress(tags, destination, 'vi');
        const rawImg = String(tags.image || '').trim();
        const realPhoto = /^https?:\/\/.+/i.test(rawImg) ? rawImg : undefined;
        const priceVnd = category === 'food'
            ? (65000 + (h % 8) * 35000)
            : (h % 3 === 0 ? 0 : 80000 + (h % 6) * 40000);
        const placeId = `osm-${category}-${el.type}-${el.id}`;
        osmTagsByPlaceId[placeId] = tags;
        places.push({
            id: placeId,
            name,
            category,
            address,
            addressEn: formatLocalizedLocationText(addressEn, 'en'),
            addressVi: formatLocalizedLocationText(addressVi, 'vi'),
            area,
            lat: lat!,
            lng: lng!,
            priceVnd,
            priceNote: priceVnd > 0 ? `${priceVnd.toLocaleString('vi-VN')}đ` : (isEn ? 'Free' : 'Miễn phí'),
            highlight: isEn
                ? `Discovered via OpenStreetMap near ${area}.`
                : `Tìm thấy trên OpenStreetMap khu vực ${area}.`,
            openHours: String(tags.opening_hours || (category === 'food' ? '09:00-22:00' : '08:00-18:00')),
            imageUrl: realPhoto,
            images: realPhoto ? [realPhoto] : [],
            transportHint: isEn ? 'Walk / Taxi' : 'Đi bộ / Taxi',
            durationMin: category === 'food' ? 60 : 90,
            recommendedPeriod: category === 'food' ? 'lunch' : 'afternoon',
            selected: false,
            day: 1,
            bilingual: {
                name: nameBi,
                area: { vi: formatLocalizedLocationText(area, 'vi'), en: formatLocalizedLocationText(area, 'en') },
                address: { vi: formatLocalizedLocationText(addressVi, 'vi'), en: formatLocalizedLocationText(addressEn, 'en') }
            }
        });
        if (places.length >= 30) break;
    }

    return { isOk: true, places, osmTagsByPlaceId };
}
