import { buildHotelStayContext, formatVnd, matchesSelectedAreaKey } from '../../../../common';
import { currentLang, t } from '../../../../core';
import { findCachedPlaceImageUrlSync } from '../../../../services/place-image-cache.helper';
import { boundsContains, filterAndSortHotels, HotelMapElement } from '../../../hotel';
import { buildTrainStationMapData } from '../../../transport';
import { buildMapViewportContextKey, TripMapElement } from '../../../map';
import { buildDetailedBudgetBreakdown } from '../../domain/budget-detail.helper';
import { buildChronologicalTimelineMapModel, getTimelineBlockFocusId } from '../../domain/timeline-map-route.helper';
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
    const curTlMap = view.querySelector<TripMapElement>('#el-timeline-map');
    if (curTlMap && view._activeTab === 'days') {
        const vp = curTlMap.getViewportState();
        if ((vp.lat !== 0 || vp.lng !== 0) && vp.contextKey) {
            view._timelineMapView = {
                contextKey: vp.contextKey,
                lat: vp.lat,
                lng: vp.lng,
                zoom: vp.zoom,
                isUserControlled: Boolean(vp.isUserControlled)
            };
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
        if (!tlMap || !view._plan) return;
        const cacheLookup = (name: string, dest?: string) => findCachedPlaceImageUrlSync(name, dest);
        const model = buildChronologicalTimelineMapModel(view._plan, view._activeDay, cacheLookup);
        const activeCtx = model.activeCityCoords;
        const lang = currentLang();
        const budgetReport = buildDetailedBudgetBreakdown(view._plan, view._routes || [], view._priceMode, lang);
        const scheduleMetaById: Record<string, { timeLabel?: string; costLabel?: string }> = {};
        const targetDays = view._activeDay > 0
            ? (view._plan.itinerary || []).filter(d => d.day === view._activeDay)
            : (view._plan.itinerary || []);
        for (const day of targetDays) {
            const sched = budgetReport.daySchedules[day.day];
            (day.blocks || []).forEach((blk, idx) => {
                const fid = getTimelineBlockFocusId(view._plan!, day, blk, idx);
                if (!fid || scheduleMetaById[fid]) return;
                const start = String(blk.startTime || blk.time || '').trim();
                const end = String(blk.endTime || '').trim();
                const timeLabel = start && end ? `${start} – ${end}` : start;
                const entry = sched?.blocks?.[idx];
                const costLabel = entry?.kind === 'activity' && entry.stopCostVnd > 0
                    ? formatVnd(entry.stopCostVnd)
                    : (blk.costNote && /miễn phí|free/i.test(blk.costNote) ? t('tl.freeLabel') : '');
                scheduleMetaById[fid] = { timeLabel: timeLabel || undefined, costLabel: costLabel || undefined };
            });
        }
        const selectedHotel = (view._plan.hotels || []).find(h => h.selected && Number.isFinite(h.lat) && Number.isFinite(h.lng))
            || (view._plan.hotels || []).find(h => Number.isFinite(h.lat) && Number.isFinite(h.lng));
        const hotelCoords = selectedHotel ? { lat: selectedHotel.lat as number, lng: selectedHotel.lng as number } : null;
        const tlData = {
            tripId: view._plan.id,
            places: model.places,
            routes: model.routes,
            activeDay: view._activeDay,
            focusedPlaceId: view._tlFocusedPlaceId,
            destinationKey: activeCtx?.key || destCtx.key,
            destinationCity: activeCtx?.city || view._plan.request.destination || '',
            destLat: activeCtx?.lat ?? destCtx.lat,
            destLng: activeCtx?.lng ?? destCtx.lng,
            scheduleMetaById,
            hotelCoords
        };
        const expectedCtxKey = buildMapViewportContextKey(tlData);
        const preservedTlView = view._timelineMapView && view._timelineMapView.contextKey === expectedCtxKey
            ? view._timelineMapView
            : null;
        if (!preservedTlView) view._timelineMapView = null;
        const shouldAutoFit = !preservedTlView && !view._tlFocusedPlaceId;
        tlMap.setMapData(tlData, shouldAutoFit, preservedTlView);
        requestAnimationFrame(() => tlMap.invalidateSize({ pan: false, animate: false, fitBounds: shouldAutoFit }));
    }
}
