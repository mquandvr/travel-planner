import { bindSafeImages } from '../../../../common';
import { currentLang, t } from '../../../../core';
import { ensurePlanTrains, type FlightLegTab, type TransportModeId } from '../../../transport';
import { bindDirectionsClusters } from '../../../map';
import { showToast } from '../../../notifications';
import { hapticTap } from '../../../../services/ux.service';
import { resetScopedAbort } from '../controllers/keep-alive.helper';
import { collapseTabFiltersAndFocus } from './filter-collapse.helper';
import { bindInlineTripControlsForView, bindShellDelegationForView } from './bind-shell-delegation.helper';
import type { ItineraryViewElement, TabKey } from '../itinerary-view.element';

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
            const bindFsDialog = (dlgSel: string, closeSel: string, onClose: () => void) => {
                const dlg = hostEl.querySelector<HTMLDialogElement>(dlgSel);
                if (!dlg) return null;
                const handleClose = () => { if (dlg.open) dlg.close(); onClose(); };
                dlg.addEventListener('cancel', e => { e.preventDefault(); handleClose(); }, { signal });
                dlg.addEventListener('click', e => { if (e.target === dlg) handleClose(); }, { signal });
                hostEl.querySelector(closeSel)?.addEventListener('click', handleClose, { signal });
                return dlg;
            };
            if (bindFsDialog('#tp-budget-fs-dialog', '#btn-budget-fs-close', () => {
                this._isBudgetDialogOpen = false;
                this.renderView('#btn-toggle-budget-rail', false, 'none');
            })) this.bindBudgetCheckboxes();
            bindFsDialog('#tp-wx-fs-dialog', '#btn-wx-fs-close', () => {
                this._isWeatherDialogOpen = false;
                this.renderView('.tp-wx-inline-trigger', false, 'none');
            });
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
        const emit = (ev: string) => () => this.dispatchEvent(new CustomEvent(ev, { bubbles: true }));
        this.querySelector('#btn-back-home')?.addEventListener('click', emit('tp:go-home'), { signal: sig });
        this.querySelector('#btn-empty-go-home')?.addEventListener('click', emit('tp:go-home'), { signal: sig });
        this.querySelector('#btn-empty-new-trip')?.addEventListener('click', emit('tp:new-trip'), { signal: sig });
    }

    bindShellDelegation(this: ItineraryViewElement, signal: AbortSignal): void {
        bindShellDelegationForView(this, signal);
    }

    bindInlineTripControls(this: ItineraryViewElement, signal: AbortSignal): void {
        bindInlineTripControlsForView(this, signal);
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
