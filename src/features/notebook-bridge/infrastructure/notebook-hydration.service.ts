import type {
    BilingualAttractionRecord, BilingualDiningRecord, BilingualHotelRecord,
    FlightOption, HotelOption, LangCode, TripCitation, TripPlace, TripPlan
} from '../../../core';
import { isOfflineOrDataSaverMode, tField, tFieldList } from '../../../core';
import { patchCachedCatalogRegion } from '../../../services/bilingual-catalog.service';
import { toDestinationKey, upsertCollectionRegion } from '../../../services/bilingual-store.service';
import { resolvePlaceRealImage } from '../../../services/place-image.helper';
import { haversineMeters, normalizePlaceName } from '../../../services/place-reconcile.service';
import type {
    NotebookFlightRecord, NotebookHotelRecord, NotebookHydrationProgress,
    NotebookHydrationSummary, NotebookImportMode, NotebookParsedBundle, NotebookPlaceRecord
} from '../domain/notebook-schema.types';

export interface NotebookHydrationOptions {
    mode: NotebookImportMode;
    lang: LangCode;
    signal?: AbortSignal;
    onProgress?: (progress: NotebookHydrationProgress) => void;
}

export interface NotebookHydrationDeps {
    fallbackCenter: { lat: number; lng: number };
    geocodeFn?: (query: string, signal?: AbortSignal) => Promise<{ lat: number; lng: number } | null>;
    resolveHotelImageFn?: (input: { name: string; destination: string; lat?: number; lng?: number }, signal?: AbortSignal) => Promise<string[]>;
}

const MAX_CONCURRENCY = 4;

async function runWithConcurrency<T>(items: T[], worker: (item: T) => Promise<void>, signal?: AbortSignal): Promise<void> {
    if (items.length === 0) return;
    const queue = [...items];
    const workers = Array.from({ length: Math.min(MAX_CONCURRENCY, queue.length) }, async () => {
        while (queue.length > 0 && !signal?.aborted) {
            const next = queue.shift();
            if (next !== undefined) await worker(next);
        }
    });
    await Promise.allSettled(workers);
}

function deterministicJitter(center: { lat: number; lng: number }, seed: string): { lat: number; lng: number } {
    let hash = 2166136261;
    for (let i = 0; i < seed.length; i++) hash = Math.imul(hash ^ seed.charCodeAt(i), 16777619);
    const angle = ((Math.abs(hash) % 360) * Math.PI) / 180;
    const radius = 0.008 + ((Math.abs(hash >> 8) % 100) / 100) * 0.015;
    return { lat: Math.round((center.lat + Math.sin(angle) * radius) * 10000) / 10000, lng: Math.round((center.lng + Math.cos(angle) * radius) * 10000) / 10000 };
}

function toFlightOption(rec: NotebookFlightRecord, lang: LangCode): FlightOption {
    const stops = tField(rec.stops, lang) || (lang === 'en' ? 'Nonstop' : 'Bay thẳng');
    const cabin = tField(rec.cabin, lang) || 'Economy';
    return {
        id: rec.id, leg: rec.leg, airline: rec.airline, flightNumber: rec.flightNumber, aircraft: rec.aircraft,
        route: rec.route, departureTime: rec.departureTime, arrivalTime: rec.arrivalTime, duration: rec.duration,
        stops, cabin, estimatedPriceVnd: rec.estimatedPriceVnd,
        badge: rec.badge ? tField(rec.badge, lang) : '', reason: rec.reason ? tField(rec.reason, lang) : '',
        bookingUrl: rec.bookingUrl || `https://www.google.com/travel/flights?q=${encodeURIComponent(`${rec.airline} ${rec.route}`)}`,
        selected: false, verifiedSource: rec.verifiedSource,
        bilingual: { badge: rec.badge, reason: rec.reason, stops: rec.stops, cabin: rec.cabin }
    };
}

