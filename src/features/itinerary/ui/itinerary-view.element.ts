import { CoreElement, currentLang, defineElement } from '../../../core';
import type { OptimizedDayRoute, PlaceCategory, TripPlan } from '../../../core';
import { HotelBoundsCache, type HotelFilterState } from '../../hotel';
import { type FlightFilterState, type FlightLegTab, type PriceDisplayMode } from '../../transport';
import { type CalendarViewState } from '../../trip-form';
import { type BudgetPanelSide, type TimelineMobilePane } from './renderers/itinerary-days.renderer';
import { type PlaceFilter, type PlaceHoursFilter } from './renderers/itinerary-map-tab.renderer';
import { syncGliders } from '../../../core/ui/glider.helper';
import { localizePlanFromCatalog } from '../../../services/bilingual-catalog.service';
import { buildItineraryFromRoutes } from '../domain/route-optimizer';
import { PlanStateMethods } from './controllers/plan-state.controller';
import { SearchMethods } from './controllers/search.controller';
import { AsyncDataMethods } from './controllers/async-data.controller';
import { RenderMethods } from './controllers/render.controller';
import { MarkupMethods } from './controllers/markup.controller';
import { CalendarMethods } from './controllers/calendar.controller';
import { TripMergeMethods } from './controllers/trip-merge.controller';
import { TripEditMethods } from './controllers/trip-edit.controller';
import { BindCoreMethods } from './bindings/bind-core';
import { BindFlightsMethods } from './bindings/bind-flights';
import { BindHotelsMethods } from './bindings/bind-hotels';
import { BindHotelFiltersMethods } from './bindings/bind-hotel-filters';
import { BindTimelineMethods } from './bindings/bind-timeline';
import { BindPlacesMethods } from './bindings/bind-places';
import { BindAddPlaceSearchMethods } from './bindings/bind-add-place-search';
import { BindAddPlaceMethods } from './bindings/bind-add-place';

export type TabKey = 'flights' | 'hotels' | 'days' | 'map' | 'budget' | 'sources';

export interface AddPlaceUi {
    hotelExtra: HTMLElement | null;
    imgUrlInput: HTMLInputElement | null;
    refreshSampleButtons: (cat: PlaceCategory, activeUrl?: string) => void;
    updatePreviewSrc: (url?: string) => void;
}

class ItineraryViewBase extends CoreElement {
    _plan: TripPlan | null = null;
    _activeTab: TabKey = 'flights';
    _activeDay = 0;
    _mapDay = 0;
    _activeCategory: PlaceFilter = 'all';
    _placeHoursFilter: PlaceHoursFilter = 'all';
    _placeSearch = '';
    _tlBudgetSide: BudgetPanelSide = ItineraryViewBase.loadBudgetSide();
    _tlMobilePane: TimelineMobilePane = 'schedule';
    _focusedPlaceId: string | null = null;
    _routes: OptimizedDayRoute[] = [];
    _activeFlightLeg: FlightLegTab = 'outbound';
    _flightFilter: FlightFilterState = { sort: 'best', stops: 'all', airlines: [], timeWindow: 'all', checkedBag: false, flightNotes: '' };
    _expandedFlightId: string | null = null;
    _hotelFilter: HotelFilterState = { star: 'all', propType: 'all', quick: 'all', quickToggles: [], extraPerks: [], budgetPreset: 'all', minRating: 'all', bedType: 'any', rooms: 1, sort: 'recommended' };
    _flightPage = 1;
    _flightsLoading = false;
    _hotelPage = 1;
    _hotelsLoading = false;
    _focusedHotelId: string | null = null;
    _showHotelMap = true;
    _priceMode: PriceDisplayMode = 'group';
    _inlineCal: CalendarViewState = { open: false, picking: 'depart', viewYear: new Date().getFullYear(), viewMonth: new Date().getMonth() };
    _activePhotoByHotel: Record<string, number> = {};
    _galleryHotelId: string | null = null;
    _galleryIdx = 0;
    _addPlaceOpen = false;
    _editingPlaceId: string | null = null;
    _hotelLazyObserver: IntersectionObserver | null = null;
    _weatherLoading = false;
    _editingTripBar = false;
    _viewMode: 'workspace' | 'timeline' = 'workspace';
    _mobileMapMode = false;
    _tlFocusedPlaceId: string | null = null;

    static loadBudgetSide(): BudgetPanelSide {
        try {
            return localStorage.getItem('tp_tl_budget_side_v1') === 'left' ? 'left' : 'right';
        } catch {
            return 'right';
        }
    }
    _onlineSearchTimer: number | null = null;
    _onlineSearchSeq = 0;
    _onlineSearchCtrl: AbortController | null = null;
    _areaSearchSeq = 0;
    _areaSearchCtrl: AbortController | null = null;
    _flightReloadCtrl: AbortController | null = null;
    _hotelReloadCtrl: AbortController | null = null;
    _hotelCache = new HotelBoundsCache();
    _hotelMapView: { destinationKey: string; lat: number; lng: number; zoom: number; areaDirty: boolean } | null = null;
    _hotelDestKey = '';
    _onDocPopClick: ((e: MouseEvent) => void) | null = null;
    _onDocPopKey: ((e: KeyboardEvent) => void) | null = null;
    _onWinScroll: (() => void) | null = null;
    _scrollRaf = 0;

