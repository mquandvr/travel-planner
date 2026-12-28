import { MAX_CANDIDATE_ITEMS, enforceCategoryFifoCap } from '../../../../common';
import { currentLang, t } from '../../../../core';
import type {
    BilingualAttractionRecord,
    BilingualDiningRecord,
    BilingualHotelRecord,
    HotelOption,
    TripPlace
} from '../../../../core';
import { fetchTripWeatherApi } from '../../infrastructure/weather.api';
import { fetchHotelsInBounds, type MapBounds } from '../../infrastructure/osm-places.api';
import { fetchPlacesInBounds } from '../../infrastructure/osm-area-places.api';
import { ensureVariedTripWeather } from '../../domain/weather-simulation.helper';
import { findCityEntry } from '../../../trip-form';
import { HotelMapElement } from '../../../hotel';
import { TripMapElement } from '../../../map';
import { showToast } from '../../../notifications';
import { getCachedBilingualCatalog, getReviewsForTarget } from '../../../../services/bilingual-catalog.service';
import {
    mapAttractionRecordToPlace,
    mapDiningRecordToPlace,
    mapHotelRecordToOption
} from '../../../../services/bilingual-record-mappers.helper';
import { reconcileAndUpsertPlaces, type IncomingPlaceData } from '../../../../services/place-reconcile.service';
import type { ItineraryViewElement } from '../itinerary-view.element';
import { enrichHotelAddressForView, enrichPlaceAddressForView } from './address-enrichment.helper';
import { appendItemsProgressively, enrichAreaItemsSequentially } from './map-area-progressive.helper';

export class AsyncDataMethods {
    async searchHotelsInMapBounds(this: ItineraryViewElement, bounds: MapBounds): Promise<void> {
        if (!this._plan) return;
        const startPlanId = this._plan.id;
        const seq = ++this._areaSearchSeq;
        this._areaSearchCtrl?.abort();
        const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        this._areaSearchCtrl = ctrl;
        const mapEl = this.querySelector<HotelMapElement>('#el-hotel-map');
        if (mapEl) {
            const vp = mapEl.getViewportState();
            if (vp.lat !== 0 || vp.lng !== 0) {
                this._hotelMapView = {
                    destinationKey: this._hotelDestKey || this.resolveDestinationCoords().key,
                    lat: vp.lat, lng: vp.lng, zoom: vp.zoom, isAreaDirty: false
                };
            }
        }
        this._hotelCache.setActiveBounds(bounds);
        if (this._hotelCache.isRegionCached(bounds)) {
            this._hotelPage = 1;
            mapEl?.setAreaSearching(false);
            this.renderView(undefined, false, 'active');
            showToast(`${t('hotel.areaCacheHit')} (${this._hotelCache.getHotelsInActiveBounds().length})`, 'info');
            return;
        }
        mapEl?.setAreaSearching(true);
        const nights = Math.max(1, (this._plan.request.days || 2) - 1);
        const rooms = Math.max(1, Number(this._plan.request.hotelRooms || 1));
        const destName = this._plan.request.destination;
        const lang = currentLang();
        try {
            const res = await fetchHotelsInBounds(bounds, destName, nights, rooms, lang, ctrl?.signal);
            if (seq !== this._areaSearchSeq || res.isAborted || !this._plan || this._plan.id !== startPlanId) return;
            if (res.isTooWide) { showToast(t('hotel.areaZoomWide'), 'warn'); return; }
            if (res.isUnavailable) { showToast(t('hotel.areaUnavailable'), 'warn'); return; }
            if (!res.isOk || res.hotels.length === 0) { showToast(t('hotel.areaNoResults'), 'info'); return; }

            const incoming: IncomingPlaceData[] = res.hotels
                .filter(h => Number.isFinite(h.lat) && Number.isFinite(h.lng))
                .map(h => ({
                    id: h.id, name: h.name, area: h.area, address: h.address,
                    description: h.reason, lat: h.lat!, lng: h.lng!, stars: h.stars,
                    rating: parseFloat(String(h.rating || '8.6')) || 8.6,
                    estimatedNightlyVnd: h.estimatedNightlyVnd, imageUrl: h.imageUrl,
                    propertyType: h.propertyType, amenities: h.amenities,
                    freeCancellation: h.freeCancellation, breakfastIncluded: h.breakfastIncluded,
                    hasPool: h.hasPool, nearBeach: h.nearBeach, hasBidet: h.hasBidet
                }));
            const reconciled = await reconcileAndUpsertPlaces('hotels', destName, incoming);
            if (seq !== this._areaSearchSeq || ctrl?.signal.aborted || !this._plan || this._plan.id !== startPlanId) return;

            const cat = getCachedBilingualCatalog(destName);
            const prevById = new Map(this._hotelCache.getAllCached().map(h => [h.id, h]));
            const reconciledOpts: HotelOption[] = reconciled.outcomes.map(outcome => {
                const rec = outcome.record as BilingualHotelRecord;
                const prev = prevById.get(rec.id);
                const mapped = mapHotelRecordToOption(rec, lang, nights, getReviewsForTarget('hotels', rec.id, cat));
                return {
                    ...prev,
                    ...mapped,
                    imageUrl: prev?.imageUrl || mapped.imageUrl,
                    images: prev?.images?.length ? prev.images : mapped.images,
                    totalEstimatedVnd: mapped.estimatedNightlyVnd * nights * rooms,
                    selected: Boolean(prev?.selected)
                };
            });
            const newlyAdded = reconciledOpts.filter(h => !prevById.has(h.id));
            const isCurrent = () => seq === this._areaSearchSeq && !ctrl?.signal.aborted && this._plan?.id === startPlanId;

            if (newlyAdded.length === 0) {
                this._hotelCache.upsertHotels(reconciledOpts, bounds);
                showToast(t('hotel.areaNoResults'), 'info');
                return;
            }
            const totalAdded = await appendItemsProgressively({
                items: newlyAdded,
                chunkSize: 4,
                isCurrent,
                onChunk: (chunk, appendedCount) => {
                    const isLast = appendedCount >= newlyAdded.length;
                    this._hotelCache.upsertHotels(chunk, isLast ? bounds : undefined);
                    this.persistPlan({ ...this._plan!, updatedAt: new Date().toISOString(), hotels: this._hotelCache.getAllCached() });
                    this.renderView(undefined, false, 'active');
                }
            });
            if (!isCurrent() || totalAdded === 0) return;
            if (this._hotelMapView) this._hotelMapView = { ...this._hotelMapView, isAreaDirty: false };
            const regionCount = this._hotelCache.getHotelsInActiveBounds().length;
            showToast(`${t(res.isFallback ? 'hotel.areaFallbackLoaded' : 'hotel.areaLoaded')} (${regionCount})`, res.isFallback ? 'info' : 'success');
            void enrichAreaItemsSequentially({
                view: this, startPlanId, seq, kind: 'hotel', items: newlyAdded,
                destination: destName, osmTagsById: res.osmTagsByHotelId || {}, signal: ctrl?.signal
            }).catch(() => undefined);
        } finally {
            if (seq === this._areaSearchSeq) {
                this.querySelector<HotelMapElement>('#el-hotel-map')?.setAreaSearching(false);
            }
        }
    }

