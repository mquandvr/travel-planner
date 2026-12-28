import type { HotelOption, ItineraryBlock, LangCode, PlaceCategory, TripPlace, TripPlan } from '../../../core/types/models';
import { buildGoogleMapsUrl, extractCanonicalMediaFilenameKey, isContradictingImageUrlForPlace, isSameOriginHttpUrl } from '../../../common';

export { buildGoogleMapsUrl };

export interface PlaceEnrichedMeta {
    coverUrl: string;
    images: string[];
    hasRating: boolean;
    rating: number;
    ratingText: string;
    reviewCount: number;
    reviewCountText: string;
    starsHtml: string;
    amenityTags: string[];
    reviews: Array<{ author: string; text: string }>;
    googleMapsUrl: string;
    tripComUrl: string;
    klookUrl: string;
}

export interface PlaceImageInput {
    id?: string;
    name?: string;
    category?: PlaceCategory | 'dining' | 'attraction';
    imageUrl?: string;
    images?: string[];
    highlight?: string;
    signatureItems?: string[];
}

export interface PlaceSampleImage {
    url: string;
    labelVi: string;
    labelEn: string;
}

export function isValidImageUrl(raw?: string): boolean {
    const trimmed = String(raw || '').trim();
    if (!trimmed || /(?:^|\/)assets\/hotels\//i.test(trimmed)) return false;
    if (/^(https:\/\/|blob:).+/i.test(trimmed)) return true;
    return isSameOriginHttpUrl(trimmed);
}

export function getPlaceImages(place: PlaceImageInput): string[] {
    const result: string[] = [];
    const seen = new Set<string>();
    const profileCategory = place.category === 'dining' ? 'food' : (place.category === 'attraction' ? 'play' : place.category);
    const push = (url?: string) => {
        const clean = String(url || '').trim();
        const key = extractCanonicalMediaFilenameKey(clean) || clean;
        if (!isValidImageUrl(clean) || seen.has(key)) return;
        if (place.name && isContradictingImageUrlForPlace(clean, {
            name: place.name,
            category: profileCategory,
            highlight: place.highlight,
            signatureItems: place.signatureItems
        })) return;
        seen.add(key);
        result.push(clean);
    };

    if (Array.isArray(place.images)) {
        for (const img of place.images) push(img);
    }
    push(place.imageUrl);
    return result;
}

export function normalizeEntityNameKey(raw?: string): string {
    return String(raw || '')
        .trim()
        .toLowerCase()
        .replace(/\s+/g, ' ');
}

export type DisplayImageSourceItem =
    | Partial<Pick<ItineraryBlock, 'place' | 'placeId' | 'category' | 'imageUrl' | 'images'>>
    | Partial<Pick<TripPlace, 'id' | 'name' | 'category' | 'imageUrl' | 'images' | 'highlight' | 'signatureItems'>>
    | Partial<Pick<HotelOption, 'id' | 'name' | 'imageUrl' | 'images'>>;

export function resolveItemDisplayImage(
    item: DisplayImageSourceItem | null | undefined,
    plan?: Pick<TripPlan, 'places' | 'hotels' | 'request'> | null,
    cacheLookup?: (name: string, destination?: string, category?: string) => string
): string {
    if (!item) return '';
    const record = item as {
        id?: string;
        placeId?: string;
        name?: string;
        place?: string;
        category?: PlaceCategory;
        imageUrl?: string;
        images?: string[];
        highlight?: string;
        signatureItems?: string[];
    };
    const itemId = String(record.placeId || record.id || '').trim();
    const itemName = String(record.place || record.name || '').trim();
    const nameKey = normalizeEntityNameKey(itemName);
    const dest = plan?.request?.destination || '';

    const ownUrls = getPlaceImages({
        id: itemId,
        name: itemName,
        category: record.category,
        imageUrl: record.imageUrl,
        images: record.images,
        highlight: record.highlight,
        signatureItems: record.signatureItems
    });
    if (ownUrls.length > 0) return ownUrls[0];

    const places = Array.isArray(plan?.places) ? plan.places : [];
    const matchedPlace = (itemId ? places.find(p => p.id === itemId) : undefined)
        || (nameKey ? places.find(p => normalizeEntityNameKey(p.name) === nameKey) : undefined);
    if (matchedPlace) {
        const placeUrls = getPlaceImages(matchedPlace);
        if (placeUrls.length > 0) return placeUrls[0];
    }

    const hotels = Array.isArray(plan?.hotels) ? plan.hotels : [];
    const matchedHotel = (itemId ? hotels.find(h => h.id === itemId) : undefined)
        || (nameKey ? hotels.find(h => normalizeEntityNameKey(h.name) === nameKey) : undefined);
    if (matchedHotel) {
        const hotelUrls = getPlaceImages({
            id: matchedHotel.id,
            name: matchedHotel.name || itemName,
            category: 'hotel',
            imageUrl: matchedHotel.imageUrl,
            images: matchedHotel.images
        });
        if (hotelUrls.length > 0) return hotelUrls[0];
    }

    if (cacheLookup && itemName) {
        const cachedUrl = cacheLookup(itemName, dest, record.category);
        if (cachedUrl && isValidImageUrl(cachedUrl) && !isContradictingImageUrlForPlace(cachedUrl, {
            name: itemName,
            category: record.category,
            highlight: record.highlight,
            signatureItems: record.signatureItems
        })) {
            return cachedUrl;
        }
    }
    return '';
}

export function buildPlaceTripComUrl(name: string, area?: string, category?: PlaceCategory): string {
    const q = encodeURIComponent([name, area].filter(Boolean).join(' '));
    if (category === 'hotel') {
        return `https://www.trip.com/hotels/list?keyword=${q}`;
    }
    return `https://www.trip.com/travel-guide/search/?keyword=${q}`;
}

export function buildPlaceKlookUrl(name: string, area?: string): string {
    const q = encodeURIComponent([name, area].filter(Boolean).join(' '));
    return `https://www.klook.com/search/result/?query=${q}`;
}

export function getPlaceCategoryIcon(category: PlaceCategory): string {
    if (category === 'food') return '🍽';
    if (category === 'hotel') return '🏨';
    if (category === 'airport') return '✈️';
    if (category === 'station') return '🚆';
    return '📍';
}

export function enrichPlaceMeta(place: TripPlace, lang: LangCode = 'vi'): PlaceEnrichedMeta {
    const images = getPlaceImages(place);
    const coverUrl = images[0] || '';

    const rawRating = typeof place.rating === 'number' && Number.isFinite(place.rating) && place.rating > 0
        ? place.rating
        : 0;
    const rawCount = typeof place.reviewCount === 'number' && Number.isFinite(place.reviewCount) && place.reviewCount > 0
        ? Math.round(place.reviewCount)
        : 0;
    const hasRating = rawRating > 0;
    const fullStars = hasRating ? Math.min(5, Math.floor(rawRating)) : 0;
    const starsHtml = hasRating
        ? '★'.repeat(fullStars) + (rawRating - fullStars >= 0.4 ? '★' : '☆').repeat(Math.max(0, 5 - fullStars))
        : '';
    const reviewCountText = rawCount > 0
        ? (lang === 'en' ? rawCount.toLocaleString('en-US') : rawCount.toLocaleString('vi-VN'))
        : '';

    const amenityTags: string[] = place.category === 'food'
        ? (lang === 'en' ? ['Dine-in', 'Walk / Taxi'] : ['Ăn tại chỗ', 'Đi bộ / Taxi'])
        : place.category === 'play'
            ? (lang === 'en' ? ['Sightseeing', 'Walk / Taxi'] : ['Tham quan', 'Đi bộ / Taxi'])
            : place.category === 'hotel'
                ? (lang === 'en' ? ['Stay', 'Check-in 14:00'] : ['Lưu trú', 'Nhận phòng 14:00'])
                : (lang === 'en' ? ['Transit'] : ['Di chuyển']);

    const reviews = Array.isArray(place.reviews)
        ? place.reviews.filter(rv => rv && String(rv.text || '').trim().length > 0)
        : [];

    return {
        coverUrl,
        images,
        hasRating,
        rating: rawRating,
        ratingText: hasRating ? rawRating.toFixed(1) : '',
        reviewCount: rawCount,
        reviewCountText,
        starsHtml,
        amenityTags,
        reviews,
        googleMapsUrl: buildGoogleMapsUrl({
            name: place.name,
            address: place.address,
            addressEn: place.addressEn,
            addressVi: place.addressVi,
            addressLocal: place.addressLocal,
            area: place.area,
            lat: place.lat,
            lng: place.lng,
            googlePlaceId: place.googlePlaceId,
            bilingual: place.bilingual
        }),
        tripComUrl: buildPlaceTripComUrl(place.name, place.area, place.category),
        klookUrl: buildPlaceKlookUrl(place.name, place.area)
    };
}
