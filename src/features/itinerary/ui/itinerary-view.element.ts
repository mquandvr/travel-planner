import {
    bindPopoverDismiss, lsGet, registerTripFilterBar, registerTripFullscreenView,
    registerTripItemCard, registerTripMediaGallery, registerTripSkeletonPlayer
} from '../../../common';
import { CoreElement, currentLang, defineElement } from '../../../core';
import type { OptimizedDayRoute, TripPlan } from '../../../core';
import { HotelBoundsCache, type HotelFilterState } from '../../hotel';
import {
    DEFAULT_TRAIN_FILTER, type FlightFilterState, type FlightLegTab,
    type PriceDisplayMode, type TrainFilterState, type TransportModeId
} from '../../transport';
import { type CalendarViewState } from '../../trip-form';
import { type BudgetPanelSide, type TimelineMobilePane } from './renderers/itinerary-days.renderer';
import { type PlaceFilter, type PlaceHoursFilter } from './renderers/itinerary-map-tab.renderer';
import { type FoodSubFilter, type PlaySubFilter } from './renderers/place-category-picker.renderer';
import type {
    NotebookDetailLevel, NotebookHydrationProgress, NotebookImportMode,
    NotebookModalTab, NotebookProgressDefaultMode, NotebookScope, NotebookValidationReport
} from '../../notebook-bridge';
import { syncGliders } from '../../../core/ui/glider.helper';
import { localizePlanFromCatalog } from '../../../services/bilingual-catalog.service';
import { buildItineraryFromRoutes } from '../domain/route-optimizer';
import { formatCompactLocalClock, formatLocalClockNote } from '../domain/timezone-hours.helper';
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
import { BindNotebookMethods } from './bindings/bind-notebook';
import { registerLiveClock, type LiveClockElement } from './elements/live-clock';
import { registerBudgetSummary } from './elements/budget-summary';
import { registerMapPanel } from './elements/map-panel';
import { registerTripHeaderBar } from './elements/trip-header-bar';
import { renderInlineWeatherBar } from './renderers/itinerary-weather.renderer';
import { registerTripPlanTabs, type TripPlanTabsElement } from './elements/trip-plan-tabs';
import { registerSelectionSummaryStrip } from './elements/selection-summary-strip';
import { markTabsDirty, resetScopedAbort } from './controllers/keep-alive.helper';

export type TabKey = 'flights' | 'hotels' | 'food' | 'play' | 'days' | 'map' | 'budget' | 'sources';

export type TripToolAction =
    | 'trip-edit'
    | 'trip-save'
    | 'trip-visa-pdf'
    | 'trip-visa-docx'
    | 'trip-offline-pkg'
    | 'trip-gsheet'
    | 'trip-copy-md'
    | 'trip-export-json'
    | 'trip-print';

export interface ActiveTripToolsContext {
    hasTrip: boolean;
    routeLabel: string;
    isEditingTripBar: boolean;
}

export interface AddPlaceUi {
    hotelExtra: HTMLElement | null;
    imgUrlInput: HTMLInputElement | null;
    updatePreviewSrc: (url?: string) => void;
}

