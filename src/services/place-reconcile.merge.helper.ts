import { hasStreetAddress, sanitizeAddressText, sanitizeAreaText } from '../core';
import type {
    BilingualAttractionRecord,
    BilingualDiningRecord,
    BilingualHotelRecord,
    BilingualMap
} from '../core';
import type { IncomingPlaceData } from './place-reconcile.service';

const DEFAULT_HOTEL_PHOTOS = [
    'assets/hotels/hotel-city-design.webp',
    'assets/hotels/hotel-river-tower.webp',
    'assets/hotels/hotel-boutique-oldtown.webp',
    'assets/hotels/hotel-family-suite.webp',
    'assets/hotels/hotel-beach-infinity.webp',
    'assets/hotels/hotel-lobby-lounge.webp'
];

function stableId(prefix: string, seed: string): string {
    let h = 2166136261;
    for (let i = 0; i < seed.length; i++) {
        h ^= seed.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return `${prefix}-${Math.abs(h).toString(36)}`;
}

function mergeBilingualMap(existing: BilingualMap<string> | undefined, viVal?: string, enVal?: string): BilingualMap<string> {
    const curVi = String(existing?.vi || '').trim();
    const curEn = String(existing?.en || '').trim();
    const nextVi = curVi || String(viVal || enVal || '').trim();
    const nextEn = curEn || String(enVal || viVal || '').trim();
    return { vi: nextVi, en: nextEn };
}

function isBetterAddress(candidate: string | undefined, current: string | undefined, destination: string): boolean {
    const c = sanitizeAddressText(candidate, destination);
    if (!c) return false;
    const cur = sanitizeAddressText(current, destination);
    if (!cur) return true;
    const hasCandidateStreet = hasStreetAddress(c, destination);
    const hasCurrentStreet = hasStreetAddress(cur, destination);
    if (hasCandidateStreet && !hasCurrentStreet) return true;
    if (!hasCandidateStreet && hasCurrentStreet) return false;
    if (cur.toLowerCase() === destination.trim().toLowerCase() && c.length > cur.length) return true;
    if (/\d/.test(c) && !/\d/.test(cur)) return true;
    return hasCandidateStreet && c.length > cur.length + 6;
}

export function mergeHotelRecord(
    prev: BilingualHotelRecord | null,
    inc: IncomingPlaceData,
    destination: string,
    destinationKey: string,
    nowIso: string,
    idx: number
): BilingualHotelRecord {
    const viName = inc.nameVi || inc.name;
    const enName = inc.nameEn || inc.name;
    const areaText = sanitizeAreaText(inc.area, destination);
    const addrText = sanitizeAddressText(inc.address || areaText, destination);
    if (prev) {
        const prevAddr = sanitizeAddressText(prev.address?.vi || prev.address?.en, destination);
        const prevArea = sanitizeAreaText(prev.area?.vi || prev.area?.en, destination);
        const shouldUseNewAddress = isBetterAddress(addrText, prevAddr, destination);
        const nextArea = areaText && areaText.toLowerCase() !== destination.trim().toLowerCase() && prevArea.toLowerCase() === destination.trim().toLowerCase()
            ? { vi: areaText, en: areaText }
            : mergeBilingualMap({ vi: prevArea, en: prevArea }, areaText, areaText);
        return {
            ...prev,
            destinationKey,
            updatedAt: nowIso,
            name: mergeBilingualMap(prev.name, viName, enName),
            area: nextArea,
            address: shouldUseNewAddress ? { vi: addrText, en: addrText } : mergeBilingualMap({ vi: prevAddr, en: prevAddr }, addrText, addrText),
            description: mergeBilingualMap(prev.description, inc.description, inc.description),
            stars: prev.stars || inc.stars || '4★',
            rating: prev.rating > 0 ? prev.rating : (inc.rating ?? 8.6),
            imageUrl: prev.imageUrl || inc.imageUrl || DEFAULT_HOTEL_PHOTOS[idx % DEFAULT_HOTEL_PHOTOS.length],
            images: Array.isArray(inc.images) && inc.images.length > 0 ? inc.images : prev.images,
            lat: Number.isFinite(inc.lat) ? inc.lat : prev.lat,
            lng: Number.isFinite(inc.lng) ? inc.lng : prev.lng
        };
    }
    const id = inc.id || stableId(`ht-${destinationKey}`, `${viName}-${inc.lat.toFixed(4)}-${inc.lng.toFixed(4)}`);
    return {
        id,
        destinationKey,
        updatedAt: nowIso,
        name: { vi: viName, en: enName },
        area: { vi: areaText, en: areaText },
        address: { vi: addrText, en: addrText },
        description: {
            vi: inc.description || `Lưu trú khu vực ${areaText}.`,
            en: inc.description || `Stay located in ${areaText}.`
        },
        amenities: {
            vi: inc.amenities?.length ? inc.amenities : ['Wi-Fi miễn phí', 'Điều hòa', 'Lễ tân 24h'],
            en: inc.amenities?.length ? inc.amenities : ['Free Wi-Fi', 'Air conditioning', '24h front desk']
        },
        stars: inc.stars || '4★',
        rating: inc.rating ?? 8.6,
        estimatedNightlyVnd: inc.estimatedNightlyVnd ?? 1450000,
        imageUrl: inc.imageUrl || DEFAULT_HOTEL_PHOTOS[idx % DEFAULT_HOTEL_PHOTOS.length],
        images: Array.isArray(inc.images) && inc.images.length > 0 ? inc.images : undefined,
        lat: inc.lat,
        lng: inc.lng,
        freeCancellation: inc.freeCancellation ?? true,
        breakfastIncluded: inc.breakfastIncluded ?? false,
        hasPool: inc.hasPool ?? false,
        nearBeach: inc.nearBeach ?? false,
        hasBidet: inc.hasBidet ?? false,
        propertyType: inc.propertyType || 'hotel'
    };
}

export function mergeDiningRecord(
    prev: BilingualDiningRecord | null,
    inc: IncomingPlaceData,
    destination: string,
    destinationKey: string,
    nowIso: string
): BilingualDiningRecord {
    const viName = inc.nameVi || inc.name;
    const enName = inc.nameEn || inc.name;
    const areaText = sanitizeAreaText(inc.area, destination);
    const addrText = sanitizeAddressText(inc.address || areaText, destination);
    if (prev) {
        const prevAddr = sanitizeAddressText(prev.address?.vi || prev.address?.en, destination);
        const prevArea = sanitizeAreaText(prev.area?.vi || prev.area?.en, destination);
        const shouldUseNewAddress = isBetterAddress(addrText, prevAddr, destination);
        const nextArea = areaText && areaText.toLowerCase() !== destination.trim().toLowerCase() && prevArea.toLowerCase() === destination.trim().toLowerCase()
            ? { vi: areaText, en: areaText }
            : mergeBilingualMap({ vi: prevArea, en: prevArea }, areaText, areaText);
        return {
            ...prev,
            destinationKey,
            updatedAt: nowIso,
            name: mergeBilingualMap(prev.name, viName, enName),
            area: nextArea,
            address: shouldUseNewAddress ? { vi: addrText, en: addrText } : mergeBilingualMap({ vi: prevAddr, en: prevAddr }, addrText, addrText),
            description: mergeBilingualMap(prev.description, inc.description, inc.description),
            openHours: prev.openHours || inc.openHours || '07:00–22:00',
            imageUrl: inc.imageUrl || prev.imageUrl,
            images: Array.isArray(inc.images) && inc.images.length > 0 ? inc.images : prev.images,
            lat: Number.isFinite(inc.lat) ? inc.lat : prev.lat,
            lng: Number.isFinite(inc.lng) ? inc.lng : prev.lng
        };
    }
    const id = inc.id || stableId(`dn-${destinationKey}`, `${viName}-${inc.lat.toFixed(4)}-${inc.lng.toFixed(4)}`);
    return {
        id,
        destinationKey,
        updatedAt: nowIso,
        name: { vi: viName, en: enName },
        area: { vi: areaText, en: areaText },
        address: { vi: addrText, en: addrText },
        description: {
            vi: inc.description || `Quán ăn tại khu vực ${areaText}.`,
            en: inc.description || `Dining spot in ${areaText}.`
        },
        specialty: { vi: inc.tags?.[0] || 'Món bản địa', en: inc.tags?.[0] || 'Local specialty' },
        tags: { vi: inc.tags?.length ? inc.tags : ['Ẩm thực'], en: inc.tags?.length ? inc.tags : ['Dining'] },
        priceVnd: inc.priceVnd ?? 120000,
        openHours: inc.openHours || '07:00–22:00',
        imageUrl: inc.imageUrl,
        images: Array.isArray(inc.images) && inc.images.length > 0 ? inc.images : undefined,
        lat: inc.lat,
        lng: inc.lng,
        recommendedPeriod: inc.recommendedPeriod || 'lunch'
    };
}

export function mergeAttractionRecord(
    prev: BilingualAttractionRecord | null,
    inc: IncomingPlaceData,
    destination: string,
    destinationKey: string,
    nowIso: string
): BilingualAttractionRecord {
    const viName = inc.nameVi || inc.name;
    const enName = inc.nameEn || inc.name;
    const areaText = sanitizeAreaText(inc.area, destination);
    const addrText = sanitizeAddressText(inc.address || areaText, destination);
    if (prev) {
        const prevAddr = sanitizeAddressText(prev.address?.vi || prev.address?.en, destination);
        const prevArea = sanitizeAreaText(prev.area?.vi || prev.area?.en, destination);
        const shouldUseNewAddress = isBetterAddress(addrText, prevAddr, destination);
        const nextArea = areaText && areaText.toLowerCase() !== destination.trim().toLowerCase() && prevArea.toLowerCase() === destination.trim().toLowerCase()
            ? { vi: areaText, en: areaText }
            : mergeBilingualMap({ vi: prevArea, en: prevArea }, areaText, areaText);
        return {
            ...prev,
            destinationKey,
            updatedAt: nowIso,
            name: mergeBilingualMap(prev.name, viName, enName),
            area: nextArea,
            address: shouldUseNewAddress ? { vi: addrText, en: addrText } : mergeBilingualMap({ vi: prevAddr, en: prevAddr }, addrText, addrText),
            description: mergeBilingualMap(prev.description, inc.description, inc.description),
            openHours: prev.openHours || inc.openHours || '08:00–18:00',
            imageUrl: inc.imageUrl || prev.imageUrl,
            images: Array.isArray(inc.images) && inc.images.length > 0 ? inc.images : prev.images,
            lat: Number.isFinite(inc.lat) ? inc.lat : prev.lat,
            lng: Number.isFinite(inc.lng) ? inc.lng : prev.lng
        };
    }
    const id = inc.id || stableId(`at-${destinationKey}`, `${viName}-${inc.lat.toFixed(4)}-${inc.lng.toFixed(4)}`);
    return {
        id,
        destinationKey,
        updatedAt: nowIso,
        name: { vi: viName, en: enName },
        area: { vi: areaText, en: areaText },
        address: { vi: addrText, en: addrText },
        description: {
            vi: inc.description || `Điểm tham quan tại khu vực ${areaText}.`,
            en: inc.description || `Attraction in ${areaText}.`
        },
        tags: { vi: inc.tags?.length ? inc.tags : ['Tham quan'], en: inc.tags?.length ? inc.tags : ['Attraction'] },
        priceVnd: inc.priceVnd ?? 0,
        openHours: inc.openHours || '08:00–18:00',
        durationMin: inc.durationMin ?? 90,
        imageUrl: inc.imageUrl,
        images: Array.isArray(inc.images) && inc.images.length > 0 ? inc.images : undefined,
        lat: inc.lat,
        lng: inc.lng,
        recommendedPeriod: inc.recommendedPeriod || 'afternoon'
    };
}
