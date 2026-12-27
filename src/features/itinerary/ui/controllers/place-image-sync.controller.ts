import { preloadImageUrls } from '../../../../common';
import type { PlaceCategory } from '../../../../core';
import { isOfflineOrDataSaverMode } from '../../../../core';
import { normalizeEntityNameKey } from '../../domain/place-media.helper';
import type { ItineraryViewElement } from '../itinerary-view.element';
import {
    MIN_GALLERY_PHOTOS,
    applyResolvedPlacePhotos,
    buildEnrichImageTasks,
    collectPlanPreloadImageUrls,
    countRealPhotos
} from './place-image-sync.helper';

export { collectPlanPreloadImageUrls };

const inFlightPlans = new WeakMap<ItineraryViewElement, number>();
const ENRICH_CONCURRENCY = 5;
const FLUSH_DEBOUNCE_MS = 120;

function commitResolvedBatch(
    view: ItineraryViewElement,
    placePhotosById: Map<string, string[]>,
    hotelPhotosById: Map<string, string[]>,
    blockPhotosByName: Map<string, string[]>
): void {
    if (!view._plan) return;
    if (placePhotosById.size === 0 && hotelPhotosById.size === 0 && blockPhotosByName.size === 0) return;
    const updated = applyResolvedPlacePhotos(view._plan, placePhotosById, hotelPhotosById, blockPhotosByName);
    if (hotelPhotosById.size > 0) view._hotelCache.syncFromPlanHotels(updated.hotels);
    const urls = collectPlanPreloadImageUrls(updated);
    if (urls.length > 0) preloadImageUrls(urls);
    view.persistPlan(updated);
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

    preloadImageUrls(collectPlanPreloadImageUrls(plan));
    const tasks = buildEnrichImageTasks(plan, view.getPlaces(), preferredCategory);
    if (tasks.length === 0) return;

    let flushTimer: ReturnType<typeof setTimeout> | null = null;
    try {
        const [{ resolvePlaceRealImage }, { resolveHotelImageFromWikimedia }] = await Promise.all([
            import('../../../../services/place-image.helper'),
            import('../../../hotel/infrastructure/hotel-wikimedia-image.helper')
        ]);

        const placePhotosById = new Map<string, string[]>();
        const hotelPhotosById = new Map<string, string[]>();
        const blockPhotosByName = new Map<string, string[]>();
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
            hasPendingFlush = false;
            commitResolvedBatch(view, placePhotosById, hotelPhotosById, blockPhotosByName);
        };

        const schedulePriorityFlush = () => {
            if (flushTimer !== null) return;
            flushTimer = setTimeout(() => { flushIfCurrent(); }, FLUSH_DEBOUNCE_MS);
        };

        const runWorker = async () => {
            while (queue.length > 0) {
                if (!view._plan || view._plan.id !== startPlanId || inFlightPlans.get(view) !== seq) return;
                const task = queue.shift()!;
                const res = task.kind === 'hotel'
                    ? await resolveHotelImageFromWikimedia({ name: task.name, destination: dest, lat: task.lat, lng: task.lng })
                    : await resolvePlaceRealImage({
                        name: task.name, destination: dest, category: task.category,
                        lat: task.lat, lng: task.lng, highlight: task.highlight, signatureItems: task.signatureItems
                    });
                if (!res?.urls.length) continue;
                if (task.kind === 'hotel') hotelPhotosById.set(task.id, res.urls);
                else if (task.kind === 'place') placePhotosById.set(task.id, res.urls);
                else blockPhotosByName.set(normalizeEntityNameKey(task.name), res.urls);
                hasPendingFlush = true;
                preloadImageUrls(res.urls.slice(0, 1));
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
        const placeMap = new Map<string, string[]>();
        const hotelMap = new Map<string, string[]>();
        if (targetHotel) {
            const { resolveHotelImageFromWikimedia } = await import('../../../hotel/infrastructure/hotel-wikimedia-image.helper');
            const res = await resolveHotelImageFromWikimedia({ name: targetHotel.name, destination: dest, lat: targetHotel.lat, lng: targetHotel.lng });
            if (!res?.urls.length || !view._plan || view._plan.id !== startPlanId) return;
            hotelMap.set(placeId, res.urls);
        } else if (targetPlace) {
            const { resolvePlaceRealImage } = await import('../../../../services/place-image.helper');
            const res = await resolvePlaceRealImage({
                name: targetPlace.name, destination: dest, category: targetPlace.category,
                lat: targetPlace.lat, lng: targetPlace.lng, highlight: targetPlace.highlight, signatureItems: targetPlace.signatureItems
            });
            if (!res?.urls.length || !view._plan || view._plan.id !== startPlanId) return;
            placeMap.set(placeId, res.urls);
        }
        commitResolvedBatch(view, placeMap, hotelMap, new Map());
    } catch {
        // Keep UI responsive on network error.
    }
}