class ItineraryViewBase extends CoreElement {
    _plan: TripPlan | null = null;
    _activeTab: TabKey = 'flights';
    _activeDay = 0;
    _mapDay = 0;
    _activeCategory: PlaceFilter = 'all';
    _foodSubFilter: FoodSubFilter = 'all';
    _playSubFilter: PlaySubFilter = 'all';
    _placeHoursFilter: PlaceHoursFilter = 'all';
    _isNotebookOpen = false;
    _notebookScope: NotebookScope = 'all';
    _notebookDetailLevel: NotebookDetailLevel = 'full';
    _notebookTab: NotebookModalTab = 'research';
    _notebookImportMode: NotebookImportMode = 'merge';
    _notebookProgressDefault: NotebookProgressDefaultMode = 'expanded';
    _isNotebookSampleVisible = false;
    _isNotebookHydrating = false;
    _notebookJsonText = '';
    _notebookValidation: NotebookValidationReport | null = null;
    _notebookProgress: NotebookHydrationProgress | null = null;
    _notebookHydrateCtrl: AbortController | null = null;
    _placeSearch = '';
    _tlBudgetSide: BudgetPanelSide = ItineraryViewBase.loadBudgetSide();
    _isBudgetRailCollapsed: boolean = ItineraryViewBase.loadBudgetRailCollapsed();
    _isBudgetDialogOpen = false;
    _tlMobilePane: TimelineMobilePane = 'schedule';
    _focusedPlaceId: string | null = null;
    _routes: OptimizedDayRoute[] = [];
    _activeFlightLeg: FlightLegTab = 'outbound';
    _activeTransportMode: TransportModeId = 'flight';
    _flightFilter: FlightFilterState = { sort: 'best', stops: 'all', airlines: [], timeWindow: 'all', hasCheckedBag: false, flightNotes: '' };
    _trainFilter: TrainFilterState = { ...DEFAULT_TRAIN_FILTER };
    _focusedTrainId: string | null = null;
    _expandedFlightId: string | null = null;
    _hotelFilter: HotelFilterState = { star: 'all', propType: 'all', quick: 'all', quickToggles: [], extraPerks: [], budgetPreset: 'all', minRating: 'all', bedType: 'any', rooms: 1, sort: 'recommended' };
    _flightPage = 1;
    _isFlightsLoading = false;
    _hotelPage = 1;
    _isHotelsLoading = false;
    _focusedHotelId: string | null = null;
    _shouldShowHotelMap = true;
    _priceMode: PriceDisplayMode = 'group';
    _inlineCal: CalendarViewState = { isOpen: false, picking: 'depart', viewYear: new Date().getFullYear(), viewMonth: new Date().getMonth() };
    _activePhotoByHotel: Record<string, number> = {};
    _galleryHotelId: string | null = null;
    _galleryIdx = 0;
    _isAddPlaceOpen = false;
    _editingPlaceId: string | null = null;
    _hotelLazyObserver: IntersectionObserver | null = null;
    _isWeatherLoading = false;
    _isEditingTripBar = false;
    _viewMode: 'workspace' | 'timeline' = 'workspace';
    _isMobileMapMode = false;
    _tlFocusedPlaceId: string | null = null;

    static loadBudgetSide(): BudgetPanelSide {
        return lsGet('tp_tl_budget_side_v1') === 'left' ? 'left' : 'right';
    }

    static loadBudgetRailCollapsed(): boolean {
        return lsGet('tp_tl_budget_collapsed_v1') === '1';
    }
    _onlineSearchTimer: number | null = null;
    _onlineSearchSeq = 0; _onlineSearchCtrl: AbortController | null = null;
    _areaSearchSeq = 0; _areaSearchCtrl: AbortController | null = null;
    _flightReloadCtrl: AbortController | null = null; _hotelReloadCtrl: AbortController | null = null;
    _hotelCache = new HotelBoundsCache();
    _hotelMapView: { destinationKey: string; lat: number; lng: number; zoom: number; isAreaDirty: boolean } | null = null;
    _tripMapView: { destinationKey: string; lat: number; lng: number; zoom: number } | null = null;
    _hotelDestKey = '';
    _detachPopoverDismiss: (() => void) | null = null; _localClockTimer: number | null = null;
    _eventsAbort: AbortController | null = null; _shellAbort: AbortController | null = null;
    _railAbort: AbortController | null = null; _dialogsAbort: AbortController | null = null;
    _paneAborts: Map<TabKey, AbortController> = new Map();
    _mountedTabs: Set<TabKey> = new Set(); _dirtyTabs: Set<TabKey> = new Set(); _collapsedFilterTabs: Set<TabKey> = new Set();
    _mountedPlanId: string | null = null;
    _activeBindRoot: ParentNode | null = null; _activeBindSignal: AbortSignal | null = null;
    _lastDialogsHash = ''; _lastRailHash = '';

    getBindRoot(this: ItineraryViewElement): ParentNode { return this._activeBindRoot ?? this; }

    getBindSignal(this: ItineraryViewElement): AbortSignal {
        if (this._activeBindSignal) return this._activeBindSignal;
        if (!this._eventsAbort) this._eventsAbort = new AbortController();
        return this._eventsAbort.signal;
    }

    resetEventsAbort(this: ItineraryViewElement): void { this._eventsAbort = resetScopedAbort(this._eventsAbort); }

    resetPaneAbort(this: ItineraryViewElement, tab: TabKey): AbortSignal {
        const next = resetScopedAbort(this._paneAborts.get(tab) ?? null);
        this._paneAborts.set(tab, next);
        return next.signal;
    }

