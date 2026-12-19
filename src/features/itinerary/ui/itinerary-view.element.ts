import { CoreElement, currentLang, defineElement, escapeHtml, formatDateDdMmYyyy, t } from '../../../core';
import type { DayRoutePref, HotelOption, OptimizedDayRoute, PlaceCategory, TripPlace, TripPlan } from '../../../core';
import { exportPlanToMarkdown, formatVnd } from '../domain/itinerary-export';
import { buildGoogleSheetsTsv, buildGoogleSheetXlsx } from '../domain/google-sheet-export';
import { serializeSingleTripExport } from '../../trip-history/domain/data-transfer';
import { fetchTripWeatherApi } from '../infrastructure/weather.api';
import { fetchHotelsInBounds, searchPlacesInCity, type MapBounds } from '../infrastructure/osm-places.api';
import { ensureVariedTripWeather } from '../domain/weather-sim.helper';
import { buildItineraryFromRoutes, getPlaceDays, optimizeTripRoutes } from '../domain/route-optimizer';
import { createCustomHotelOption, createCustomPlace, validateCustomPlace, type CustomPlaceInput } from '../domain/custom-place.helper';
import { renderAddPlaceDialog } from './add-place-dialog.renderer';
import { renderBudgetTab, renderDaysTab, renderFlightsStep, renderHotelsStep, renderSourcesTab } from './itinerary-tabs.renderer';
import {
    type FlightFilterState,
    type FlightLegTab,
    type FlightSortMode,
    type FlightStopsFilter,
    type FlightTimeFilter,
    type PriceDisplayMode
} from './itinerary-flights.renderer';
import {
    applyCalendarPreset,
    renderCalendarPopover,
    type CalendarViewState
} from '../../trip-form/ui/date-range-picker';
import {
    bindCityComboboxes,
    renderCityCombobox
} from '../../trip-form/ui/city-combobox';
import { findCityEntry, resolveValidCity } from '../../trip-form/domain/city-catalog';
import {
    addDaysToIso,
    calcDaysBetween,
    formatDisplayDate,
    parseDisplayDate
} from '../../trip-form/domain/trip-form.validator';
import {
    filterAndSortHotels,
    HOTELS_PER_PAGE,
    renderHotelGalleryDialog,
    type HotelBedFilter,
    type HotelBudgetPreset,
    type HotelFilterState,
    type HotelPropTypeFilter,
    type HotelRatingFilter,
    type HotelSortKey,
    type HotelStarFilter
} from './itinerary-hotels.renderer';
import { renderMapPlannerTab, type PlaceFilter } from './itinerary-map-tab.renderer';
import { TripMapElement } from './trip-map.element';
import { HotelMapElement } from './hotel-map.element';
import { showToast } from '../../notifications/toast.element';
import { hapticTap, runViewTransition } from '../../../services/ux.service';
import { enhanceCustomSelects } from '../../../components/app-select';
import { syncGliders } from '../../../core/ui/glider.helper';

type TabKey = 'flights' | 'hotels' | 'days' | 'map' | 'budget' | 'sources';

export class ItineraryViewElement extends CoreElement {
    private _plan: TripPlan | null = null;
    private _activeTab: TabKey = 'flights';
    private _activeDay = 0;
    private _mapDay = 0;
    private _activeCategory: PlaceFilter = 'all';
    private _placeSearch = '';
    private _focusedPlaceId: string | null = null;
    private _routes: OptimizedDayRoute[] = [];
    private _activeFlightLeg: FlightLegTab = 'outbound';
    private _flightFilter: FlightFilterState = { sort: 'best', stops: 'all', airlines: [], timeWindow: 'all', checkedBag: false, flightNotes: '' };
    private _expandedFlightId: string | null = null;
    private _hotelFilter: HotelFilterState = { star: 'all', propType: 'all', quick: 'all', quickToggles: [], extraPerks: [], budgetPreset: 'all', minRating: 'all', bedType: 'any', rooms: 1, sort: 'recommended' };
    private _flightPage = 1;
    private _flightsLoading = false;
    private _hotelPage = 1;
    private _hotelsLoading = false;
    private _focusedHotelId: string | null = null;
    private _showHotelMap = true;
    private _priceMode: PriceDisplayMode = 'group';
    private _inlineCal: CalendarViewState = { open: false, picking: 'depart', viewYear: new Date().getFullYear(), viewMonth: new Date().getMonth() };
    private _activePhotoByHotel: Record<string, number> = {};
    private _galleryHotelId: string | null = null;
    private _galleryIdx = 0;
    private _addPlaceOpen = false;
    private _editingPlaceId: string | null = null;
    private _hotelLazyObserver: IntersectionObserver | null = null;
    private _weatherLoading = false;
    private _editingTripBar = false;
    private _viewMode: 'workspace' | 'timeline' = 'workspace';
    private _mobileMapMode = false;
    private _tlFocusedPlaceId: string | null = null;
    private _onlineSearchTimer: number | null = null;
    private _onlineSearchSeq = 0;
    private _onlineSearchCtrl: AbortController | null = null;
    private _areaSearchSeq = 0;
    private _areaSearchCtrl: AbortController | null = null;
    private _skipNextHotelMapFit = false;
    private _onDocPopClick: ((e: MouseEvent) => void) | null = null;
    private _onDocPopKey: ((e: KeyboardEvent) => void) | null = null;

    private abortPendingSearches(): void {
        if (this._onlineSearchTimer) {
            window.clearTimeout(this._onlineSearchTimer);
            this._onlineSearchTimer = null;
        }
        this._onlineSearchSeq++;
        this._onlineSearchCtrl?.abort();
        this._onlineSearchCtrl = null;
        this._areaSearchSeq++;
        this._areaSearchCtrl?.abort();
        this._areaSearchCtrl = null;
    }

    public hasPlan(): boolean {
        return Boolean(this._plan);
    }

    public clearPlan(): void {
        this.abortPendingSearches();
        this._plan = null;
        this._routes = [];
        this._focusedPlaceId = null;
        this._tlFocusedPlaceId = null;
        this._focusedHotelId = null;
        this._editingTripBar = false;
        this._mobileMapMode = false;
        this._activeTab = 'flights';
        this.renderView(undefined, true);
    }

    public setViewMode(mode: 'workspace' | 'timeline'): void {
        const changed = this._viewMode !== mode;
        this._viewMode = mode;
        if (mode === 'timeline') {
            if (this._activeTab !== 'days' && this._activeTab !== 'budget' && this._activeTab !== 'sources') {
                this._activeTab = 'days';
            }
            this._editingTripBar = false;
            this._mobileMapMode = false;
        } else if (this._activeTab === 'days') {
            this._activeTab = 'flights';
        }
        if (changed || !this._plan) {
            this.renderView(undefined, true);
        }
    }

    public openTripEditor(): void {
        this._viewMode = 'workspace';
        if (this._activeTab === 'days') this._activeTab = 'flights';
        this._editingTripBar = true;
        if (this._plan) {
            this.renderView('#tp-inline-origin');
        }
    }

    public syncSavedPlanMeta(plan: TripPlan): void {
        if (!this._plan) return;
        this._plan = {
            ...this._plan,
            id: plan.id,
            createdAt: plan.createdAt,
            updatedAt: plan.updatedAt || new Date().toISOString()
        };
    }

    public setPlan(plan: TripPlan): void {
        const origCity = findCityEntry(plan.request.origin || '');
        const destCity = findCityEntry(plan.request.destination || '');
        const wxCheck = ensureVariedTripWeather(
            plan.weather,
            plan.request.origin || '',
            plan.request.destination || '',
            plan.request.departDate || '',
            plan.request.returnDate || '',
            destCity?.lat ?? 16.05,
            origCity?.lat ?? 10.82,
            currentLang()
        );
        const prepared = wxCheck.changed ? { ...plan, weather: wxCheck.weather } : plan;
        this._plan = this.ensureReturnAirportPlace(prepared);
        this._activeTab = plan.mode === 'manual' ? 'map' : (this._viewMode === 'timeline' ? 'days' : 'flights');
        this._activeDay = 0;
        this._mapDay = 0;
        this._activeCategory = 'all';
        this._activeFlightLeg = 'outbound';
        this._flightFilter = {
            sort: 'best',
            stops: plan.request.directOnly ? 'direct' : 'all',
            airlines: [],
            timeWindow: (plan.request.flightTime && plan.request.flightTime !== 'any' ? plan.request.flightTime : 'all') as FlightTimeFilter,
            cabin: plan.request.flightCabin || 'Economy',
            checkedBag: false,
            flightNotes: plan.request.flightNotes || ''
        };
        const dt = new Date(`${plan.request.departDate}T00:00:00`);
        const ref = Number.isNaN(dt.getTime()) ? new Date() : dt;
        this._inlineCal = { open: false, picking: 'depart', viewYear: ref.getFullYear(), viewMonth: ref.getMonth() };
        this._expandedFlightId = null;
        const rawStar = String(plan.request.hotelStars || 'all').replace(/★/g, '').trim();
        const normalizedStar: HotelStarFilter = (rawStar === '3' || rawStar === '4' || rawStar === '5') ? rawStar : 'all';
        const rawProp = String(plan.request.hotelPropertyType || 'all').toLowerCase();
        const normalizedProp: HotelPropTypeFilter = rawProp === 'hotel' || rawProp === 'resort' || rawProp === 'hotels'
            ? 'hotels'
            : (rawProp === 'apartment' || rawProp === 'homes' ? 'homes' : (rawProp === 'hostels' ? 'hostels' : 'all'));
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
        const bedType: HotelBedFilter = rawBed === 'king' || rawBed === 'king_twin' ? 'king_twin' : (rawBed === 'twin' ? 'twin' : (rawBed === 'double' ? 'double' : 'any'));
        this._hotelFilter = {
            star: normalizedStar,
            propType: normalizedProp,
            quick: 'all',
            quickToggles: [...quickSet],
            extraPerks: [...extraSet],
            budgetPreset: 'all',
            minPriceM: '',
            maxPriceM: '',
            minRating,
            bedType,
            rooms: Math.max(1, Number(plan.request.hotelRooms || 1)),
            extraNotes: plan.request.hotelAmenities || '',
            sort: 'recommended'
        };
        this._flightPage = 1;
        this._flightsLoading = false;
        this._hotelPage = 1;
        this._hotelsLoading = false;
        this._focusedHotelId = null;
        this._focusedPlaceId = null;
        this._addPlaceOpen = false;
        this._editingPlaceId = null;
        this._editingTripBar = false;
        this.recomputeRoutes();
        this.renderView();
        if (!plan.weather) {
            void this.refreshWeather(false);
        }
    }

    private async reloadFlights(): Promise<void> {
        if (!this._plan || this._flightsLoading) return;
        const req = this._plan.request;
        this._flightsLoading = true;
        this.renderView('#btn-reload-flights');
        try {
            const qs = new URLSearchParams({
                origin: req.origin,
                destination: req.destination,
                departDate: req.departDate,
                returnDate: req.returnDate,
                adults: String(req.adults || 2),
                children: String(req.children || 0),
                cabin: req.flightCabin || 'Economy',
                directOnly: String(Boolean(req.directOnly)),
                lang: currentLang(),
                refresh: '1'
            });
            const res = await fetch(`/api/flights?${qs.toString()}`);
            const data = await res.json() as { ok?: boolean; flights?: TripPlan['flights']; returnFlights?: TripPlan['returnFlights'] };
            if (!res.ok || !data?.ok || !Array.isArray(data.flights) || data.flights.length === 0) {
                throw new Error('FLIGHT_RELOAD_FAILED');
            }
            this._flightPage = 1;
            const nextReturn = Array.isArray(data.returnFlights) && data.returnFlights.length > 0 ? data.returnFlights : this._plan.returnFlights;
            const nextPlan = this.recalcFlightHotelBudget({
                ...this._plan,
                updatedAt: new Date().toISOString(),
                flights: data.flights,
                returnFlights: nextReturn
            });
            this.persistPlan(nextPlan);
            showToast(`${t('flight.reloadedToast')} (${data.flights.length})`, 'success');
        } catch {
            showToast(t('flight.reloadFailed'), 'error');
        } finally {
            this._flightsLoading = false;
            this.renderView('#btn-reload-flights');
        }
    }

    private async reloadHotels(): Promise<void> {
        if (!this._plan || this._hotelsLoading) return;
        const req = this._plan.request;
        this._hotelsLoading = true;
        this.renderView('#btn-reload-hotels');
        try {
            const qs = new URLSearchParams({
                destination: req.destination,
                departDate: req.departDate,
                returnDate: req.returnDate,
                days: String(req.days || 4),
                adults: String(req.adults || 2),
                children: String(req.children || 0),
                lang: currentLang(),
                refresh: '1'
            });
            const res = await fetch(`/api/hotels?${qs.toString()}`);
            const data = await res.json() as { ok?: boolean; hotels?: HotelOption[] };
            if (!res.ok || !data?.ok || !Array.isArray(data.hotels) || data.hotels.length === 0) {
                throw new Error('HOTEL_RELOAD_FAILED');
            }
            this._hotelPage = 1;
            const rooms = Math.max(1, Number(req.hotelRooms || 1));
            const nights = Math.max(1, (req.days || 2) - 1);
            const scaledHotels = data.hotels.map(h => (
                h.estimatedNightlyVnd > 0 && rooms > 1
                    ? { ...h, totalEstimatedVnd: h.estimatedNightlyVnd * nights * rooms }
                    : h
            ));
            this._hotelFilter = {
                star: 'all', propType: 'all', quick: 'all', quickToggles: [], extraPerks: [],
                budgetPreset: 'all', minRating: 'all', bedType: 'any', rooms, sort: 'recommended'
            };
            this._focusedHotelId = null;
            this.persistPlan(this.recalcFlightHotelBudget({
                ...this._plan,
                updatedAt: new Date().toISOString(),
                hotels: scaledHotels
            }));
            showToast(`${t('hotel.reloadedToast')} (${data.hotels.length})`, 'success');
        } catch {
            showToast(t('hotel.reloadFailed'), 'error');
        } finally {
            this._hotelsLoading = false;
            this.renderView('#btn-reload-hotels');
        }
    }

