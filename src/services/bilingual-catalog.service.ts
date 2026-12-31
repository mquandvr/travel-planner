import type {
    BilingualAttractionRecord,
    BilingualCatalogData,
    BilingualDiningRecord,
    BilingualHotelRecord,
    BilingualReviewRecord,
    LangCode,
    ReviewCategoryKey,
    TripPlan
} from '../core';
import { formatLocalizedLocationText, formatLocalizedPlaceName, tField, tFieldList } from '../core';
import {
    buildDynamicAttractions,
    buildDynamicDining,
    buildDynamicHotels,
    buildDynamicReviews
} from './bilingual-dynamic.generator';
import {
    readCollectionRegion,
    toDestinationKey,
    upsertCollectionRegion
} from './bilingual-store.service';
import {
    applyInlineFlightLang,
    buildFallbackBilingual,
    mapAttractionRecordToPlace,
    mapDiningRecordToPlace,
    mapHotelRecordToOption,
    mergeLocalizedPlace
} from './bilingual-record-mappers.helper';

export { mapAttractionRecordToPlace, mapDiningRecordToPlace, mapHotelRecordToOption } from './bilingual-record-mappers.helper';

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

export async function syncDynamicBilingualCatalog(
    destinationOrPlan: string | TripPlan,
    nowIso: string = new Date().toISOString()
): Promise<BilingualCatalogData> {
    const plan = typeof destinationOrPlan === 'string' ? null : destinationOrPlan;
    const destination = typeof destinationOrPlan === 'string'
        ? destinationOrPlan
        : (destinationOrPlan.request.destination || 'Đà Nẵng');
    const destinationKey = toDestinationKey(destination);

    const [oldHotels, oldDining, oldAttractions, oldReviews] = await Promise.all([
        readCollectionRegion<BilingualHotelRecord>('hotels', destinationKey),
        readCollectionRegion<BilingualDiningRecord>('dining', destinationKey),
        readCollectionRegion<BilingualAttractionRecord>('attractions', destinationKey),
        readCollectionRegion<BilingualReviewRecord>('reviews', destinationKey)
    ]);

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

    const [hotels, dining, attractions, reviews] = await Promise.all([
        upsertCollectionRegion('hotels', destinationKey, nextHotels),
        upsertCollectionRegion('dining', destinationKey, nextDining),
        upsertCollectionRegion('attractions', destinationKey, nextAttractions),
        upsertCollectionRegion('reviews', destinationKey, nextReviews)
    ]);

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

export function getReviewsForTarget(
    category: ReviewCategoryKey,
    targetId: string,
    catalog: BilingualCatalogData | null = getCachedBilingualCatalog()
): BilingualReviewRecord[] {
    if (!catalog) return [];
    return catalog.reviews.filter(r => r.category === category && r.targetId === targetId);
}

export function localizePlanFromCatalog(
    plan: TripPlan,
    lang: LangCode,
    catalog: BilingualCatalogData | null = getCachedBilingualCatalog(plan.request.destination)
): TripPlan {
    const nights = Math.max(1, (plan.request.days || 1) - 1);
    const rooms = Math.max(1, Number(plan.request.hotelRooms || 1));
    const hotelById = new Map((catalog?.hotels || []).map(h => [h.id, h]));
    const diningById = new Map((catalog?.dining || []).map(d => [d.id, d]));
    const attrById = new Map((catalog?.attractions || []).map(a => [a.id, a]));
    const flights = (plan.flights || []).map(f => applyInlineFlightLang(f, lang));
    const returnFlights = Array.isArray(plan.returnFlights) ? plan.returnFlights.map(f => applyInlineFlightLang(f, lang)) : plan.returnFlights;

    const hotels = (plan.hotels || []).map(h => {
        const match = hotelById.get(h.id);
        if (match) {
            const stayNights = typeof h.stayNights === 'number' && h.stayNights >= 1 ? Math.round(h.stayNights) : nights;
            const mapped = mapHotelRecordToOption(match, lang, stayNights, getReviewsForTarget('hotels', match.id, catalog));
            const preservedNightly = (typeof h.estimatedNightlyVnd === 'number' && Number.isFinite(h.estimatedNightlyVnd) && h.estimatedNightlyVnd >= 0)
                ? h.estimatedNightlyVnd
                : mapped.estimatedNightlyVnd;
            const resolvedTotal = preservedNightly === 0
                ? 0
                : (h.totalEstimatedVnd > 0 ? h.totalEstimatedVnd : preservedNightly * stayNights * rooms);
            return {
                ...h, ...mapped,
                estimatedNightlyVnd: preservedNightly,
                totalEstimatedVnd: resolvedTotal,
                ...(h.city ? { city: h.city } : {}),
                ...(h.stayNights ? { stayNights: h.stayNights } : {}),
                ...(h.checkInDay ? { checkInDay: h.checkInDay } : {}),
                ...(h.localName ? { localName: h.localName } : {}),
                ...(h.addressLocal ? { addressLocal: h.addressLocal } : {}),
                imageUrl: h.imageUrl || mapped.imageUrl,
                images: h.images?.length ? h.images : mapped.images,
                verifiedSource: h.verifiedSource || mapped.verifiedSource,
                bilingual: h.bilingual || mapped.bilingual, selected: h.selected
            };
        }
        const bi = h.bilingual;
        if (!bi) {
            const builtBi = buildFallbackBilingual(h);
            return { ...h, name: builtBi.name[lang], area: builtBi.area[lang], address: builtBi.address[lang], bilingual: builtBi };
        }
        const amenities = bi.amenities ? tFieldList(bi.amenities, lang) : h.amenities;
        return {
            ...h,
            name: formatLocalizedPlaceName(h.name, lang, bi.name), area: formatLocalizedLocationText(h.area, lang, bi.area),
            address: formatLocalizedLocationText(h.address, lang, bi.address), reason: bi.reason ? tField(bi.reason, lang) : h.reason,
            amenities, highlights: amenities?.length ? amenities.slice(0, 3) : h.highlights
        };
    });

    const places = (plan.places || []).map(p => {
        const dine = diningById.get(p.id);
        if (dine) return mergeLocalizedPlace(p, mapDiningRecordToPlace(dine, lang));
        const attr = attrById.get(p.id);
        if (attr) return mergeLocalizedPlace(p, mapAttractionRecordToPlace(attr, lang));
        const bi = p.bilingual;
        if (bi) {
            return {
                ...p,
                name: formatLocalizedPlaceName(p.name, lang, bi.name), area: formatLocalizedLocationText(p.area, lang, bi.area),
                address: formatLocalizedLocationText(p.address, lang, bi.address), highlight: bi.highlight ? tField(bi.highlight, lang) : p.highlight,
                signatureItems: bi.signatureItems ? tFieldList(bi.signatureItems, lang) : p.signatureItems,
                transportHint: bi.transportHint ? tField(bi.transportHint, lang) : p.transportHint
            };
        }
        const builtBi = buildFallbackBilingual(p);
        return { ...p, name: builtBi.name[lang], area: builtBi.area[lang], address: builtBi.address[lang], bilingual: builtBi };
    });

    return { ...plan, flights, returnFlights, hotels, places };
}