    public getTripToolsContext(this: ItineraryViewElement): ActiveTripToolsContext {
        if (!this._plan) {
            return { hasTrip: false, routeLabel: '', isEditingTripBar: false };
        }
        return {
            hasTrip: true,
            routeLabel: `${this._plan.request.origin} → ${this._plan.request.destination}`,
            isEditingTripBar: this._isEditingTripBar
        };
    }

    syncLocalClockDisplay(this: ItineraryViewElement): void {
        if (!this._plan) return;
        const clockElement = this.querySelector<LiveClockElement>('live-clock.tp-trip-local-clock');
        if (clockElement && typeof clockElement.syncClock === 'function') {
            clockElement.setAttribute('destination', this._plan.request.destination);
            clockElement.syncClock();
            return;
        }
        const fallbackEl = this.querySelector<HTMLElement>('.tp-trip-local-clock');
        if (!fallbackEl) return;
        const destination = this._plan.request.destination;
        const lang = currentLang();
        fallbackEl.textContent = formatCompactLocalClock(destination, lang);
        fallbackEl.title = formatLocalClockNote(destination, lang);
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
        markTabsDirty(this, 'all');
        this._lastRailHash = '';
        this._lastDialogsHash = '';
        this.renderView();
    }

    protected template(this: ItineraryViewElement): string {
        return this.buildMarkup();
    }

    protected onMount(this: ItineraryViewElement): void {
        const viewScope = this.getAttribute('view-scope');
        if (viewScope === 'timeline') { this._viewMode = 'timeline'; this._activeTab = 'days'; }
        else if (viewScope === 'planner') { this._viewMode = 'workspace'; }
        if (this._plan) {
            this.renderView();
            const planTabs = this.querySelector<TripPlanTabsElement>('trip-plan-tabs');
            planTabs?.syncWeatherHtml?.(renderInlineWeatherBar(this._plan, this._isWeatherLoading));
        } else {
            this.bindShellEvents();
        }
        syncGliders(this);
        this.syncLocalClockDisplay();
        if (this._localClockTimer === null) {
            this._localClockTimer = window.setInterval(() => this.syncLocalClockDisplay(), 30000);
        }
        if (!this._detachPopoverDismiss) {
            this._detachPopoverDismiss = bindPopoverDismiss(
                this,
                'details.tp-filter-pop[open], details.tp-dir-more[open], details.tp-wx-pop[open], details.tp-pop-menu[open], details.tp-more-menu[open]'
            );
        }
    }

    public disconnectedCallback(this: ItineraryViewElement): void {
        this.abortPendingSearches();
        this._eventsAbort?.abort(); this._eventsAbort = null;
        this._shellAbort?.abort(); this._shellAbort = null;
        this._railAbort?.abort(); this._railAbort = null;
        this._dialogsAbort?.abort(); this._dialogsAbort = null;
        for (const ctrl of this._paneAborts.values()) ctrl.abort();
        this._paneAborts.clear();
        this._hotelLazyObserver?.disconnect(); this._hotelLazyObserver = null;
        if (this._localClockTimer !== null) { window.clearInterval(this._localClockTimer); this._localClockTimer = null; }
        this._detachPopoverDismiss?.(); this._detachPopoverDismiss = null;
    }
}

export type ItineraryViewElement = ItineraryViewBase & PlanStateMethods & SearchMethods & AsyncDataMethods & RenderMethods & MarkupMethods & CalendarMethods & TripMergeMethods & TripEditMethods & BindCoreMethods & BindFlightsMethods & BindHotelsMethods & BindHotelFiltersMethods & BindTimelineMethods & BindPlacesMethods & BindAddPlaceSearchMethods & BindAddPlaceMethods & BindNotebookMethods;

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

applyMixins(ItineraryViewBase, [PlanStateMethods, SearchMethods, AsyncDataMethods, RenderMethods, MarkupMethods, CalendarMethods, TripMergeMethods, TripEditMethods, BindCoreMethods, BindFlightsMethods, BindHotelsMethods, BindHotelFiltersMethods, BindTimelineMethods, BindPlacesMethods, BindAddPlaceSearchMethods, BindAddPlaceMethods, BindNotebookMethods]);

export function registerItineraryViewElement(): void {
    registerTripFullscreenView();
    registerTripItemCard();
    registerTripFilterBar();
    registerTripSkeletonPlayer();
    registerTripMediaGallery();
    registerLiveClock();
    registerBudgetSummary();
    registerMapPanel();
    registerTripHeaderBar();
    registerTripPlanTabs();
    registerSelectionSummaryStrip();
    defineElement('tp-itinerary-view', ItineraryViewBase);
}
