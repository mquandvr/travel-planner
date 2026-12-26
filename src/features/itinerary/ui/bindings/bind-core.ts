import { bindSafeImages, lsSet } from '../../../../common';
import { currentLang, t, clearFieldError, bindAutoClearErrors } from '../../../../core';
import { ensurePlanTrains, type FlightLegTab, type PriceDisplayMode, type TransportModeId } from '../../../transport';
import { bindCityComboboxes, findCityEntry } from '../../../trip-form';
import { bindDirectionsClusters } from '../../../map';
import { showToast } from '../../../notifications';
import { hapticTap } from '../../../../services/ux.service';
import type { NotebookScope } from '../../../notebook-bridge';
import { resetScopedAbort } from '../controllers/keep-alive.helper';
import { collapseTabFiltersAndFocus, expandTabFilters } from './filter-collapse.helper';
import type { ItineraryViewElement, TabKey, TripToolAction } from '../itinerary-view.element';

export class BindCoreMethods {
    bindEvents(this: ItineraryViewElement): void { this.bindShellEvents(); }

    bindShellEvents(this: ItineraryViewElement): void {
        this._shellAbort = resetScopedAbort(this._shellAbort);
        const signal = this._shellAbort.signal;
        this._activeBindRoot = this;
        this._activeBindSignal = signal;
        try {
            this.bindNav();
            if (!this._plan) return;
            this.bindShellDelegation(signal);
            this.bindInlineTripControls(signal);
        } finally { this._activeBindRoot = null; this._activeBindSignal = null; }
    }

    bindBudgetRailEvents(this: ItineraryViewElement, railEl: HTMLElement): void {
        this._railAbort = resetScopedAbort(this._railAbort);
        this._activeBindRoot = railEl;
        this._activeBindSignal = this._railAbort.signal;
        try { this.bindBudgetCheckboxes(); } finally { this._activeBindRoot = null; this._activeBindSignal = null; }
    }

    bindDialogsEvents(this: ItineraryViewElement, hostEl: HTMLElement): void {
        this._dialogsAbort = resetScopedAbort(this._dialogsAbort);
        const signal = this._dialogsAbort.signal;
        this._activeBindRoot = hostEl;
        this._activeBindSignal = signal;
        try {
            this.bindGalleryDialogEvents(hostEl, signal);
            this.bindAddPlaceDialog();
            this.bindNotebookDialogEvents();
            const budgetDlg = hostEl.querySelector<HTMLDialogElement>('#tp-budget-fs-dialog');
            if (budgetDlg) {
                const closeBudgetDlg = () => {
                    this._isBudgetDialogOpen = false;
                    if (budgetDlg.open) budgetDlg.close();
                    this.renderView('#btn-toggle-budget-rail', false, 'none');
                };
                budgetDlg.addEventListener('cancel', e => { e.preventDefault(); closeBudgetDlg(); }, { signal });
                budgetDlg.addEventListener('click', e => { if (e.target === budgetDlg) closeBudgetDlg(); }, { signal });
                hostEl.querySelector('#btn-budget-fs-close')?.addEventListener('click', closeBudgetDlg, { signal });
                this.bindBudgetCheckboxes();
            }
        } finally {
            this._activeBindRoot = null;
            this._activeBindSignal = null;
        }
    }

    bindPaneEvents(this: ItineraryViewElement, tab: TabKey, paneEl: HTMLElement): void {
        const signal = this.resetPaneAbort(tab);
        this._activeBindRoot = paneEl;
        this._activeBindSignal = signal;
        try {
            if (tab === 'flights') {
                this.bindFlightPaneControls(paneEl, signal);
                this.bindFlightFilters();
                this.bindFlightSelection();
            } else if (tab === 'hotels') {
                this.bindHotelPaneControls(paneEl, signal);
                this.bindHotelList();
                this.bindHotelFilters();
                this.bindHotelSelection();
                bindSafeImages(paneEl);
                bindDirectionsClusters(paneEl, true);
            } else if (tab === 'food' || tab === 'play') {
                this.bindPlacePickerControls();
                this.bindPlacesMap();
                this.bindPlaceSearchAndActions();
                bindSafeImages(paneEl);
                bindDirectionsClusters(paneEl, true);
            } else if (tab === 'map') {
                this.bindPlacesMap();
                this.bindPlaceSearchAndActions();
                bindSafeImages(paneEl);
                bindDirectionsClusters(paneEl, true);
            } else if (tab === 'days') {
                this.bindTimeline();
            } else if (tab === 'budget') {
                this.bindBudgetCheckboxes();
            } else if (tab === 'sources') {
                bindSafeImages(paneEl);
            }
        } finally {
            this._activeBindRoot = null;
            this._activeBindSignal = null;
        }
    }