    syncStickyBarState(this: ItineraryViewElement): void {
        const bar = this.querySelector<HTMLElement>('.tp-trip-sticky-bar');
        if (!bar) return;
        const topPx = parseFloat(getComputedStyle(bar).top) || 0;
        const rect = bar.getBoundingClientRect();
        const isStuck = window.scrollY > 12 && rect.top <= topPx + 2;
        bar.classList.toggle('is-scrolled', isStuck);
    }

    public refreshLanguage(this: ItineraryViewElement): void {
        if (!this._plan) return;
        const lang = currentLang();
        this._plan = this.recalcFlightHotelBudget(localizePlanFromCatalog(this._plan, lang));
        this._hotelCache.syncFromPlanHotels(this._plan.hotels || []);
        this.recomputeRoutes();
        if (this._routes.length > 0) {
            this._plan = {
                ...this._plan,
                itinerary: buildItineraryFromRoutes(this._plan, this._routes, lang)
            };
        }
        this.renderView();
    }

    protected template(this: ItineraryViewElement): string {
        return this.buildMarkup();
    }

    protected onMount(this: ItineraryViewElement): void {
        this.bindEvents();
        this.syncMapElement();
        syncGliders(this);
        this.syncStickyBarState();
        if (!this._onWinScroll) {
            this._onWinScroll = () => {
                if (this._scrollRaf) return;
                this._scrollRaf = requestAnimationFrame(() => {
                    this._scrollRaf = 0;
                    this.syncStickyBarState();
                });
            };
            window.addEventListener('scroll', this._onWinScroll, { passive: true });
        }
        if (!this._onDocPopClick) {
            this._onDocPopClick = (e: MouseEvent) => {
                const target = e.target as Node | null;
                this.querySelectorAll<HTMLDetailsElement>('details.tp-filter-pop[open], details.tp-dir-more[open], details.tp-wx-pop[open]').forEach(pop => {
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
                const openPops = this.querySelectorAll<HTMLDetailsElement>('details.tp-filter-pop[open], details.tp-dir-more[open], details.tp-wx-pop[open]');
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

    public disconnectedCallback(this: ItineraryViewElement): void {
        this.abortPendingSearches();
        if (this._hotelLazyObserver) {
            this._hotelLazyObserver.disconnect();
            this._hotelLazyObserver = null;
        }
        if (this._onWinScroll) {
            window.removeEventListener('scroll', this._onWinScroll);
            this._onWinScroll = null;
        }
        if (this._scrollRaf) {
            cancelAnimationFrame(this._scrollRaf);
            this._scrollRaf = 0;
        }
        if (this._onDocPopClick) {
            document.removeEventListener('click', this._onDocPopClick);
            this._onDocPopClick = null;
        }
        if (this._onDocPopKey) {
            document.removeEventListener('keydown', this._onDocPopKey);
            this._onDocPopKey = null;
        }
    }
}

export type ItineraryViewElement = ItineraryViewBase & PlanStateMethods & SearchMethods & AsyncDataMethods & RenderMethods & MarkupMethods & CalendarMethods & TripMergeMethods & TripEditMethods & BindCoreMethods & BindFlightsMethods & BindHotelsMethods & BindHotelFiltersMethods & BindTimelineMethods & BindPlacesMethods & BindAddPlaceSearchMethods & BindAddPlaceMethods;

export const ItineraryViewElement = ItineraryViewBase as unknown as {
    new (): ItineraryViewElement;
    loadBudgetSide: typeof ItineraryViewBase.loadBudgetSide;
    prototype: ItineraryViewElement;
};

function applyMixins(target: { prototype: object }, sources: Array<{ prototype: object }>): void {
    for (const src of sources) {
        for (const key of Object.getOwnPropertyNames(src.prototype)) {
            if (key === 'constructor') continue;
            const desc = Object.getOwnPropertyDescriptor(src.prototype, key);
            if (desc) Object.defineProperty(target.prototype, key, desc);
        }
    }
}

applyMixins(ItineraryViewBase, [PlanStateMethods, SearchMethods, AsyncDataMethods, RenderMethods, MarkupMethods, CalendarMethods, TripMergeMethods, TripEditMethods, BindCoreMethods, BindFlightsMethods, BindHotelsMethods, BindHotelFiltersMethods, BindTimelineMethods, BindPlacesMethods, BindAddPlaceSearchMethods, BindAddPlaceMethods]);

export function registerItineraryViewElement(): void {
    defineElement('tp-itinerary-view', ItineraryViewBase);
}
