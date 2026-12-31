import { lsSet, type SplitSurfaceId } from '../../../../common';
import { bindAutoClearErrors, clearFieldError, getActiveUiPlatform } from '../../../../core';
import { type HotelRatingFilter } from '../../../hotel';
import { type PriceDisplayMode } from '../../../transport';
import { bindCityComboboxes, findCityEntry } from '../../../trip-form';
import { hapticTap } from '../../../../services/ux.service';
import type { TripMapElement } from '../../../map';
import type { NotebookScope } from '../../../notebook-bridge';
import { enrichSinglePlaceImage } from '../controllers/place-image-sync.controller';
import { collapseTabFiltersAndFocus, expandTabFilters } from './filter-collapse.helper';
import {
    closePlaceDetailDrawer, enterSplitMapSurface, exitSplitMapSurface,
    handleAreaPillSelection, handleCardPhotoCycleClick, openPlaceDetailDrawer, toggleSplitListCollapse
} from './bind-split-drawer.helper';
import type { ItineraryViewElement, TabKey, TripToolAction } from '../itinerary-view.element';

export function toggleBudgetRail(view: ItineraryViewElement): void {
    view._isBudgetRailCollapsed = true;
    view._isBudgetDialogOpen = !view._isBudgetDialogOpen;
    view.renderView(view._isBudgetDialogOpen ? '#btn-budget-fs-close' : '#btn-toggle-budget-rail', false, 'none');
}

