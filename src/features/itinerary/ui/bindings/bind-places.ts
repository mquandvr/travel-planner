import { getActiveUiPlatform, t } from '../../../../core';
import { currentLang, type TripPlan } from '../../../../core';
import { buildSmartCountdownChecklist } from '../../domain/pre-trip-checklist.helper';
import { bindBudgetFxAndChecklistControls } from './bind-budget-fx.helper';
import { getPlaceDays } from '../../domain/route-optimizer';
import { type PlaceFilter, type PlaceHoursFilter } from '../renderers/itinerary-map-tab.renderer';
import { TripMapElement } from '../../../map';
import { showToast } from '../../../notifications';
import { enrichMissingPlanImages, enrichSinglePlaceImage } from '../controllers/place-image-sync.controller';
import type { ItineraryViewElement, TripToolAction } from '../itinerary-view.element';
import { enterSplitMapSurface } from './bind-split-drawer.helper';
import { applyPlaceDaysUpdate, executeTripToolAction } from './trip-tool-actions.helper';

export class BindPlacesMethods {
    bindPlacesMap(this: ItineraryViewElement): void {
        const root = this.getBindRoot();
        root.querySelectorAll<HTMLButtonElement>('[data-place-cat]').forEach(btn => {
            btn.addEventListener('click', () => {
                const cat = btn.dataset.placeCat as PlaceFilter;
                if (cat) {
                    this._activeCategory = cat;
                    this.renderView(`[data-place-cat="${cat}"]`, false, 'active');
                    void enrichMissingPlanImages(this, cat === 'selected' || cat === 'unassigned' ? 'all' : cat);
                }
            }, { signal: this.getBindSignal() });
        });

        root.querySelectorAll<HTMLButtonElement>('[data-place-hours]').forEach(btn => {
            btn.addEventListener('click', () => {
                const next = (btn.dataset.placeHours || 'all') as PlaceHoursFilter;
                this._placeHoursFilter = next;
                this.renderView(`[data-place-hours="${next}"]`, false, ['food', 'play', 'map']);
            }, { signal: this.getBindSignal() });
        });

        root.querySelectorAll<HTMLInputElement>('[data-place-toggle]').forEach(input => {
            input.addEventListener('change', () => {
                if (!this._plan) return;
                const id = input.dataset.placeToggle;
                const target = this.getPlaces().find(p => p.id === id);
                if (!id || !target) return;
                const maxDays = Math.max(1, this._plan.request.days || 1);
                const curDays = getPlaceDays(target, maxDays);
                const nextDays = this._mapDay > 0
                    ? (input.checked
                        ? [...new Set([...curDays, this._mapDay])].sort((a, b) => a - b)
                        : curDays.filter(d => d !== this._mapDay))
                    : (input.checked ? [Math.min(maxDays, Math.max(1, target.day || 1))] : []);
                applyPlaceDaysUpdate(this, id, nextDays, `[data-place-toggle="${id}"]`);
            }, { signal: this.getBindSignal() });
        });

        root.querySelectorAll<HTMLElement>('.tp-place-row-controls').forEach(rowControls => {
            rowControls.addEventListener('click', e => {
                e.stopPropagation();
            }, { signal: this.getBindSignal() });
        });

        root.querySelectorAll<HTMLButtonElement>('[data-place-day-chip]').forEach(btn => {
            btn.addEventListener('click', e => {
                e.stopPropagation();
                if (!this._plan) return;
                const id = btn.dataset.placeDayChip;
                const dayNum = Math.max(1, Number(btn.dataset.dayNum || 1));
                const target = this.getPlaces().find(p => p.id === id);
                if (!id || !target) return;
                const maxDays = Math.max(1, this._plan.request.days || 1);
                const curDays = getPlaceDays(target, maxDays);
                const nextDays = curDays.includes(dayNum)
                    ? curDays.filter(d => d !== dayNum)
                    : [...curDays, dayNum].sort((a, b) => a - b);
                applyPlaceDaysUpdate(this, id, nextDays, `[data-place-day-chip="${id}"][data-day-num="${dayNum}"]`);
            }, { signal: this.getBindSignal() });
        });

        root.querySelectorAll<HTMLButtonElement>('[data-place-focus]').forEach(btn => {
            btn.addEventListener('click', () => {
                const id = btn.dataset.placeFocus;
                if (!id) return;
                this._focusedPlaceId = id;
                const surface = this._activeTab === 'food' || this._activeTab === 'play' ? this._activeTab : 'map';
                if (getActiveUiPlatform() === 'mobile' && !this._isMobileMapMode) {
                    enterSplitMapSurface(this, surface, id);
                } else if (!this._splitMapOpen[surface]) {
                    enterSplitMapSurface(this, surface, id);
                } else {
                    root.querySelectorAll<HTMLElement>('.tp-place-row').forEach(row => {
                        row.classList.toggle('is-focused', row.querySelector<HTMLElement>('[data-place-focus]')?.dataset.placeFocus === id);
                    });
                    root.querySelector<TripMapElement>('tp-trip-map')?.focusPlace(id);
                }
                void this.enrichPlaceAddress(id);
                void enrichSinglePlaceImage(this, id);
            }, { signal: this.getBindSignal() });
        });

        root.querySelector<TripMapElement>('tp-trip-map')?.addEventListener('tp:place-focus', e => {
            const placeId = (e as CustomEvent<string | null>).detail || null;
            this._focusedPlaceId = placeId;
            root.querySelectorAll<HTMLElement>('.tp-place-row').forEach(row => {
                const rowBtn = row.querySelector<HTMLElement>('[data-place-focus]');
                row.classList.toggle('is-focused', Boolean(placeId) && rowBtn?.dataset.placeFocus === placeId);
            });
            if (placeId) {
                void this.enrichPlaceAddress(placeId);
                void enrichSinglePlaceImage(this, placeId);
            }
        }, { signal: this.getBindSignal() });

        root.querySelector<TripMapElement>('tp-trip-map')?.addEventListener('tp:trip-map-search-bounds', e => {
            const detail = (e as CustomEvent<{ bounds?: { south: number; west: number; north: number; east: number }; category?: 'food' | 'play' }>).detail;
            if (!detail?.bounds || !detail?.category || !this._plan) return;
            void this.searchPlacesInMapBounds(detail.bounds, detail.category);
        }, { signal: this.getBindSignal() });

        root.querySelector('#btn-map-optimize')?.addEventListener('click', () => {
            if (!this._plan) return;
            this._focusedPlaceId = null;
            this._tripMapView = null;
            this.syncPlacesAndItinerary(this.getPlaces());
            this.renderView('#btn-map-optimize');
            showToast(t('toast.routeOptimized'), 'success');
        }, { signal: this.getBindSignal() });

        root.querySelector('#btn-map-apply')?.addEventListener('click', () => {
            if (!this._plan) return;
            this.syncPlacesAndItinerary(this.getPlaces());
            this._isMobileMapMode = false;
            this.dispatchEvent(new CustomEvent('tp:open-timeline-view', {
                bubbles: true,
                detail: { activeDay: this._mapDay }
            }));
            this.renderView();
            showToast(t('toast.routeApplied'), 'success');
        }, { signal: this.getBindSignal() });
    }

