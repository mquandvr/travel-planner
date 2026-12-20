import type {
    BilingualAttractionRecord,
    BilingualCatalogData,
    BilingualDiningRecord,
    BilingualHotelRecord,
    BilingualReviewRecord,
    HotelOption,
    LangCode,
    ReviewCategoryKey,
    TripPlace,
    TripPlan
} from '../core';
import { tField, tFieldList } from '../core';
import {
    buildDynamicAttractions,
    buildDynamicDining,
    buildDynamicHotels,
    buildDynamicReviews
} from './bilingual-dynamic.generator';
import { buildHotelGalleryUrls } from '../features/hotel/domain/hotel-gallery.helper';
import { getPlaceImages } from '../features/itinerary/domain/place-media.helper';
import {
    readCollectionRegion,
    toDestinationKey,
    upsertCollectionRegion
} from './bilingual-store.service';

const _memoryCache = new Map<string, BilingualCatalogData>();
let _activeDestinationKey = '';

export function getActiveDestinationKey(): string {
    return _activeDestinationKey;
}

export function getCachedBilingualCatalog(destination?: string): BilingualCatalogData | null {
    const key = destination ? toDestinationKey(destination) : _activeDestinationKey;
    if (!key) return null;
    return _memoryCache.get(key) ?? null;
}

export function clearBilingualCatalogCache(): void {
    _memoryCache.clear();
    _activeDestinationKey = '';
}

export function patchCachedCatalogRegion(
    collection: 'hotels' | 'dining' | 'attractions',
    destinationKey: string,
    records: Array<BilingualHotelRecord | BilingualDiningRecord | BilingualAttractionRecord>
): void {
    const cur = _memoryCache.get(destinationKey);
    if (!cur) return;
    if (collection === 'hotels') cur.hotels = records as BilingualHotelRecord[];
    else if (collection === 'dining') cur.dining = records as BilingualDiningRecord[];
    else cur.attractions = records as BilingualAttractionRecord[];
}

/**
 * Dynamically reads all 4 separate regions (`hotels`, `dining`, `attractions`, `reviews`)
 * for the given trip destination, refreshes & supplements to >= 20 bilingual records each,
 * upserts back into the 4 independent DB stores, and caches into session memory in parallel.
 */
export async function syncDynamicBilingualCatalog(
    destinationOrPlan: string | TripPlan,
    nowIso: string = new Date().toISOString()
): Promise<BilingualCatalogData> {
    const plan = typeof destinationOrPlan === 'string' ? null : destinationOrPlan;
    const destination = typeof destinationOrPlan === 'string'
        ? destinationOrPlan
        : (destinationOrPlan.request.destination || 'Đà Nẵng');
    const destinationKey = toDestinationKey(destination);

    // 1. Read existing records from all 4 separate regions in parallel
    const [oldHotels, oldDining, oldAttractions, oldReviews] = await Promise.all([
        readCollectionRegion<BilingualHotelRecord>('hotels', destinationKey),
        readCollectionRegion<BilingualDiningRecord>('dining', destinationKey),
        readCollectionRegion<BilingualAttractionRecord>('attractions', destinationKey),
        readCollectionRegion<BilingualReviewRecord>('reviews', destinationKey)
    ]);

    // 2. Refresh existing & dynamically supplement missing entries to >= 20 per region
    const nextHotels = buildDynamicHotels(destination, destinationKey, oldHotels, plan, nowIso);
    const nextDining = buildDynamicDining(destination, destinationKey, oldDining, plan, nowIso);
    const nextAttractions = buildDynamicAttractions(destination, destinationKey, oldAttractions, plan, nowIso);
    const nextReviews = buildDynamicReviews({
        destination,
        destinationKey,
        existing: oldReviews,
        hotels: nextHotels,
        dining: nextDining,
        attractions: nextAttractions,
        nowIso
    });

    // 3. Upsert back into the 4 independent database regions in parallel
    const [hotels, dining, attractions, reviews] = await Promise.all([
        upsertCollectionRegion('hotels', destinationKey, nextHotels),
        upsertCollectionRegion('dining', destinationKey, nextDining),
        upsertCollectionRegion('attractions', destinationKey, nextAttractions),
        upsertCollectionRegion('reviews', destinationKey, nextReviews)
    ]);

    // 4. Keep session memory cache hot for instant filtering & VI <-> EN switching
    const catalog: BilingualCatalogData = { destinationKey, hotels, dining, attractions, reviews };
    if (_memoryCache.has(destinationKey)) _memoryCache.delete(destinationKey);
    _memoryCache.set(destinationKey, catalog);
    while (_memoryCache.size > 10) {
        const oldestKey = _memoryCache.keys().next().value;
        if (!oldestKey) break;
        _memoryCache.delete(oldestKey);
    }
    _activeDestinationKey = destinationKey;
    return catalog;
}

export async function preloadBilingualCatalog(destination = 'Đà Nẵng'): Promise<BilingualCatalogData> {
    const key = toDestinationKey(destination);
    const cached = _memoryCache.get(key);
    if (cached) {
        _activeDestinationKey = key;
        return cached;
    }
    return syncDynamicBilingualCatalog(destination);
}

export function getReviewsForTarget(
    category: ReviewCategoryKey,
    targetId: string,
    catalog: BilingualCatalogData | null = getCachedBilingualCatalog()
): BilingualReviewRecord[] {
    if (!catalog) return [];
    return catalog.reviews.filter(r => r.category === category && r.targetId === targetId);
}

