import { buildHotelStayContext, matchesSelectedAreaKey } from '../../../../common';
import { findCachedPlaceImageUrlSync } from '../../../../services/place-image-cache.helper';
import { boundsContains, filterAndSortHotels, HotelMapElement } from '../../../hotel';
import { buildTrainStationMapData } from '../../../transport';
import { TripMapElement } from '../../../map';
import { resolveItemDisplayImage } from '../../domain/place-media.helper';
import type { ItineraryViewElement } from '../itinerary-view.element';

export function captureActiveMapViewportsForView(view: ItineraryViewElement): void {
    const curHotelMap = view.querySelector<HotelMapElement>('#el-hotel-map');
    if (curHotelMap && view._hotelDestKey && view._activeTab === 'hotels') {
        const vp = curHotelMap.getViewportState();
        if (vp.lat !== 0 || vp.lng !== 0) {
            view._hotelMapView = {
                destinationKey: view._hotelDestKey,
                lat: vp.lat,
                lng: vp.lng,
                zoom: vp.zoom,
                isAreaDirty: vp.isAreaDirty
            };
        }
    }
    const curTripMap = view.querySelector<TripMapElement>('#el-trip-map');
    if (curTripMap && (view._activeTab === 'map' || view._activeTab === 'food' || view._activeTab === 'play')) {
        const vp = curTripMap.getViewportState();
        if (vp.lat !== 0 || vp.lng !== 0) {
            view._tripMapView = vp;
        }
    }
}

export function syncHotelMapForView(view: ItineraryViewElement): void {
    if (!view._plan || view._activeTab !== 'hotels') return;
    const mapEl = view.querySelector<HotelMapElement>('#el-hotel-map');
    if (!mapEl) return;
    const destCtx = { ...view.resolveDestinationCoords(), hotelStay: buildHotelStayContext(view._plan.request) };
    const regionHotels = view._hotelCache.getHotelsInActiveBounds();
    const activeArea = view._activeAreaBySurface?.hotels || '';
    const visible = filterAndSortHotels(regionHotels, view._hotelFilter)
        .filter(h => matchesSelectedAreaKey(h.area, activeArea));
    const guests = Math.max(1, (view._plan.request.adults || 1) + (view._plan.request.children || 0));
    const divisor = view._priceMode === 'perPerson' ? guests : 1;
    const preservedView = (view._hotelMapView && view._hotelMapView.destinationKey === destCtx.key)
        ? view._hotelMapView
        : null;
    mapEl.setHotels(visible, view._focusedHotelId, !preservedView, divisor, destCtx, preservedView);
    if (!preservedView) {
        const vp = mapEl.getViewportState();
        view._hotelMapView = { destinationKey: destCtx.key, lat: vp.lat, lng: vp.lng, zoom: vp.zoom, isAreaDirty: false };
        const stageElement = mapEl.querySelector<HTMLElement>('.tp-hmap-stage');
        if (view._hotelCache.getActiveBounds() === null && stageElement && stageElement.getBoundingClientRect().width > 120) {
            const initBounds = mapEl.getBounds();
            view._hotelCache.setActiveBounds(initBounds);
            view._hotelCache.upsertHotels([], initBounds);
        }
    }
    requestAnimationFrame(() => mapEl.invalidateSize());
}

