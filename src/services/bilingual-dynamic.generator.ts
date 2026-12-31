import { sanitizeAddressText, sanitizeAreaText } from '../core';
import type {
    BilingualAttractionRecord,
    BilingualDiningRecord,
    BilingualHotelRecord,
    BilingualReviewRecord,
    TripPlan
} from '../core';
import { findCityEntry } from '../features/trip-form/domain/city-catalog';
import { buildHotelGalleryUrls } from '../features/hotel/domain/hotel-gallery.helper';

import { ATTR_SPECS, AUTHORS, DINING_SPECS, HOTEL_ADJS } from './bilingual-dynamic.data';

export const MIN_ITEMS_PER_REGION = 20;


function baseCoords(plan?: TripPlan | null, destination = ''): { lat: number; lng: number } {
    const destSeed = findCityEntry(destination || plan?.request?.destination || '');
    if (destSeed) return { lat: destSeed.lat, lng: destSeed.lng };
    const firstHotel = plan?.hotels?.find(h => typeof h.lat === 'number' && typeof h.lng === 'number');
    if (firstHotel) return { lat: firstHotel.lat as number, lng: firstHotel.lng as number };
    const firstPlace = plan?.places?.find(p => typeof p.lat === 'number' && typeof p.lng === 'number');
    if (firstPlace) return { lat: firstPlace.lat, lng: firstPlace.lng };
    return { lat: 16.0604, lng: 108.2278 };
}

export function buildDynamicHotels(
    destination: string,
    destinationKey: string,
    existing: BilingualHotelRecord[],
    plan: TripPlan | null,
    nowIso: string
): BilingualHotelRecord[] {
    const map = new Map<string, BilingualHotelRecord>();
    for (const r of existing) {
        map.set(r.id, {
            ...r,
            area: { vi: sanitizeAreaText(r.area?.vi, destination), en: sanitizeAreaText(r.area?.en, destination) },
            address: { vi: sanitizeAddressText(r.address?.vi, destination), en: sanitizeAddressText(r.address?.en, destination) },
            destinationKey,
            updatedAt: nowIso
        });
    }

    const center = baseCoords(plan, destination);
    const seedHotels = plan?.hotels || [];
    for (let i = 0; i < seedHotels.length; i++) {
        const h = seedHotels[i];
        const id = h.id || `${destinationKey}-hotel-${String(i + 1).padStart(2, '0')}`;
        const prev = map.get(id);
        const primaryImg = h.imageUrl || '';
        const hotelCity = h.city || destination;
        const safeNightly = (typeof h.estimatedNightlyVnd === 'number'
            && Number.isFinite(h.estimatedNightlyVnd)
            && h.estimatedNightlyVnd >= 0)
            ? h.estimatedNightlyVnd
            : 1500000;
        map.set(id, {
            id,
            destinationKey,
            updatedAt: nowIso,
            name: { vi: prev?.name?.vi || h.name, en: prev?.name?.en || h.name },
            area: { vi: sanitizeAreaText(prev?.area?.vi || h.area, hotelCity), en: sanitizeAreaText(prev?.area?.en || h.area, hotelCity) },
            address: { vi: sanitizeAddressText(prev?.address?.vi || h.address, hotelCity), en: sanitizeAddressText(prev?.address?.en || h.address, hotelCity) },
            description: { vi: prev?.description?.vi || h.reason || `Khách sạn nổi bật tại ${hotelCity}.`, en: prev?.description?.en || h.reason || `Featured stay in ${hotelCity}.` },
            amenities: {
                vi: prev?.amenities?.vi?.length ? prev.amenities.vi : (h.amenities?.length ? h.amenities : ['Wi-Fi miễn phí', 'Vòi xịt vệ sinh']),
                en: prev?.amenities?.en?.length ? prev.amenities.en : ['Free Wi-Fi', 'Bidet']
            },
            stars: String(h.stars || '4').replace(/[^0-9]/g, '') || '4',
            rating: Number.parseFloat(String(h.rating || '9.0')) || 9.0,
            estimatedNightlyVnd: safeNightly,
            imageUrl: primaryImg,
            images: buildHotelGalleryUrls({ id, name: h.name, imageUrl: primaryImg, images: h.images, hasPool: h.hasPool, nearBeach: h.nearBeach }),
            lat: h.lat ?? center.lat + (i % 5) * 0.005,
            lng: h.lng ?? center.lng + (i % 4) * 0.006,
            freeCancellation: Boolean(h.freeCancellation ?? true),
            breakfastIncluded: Boolean(h.breakfastIncluded ?? (i % 2 === 0)),
            hasPool: Boolean(h.hasPool ?? (i % 2 === 0)),
            nearBeach: Boolean(h.nearBeach ?? (i % 3 === 0)),
            hasBidet: Boolean(h.hasBidet ?? true),
            propertyType: h.propertyType || 'hotel'
        });
    }

    let idx = 0;
    while (map.size < MIN_ITEMS_PER_REGION && idx < 40) {
        const num = idx + 1;
        const id = `${destinationKey}-hotel-${String(num).padStart(2, '0')}`;
        if (!map.has(id)) {
            const [adjVi, adjEn, propType] = HOTEL_ADJS[idx % HOTEL_ADJS.length];
            const isPool = idx % 2 === 0;
            const isBreak = idx % 3 !== 1;
            map.set(id, {
                id,
                destinationKey,
                updatedAt: nowIso,
                name: { vi: `Khách sạn ${adjVi} ${destination}`, en: `${adjEn} ${destination} Hotel` },
                area: { vi: destination, en: destination },
                address: { vi: destination, en: destination },
                description: { vi: `Lưu trú phong cách ${adjVi.toLowerCase()} thuận tiện khám phá ${destination}.`, en: `${adjEn} accommodation conveniently located for exploring ${destination}.` },
                amenities: {
                    vi: ['Wi-Fi miễn phí', isBreak ? 'Bữa sáng buffet' : 'Bãi đỗ xe', isPool ? 'Hồ bơi' : 'Phòng gia đình', 'Vòi xịt vệ sinh'],
                    en: ['Free Wi-Fi', isBreak ? 'Breakfast buffet' : 'Parking', isPool ? 'Swimming pool' : 'Family rooms', 'Bidet']
                },
                stars: propType === 'resort' ? '5' : (propType === 'hostel' ? '2' : '4'),
                rating: Number((8.5 + (idx % 12) * 0.1).toFixed(1)),
                estimatedNightlyVnd: 750000 + (idx % 8) * 380000,
                imageUrl: '',
                images: buildHotelGalleryUrls({ id, name: `${adjEn} ${destination} Hotel`, imageUrl: '', hasPool: isPool, nearBeach: idx % 3 === 0 }),
                lat: center.lat + ((idx % 5) - 2) * 0.008,
                lng: center.lng + ((idx % 4) - 1.5) * 0.009,
                freeCancellation: true,
                breakfastIncluded: isBreak,
                hasPool: isPool,
                nearBeach: idx % 3 === 0,
                hasBidet: true,
                propertyType: propType
            });
        }
        idx++;
    }
    return [...map.values()];
}