export function mapHotelRecordToOption(
    rec: BilingualHotelRecord,
    lang: LangCode,
    nights: number,
    reviews: BilingualReviewRecord[]
): HotelOption {
    const safeNights = Math.max(1, nights || 1);
    const amenities = tFieldList(rec.amenities, lang);
    return {
        id: rec.id,
        name: tField(rec.name, lang),
        stars: rec.stars,
        area: tField(rec.area, lang),
        address: tField(rec.address, lang),
        rating: `${rec.rating.toFixed(1)}/10`,
        imageUrl: rec.imageUrl,
        images: buildHotelGalleryUrls({
            id: rec.id,
            name: rec.name.en || rec.name.vi || '',
            imageUrl: rec.imageUrl,
            images: rec.images,
            hasPool: rec.hasPool,
            nearBeach: rec.nearBeach,
            stars: rec.stars
        }),
        propertyType: rec.propertyType,
        freeCancellation: rec.freeCancellation,
        breakfastIncluded: rec.breakfastIncluded,
        hasPool: rec.hasPool,
        nearBeach: rec.nearBeach,
        hasBidet: rec.hasBidet,
        estimatedNightlyVnd: rec.estimatedNightlyVnd,
        totalEstimatedVnd: rec.estimatedNightlyVnd * safeNights,
        highlights: amenities.slice(0, 3),
        amenities,
        reviews: reviews.map(r => ({
            author: r.author,
            travelerType: r.travelerType || (lang === 'en' ? 'Traveler' : 'Du khách'),
            score: r.rating.toFixed(1),
            date: r.date,
            comment: tField(r.comment, lang)
        })),
        badge: lang === 'en' ? 'Featured' : 'Nổi bật',
        reason: tField(rec.description, lang),
        bookingUrl: `https://www.google.com/travel/hotels?q=${encodeURIComponent(tField(rec.name, lang))}`,
        lat: rec.lat,
        lng: rec.lng
    };
}

export function mapDiningRecordToPlace(rec: BilingualDiningRecord, lang: LangCode): TripPlace {
    const tags = tFieldList(rec.tags, lang);
    const name = tField(rec.name, lang);
    const highlight = tField(rec.description, lang);
    const signatureItems = [tField(rec.specialty, lang), ...tags].filter(Boolean);
    const images = getPlaceImages({ id: rec.id, name, category: 'food', imageUrl: rec.imageUrl, images: rec.images, highlight, signatureItems });
    return {
        id: rec.id,
        name,
        category: 'food',
        address: tField(rec.address, lang),
        area: tField(rec.area, lang),
        lat: rec.lat,
        lng: rec.lng,
        priceVnd: rec.priceVnd,
        priceNote: rec.priceVnd > 0 ? `${rec.priceVnd.toLocaleString('vi-VN')}đ` : (lang === 'en' ? 'Free' : 'Miễn phí'),
        highlight,
        openHours: rec.openHours,
        signatureItems,
        imageUrl: images[0],
        images,
        transportHint: lang === 'en' ? 'Walk / Taxi' : 'Đi bộ / Taxi',
        durationMin: 60,
        recommendedPeriod: rec.recommendedPeriod,
        selected: false,
        day: 1
    };
}

export function mapAttractionRecordToPlace(rec: BilingualAttractionRecord, lang: LangCode): TripPlace {
    const tags = tFieldList(rec.tags, lang);
    const name = tField(rec.name, lang);
    const highlight = tField(rec.description, lang);
    const images = getPlaceImages({ id: rec.id, name, category: 'play', imageUrl: rec.imageUrl, images: rec.images, highlight, signatureItems: tags });
    return {
        id: rec.id,
        name,
        category: 'play',
        address: tField(rec.address, lang),
        area: tField(rec.area, lang),
        lat: rec.lat,
        lng: rec.lng,
        priceVnd: rec.priceVnd,
        priceNote: rec.priceVnd > 0 ? `${rec.priceVnd.toLocaleString('vi-VN')}đ` : (lang === 'en' ? 'Free' : 'Miễn phí'),
        highlight,
        openHours: rec.openHours,
        signatureItems: tags,
        imageUrl: images[0],
        images,
        transportHint: lang === 'en' ? 'Taxi / Motorbike' : 'Taxi / Xe máy',
        durationMin: rec.durationMin,
        recommendedPeriod: rec.recommendedPeriod,
        selected: false,
        day: 1
    };
}

export function localizePlanFromCatalog(
    plan: TripPlan,
    lang: LangCode,
    catalog: BilingualCatalogData | null = getCachedBilingualCatalog(plan.request.destination)
): TripPlan {
    if (!catalog) return plan;
    const nights = Math.max(1, (plan.request.days || 1) - 1);
    const rooms = Math.max(1, Number(plan.request.hotelRooms || 1));
    const hotelById = new Map(catalog.hotels.map(h => [h.id, h]));
    const diningById = new Map(catalog.dining.map(d => [d.id, d]));
    const attrById = new Map(catalog.attractions.map(a => [a.id, a]));

    const hotels = (plan.hotels || []).map(h => {
        const match = hotelById.get(h.id);
        if (!match) return h;
        const mapped = mapHotelRecordToOption(match, lang, nights, getReviewsForTarget('hotels', match.id, catalog));
        return {
            ...h,
            ...mapped,
            totalEstimatedVnd: mapped.estimatedNightlyVnd > 0 ? mapped.estimatedNightlyVnd * nights * rooms : h.totalEstimatedVnd,
            selected: h.selected
        };
    });

    const places = (plan.places || []).map(p => {
        const dine = diningById.get(p.id);
        if (dine) {
            return { ...p, ...mapDiningRecordToPlace(dine, lang), selected: p.selected, day: p.day, days: p.days };
        }
        const attr = attrById.get(p.id);
        if (attr) {
            return { ...p, ...mapAttractionRecordToPlace(attr, lang), selected: p.selected, day: p.day, days: p.days };
        }
        return p;
    });

    return { ...plan, hotels, places };
}