    bindNav(this: ItineraryViewElement): void {
        const sig = this.getBindSignal();
        this.querySelector('#btn-back-home')?.addEventListener('click', () => {
            this.dispatchEvent(new CustomEvent('tp:go-home', { bubbles: true }));
        }, { signal: sig });
        this.querySelector('#btn-empty-go-home')?.addEventListener('click', () => {
            this.dispatchEvent(new CustomEvent('tp:go-home', { bubbles: true }));
        }, { signal: sig });
        this.querySelector('#btn-empty-new-trip')?.addEventListener('click', () => {
            this.dispatchEvent(new CustomEvent('tp:new-trip', { bubbles: true }));
        }, { signal: sig });
    }

    bindShellDelegation(this: ItineraryViewElement, signal: AbortSignal): void {
        this.addEventListener('tp:fs-apply', e => {
            const pane = (e.target as HTMLElement | null)?.closest<HTMLElement>('.tp-keep-alive-pane');
            const tab = pane?.dataset.keepAliveTab as TabKey | undefined;
            if (tab) collapseTabFiltersAndFocus(this, tab, pane);
        }, { signal });

        this.addEventListener('click', e => {
            const target = e.target as HTMLElement | null;
            if (!target) return;

            const expandBtn = target.closest<HTMLButtonElement>('[data-expand-filters]');
            if (expandBtn) { expandTabFilters(this, (expandBtn.dataset.expandFilters || this._activeTab) as TabKey); return; }

            const tabBtn = target.closest<HTMLButtonElement>('button[data-tab]');
            if (tabBtn) {
                const key = tabBtn.dataset.tab as TabKey | undefined;
                if (key && key !== this._activeTab) { hapticTap(8); this.switchTab(key); }
                return;
            }

            if (target.closest('button[data-open-timeline]')) {
                hapticTap(8);
                this.dispatchEvent(new CustomEvent('tp:open-timeline-view', { bubbles: true }));
                return;
            }

            const nextTabBtn = target.closest<HTMLButtonElement>('button[data-next-tab]');
            if (nextTabBtn) {
                const next = nextTabBtn.dataset.nextTab as TabKey | undefined;
                if (next) this.switchTab(next, true);
                return;
            }

            const priceBtn = target.closest<HTMLButtonElement>('button[data-price-mode]');
            if (priceBtn) {
                const mode = priceBtn.dataset.priceMode as PriceDisplayMode | undefined;
                if (mode && mode !== this._priceMode) {
                    this._priceMode = mode;
                    this.renderView(undefined, false, ['flights', 'hotels', 'days', 'budget']);
                }
                return;
            }

            const nbBtn = target.closest<HTMLButtonElement>('button[data-open-notebook]');
            if (nbBtn) { e.stopPropagation(); this.openNotebookModal((nbBtn.dataset.openNotebook || 'all') as NotebookScope); return; }

            if (target.closest('#btn-mobile-map-fab')) {
                hapticTap(8);
                this._isMobileMapMode = !this._isMobileMapMode;
                this.renderView('#btn-mobile-map-fab', false, 'none');
                if (this._isMobileMapMode) {
                    requestAnimationFrame(() => { this.syncHotelMapElement(); this.syncMapElement(); this.invalidateVisibleMaps(); });
                }
                return;
            }

            if (target.closest('#btn-toggle-budget-rail')) {
                if (typeof window !== 'undefined' && window.innerWidth < 1280) {
                    this._isBudgetDialogOpen = !this._isBudgetDialogOpen;
                    this.renderView(this._isBudgetDialogOpen ? '#btn-budget-fs-close' : '#btn-toggle-budget-rail', false, 'none');
                } else {
                    this._isBudgetDialogOpen = false;
                    this._isBudgetRailCollapsed = !this._isBudgetRailCollapsed;
                    lsSet('tp_tl_budget_collapsed_v1', this._isBudgetRailCollapsed ? '1' : '0');
                    this.renderView('#btn-toggle-budget-rail', false, 'none');
                    requestAnimationFrame(() => this.invalidateVisibleMaps());
                }
                return;
            }

            if (target.closest('#btn-close-budget-rail')) {
                this._isBudgetRailCollapsed = true;
                lsSet('tp_tl_budget_collapsed_v1', '1');
                this.renderView('#btn-toggle-budget-rail', false, 'none');
                requestAnimationFrame(() => this.invalidateVisibleMaps());
                return;
            }

            if (target.closest('#btn-swap-budget-side')) {
                this._tlBudgetSide = this._tlBudgetSide === 'right' ? 'left' : 'right';
                lsSet('tp_tl_budget_side_v1', this._tlBudgetSide);
                this.renderView('#btn-swap-budget-side', false, 'none');
                requestAnimationFrame(() => this.invalidateVisibleMaps());
                return;
            }

            if (target.closest('.tp-wx-inline-refresh, #btn-refresh-weather')) { void this.refreshWeather(true); return; }
            if (target.closest('#btn-res-save, [data-tl-save-plan]')) { this.saveCurrentPlan(); return; }

            const exportAction = target.closest<HTMLButtonElement>('[data-res-action]')?.dataset.resAction;
            const exportMap: Record<string, TripToolAction> = { md: 'trip-copy-md', json: 'trip-export-json', print: 'trip-print' };
            if (exportAction && exportMap[exportAction]) void this.runTripToolAction(exportMap[exportAction]);
        }, { signal });
    }

