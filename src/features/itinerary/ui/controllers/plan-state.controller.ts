import { currentLang } from '../../../../core';
import type { DayRoutePref, HotelOption, TripPlace, TripPlan } from '../../../../core';
import { ensureVariedTripWeather } from '../../domain/weather-simulation.helper';
import { buildItineraryFromRoutes, optimizeTripRoutes } from '../../domain/route-optimizer';
import { DEFAULT_TRAIN_FILTER, ensurePlanTrains, type FlightTimeFilter } from '../../../transport';
import { findCityEntry } from '../../../trip-form';
import {
    type HotelBedFilter,
    type HotelPropTypeFilter,
    type HotelRatingFilter,
    type HotelStarFilter
} from '../../../hotel';
import { TripMapElement } from '../../../map';
import { HotelMapElement } from '../../../hotel';
import { localizePlanFromCatalog, syncDynamicBilingualCatalog } from '../../../../services/bilingual-catalog.service';
import { toDestinationKey } from '../../../../services/bilingual-store.service';
import { haversineKm } from '../../../../services/place-reconcile.service';
import { enrichMissingPlanImages } from './place-image-sync.controller';
import { markTabsDirty, resetKeepAliveState } from './keep-alive.helper';
import type { ItineraryViewElement, TabKey } from '../itinerary-view.element';

export class PlanStateMethods {
    abortPendingSearches(this: ItineraryViewElement): void {
        if (this._onlineSearchTimer) { window.clearTimeout(this._onlineSearchTimer); this._onlineSearchTimer = null; }
        this._onlineSearchSeq++; this._onlineSearchCtrl?.abort(); this._onlineSearchCtrl = null;
        this._areaSearchSeq++; this._areaSearchCtrl?.abort(); this._areaSearchCtrl = null;
        this._flightReloadCtrl?.abort(); this._flightReloadCtrl = null;
        this._hotelReloadCtrl?.abort(); this._hotelReloadCtrl = null;
        this._notebookHydrateCtrl?.abort(); this._notebookHydrateCtrl = null;
    }

    hasPlan(this: ItineraryViewElement): boolean { return Boolean(this._plan); }

    getPlan(this: ItineraryViewElement): TripPlan | null { return this._plan; }

    getPlanId(this: ItineraryViewElement): string | null { return this._plan?.id || null; }

    resetTransientUiState(this: ItineraryViewElement): void {
        this._activeDay = 0; this._mapDay = 0;
        this._activeCategory = 'all'; this._foodSubFilter = 'all'; this._playSubFilter = 'all';
        this._placeHoursFilter = 'all'; this._placeSearch = '';
        this._isNotebookOpen = false; this._isNotebookHydrating = false; this._notebookJsonText = '';
        this._notebookValidation = null; this._notebookProgress = null; this._isNotebookSampleVisible = false;
        this._activeFlightLeg = 'outbound'; this._activeTransportMode = 'flight';
        this._expandedFlightId = null; this._focusedTrainId = null;
        this._trainFilter = { ...DEFAULT_TRAIN_FILTER };
        this._flightPage = 1; this._isFlightsLoading = false;
        this._hotelPage = 1; this._isHotelsLoading = false; this._isWeatherLoading = false;
        this._focusedPlaceId = null; this._tlFocusedPlaceId = null; this._focusedHotelId = null;
        this._tripMapView = null;
        this._activePhotoByHotel = {}; this._galleryHotelId = null; this._galleryIdx = 0;
        this._isAddPlaceOpen = false; this._editingPlaceId = null; this._isEditingTripBar = false;
        this._tlMobilePane = 'schedule'; this._collapsedFilterTabs?.clear();
    }