export function bindShellDelegationForView(view: ItineraryViewElement, signal: AbortSignal): void {
    view.addEventListener('tp:fs-apply', e => {
        const pane = (e.target as HTMLElement | null)?.closest<HTMLElement>('.tp-keep-alive-pane');
        const tab = pane?.dataset.keepAliveTab as TabKey | undefined;
        if (tab) collapseTabFiltersAndFocus(view, tab, pane);
    }, { signal });

    view.addEventListener('tp:drawer-close', () => {
        closePlaceDetailDrawer(view);
    }, { signal });

    view.addEventListener('tp:drawer-view-map', e => {
        const detail = (e as CustomEvent<{ locateId?: string; surface?: SplitSurfaceId }>).detail;
        closePlaceDetailDrawer(view);
        if (detail?.surface) {
            enterSplitMapSurface(view, detail.surface, detail.locateId);
        }
    }, { signal });

    view.addEventListener('click', e => {
        const target = e.target as HTMLElement | null;
        if (!target) return;

        const cardNavBtn = target.closest<HTMLButtonElement>('[data-card-photo-prev], [data-card-photo-next]');
        if (cardNavBtn) {
            e.stopPropagation();
            handleCardPhotoCycleClick(view, cardNavBtn);
            return;
        }

        const enterMapBtn = target.closest<HTMLButtonElement>('[data-enter-split-map]');
        if (enterMapBtn?.dataset.enterSplitMap) { enterSplitMapSurface(view, enterMapBtn.dataset.enterSplitMap as SplitSurfaceId); return; }

        const exitMapBtn = target.closest<HTMLButtonElement>('[data-exit-split-map]');
        if (exitMapBtn?.dataset.exitSplitMap) { exitSplitMapSurface(view, exitMapBtn.dataset.exitSplitMap as SplitSurfaceId); return; }

        const collapseMapBtn = target.closest<HTMLButtonElement>('[data-toggle-split-collapse]');
        if (collapseMapBtn?.dataset.toggleSplitCollapse) { toggleSplitListCollapse(view, collapseMapBtn.dataset.toggleSplitCollapse as SplitSurfaceId); return; }

        const areaBtn = target.closest<HTMLButtonElement>('[data-map-area-pill]');
        if (areaBtn) {
            const surface = (areaBtn.dataset.areaSurface || view._activeTab) as SplitSurfaceId;
            const lat = areaBtn.dataset.areaLat ? Number(areaBtn.dataset.areaLat) : undefined;
            const lng = areaBtn.dataset.areaLng ? Number(areaBtn.dataset.areaLng) : undefined;
            handleAreaPillSelection(view, surface, areaBtn.dataset.mapAreaPill || '', lat, lng);
            return;
        }

        const placeDetailBtn = target.closest<HTMLButtonElement>('[data-open-detail-place]');
        if (placeDetailBtn) {
            const id = placeDetailBtn.dataset.openDetailPlace || '';
            const surface = (placeDetailBtn.dataset.detailSurface || (view._activeTab === 'food' || view._activeTab === 'play' ? view._activeTab : 'map')) as 'food' | 'play' | 'map';
            if (id) {
                const isSplitMapActive = Boolean(view._splitMapOpen[surface]) && getActiveUiPlatform() !== 'mobile';
                if (isSplitMapActive) {
                    view._focusedPlaceId = id;
                    const pane = placeDetailBtn.closest<HTMLElement>('.tp-keep-alive-pane') ?? view;
                    pane.querySelectorAll<HTMLElement>('.tp-place-row').forEach(row => {
                        row.classList.toggle('is-focused', row.dataset.placeRowId === id || row.querySelector<HTMLElement>('[data-place-focus]')?.dataset.placeFocus === id);
                    });
                    pane.querySelectorAll<HTMLElement>('trip-place-card').forEach(card => {
                        card.setAttribute('focused', card.dataset.itemId === id ? 'true' : 'false');
                    });
                    pane.querySelector<TripMapElement>('tp-trip-map')?.focusPlace(id);
                    void view.enrichPlaceAddress(id);
                    void enrichSinglePlaceImage(view, id);
                } else {
                    openPlaceDetailDrawer(view, { kind: 'place', id, surface });
                }
            }
            return;
        }

        const tlMapOnlyTrigger = target.closest<HTMLElement>('[data-tl-map-only-id]');
        if (tlMapOnlyTrigger && !target.closest('a, button, summary, details, trip-place-actions')) {
            const tlFocusId = tlMapOnlyTrigger.dataset.tlMapOnlyId || '';
            if (tlFocusId) {
                view._tlFocusedPlaceId = tlFocusId;
                const pane = tlMapOnlyTrigger.closest<HTMLElement>('.tp-keep-alive-pane') ?? view;
                pane.querySelectorAll<HTMLElement>('[data-tl-place-id]').forEach(li => {
                    const isMatch = li.dataset.tlPlaceId === tlFocusId;
                    li.classList.toggle('is-selected', isMatch);
                    li.classList.toggle('is-map-focused', isMatch);
                });
                if (getActiveUiPlatform() === 'desktop' && view._splitMapOpen.days) {
                    pane.querySelector<TripMapElement>('#el-timeline-map')?.focusPlace(tlFocusId);
                } else {
                    enterSplitMapSurface(view, 'days', tlFocusId);
                }
            }
            return;
        }

        const tlDetailTrigger = target.closest<HTMLElement>('[data-open-detail-tl-day]');
        if (tlDetailTrigger && !target.closest('a, button, summary, details, trip-place-actions')) {
            const tlPlaceId = tlDetailTrigger.closest<HTMLElement>('[data-tl-place-id]')?.dataset.tlPlaceId || '';
            if (getActiveUiPlatform() === 'desktop' && view._splitMapOpen.days && tlPlaceId) {
                view._tlFocusedPlaceId = tlPlaceId;
                const pane = tlDetailTrigger.closest<HTMLElement>('.tp-keep-alive-pane') ?? view;
                pane.querySelectorAll<HTMLElement>('[data-tl-place-id]').forEach(li => {
                    const isMatch = li.dataset.tlPlaceId === tlPlaceId;
                    li.classList.toggle('is-selected', isMatch);
                    li.classList.toggle('is-map-focused', isMatch);
                });
                pane.querySelector<TripMapElement>('#el-timeline-map')?.focusPlace(tlPlaceId);
                void view.enrichPlaceAddress(tlPlaceId);
                void enrichSinglePlaceImage(view, tlPlaceId);
                return;
            }
            const dayNum = Number(tlDetailTrigger.dataset.openDetailTlDay || 0);
            if (dayNum > 0) openPlaceDetailDrawer(view, { kind: 'timeline-block', dayNum, blockIdx: Number(tlDetailTrigger.dataset.openDetailTlIdx || 0), surface: 'days' });
            return;
        }

        const placeRatingBtn = target.closest<HTMLButtonElement>('[data-place-rating]');
        if (placeRatingBtn) {
            const nextRating = Number(placeRatingBtn.dataset.placeRating || 0);
            view._placeMinRating = view._placeMinRating === nextRating ? 0 : nextRating;
            view.renderView(undefined, false, 'active');
            return;
        }

        const hotelRatingChip = target.closest<HTMLButtonElement>('[data-hotel-rating-chip]');
        if (hotelRatingChip) {
            const val = (hotelRatingChip.dataset.hotelRatingChip || 'all') as HotelRatingFilter;
            const next: HotelRatingFilter = view._hotelFilter.minRating === val ? 'all' : val;
            view._hotelFilter = { ...view._hotelFilter, minRating: next };
            view._hotelPage = 1;
            view.renderView(undefined, false, 'active');
            return;
        }

        const drawerCta = target.closest<HTMLButtonElement>('[data-drawer-primary-cta]');
        if (drawerCta && view._plan) {
            const hotelId = drawerCta.dataset.selectHotelId;
            if (hotelId) {
                const nextHotels = view._plan.hotels.map(h => ({ ...h, selected: h.id === hotelId ? !h.selected : false }));
                view._hotelCache.syncFromPlanHotels(nextHotels);
                view.persistPlan(view.recalcFlightHotelBudget({ ...view._plan, updatedAt: new Date().toISOString(), hotels: nextHotels }));
                view.renderView('#btn-detail-drawer-close', false, 'all');
                return;
            }
            const placeId = drawerCta.dataset.placePick;
            if (placeId) {
                const places = view.getPlaces();
                const hit = places.find(p => p.id === placeId);
                if (hit) {
                    const maxDays = Math.max(1, view._plan.request.days || 1);
                    const isNextSelected = !hit.selected;
                    const nextDays = isNextSelected ? (hit.days?.length ? hit.days : [Math.min(maxDays, Math.max(1, hit.day || 1))]) : [];
                    view.syncPlacesAndItinerary(places.map(p => (p.id === placeId ? { ...p, selected: isNextSelected, day: nextDays[0] || p.day || 1, days: nextDays } : p)));
                    view.renderView('#btn-detail-drawer-close', false, 'all');
                }
                return;
            }
        }

        const expandBtn = target.closest<HTMLButtonElement>('[data-expand-filters]');
        if (expandBtn) { expandTabFilters(view, (expandBtn.dataset.expandFilters || view._activeTab) as TabKey); return; }

        const tabBtn = target.closest<HTMLButtonElement>('button[data-tab]');
        if (tabBtn) { const key = tabBtn.dataset.tab as TabKey | undefined; if (key && key !== view._activeTab) { hapticTap(8); view.switchTab(key); } return; }

        if (target.closest('button[data-open-timeline]')) { hapticTap(8); view.dispatchEvent(new CustomEvent('tp:open-timeline-view', { bubbles: true })); return; }

        const nextTabBtn = target.closest<HTMLButtonElement>('button[data-next-tab]');
        if (nextTabBtn) { const next = nextTabBtn.dataset.nextTab as TabKey | undefined; if (next) view.switchTab(next, true); return; }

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
            view._isBudgetDialogOpen = false;
            view._isBudgetRailCollapsed = true;
            view.renderView('#btn-toggle-budget-rail', false, 'none');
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
