import { lsSet } from '../../../../common';
import { bindAutoClearErrors, clearFieldError } from '../../../../core';
import { type PriceDisplayMode } from '../../../transport';
import { bindCityComboboxes, findCityEntry } from '../../../trip-form';
import { hapticTap } from '../../../../services/ux.service';
import type { NotebookScope } from '../../../notebook-bridge';
import { collapseTabFiltersAndFocus, expandTabFilters } from './filter-collapse.helper';
import type { ItineraryViewElement, TabKey, TripToolAction } from '../itinerary-view.element';

export function toggleBudgetRail(view: ItineraryViewElement): void {
    if (typeof window !== 'undefined' && window.innerWidth < 1280) {
        view._isBudgetDialogOpen = !view._isBudgetDialogOpen;
        view.renderView(view._isBudgetDialogOpen ? '#btn-budget-fs-close' : '#btn-toggle-budget-rail', false, 'none');
    } else {
        view._isBudgetDialogOpen = false;
        view._isBudgetRailCollapsed = !view._isBudgetRailCollapsed;
        lsSet('tp_tl_budget_collapsed_v1', view._isBudgetRailCollapsed ? '1' : '0');
        view.renderView('#btn-toggle-budget-rail', false, 'none');
        requestAnimationFrame(() => view.invalidateVisibleMaps());
    }
}

export function bindShellDelegationForView(view: ItineraryViewElement, signal: AbortSignal): void {
    view.addEventListener('tp:fs-apply', e => {
        const pane = (e.target as HTMLElement | null)?.closest<HTMLElement>('.tp-keep-alive-pane');
        const tab = pane?.dataset.keepAliveTab as TabKey | undefined;
        if (tab) collapseTabFiltersAndFocus(view, tab, pane);
    }, { signal });

    view.addEventListener('click', e => {
        const target = e.target as HTMLElement | null;
        if (!target) return;

        const expandBtn = target.closest<HTMLButtonElement>('[data-expand-filters]');
        if (expandBtn) {
            expandTabFilters(view, (expandBtn.dataset.expandFilters || view._activeTab) as TabKey);
            return;
        }

        const tabBtn = target.closest<HTMLButtonElement>('button[data-tab]');
        if (tabBtn) {
            const key = tabBtn.dataset.tab as TabKey | undefined;
            if (key && key !== view._activeTab) { hapticTap(8); view.switchTab(key); }
            return;
        }

        if (target.closest('button[data-open-timeline]')) {
            hapticTap(8);
            view.dispatchEvent(new CustomEvent('tp:open-timeline-view', { bubbles: true }));
            return;
        }

        const nextTabBtn = target.closest<HTMLButtonElement>('button[data-next-tab]');
        if (nextTabBtn) {
            const next = nextTabBtn.dataset.nextTab as TabKey | undefined;
            if (next) view.switchTab(next, true);
            return;
        }

        const priceBtn = target.closest<HTMLButtonElement>('button[data-price-mode]');
        if (priceBtn) {
            const mode = priceBtn.dataset.priceMode as PriceDisplayMode | undefined;
            if (mode && mode !== view._priceMode) {
                view._priceMode = mode;
                view.renderView(undefined, false, ['flights', 'hotels', 'days', 'budget']);
            }
            return;
        }

        const nbBtn = target.closest<HTMLButtonElement>('button[data-open-notebook]');
        if (nbBtn) {
            e.stopPropagation();
            view.openNotebookModal((nbBtn.dataset.openNotebook || 'all') as NotebookScope);
            return;
        }

        if (target.closest('#btn-mobile-map-fab')) {
            hapticTap(8);
            view._isMobileMapMode = !view._isMobileMapMode;
            view.renderView('#btn-mobile-map-fab', false, 'none');
            if (view._isMobileMapMode) {
                requestAnimationFrame(() => {
                    view.syncHotelMapElement();
                    view.syncMapElement();
                    view.invalidateVisibleMaps();
                });
            }
            return;
        }

        if (target.closest('#btn-toggle-budget-rail')) {
            toggleBudgetRail(view);
            return;
        }

        if (target.closest('#btn-close-budget-rail')) {
            view._isBudgetRailCollapsed = true;
            lsSet('tp_tl_budget_collapsed_v1', '1');
            view.renderView('#btn-toggle-budget-rail', false, 'none');
            requestAnimationFrame(() => view.invalidateVisibleMaps());
            return;
        }

        if (target.closest('#btn-swap-budget-side')) {
            view._tlBudgetSide = view._tlBudgetSide === 'right' ? 'left' : 'right';
            lsSet('tp_tl_budget_side_v1', view._tlBudgetSide);
            view.renderView('#btn-swap-budget-side', false, 'none');
            requestAnimationFrame(() => view.invalidateVisibleMaps());
            return;
        }

        if (target.closest('[data-open-weather-fs], .tp-wx-inline-trigger')) {
            view._isWeatherDialogOpen = true;
            view.renderView('#btn-wx-fs-close', false, 'none');
            return;
        }
        if (target.closest('.tp-wx-inline-refresh, #btn-refresh-weather')) { void view.refreshWeather(true); return; }
        if (target.closest('#btn-res-save')) { view.saveCurrentPlan(); return; }

        const exportAction = target.closest<HTMLButtonElement>('[data-res-action]')?.dataset.resAction;
        const exportMap: Record<string, TripToolAction> = { md: 'trip-copy-md', json: 'trip-export-json', print: 'trip-print' };
        if (exportAction && exportMap[exportAction]) void view.runTripToolAction(exportMap[exportAction]);
    }, { signal });
}

export function bindInlineTripControlsForView(view: ItineraryViewElement, signal: AbortSignal): void {
    const inlineForm = view.querySelector<HTMLFormElement>('#tp-inline-trip-form');
    bindAutoClearErrors(inlineForm);
    inlineForm?.addEventListener('submit', e => {
        e.preventDefault();
        if (view.applyInlineTripEdit()) view._isEditingTripBar = false;
    }, { signal });
    bindCityComboboxes(view);
    view.querySelector('#btn-inline-swap-city')?.addEventListener('click', () => {
        const origEl = view.querySelector<HTMLInputElement>('#tp-inline-origin');
        const destEl = view.querySelector<HTMLInputElement>('#tp-inline-dest');
        if (!origEl || !destEl) return;
        [origEl.value, destEl.value] = [destEl.value, origEl.value];
        [origEl, destEl].forEach(el => {
            clearFieldError(el);
            const box = el.closest<HTMLElement>('[data-city-combo]');
            const iata = box?.querySelector<HTMLElement>('[data-city-iata]');
            const hit = findCityEntry(el.value);
            if (iata) { iata.textContent = hit?.iata || ''; iata.hidden = !hit; }
            box?.classList.remove('is-open');
            el.setAttribute('aria-expanded', 'false');
        });
        view.querySelectorAll<HTMLElement>('.tp-city-dropdown').forEach(d => { d.hidden = true; });
    }, { signal });
    view.bindInlineCalendarEvents();
}