export function buildDynamicDining(
    destination: string,
    destinationKey: string,
    existing: BilingualDiningRecord[],
    plan: TripPlan | null,
    nowIso: string
): BilingualDiningRecord[] {
    const map = new Map<string, BilingualDiningRecord>();
    for (const r of existing) {
        map.set(r.id, {
            ...r,
            area: { vi: sanitizeAreaText(r.area?.vi, destination), en: sanitizeAreaText(r.area?.en, destination) },
            address: { vi: sanitizeAddressText(r.address?.vi, destination), en: sanitizeAddressText(r.address?.en, destination) },
            destinationKey,
            updatedAt: nowIso
        });
    }
    const center = baseCoords(plan, destination);

    let idx = 0;
    while (map.size < MIN_ITEMS_PER_REGION && idx < 40) {
        const id = `${destinationKey}-dine-${String(idx + 1).padStart(2, '0')}`;
        if (!map.has(id)) {
            const [viName, enName, viSpec, enSpec, period] = DINING_SPECS[idx % DINING_SPECS.length];
            map.set(id, {
                id,
                destinationKey,
                updatedAt: nowIso,
                name: { vi: `${viName} ${destination} #${idx + 1}`, en: `${destination} ${enName} #${idx + 1}` },
                area: { vi: destination, en: destination },
                address: { vi: destination, en: destination },
                description: { vi: `Điểm thưởng thức ${viSpec.toLowerCase()} được yêu thích tại ${destination}.`, en: `Popular spot serving ${enSpec.toLowerCase()} in ${destination}.` },
                specialty: { vi: viSpec, en: enSpec },
                tags: { vi: ['Đặc sản', period === 'morning' ? 'Bữa sáng' : (period === 'evening' ? 'Bữa tối' : 'Địa phương')], en: ['Specialty', period === 'morning' ? 'Breakfast' : (period === 'evening' ? 'Dinner' : 'Local pick')] },
                priceVnd: 45000 + (idx % 7) * 45000,
                openHours: period === 'morning' ? '06:30 – 13:30' : (period === 'evening' ? '16:30 – 23:00' : '08:30 – 21:30'),
                lat: center.lat + ((idx % 6) - 2.5) * 0.006,
                lng: center.lng + ((idx % 5) - 2) * 0.007,
                recommendedPeriod: period
            });
        }
        idx++;
    }
    return [...map.values()];
}

