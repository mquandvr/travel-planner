import { t } from '../../../../core';
import { copyAddressWithFeedback } from '../../../map';
import { type TimelineMobilePane } from '../renderers/itinerary-days.renderer';
import { TripMapElement } from '../../../map';
import { showToast } from '../../../notifications';
import { enrichSinglePlaceImage } from '../controllers/place-image-sync.helper';
import type { ItineraryViewElement } from '../itinerary-view.element';

export class BindTimelineMethods {
    bindTimeline(this: ItineraryViewElement): void {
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

        this.querySelector('#btn-swap-budget-side')?.addEventListener('click', () => {
            this._tlBudgetSide = this._tlBudgetSide === 'right' ? 'left' : 'right';
            try {
                localStorage.setItem('tp_tl_budget_side_v1', this._tlBudgetSide);
            } catch {
                // ignore storage quota errors
            }
            this.renderView('#btn-swap-budget-side');
            this.invalidateVisibleMaps();
        });

        this.querySelectorAll<HTMLButtonElement>('[data-tl-pane]').forEach(btn => {
            btn.addEventListener('click', () => {
                const pane = btn.dataset.tlPane as TimelineMobilePane;
                if (pane && pane !== this._tlMobilePane) {
                    this._tlMobilePane = pane;
                    this.renderView(`[data-tl-pane="${pane}"]`);
                }
            });
        });

        const focusTimelinePlace = (placeId: string, panMap: boolean) => {
            this._tlFocusedPlaceId = placeId;
            this.querySelectorAll<HTMLElement>('[data-tl-place-id]').forEach(li => {
                li.classList.toggle('is-map-focused', li.dataset.tlPlaceId === placeId);
            });
            if (panMap) {
                const switcher = this.querySelector<HTMLElement>('.tp-tl-mobile-switcher');
                if (switcher && switcher.offsetParent !== null && this._tlMobilePane !== 'map') {
                    this._tlMobilePane = 'map';
                    const pair = this.querySelector<HTMLElement>('.tp-tl-main-pair');
                    pair?.classList.remove('is-mob-schedule');
                    pair?.classList.add('is-mob-map');
                    this.querySelectorAll<HTMLButtonElement>('[data-tl-pane]').forEach(tab => {
                        const isMap = tab.dataset.tlPane === 'map';
                        tab.classList.toggle('is-active', isMap);
                        tab.setAttribute('aria-selected', isMap ? 'true' : 'false');
                    });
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
            });
        });

        this.querySelector<TripMapElement>('#el-timeline-map')?.addEventListener('tp:place-focus', e => {
            const placeId = (e as CustomEvent<string>).detail;
            if (placeId) focusTimelinePlace(placeId, false);
        });

        this.querySelectorAll<HTMLElement>('[data-tl-place-id]').forEach(li => {
            const placeId = li.dataset.tlPlaceId || null;
            if (!placeId) return;
            li.addEventListener('click', e => {
                const target = e.target as HTMLElement | null;
                if (target?.closest('a, button, summary, details, input')) return;
                focusTimelinePlace(placeId, true);
            });
            li.addEventListener('mouseenter', () => {
                li.classList.add('is-hovered');
                this.querySelector<TripMapElement>('#el-timeline-map')?.setHoveredPlace(placeId, {
                    time: li.dataset.tlTime || '',
                    name: li.dataset.tlName || ''
                });
            });
            li.addEventListener('mouseleave', () => {
                li.classList.remove('is-hovered');
                this.querySelector<TripMapElement>('#el-timeline-map')?.setHoveredPlace(null);
            });
        });

        this.querySelectorAll<HTMLElement>('[data-place-row-id]').forEach(row => {
            const placeId = row.dataset.placeRowId || null;
            if (!placeId) return;
            row.addEventListener('mouseenter', () => {
                this.querySelector<TripMapElement>('#el-trip-map')?.setHoveredPlace(placeId);
            });
            row.addEventListener('mouseleave', () => {
                this.querySelector<TripMapElement>('#el-trip-map')?.setHoveredPlace(null);
            });
        });

        this.querySelectorAll<HTMLImageElement>('.tp-place-thumb').forEach(img => {
            img.addEventListener('error', () => {
                const fb = img.dataset.fallbackSrc;
                if (fb && img.dataset.fbApplied !== '1') {
                    img.dataset.fbApplied = '1';
                    img.src = fb;
                }
            });
        });

        this.querySelectorAll<HTMLButtonElement>('[data-copy-addr]').forEach(btn => {
            if (btn.closest('.tp-map-popup')) return;
            btn.addEventListener('click', e => {
                e.stopPropagation();
                copyAddressWithFeedback(btn);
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
            });
        });
    }
}
