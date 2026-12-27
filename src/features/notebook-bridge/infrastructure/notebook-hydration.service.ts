import type { LangCode, TripPlan } from '../../../core';
import { isOfflineOrDataSaverMode, tField, tFieldList } from '../../../core';
import { isContradictingImageUrlForPlace } from '../../../common';
import { patchCachedCatalogRegion } from '../../../services/bilingual-catalog.service';
import { toDestinationKey, upsertCollectionRegion } from '../../../services/bilingual-store.service';
import { resolvePlaceRealImage } from '../../../services/place-image.helper';
import { mergeFlightsByMode, mergeHotelsByMode, mergePlacesByMode } from '../domain/notebook-merge.helper';
import { buildPlanItineraryFromNotebook } from '../domain/notebook-itinerary.helper';
import type {
    NotebookHotelRecord, NotebookHydrationProgress,
    NotebookHydrationSummary, NotebookParsedBundle, NotebookPlaceRecord
} from '../domain/notebook-schema.types';
import {
    buildBilingualRegionRecords,
    deterministicJitter,
    mergeNotebookCitations,
    toFlightOption,
    toHotelOption,
    toTripPlace
} from './notebook-record-mappers.helper';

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
        opts.onProgress?.({
            stage,
            percent: forcedPercent !== undefined ? forcedPercent : computed,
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
        const nameLabel = tField(item.name, opts.lang);
        if (!item.hasValidCoords) {
            const geo = !isOffline && deps.geocodeFn ? await deps.geocodeFn(`${nameLabel}, ${dest}`, opts.signal).catch(() => null) : null;
            if (opts.signal?.aborted) return;
            const resolved = geo || deterministicJitter(deps.fallbackCenter, nameLabel);
            item.lat = resolved.lat; item.lng = resolved.lng; item.hasValidCoords = true;
            if (geo) hydratedCoordsCount++;
        }
        if (!item.hasValidImage && !isOffline) {
            const isHotel = 'stars' in item;
            const urls = isHotel
                ? (deps.resolveHotelImageFn ? await deps.resolveHotelImageFn({ name: nameLabel, destination: dest, lat: item.lat, lng: item.lng }, opts.signal).catch(() => []) : [])
                : (await resolvePlaceRealImage({ name: nameLabel, destination: dest, category: item.category, lat: item.lat, lng: item.lng, highlight: `${item.description.vi || ''} ${item.description.en || ''}`.trim(), signatureItems: [...tFieldList(item.signatureItems, opts.lang), ...(item.signatureItems.en || [])] }, { signal: opts.signal, targetCount: 3 }))?.urls || [];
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
    const outFlightMerge = mergeFlightsByMode(plan.flights || [], bundle.flights.map(f => toFlightOption(f, opts.lang)), opts.mode);
    const retFlightMerge = mergeFlightsByMode(plan.returnFlights || [], bundle.returnFlights.map(f => toFlightOption(f, opts.lang)), opts.mode);
    const outTrainMerge = mergeFlightsByMode(plan.trains || [], (bundle.trains || []).map(tr => toFlightOption({ ...tr, mode: 'train' }, opts.lang)), opts.mode);
    const retTrainMerge = mergeFlightsByMode(plan.returnTrains || [], (bundle.returnTrains || []).map(tr => toFlightOption({ ...tr, mode: 'train' }, opts.lang)), opts.mode);
    const hotelMerge = mergeHotelsByMode(plan.hotels || [], hotels.map(h => toHotelOption(h, opts.lang, nights, rooms)), opts.mode);
    const existingPlaces = plan.places || [];
    const foodMerge = mergePlacesByMode(existingPlaces.filter(p => p.category === 'food'), places.filter(p => p.category === 'food').map(p => toTripPlace(p, opts.lang)), opts.mode);
    const actMerge = mergePlacesByMode(existingPlaces.filter(p => p.category === 'play'), places.filter(p => p.category === 'play').map(p => toTripPlace(p, opts.lang)), opts.mode);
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

    const { hotelRecords, diningRecords, actRecords } = buildBilingualRegionRecords(hotels, places, destKey, nowIso, deps.fallbackCenter);
    const persistResults = await Promise.allSettled([
        Promise.resolve(outFlightMerge),
        hotelRecords.length > 0 && opts.mode !== 'fill_missing' ? upsertCollectionRegion('hotels', destKey, hotelRecords).then(r => patchCachedCatalogRegion('hotels', destKey, r)) : Promise.resolve(),
        diningRecords.length > 0 && opts.mode !== 'fill_missing' ? upsertCollectionRegion('dining', destKey, diningRecords).then(r => patchCachedCatalogRegion('dining', destKey, r)) : Promise.resolve(),
        actRecords.length > 0 && opts.mode !== 'fill_missing' ? upsertCollectionRegion('attractions', destKey, actRecords).then(r => patchCachedCatalogRegion('attractions', destKey, r)) : Promise.resolve()
    ]);
    const storeFailures = persistResults.map((r, i) => (r.status === 'rejected' ? ['flights', 'hotels', 'foods', 'activities'][i] : '')).filter(Boolean);
    const sources = mergeNotebookCitations(plan.sources, bundle, hotels, places);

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
            sources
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
