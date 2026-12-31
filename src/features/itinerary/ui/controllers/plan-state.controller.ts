import { currentLang } from '../../../../core';
import type { DayRoutePref, HotelOption, TripPlace, TripPlan } from '../../../../core';
import { ensureVariedTripWeather } from '../../domain/weather-simulation.helper';
import { buildItineraryFromRoutes, optimizeTripRoutes } from '../../domain/route-optimizer';
import { DEFAULT_TRAIN_FILTER, ensurePlanTrains } from '../../../transport';
import { findCityEntry } from '../../../trip-form';
import { TripMapElement } from '../../../map';
import { HotelMapElement } from '../../../hotel';
import { localizePlanFromCatalog, syncDynamicBilingualCatalog } from '../../../../services/bilingual-catalog.service';
import { toDestinationKey } from '../../../../services/bilingual-store.service';
import { enrichMissingPlanImages } from './place-image-sync.controller';
import { closeMobileMapSheet } from '../bindings/bind-split-drawer.helper';
import { markTabsDirty, resetKeepAliveState, syncShellChrome, resolveEffectiveTab } from './keep-alive.helper';
import {
    buildInitialFlightFilter,
    buildInitialHotelFilter,
    buildInitialInlineCalendar,
    ensureReturnAirportPlace,
    resolvePlanDestinationCoords,
    sanitizePlanCoordsForCity
} from './plan-state.helper';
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
        this._tripMapView = null; this._timelineMapView = null;
        this._activePhotoByHotel = {};
        this._isAddPlaceOpen = false; this._editingPlaceId = null; this._isEditingTripBar = false;
        this._detailDrawerTarget = null; this._placeMinRating = 0;
        this._activeAreaBySurface = { hotels: '', food: '', play: '', map: '', days: '' };
        closeMobileMapSheet(this);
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
            if (this._activeTab !== 'days' && this._activeTab !== 'sources') {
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
        if (this._plan) this.renderView('#tp-inline-origin');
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
        if (initialViewMode) {
            this._viewMode = initialViewMode;
            if (initialViewMode === 'timeline') {
                this._isEditingTripBar = false;
                this._isMobileMapMode = false;
            }
        }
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
        this._flightFilter = buildInitialFlightFilter(plan);
        this._inlineCal = buildInitialInlineCalendar(plan.request.departDate);
        this._hotelFilter = buildInitialHotelFilter(plan);
        this.recomputeRoutes();
        this._plan = this.recalcFlightHotelBudget(this._plan);
        resetKeepAliveState(this);
        this.renderView();
        if (this._plan) {
            const startPlanId = this._plan.id;
            void syncDynamicBilingualCatalog(this._plan).then(cat => {
                if (!this._plan || this._plan.id !== startPlanId) return;
                this._plan = localizePlanFromCatalog(this._plan, currentLang(), cat);
                syncShellChrome(this, resolveEffectiveTab(this));
            }).catch(() => undefined);
        }
        if (!plan.weather) void this.refreshWeather(false);
        void enrichMissingPlanImages(this, this._activeCategory === 'selected' || this._activeCategory === 'unassigned' ? 'all' : this._activeCategory);
    }

    resolveDestinationCoords(this: ItineraryViewElement): { key: string; city: string; lat: number; lng: number } {
        return resolvePlanDestinationCoords(this._plan, this.getPlaces());
    }

    invalidateVisibleMaps(this: ItineraryViewElement): void {
        requestAnimationFrame(() => {
            (['#el-hotel-map', '#el-trip-map', '#el-timeline-map', '#el-train-route-map'] as const)
                .forEach(sel => (this.querySelector<HotelMapElement | TripMapElement>(sel))?.invalidateSize());
        });
    }

    sanitizePlanCoordsForCity(this: ItineraryViewElement, plan: TripPlan): TripPlan {
        return sanitizePlanCoordsForCity(plan);
    }

    ensureReturnAirportPlace(this: ItineraryViewElement, plan: TripPlan): TripPlan {
        return ensureReturnAirportPlace(plan);
    }

    getPlaces(this: ItineraryViewElement): TripPlace[] {
        return Array.isArray(this._plan?.places) ? this._plan.places : [];
    }

    recomputeRoutes(this: ItineraryViewElement): void {
        if (!this._plan) { this._routes = []; return; }
        const places = this.getPlaces();
        if (places.length === 0) { this._routes = []; return; }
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