    async searchPlacesInMapBounds(
        this: ItineraryViewElement,
        bounds: MapBounds,
        category: 'food' | 'play'
    ): Promise<void> {
        if (!this._plan) return;
        const startPlanId = this._plan.id;
        const seq = ++this._areaSearchSeq;
        this._areaSearchCtrl?.abort();
        const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        this._areaSearchCtrl = ctrl;
        const mapEl = this.querySelector<TripMapElement>('#el-trip-map');
        if (mapEl) {
            const vp = mapEl.getViewportState();
            if (vp.lat !== 0 || vp.lng !== 0) this._tripMapView = vp;
        }
        mapEl?.setAreaSearching(true);
        const destName = this._plan.request.destination;
        const lang = currentLang();
        try {
            const res = await fetchPlacesInBounds(bounds, destName, category, lang, ctrl?.signal);
            if (seq !== this._areaSearchSeq || res.isAborted || !this._plan || this._plan.id !== startPlanId) return;
            if (res.isTooWide) { showToast(t('hotel.areaZoomWide'), 'warn'); return; }
            if (!res.isOk || res.places.length === 0) { showToast(t('map.areaNoResults'), 'info'); return; }

            const domain = category === 'food' ? 'dining' : 'attractions';
            const incoming: IncomingPlaceData[] = res.places.map(p => ({
                id: p.id, name: p.name, area: p.area, address: p.address, description: p.highlight,
                lat: p.lat, lng: p.lng, priceVnd: p.priceVnd, openHours: p.openHours,
                durationMin: p.durationMin, imageUrl: p.imageUrl
            }));
            const reconciled = await reconcileAndUpsertPlaces(domain, destName, incoming);
            if (seq !== this._areaSearchSeq || ctrl?.signal.aborted || !this._plan || this._plan.id !== startPlanId) return;

            const prevPlaces = this.getPlaces();
            const prevById = new Map(prevPlaces.map(p => [p.id, p]));
            const mapped = reconciled.outcomes.map(outcome => (
                category === 'food'
                    ? mapDiningRecordToPlace(outcome.record as BilingualDiningRecord, lang)
                    : mapAttractionRecordToPlace(outcome.record as BilingualAttractionRecord, lang)
            ));
            const newlyAdded: TripPlace[] = mapped.filter(p => !prevById.has(p.id));
            const isCurrent = () => seq === this._areaSearchSeq && !ctrl?.signal.aborted && this._plan?.id === startPlanId;
            if (newlyAdded.length === 0) {
                showToast(t('map.areaNoResults'), 'info');
                return;
            }
            const totalAdded = await appendItemsProgressively({
                items: newlyAdded,
                chunkSize: 4,
                isCurrent,
                onChunk: chunk => {
                    const currentPlaces = this.getPlaces();
                    const curIds = new Set(currentPlaces.map(p => p.id));
                    const uniqueChunk = chunk.filter(p => !curIds.has(p.id));
                    if (uniqueChunk.length === 0) return;
                    const cappedPlaces = enforceCategoryFifoCap(currentPlaces, uniqueChunk, category, MAX_CANDIDATE_ITEMS);
                    if (this._activeBoundsBySurface) this._activeBoundsBySurface[category] = { ...bounds };
                    if (this._activeAreaBySurface) this._activeAreaBySurface[category] = '';
                    this.persistPlan({ ...this._plan!, updatedAt: new Date().toISOString(), places: cappedPlaces });
                    this.renderView(undefined, false, 'active');
                }
            });
            if (!isCurrent() || totalAdded === 0) return;
            const toastKey = category === 'food' ? 'map.areaFoodLoaded' : 'map.areaPlayLoaded';
            showToast(`${t(toastKey)} (+${totalAdded})`, res.isFallback ? 'info' : 'success');
            void enrichAreaItemsSequentially({
                view: this, startPlanId, seq, kind: 'place', items: newlyAdded,
                destination: destName, osmTagsById: res.osmTagsByPlaceId, signal: ctrl?.signal
            }).catch(() => undefined);
        } finally {
            if (seq === this._areaSearchSeq) {
                this.querySelector<TripMapElement>('#el-trip-map')?.setAreaSearching(false);
            }
        }
    }