    private async searchHotelsInMapBounds(bounds: MapBounds): Promise<void> {
        if (!this._plan) return;
        const startPlanId = this._plan.id;
        const seq = ++this._areaSearchSeq;
        this._areaSearchCtrl?.abort();
        const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        this._areaSearchCtrl = ctrl;
        const mapEl = this.querySelector<HotelMapElement>('#el-hotel-map');
        mapEl?.setAreaSearching(true);
        const nights = Math.max(1, (this._plan.request.days || 2) - 1);
        const rooms = Math.max(1, Number(this._plan.request.hotelRooms || 1));
        const res = await fetchHotelsInBounds(bounds, this._plan.request.destination, nights, rooms, currentLang(), ctrl?.signal);
        if (seq !== this._areaSearchSeq || res.aborted) return;
        if (!this._plan || this._plan.id !== startPlanId) return;
        const liveMapEl = this.querySelector<HotelMapElement>('#el-hotel-map');
        if (res.tooWide) {
            liveMapEl?.setAreaSearching(false);
            showToast(t('hotel.areaZoomWide'), 'warn');
            return;
        }
        if (res.unavailable) {
            liveMapEl?.setAreaSearching(false);
            showToast(t('hotel.areaUnavailable'), 'warn');
            return;
        }
        if (!res.ok || res.hotels.length === 0) {
            liveMapEl?.setAreaSearching(false);
            showToast(t('hotel.areaNoResults'), 'info');
            return;
        }
        const seenNames = new Set(this._plan.hotels.map(h => h.name.trim().toLowerCase()));
        const added = res.hotels.filter(h => !seenNames.has(h.name.trim().toLowerCase()));
        if (added.length === 0) {
            liveMapEl?.setAreaSearching(false);
            showToast(t('hotel.areaNoResults'), 'info');
            return;
        }
        const merged = [...this._plan.hotels, ...added];
        this._hotelPage = 1;
        this._skipNextHotelMapFit = true;
        this.persistPlan({
            ...this._plan,
            updatedAt: new Date().toISOString(),
            hotels: merged
        });
        this.renderView();
        showToast(`${t('hotel.areaLoaded')} (+${added.length})`, 'success');
    }

    private async refreshWeather(notify: boolean): Promise<void> {
        if (!this._plan) return;
        const isStatic = (typeof __TP_STATIC_MODE__ !== 'undefined' && __TP_STATIC_MODE__)
            || (typeof location !== 'undefined' && !/^(localhost|127\.0\.0\.1)$/i.test(location.hostname));
        const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
        if (isStatic || isOffline) {
            if (notify) showToast(t('wx.offlineNote'), 'info');
            return;
        }
        const targetId = this._plan.id;
        this._weatherLoading = true;
        if (notify) this.renderView('#btn-refresh-weather');
        try {
            const rawWeather = await fetchTripWeatherApi(this._plan.request, currentLang());
            if (!this._plan || this._plan.id !== targetId) return;
            const origCity = findCityEntry(this._plan.request.origin || '');
            const destCity = findCityEntry(this._plan.request.destination || '');
            const { weather } = ensureVariedTripWeather(
                rawWeather,
                this._plan.request.origin || '',
                this._plan.request.destination || '',
                this._plan.request.departDate || '',
                this._plan.request.returnDate || '',
                destCity?.lat ?? 16.05,
                origCity?.lat ?? 10.82,
                currentLang()
            );
            this._weatherLoading = false;
            this.persistPlan({ ...this._plan, weather });
            this.renderView(notify ? '#btn-refresh-weather' : undefined);
            if (notify) showToast(t('wx.updatedToast'), 'success');
        } catch {
            this._weatherLoading = false;
            if (notify) {
                this.renderView('#btn-refresh-weather');
                showToast(t('wx.offlineNote'), 'warn');
            }
        }
    }

    public refreshLanguage(): void {
        if (this._plan) this.renderView();
    }

    protected template(): string {
        return this.buildMarkup();
    }

    protected onMount(): void {
        this.bindEvents();
        this.syncMapElement();
        syncGliders(this);
        if (!this._onDocPopClick) {
            this._onDocPopClick = (e: MouseEvent) => {
                const target = e.target as Node | null;
                this.querySelectorAll<HTMLDetailsElement>('details.tp-filter-pop[open]').forEach(pop => {
                    if (!target || !pop.contains(target)) {
                        pop.open = false;
                    }
                });
            };
            document.addEventListener('click', this._onDocPopClick);
        }
        if (!this._onDocPopKey) {
            this._onDocPopKey = (e: KeyboardEvent) => {
                if (e.key !== 'Escape') return;
                const openPops = this.querySelectorAll<HTMLDetailsElement>('details.tp-filter-pop[open]');
                if (openPops.length === 0) return;
                openPops.forEach(pop => {
                    pop.open = false;
                });
                const lastSummary = openPops[openPops.length - 1].querySelector<HTMLElement>('summary');
                lastSummary?.focus();
            };
            document.addEventListener('keydown', this._onDocPopKey);
        }
    }

    public disconnectedCallback(): void {
        this.abortPendingSearches();
        if (this._onDocPopClick) {
            document.removeEventListener('click', this._onDocPopClick);
            this._onDocPopClick = null;
        }
        if (this._onDocPopKey) {
            document.removeEventListener('keydown', this._onDocPopKey);
            this._onDocPopKey = null;
        }
    }

