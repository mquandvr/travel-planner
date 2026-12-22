import type { HotelOption, LangCode, PlaceCategory, TripPlace, TripPlan } from '../../../core';
import { getPlaceImages, isValidImageUrl } from './place-media.helper';

export interface CustomPlaceInput {
    name: string;
    category: PlaceCategory;
    area: string;
    address: string;
    priceVnd: number;
    highlight: string;
    day: number;
    lat?: number | null;
    lng?: number | null;
    imageUrl?: string;
    images?: string[];
    stars?: string;
    hasBidet?: boolean;
}

export interface CustomPlaceValidation {
    isValid: boolean;
    errorKey?: string;
}

export function validateCustomPlace(input: CustomPlaceInput): CustomPlaceValidation {
    if (!String(input.name || '').trim()) {
        return { isValid: false, errorKey: 'map.addErrName' };
    }
    return { isValid: true };
}

export function computeFallbackCoords(
    existing: TripPlace[],
    seedIndex: number,
    destCenter?: { lat: number; lng: number }
): { lat: number; lng: number } {
    const valid = existing.filter(p => Number.isFinite(p.lat) && Number.isFinite(p.lng));
    const baseLat = valid.length > 0
        ? valid.reduce((sum, p) => sum + p.lat, 0) / valid.length
        : (destCenter && Number.isFinite(destCenter.lat) ? destCenter.lat : 16.0544);
    const baseLng = valid.length > 0
        ? valid.reduce((sum, p) => sum + p.lng, 0) / valid.length
        : (destCenter && Number.isFinite(destCenter.lng) ? destCenter.lng : 108.2222);
    const angle = (seedIndex * 1.35) % (Math.PI * 2);
    const radius = 0.008 + (seedIndex % 4) * 0.003;
    return {
        lat: Math.round((baseLat + Math.sin(angle) * radius) * 10000) / 10000,
        lng: Math.round((baseLng + Math.cos(angle) * radius) * 10000) / 10000
    };
}

export function createCustomPlace(
    input: CustomPlaceInput,
    existing: TripPlace[],
    lang: LangCode,
    destCenter?: { lat: number; lng: number }
): TripPlace {
    const isEn = lang === 'en';
    const hasCoords = Number.isFinite(input.lat) && Number.isFinite(input.lng);
    const coords = hasCoords
        ? { lat: Number(input.lat), lng: Number(input.lng) }
        : computeFallbackCoords(existing, existing.length + 1, destCenter);

    const safePrice = Number.isFinite(input.priceVnd) && input.priceVnd > 0
        ? Math.round(input.priceVnd)
        : 0;
    const priceNote = safePrice > 0
        ? (input.category === 'hotel'
            ? `${safePrice.toLocaleString('vi-VN')} ₫ ${isEn ? '/ night' : '/ đêm'}`
            : `~${safePrice.toLocaleString('vi-VN')} ₫`)
        : (isEn ? 'Free / Flexible' : 'Miễn phí / Linh hoạt');

    const cleanArea = input.area.trim() || (isEn ? 'Custom stop' : 'Điểm tự thêm');
    const cleanAddress = input.address.trim() || cleanArea;
    const cleanHighlight = input.highlight.trim()
        || (input.category === 'food'
            ? (isEn ? 'Custom dining spot added by you' : 'Quán ăn do bạn tự thêm vào lịch trình')
            : input.category === 'hotel'
                ? (isEn ? 'Custom hotel option added by you' : 'Khách sạn do bạn tự thêm vào chuyến đi')
                : (isEn ? 'Custom stop added by you' : 'Điểm tham quan do bạn tự thêm vào lịch trình'));

    const safeImgUrl = isValidImageUrl(input.imageUrl) ? String(input.imageUrl).trim() : undefined;
    const images = getPlaceImages({
        name: input.name.trim(),
        category: input.category,
        imageUrl: safeImgUrl,
        images: input.images,
        highlight: cleanHighlight
    });

    return {
        id: `pl-custom-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        name: input.name.trim(),
        category: input.category,
        address: cleanAddress,
        area: cleanArea,
        lat: coords.lat,
        lng: coords.lng,
        priceVnd: safePrice,
        priceNote,
        highlight: cleanHighlight,
        imageUrl: images[0],
        images,
        transportHint: isEn ? 'Added manually · auto-routed by distance' : 'Điểm tự thêm · tự động sắp xếp theo khoảng cách',
        durationMin: input.category === 'play' ? 90 : 60,
        recommendedPeriod: input.category === 'food' ? 'lunch' : 'afternoon',
        selected: true,
        day: Math.max(1, Math.round(input.day || 1)),
        isCustom: true
    };
}

export function createCustomHotelOption(
    place: TripPlace,
    input: CustomPlaceInput,
    plan: TripPlan,
    lang: LangCode
): HotelOption {
    const isEn = lang === 'en';
    const nights = Math.max(1, (plan.request.days || 3) - 1);
    const guests = Math.max(1, (plan.request.adults || 2) + (plan.request.children || 0));
    const rooms = Math.max(1, Math.ceil(guests / 2));
    const nightly = place.priceVnd > 0 ? place.priceVnd : 1500000;
    const hasBidet = input.hasBidet !== false;

    const primaryHotelImg = place.imageUrl && isValidImageUrl(place.imageUrl)
        ? place.imageUrl
        : undefined;
    const realImages = Array.isArray(place.images)
        ? place.images.filter(u => isValidImageUrl(u))
        : (primaryHotelImg ? [primaryHotelImg] : []);

    return {
        id: `ht-custom-${place.id}`,
        name: place.name,
        stars: input.stars || '4★',
        area: place.area,
        address: place.address,
        distanceNote: isEn ? 'Added manually by you' : 'Khách sạn do bạn tự thêm',
        rating: '',
        ratingLabel: isEn ? 'Custom Pick' : 'Tự thêm',
        imageUrl: realImages[0],
        images: realImages,
        roomType: isEn ? 'Standard / Custom Room' : 'Hạng phòng tiêu chuẩn (tự chọn)',
        checkInTime: '14:00',
        checkOutTime: '12:00',
        freeCancellation: true,
        breakfastIncluded: false,
        hasPool: false,
        nearBeach: false,
        hasBidet,
        bidetNote: hasBidet
            ? (isEn ? 'Marked as having bidet sprayer' : 'Bạn đã đánh dấu có vòi xịt vệ sinh')
            : (isEn ? 'Marked as no bidet sprayer' : 'Bạn đã đánh dấu không có vòi xịt'),
        estimatedNightlyVnd: nightly,
        totalEstimatedVnd: nightly * nights * rooms,
        highlights: [place.highlight],
        amenities: isEn ? ['Custom selection', 'Wi-Fi'] : ['Khách sạn tự thêm', 'Wi-Fi'],
        badge: isEn ? 'Added by you' : 'Bạn tự thêm',
        reason: place.highlight,
        bookingUrl: `https://www.trip.com/hotels/list?keyword=${encodeURIComponent(place.name)}`,
        selected: false
    };
}
