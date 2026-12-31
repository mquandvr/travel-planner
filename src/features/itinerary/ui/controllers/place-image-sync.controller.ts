import { claimCanonicalMediaKeys, filterCrossCardDuplicateUrls, preloadImageUrlsBatch, setItemImageState } from '../../../../common';
import type { PlaceCategory, TripPlan } from '../../../../core';
import { isOfflineOrDataSaverMode } from '../../../../core';
import { normalizeEntityNameKey } from '../../domain/place-media.helper';
import type { ItineraryViewElement } from '../itinerary-view.element';
import {
    MIN_GALLERY_PHOTOS,
    applyResolvedPlacePhotos,
    buildEnrichImageTasks,
    buildUsedImagePoolsFromPlan,
    collectPlanPreloadImageUrls,
    countRealPhotos
} from './place-image-sync.helper';

export { collectPlanPreloadImageUrls };

const inFlightPlans = new WeakMap<ItineraryViewElement, number>();
const ENRICH_CONCURRENCY = 3;
const INITIAL_VIEWPORT_BATCH = 10;
const FLUSH_DEBOUNCE_MS = 120;

function commitResolvedBatch(
    view: ItineraryViewElement,
    plan: TripPlan,
    placePhotosById: Map<string, string[]>,
    hotelPhotosById: Map<string, string[]>,
    blockPhotosByName: Map<string, string[]>
): void {
    const updated = applyResolvedPlacePhotos(plan, placePhotosById, hotelPhotosById, blockPhotosByName);
    if (hotelPhotosById.size > 0) view._hotelCache.syncFromPlanHotels(updated.hotels);
    const urls = collectPlanPreloadImageUrls(updated).slice(0, INITIAL_VIEWPORT_BATCH);
    if (urls.length > 0) void preloadImageUrlsBatch(urls, { concurrency: 6 });
    view.persistPlan(updated);
    if (view._mobileMapSheetSurface) {
        view.syncHotelMapElement?.();
        view.syncMapElement?.();
        return;
    }
    view.renderView();
}

export async function enrichMissingPlanImages(
    view: ItineraryViewElement,
    preferredCategory?: PlaceCategory | 'all'
): Promise<void> {
    if (!view._plan || isOfflineOrDataSaverMode()) return;
    const plan = view._plan;
    const startPlanId = plan.id;
    const dest = plan.request.destination || '';
    const seq = (inFlightPlans.get(view) || 0) + 1;
    inFlightPlans.set(view, seq);

    void preloadImageUrlsBatch(collectPlanPreloadImageUrls(plan).slice(0, INITIAL_VIEWPORT_BATCH), { concurrency: 6 });
    const allTasks = buildEnrichImageTasks(plan, view.getPlaces(), preferredCategory);
    const priorityTasks = allTasks.filter(task => task.priority === 0);
    const secondaryTasks = allTasks.filter(task => task.priority > 0).slice(0, INITIAL_VIEWPORT_BATCH);
    const tasks = [...priorityTasks, ...secondaryTasks];
    if (tasks.length === 0) return;

    let flushTimer: ReturnType<typeof setTimeout> | null = null;
    try {
        const [{ batchPreResolveWikipediaImages, resolvePlaceRealImage }, { resolveHotelImageFromWikimedia }] = await Promise.all([
            import('../../../../services/place-image.helper'),
            import('../../../hotel/infrastructure/hotel-wikimedia-image.helper')
        ]);
        await batchPreResolveWikipediaImages(
            tasks.map(task => ({
                name: task.name, englishName: task.englishName, address: task.address,
                osmTags: task.osmTags, destination: dest, category: task.category,
                lat: task.lat, lng: task.lng, highlight: task.highlight, signatureItems: task.signatureItems
            })),
            dest
        ).catch(() => undefined);

        const placePhotosById = new Map<string, string[]>();
        const hotelPhotosById = new Map<string, string[]>();
        const blockPhotosByName = new Map<string, string[]>();
        const usedPools = buildUsedImagePoolsFromPlan(plan);
        const getPool = (cat?: string): Set<string> => {
            const key = String(cat || 'play');
            let pool = usedPools.get(key);
            if (!pool) { pool = new Set<string>(); usedPools.set(key, pool); }
            return pool;
        };
        const queue = [...tasks];
        let hasPendingFlush = false;

        const clearFlushTimer = () => {
            if (flushTimer !== null) {
                clearTimeout(flushTimer);
                flushTimer = null;
            }
        };

        const flushIfCurrent = () => {
            clearFlushTimer();
            if (!hasPendingFlush || !view._plan || view._plan.id !== startPlanId || inFlightPlans.get(view) !== seq) return;
            if (view._mobileMapSheetSurface) return;
            hasPendingFlush = false;
            if (placePhotosById.size === 0 && hotelPhotosById.size === 0 && blockPhotosByName.size === 0) {
                view.renderView(undefined, false, 'active');
                return;
            }
            commitResolvedBatch(view, view._plan, placePhotosById, hotelPhotosById, blockPhotosByName);
        };

        const schedulePriorityFlush = () => {
            if (flushTimer !== null) return;
            flushTimer = setTimeout(() => { flushIfCurrent(); }, FLUSH_DEBOUNCE_MS);
        };

        const runWorker = async () => {
            while (queue.length > 0) {
                if (!view._plan || view._plan.id !== startPlanId || inFlightPlans.get(view) !== seq) return;
                const task = queue.shift()!;
                const stateKey = task.kind === 'hotel' ? `hotel:${task.id}` : `place:${task.id}`;
                const pool = getPool(task.kind === 'hotel' ? 'hotel' : task.category);
                setItemImageState(stateKey, 'loading');
                const res = await (task.kind === 'hotel'
                    ? resolveHotelImageFromWikimedia(
                        { name: task.name, englishName: task.englishName, address: task.address, destination: dest, lat: task.lat, lng: task.lng },
                        { targetCount: 5, usedCanonicalKeys: pool }
                    )
                    : resolvePlaceRealImage({
                        name: task.name, englishName: task.englishName, address: task.address,
                        osmTags: task.osmTags, destination: dest, category: task.category,
                        lat: task.lat, lng: task.lng, highlight: task.highlight, signatureItems: task.signatureItems
                    }, { targetCount: 5, usedCanonicalKeys: pool })).catch(() => null);
                const uniqueUrls = res?.urls.length ? filterCrossCardDuplicateUrls(res.urls, pool) : [];
                if (!uniqueUrls.length) {
                    setItemImageState(stateKey, 'exhausted');
                    hasPendingFlush = hasPendingFlush || task.priority === 0;
                    if (task.priority === 0) schedulePriorityFlush();
                    continue;
                }
                claimCanonicalMediaKeys(uniqueUrls, pool);
                setItemImageState(stateKey, 'loaded');
                if (task.kind === 'hotel') hotelPhotosById.set(task.id, uniqueUrls);
                else if (task.kind === 'place') placePhotosById.set(task.id, uniqueUrls);
                else blockPhotosByName.set(normalizeEntityNameKey(task.name), uniqueUrls);
                hasPendingFlush = true;
                void preloadImageUrlsBatch(uniqueUrls.slice(0, 1), { concurrency: 6 });
                if (task.priority === 0) schedulePriorityFlush();
            }
        };

        await Promise.all(Array.from({ length: Math.min(ENRICH_CONCURRENCY, queue.length) }, () => runWorker()));
        flushIfCurrent();
    } catch {
        if (flushTimer !== null) clearTimeout(flushTimer);
        // Non-blocking background enrichment.
    }
}