export function buildDynamicAttractions(
    destination: string,
    destinationKey: string,
    existing: BilingualAttractionRecord[],
    plan: TripPlan | null,
    nowIso: string
): BilingualAttractionRecord[] {
    const map = new Map<string, BilingualAttractionRecord>();
    for (const r of existing) {
        map.set(r.id, {
            ...r,
            area: { vi: sanitizeAreaText(r.area?.vi, destination), en: sanitizeAreaText(r.area?.en, destination) },
            address: { vi: sanitizeAddressText(r.address?.vi, destination), en: sanitizeAddressText(r.address?.en, destination) },
            destinationKey,
            updatedAt: nowIso
        });
    }
    const center = baseCoords(plan, destination);

    let idx = 0;
    while (map.size < MIN_ITEMS_PER_REGION && idx < 40) {
        const id = `${destinationKey}-attr-${String(idx + 1).padStart(2, '0')}`;
        if (!map.has(id)) {
            const [viName, enName, tagVi, tagEn, durationMin, period] = ATTR_SPECS[idx % ATTR_SPECS.length];
            map.set(id, {
                id,
                destinationKey,
                updatedAt: nowIso,
                name: { vi: `${viName} ${destination} #${idx + 1}`, en: `${destination} ${enName} #${idx + 1}` },
                area: { vi: destination, en: destination },
                address: { vi: destination, en: destination },
                description: { vi: `Điểm đến ${tagVi.toLowerCase()} không nên bỏ lỡ khi du lịch ${destination}.`, en: `Must-see ${tagEn.toLowerCase()} highlight while visiting ${destination}.` },
                tags: { vi: [tagVi, idx % 2 === 0 ? 'Miễn phí' : 'Check-in'], en: [tagEn, idx % 2 === 0 ? 'Free entry' : 'Photo spot'] },
                priceVnd: idx % 2 === 0 ? 0 : 60000 + (idx % 5) * 40000,
                openHours: period === 'evening' ? '16:00 – 22:30' : '07:00 – 18:00',
                durationMin,
                lat: center.lat + ((idx % 7) - 3) * 0.009,
                lng: center.lng + ((idx % 6) - 2.5) * 0.009,
                recommendedPeriod: period
            });
        }
        idx++;
    }
    return [...map.values()];
}

export interface DynamicReviewsParams {
    destination: string;
    destinationKey: string;
    existing: BilingualReviewRecord[];
    hotels: BilingualHotelRecord[];
    dining: BilingualDiningRecord[];
    attractions: BilingualAttractionRecord[];
    nowIso: string;
}

export function buildDynamicReviews(params: DynamicReviewsParams): BilingualReviewRecord[] {
    const { destination, destinationKey, existing, hotels, dining, attractions, nowIso } = params;
    const map = new Map<string, BilingualReviewRecord>();
    for (const r of existing) map.set(r.id, { ...r, destinationKey, updatedAt: nowIso });

    const targets: Array<{ category: 'hotels' | 'dining' | 'attractions'; id: string; viLabel: string; enLabel: string }> = [
        ...hotels.slice(0, 8).map(h => ({ category: 'hotels' as const, id: h.id, viLabel: h.name.vi || destination, enLabel: h.name.en || destination })),
        ...dining.slice(0, 8).map(d => ({ category: 'dining' as const, id: d.id, viLabel: d.name.vi || destination, enLabel: d.name.en || destination })),
        ...attractions.slice(0, 8).map(a => ({ category: 'attractions' as const, id: a.id, viLabel: a.name.vi || destination, enLabel: a.name.en || destination }))
    ];

    const dateStr = nowIso.slice(0, 10);
    for (let i = 0; i < targets.length; i++) {
        const tgt = targets[i];
        const id = `${destinationKey}-rev-${String(i + 1).padStart(2, '0')}`;
        if (!map.has(id)) {
            map.set(id, {
                id,
                destinationKey,
                updatedAt: nowIso,
                category: tgt.category,
                targetId: tgt.id,
                author: AUTHORS[i % AUTHORS.length],
                travelerType: i % 2 === 0 ? 'couple' : 'family',
                rating: Number((8.7 + (i % 10) * 0.1).toFixed(1)),
                date: dateStr,
                comment: {
                    vi: `Trải nghiệm rất hài lòng tại ${tgt.viLabel}, vị trí thuận tiện và đáng quay lại.`,
                    en: `Wonderful experience at ${tgt.enLabel}—great value, convenient location, and worth revisiting.`
                }
            });
        }
    }
    return [...map.values()];
}