    bindInlineTripControls(this: ItineraryViewElement, signal: AbortSignal): void {
        const inlineForm = this.querySelector<HTMLFormElement>('#tp-inline-trip-form');
        bindAutoClearErrors(inlineForm);
        inlineForm?.addEventListener('submit', e => {
            e.preventDefault();
            if (this.applyInlineTripEdit()) this._isEditingTripBar = false;
        }, { signal });

        bindCityComboboxes(this);
        this.querySelector('#btn-inline-swap-city')?.addEventListener('click', () => {
            const origEl = this.querySelector<HTMLInputElement>('#tp-inline-origin');
            const destEl = this.querySelector<HTMLInputElement>('#tp-inline-dest');
            if (!origEl || !destEl) return;
            const tmp = origEl.value;
            origEl.value = destEl.value;
            destEl.value = tmp;
            clearFieldError(origEl);
            clearFieldError(destEl);
            [origEl, destEl].forEach(el => {
                const boxElement = el.closest<HTMLElement>('[data-city-combo]');
                const iataLabelElement = boxElement?.querySelector<HTMLElement>('[data-city-iata]');
                const hit = findCityEntry(el.value);
                if (iataLabelElement) { iataLabelElement.textContent = hit?.iata || ''; iataLabelElement.hidden = !hit; }
                boxElement?.classList.remove('is-open');
                el.setAttribute('aria-expanded', 'false');
            });
            this.querySelectorAll<HTMLElement>('.tp-city-dropdown').forEach(d => { d.hidden = true; });
        }, { signal });
        this.bindInlineCalendarEvents();
    }

    bindFlightPaneControls(this: ItineraryViewElement, paneEl: HTMLElement, signal: AbortSignal): void {
        paneEl.querySelectorAll<HTMLButtonElement>('[data-flight-leg]').forEach(btn => {
            btn.addEventListener('click', () => {
                const leg = btn.dataset.flightLeg as FlightLegTab | undefined;
                if (!leg || leg === this._activeFlightLeg) return;
                this._activeFlightLeg = leg;
                this._flightPage = 1;
                this._expandedFlightId = null;
                this.renderView(`[data-flight-leg="${leg}"]`, false, 'active');
            }, { signal });
        });
        paneEl.querySelectorAll<HTMLButtonElement>('[data-transport-mode]').forEach(btn => {
            btn.addEventListener('click', () => {
                const mode = btn.dataset.transportMode as TransportModeId | undefined;
                if (!mode) return;
                if (mode === 'bus') { showToast(t('transport.comingSoonToast'), 'info'); return; }
                if (mode === this._activeTransportMode) return;
                hapticTap(6);
                this._activeTransportMode = mode;
                this._expandedFlightId = null;
                this._focusedTrainId = null;
                if (mode === 'train' && this._plan) {
                    const withTrains = ensurePlanTrains(this._plan, currentLang());
                    if (withTrains !== this._plan) this._plan = withTrains;
                }
                this.renderView(`[data-transport-mode="${mode}"]`, false, 'active');
            }, { signal });
        });
        paneEl.querySelector('#btn-search-flights')?.addEventListener('click', () => {
            collapseTabFiltersAndFocus(this, 'flights', paneEl);
            void this.searchFlightsExplicit();
        }, { signal });
        paneEl.querySelector('#btn-search-trains')?.addEventListener('click', () => {
            collapseTabFiltersAndFocus(this, 'flights', paneEl);
            void this.searchTrainsExplicit();
        }, { signal });
        paneEl.querySelector('app-scraper-stage[cancel-event="tp:cancel-flight-search"]')?.addEventListener('tp:cancel-flight-search', () => {
            this._flightReloadCtrl?.abort();
            this._flightReloadCtrl = null;
            this._isFlightsLoading = false;
            this.renderView('#btn-search-flights', false, 'active');
        }, { signal });
        paneEl.querySelector<HTMLSelectElement>('#tp-flight-cabin-select')?.addEventListener('change', e => {
            if (!this._plan) return;
            const cabin = (e.target as HTMLSelectElement).value;
            this._flightFilter = { ...this._flightFilter, cabin };
            this._flightPage = 1;
            this.persistPlan({ ...this._plan, request: { ...this._plan.request, flightCabin: cabin } }, ['flights']);
            this.renderView('#tp-flight-cabin-select', false, 'active');
        }, { signal });
    }
}
