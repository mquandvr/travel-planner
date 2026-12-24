import { bindSafeImages, lsSet } from '../../../../common';
import { t } from '../../../../core';
import { bindDirectionsClusters } from '../../../map';
import { type TimelineMobilePane } from '../renderers/itinerary-days.renderer';
import { TripMapElement } from '../../../map';
import { showToast } from '../../../notifications';
import { enrichSinglePlaceImage } from '../controllers/place-image-sync.controller';
import type { ItineraryViewElement } from '../itinerary-view.element';

export class BindTimelineMethods {
    bindTimeline(this: ItineraryViewElement): void {
        this.querySelectorAll<HTMLButtonElement>('[data-day-filter]').forEach(btn => {
            btn.addEventListener('click', () => {
                this._activeDay = Number(btn.dataset.dayFilter || 0);
                this._tlFocusedPlaceId = null;
                this.renderView(`[data-day-filter="${this._activeDay}"]`);
            }, { signal: this.getBindSignal() });
        });

        this.querySelector('#btn-refresh-weather')?.addEventListener('click', () => {
            void this.refreshWeather(true);
        }, { signal: this.getBindSignal() });

        this.querySelector('#btn-swap-budget-side')?.addEventListener('click', () => {
            this._tlBudgetSide = this._tlBudgetSide === 'right' ? 'left' : 'right';
            lsSet('tp_tl_budget_side_v1', this._tlBudgetSide);
            this.renderView('#btn-swap-budget-side');
            requestAnimationFrame(() => this.invalidateVisibleMaps());
        }, { signal: this.getBindSignal() });

        const handleToggleBudgetRail = () => {
            this._isBudgetRailCollapsed = !this._isBudgetRailCollapsed;
            lsSet('tp_tl_budget_collapsed_v1', this._isBudgetRailCollapsed ? '1' : '0');
            this.renderView('#btn-toggle-budget-rail');
            requestAnimationFrame(() => this.invalidateVisibleMaps());
        };
        this.querySelector('#btn-toggle-budget-rail')?.addEventListener('click', handleToggleBudgetRail, { signal: this.getBindSignal() });
        this.querySelector('#btn-close-budget-rail')?.addEventListener('click', handleToggleBudgetRail, { signal: this.getBindSignal() });

        this.querySelectorAll<HTMLButtonElement>('[data-tl-pane]').forEach(btn => {
            btn.addEventListener('click', () => {
                const pane = btn.dataset.tlPane as TimelineMobilePane;
                if (pane && pane !== this._tlMobilePane) {
                    this._tlMobilePane = pane;
                    this.renderView(`[data-tl-pane="${pane}"]`);
                    if (pane === 'map') {
                        requestAnimationFrame(() => this.invalidateVisibleMaps());
                    }
                }
            }, { signal: this.getBindSignal() });
        });

        const focusTimelinePlace = (placeId: string, shouldPanMap: boolean) => {
            this._tlFocusedPlaceId = placeId;
            this.querySelectorAll<HTMLElement>('[data-tl-place-id]').forEach(li => {
                const isSelectedPlace = li.dataset.tlPlaceId === placeId;
                li.classList.toggle('is-selected', isSelectedPlace);
                li.classList.toggle('is-map-focused', isSelectedPlace);
            });
            if (shouldPanMap) {
                const switcherElement = this.querySelector<HTMLElement>('.tp-tl-mobile-switcher');
                const pairElement = this.querySelector<HTMLElement>('.tp-tl-main-pair');
                if (switcherElement && switcherElement.offsetParent !== null && this._tlMobilePane !== 'map') {
                    this._tlMobilePane = 'map';
                    pairElement?.classList.remove('is-mob-schedule');
                    pairElement?.classList.add('is-mob-map');
                    this.querySelectorAll<HTMLButtonElement>('[data-tl-pane]').forEach(tab => {
                        const isMap = tab.dataset.tlPane === 'map';
                        tab.classList.toggle('is-active', isMap);
                        tab.setAttribute('aria-selected', isMap ? 'true' : 'false');
                    });
                    const isReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
                    pairElement?.scrollIntoView({ behavior: isReducedMotion ? 'auto' : 'smooth', block: 'start' });
                }
                const tlMap = this.querySelector<TripMapElement>('#el-timeline-map');
                tlMap?.invalidateSize();
                tlMap?.focusPlace(placeId);
            }
            void this.enrichPlaceAddress(placeId);
            void enrichSinglePlaceImage(this, placeId);
        };

        this.querySelectorAll<HTMLButtonElement>('[data-tl-focus-id]').forEach(btn => {
            btn.addEventListener('click', e => {
                e.stopPropagation();
                const placeId = btn.dataset.tlFocusId || null;
                if (placeId) focusTimelinePlace(placeId, true);
            }, { signal: this.getBindSignal() });
        });

        this.querySelector<TripMapElement>('#el-timeline-map')?.addEventListener('tp:place-focus', e => {
            const placeId = (e as CustomEvent<string | null>).detail || null;
            if (placeId) {
                focusTimelinePlace(placeId, false);
            } else {
                this._tlFocusedPlaceId = null;
                this.querySelectorAll<HTMLElement>('[data-tl-place-id]').forEach(li => {
                    li.classList.remove('is-selected', 'is-map-focused');
                });
            }
        }, { signal: this.getBindSignal() });

        this.querySelectorAll<HTMLElement>('[data-tl-place-id]').forEach(li => {
            const placeId = li.dataset.tlPlaceId || null;
            if (!placeId) return;
            li.addEventListener('click', e => {
                const targetElement = e.target as HTMLElement | null;
                if (targetElement?.closest('a, button, summary, details, input')) return;
                focusTimelinePlace(placeId, true);
            }, { signal: this.getBindSignal() });
        });

        bindSafeImages(this);
        bindDirectionsClusters(this, true);

        this.querySelectorAll<HTMLButtonElement>('[data-map-day]').forEach(btn => {
            btn.addEventListener('click', () => {
                this._mapDay = Number(btn.dataset.mapDay || 0);
                this._focusedPlaceId = null;
                this._tripMapView = null;
                this.renderView(`[data-map-day="${this._mapDay}"]`);
            }, { signal: this.getBindSignal() });
        });

        this.querySelector<HTMLInputElement>('#tp-place-search')?.addEventListener('input', e => {
            this._placeSearch = (e.target as HTMLInputElement).value;
            this.renderView();
        }, { signal: this.getBindSignal() });

        this.querySelector('#btn-open-add-place')?.addEventListener('click', () => {
            this._editingPlaceId = null;
            this._isAddPlaceOpen = true;
            this.renderView('#tp-add-online-search');
        }, { signal: this.getBindSignal() });

        this.querySelectorAll<HTMLButtonElement>('[data-place-edit]').forEach(btn => {
            btn.addEventListener('click', e => {
                e.stopPropagation();
                const id = btn.dataset.placeEdit || null;
                if (!id) return;
                this._editingPlaceId = id;
                this._isAddPlaceOpen = true;
                this.renderView('#tp-add-name');
            }, { signal: this.getBindSignal() });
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
        }, { signal: this.getBindSignal() });

        this.querySelector<HTMLInputElement>('#tp-day-return-hotel')?.addEventListener('change', e => {
            if (!this._plan || this._mapDay <= 0) return;
            const shouldReturnToHotel = (e.target as HTMLInputElement).checked;
            const prevPrefs = this._plan.dayRoutePrefs || {};
            const nextPrefs = {
                ...prevPrefs,
                [this._mapDay]: { ...prevPrefs[this._mapDay], returnToHotel: shouldReturnToHotel }
            };
            this.syncPlacesAndItinerary(this.getPlaces(), nextPrefs);
            this.renderView('#tp-day-return-hotel');
        }, { signal: this.getBindSignal() });

        this.querySelectorAll<HTMLButtonElement>('[data-place-remove]').forEach(btn => {
            btn.addEventListener('click', e => {
                e.stopPropagation();
                if (!this._plan) return;
                const id = btn.dataset.placeRemove;
                if (!id) return;
                const nextPlaces = this.getPlaces().filter(p => p.id !== id);
                const nextHotels = this._plan.hotels.filter(h => h.id !== `ht-custom-${id}`);
                if (nextHotels.length !== this._plan.hotels.length) {
                    this._hotelCache.resetForDestination(this._hotelDestKey || this.resolveDestinationCoords().key, nextHotels);
                }
                const prevPrefs = this._plan.dayRoutePrefs || {};
                const nextPrefs: typeof prevPrefs = {};
                for (const [dayKey, pref] of Object.entries(prevPrefs)) {
                    const numKey = Number(dayKey);
                    nextPrefs[numKey] = pref?.startPlaceId === id ? { ...pref, startPlaceId: undefined } : pref;
                }
                if (this._focusedPlaceId === id) this._focusedPlaceId = null;
                if (this._tlFocusedPlaceId === id) this._tlFocusedPlaceId = null;
                this.syncPlacesAndItinerary(nextPlaces, nextPrefs, nextHotels);
                this.renderView('#btn-open-add-place');
                showToast(t('toast.placeRemoved'), 'info');
            }, { signal: this.getBindSignal() });
        });
    }
}