    bindBudgetCheckboxes(this: ItineraryViewElement): void {
        const root = this.getBindRoot();
        const signal = this.getBindSignal();
        root.querySelectorAll<HTMLInputElement>('[data-check-id]').forEach(input => {
            input.addEventListener('change', () => {
                if (!this._plan) return;
                const id = input.dataset.checkId;
                const baseList = buildSmartCountdownChecklist(this._plan, currentLang());
                const updated: TripPlan = {
                    ...this._plan,
                    updatedAt: new Date().toISOString(),
                    checklist: baseList.map(item =>
                        item.id === id ? { ...item, done: input.checked, status: input.checked ? 'done' : 'todo' } : item
                    )
                };
                this.persistPlan(updated, ['budget']);
                this.renderView(`[data-check-id="${id}"]`, false, ['budget']);
            }, { signal });
        });
        bindBudgetFxAndChecklistControls(this, root, signal);
    }

    saveCurrentPlan(this: ItineraryViewElement): void {
        if (!this._plan) return;
        this.querySelectorAll<HTMLDetailsElement>('.tp-more-menu[open]').forEach(d => { d.open = false; });
        const prev = this._plan;
        const planToSave = this.mergeInlineInputsIntoPlan(prev);
        this._plan = planToSave;
        const hasDisplayChanged = planToSave.budget.totalVnd !== prev.budget.totalVnd || planToSave.request.days !== prev.request.days || planToSave.request.adults !== prev.request.adults || planToSave.request.children !== prev.request.children || planToSave.request.departDate !== prev.request.departDate || planToSave.request.returnDate !== prev.request.returnDate || planToSave.request.origin !== prev.request.origin || planToSave.request.destination !== prev.request.destination;
        if (hasDisplayChanged) this.renderView();
        this.dispatchEvent(new CustomEvent('tp:save-plan', { bubbles: true, detail: planToSave }));
    }

    public async runTripToolAction(this: ItineraryViewElement, action: TripToolAction): Promise<void> {
        return executeTripToolAction(this, action);
    }

    bindExport(this: ItineraryViewElement): void {
        this.querySelectorAll<HTMLButtonElement>('[data-res-action="md"]').forEach(btn => {
            btn.addEventListener('click', () => { void this.runTripToolAction('trip-copy-md'); }, { signal: this.getBindSignal() });
        });
        this.querySelector('#btn-res-visa-pdf')?.addEventListener('click', () => { void this.runTripToolAction('trip-visa-pdf'); }, { signal: this.getBindSignal() });
        this.querySelector('#btn-res-visa-docx')?.addEventListener('click', () => { void this.runTripToolAction('trip-visa-docx'); }, { signal: this.getBindSignal() });
        this.querySelector('#btn-res-offline-pkg')?.addEventListener('click', () => { void this.runTripToolAction('trip-offline-pkg'); }, { signal: this.getBindSignal() });
        this.querySelector('#btn-res-gsheet')?.addEventListener('click', () => { void this.runTripToolAction('trip-gsheet'); }, { signal: this.getBindSignal() });
        this.querySelectorAll<HTMLButtonElement>('[data-res-action="json"]').forEach(btn => {
            btn.addEventListener('click', () => { void this.runTripToolAction('trip-export-json'); }, { signal: this.getBindSignal() });
        });
        this.querySelectorAll<HTMLButtonElement>('[data-res-action="print"]').forEach(btn => {
            btn.addEventListener('click', () => { void this.runTripToolAction('trip-print'); }, { signal: this.getBindSignal() });
        });
    }
}
