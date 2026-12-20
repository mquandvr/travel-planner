import type { LangCode, PlaceCategory, TripPlace } from '../../../core/types/models';
import { buildGoogleMapsUrl } from '../../map/domain/map-links.helper';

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
    if (!trimmed) return false;
    return /^(https?:\/\/|blob:).+/i.test(trimmed);
}

export function getLocalFallbackPhoto(_category: PlaceCategory): string {
    return '';
}

export function getPlaceImages(place: PlaceImageInput): string[] {
    const result: string[] = [];
    const seen = new Set<string>();
    const push = (url?: string) => {
        const clean = String(url || '').trim();
        if (!isValidImageUrl(clean) || seen.has(clean)) return;
        seen.add(clean);
        result.push(clean);
    };

    if (Array.isArray(place.images)) {
        for (const img of place.images) push(img);
    }
    push(place.imageUrl);
    return result;
}

export function getPlaceSampleImages(_category: PlaceCategory): PlaceSampleImage[] {
    return [];
}

export function getPlaceFallbackCover(_category: PlaceCategory, _seedKey: string): string {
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
        googleMapsUrl: buildGoogleMapsUrl(place.name, place.address, place.lat, place.lng),
        tripComUrl: buildPlaceTripComUrl(place.name, place.area, place.category),
        klookUrl: buildPlaceKlookUrl(place.name, place.area)
    };
}
