import type {
    BilingualAttractionRecord, BilingualDiningRecord, BilingualHotelRecord,
    FlightOption, HotelOption, LangCode, TripCitation, TripPlace, TripPlan
} from '../../../core';
import { isOfflineOrDataSaverMode, tField, tFieldList } from '../../../core';
import { isContradictingImageUrlForPlace } from '../../../common';
import { patchCachedCatalogRegion } from '../../../services/bilingual-catalog.service';
import { toDestinationKey, upsertCollectionRegion } from '../../../services/bilingual-store.service';
import { resolvePlaceRealImage } from '../../../services/place-image.helper';
import { mergeFlightsByMode, mergeHotelsByMode, mergePlacesByMode } from '../domain/notebook-merge.helper';
import { buildPlanItineraryFromNotebook } from '../domain/notebook-itinerary.helper';
import type {
    NotebookFlightRecord, NotebookHotelRecord, NotebookHydrationProgress,
    NotebookHydrationSummary, NotebookParsedBundle, NotebookPlaceRecord
} from '../domain/notebook-schema.types';

export interface NotebookHydrationOptions {
    mode: NotebookHydrationSummary['mode'];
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
        while (queue.length > 0) {
            if (signal?.aborted) break;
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
    const isTrain = rec.mode === 'train';
    const stops = tField(rec.stops, lang) || (isTrain ? (lang === 'en' ? 'Direct rail' : 'Chạy thẳng') : (lang === 'en' ? 'Nonstop' : 'Bay thẳng'));
    const cabin = tField(rec.cabin, lang) || (isTrain ? (rec.seatClass || 'soft_seat') : 'Economy');
    return {
        id: rec.id,
        mode: isTrain ? 'train' : 'flight',
        leg: rec.leg,
        airline: rec.airline,
        flightNumber: rec.flightNumber || rec.trainCode,
        aircraft: rec.aircraft,
        trainType: rec.trainType,
        trainCode: rec.trainCode,
        departureStation: rec.departureStation,
        arrivalStation: rec.arrivalStation,
        departureStationLat: rec.departureStationLat,
        departureStationLng: rec.departureStationLng,
        stationLat: rec.stationLat,
        stationLng: rec.stationLng,
        seatClass: rec.seatClass,
        maxSpeedKmh: rec.maxSpeedKmh,
        amenities: rec.amenities ? tFieldList(rec.amenities, lang) : undefined,
        route: rec.route,
        departureTime: rec.departureTime,
        arrivalTime: rec.arrivalTime,
        duration: rec.duration,
        stops,
        cabin,
        estimatedPriceVnd: rec.estimatedPriceVnd,
        badge: rec.badge ? tField(rec.badge, lang) : '',
        reason: rec.reason ? tField(rec.reason, lang) : '',
        bookingUrl: rec.bookingUrl || (isTrain ? 'https://dsvn.vn/' : `https://www.google.com/travel/flights?q=${encodeURIComponent(`${rec.airline} ${rec.route}`)}`),
        lat: rec.stationLat,
        lng: rec.stationLng,
        selected: false,
        verifiedSource: rec.verifiedSource,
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
    const recommendedPeriod: TripPlace['recommendedPeriod'] = rec.recommendedPeriod === 'dinner' ? 'evening' : rec.recommendedPeriod;
    return {
        id: rec.id, name: tField(rec.name, lang), category: rec.category, subCategory: rec.subCategory,
        address: tField(rec.address, lang), area: tField(rec.area, lang), lat: rec.lat ?? 0, lng: rec.lng ?? 0,
        priceVnd: rec.priceVnd, priceNote: rec.priceVnd > 0 ? `${rec.priceVnd.toLocaleString('vi-VN')}đ` : (lang === 'en' ? 'Free' : 'Miễn phí'),
        highlight: tField(rec.description, lang), openHours: rec.openingHours,
        signatureItems: tFieldList(rec.signatureItems, lang), imageUrl: rec.imageUrl, images: rec.images,
        transportHint: tField(rec.transportHint, lang) || (lang === 'en' ? 'Walk / Taxi' : 'Đi bộ / Taxi'),
        durationMin: rec.durationMin, recommendedPeriod, selected: false, day: 1,
        rating: rec.rating, sourceLink: rec.sourceLink, verifiedSource: rec.verifiedSource,
        bilingual: { name: rec.name, area: rec.area, address: rec.address, highlight: rec.description, signatureItems: rec.signatureItems, transportHint: rec.transportHint }
    };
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

    const groups = {
        flights: { done: 0, total: bundle.flights.length + bundle.returnFlights.length + (bundle.trains?.length || 0) + (bundle.returnTrains?.length || 0) },
        hotels: { done: 0, total: bundle.hotels.length },
        foods: { done: 0, total: bundle.foods.length },
        activities: { done: 0, total: bundle.activities.length }
    };
    const totalCount = groups.flights.total + groups.hotels.total + groups.foods.total + groups.activities.total;
    let processedCount = 0;

    const emitProgress = (stage: NotebookHydrationProgress['stage'], message: string, forcedPercent?: number) => {
        const computed = totalCount > 0 ? Math.min(99, Math.round((processedCount / totalCount) * 85) + 5) : 50;
        const percent = forcedPercent !== undefined ? forcedPercent : computed;
        opts.onProgress?.({
            stage,
            percent,
            processedCount,
            totalCount,
            message,
            groups: {
                flights: { ...groups.flights },
                hotels: { ...groups.hotels },
                foods: { ...groups.foods },
                activities: { ...groups.activities }
            }
        });
    };

    // Flights need no remote hydration; count them immediately.
    groups.flights.done = groups.flights.total;
    processedCount += groups.flights.total;
    emitProgress('hydrating', 'Hydrating missing coordinates & images...');

    let skippedApiCount = 0; let hydratedCoordsCount = 0; let hydratedImageCount = 0;
    const hotels = bundle.hotels.map(h => ({ ...h }));
    const places = [...bundle.foods, ...bundle.activities].map(p => ({ ...p }));
    const missingItems: Array<NotebookHotelRecord | NotebookPlaceRecord> = [];

    for (const item of [...hotels, ...places]) {
        if (!('stars' in item) && item.hasValidImage) {
            const profile = { name: `${item.name.vi || ''} ${item.name.en || ''}`.trim(), category: item.category, highlight: `${item.description.vi || ''} ${item.description.en || ''}`.trim(), signatureItems: [...(item.signatureItems.vi || []), ...(item.signatureItems.en || [])] };
            const validUrls = (item.images || []).filter(u => !isContradictingImageUrlForPlace(u, profile));
            if (validUrls.length !== (item.images || []).length) { item.images = validUrls; item.imageUrl = validUrls[0] || ''; item.hasValidImage = validUrls.length > 0; }
        }
        if (item.hasValidCoords && item.hasValidImage) {
            skippedApiCount++;
            processedCount++;
            if ('stars' in item) groups.hotels.done++;
            else if (item.category === 'food') groups.foods.done++;
            else groups.activities.done++;
        } else {
            missingItems.push(item);
        }
    }
    emitProgress('hydrating', 'Hydrating missing coordinates & images...');

    await runWithConcurrency(missingItems, async item => {
        if (opts.signal?.aborted) return;
        const nameLabel = tField(item.name, opts.lang);
        if (!item.hasValidCoords) {
            const geo = !isOffline && deps.geocodeFn ? await deps.geocodeFn(`${nameLabel}, ${dest}`, opts.signal).catch(() => null) : null;
            if (opts.signal?.aborted) return;
            const resolved = geo || deterministicJitter(deps.fallbackCenter, nameLabel);
            item.lat = resolved.lat; item.lng = resolved.lng; item.hasValidCoords = true;
            if (geo) hydratedCoordsCount++;
        }
        if (!item.hasValidImage && !isOffline && !opts.signal?.aborted) {
            const isHotel = 'stars' in item;
            const urls = isHotel
                ? (deps.resolveHotelImageFn ? await deps.resolveHotelImageFn({ name: nameLabel, destination: dest, lat: item.lat, lng: item.lng }, opts.signal).catch(() => []) : [])
                : (await resolvePlaceRealImage({ name: nameLabel, destination: dest, category: item.category, lat: item.lat, lng: item.lng, highlight: `${item.description.vi || ''} ${item.description.en || ''}`.trim(), signatureItems: [...tFieldList(item.signatureItems, opts.lang), ...(item.signatureItems.en || [])] }, { signal: opts.signal, targetCount: 3 }).catch(() => null))?.urls || [];
            if (urls.length > 0) { item.imageUrl = urls[0]; item.images = urls; item.hasValidImage = true; hydratedImageCount++; }
        }
        if (opts.signal?.aborted) return;
        processedCount++;
        if ('stars' in item) groups.hotels.done++;
        else if (item.category === 'food') groups.foods.done++;
        else groups.activities.done++;
        emitProgress('hydrating', `Hydrated ${processedCount}/${totalCount}`);
    }, opts.signal);

    if (opts.signal?.aborted) {
        emitProgress('cancelled', 'Import cancelled', Math.min(99, Math.round((processedCount / Math.max(1, totalCount)) * 100)));
        return {
            plan,
            summary: { mode: opts.mode, addedFlights: 0, addedReturnFlights: 0, addedTrains: 0, addedReturnTrains: 0, addedHotels: 0, addedFoods: 0, addedActivities: 0, mergedCount: 0, skippedApiCount, hydratedCoordsCount, hydratedImageCount, storeFailures: [] }
        };
    }

    emitProgress('saving', 'Saving bilingual records in parallel...', 92);
    const incomingFlights = bundle.flights.map(f => toFlightOption(f, opts.lang));
    const incomingReturn = bundle.returnFlights.map(f => toFlightOption(f, opts.lang));
    const incomingTrains = (bundle.trains || []).map(tr => toFlightOption({ ...tr, mode: 'train' }, opts.lang));
    const incomingReturnTrains = (bundle.returnTrains || []).map(tr => toFlightOption({ ...tr, mode: 'train' }, opts.lang));
    const incomingHotels = hotels.map(h => toHotelOption(h, opts.lang, nights, rooms));
    const incomingFoods = places.filter(p => p.category === 'food').map(p => toTripPlace(p, opts.lang));
    const incomingActs = places.filter(p => p.category === 'play').map(p => toTripPlace(p, opts.lang));

    const hotelRecords: BilingualHotelRecord[] = hotels.map(h => ({ id: h.id, destinationKey: destKey, updatedAt: nowIso, name: h.name, area: h.area, address: h.address, description: h.description, amenities: h.amenities, stars: h.stars, rating: h.rating, estimatedNightlyVnd: h.estimatedNightlyVnd, imageUrl: h.imageUrl || '', images: h.images, lat: h.lat ?? deps.fallbackCenter.lat, lng: h.lng ?? deps.fallbackCenter.lng, freeCancellation: h.hasFreeCancellation, breakfastIncluded: h.hasBreakfastIncluded, hasPool: h.hasPool, nearBeach: h.isNearBeach, hasBidet: h.hasBidet, propertyType: h.propertyType, verifiedSource: h.verifiedSource }));
    const diningRecords: BilingualDiningRecord[] = places.filter(p => p.category === 'food').map(p => ({ id: p.id, destinationKey: destKey, updatedAt: nowIso, name: p.name, area: p.area, address: p.address, description: p.description, specialty: { vi: p.signature?.vi || p.signatureItems.vi?.[0] || '', en: p.signature?.en || p.signatureItems.en?.[0] || '' }, tags: p.signatureItems, priceVnd: p.priceVnd, openHours: p.openingHours, imageUrl: p.imageUrl, images: p.images, lat: p.lat ?? deps.fallbackCenter.lat, lng: p.lng ?? deps.fallbackCenter.lng, recommendedPeriod: p.recommendedPeriod === 'dinner' ? 'evening' : p.recommendedPeriod, subCategory: p.subCategory, verifiedSource: p.verifiedSource, transportHint: p.transportHint }));
    const actRecords: BilingualAttractionRecord[] = places.filter(p => p.category === 'play').map(p => ({ id: p.id, destinationKey: destKey, updatedAt: nowIso, name: p.name, area: p.area, address: p.address, description: p.description, tags: p.signatureItems, priceVnd: p.priceVnd, openHours: p.openingHours, durationMin: p.durationMin, imageUrl: p.imageUrl, images: p.images, lat: p.lat ?? deps.fallbackCenter.lat, lng: p.lng ?? deps.fallbackCenter.lng, recommendedPeriod: p.recommendedPeriod === 'dinner' ? 'evening' : p.recommendedPeriod, subCategory: p.subCategory, verifiedSource: p.verifiedSource, transportHint: p.transportHint }));

    const outFlightMerge = mergeFlightsByMode(plan.flights || [], incomingFlights, opts.mode);
    const retFlightMerge = mergeFlightsByMode(plan.returnFlights || [], incomingReturn, opts.mode);
    const outTrainMerge = mergeFlightsByMode(plan.trains || [], incomingTrains, opts.mode);
    const retTrainMerge = mergeFlightsByMode(plan.returnTrains || [], incomingReturnTrains, opts.mode);
    const hotelMerge = mergeHotelsByMode(plan.hotels || [], incomingHotels, opts.mode);
    const existingPlaces = plan.places || [];
    const foodMerge = mergePlacesByMode(existingPlaces.filter(p => p.category === 'food'), incomingFoods, opts.mode);
    const actMerge = mergePlacesByMode(existingPlaces.filter(p => p.category === 'play'), incomingActs, opts.mode);
    let nextPlaces = [...existingPlaces.filter(p => p.category === 'airport' || p.category === 'station' || p.category === 'hotel'), ...foodMerge.list, ...actMerge.list];
    let nextItinerary = plan.itinerary;
    let addedItineraryDays = 0;
    if (Array.isArray(bundle.itineraryDays) && bundle.itineraryDays.length > 0 && opts.mode !== 'fill_missing') {
        const built = buildPlanItineraryFromNotebook(bundle.itineraryDays, nextPlaces, opts.lang, plan.request.departDate);
        if (built.itinerary.length > 0) {
            nextItinerary = built.itinerary;
            nextPlaces = built.mergedPlaces;
            addedItineraryDays = built.itinerary.length;
        }
    }

    const persistResults = await Promise.allSettled([
        Promise.resolve(outFlightMerge),
        hotelRecords.length > 0 && opts.mode !== 'fill_missing' ? upsertCollectionRegion('hotels', destKey, hotelRecords).then(r => patchCachedCatalogRegion('hotels', destKey, r)) : Promise.resolve(),
        diningRecords.length > 0 && opts.mode !== 'fill_missing' ? upsertCollectionRegion('dining', destKey, diningRecords).then(r => patchCachedCatalogRegion('dining', destKey, r)) : Promise.resolve(),
        actRecords.length > 0 && opts.mode !== 'fill_missing' ? upsertCollectionRegion('attractions', destKey, actRecords).then(r => patchCachedCatalogRegion('attractions', destKey, r)) : Promise.resolve()
    ]);
    const storeFailures = persistResults.map((r, i) => (r.status === 'rejected' ? (['flights', 'hotels', 'foods', 'activities'][i] || 'store') : '')).filter(Boolean);

    const citationMap = new Map<string, TripCitation>((plan.sources || []).map(s => [s.title.toLowerCase(), s]));
    const pushCite = (title?: string, url = '#') => { const clean = String(title || '').trim(); if (clean && !citationMap.has(clean.toLowerCase())) citationMap.set(clean.toLowerCase(), { title: clean, url, source: 'NotebookLM' }); };
    bundle.sources.forEach(s => pushCite(s.title, s.url));
    [...bundle.flights, ...bundle.returnFlights, ...(bundle.trains || []), ...(bundle.returnTrains || []), ...hotels, ...places].forEach(i => pushCite(i.verifiedSource));

    processedCount = totalCount;
    emitProgress('done', 'Import complete', 100);
    return {
        plan: {
            ...plan,
            updatedAt: nowIso,
            flights: outFlightMerge.list,
            returnFlights: retFlightMerge.list,
            trains: outTrainMerge.list,
            returnTrains: retTrainMerge.list,
            hotels: hotelMerge.list,
            places: nextPlaces,
            itinerary: nextItinerary,
            sources: [...citationMap.values()]
        },
        summary: {
            mode: opts.mode,
            addedFlights: outFlightMerge.added,
            addedReturnFlights: retFlightMerge.added,
            addedTrains: outTrainMerge.added,
            addedReturnTrains: retTrainMerge.added,
            addedHotels: hotelMerge.added,
            addedFoods: foodMerge.added,
            addedActivities: actMerge.added,
            addedItineraryDays,
            mergedCount: outFlightMerge.merged + retFlightMerge.merged + outTrainMerge.merged + retTrainMerge.merged + hotelMerge.merged + foodMerge.merged + actMerge.merged,
            skippedApiCount, hydratedCoordsCount, hydratedImageCount, storeFailures
        }
    };
}