    clearPlan(this: ItineraryViewElement): void {
        this.abortPendingSearches();
        if (this._hotelLazyObserver) {
            this._hotelLazyObserver.disconnect();
            this._hotelLazyObserver = null;
        }
        this._plan = null;
        this._routes = [];
        this.resetTransientUiState();
        this._flightFilter = { sort: 'best', stops: 'all', airlines: [], timeWindow: 'all', hasCheckedBag: false, flightNotes: '' };
        this._hotelFilter = { star: 'all', propType: 'all', quick: 'all', quickToggles: [], extraPerks: [], budgetPreset: 'all', minRating: 'all', bedType: 'any', rooms: 1, sort: 'recommended' };
        this._hotelCache.resetForDestination('', []);
        this._hotelMapView = null;
        this._hotelDestKey = '';
        this._isMobileMapMode = false;
        this._activeTab = 'flights';
        resetKeepAliveState(this);
        this.renderView(undefined, true);
    }

    setViewMode(this: ItineraryViewElement, mode: 'workspace' | 'timeline'): void {
        const hasChanged = this._viewMode !== mode;
        this._viewMode = mode;
        if (mode === 'timeline') {
            if (this._activeTab !== 'days' && this._activeTab !== 'budget' && this._activeTab !== 'sources') {
                this._activeTab = 'days';
            }
            this._isEditingTripBar = false;
            this._isMobileMapMode = false;
        } else if (this._activeTab === 'days' || this._activeTab === 'budget') {
            this._activeTab = 'flights';
        }
        if (hasChanged || !this._plan) {
            this.renderView(undefined, true, 'none');
        }
    }

    openTripEditor(this: ItineraryViewElement): void {
        this._viewMode = 'workspace';
        if (this._activeTab === 'days') this._activeTab = 'flights';
        this._isEditingTripBar = true;
        if (this._plan) {
            this.renderView('#tp-inline-origin');
        }
    }

    syncSavedPlanMeta(this: ItineraryViewElement, plan: TripPlan): void {
        if (!this._plan) return;
        this._plan = {
            ...this._plan,
            id: plan.id,
            createdAt: plan.createdAt,
            updatedAt: plan.updatedAt || new Date().toISOString()
        };
    }