function toHotelOption(rec: NotebookHotelRecord, lang: LangCode, nights: number, rooms: number): HotelOption {
    const amenities = tFieldList(rec.amenities, lang);
    const name = tField(rec.name, lang);
    return {
        id: rec.id, name, stars: rec.stars, area: tField(rec.area, lang), address: tField(rec.address, lang),
        rating: `${rec.rating.toFixed(1)}/10`, imageUrl: rec.imageUrl, images: rec.images,
        propertyType: rec.propertyType, freeCancellation: rec.hasFreeCancellation, breakfastIncluded: rec.hasBreakfastIncluded,
        hasPool: rec.hasPool, nearBeach: rec.isNearBeach, hasBidet: rec.hasBidet,
        estimatedNightlyVnd: rec.estimatedNightlyVnd, totalEstimatedVnd: rec.estimatedNightlyVnd * nights * rooms,
        highlights: amenities.slice(0, 3), amenities, badge: rec.verifiedSource ? (lang === 'en' ? 'Verified' : 'Đã xác thực') : '',
        reason: tField(rec.description, lang),
        bookingUrl: rec.bookingUrl || `https://www.google.com/travel/hotels?q=${encodeURIComponent(name)}`,
        lat: rec.lat, lng: rec.lng, selected: false, verifiedSource: rec.verifiedSource,
        bilingual: { name: rec.name, area: rec.area, address: rec.address, reason: rec.description, amenities: rec.amenities }
    };
}

function toTripPlace(rec: NotebookPlaceRecord, lang: LangCode): TripPlace {
    return {
        id: rec.id, name: tField(rec.name, lang), category: rec.category, subCategory: rec.subCategory,
        address: tField(rec.address, lang), area: tField(rec.area, lang), lat: rec.lat ?? 0, lng: rec.lng ?? 0,
        priceVnd: rec.priceVnd, priceNote: rec.priceVnd > 0 ? `${rec.priceVnd.toLocaleString('vi-VN')}đ` : (lang === 'en' ? 'Free' : 'Miễn phí'),
        highlight: tField(rec.description, lang), openHours: rec.openingHours,
        signatureItems: tFieldList(rec.signatureItems, lang), imageUrl: rec.imageUrl, images: rec.images,
        transportHint: tField(rec.transportHint, lang) || (lang === 'en' ? 'Walk / Taxi' : 'Đi bộ / Taxi'),
        durationMin: rec.durationMin, recommendedPeriod: rec.recommendedPeriod, selected: false, day: 1,
        rating: rec.rating, verifiedSource: rec.verifiedSource,
        bilingual: { name: rec.name, area: rec.area, address: rec.address, highlight: rec.description, signatureItems: rec.signatureItems, transportHint: rec.transportHint }
    };
}

function mergeFlights(existing: FlightOption[], incoming: FlightOption[], mode: NotebookImportMode): { list: FlightOption[]; added: number; merged: number } {
    if (incoming.length === 0) return { list: existing, added: 0, merged: 0 };
    if (mode === 'replace') return { list: incoming, added: incoming.length, merged: 0 };
    const next = [...existing];
    let added = 0; let merged = 0;
    const keyOf = (f: FlightOption) => `${f.leg || 'outbound'}|${f.airline.trim().toLowerCase()}|${(f.flightNumber || f.departureTime).trim().toLowerCase()}`;
    const idxByKey = new Map(next.map((f, idx) => [keyOf(f), idx]));
    for (const f of incoming) {
        const key = keyOf(f);
        const found = idxByKey.get(key);
        if (found !== undefined) {
            next[found] = { ...next[found], ...f, id: next[found].id, selected: next[found].selected };
            merged++;
        } else { idxByKey.set(key, next.length); next.push(f); added++; }
    }
    return { list: next, added, merged };
}

function matchByNameOrCoord(a: { name: string; lat?: number; lng?: number }, b: { name: string; lat?: number; lng?: number }): boolean {
    const na = normalizePlaceName(a.name);
    const nb = normalizePlaceName(b.name);
    if (na.length >= 2 && nb.length >= 2 && na === nb) return true;
    return typeof a.lat === 'number' && typeof a.lng === 'number' && typeof b.lat === 'number' && typeof b.lng === 'number' && haversineMeters(a.lat, a.lng, b.lat, b.lng) < 60;
}

function mergeByDedupe<T extends { id: string; name: string; lat?: number; lng?: number }>(
    existing: T[], incoming: T[], preserveFields: (prev: T, inc: T) => T
): { list: T[]; added: number; merged: number } {
    const next = [...existing];
    let added = 0; let merged = 0;
    for (const inc of incoming) {
        const idx = next.findIndex(prev => matchByNameOrCoord(prev, inc));
        if (idx >= 0) { next[idx] = preserveFields(next[idx], inc); merged++; }
        else { next.push(inc); added++; }
    }
    return { list: next, added, merged };
}

