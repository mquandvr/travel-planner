import { importWithChunkRecovery } from '../../../../common';
import { currentLang, t } from '../../../../core';
import type { BilingualHotelRecord, HotelOption } from '../../../../core';
import { fetchTripWeatherApi } from '../../infrastructure/weather.api';
import { fetchHotelsInBounds, type MapBounds } from '../../infrastructure/osm-places.api';
import { ensureVariedTripWeather } from '../../domain/weather-simulation.helper';
import { findCityEntry } from '../../../trip-form';
import { HotelMapElement } from '../../../hotel';
import { showToast } from '../../../notifications';
import {
    getCachedBilingualCatalog,
    getReviewsForTarget,
    mapHotelRecordToOption
} from '../../../../services/bilingual-catalog.service';
import { reconcileAndUpsertPlaces, type IncomingPlaceData } from '../../../../services/place-reconcile.service';
import type { ItineraryViewElement } from '../itinerary-view.element';
import { enrichHotelAddressForView, enrichPlaceAddressForView } from './address-enrichment.helper';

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
                    lat: vp.lat,
                    lng: vp.lng,
                    zoom: vp.zoom,
                    isAreaDirty: false
                };
            }
        }
        this._hotelCache.setActiveBounds(bounds);
        if (this._hotelCache.isRegionCached(bounds)) {
            this._hotelPage = 1;
            mapEl?.setAreaSearching(false);
            this.renderView();
            showToast(`${t('hotel.areaCacheHit')} (${this._hotelCache.getHotelsInActiveBounds().length})`, 'info');
            return;
        }
        mapEl?.setAreaSearching(true);
        this._isHotelsLoading = true;
        this.renderView('#btn-search-hotels');
        const nights = Math.max(1, (this._plan.request.days || 2) - 1);
        const rooms = Math.max(1, Number(this._plan.request.hotelRooms || 1));
        try {
            const res = await fetchHotelsInBounds(bounds, this._plan.request.destination, nights, rooms, currentLang(), ctrl?.signal);
            if (seq !== this._areaSearchSeq || res.isAborted) return;
            if (!this._plan || this._plan.id !== startPlanId) return;
            if (res.isTooWide) { showToast(t('hotel.areaZoomWide'), 'warn'); return; }
            if (res.isUnavailable) { showToast(t('hotel.areaUnavailable'), 'warn'); return; }
            if (!res.isOk || res.hotels.length === 0) { showToast(t('hotel.areaNoResults'), 'info'); return; }
            let areaHotels = res.hotels;
            try {
                const { enrichHotelsWithWikimediaImages } = await importWithChunkRecovery(
                    'hotel-wikimedia-image.helper',
                    () => import('../../../hotel/infrastructure/hotel-wikimedia-image.helper')
                );
                areaHotels = await enrichHotelsWithWikimediaImages(
                    areaHotels,
                    this._plan.request.destination,
                    res.osmTagsByHotelId || {},
                    { signal: ctrl?.signal },
                    8
                );
            } catch {
                // Keep existing hotel photos on error.
            }
            if (seq !== this._areaSearchSeq || !this._plan || this._plan.id !== startPlanId) return;
            const incoming: IncomingPlaceData[] = areaHotels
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
            const destName = this._plan.request.destination;
            const reconciled = await reconcileAndUpsertPlaces('hotels', destName, incoming);
            if (!this._plan || this._plan.id !== startPlanId) return;
            const cat = getCachedBilingualCatalog(destName);
            const lang = currentLang();
            const prevById = new Map(this._hotelCache.getAllCached().map(h => [h.id, h]));
            const reconciledOpts: HotelOption[] = reconciled.outcomes.map(outcome => {
                const rec = outcome.record as BilingualHotelRecord;
                const prev = prevById.get(rec.id);
                const mapped = mapHotelRecordToOption(rec, lang, nights, getReviewsForTarget('hotels', rec.id, cat));
                return {
                    ...prev,
                    ...mapped,
                    totalEstimatedVnd: mapped.estimatedNightlyVnd * nights * rooms,
                    selected: Boolean(prev?.selected)
                };
            });
            this._hotelCache.upsertHotels(reconciledOpts, bounds);
            const allCached = this._hotelCache.getAllCached();
            this._hotelPage = 1;
            this.persistPlan({ ...this._plan, updatedAt: new Date().toISOString(), hotels: allCached });
            if (this._hotelMapView) {
                this._hotelMapView = { ...this._hotelMapView, isAreaDirty: false };
            }
            const regionCount = this._hotelCache.getHotelsInActiveBounds().length;
            const noteKey = res.isFallback ? 'hotel.areaFallbackLoaded' : 'hotel.areaLoaded';
            showToast(`${t(noteKey)} (${regionCount})`, res.isFallback ? 'info' : 'success');
        } finally {
            if (seq === this._areaSearchSeq) {
                this._isHotelsLoading = false;
                this.querySelector<HotelMapElement>('#el-hotel-map')?.setAreaSearching(false);
                if (this._plan && this._plan.id === startPlanId) this.renderView();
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
                origin: this._plan.request.origin || '',
                destination: this._plan.request.destination || '',
                departDate: this._plan.request.departDate || '',
                returnDate: this._plan.request.returnDate || '',
                destLat: destCity?.lat ?? 16.05,
                originLat: origCity?.lat ?? 10.82,
                lang: currentLang()
            });
            this.persistPlan({ ...this._plan, updatedAt: new Date().toISOString(), weather });
            if (shouldNotify) showToast(t('wx.updatedToast'), 'success');
        } catch {
            if (shouldNotify) showToast(t('wx.offlineNote'), 'warn');
        } finally {
            this._isWeatherLoading = false;
            if (this._plan && this._plan.id === targetId) {
                this.renderView(shouldNotify ? '#btn-refresh-weather' : undefined);
            }
        }
    }
}