    setPlan(this: ItineraryViewElement, plan: TripPlan, initialViewMode?: 'workspace' | 'timeline'): void {
        if (initialViewMode) { this._viewMode = initialViewMode; if (initialViewMode === 'timeline') { this._isEditingTripBar = false; this._isMobileMapMode = false; } }
        this.abortPendingSearches();
        const origCity = findCityEntry(plan.request.origin || '');
        const destCity = findCityEntry(plan.request.destination || '');
        const wxCheck = ensureVariedTripWeather(plan.weather, {
            origin: plan.request.origin || '',
            destination: plan.request.destination || '',
            departDate: plan.request.departDate || '',
            returnDate: plan.request.returnDate || '',
            destLat: destCity?.lat ?? 16.05,
            originLat: origCity?.lat ?? 10.82,
            lang: currentLang()
        });
        const prepared = wxCheck.hasChanged ? { ...plan, weather: wxCheck.weather } : plan;
        this._plan = ensurePlanTrains(this.sanitizePlanCoordsForCity(this.ensureReturnAirportPlace(prepared)), currentLang());
        const destKey = toDestinationKey(this._plan.request.destination || 'da-nang');
        this._hotelDestKey = destKey;
        this._hotelCache.resetForDestination(destKey, this._plan.hotels || []);
        this._hotelMapView = null;
        this.resetTransientUiState();
        this._activeTab = this._viewMode === 'timeline' ? 'days' : 'flights';
        this._flightFilter = {
            sort: 'best',
            stops: plan.request.directOnly ? 'direct' : 'all',
            airlines: [],
            timeWindow: (plan.request.flightTime && plan.request.flightTime !== 'any' ? plan.request.flightTime : 'all') as FlightTimeFilter,
            cabin: plan.request.flightCabin || '',
            hasCheckedBag: false,
            flightNotes: plan.request.flightNotes || ''
        };
        const dt = new Date(`${plan.request.departDate}T00:00:00`);
        const ref = Number.isNaN(dt.getTime()) ? new Date() : dt;
        this._inlineCal = { isOpen: false, picking: 'depart', viewYear: ref.getFullYear(), viewMonth: ref.getMonth() };
        const rawStar = String(plan.request.hotelStars || 'all').replace(/★/g, '').trim();
        const normalizedStar: HotelStarFilter = (rawStar === '3' || rawStar === '4' || rawStar === '5') ? rawStar : 'all';
        const rawProp = String(plan.request.hotelPropertyType || 'all').toLowerCase();
        const normalizedProp: HotelPropTypeFilter = (rawProp === 'hotel' || rawProp === 'resort' || rawProp === 'hotels') ? 'hotels'
            : ((rawProp === 'apartment' || rawProp === 'homes') ? 'homes' : (rawProp === 'hostels' ? 'hostels' : 'all'));
        const quickSet = new Set<string>();
        const extraSet = new Set<string>();
        for (const p of plan.request.hotelPerks || []) {
            const mapped = p === 'free_cancel' ? 'freeCancel' : (p === 'near_beach' ? 'beach' : p);
            if (['freeCancel', 'breakfast', 'bidet', 'beach', 'pool'].includes(mapped)) quickSet.add(mapped);
            else extraSet.add(mapped);
        }
        const rawMinRating = String(plan.request.hotelMinRating || 'all');
        const minRating: HotelRatingFilter = (rawMinRating === '8.0' || rawMinRating === '8.5' || rawMinRating === '9.0') ? rawMinRating : 'all';
        const rawBed = String(plan.request.hotelBedType || 'any');
        const bedType: HotelBedFilter = (rawBed === 'king' || rawBed === 'king_twin') ? 'king_twin'
            : (rawBed === 'twin' ? 'twin' : (rawBed === 'double' ? 'double' : 'any'));
        this._hotelFilter = {
            star: normalizedStar, propType: normalizedProp, quick: 'all',
            quickToggles: [...quickSet], extraPerks: [...extraSet],
            budgetPreset: 'all', minPriceM: '', maxPriceM: '', minRating, bedType,
            rooms: Math.max(1, Number(plan.request.hotelRooms || 1)),
            extraNotes: plan.request.hotelAmenities || '', sort: 'recommended'
        };
        this.recomputeRoutes();
        this._plan = this.recalcFlightHotelBudget(this._plan);
        resetKeepAliveState(this);
        this.renderView();
        if (this._plan) {
            const startPlanId = this._plan.id;
            void syncDynamicBilingualCatalog(this._plan).then(cat => {
                if (!this._plan || this._plan.id !== startPlanId) return;
                this._plan = localizePlanFromCatalog(this._plan, currentLang(), cat);
            }).catch(() => undefined);
        }
        if (!plan.weather) {
            void this.refreshWeather(false);
        }
        void enrichMissingPlanImages(this, this._activeCategory === 'selected' ? 'all' : this._activeCategory);
    }

    resolveDestinationCoords(this: ItineraryViewElement): { key: string; city: string; lat: number; lng: number } {
        const dest = this._plan?.request.destination || '';
        const key = toDestinationKey(dest || 'da-nang');
        const citySeed = findCityEntry(dest);
        if (citySeed) return { key, city: dest, lat: citySeed.lat, lng: citySeed.lng };
        const ht = this._plan?.hotels.find(h => Number.isFinite(h.lat) && Number.isFinite(h.lng));
        if (ht) return { key, city: dest, lat: ht.lat!, lng: ht.lng! };
        const pl = this.getPlaces().find(p => Number.isFinite(p.lat) && Number.isFinite(p.lng));
        if (pl) return { key, city: dest, lat: pl.lat, lng: pl.lng };
        return { key, city: dest, lat: 16.0544, lng: 108.2222 };
    }

    invalidateVisibleMaps(this: ItineraryViewElement): void {
        requestAnimationFrame(() => {
            (['#el-hotel-map', '#el-trip-map', '#el-timeline-map', '#el-train-route-map'] as const)
                .forEach(sel => (this.querySelector<HotelMapElement | TripMapElement>(sel))?.invalidateSize());
        });
    }