export async function hydrateNotebookImport(
    plan: TripPlan, bundle: NotebookParsedBundle, opts: NotebookHydrationOptions, deps: NotebookHydrationDeps
): Promise<{ plan: TripPlan; summary: NotebookHydrationSummary }> {
    const dest = plan.request.destination || '';
    const destKey = toDestinationKey(dest || 'da-nang');
    const nights = Math.max(1, (plan.request.days || 2) - 1);
    const rooms = Math.max(1, Number(plan.request.hotelRooms || 1));
    const isOffline = isOfflineOrDataSaverMode();
    const nowIso = new Date().toISOString();

    opts.onProgress?.({ stage: 'hydrating', percent: 25, message: 'Hydrating missing coordinates & images...' });
    let skippedApiCount = 0; let hydratedCoordsCount = 0; let hydratedImageCount = 0;

    const hotels = bundle.hotels.map(h => ({ ...h }));
    const places = [...bundle.foods, ...bundle.activities].map(p => ({ ...p }));
    const missingItems: Array<NotebookHotelRecord | NotebookPlaceRecord> = [];

    for (const item of [...hotels, ...places]) {
        if (item.hasValidCoords && item.hasValidImage) skippedApiCount++;
        else missingItems.push(item);
    }

    await runWithConcurrency(missingItems, async item => {
        const nameLabel = tField(item.name, opts.lang);
        if (!item.hasValidCoords) {
            const geo = !isOffline && deps.geocodeFn ? await deps.geocodeFn(`${nameLabel}, ${dest}`, opts.signal).catch(() => null) : null;
            const resolved = geo || deterministicJitter(deps.fallbackCenter, nameLabel);
            item.lat = resolved.lat; item.lng = resolved.lng; item.hasValidCoords = true;
            if (geo) hydratedCoordsCount++;
        }
        if (!item.hasValidImage && !isOffline) {
            const isHotel = 'stars' in item;
            const urls = isHotel
                ? (deps.resolveHotelImageFn ? await deps.resolveHotelImageFn({ name: nameLabel, destination: dest, lat: item.lat, lng: item.lng }, opts.signal).catch(() => []) : [])
                : (await resolvePlaceRealImage({ name: nameLabel, destination: dest, category: item.category, lat: item.lat, lng: item.lng, highlight: tField(item.description, opts.lang), signatureItems: tFieldList(item.signatureItems, opts.lang) }, { signal: opts.signal, targetCount: 3 }).catch(() => null))?.urls || [];
            if (urls.length > 0) { item.imageUrl = urls[0]; item.images = urls; item.hasValidImage = true; hydratedImageCount++; }
        }
    }, opts.signal);

    opts.onProgress?.({ stage: 'saving', percent: 75, message: 'Saving bilingual records in parallel...' });
    const incomingFlights = bundle.flights.map(f => toFlightOption(f, opts.lang));
    const incomingReturn = bundle.returnFlights.map(f => toFlightOption(f, opts.lang));
    const incomingHotels = hotels.map(h => toHotelOption(h, opts.lang, nights, rooms));
    const incomingFoods = places.filter(p => p.category === 'food').map(p => toTripPlace(p, opts.lang));
    const incomingActs = places.filter(p => p.category === 'play').map(p => toTripPlace(p, opts.lang));

    const hotelRecords: BilingualHotelRecord[] = hotels.map(h => ({ id: h.id, destinationKey: destKey, updatedAt: nowIso, name: h.name, area: h.area, address: h.address, description: h.description, amenities: h.amenities, stars: h.stars, rating: h.rating, estimatedNightlyVnd: h.estimatedNightlyVnd, imageUrl: h.imageUrl || '', images: h.images, lat: h.lat ?? deps.fallbackCenter.lat, lng: h.lng ?? deps.fallbackCenter.lng, freeCancellation: h.hasFreeCancellation, breakfastIncluded: h.hasBreakfastIncluded, hasPool: h.hasPool, nearBeach: h.isNearBeach, hasBidet: h.hasBidet, propertyType: h.propertyType, verifiedSource: h.verifiedSource }));
    const diningRecords: BilingualDiningRecord[] = places.filter(p => p.category === 'food').map(p => ({ id: p.id, destinationKey: destKey, updatedAt: nowIso, name: p.name, area: p.area, address: p.address, description: p.description, specialty: { vi: p.signatureItems.vi?.[0] || '', en: p.signatureItems.en?.[0] || '' }, tags: p.signatureItems, priceVnd: p.priceVnd, openHours: p.openingHours, imageUrl: p.imageUrl, images: p.images, lat: p.lat ?? deps.fallbackCenter.lat, lng: p.lng ?? deps.fallbackCenter.lng, recommendedPeriod: p.recommendedPeriod, subCategory: p.subCategory, verifiedSource: p.verifiedSource, transportHint: p.transportHint }));
    const actRecords: BilingualAttractionRecord[] = places.filter(p => p.category === 'play').map(p => ({ id: p.id, destinationKey: destKey, updatedAt: nowIso, name: p.name, area: p.area, address: p.address, description: p.description, tags: p.signatureItems, priceVnd: p.priceVnd, openHours: p.openingHours, durationMin: p.durationMin, imageUrl: p.imageUrl, images: p.images, lat: p.lat ?? deps.fallbackCenter.lat, lng: p.lng ?? deps.fallbackCenter.lng, recommendedPeriod: p.recommendedPeriod, subCategory: p.subCategory, verifiedSource: p.verifiedSource, transportHint: p.transportHint }));

    const outFlightMerge = mergeFlights(plan.flights || [], incomingFlights, opts.mode);
    const retFlightMerge = mergeFlights(plan.returnFlights || [], incomingReturn, opts.mode);
    const hotelMerge = incomingHotels.length === 0 ? { list: plan.hotels || [], added: 0, merged: 0 }
        : opts.mode === 'replace' ? { list: incomingHotels, added: incomingHotels.length, merged: 0 }
            : mergeByDedupe(plan.hotels || [], incomingHotels, (prev, inc) => ({ ...prev, ...inc, id: prev.id, selected: prev.selected }));

    const existingPlaces = plan.places || [];
    const preservePlace = (prev: TripPlace, inc: TripPlace): TripPlace => ({ ...prev, ...inc, id: prev.id, selected: prev.selected, day: prev.day, days: prev.days });
    const foodMerge = incomingFoods.length === 0 ? { list: existingPlaces.filter(p => p.category === 'food'), added: 0, merged: 0 }
        : opts.mode === 'replace' ? { list: incomingFoods, added: incomingFoods.length, merged: 0 }
            : mergeByDedupe(existingPlaces.filter(p => p.category === 'food'), incomingFoods, preservePlace);
    const actMerge = incomingActs.length === 0 ? { list: existingPlaces.filter(p => p.category === 'play'), added: 0, merged: 0 }
        : opts.mode === 'replace' ? { list: incomingActs, added: incomingActs.length, merged: 0 }
            : mergeByDedupe(existingPlaces.filter(p => p.category === 'play'), incomingActs, preservePlace);
    const nextPlaces = [...existingPlaces.filter(p => p.category === 'airport' || p.category === 'hotel'), ...foodMerge.list, ...actMerge.list];

    const persistResults = await Promise.allSettled([
        Promise.resolve(outFlightMerge),
        hotelRecords.length > 0 ? upsertCollectionRegion('hotels', destKey, hotelRecords).then(r => patchCachedCatalogRegion('hotels', destKey, r)) : Promise.resolve(),
        diningRecords.length > 0 ? upsertCollectionRegion('dining', destKey, diningRecords).then(r => patchCachedCatalogRegion('dining', destKey, r)) : Promise.resolve(),
        actRecords.length > 0 ? upsertCollectionRegion('attractions', destKey, actRecords).then(r => patchCachedCatalogRegion('attractions', destKey, r)) : Promise.resolve()
    ]);
    const storeFailures = persistResults.map((r, i) => (r.status === 'rejected' ? (['flights', 'hotels', 'foods', 'activities'][i] || 'store') : '')).filter(Boolean);

    const citationMap = new Map<string, TripCitation>((plan.sources || []).map(s => [s.title.toLowerCase(), s]));
    const pushCite = (title?: string, url = '#') => { const clean = String(title || '').trim(); if (clean && !citationMap.has(clean.toLowerCase())) citationMap.set(clean.toLowerCase(), { title: clean, url, source: 'NotebookLM' }); };
    bundle.sources.forEach(s => pushCite(s.title, s.url));
    [...bundle.flights, ...bundle.returnFlights, ...hotels, ...places].forEach(i => pushCite(i.verifiedSource));

    opts.onProgress?.({ stage: 'done', percent: 100, message: 'Import complete' });
    return {
        plan: { ...plan, updatedAt: nowIso, flights: outFlightMerge.list, returnFlights: retFlightMerge.list, hotels: hotelMerge.list, places: nextPlaces, sources: [...citationMap.values()] },
        summary: {
            mode: opts.mode, addedFlights: outFlightMerge.added, addedReturnFlights: retFlightMerge.added,
            addedHotels: hotelMerge.added, addedFoods: foodMerge.added, addedActivities: actMerge.added,
            mergedCount: outFlightMerge.merged + retFlightMerge.merged + hotelMerge.merged + foodMerge.merged + actMerge.merged,
            skippedApiCount, hydratedCoordsCount, hydratedImageCount, storeFailures
        }
    };
}
