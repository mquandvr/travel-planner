import type { HotelOption, PlaceCategory, TripPlace, TripPlan } from '../../../../core';
import { isOfflineOrDataSaverMode } from '../../../../core';
import type { ItineraryViewElement } from '../itinerary-view.element';

const inFlightPlans = new WeakMap<ItineraryViewElement, number>();
const MIN_GALLERY_PHOTOS = 3;

function countRealPhotos(item: { imageUrl?: string; images?: string[] }): number {
    const seen = new Set<string>();
    const list = [item.imageUrl, ...(item.images || [])];
    for (const raw of list) {
        const clean = String(raw || '').trim();
        if (/^(https?:\/\/|blob:)/i.test(clean)) seen.add(clean);
    }
    return seen.size;
}

function mergeUrls(existing: { imageUrl?: string; images?: string[] }, added: string[]): string[] {
    const realExisting = [existing.imageUrl, ...(existing.images || [])]
        .map(u => String(u || '').trim())
        .filter(u => /^(https?:\/\/|blob:)/i.test(u));
    return [...new Set([...realExisting, ...added])];
}

function applyResolvedPlacePhotos(
    plan: TripPlan,
    placePhotosById: Map<string, string[]>,
    hotelPhotosById: Map<string, string[]>
): TripPlan {
    const nextPlaces: TripPlace[] = (plan.places || []).map(p => {
        const urls = placePhotosById.get(p.id);
        if (!urls || urls.length === 0) return p;
        const merged = mergeUrls(p, urls);
        return { ...p, imageUrl: merged[0], images: merged };
    });
    const nextHotels: HotelOption[] = (plan.hotels || []).map(h => {
        const urls = hotelPhotosById.get(h.id);
        if (!urls || urls.length === 0) return h;
        const merged = mergeUrls(h, urls);
        return { ...h, imageUrl: merged[0], images: merged };
    });
    const nextItinerary = (plan.itinerary || []).map(day => ({
        ...day,
        blocks: (day.blocks || []).map(b => {
            const urls = b.placeId ? placePhotosById.get(b.placeId) : undefined;
            if (!urls || urls.length === 0) return b;
            const merged = mergeUrls(b, urls);
            return { ...b, imageUrl: merged[0], images: merged };
        })
    }));
    return {
        ...plan,
        places: nextPlaces,
        hotels: nextHotels,
        itinerary: nextItinerary
    };
}

export async function enrichMissingPlanImages(
    view: ItineraryViewElement,
    preferredCategory?: PlaceCategory | 'all'
): Promise<void> {
    if (!view._plan || isOfflineOrDataSaverMode()) return;
    const startPlanId = view._plan.id;
    const dest = view._plan.request.destination || '';
    const seq = (inFlightPlans.get(view) || 0) + 1;
    inFlightPlans.set(view, seq);

    const allPlaces = view.getPlaces();
    const missingPlaces = allPlaces.filter(p => countRealPhotos(p) < MIN_GALLERY_PHOTOS);
    const missingHotels = (view._plan.hotels || []).filter(h => countRealPhotos(h) < MIN_GALLERY_PHOTOS);
    if (missingPlaces.length === 0 && missingHotels.length === 0) return;

    const prioritizedPlaces = [...missingPlaces].sort((a, b) => {
        const aPref = preferredCategory && preferredCategory !== 'all' && a.category === preferredCategory ? 0 : 1;
        const bPref = preferredCategory && preferredCategory !== 'all' && b.category === preferredCategory ? 0 : 1;
        if (aPref !== bPref) return aPref - bPref;
        return (b.selected ? 1 : 0) - (a.selected ? 1 : 0);
    }).slice(0, 20);

    const prioritizedHotels = missingHotels.slice(0, 12);

    try {
        const [{ resolvePlaceRealImage }, { resolveHotelImageFromWikimedia }] = await Promise.all([
            import('../../../../services/place-image.helper'),
            import('../../../hotel/infrastructure/hotel-wikimedia-image.helper')
        ]);

        const placePhotosById = new Map<string, string[]>();
        const hotelPhotosById = new Map<string, string[]>();

        const placeQueue = [...prioritizedPlaces];
        const hotelQueue = [...prioritizedHotels];

        const runPlaceWorker = async () => {
            while (placeQueue.length > 0) {
                if (!view._plan || view._plan.id !== startPlanId || inFlightPlans.get(view) !== seq) return;
                const p = placeQueue.shift();
                if (!p) break;
                const res = await resolvePlaceRealImage({
                    name: p.name,
                    destination: dest,
                    category: p.category,
                    lat: p.lat,
                    lng: p.lng,
                    highlight: p.highlight,
                    signatureItems: p.signatureItems
                });
                if (res?.urls.length) placePhotosById.set(p.id, res.urls);
            }
        };

        const runHotelWorker = async () => {
            while (hotelQueue.length > 0) {
                if (!view._plan || view._plan.id !== startPlanId || inFlightPlans.get(view) !== seq) return;
                const h = hotelQueue.shift();
                if (!h) break;
                const res = await resolveHotelImageFromWikimedia({
                    name: h.name,
                    destination: dest,
                    lat: h.lat,
                    lng: h.lng
                });
                if (res?.urls.length) hotelPhotosById.set(h.id, res.urls);
            }
        };

        await Promise.all([
            ...Array.from({ length: Math.min(4, placeQueue.length) }, () => runPlaceWorker()),
            ...Array.from({ length: Math.min(3, hotelQueue.length) }, () => runHotelWorker())
        ]);

        if (!view._plan || view._plan.id !== startPlanId || inFlightPlans.get(view) !== seq) return;
        if (placePhotosById.size === 0 && hotelPhotosById.size === 0) return;

        const updated = applyResolvedPlacePhotos(view._plan, placePhotosById, hotelPhotosById);
        if (hotelPhotosById.size > 0) view._hotelCache.syncFromPlanHotels(updated.hotels);
        view.persistPlan(updated);
        view.recomputeRoutes();
        view.renderView();
    } catch {
        // Non-blocking background enrichment.
    }
}

export async function enrichSinglePlaceImage(
    view: ItineraryViewElement,
    placeId: string
): Promise<void> {
    if (!view._plan || !placeId || isOfflineOrDataSaverMode()) return;
    const startPlanId = view._plan.id;
    const target = view.getPlaces().find(p => p.id === placeId);
    if (!target || countRealPhotos(target) >= MIN_GALLERY_PHOTOS) return;

    try {
        const { resolvePlaceRealImage } = await import('../../../../services/place-image.helper');
        const res = await resolvePlaceRealImage({
            name: target.name,
            destination: view._plan.request.destination || '',
            category: target.category,
            lat: target.lat,
            lng: target.lng,
            highlight: target.highlight,
            signatureItems: target.signatureItems
        });
        if (!res?.urls.length || !view._plan || view._plan.id !== startPlanId) return;

        const map = new Map<string, string[]>([[placeId, res.urls]]);
        const updated = applyResolvedPlacePhotos(view._plan, map, new Map());
        view.persistPlan(updated);
        view.recomputeRoutes();
        view.renderView();
    } catch {
        // Keep UI responsive on network error.
    }
}