export function syncTripAndTimelineMapsForView(view: ItineraryViewElement): void {
    const destCtx = view.resolveDestinationCoords();
    if (view._activeTab === 'flights' && view._activeTransportMode === 'train' && view._focusedTrainId && view._plan) {
        const trainMap = view.querySelector<TripMapElement>('#el-train-route-map');
        if (!trainMap) return;
        const list = view._activeFlightLeg === 'return' ? (view._plan.returnTrains || []) : (view._plan.trains || []);
        const tr = list.find(item => item.id === view._focusedTrainId);
        const mapData = tr ? buildTrainStationMapData(tr, view._plan) : null;
        if (!tr || !mapData) return;
        trainMap.setMapData({
            tripId: view._plan.id, places: mapData.places, routes: mapData.routes, activeDay: 1,
            focusedPlaceId: mapData.focusedPlaceId, destinationKey: `train-${tr.id}`,
            destinationCity: view._plan.request.destination, destLat: mapData.destLat, destLng: mapData.destLng
        }, true);
        requestAnimationFrame(() => trainMap.invalidateSize());
        return;
    }
    if (view._activeTab === 'map' || view._activeTab === 'food' || view._activeTab === 'play') {
        const mapEl = view.querySelector<TripMapElement>('#el-trip-map');
        if (!mapEl) return;
        const preservedTripView = (view._tripMapView && view._tripMapView.destinationKey === destCtx.key) ? view._tripMapView : null;
        const activeArea = view._activeAreaBySurface?.[view._activeTab] || '';
        const activeBounds = view._activeBoundsBySurface?.[view._activeTab] ?? null;
        const isPriceSurface = view._activeTab === 'food' || view._activeTab === 'play';
        const guests = Math.max(1, Number(view._plan?.request.adults || 1) + Number(view._plan?.request.children || 0));
        const mapPlaces = (isPriceSurface
            ? view.getPlaces().filter(p => p.category === view._activeTab)
            : view.getPlaces()
        ).filter(p => matchesSelectedAreaKey(p.area, activeArea))
            .filter(p => (activeArea || !activeBounds || boundsContains(activeBounds, p.lat, p.lng)));
        const mapRoutes = view._activeTab === 'map' ? view._routes : [];
        mapEl.setMapData({
            tripId: view._plan?.id, places: mapPlaces, routes: mapRoutes,
            activeDay: view._activeTab === 'map' ? view._mapDay : 0, focusedPlaceId: view._focusedPlaceId,
            destinationKey: destCtx.key, destinationCity: view._plan?.request.destination || '',
            destLat: destCtx.lat, destLng: destCtx.lng,
            pinMode: isPriceSurface ? 'price' : 'order',
            priceMultiplier: view._priceMode === 'perPerson' ? 1 : guests,
            areaSearchCategory: isPriceSurface ? (view._activeTab as 'food' | 'play') : undefined
        }, !view._focusedPlaceId && !preservedTripView, preservedTripView);
        requestAnimationFrame(() => mapEl.invalidateSize());
        return;
    }
    if (view._activeTab === 'days') {
        const tlMap = view.querySelector<TripMapElement>('#el-timeline-map');
        if (!tlMap) return;
        const cacheLookup = (name: string, dest?: string) => findCachedPlaceImageUrlSync(name, dest);
        const basePlaces = view.getPlaces().map(p => {
            const resolvedImg = resolveItemDisplayImage(p, view._plan, cacheLookup);
            if (!resolvedImg || p.imageUrl) return p;
            return { ...p, imageUrl: resolvedImg, images: [resolvedImg, ...(p.images || []).filter(u => u !== resolvedImg)] };
        });
        const seenIds = new Set(basePlaces.map(p => p.id));
        const extraPlaces = [...basePlaces];
        for (const day of view._plan?.itinerary || []) {
            day.blocks.forEach((b, blockIdx) => {
                if (typeof b.lat !== 'number' || typeof b.lng !== 'number' || !Number.isFinite(b.lat) || !Number.isFinite(b.lng)) return;
                const id = b.placeId || `tl-blk-${day.day}-${blockIdx}`;
                if (seenIds.has(id)) return;
                seenIds.add(id);
                const resolvedImg = resolveItemDisplayImage(b, view._plan, cacheLookup);
                const mergedImages = resolvedImg ? [resolvedImg, ...(b.images || []).filter(u => u !== resolvedImg)] : b.images;
                extraPlaces.push({
                    id, name: b.place, category: b.category || 'play', address: b.address || view._plan?.request.destination || '',
                    area: view._plan?.request.destination || '', lat: b.lat, lng: b.lng, priceVnd: b.estimatedCostVnd || 0,
                    priceNote: b.costNote || '', highlight: b.dishOrActivity || b.detail || '', openHours: b.openHours,
                    signatureItems: b.signatureItems, imageUrl: resolvedImg || b.imageUrl, images: mergedImages, sourceLink: b.sourceLink,
                    dataOrigin: b.dataOrigin, verifiedSource: b.verifiedSource, transportHint: b.transport || '',
                    durationMin: b.durationMin || 60, recommendedPeriod: 'morning', selected: true, day: day.day, days: [day.day]
                });
            });
        }
        tlMap.setMapData({
            tripId: view._plan?.id, places: extraPlaces, routes: view._routes, activeDay: view._activeDay,
            focusedPlaceId: view._tlFocusedPlaceId, destinationKey: destCtx.key,
            destinationCity: view._plan?.request.destination || '', destLat: destCtx.lat, destLng: destCtx.lng
        }, !view._tlFocusedPlaceId);
        requestAnimationFrame(() => tlMap.invalidateSize({ animate: false, fitBounds: !view._tlFocusedPlaceId }));
    }
}