export async function enrichSinglePlaceImage(
    view: ItineraryViewElement,
    placeId: string
): Promise<void> {
    if (!view._plan || !placeId || isOfflineOrDataSaverMode()) return;
    const startPlanId = view._plan.id;
    const targetPlace = view.getPlaces().find(p => p.id === placeId);
    const targetHotel = !targetPlace ? (view._plan.hotels || []).find(h => h.id === placeId) : undefined;
    if (targetPlace && countRealPhotos(targetPlace) >= MIN_GALLERY_PHOTOS) return;
    if (targetHotel && countRealPhotos(targetHotel) >= MIN_GALLERY_PHOTOS) return;
    if (!targetPlace && !targetHotel) return;

    try {
        const dest = view._plan.request.destination || '';
        const usedPools = buildUsedImagePoolsFromPlan(view._plan, placeId);
        const placeMap = new Map<string, string[]>();
        const hotelMap = new Map<string, string[]>();
        if (targetHotel) {
            setItemImageState(`hotel:${placeId}`, 'loading');
            const { resolveHotelImageFromWikimedia } = await import('../../../hotel/infrastructure/hotel-wikimedia-image.helper');
            const res = await resolveHotelImageFromWikimedia({
                name: targetHotel.name, englishName: targetHotel.bilingual?.name?.en,
                address: targetHotel.addressEn || targetHotel.address,
                destination: dest, lat: targetHotel.lat, lng: targetHotel.lng
            }, { targetCount: 5, usedCanonicalKeys: usedPools.get('hotel') });
            if (!view._plan || view._plan.id !== startPlanId) return;
            const uniqueUrls = res?.urls.length ? filterCrossCardDuplicateUrls(res.urls, usedPools.get('hotel')) : [];
            if (!uniqueUrls.length) {
                setItemImageState(`hotel:${placeId}`, 'exhausted');
                if (!view._mobileMapSheetSurface) view.renderView(undefined, false, 'active');
                return;
            }
            setItemImageState(`hotel:${placeId}`, 'loaded');
            hotelMap.set(placeId, uniqueUrls);
        } else if (targetPlace) {
            setItemImageState(`place:${placeId}`, 'loading');
            const { resolvePlaceRealImage } = await import('../../../../services/place-image.helper');
            const placePool = usedPools.get(String(targetPlace.category || 'play'));
            const res = await resolvePlaceRealImage({
                name: targetPlace.name, englishName: targetPlace.bilingual?.name?.en,
                address: targetPlace.addressEn || targetPlace.address,
                osmTags: (targetPlace as typeof targetPlace & { osmTags?: Record<string, string> }).osmTags,
                destination: dest, category: targetPlace.category,
                lat: targetPlace.lat, lng: targetPlace.lng, highlight: targetPlace.highlight, signatureItems: targetPlace.signatureItems
            }, { targetCount: 5, usedCanonicalKeys: placePool });
            if (!view._plan || view._plan.id !== startPlanId) return;
            const uniqueUrls = res?.urls.length ? filterCrossCardDuplicateUrls(res.urls, placePool) : [];
            if (!uniqueUrls.length) {
                setItemImageState(`place:${placeId}`, 'exhausted');
                if (!view._mobileMapSheetSurface) view.renderView(undefined, false, 'active');
                return;
            }
            setItemImageState(`place:${placeId}`, 'loaded');
            placeMap.set(placeId, uniqueUrls);
        }
        commitResolvedBatch(view, view._plan, placeMap, hotelMap, new Map());
    } catch {
        // Keep UI responsive on network error.
    }
}