    sanitizePlanCoordsForCity(this: ItineraryViewElement, plan: TripPlan): TripPlan {
        const destSeed = findCityEntry(plan.request.destination || '');
        if (!destSeed) return plan;
        const staleLat = 16.0544;
        const staleLng = 108.2222;
        if (haversineKm(destSeed.lat, destSeed.lng, staleLat, staleLng) <= 150) return plan;
        const places = Array.isArray(plan.places) ? plan.places : [];
        let hasChanged = false;
        const nextPlaces = places.map(p => {
            if (!Number.isFinite(p.lat) || !Number.isFinite(p.lng)) return p;
            if (haversineKm(p.lat, p.lng, staleLat, staleLng) < 35) {
                hasChanged = true;
                const dLat = Math.max(-0.04, Math.min(0.04, p.lat - 16.05));
                const dLng = Math.max(-0.04, Math.min(0.04, p.lng - 108.22));
                return {
                    ...p,
                    lat: Math.round((destSeed.lat + dLat) * 10000) / 10000,
                    lng: Math.round((destSeed.lng + dLng) * 10000) / 10000
                };
            }
            return p;
        });
        if (!hasChanged) return plan;
        const byId = new Map(nextPlaces.map(p => [p.id, p]));
        const nextItin = (plan.itinerary || []).map(day => ({
            ...day,
            blocks: (day.blocks || []).map(b => {
                const match = b.placeId ? byId.get(b.placeId) : undefined;
                return match ? { ...b, lat: match.lat, lng: match.lng } : b;
            })
        }));
        return { ...plan, places: nextPlaces, itinerary: nextItin };
    }

    ensureReturnAirportPlace(this: ItineraryViewElement, plan: TripPlan): TripPlan {
        const days = Math.max(1, plan.request.days || 1);
        const places = Array.isArray(plan.places) ? plan.places : [];
        if (days < 2 || places.length === 0) return plan;
        const arriveAirport = places.find(p => p.category === 'airport');
        if (!arriveAirport || Array.isArray(arriveAirport.days)) return plan;
        const nextPlaces = places.map(p => (p.id === arriveAirport.id
            ? { ...p, selected: true, day: days, days: [days] }
            : p));
        return { ...plan, places: nextPlaces };
    }

    getPlaces(this: ItineraryViewElement): TripPlace[] {
        return Array.isArray(this._plan?.places) ? this._plan.places : [];
    }

    recomputeRoutes(this: ItineraryViewElement): void {
        if (!this._plan) {
            this._routes = [];
            return;
        }
        const places = this.getPlaces();
        if (places.length === 0) {
            this._routes = [];
            return;
        }
        const res = optimizeTripRoutes(places, this._plan.request.days, this._plan.dayRoutePrefs || {});
        this._routes = res.routes;
    }

    syncPlacesAndItinerary(
        this: ItineraryViewElement,
        nextPlaces: TripPlace[],
        nextDayPrefs?: Record<number, DayRoutePref>,
        nextHotels?: HotelOption[]
    ): void {
        if (!this._plan) return;
        const dayPrefs = nextDayPrefs ?? this._plan.dayRoutePrefs ?? {};
        const { routes, updatedPlaces } = optimizeTripRoutes(nextPlaces, this._plan.request.days, dayPrefs);
        this._routes = routes;
        const nextItinerary = buildItineraryFromRoutes(this._plan, routes, currentLang());
        this.persistPlan(this.recalcFlightHotelBudget({
            ...this._plan,
            updatedAt: new Date().toISOString(),
            places: updatedPlaces,
            dayRoutePrefs: dayPrefs,
            hotels: nextHotels ?? this._plan.hotels,
            itinerary: nextItinerary
        }));
    }

    persistPlan(
        this: ItineraryViewElement,
        updated: TripPlan,
        dirtyScope: 'all' | 'active' | 'none' | TabKey[] = 'all'
    ): void {
        this._plan = updated;
        if (dirtyScope !== 'none') markTabsDirty(this, dirtyScope);
        this.dispatchEvent(new CustomEvent('tp:update-plan', { bubbles: true, detail: updated }));
    }
}