    async enrichPlaceAddress(this: ItineraryViewElement, placeId: string): Promise<void> {
        return enrichPlaceAddressForView(this, placeId);
    }

    async enrichHotelAddress(this: ItineraryViewElement, hotelId: string): Promise<void> {
        return enrichHotelAddressForView(this, hotelId);
    }

    async refreshWeather(this: ItineraryViewElement, shouldNotify: boolean): Promise<void> {
        if (!this._plan) return;
        const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
        if (isOffline) {
            if (shouldNotify) showToast(t('wx.offlineNote'), 'info');
            return;
        }
        const targetId = this._plan.id;
        this._isWeatherLoading = true;
        if (shouldNotify) this.renderView('#btn-refresh-weather');
        try {
            const rawWeather = await fetchTripWeatherApi(this._plan.request, currentLang(), { isForceRefresh: shouldNotify });
            if (!this._plan || this._plan.id !== targetId) return;
            const origCity = findCityEntry(this._plan.request.origin || '');
            const destCity = findCityEntry(this._plan.request.destination || '');
            const { weather } = ensureVariedTripWeather(rawWeather, {
                origin: this._plan.request.origin || '', destination: this._plan.request.destination || '',
                departDate: this._plan.request.departDate || '', returnDate: this._plan.request.returnDate || '',
                destLat: destCity?.lat ?? 16.05, originLat: origCity?.lat ?? 10.82, lang: currentLang()
            });
            this.persistPlan({ ...this._plan, updatedAt: new Date().toISOString(), weather });
            if (shouldNotify) showToast(t('wx.updatedToast'), 'success');
        } catch {
            if (shouldNotify) showToast(t('wx.offlineNote'), 'warn');
        } finally {
            this._isWeatherLoading = false;
            if (this._plan && this._plan.id === targetId) this.renderView(shouldNotify ? '#btn-refresh-weather' : undefined);
        }
    }
}