    private ensureReturnAirportPlace(plan: TripPlan): TripPlan {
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

    private getPlaces(): TripPlace[] {
        return Array.isArray(this._plan?.places) ? this._plan.places : [];
    }

    private recomputeRoutes(): void {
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

    private syncPlacesAndItinerary(
        nextPlaces: TripPlace[],
        nextDayPrefs?: Record<number, DayRoutePref>,
        nextHotels?: HotelOption[]
    ): void {
        if (!this._plan) return;
        const dayPrefs = nextDayPrefs ?? this._plan.dayRoutePrefs ?? {};
        const { routes, updatedPlaces } = optimizeTripRoutes(nextPlaces, this._plan.request.days, dayPrefs);
        this._routes = routes;
        const nextItinerary = buildItineraryFromRoutes(this._plan, routes, currentLang());
        this.persistPlan({
            ...this._plan,
            updatedAt: new Date().toISOString(),
            places: updatedPlaces,
            dayRoutePrefs: dayPrefs,
            hotels: nextHotels ?? this._plan.hotels,
            itinerary: nextItinerary
        });
    }

    private renderView(focusSelector?: string, skipScrollRestore = false): void {
        const applyDom = () => {
            const prevWinX = window.scrollX;
            const prevWinY = window.scrollY;
            const prevListScroll = this.querySelector<HTMLElement>('#tp-place-list')?.scrollTop ?? 0;
            const prevHotelListScroll = this.querySelector<HTMLElement>('.tp-hotels-list-col')?.scrollTop ?? 0;
            const prevTabsScroll = this.querySelector<HTMLElement>('.tp-tabs')?.scrollLeft ?? 0;
            const prevDayPillsScroll = this.querySelector<HTMLElement>('.tp-day-pills')?.scrollLeft ?? 0;
            const activeElId = document.activeElement instanceof HTMLElement ? document.activeElement.id : '';
            const focusedTextId = ['#tp-place-search', '#tp-hotel-search', '#tp-hotel-min-m', '#tp-hotel-max-m'].includes(`#${activeElId}`)
                ? activeElId
                : '';
            const openPopIds = Array.from(this.querySelectorAll<HTMLDetailsElement>('details.tp-filter-pop[open]'))
                .map(el => el.id)
                .filter(Boolean);
            this.innerHTML = this.buildMarkup();
            for (const popId of openPopIds) {
                const popEl = this.querySelector<HTMLDetailsElement>(`#${popId}`);
                if (popEl) popEl.open = true;
            }
            this.bindEvents();
            enhanceCustomSelects(this);
            this.syncMapElement();
            this.syncHotelMapElement();
            this.syncGalleryDialog();
            syncGliders(this);
            const nextList = this.querySelector<HTMLElement>('#tp-place-list');
            if (nextList && prevListScroll > 0) nextList.scrollTop = prevListScroll;
            const nextHotelList = this.querySelector<HTMLElement>('.tp-hotels-list-col');
            if (nextHotelList && prevHotelListScroll > 0) nextHotelList.scrollTop = prevHotelListScroll;
            const nextTabs = this.querySelector<HTMLElement>('.tp-tabs');
            if (nextTabs) {
                nextTabs.scrollLeft = prevTabsScroll;
                const activeTabEl = nextTabs.querySelector<HTMLElement>('.tp-tab.is-active');
                if (activeTabEl) {
                    const tabLeft = activeTabEl.offsetLeft;
                    const tabRight = tabLeft + activeTabEl.offsetWidth;
                    if (tabLeft < nextTabs.scrollLeft) {
                        nextTabs.scrollLeft = Math.max(0, tabLeft - 12);
                    } else if (tabRight > nextTabs.scrollLeft + nextTabs.clientWidth) {
                        nextTabs.scrollLeft = tabRight - nextTabs.clientWidth + 12;
                    }
                }
            }
            const nextDayPills = this.querySelector<HTMLElement>('.tp-day-pills');
            if (nextDayPills && prevDayPillsScroll > 0) {
                nextDayPills.scrollLeft = prevDayPillsScroll;
            }
            if (focusedTextId) {
                const input = this.querySelector<HTMLInputElement>(`#${focusedTextId}`);
                if (input) {
                    input.focus({ preventScroll: true });
                    try { input.setSelectionRange(input.value.length, input.value.length); } catch {}
                }
            } else if (focusSelector) {
                this.querySelector<HTMLElement>(focusSelector)?.focus({ preventScroll: true });
            }
            if (!skipScrollRestore) {
                window.scrollTo(prevWinX, prevWinY);
                requestAnimationFrame(() => {
                    window.scrollTo(prevWinX, prevWinY);
                });
            }
        };
        if (focusSelector?.startsWith('#tp-tab-') || focusSelector === '[data-tab]') {
            runViewTransition(applyDom);
        } else {
            applyDom();
        }
    }

    private syncHotelMapElement(): void {
        if (!this._plan || this._activeTab !== 'hotels' || !this._showHotelMap) return;
        const mapEl = this.querySelector<HotelMapElement>('#el-hotel-map');
        if (!mapEl) return;
        const visible = filterAndSortHotels(this._plan.hotels, this._hotelFilter);
        const guests = Math.max(1, (this._plan.request.adults || 1) + (this._plan.request.children || 0));
        const divisor = this._priceMode === 'perPerson' ? guests : 1;
        const shouldFit = !this._focusedHotelId && !this._skipNextHotelMapFit;
        this._skipNextHotelMapFit = false;
        mapEl.setHotels(visible, this._focusedHotelId, shouldFit, divisor);
    }

    private syncGalleryDialog(): void {
        const dlg = this.querySelector<HTMLDialogElement>('#tp-hotel-gallery-dialog');
        if (dlg && !dlg.open) {
            dlg.showModal();
        }
        const addDlg = this.querySelector<HTMLDialogElement>('#tp-add-place-dialog');
        if (addDlg && !addDlg.open) {
            addDlg.showModal();
        }
    }

    private syncMapElement(): void {
        if (this._activeTab === 'map') {
            const mapEl = this.querySelector<TripMapElement>('#el-trip-map');
            if (!mapEl) return;
            mapEl.setMapData({
                places: this.getPlaces(),
                routes: this._routes,
                activeDay: this._mapDay,
                focusedPlaceId: this._focusedPlaceId
            }, !this._focusedPlaceId);
            return;
        }
        if (this._activeTab === 'days') {
            const tlMap = this.querySelector<TripMapElement>('#el-timeline-map');
            if (!tlMap) return;
            tlMap.setMapData({
                places: this.getPlaces(),
                routes: this._routes,
                activeDay: this._activeDay,
                focusedPlaceId: this._tlFocusedPlaceId
            }, !this._tlFocusedPlaceId);
        }
    }

    private buildMarkup(): string {
        const plan = this._plan;
        if (!plan) {
            return `
            <section class="tp-result-shell tp-empty-timeline-shell">
                <div class="tp-view-back-row">
                    <button type="button" class="btn btn-sm tp-back-home-btn" id="btn-back-home">${escapeHtml(t('res.btnBackHome'))}</button>
                </div>
                <div class="tp-empty-state">
                    <h3>${escapeHtml(t('timeline.emptyTitle'))}</h3>
                    <p class="tp-muted">${escapeHtml(t('timeline.emptyDesc'))}</p>
                    <div class="tp-empty-actions">
                        <button type="button" class="btn btn-accent btn-sm" id="btn-empty-go-home">${escapeHtml(t('timeline.btnGoHome'))}</button>
                        <button type="button" class="btn btn-sm" id="btn-empty-new-trip">${escapeHtml(t('timeline.btnStartNew'))}</button>
                    </div>
                </div>
            </section>`;
        }

        const totalGuests = plan.request.adults + plan.request.children;
        const isTimelineView = this._viewMode === 'timeline';
        const effectiveTab: TabKey = isTimelineView
            ? (this._activeTab === 'budget' || this._activeTab === 'sources' ? this._activeTab : 'days')
            : (this._activeTab === 'days' ? 'flights' : this._activeTab);
        const workspaceSteps: Array<{ key: TabKey; label: string }> = [
            { key: 'flights', label: t('res.tabFlights') },
            { key: 'hotels', label: t('res.tabHotels') },
            { key: 'map', label: t('res.tabMap') }
        ];
        const utilityTabs: Array<{ key: TabKey; label: string }> = [
            { key: 'budget', label: t('res.tabBudget') },
            { key: 'sources', label: t('res.tabSources') }
        ];
        const timelinePrimaryTabs: Array<{ key: TabKey; label: string }> = [
            { key: 'days', label: t('res.tabDays') }
        ];

        const stayOpts = {
            flightFilter: this._flightFilter,
            expandedFlightId: this._expandedFlightId,
            flightPage: this._flightPage,
            flightsLoading: this._flightsLoading,
            hotelFilter: this._hotelFilter,
            activePhotoByHotel: this._activePhotoByHotel,
            hotelPage: this._hotelPage,
            hotelsLoading: this._hotelsLoading,
            focusedHotelId: this._focusedHotelId,
            showHotelMap: this._showHotelMap,
            priceMode: this._priceMode,
            activeFlightLeg: this._activeFlightLeg
        };

        const panelHtml = effectiveTab === 'days'
            ? renderDaysTab(plan, this._activeDay, this._weatherLoading, this._tlFocusedPlaceId)
            : effectiveTab === 'map'
                ? renderMapPlannerTab(plan, this.getPlaces(), this._routes, this._mapDay, this._activeCategory, this._focusedPlaceId, this._placeSearch)
                : effectiveTab === 'flights'
                    ? renderFlightsStep(plan, stayOpts)
                    : effectiveTab === 'hotels'
                        ? renderHotelsStep(plan, stayOpts)
                        : effectiveTab === 'budget'
                            ? renderBudgetTab(plan, this._priceMode)
                            : renderSourcesTab(plan);

        const shownBudgetVnd = this._priceMode === 'perPerson' ? plan.budget.perPersonVnd : plan.budget.totalVnd;
        const summaryDates = `${formatDisplayDate(plan.request.departDate)} – ${formatDisplayDate(plan.request.returnDate)}`;
        const showMobileMapFab = !isTimelineView && (
            effectiveTab === 'map'
            || (effectiveTab === 'hotels' && this._showHotelMap)
        );
        const leftTabs = isTimelineView ? timelinePrimaryTabs : workspaceSteps;

        return `
        <section class="tp-result-shell${isTimelineView ? ' is-timeline-view' : ''}" aria-labelledby="tp-res-headline">
            <div class="tp-view-back-row">
                <button type="button" class="btn btn-sm tp-back-home-btn" id="btn-back-home">${escapeHtml(t('res.btnBackHome'))}</button>
            </div>
            <div class="tp-trip-sticky-bar${this._editingTripBar ? ' is-editing' : ''}">
                <div class="tp-trip-summary-row">
                    <div class="tp-trip-summary-text">
                        <h2 id="tp-res-headline">${escapeHtml(plan.request.origin)} → ${escapeHtml(plan.request.destination)}</h2>
                        <p class="tp-trip-summary-meta tp-mono">
                            <span>${escapeHtml(summaryDates)}</span>
                            <span aria-hidden="true">·</span>
                            <span>${plan.request.days} ${escapeHtml(t('res.metaDays'))}</span>
                            <span aria-hidden="true">·</span>
                            <span>${totalGuests} ${escapeHtml(t('res.metaGuests'))}</span>
                        </p>
                    </div>
                    <div class="tp-trip-summary-right">
                        <span class="tp-hero-budget-pill tp-mono">${escapeHtml(formatVnd(shownBudgetVnd))}${this._priceMode === 'perPerson' ? ` ${escapeHtml(t('price.perPax'))}` : ''}</span>
                        <div class="tp-price-mode-toggle is-display-bar" role="group" aria-label="${escapeHtml(t('price.modeAria'))}">
                            <button type="button" class="tp-price-mode-btn${this._priceMode === 'group' ? ' is-active' : ''}" data-price-mode="group">${escapeHtml(t('price.modeGroup'))}</button>
                            <button type="button" class="tp-price-mode-btn${this._priceMode === 'perPerson' ? ' is-active' : ''}" data-price-mode="perPerson">${escapeHtml(t('price.modePerPerson'))}</button>
                        </div>
                        <button type="button" class="btn btn-sm tp-btn-edit-trip${this._editingTripBar ? ' is-open' : ''}" id="btn-toggle-trip-edit" aria-expanded="${this._editingTripBar ? 'true' : 'false'}">
                            ${escapeHtml(t(this._editingTripBar ? 'res.btnCloseEdit' : 'res.btnEditTrip'))}
                        </button>
                        <button type="button" class="btn btn-sm btn-accent tp-bar-save-btn" id="btn-res-save">${escapeHtml(t('res.btnSave'))}</button>
                        <details class="tp-more-menu tp-export-dropdown">
                            <summary class="btn btn-sm">${escapeHtml(t('res.btnExportMenu'))}</summary>
                            <div class="tp-more-menu-pop">
                                <button type="button" class="btn btn-sm" id="btn-res-gsheet">${escapeHtml(t('io.btnExportSheet'))}</button>
                                <button type="button" class="btn btn-sm" data-res-action="md">${escapeHtml(t('res.btnCopyMd'))}</button>
                                <button type="button" class="btn btn-sm" data-res-action="json">${escapeHtml(t('io.btnExportJson'))}</button>
                                <button type="button" class="btn btn-sm" data-res-action="print">${escapeHtml(t('res.btnPrint'))}</button>
                            </div>
                        </details>
                    </div>
                </div>
            </div>

            <header class="tp-hero-card is-compact"${this._editingTripBar ? '' : ' hidden'}>
                <form class="tp-inline-trip-bar" id="tp-inline-trip-form" novalidate>
                    ${renderCityCombobox({
                        id: 'tp-inline-origin',
                        label: t('form.origin'),
                        value: plan.request.origin,
                        placeholder: t('form.originPh')
                    })}
                    <button type="button" class="btn btn-sm tp-city-swap-btn" id="btn-inline-swap-city" aria-label="${escapeHtml(t('city.swapAria'))}" title="${escapeHtml(t('city.swapAria'))}">⇄</button>
                    ${renderCityCombobox({
                        id: 'tp-inline-dest',
                        label: t('form.destination'),
                        value: plan.request.destination,
                        placeholder: t('form.destinationPh')
                    })}
                    <div class="tp-inline-field is-date">
                        <label for="tp-inline-depart-display">${escapeHtml(t('wx.departLabel'))}</label>
                        <div class="tp-date-input-wrap tp-inline-date-wrap">
                            <input type="hidden" id="tp-inline-depart" value="${escapeHtml(plan.request.departDate)}">
                            <input type="text" id="tp-inline-depart-display" inputmode="none" readonly autocomplete="off"
                                value="${escapeHtml(formatDisplayDate(plan.request.departDate))}" placeholder="dd/MM/yyyy"
                                aria-label="${escapeHtml(t('wx.departLabel'))} (dd/MM/yyyy)">
                            <button type="button" class="tp-date-trigger" data-inline-cal="depart" aria-label="${escapeHtml(t('form.calOpenDepart'))}">📅</button>
                        </div>
                    </div>
                    <div class="tp-inline-field is-date">
                        <label for="tp-inline-return-display">${escapeHtml(t('wx.returnLabel'))}</label>
                        <div class="tp-date-input-wrap tp-inline-date-wrap">
                            <input type="hidden" id="tp-inline-return" value="${escapeHtml(plan.request.returnDate)}">
                            <input type="text" id="tp-inline-return-display" inputmode="none" readonly autocomplete="off"
                                value="${escapeHtml(formatDisplayDate(plan.request.returnDate))}" placeholder="dd/MM/yyyy"
                                aria-label="${escapeHtml(t('wx.returnLabel'))} (dd/MM/yyyy)">
                            <button type="button" class="tp-date-trigger" data-inline-cal="return" aria-label="${escapeHtml(t('form.calOpenReturn'))}">📅</button>
                        </div>
                    </div>
                    <label class="tp-inline-field is-num">
                        <span>${escapeHtml(t('form.adults'))}</span>
                        <input type="number" id="tp-inline-adults" min="1" max="12" value="${plan.request.adults}">
                    </label>
                    <label class="tp-inline-field is-num">
                        <span>${escapeHtml(t('form.children'))}</span>
                        <input type="number" id="tp-inline-children" min="0" max="8" value="${plan.request.children}">
                    </label>
                    <button type="submit" class="btn btn-sm btn-accent" id="btn-inline-trip-apply">${escapeHtml(t('res.inlineApply'))}</button>
                </form>
                <div id="tp-inline-cal-host">${renderCalendarPopover(this._inlineCal, plan.request.departDate, plan.request.returnDate)}</div>
            </header>

            <div class="tp-tabs" role="tablist" aria-label="${escapeHtml(t('res.eyebrow'))}">
                <div class="tp-tabs-group">
                    ${leftTabs.map(tab => `
                        <button type="button" role="tab" id="tp-tab-${tab.key}"
                            class="tp-tab${effectiveTab === tab.key ? ' is-active' : ''}"
                            aria-selected="${effectiveTab === tab.key ? 'true' : 'false'}"
                            aria-controls="tp-tabpanel"
                            data-tab="${tab.key}">
                            ${escapeHtml(tab.label)}
                        </button>
                    `).join('')}
                </div>
                <span class="tp-tabs-divider" aria-hidden="true"></span>
                <div class="tp-tabs-tools">
                    ${utilityTabs.map(tab => `
                        <button type="button" role="tab" id="tp-tab-${tab.key}"
                            class="tp-tab is-tool${effectiveTab === tab.key ? ' is-active' : ''}"
                            aria-selected="${effectiveTab === tab.key ? 'true' : 'false'}"
                            aria-controls="tp-tabpanel"
                            data-tab="${tab.key}">
                            ${escapeHtml(tab.label)}
                        </button>
                    `).join('')}
                </div>
            </div>

            <div class="tp-tab-panel${this._mobileMapMode && showMobileMapFab ? ' is-mobile-map-mode' : ''}" id="tp-tabpanel" role="tabpanel" aria-labelledby="tp-tab-${effectiveTab}">
                ${panelHtml}
            </div>
            ${showMobileMapFab ? `
                <button type="button" class="tp-mobile-map-fab" id="btn-mobile-map-fab" aria-pressed="${this._mobileMapMode ? 'true' : 'false'}">
                    ${escapeHtml(t(this._mobileMapMode ? 'mob.fabList' : 'mob.fabMap'))}
                </button>` : ''}
            ${renderHotelGalleryDialog(
                this._galleryHotelId ? (plan.hotels.find(h => h.id === this._galleryHotelId) ?? null) : null,
                this._galleryIdx
            )}
            ${renderAddPlaceDialog(
                this._addPlaceOpen,
                this._activeCategory === 'all' ? 'food' : this._activeCategory,
                plan.request.days,
                this._mapDay > 0 ? this._mapDay : 1,
                this._editingPlaceId ? (this.getPlaces().find(p => p.id === this._editingPlaceId) ?? null) : null,
                plan.request.destination
            )}
        </section>`;
    }

    private persistPlan(updated: TripPlan): void {
        this._plan = updated;
        this.dispatchEvent(new CustomEvent('tp:update-plan', { bubbles: true, detail: updated }));
    }

    private bindEvents(): void {
        this.querySelector('#btn-back-home')?.addEventListener('click', () => {
            this.dispatchEvent(new CustomEvent('tp:go-home', { bubbles: true }));
        });
        this.querySelector('#btn-empty-go-home')?.addEventListener('click', () => {
            this.dispatchEvent(new CustomEvent('tp:go-home', { bubbles: true }));
        });
        this.querySelector('#btn-empty-new-trip')?.addEventListener('click', () => {
            this.dispatchEvent(new CustomEvent('tp:new-trip', { bubbles: true }));
        });
        if (!this._plan) return;

        this.querySelector('#btn-toggle-trip-edit')?.addEventListener('click', () => {
            this._editingTripBar = !this._editingTripBar;
            this.renderView('#btn-toggle-trip-edit');
        });

        this.querySelector('#btn-mobile-map-fab')?.addEventListener('click', () => {
            hapticTap(8);
            this._mobileMapMode = !this._mobileMapMode;
            this.renderView('#btn-mobile-map-fab');
            if (this._mobileMapMode) {
                requestAnimationFrame(() => {
                    this.syncHotelMapElement();
                    this.syncMapElement();
                });
            }
        });

        this.querySelector('#tp-inline-trip-form')?.addEventListener('submit', e => {
            e.preventDefault();
            this._editingTripBar = false;
            this.applyInlineTripEdit();
        });

        bindCityComboboxes(this);
        this.querySelector('#btn-inline-swap-city')?.addEventListener('click', () => {
            const origEl = this.querySelector<HTMLInputElement>('#tp-inline-origin');
            const destEl = this.querySelector<HTMLInputElement>('#tp-inline-dest');
            if (!origEl || !destEl) return;
            const tmp = origEl.value;
            origEl.value = destEl.value;
            destEl.value = tmp;
            [origEl, destEl].forEach(el => {
                const box = el.closest<HTMLElement>('[data-city-combo]');
                const iata = box?.querySelector<HTMLElement>('[data-city-iata]');
                const hit = findCityEntry(el.value);
                if (iata) {
                    iata.textContent = hit?.iata || '';
                    iata.hidden = !hit;
                }
                box?.classList.remove('is-open');
                el.setAttribute('aria-expanded', 'false');
            });
            this.querySelectorAll<HTMLElement>('.tp-city-dropdown').forEach(d => { d.hidden = true; });
        });

        this.bindInlineCalendarEvents();

        this.querySelectorAll<HTMLButtonElement>('[data-price-mode]').forEach(btn => {
            btn.addEventListener('click', () => {
                const mode = btn.dataset.priceMode as PriceDisplayMode | undefined;
                if (!mode || mode === this._priceMode) return;
                this._priceMode = mode;
                this.renderView();
            });
        });

        this.querySelectorAll<HTMLButtonElement>('[data-flight-leg]').forEach(btn => {
            btn.addEventListener('click', () => {
                const leg = btn.dataset.flightLeg as FlightLegTab | undefined;
                if (!leg || leg === this._activeFlightLeg) return;
                this._activeFlightLeg = leg;
                this._flightPage = 1;
                this._expandedFlightId = null;
                this.renderView(`[data-flight-leg="${leg}"]`);
            });
        });

        this.querySelector<HTMLSelectElement>('#tp-flight-cabin-select')?.addEventListener('change', e => {
            if (!this._plan) return;
            const cabin = (e.target as HTMLSelectElement).value || 'Economy';
            const isLocal = typeof location !== 'undefined' && /^(localhost|127\.0\.0\.1)$/i.test(location.hostname);
            const isStatic = (typeof __TP_STATIC_MODE__ !== 'undefined' && __TP_STATIC_MODE__) || !isLocal;
            if (!isStatic && typeof navigator !== 'undefined' && navigator.onLine !== false) {
                this._flightFilter = { ...this._flightFilter, cabin };
                this._plan = { ...this._plan, request: { ...this._plan.request, flightCabin: cabin } };
                void this.reloadFlights();
            } else {
                const multOf = (raw: string | undefined) => (/business|thương/i.test(raw || '') ? 2.15 : (/premium|đặc biệt/i.test(raw || '') ? 1.4 : 1));
                const mult = multOf(cabin);
                const prevMult = multOf(this._plan.flights[0]?.cabin || this._plan.request.flightCabin);
                const ratio = mult / prevMult;
                this._flightFilter = { ...this._flightFilter, cabin };
                const nextPlan = this.recalcFlightHotelBudget({
                    ...this._plan,
                    updatedAt: new Date().toISOString(),
                    request: { ...this._plan.request, flightCabin: cabin },
                    flights: this._plan.flights.map(f => ({ ...f, cabin, estimatedPriceVnd: Math.round(f.estimatedPriceVnd * ratio) })),
                    returnFlights: (this._plan.returnFlights || []).map(f => ({ ...f, cabin, estimatedPriceVnd: Math.round(f.estimatedPriceVnd * ratio) }))
                });
                this.persistPlan(nextPlan);
                this.renderView('#tp-flight-cabin-select');
            }
        });

        this.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach(btn => {
            btn.addEventListener('click', () => {
                const key = btn.dataset.tab as TabKey;
                if (key && key !== this._activeTab) {
                    hapticTap(8);
                    this._activeTab = key;
                    this.renderView(`#tp-tab-${key}`);
                }
            });
        });

        this.querySelectorAll<HTMLButtonElement>('[data-thumb-hotel]').forEach(btn => {
            btn.addEventListener('click', () => {
                const hid = btn.dataset.thumbHotel;
                const idx = Number(btn.dataset.thumbIdx || 0);
                if (!hid) return;
                this._activePhotoByHotel[hid] = idx;
                this.renderView(`[data-thumb-hotel="${hid}"][data-thumb-idx="${idx}"]`);
            });
        });

        this.querySelectorAll<HTMLButtonElement>('[data-open-gallery-id]').forEach(btn => {
            btn.addEventListener('click', () => {
                const hid = btn.dataset.openGalleryId || null;
                if (!hid) return;
                this._galleryHotelId = hid;
                this._galleryIdx = Number(btn.dataset.galleryIdx || 0);
                this.renderView('#btn-gallery-close');
            });
        });

        const dlg = this.querySelector<HTMLDialogElement>('#tp-hotel-gallery-dialog');
        if (dlg) {
            const closeGallery = () => {
                const prevId = this._galleryHotelId;
                this._galleryHotelId = null;
                if (dlg.open) dlg.close();
                this.renderView(prevId ? `[data-open-gallery-id="${prevId}"]` : undefined);
            };
            dlg.addEventListener('cancel', e => {
                e.preventDefault();
                closeGallery();
            });
            dlg.addEventListener('click', e => {
                if (e.target === dlg) closeGallery();
            });
            this.querySelector('#btn-gallery-close')?.addEventListener('click', closeGallery);
            this.querySelector('#btn-gallery-prev')?.addEventListener('click', () => {
                this._galleryIdx--;
                this.renderView('#btn-gallery-prev');
            });
            this.querySelector('#btn-gallery-next')?.addEventListener('click', () => {
                this._galleryIdx++;
                this.renderView('#btn-gallery-next');
            });
            this.querySelectorAll<HTMLButtonElement>('[data-dialog-thumb-idx]').forEach(btn => {
                btn.addEventListener('click', () => {
                    this._galleryIdx = Number(btn.dataset.dialogThumbIdx || 0);
                    this.renderView(`[data-dialog-thumb-idx="${this._galleryIdx}"]`);
                });
            });
        }

        this.querySelector('#btn-reload-flights')?.addEventListener('click', () => {
            void this.reloadFlights();
        });

        this.querySelectorAll<HTMLButtonElement>('[data-flight-sort]').forEach(btn => {
            btn.addEventListener('click', () => {
                const sort = btn.dataset.flightSort as FlightSortMode;
                if (!sort) return;
                this._flightFilter = { ...this._flightFilter, sort };
                this._flightPage = 1;
                this.renderView(`[data-flight-sort="${sort}"]`);
            });
        });

        this.querySelectorAll<HTMLButtonElement>('[data-flight-stops]').forEach(btn => {
            btn.addEventListener('click', () => {
                const stops = btn.dataset.flightStops as FlightStopsFilter;
                if (!stops) return;
                this._flightFilter = { ...this._flightFilter, stops };
                this._flightPage = 1;
                if (this._plan) {
                    this.persistPlan({ ...this._plan, request: { ...this._plan.request, directOnly: stops === 'direct' } });
                }
                this.renderView(`[data-flight-stops="${stops}"]`);
            });
        });

        this.querySelector<HTMLSelectElement>('#tp-flight-time-select')?.addEventListener('change', e => {
            const timeWindow = ((e.target as HTMLSelectElement).value || 'all') as FlightTimeFilter;
            this._flightFilter = { ...this._flightFilter, timeWindow };
            this._flightPage = 1;
            if (this._plan) {
                const mapped = timeWindow === 'all' ? 'any' : timeWindow;
                this.persistPlan({ ...this._plan, request: { ...this._plan.request, flightTime: mapped as TripPlan['request']['flightTime'] } });
            }
            this.renderView('#tp-flight-time-select');
        });

        this.querySelectorAll<HTMLInputElement>('[data-flight-airline-chk]').forEach(chk => {
            chk.addEventListener('change', () => {
                const airline = chk.dataset.flightAirlineChk || '';
                if (!airline) return;
                const cur = new Set(this._flightFilter.airlines || []);
                if (chk.checked) cur.add(airline);
                else cur.delete(airline);
                this._flightFilter = { ...this._flightFilter, airlines: [...cur] };
                this._flightPage = 1;
                this.renderView(`#tp-flight-airline-pop > summary`);
            });
        });

        this.querySelector('#btn-flight-airlines-clear')?.addEventListener('click', () => {
            this._flightFilter = { ...this._flightFilter, airlines: [] };
            this._flightPage = 1;
            this.renderView('#tp-flight-airline-pop > summary');
        });

        this.querySelector<HTMLInputElement>('#tp-flight-checked-bag')?.addEventListener('change', e => {
            this._flightFilter = { ...this._flightFilter, checkedBag: Boolean((e.target as HTMLInputElement).checked) };
            this._flightPage = 1;
            this.renderView('#tp-flight-checked-bag');
        });

        this.querySelector<HTMLInputElement>('#tp-flight-notes-input')?.addEventListener('change', e => {
            const notes = (e.target as HTMLInputElement).value.trim();
            this._flightFilter = { ...this._flightFilter, flightNotes: notes };
            if (this._plan) {
                this.persistPlan({ ...this._plan, request: { ...this._plan.request, flightNotes: notes } });
            }
            const sumSpan = this.querySelector('#tp-flight-more-pop > summary span');
            if (sumSpan) {
                const cnt = (this._flightFilter.checkedBag ? 1 : 0) + (notes ? 1 : 0);
                sumSpan.textContent = cnt > 0 ? `${t('flight.moreBtn')} (${cnt})` : t('flight.moreBtn');
            }
        });

        this.querySelector('#btn-flight-reset-filter')?.addEventListener('click', () => {
            this._flightFilter = { sort: 'best', stops: 'all', airlines: [], timeWindow: 'all', checkedBag: false, flightNotes: '' };
            this._flightPage = 1;
            if (this._plan) {
                this.persistPlan({
                    ...this._plan,
                    request: { ...this._plan.request, directOnly: false, flightTime: 'any', flightNotes: '' }
                });
            }
            this.renderView();
        });

        this.querySelectorAll<HTMLButtonElement>('[data-expand-flight-id]').forEach(btn => {
            btn.addEventListener('click', () => {
                const id = btn.dataset.expandFlightId || null;
                this._expandedFlightId = this._expandedFlightId === id ? null : id;
                this.renderView(`[data-expand-flight-id="${id}"]`);
            });
        });

        this.querySelectorAll<HTMLButtonElement>('[data-flight-page]').forEach(btn => {
            btn.addEventListener('click', () => {
                const next = Number(btn.dataset.flightPage || 1);
                if (!Number.isFinite(next) || next < 1) return;
                this._flightPage = next;
                this.renderView('#tp-flights-title');
            });
        });

        this.querySelector('#btn-reload-hotels')?.addEventListener('click', () => {
            void this.reloadHotels();
        });

        this.querySelector('#btn-toggle-hotel-map')?.addEventListener('click', () => {
            this._showHotelMap = !this._showHotelMap;
            this.renderView('#btn-toggle-hotel-map');
        });

        this.querySelectorAll<HTMLButtonElement>('[data-hotel-page]').forEach(btn => {
            btn.addEventListener('click', () => {
                const next = Number(btn.dataset.hotelPage || 1);
                if (!Number.isFinite(next) || next < 1) return;
                this._hotelPage = next;
                this.renderView();
            });
        });

        this._hotelLazyObserver?.disconnect();
        this._hotelLazyObserver = null;
        const sentinel = this.querySelector<HTMLElement>('#tp-hotel-load-sentinel');
        if (sentinel && typeof IntersectionObserver !== 'undefined') {
            const listCol = this.querySelector<HTMLElement>('.tp-hotels-list-col');
            const isScrollBox = listCol && listCol.scrollHeight > listCol.clientHeight + 8;
            this._hotelLazyObserver = new IntersectionObserver(entries => {
                if (entries.some(en => en.isIntersecting)) {
                    const nextPage = Number(sentinel.dataset.hotelNextPage || (this._hotelPage + 1));
                    this._hotelLazyObserver?.disconnect();
                    this._hotelLazyObserver = null;
                    this._hotelPage = nextPage;
                    this.renderView();
                }
            }, {
                root: isScrollBox ? listCol : null,
                rootMargin: '120px'
            });
            this._hotelLazyObserver.observe(sentinel);
        }

        this.querySelectorAll<HTMLElement>('[data-hotel-card-id]').forEach(card => {
            const id = card.dataset.hotelCardId || null;
            if (!id) return;
            card.addEventListener('pointerenter', () => {
                this.querySelector<HotelMapElement>('#el-hotel-map')?.setHoveredHotel(id);
            });
            card.addEventListener('pointerleave', () => {
                this.querySelector<HotelMapElement>('#el-hotel-map')?.setHoveredHotel(null);
            });
        });

        this.querySelectorAll<HTMLButtonElement>('[data-focus-hotel-map]').forEach(btn => {
            btn.addEventListener('click', () => {
                const id = btn.dataset.focusHotelMap || null;
                if (!id) return;
                this._focusedHotelId = id;
                this.querySelector<HotelMapElement>('#el-hotel-map')?.focusHotel(id);
                this.querySelectorAll<HTMLElement>('[data-hotel-card-id]').forEach(card => {
                    card.classList.toggle('is-map-focused', card.dataset.hotelCardId === id);
                });
            });
        });

        this.querySelector<HotelMapElement>('#el-hotel-map')?.addEventListener('tp:hotel-pin-select', e => {
            if (!this._plan) return;
            const id = (e as CustomEvent<string>).detail;
            if (!id) return;
            this._focusedHotelId = id;
            const visible = filterAndSortHotels(this._plan.hotels, this._hotelFilter);
            const idx = visible.findIndex(h => h.id === id);
            if (idx >= 0) {
                const targetPage = Math.floor(idx / HOTELS_PER_PAGE) + 1;
                if (targetPage !== this._hotelPage) {
                    this._hotelPage = targetPage;
                    this.renderView();
                } else {
                    this.querySelectorAll<HTMLElement>('[data-hotel-card-id]').forEach(card => {
                        card.classList.toggle('is-map-focused', card.dataset.hotelCardId === id);
                    });
                }
                this.querySelector<HTMLElement>(`[data-hotel-card-id="${id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }
        });

        this.querySelector<HotelMapElement>('#el-hotel-map')?.addEventListener('tp:hotel-map-search-bounds', e => {
            const bounds = (e as CustomEvent<MapBounds>).detail;
            if (!bounds || !this._plan) return;
            void this.searchHotelsInMapBounds(bounds);
        });

        this.querySelectorAll<HTMLButtonElement>('[data-hotel-star]').forEach(btn => {
            btn.addEventListener('click', () => {
                const star = btn.dataset.hotelStar as HotelStarFilter;
                if (!star) return;
                const nextStar: HotelStarFilter = this._hotelFilter.star === star ? 'all' : star;
                this._hotelFilter = { ...this._hotelFilter, star: nextStar };
                this._hotelPage = 1;
                if (this._plan) {
                    this.persistPlan({ ...this._plan, request: { ...this._plan.request, hotelStars: nextStar === 'all' ? 'any' : `${nextStar}★` } });
                }
                this.renderView(`[data-hotel-star="${star}"]`);
            });
        });

        this.querySelectorAll<HTMLButtonElement>('[data-hotel-type]').forEach(btn => {
            btn.addEventListener('click', () => {
                const propType = btn.dataset.hotelType as HotelPropTypeFilter;
                if (!propType) return;
                const nextType: HotelPropTypeFilter = this._hotelFilter.propType === propType ? 'all' : propType;
                this._hotelFilter = { ...this._hotelFilter, propType: nextType };
                this._hotelPage = 1;
                if (this._plan) {
                    this.persistPlan({ ...this._plan, request: { ...this._plan.request, hotelPropertyType: nextType } });
                }
                this.renderView(`[data-hotel-type="${propType}"]`);
            });
        });

        this.querySelectorAll<HTMLButtonElement>('[data-hotel-quick-toggle]').forEach(btn => {
            btn.addEventListener('click', () => {
                const qKey = btn.dataset.hotelQuickToggle || '';
                if (!qKey) return;
                const cur = new Set(this._hotelFilter.quickToggles || []);
                if (cur.has(qKey)) cur.delete(qKey);
                else cur.add(qKey);
                this._hotelFilter = { ...this._hotelFilter, quickToggles: [...cur] };
                this._hotelPage = 1;
                this.renderView(`[data-hotel-quick-toggle="${qKey}"]`);
            });
        });

        this.querySelectorAll<HTMLInputElement>('[data-hotel-extra-chk]').forEach(chk => {
            chk.addEventListener('change', () => {
                const eKey = chk.dataset.hotelExtraChk || '';
                if (!eKey) return;
                const cur = new Set(this._hotelFilter.extraPerks || []);
                if (chk.checked) cur.add(eKey);
                else cur.delete(eKey);
                this._hotelFilter = { ...this._hotelFilter, extraPerks: [...cur] };
                this._hotelPage = 1;
                this.renderView('#tp-hotel-extra-pop > summary');
            });
        });

        this.querySelector<HTMLInputElement>('#tp-hotel-extra-notes')?.addEventListener('change', e => {
            const notes = (e.target as HTMLInputElement).value.trim();
            this._hotelFilter = { ...this._hotelFilter, extraNotes: notes };
            if (this._plan) {
                this.persistPlan({ ...this._plan, request: { ...this._plan.request, hotelAmenities: notes } });
            }
            const sumSpan = this.querySelector('#tp-hotel-extra-pop > summary span');
            if (sumSpan) {
                const cnt = (this._hotelFilter.extraPerks?.length || 0) + (notes ? 1 : 0);
                sumSpan.textContent = `${t('hotel.extraPerksBtn')}${cnt > 0 ? ` (${cnt})` : ' (+)'}`;
            }
        });

        this.querySelectorAll<HTMLButtonElement>('[data-hotel-budget-preset]').forEach(btn => {
            btn.addEventListener('click', () => {
                const preset = (btn.dataset.hotelBudgetPreset || 'all') as HotelBudgetPreset;
                this._hotelFilter = { ...this._hotelFilter, budgetPreset: preset, minPriceM: '', maxPriceM: '' };
                this._hotelPage = 1;
                this.renderView('#tp-hotel-budget-pop > summary');
            });
        });

        this.querySelector<HTMLInputElement>('#tp-hotel-min-m')?.addEventListener('input', e => {
            const minPriceM = (e.target as HTMLInputElement).value.trim();
            this._hotelFilter = { ...this._hotelFilter, budgetPreset: 'custom', minPriceM };
            this._hotelPage = 1;
            this.renderView();
        });

        this.querySelector<HTMLInputElement>('#tp-hotel-max-m')?.addEventListener('input', e => {
            const maxPriceM = (e.target as HTMLInputElement).value.trim();
            this._hotelFilter = { ...this._hotelFilter, budgetPreset: 'custom', maxPriceM };
            this._hotelPage = 1;
            this.renderView();
        });

        this.querySelector<HTMLSelectElement>('#tp-hotel-rating-select')?.addEventListener('change', e => {
            const minRating = ((e.target as HTMLSelectElement).value || 'all') as HotelRatingFilter;
            this._hotelFilter = { ...this._hotelFilter, minRating };
            this._hotelPage = 1;
            if (this._plan) {
                this.persistPlan({ ...this._plan, request: { ...this._plan.request, hotelMinRating: minRating } });
            }
            this.renderView('#tp-hotel-rating-select');
        });

        this.querySelector<HTMLInputElement>('#tp-hotel-rooms-input')?.addEventListener('change', e => {
            const rooms = Math.max(1, Math.min(10, Number((e.target as HTMLInputElement).value) || 1));
            this._hotelFilter = { ...this._hotelFilter, rooms };
            if (this._plan) {
                const nights = Math.max(1, (this._plan.request.days || 2) - 1);
                const nextHotels = this._plan.hotels.map(h => (
                    h.estimatedNightlyVnd > 0
                        ? { ...h, totalEstimatedVnd: h.estimatedNightlyVnd * nights * rooms }
                        : h
                ));
                const nextPlan = this.recalcFlightHotelBudget({
                    ...this._plan,
                    updatedAt: new Date().toISOString(),
                    request: { ...this._plan.request, hotelRooms: rooms },
                    hotels: nextHotels
                });
                this.persistPlan(nextPlan);
            }
            this.renderView('#tp-hotel-room-pop > summary');
        });

        this.querySelector<HTMLSelectElement>('#tp-hotel-bed-select')?.addEventListener('change', e => {
            const bedType = ((e.target as HTMLSelectElement).value || 'any') as HotelBedFilter;
            this._hotelFilter = { ...this._hotelFilter, bedType };
            this._hotelPage = 1;
            if (this._plan) {
                this.persistPlan({ ...this._plan, request: { ...this._plan.request, hotelBedType: bedType === 'king_twin' ? 'king' : bedType } });
            }
            this.renderView('#tp-hotel-bed-select');
        });

        this.querySelector<HTMLInputElement>('#tp-hotel-search')?.addEventListener('input', e => {
            const query = (e.target as HTMLInputElement).value;
            this._hotelFilter = { ...this._hotelFilter, query };
            this._hotelPage = 1;
            this.renderView();
        });

        this.querySelector<HTMLSelectElement>('#tp-hotel-sort')?.addEventListener('change', e => {
            const sort = (e.target as HTMLSelectElement).value as HotelSortKey;
            this._hotelFilter = { ...this._hotelFilter, sort };
            this.renderView('#tp-hotel-sort');
        });

        this.querySelector('#btn-hotel-reset-filter')?.addEventListener('click', () => {
            const rooms = this._plan?.request.hotelRooms || 1;
            this._hotelFilter = { star: 'all', propType: 'all', quick: 'all', quickToggles: [], extraPerks: [], budgetPreset: 'all', minPriceM: '', maxPriceM: '', minRating: 'all', bedType: 'any', rooms, sort: 'recommended' };
            this._hotelPage = 1;
            if (this._plan) {
                this.persistPlan({
                    ...this._plan,
                    request: {
                        ...this._plan.request,
                        hotelStars: 'all',
                        hotelPropertyType: 'all',
                        hotelMinRating: 'all',
                        hotelBedType: 'any',
                        hotelAmenities: ''
                    }
                });
            }
            this.renderView('#tp-tab-hotels');
        });

        this.querySelectorAll<HTMLDetailsElement>('details.tp-filter-pop').forEach(pop => {
            pop.addEventListener('toggle', () => {
                if (!pop.open) return;
                this.querySelectorAll<HTMLDetailsElement>('details.tp-filter-pop[open]').forEach(other => {
                    if (other !== pop) other.open = false;
                });
            });
        });

        this.querySelectorAll<HTMLButtonElement>('[data-next-tab]').forEach(btn => {
            btn.addEventListener('click', () => {
                const next = btn.dataset.nextTab as TabKey | undefined;
                if (!next) return;
                this._activeTab = next;
                this.renderView(`#tp-tab-${next}`, true);
                window.scrollTo({ top: 0, behavior: 'smooth' });
            });
        });

        this.querySelectorAll<HTMLButtonElement>('[data-select-flight-id]').forEach(btn => {
            btn.addEventListener('click', () => {
                if (!this._plan) return;
                const flightId = btn.dataset.selectFlightId;
                const leg = (btn.dataset.selectFlightLeg as FlightLegTab | undefined) || this._activeFlightLeg;
                const isRet = leg === 'return' && Array.isArray(this._plan.returnFlights) && this._plan.returnFlights.length > 0;
                const nextFlights = isRet
                    ? this._plan.flights
                    : this._plan.flights.map(f => ({ ...f, selected: f.id === flightId }));
                const nextReturn = isRet
                    ? (this._plan.returnFlights || []).map(f => ({ ...f, selected: f.id === flightId }))
                    : this._plan.returnFlights;
                const updated = this.recalcFlightHotelBudget({
                    ...this._plan,
                    updatedAt: new Date().toISOString(),
                    flights: nextFlights,
                    returnFlights: nextReturn
                });
                this.persistPlan(updated);
                this.renderView(`[data-select-flight-id="${flightId}"]`);
                showToast(t('toast.flightSelected'), 'success');
            });
        });

        this.querySelectorAll<HTMLButtonElement>('[data-select-hotel-id]').forEach(btn => {
            btn.addEventListener('click', () => {
                if (!this._plan) return;
                const hotelId = btn.dataset.selectHotelId;
                const chosen = this._plan.hotels.find(h => h.id === hotelId);
                if (!chosen) return;
                const nextSelected = !chosen.selected;
                const nextHotels = this._plan.hotels.map(h =>
                    h.id === hotelId ? { ...h, selected: nextSelected } : h
                );
                const chosenNorm = chosen.name.trim().toLowerCase();
                let matchedPlace = false;
                let nextPlaces = this.getPlaces().map(p => {
                    if (p.category === 'hotel' && (p.name.trim().toLowerCase() === chosenNorm || p.id === `pl-ht-${chosen.id}`)) {
                        matchedPlace = true;
                        const existingDays = Array.isArray(p.days) && p.days.length > 0 ? p.days : [Math.max(1, p.day || 1)];
                        return { ...p, selected: nextSelected, days: nextSelected ? existingDays : [] };
                    }
                    return p;
                });
                if (!matchedPlace && nextSelected) {
                    const baseLat = chosen.lat ?? this.getPlaces()[0]?.lat ?? 16.0544;
                    const baseLng = chosen.lng ?? this.getPlaces()[0]?.lng ?? 108.2222;
                    nextPlaces = [{
                        id: `pl-ht-${chosen.id}`,
                        name: chosen.name,
                        category: 'hotel',
                        area: chosen.area,
                        address: chosen.address || chosen.area,
                        lat: baseLat,
                        lng: baseLng,
                        day: 1,
                        days: [1],
                        selected: true,
                        priceVnd: chosen.estimatedNightlyVnd,
                        priceNote: formatVnd(chosen.estimatedNightlyVnd),
                        highlight: chosen.reason || chosen.area,
                        transportHint: chosen.area,
                        durationMin: 30,
                        recommendedPeriod: 'afternoon'
                    }, ...nextPlaces];
                }
                const dayPrefs = this._plan.dayRoutePrefs ?? {};
                const { routes, updatedPlaces } = optimizeTripRoutes(nextPlaces, this._plan.request.days, dayPrefs);
                this._routes = routes;
                const withHotels: TripPlan = {
                    ...this._plan,
                    updatedAt: new Date().toISOString(),
                    hotels: nextHotels,
                    places: updatedPlaces,
                    itinerary: buildItineraryFromRoutes(this._plan, routes, currentLang())
                };
                this.persistPlan(this.recalcFlightHotelBudget(withHotels));
                this.renderView(`[data-select-hotel-id="${hotelId}"]`);
                showToast(t('toast.hotelSelected'), 'success');
            });
        });

        this.querySelectorAll<HTMLButtonElement>('[data-day-filter]').forEach(btn => {
            btn.addEventListener('click', () => {
                this._activeDay = Number(btn.dataset.dayFilter || 0);
                this._tlFocusedPlaceId = null;
                this.renderView(`[data-day-filter="${this._activeDay}"]`);
            });
        });

        this.querySelector('#btn-refresh-weather')?.addEventListener('click', () => {
            void this.refreshWeather(true);
        });

        this.querySelectorAll<HTMLButtonElement>('[data-tl-focus-id]').forEach(btn => {
            btn.addEventListener('click', () => {
                const placeId = btn.dataset.tlFocusId || null;
                if (!placeId) return;
                this._tlFocusedPlaceId = placeId;
                this.querySelectorAll<HTMLElement>('[data-tl-place-id]').forEach(li => {
                    li.classList.toggle('is-map-focused', li.dataset.tlPlaceId === placeId);
                });
                const tlMap = this.querySelector<TripMapElement>('#el-timeline-map');
                tlMap?.focusPlace(placeId);
            });
        });

        this.querySelectorAll<HTMLButtonElement>('[data-copy-addr]').forEach(btn => {
            btn.addEventListener('click', () => {
                const addr = btn.dataset.copyAddr || '';
                if (!addr) return;
                void navigator.clipboard?.writeText(addr)
                    .then(() => showToast(t('res.copiedAddr'), 'success'))
                    .catch(() => showToast(addr, 'info'));
            });
        });

        this.querySelectorAll<HTMLButtonElement>('[data-map-day]').forEach(btn => {
            btn.addEventListener('click', () => {
                this._mapDay = Number(btn.dataset.mapDay || 0);
                this._focusedPlaceId = null;
                this.renderView(`[data-map-day="${this._mapDay}"]`);
            });
        });

        this.querySelector<HTMLInputElement>('#tp-place-search')?.addEventListener('input', e => {
            this._placeSearch = (e.target as HTMLInputElement).value;
            this.renderView();
        });

        this.querySelector('#btn-open-add-place')?.addEventListener('click', () => {
            this._editingPlaceId = null;
            this._addPlaceOpen = true;
            this.renderView('#tp-add-online-search');
        });

        this.querySelectorAll<HTMLButtonElement>('[data-place-edit]').forEach(btn => {
            btn.addEventListener('click', () => {
                const id = btn.dataset.placeEdit || null;
                if (!id) return;
                this._editingPlaceId = id;
                this._addPlaceOpen = true;
                this.renderView('#tp-add-name');
            });
        });

        this.querySelector<HTMLSelectElement>('#tp-day-start-select')?.addEventListener('change', e => {
            if (!this._plan || this._mapDay <= 0) return;
            const startPlaceId = (e.target as HTMLSelectElement).value || undefined;
            const prevPrefs = this._plan.dayRoutePrefs || {};
            const nextPrefs = {
                ...prevPrefs,
                [this._mapDay]: { ...prevPrefs[this._mapDay], startPlaceId }
            };
            this.syncPlacesAndItinerary(this.getPlaces(), nextPrefs);
            this.renderView('#tp-day-start-select');
        });

        this.querySelector<HTMLInputElement>('#tp-day-return-hotel')?.addEventListener('change', e => {
            if (!this._plan || this._mapDay <= 0) return;
            const returnToHotel = (e.target as HTMLInputElement).checked;
            const prevPrefs = this._plan.dayRoutePrefs || {};
            const nextPrefs = {
                ...prevPrefs,
                [this._mapDay]: { ...prevPrefs[this._mapDay], returnToHotel }
            };
            this.syncPlacesAndItinerary(this.getPlaces(), nextPrefs);
            this.renderView('#tp-day-return-hotel');
        });

        this.querySelectorAll<HTMLButtonElement>('[data-place-remove]').forEach(btn => {
            btn.addEventListener('click', () => {
                if (!this._plan) return;
                const id = btn.dataset.placeRemove;
                if (!id) return;
                const nextPlaces = this.getPlaces().filter(p => p.id !== id);
                const nextHotels = this._plan.hotels.filter(h => h.id !== `ht-custom-${id}`);
                if (this._focusedPlaceId === id) this._focusedPlaceId = null;
                this.syncPlacesAndItinerary(nextPlaces, undefined, nextHotels);
                this.renderView('#btn-open-add-place');
                showToast(t('toast.placeRemoved'), 'info');
            });
        });

        this.bindAddPlaceDialog();

        this.querySelectorAll<HTMLButtonElement>('[data-place-cat]').forEach(btn => {
            btn.addEventListener('click', () => {
                const cat = btn.dataset.placeCat as PlaceFilter;
                if (cat) {
                    this._activeCategory = cat;
                    this.renderView(`[data-place-cat="${cat}"]`);
                }
            });
        });

        this.querySelectorAll<HTMLInputElement>('[data-place-toggle]').forEach(input => {
            input.addEventListener('change', () => {
                if (!this._plan) return;
                const id = input.dataset.placeToggle;
                const places = this.getPlaces();
                const target = places.find(p => p.id === id);
                if (!target) return;
                const maxDays = Math.max(1, this._plan.request.days || 1);
                const curDays = getPlaceDays(target, maxDays);
                let nextDays: number[];
                if (this._mapDay > 0) {
                    nextDays = input.checked
                        ? [...new Set([...curDays, this._mapDay])].sort((a, b) => a - b)
                        : curDays.filter(d => d !== this._mapDay);
                } else {
                    nextDays = input.checked ? [Math.min(maxDays, Math.max(1, target.day || 1))] : [];
                }
                const nextSelected = nextDays.length > 0;
                const nextPlaces = places.map(p => (p.id === id
                    ? { ...p, selected: nextSelected, day: nextDays[0] || p.day || 1, days: nextDays }
                    : p));
                this._focusedPlaceId = nextSelected ? target.id : null;
                this.syncPlacesAndItinerary(nextPlaces);
                this.renderView(`[data-place-toggle="${id}"]`);
            });
        });

        this.querySelectorAll<HTMLButtonElement>('[data-place-day-chip]').forEach(btn => {
            btn.addEventListener('click', () => {
                if (!this._plan) return;
                const id = btn.dataset.placeDayChip;
                const dayNum = Math.max(1, Number(btn.dataset.dayNum || 1));
                const places = this.getPlaces();
                const target = places.find(p => p.id === id);
                if (!target) return;
                const maxDays = Math.max(1, this._plan.request.days || 1);
                const curDays = getPlaceDays(target, maxDays);
                const nextDays = curDays.includes(dayNum)
                    ? curDays.filter(d => d !== dayNum)
                    : [...curDays, dayNum].sort((a, b) => a - b);
                const nextSelected = nextDays.length > 0;
                const nextPlaces = places.map(p => (p.id === id
                    ? { ...p, selected: nextSelected, day: nextDays[0] || p.day || 1, days: nextDays }
                    : p));
                this._focusedPlaceId = nextSelected ? target.id : null;
                this.syncPlacesAndItinerary(nextPlaces);
                this.renderView(`[data-place-day-chip="${id}"][data-day-num="${dayNum}"]`);
            });
        });

        this.querySelectorAll<HTMLButtonElement>('[data-place-focus]').forEach(btn => {
            btn.addEventListener('click', () => {
                const id = btn.dataset.placeFocus;
                if (!id) return;
                this._focusedPlaceId = id;
                this.querySelectorAll<HTMLElement>('.tp-place-row').forEach(row => {
                    const rowBtn = row.querySelector<HTMLElement>('[data-place-focus]');
                    row.classList.toggle('is-focused', rowBtn?.dataset.placeFocus === id);
                });
                const mapEl = this.querySelector<TripMapElement>('#el-trip-map');
                mapEl?.focusPlace(id);
            });
        });

        this.querySelector('#btn-map-optimize')?.addEventListener('click', () => {
            if (!this._plan) return;
            this._focusedPlaceId = null;
            this.syncPlacesAndItinerary(this.getPlaces());
            this.renderView('#btn-map-optimize');
            showToast(t('toast.routeOptimized'), 'success');
        });

        this.querySelector('#btn-map-apply')?.addEventListener('click', () => {
            if (!this._plan) return;
            this.syncPlacesAndItinerary(this.getPlaces());
            this._activeDay = this._mapDay;
            this._viewMode = 'timeline';
            this._activeTab = 'days';
            this._mobileMapMode = false;
            this.dispatchEvent(new CustomEvent('tp:open-timeline-view', { bubbles: true }));
            this.renderView();
            showToast(t('toast.routeApplied'), 'success');
        });

        this.querySelectorAll<HTMLInputElement>('[data-check-id]').forEach(input => {
            input.addEventListener('change', () => {
                if (!this._plan) return;
                const id = input.dataset.checkId;
                const updated: TripPlan = {
                    ...this._plan,
                    updatedAt: new Date().toISOString(),
                    checklist: this._plan.checklist.map(item =>
                        item.id === id ? { ...item, done: input.checked } : item
                    )
                };
                this.persistPlan(updated);
                this.renderView(`[data-check-id="${id}"]`);
            });
        });

        this.querySelector('#btn-res-save')?.addEventListener('click', () => {
            if (!this._plan) return;
            const prev = this._plan;
            const planToSave = this.mergeInlineInputsIntoPlan(prev);
            this._plan = planToSave;
            const changedDisplay = planToSave.budget.totalVnd !== prev.budget.totalVnd
                || planToSave.request.days !== prev.request.days
                || planToSave.request.adults !== prev.request.adults
                || planToSave.request.children !== prev.request.children
                || planToSave.request.departDate !== prev.request.departDate
                || planToSave.request.returnDate !== prev.request.returnDate
                || planToSave.request.origin !== prev.request.origin
                || planToSave.request.destination !== prev.request.destination;
            if (changedDisplay) {
                this.renderView('#btn-res-save');
            }
            this.dispatchEvent(new CustomEvent('tp:save-plan', { bubbles: true, detail: planToSave }));
        });

        const closeExportMenu = () => {
            this.querySelectorAll<HTMLDetailsElement>('.tp-export-dropdown').forEach(d => { d.open = false; });
        };

        this.querySelectorAll<HTMLButtonElement>('[data-res-action="md"]').forEach(btn => {
            btn.addEventListener('click', async () => {
                if (!this._plan) return;
                closeExportMenu();
                try {
                    await navigator.clipboard.writeText(exportPlanToMarkdown(this._plan));
                    showToast(t('toast.copiedMd'), 'success');
                } catch {
                    showToast(t('toast.copyFailed'), 'error');
                }
            });
        });

        this.querySelector('#btn-res-gsheet')?.addEventListener('click', () => {
            if (!this._plan) return;
            closeExportMenu();
            const bytes = buildGoogleSheetXlsx(this._plan, currentLang());
            const blob = new Blob([bytes.buffer as ArrayBuffer], {
                type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
            });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `du-hi-${this._plan.request.departDate || 'sheet'}.xlsx`;
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            const tsv = buildGoogleSheetsTsv(this._plan, currentLang());
            void navigator.clipboard?.writeText(tsv).catch(() => undefined);
            window.open('https://sheets.new', '_blank', 'noopener,noreferrer');
            showToast(t('toast.openedGSheets'), 'success');
        });

        this.querySelectorAll<HTMLButtonElement>('[data-res-action="json"]').forEach(btn => {
            btn.addEventListener('click', () => {
                if (!this._plan) return;
                closeExportMenu();
                const json = serializeSingleTripExport(this._plan);
                const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `trip-${this._plan.request.departDate || 'plan'}.json`;
                a.click();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
                showToast(t('toast.exportedJson'), 'success');
            });
        });

        this.querySelectorAll<HTMLButtonElement>('[data-res-action="print"]').forEach(btn => {
            btn.addEventListener('click', () => {
                closeExportMenu();
                window.print();
            });
        });
    }

    private bindAddPlaceDialog(): void {
        const addDlg = this.querySelector<HTMLDialogElement>('#tp-add-place-dialog');
        if (!addDlg || !this._plan) return;

        const closeAdd = () => {
            if (this._onlineSearchTimer) {
                window.clearTimeout(this._onlineSearchTimer);
                this._onlineSearchTimer = null;
            }
            this._onlineSearchSeq++;
            this._onlineSearchCtrl?.abort();
            this._onlineSearchCtrl = null;
            this._addPlaceOpen = false;
            this._editingPlaceId = null;
            if (addDlg.open) addDlg.close();
            this.renderView('#btn-open-add-place');
        };

        addDlg.addEventListener('cancel', e => {
            e.preventDefault();
            closeAdd();
        });
        addDlg.addEventListener('click', e => {
            if (e.target === addDlg) closeAdd();
        });
        this.querySelector('#btn-add-place-close')?.addEventListener('click', closeAdd);
        this.querySelector('#btn-add-place-cancel')?.addEventListener('click', closeAdd);

        const catSel = this.querySelector<HTMLSelectElement>('#tp-add-cat');
        const hotelExtra = this.querySelector<HTMLElement>('#tp-add-hotel-extra');
        catSel?.addEventListener('change', () => {
            if (hotelExtra) hotelExtra.hidden = catSel.value !== 'hotel';
        });

        const onlineInput = this.querySelector<HTMLInputElement>('#tp-add-online-search');
        const resultsBox = this.querySelector<HTMLElement>('#tp-add-online-results');
        if (onlineInput && resultsBox && this._plan) {
            const destName = this._plan.request.destination;
            const citySeed = findCityEntry(destName);
            const fallbackLat = this.getPlaces()[0]?.lat ?? citySeed?.lat ?? 16.0544;
            const fallbackLng = this.getPlaces()[0]?.lng ?? citySeed?.lng ?? 108.2222;
            onlineInput.addEventListener('keydown', e => {
                if (e.key === 'Escape' && !resultsBox.hidden) {
                    e.preventDefault();
                    e.stopPropagation();
                    resultsBox.hidden = true;
                }
            });
            onlineInput.addEventListener('input', () => {
                if (this._onlineSearchTimer) window.clearTimeout(this._onlineSearchTimer);
                this._onlineSearchCtrl?.abort();
                this._onlineSearchCtrl = null;
                const seq = ++this._onlineSearchSeq;
                const q = onlineInput.value.trim();
                if (q.length < 2) {
                    resultsBox.hidden = true;
                    resultsBox.innerHTML = '';
                    return;
                }
                resultsBox.hidden = false;
                resultsBox.innerHTML = `<div class="tp-online-msg">${escapeHtml(t('map.onlineSearching'))}</div>`;
                this._onlineSearchTimer = window.setTimeout(async () => {
                    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
                    this._onlineSearchCtrl = ctrl;
                    const hits = await searchPlacesInCity(q, destName, fallbackLat, fallbackLng, currentLang(), ctrl?.signal);
                    if (seq !== this._onlineSearchSeq || !addDlg.open || onlineInput.value.trim() !== q) return;
                    if (hits.length === 0) {
                        resultsBox.innerHTML = `<div class="tp-online-msg">${escapeHtml(t('map.onlineEmpty'))}</div>`;
                        return;
                    }
                    resultsBox.innerHTML = hits.map((h, i) => `
                        <button type="button" class="tp-online-item" role="option" data-nom-idx="${i}">
                            <strong>${escapeHtml(h.name)}</strong>
                            <span class="tp-online-type">${escapeHtml(h.typeLabel)}</span>
                            <small class="tp-muted">${escapeHtml(h.address)}</small>
                        </button>
                    `).join('');
                    resultsBox.querySelectorAll<HTMLButtonElement>('[data-nom-idx]').forEach(btn => {
                        btn.addEventListener('click', () => {
                            const hit = hits[Number(btn.dataset.nomIdx || 0)];
                            if (!hit) return;
                            const setVal = (id: string, v: string) => {
                                const el = this.querySelector<HTMLInputElement | HTMLSelectElement>(`#${id}`);
                                if (el) el.value = v;
                            };
                            setVal('tp-add-name', hit.name);
                            setVal('tp-add-area', hit.area);
                            setVal('tp-add-address', hit.address);
                            setVal('tp-add-cat', hit.category);
                            setVal('tp-add-lat', hit.lat.toFixed(5));
                            setVal('tp-add-lng', hit.lng.toFixed(5));
                            if (hotelExtra) hotelExtra.hidden = hit.category !== 'hotel';
                            resultsBox.hidden = true;
                            resultsBox.innerHTML = '';
                            onlineInput.value = hit.name;
                            showToast(t('map.onlineSelected'), 'success');
                        });
                    });
                }, 400);
            });
        }

        this.querySelector<HTMLFormElement>('#tp-add-place-form')?.addEventListener('submit', async e => {
            e.preventDefault();
            if (!this._plan) return;
            const val = (id: string) => (this.querySelector(`#${id}`) as HTMLInputElement | HTMLSelectElement | null)?.value?.trim() ?? '';
            const rawLat = val('tp-add-lat');
            const rawLng = val('tp-add-lng');
            const input: CustomPlaceInput = {
                name: val('tp-add-name'),
                category: (val('tp-add-cat') as PlaceCategory) || 'food',
                area: val('tp-add-area'),
                address: val('tp-add-address'),
                priceVnd: Number(val('tp-add-price')) || 0,
                highlight: val('tp-add-highlight'),
                day: Number(val('tp-add-day')) || 1,
                lat: rawLat ? Number(rawLat) : null,
                lng: rawLng ? Number(rawLng) : null,
                stars: val('tp-add-stars') || '4★',
                hasBidet: Boolean((this.querySelector('#tp-add-bidet') as HTMLInputElement | null)?.checked)
            };

            const check = validateCustomPlace(input);
            const errEl = this.querySelector<HTMLElement>('#tp-add-error');
            if (!check.valid) {
                if (errEl) {
                    errEl.hidden = false;
                    errEl.textContent = t(check.errorKey || 'map.addErrName');
                }
                this.querySelector<HTMLElement>('#tp-add-name')?.focus();
                return;
            }

            const isLocal = typeof location !== 'undefined' && /^(localhost|127\.0\.0\.1)$/i.test(location.hostname);
            const isStaticMode = (typeof __TP_STATIC_MODE__ !== 'undefined' && __TP_STATIC_MODE__) || !isLocal;
            if (!isStaticMode && (input.lat === null || input.lng === null)) {
                const q = [input.name, input.address || input.area, this._plan.request.destination].filter(Boolean).join(', ');
                try {
                    const res = await fetch(`/api/geocode?q=${encodeURIComponent(q)}`);
                    const data = await res.json() as { found?: boolean; lat?: number; lng?: number };
                    if (data.found && Number.isFinite(data.lat) && Number.isFinite(data.lng)) {
                        input.lat = data.lat!;
                        input.lng = data.lng!;
                    }
                } catch {}
            }

            const existing = this.getPlaces();
            const editingId = this._editingPlaceId;
            let nextPlaces: TripPlace[];
            let nextHotels = this._plan.hotels;
            let focusId: string;

            if (editingId) {
                const updatedOne = createCustomPlace(input, existing, currentLang());
                nextPlaces = existing.map(p => p.id === editingId ? { ...updatedOne, id: editingId, selected: p.selected, isCustom: p.isCustom } : p);
                focusId = editingId;
            } else {
                const newPlace = createCustomPlace(input, existing, currentLang());
                nextPlaces = [newPlace, ...existing];
                if (newPlace.category === 'hotel') {
                    nextHotels = [createCustomHotelOption(newPlace, input, this._plan, currentLang()), ...this._plan.hotels];
                }
                focusId = newPlace.id;
            }

            this._focusedPlaceId = focusId;
            this._addPlaceOpen = false;
            this._editingPlaceId = null;
            if (addDlg.open) addDlg.close();

            this.syncPlacesAndItinerary(nextPlaces, undefined, nextHotels);
            this.renderView(`[data-place-focus="${focusId}"]`);
            showToast(t(editingId ? 'toast.placeUpdated' : 'toast.placeAdded'), 'success');
        });
    }

    private renderInlineCalendarHost(): void {
        const host = this.querySelector<HTMLElement>('#tp-inline-cal-host');
        if (!host || !this._plan) return;
        const departIso = this.querySelector<HTMLInputElement>('#tp-inline-depart')?.value || this._plan.request.departDate;
        const returnIso = this.querySelector<HTMLInputElement>('#tp-inline-return')?.value || this._plan.request.returnDate;
        host.innerHTML = renderCalendarPopover(this._inlineCal, departIso, returnIso);
        this.bindInlineCalendarPopover();
    }

    private setInlineDatePair(departIso: string, returnIso: string): void {
        const depEl = this.querySelector<HTMLInputElement>('#tp-inline-depart');
        const retEl = this.querySelector<HTMLInputElement>('#tp-inline-return');
        const depDisp = this.querySelector<HTMLInputElement>('#tp-inline-depart-display');
        const retDisp = this.querySelector<HTMLInputElement>('#tp-inline-return-display');
        if (depEl) depEl.value = departIso;
        if (retEl) retEl.value = returnIso;
        if (depDisp) depDisp.value = formatDisplayDate(departIso);
        if (retDisp) retDisp.value = formatDisplayDate(returnIso);
        const sumEl = this.querySelector<HTMLElement>('#tp-inline-summary');
        if (sumEl) {
            const days = Math.max(1, calcDaysBetween(departIso, returnIso));
            const ad = Math.max(1, Number(this.querySelector<HTMLInputElement>('#tp-inline-adults')?.value || this._plan?.request.adults || 2));
            const ch = Math.max(0, Number(this.querySelector<HTMLInputElement>('#tp-inline-children')?.value || this._plan?.request.children || 0));
            sumEl.textContent = `${days} ${t('res.metaDays')} · ${ad + ch} ${t('res.metaGuests')}`;
        }
    }

    private bindInlineCalendarEvents(): void {
        const openCal = (picking: 'depart' | 'return') => {
            if (document.activeElement instanceof HTMLElement) {
                document.activeElement.blur();
            }
            const targetIso = picking === 'return'
                ? (this.querySelector<HTMLInputElement>('#tp-inline-return')?.value || this._plan?.request.returnDate || '')
                : (this.querySelector<HTMLInputElement>('#tp-inline-depart')?.value || this._plan?.request.departDate || '');
            const dt = new Date(`${targetIso}T00:00:00`);
            const ref = Number.isNaN(dt.getTime()) ? new Date() : dt;
            this._inlineCal = { open: true, picking, viewYear: ref.getFullYear(), viewMonth: ref.getMonth() };
            this.renderInlineCalendarHost();
            const pop = this.querySelector<HTMLElement>('#tp-cal-popover');
            if (pop) {
                pop.focus({ preventScroll: true });
                if (window.innerWidth > 768) {
                    pop.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                }
            }
        };

        this.querySelectorAll<HTMLButtonElement>('[data-inline-cal]').forEach(btn => {
            btn.addEventListener('click', e => {
                e.preventDefault();
                e.stopPropagation();
                const mode = btn.dataset.inlineCal === 'return' ? 'return' : 'depart';
                if (this._inlineCal.open && this._inlineCal.picking === mode) {
                    this._inlineCal = { ...this._inlineCal, open: false };
                    this.renderInlineCalendarHost();
                } else {
                    openCal(mode);
                }
            });
        });

        const depDisp = this.querySelector<HTMLInputElement>('#tp-inline-depart-display');
        const retDisp = this.querySelector<HTMLInputElement>('#tp-inline-return-display');
        depDisp?.addEventListener('click', () => {
            if (!this._inlineCal.open || this._inlineCal.picking !== 'depart') openCal('depart');
        });
        retDisp?.addEventListener('click', () => {
            if (!this._inlineCal.open || this._inlineCal.picking !== 'return') openCal('return');
        });
        depDisp?.addEventListener('blur', () => {
            const parsed = parseDisplayDate(depDisp.value);
            const curRet = this.querySelector<HTMLInputElement>('#tp-inline-return')?.value || '';
            if (parsed) {
                const nextRet = curRet && curRet >= parsed ? curRet : addDaysToIso(parsed, 3);
                this.setInlineDatePair(parsed, nextRet);
            } else if (this._plan) {
                depDisp.value = formatDisplayDate(this._plan.request.departDate);
            }
        });
        retDisp?.addEventListener('blur', () => {
            const parsed = parseDisplayDate(retDisp.value);
            const curDep = this.querySelector<HTMLInputElement>('#tp-inline-depart')?.value || '';
            if (parsed && (!curDep || parsed >= curDep)) {
                this.setInlineDatePair(curDep || parsed, parsed);
            } else if (this._plan) {
                retDisp.value = formatDisplayDate(this._plan.request.returnDate);
            }
        });

        this.bindInlineCalendarPopover();
    }

    private bindInlineCalendarPopover(): void {
        const host = this.querySelector<HTMLElement>('#tp-inline-cal-host');
        if (!host) return;
        host.querySelectorAll<HTMLButtonElement>('[data-cal-nav]').forEach(btn => {
            btn.addEventListener('click', () => {
                const delta = Number(btn.dataset.calNav || 0);
                const next = new Date(this._inlineCal.viewYear, this._inlineCal.viewMonth + delta, 1);
                this._inlineCal = { ...this._inlineCal, viewYear: next.getFullYear(), viewMonth: next.getMonth() };
                this.renderInlineCalendarHost();
            });
        });
        host.querySelector<HTMLButtonElement>('#btn-cal-close')?.addEventListener('click', () => {
            this._inlineCal = { ...this._inlineCal, open: false };
            this.renderInlineCalendarHost();
        });
        host.querySelector<HTMLElement>('#tp-cal-backdrop')?.addEventListener('click', () => {
            this._inlineCal = { ...this._inlineCal, open: false };
            this.renderInlineCalendarHost();
        });
        host.querySelector<HTMLElement>('#tp-cal-popover')?.addEventListener('keydown', e => {
            if (e.key === 'Escape') {
                this._inlineCal = { ...this._inlineCal, open: false };
                this.renderInlineCalendarHost();
            }
        });
        host.querySelectorAll<HTMLButtonElement>('[data-cal-preset]').forEach(btn => {
            btn.addEventListener('click', () => {
                const preset = btn.dataset.calPreset || '3n';
                const curDep = this.querySelector<HTMLInputElement>('#tp-inline-depart')?.value || this._plan?.request.departDate || '';
                const res = applyCalendarPreset(preset, curDep);
                this.setInlineDatePair(res.departDate, res.returnDate);
                const dt = new Date(`${res.departDate}T00:00:00`);
                this._inlineCal = { open: false, picking: 'depart', viewYear: dt.getFullYear(), viewMonth: dt.getMonth() };
                this.renderInlineCalendarHost();
            });
        });
        host.querySelectorAll<HTMLButtonElement>('[data-cal-date]').forEach(btn => {
            btn.addEventListener('click', () => {
                const iso = btn.dataset.calDate || '';
                if (!iso) return;
                const curDep = this.querySelector<HTMLInputElement>('#tp-inline-depart')?.value || '';
                const curRet = this.querySelector<HTMLInputElement>('#tp-inline-return')?.value || '';
                if (this._inlineCal.picking === 'depart' || !curDep || iso < curDep) {
                    const nextRet = curRet && curRet >= iso ? curRet : addDaysToIso(iso, 3);
                    this.setInlineDatePair(iso, nextRet);
                    this._inlineCal = { ...this._inlineCal, picking: 'return' };
                    this.renderInlineCalendarHost();
                } else {
                    this.setInlineDatePair(curDep, iso);
                    this._inlineCal = { ...this._inlineCal, open: false, picking: 'depart' };
                    this.renderInlineCalendarHost();
                }
            });
        });
    }

    private recalcFlightHotelBudget(plan: TripPlan): TripPlan {
        const isEn = currentLang() === 'en';
        const guests = Math.max(1, (plan.request.adults || 1) + (plan.request.children || 0));
        const nights = Math.max(1, (plan.request.days || 2) - 1);
        const rooms = Math.max(1, plan.request.hotelRooms || Math.ceil(guests / 2));
        const outFl = plan.flights.find(f => f.selected) || plan.flights[0] || null;
        const retFl = (plan.returnFlights || []).find(f => f.selected) || (plan.returnFlights || [])[0] || null;
        const chosenHotels = plan.hotels.filter(h => h.selected);
        const nightUnit = isEn ? 'nights' : 'đêm';
        const roomUnit = isEn ? 'rooms' : 'phòng';

        const nextItems = (plan.budget.items || []).map(item => {
            if (/máy bay|flight|vé bay/i.test(item.label) && outFl) {
                const sum = Number(outFl.estimatedPriceVnd || 0) + Number(retFl?.estimatedPriceVnd || 0);
                return {
                    ...item,
                    amountVnd: sum,
                    subItems: [
                        { label: `${t('flight.departingLeg')}: ${outFl.airline} (${outFl.departureTime})`, amountVnd: Number(outFl.estimatedPriceVnd || 0) },
                        ...(retFl ? [{ label: `${t('flight.returnLeg')}: ${retFl.airline} (${retFl.departureTime})`, amountVnd: Number(retFl.estimatedPriceVnd || 0) }] : [])
                    ]
                };
            }
            if (/khách sạn|hotel|lưu trú|stay/i.test(item.label)) {
                const hotelSum = chosenHotels.reduce((s, h) => s + Number(h.totalEstimatedVnd || 0), 0);
                return {
                    ...item,
                    amountVnd: hotelSum,
                    subItems: chosenHotels.map(h => ({
                        label: `${h.name} (${nights} ${nightUnit} × ${rooms} ${roomUnit})`,
                        amountVnd: Number(h.totalEstimatedVnd || 0)
                    }))
                };
            }
            if (/di chuyển|transport/i.test(item.label)) {
                return { ...item, amountVnd: Math.ceil(Number(item.amountVnd || 0) / 100000) * 100000 };
            }
            return item;
        });
        const totalVnd = nextItems.reduce((sum, it) => sum + Number(it.amountVnd || 0), 0);
        return {
            ...plan,
            budget: {
                ...plan.budget,
                items: nextItems,
                totalVnd,
                perPersonVnd: Math.round(totalVnd / guests)
            }
        };
    }

    private buildTripHeadline(days: number, destination: string): string {
        return currentLang() === 'en'
            ? `${days}-Day ${destination} Itinerary`
            : `Hành trình ${days} ngày khám phá ${destination}`;
    }

    private buildTripSummary(req: TripPlan['request']): string {
        const guests = Math.max(1, (req.adults || 0) + (req.children || 0));
        const dep = formatDateDdMmYyyy(req.departDate);
        const ret = formatDateDdMmYyyy(req.returnDate);
        return currentLang() === 'en'
            ? `${req.origin} → ${req.destination} · ${req.days} days, ${guests} guests (${dep} — ${ret})`
            : `${req.origin} → ${req.destination} · ${req.days} ngày, ${guests} khách (${dep} — ${ret})`;
    }

    private mergeInlineInputsIntoPlan(base: TripPlan): TripPlan {
        const origEl = this.querySelector<HTMLInputElement>('#tp-inline-origin');
        const destEl = this.querySelector<HTMLInputElement>('#tp-inline-dest');
        if (!origEl && !destEl) return base;
        const nextOrigin = resolveValidCity(origEl?.value || '', base.request.origin, currentLang());
        const nextDest = resolveValidCity(destEl?.value || '', base.request.destination, currentLang());
        const depDisp = this.querySelector<HTMLInputElement>('#tp-inline-depart-display')?.value.trim() || '';
        const retDisp = this.querySelector<HTMLInputElement>('#tp-inline-return-display')?.value.trim() || '';
        const departInput = parseDisplayDate(depDisp) || this.querySelector<HTMLInputElement>('#tp-inline-depart')?.value.trim() || base.request.departDate;
        const returnInput = parseDisplayDate(retDisp) || this.querySelector<HTMLInputElement>('#tp-inline-return')?.value.trim() || base.request.returnDate;
        const rawDays = calcDaysBetween(departInput, returnInput);
        const days = rawDays >= 1 ? Math.min(14, rawDays) : base.request.days;
        const adults = Math.max(1, Math.min(12, Number(this.querySelector<HTMLInputElement>('#tp-inline-adults')?.value || base.request.adults || 2)));
        const children = Math.max(0, Math.min(8, Number(this.querySelector<HTMLInputElement>('#tp-inline-children')?.value ?? base.request.children ?? 0)));
        const routeChanged = nextOrigin.trim().toLowerCase() !== base.request.origin.trim().toLowerCase()
            || nextDest.trim().toLowerCase() !== base.request.destination.trim().toLowerCase();
        const nextDepart = rawDays >= 1 ? departInput : base.request.departDate;
        const nextReturn = rawDays >= 1 ? returnInput : base.request.returnDate;
        const datesChanged = days !== base.request.days || nextDepart !== base.request.departDate || nextReturn !== base.request.returnDate;
        const prevGuests = Math.max(1, (base.request.adults || 0) + (base.request.children || 0));
        const nextGuests = Math.max(1, adults + children);
        const guestsChanged = nextGuests !== prevGuests;
        const nextRequest: TripPlan['request'] = {
            ...base.request,
            origin: nextOrigin,
            destination: nextDest,
            departDate: nextDepart,
            returnDate: nextReturn,
            days,
            adults,
            children
        };
        let nextPlan: TripPlan = {
            ...base,
            id: routeChanged ? `trip-${Date.now()}` : base.id,
            headline: this.buildTripHeadline(days, nextDest),
            summary: this.buildTripSummary(nextRequest),
            updatedAt: new Date().toISOString(),
            request: nextRequest
        };
        if (datesChanged || guestsChanged) {
            const rooms = Math.max(1, Number(base.request.hotelRooms || 1));
            const startMs = Date.parse(`${nextDepart}T00:00:00Z`);
            const nextNights = Math.max(1, days - 1);
            const guestRatio = nextGuests / prevGuests;
            const dayRatio = days / Math.max(1, base.request.days);
            const nextFlights = guestsChanged
                ? base.flights.map(f => ({ ...f, estimatedPriceVnd: Math.round(f.estimatedPriceVnd * guestRatio) }))
                : base.flights;
            const nextReturnFlights = guestsChanged
                ? (base.returnFlights || []).map(f => ({ ...f, estimatedPriceVnd: Math.round(f.estimatedPriceVnd * guestRatio) }))
                : (base.returnFlights || []);
            const nextHotels = base.hotels.map(h => ({
                ...h,
                totalEstimatedVnd: h.estimatedNightlyVnd > 0 ? h.estimatedNightlyVnd * nextNights * rooms : h.totalEstimatedVnd
            }));
            const scaledBudgetItems = (base.budget.items || []).map(item => {
                if (/máy bay|flight|vé bay|khách sạn|hotel|lưu trú|stay/i.test(item.label)) return item;
                const scaled = Math.round(item.amountVnd * dayRatio * guestRatio);
                return /di chuyển|transport/i.test(item.label)
                    ? { ...item, amountVnd: Math.ceil(scaled / 100000) * 100000 }
                    : { ...item, amountVnd: scaled };
            });
            let nextPlaces = this.getPlaces();
            let nextItinerary = base.itinerary;
            if (datesChanged) {
                const prevLastDay = Math.max(1, base.request.days || 1);
                const clampedPlaces = nextPlaces.map(p => {
                    const isReturnAirport = p.category === 'airport' && (
                        p.id.includes('return')
                        || p.day === prevLastDay
                        || (Array.isArray(p.days) && p.days.includes(prevLastDay))
                    );
                    if (isReturnAirport) {
                        return { ...p, day: days, days: p.selected ? [days] : [] };
                    }
                    const nextDay = Math.min(days, Math.max(1, p.day || 1));
                    const nextDays = Array.isArray(p.days)
                        ? [...new Set(p.days.map(d => Math.min(days, Math.max(1, d))))].sort((a, b) => a - b)
                        : (p.selected ? [nextDay] : []);
                    return { ...p, day: nextDays[0] || nextDay, days: p.selected ? nextDays : [] };
                });
                const { routes, updatedPlaces } = optimizeTripRoutes(clampedPlaces, days, base.dayRoutePrefs || {});
                this._routes = routes;
                nextPlaces = updatedPlaces;
                const draftForItin: TripPlan = { ...nextPlan, hotels: nextHotels, places: updatedPlaces };
                nextItinerary = buildItineraryFromRoutes(draftForItin, routes, currentLang()).map((d, idx) => ({
                    ...d,
                    date: Number.isFinite(startMs) ? new Date(startMs + idx * 86400000).toISOString().slice(0, 10) : d.date
                }));
            }
            nextPlan = this.recalcFlightHotelBudget({
                ...nextPlan,
                flights: nextFlights,
                returnFlights: nextReturnFlights,
                hotels: nextHotels,
                places: nextPlaces,
                itinerary: nextItinerary,
                budget: { ...base.budget, items: scaledBudgetItems }
            });
        }
        return nextPlan;
    }

    private applyInlineTripEdit(): void {
        if (!this._plan) return;
        const nextOrigin = resolveValidCity(
            this.querySelector<HTMLInputElement>('#tp-inline-origin')?.value || '',
            this._plan.request.origin,
            currentLang()
        );
        const nextDest = resolveValidCity(
            this.querySelector<HTMLInputElement>('#tp-inline-dest')?.value || '',
            this._plan.request.destination,
            currentLang()
        );
        const depDisp = this.querySelector<HTMLInputElement>('#tp-inline-depart-display')?.value.trim() || '';
        const retDisp = this.querySelector<HTMLInputElement>('#tp-inline-return-display')?.value.trim() || '';
        const departInput = parseDisplayDate(depDisp) || this.querySelector<HTMLInputElement>('#tp-inline-depart')?.value.trim() || this._plan.request.departDate;
        const returnInput = parseDisplayDate(retDisp) || this.querySelector<HTMLInputElement>('#tp-inline-return')?.value.trim() || this._plan.request.returnDate;
        const adults = Math.max(1, Math.min(12, Number(this.querySelector<HTMLInputElement>('#tp-inline-adults')?.value || this._plan.request.adults || 2)));
        const children = Math.max(0, Math.min(8, Number(this.querySelector<HTMLInputElement>('#tp-inline-children')?.value ?? 0)));

        const nextDays = calcDaysBetween(departInput, returnInput);
        if (!departInput || !returnInput || nextDays < 1) {
            showToast(t('res.inlineInvalidDate'), 'warn');
            return;
        }
        this._inlineCal = { ...this._inlineCal, open: false };

        const sameCity = (a: string, b: string): boolean => {
            const ca = findCityEntry(a);
            const cb = findCityEntry(b);
            if (ca && cb) return ca.iata === cb.iata;
            return a.trim().toLowerCase() === b.trim().toLowerCase();
        };

        const routeChanged = !sameCity(nextOrigin, this._plan.request.origin)
            || !sameCity(nextDest, this._plan.request.destination);

        const nextRequest = {
            ...this._plan.request,
            origin: nextOrigin,
            destination: nextDest,
            departDate: departInput,
            returnDate: returnInput,
            days: Math.min(14, nextDays),
            adults,
            children,
            lang: currentLang()
        };

        const datesChanged = departInput !== this._plan.request.departDate
            || returnInput !== this._plan.request.returnDate;

        if (routeChanged || datesChanged) {
            this.dispatchEvent(new CustomEvent('tp:submit-trip', { bubbles: true, detail: nextRequest }));
            return;
        }

        const startMs = Date.parse(`${departInput}T00:00:00Z`);
        const nextNights = Math.max(1, nextRequest.days - 1);
        const prevGuests = Math.max(1, this._plan.request.adults + this._plan.request.children);
        const nextGuests = Math.max(1, adults + children);
        const guestRatio = nextGuests / prevGuests;

        const nextFlights = this._plan.flights.map(f => ({
            ...f,
            estimatedPriceVnd: Math.round(f.estimatedPriceVnd * guestRatio)
        }));
        const nextReturnFlights = (this._plan.returnFlights || []).map(f => ({
            ...f,
            estimatedPriceVnd: Math.round(f.estimatedPriceVnd * guestRatio)
        }));
        const rooms = Math.max(1, Number(this._plan.request.hotelRooms || 1));
        const nextHotels = this._plan.hotels.map(h => ({
            ...h,
            totalEstimatedVnd: h.estimatedNightlyVnd > 0 ? h.estimatedNightlyVnd * nextNights * rooms : h.totalEstimatedVnd
        }));

        const dayRatio = nextRequest.days / Math.max(1, this._plan.request.days);
        const scaledBudgetItems = (this._plan.budget.items || []).map(item => {
            if (/máy bay|flight|vé bay|khách sạn|hotel|lưu trú|stay/i.test(item.label)) return item;
            const scaled = Math.round(item.amountVnd * dayRatio * guestRatio);
            return /di chuyển|transport/i.test(item.label)
                ? { ...item, amountVnd: Math.ceil(scaled / 100000) * 100000 }
                : { ...item, amountVnd: scaled };
        });

        const prevLastDay = Math.max(1, this._plan.request.days || 1);
        const clampedPlaces = this.getPlaces().map(p => {
            const isReturnAirport = p.category === 'airport' && (
                p.id.includes('return')
                || p.day === prevLastDay
                || (Array.isArray(p.days) && p.days.includes(prevLastDay))
            );
            if (isReturnAirport) {
                return {
                    ...p,
                    day: nextRequest.days,
                    days: p.selected ? [nextRequest.days] : []
                };
            }
            const nextDay = Math.min(nextRequest.days, Math.max(1, p.day || 1));
            const nextDays = Array.isArray(p.days)
                ? [...new Set(p.days.map(d => Math.min(nextRequest.days, Math.max(1, d))))].sort((a, b) => a - b)
                : (p.selected ? [nextDay] : []);
            return {
                ...p,
                day: nextDays[0] || nextDay,
                days: p.selected ? nextDays : []
            };
        });
        const { routes, updatedPlaces } = optimizeTripRoutes(clampedPlaces, nextRequest.days, this._plan.dayRoutePrefs || {});
        this._routes = routes;
        const basePlan: TripPlan = {
            ...this._plan,
            headline: this.buildTripHeadline(nextRequest.days, nextRequest.destination),
            summary: this.buildTripSummary(nextRequest),
            updatedAt: new Date().toISOString(),
            request: nextRequest,
            flights: nextFlights,
            returnFlights: nextReturnFlights,
            hotels: nextHotels,
            places: updatedPlaces,
            budget: { ...this._plan.budget, items: scaledBudgetItems }
        };
        const syncedItinerary = buildItineraryFromRoutes(basePlan, routes, currentLang()).map((d, idx) => ({
            ...d,
            date: new Date(startMs + idx * 86400000).toISOString().slice(0, 10)
        }));
        const updated = this.recalcFlightHotelBudget({
            ...basePlan,
            itinerary: syncedItinerary
        });

        const toastMsg = `${t('res.inlineUpdated')} (${nextRequest.days} ${t('res.metaDays')} · ${nextGuests} ${t('res.metaGuests')})`;
        this.dispatchEvent(new CustomEvent('tp:inline-loading-update', {
            bubbles: true,
            detail: { plan: updated, toastMsg }
        }));
    }
}

export function registerItineraryViewElement(): void {
    defineElement('tp-itinerary-view', ItineraryViewElement);
}
