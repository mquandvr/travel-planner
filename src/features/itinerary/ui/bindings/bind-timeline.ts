import { bindSafeImages } from '../../../../common';
import { t } from '../../../../core';
import { bindDirectionsClusters, TripMapElement } from '../../../map';
import { type TimelineMobilePane } from '../renderers/itinerary-days.renderer';
import { showToast } from '../../../notifications';
import { enrichSinglePlaceImage } from '../controllers/place-image-sync.controller';
import { collapseTabFiltersAndFocus } from './filter-collapse.helper';
import { closeInPlaceListDetail, isDesktopOrTabletSplitViewport, syncMobileHeaderHeightVar } from './bind-inline-detail.helper';
import { enterSplitMapSurface } from './bind-split-drawer.helper';
import type { ItineraryViewElement } from '../itinerary-view.element';

export class BindTimelineMethods {
    bindTimeline(this: ItineraryViewElement): void {
        const root = this.getBindRoot();
        root.querySelectorAll<HTMLButtonElement>('[data-day-filter]').forEach(btn => {
            btn.addEventListener('click', () => {
                closeInPlaceListDetail(this, 'days');
                this._activeDay = Number(btn.dataset.dayFilter || 0);
                this._tlFocusedPlaceId = null;
                this._timelineMapView = null;
                this.renderView(`[data-day-filter="${this._activeDay}"]`, false, 'active');
            }, { signal: this.getBindSignal() });
        });

        root.querySelectorAll<HTMLButtonElement>('[data-tl-pane]').forEach(btn => {
            btn.addEventListener('click', () => {
                const pane = btn.dataset.tlPane as TimelineMobilePane;
                if (pane && pane !== this._tlMobilePane) {
                    this._tlMobilePane = pane;
                    if (pane === 'map') syncMobileHeaderHeightVar();
                    this.renderView(`[data-tl-pane="${pane}"]`, false, 'active');
                    if (pane === 'map') {
                        requestAnimationFrame(() => {
                            syncMobileHeaderHeightVar();
                            this.syncMapElement();
                            const shouldFit = !this._timelineMapView?.isUserControlled && !this._tlFocusedPlaceId;
                            this.querySelector<TripMapElement>('#el-timeline-map')?.invalidateSize({ pan: false, animate: false, fitBounds: shouldFit });
                        });
                    }
                }
            }, { signal: this.getBindSignal() });
        });

        const focusTimelinePlace = (placeId: string, shouldPanMap: boolean) => {
            this._tlFocusedPlaceId = placeId;
            root.querySelectorAll<HTMLElement>('[data-tl-place-id]').forEach(li => {
                const isSelectedPlace = li.dataset.tlPlaceId === placeId;
                li.classList.toggle('is-selected', isSelectedPlace);
                li.classList.toggle('is-map-focused', isSelectedPlace);
            });
            if (shouldPanMap) {
                const switcherElement = root.querySelector<HTMLElement>('.tp-tl-mobile-switcher');
                const pairElement = root.querySelector<HTMLElement>('.tp-tl-main-pair');
                if (switcherElement && switcherElement.offsetParent !== null && this._tlMobilePane !== 'map') {
                    this._tlMobilePane = 'map';
                    pairElement?.classList.remove('is-mob-schedule');
                    pairElement?.classList.add('is-mob-map');
                    root.querySelectorAll<HTMLButtonElement>('[data-tl-pane]').forEach(tab => {
                        const isMap = tab.dataset.tlPane === 'map';
                        tab.classList.toggle('is-active', isMap);
                        tab.setAttribute('aria-selected', isMap ? 'true' : 'false');
                    });
                    const isReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
                    pairElement?.scrollIntoView({ behavior: isReducedMotion ? 'auto' : 'smooth', block: 'start' });
                }
                const tlMap = root.querySelector<TripMapElement>('#el-timeline-map');
                tlMap?.invalidateSize();
                tlMap?.focusPlace(placeId);
            }
            void this.enrichPlaceAddress(placeId);
            void enrichSinglePlaceImage(this, placeId);
        };

        root.querySelectorAll<HTMLButtonElement>('[data-tl-focus-id]').forEach(btn => {
            btn.addEventListener('click', e => {
                e.stopPropagation();
                const placeId = btn.dataset.tlFocusId || null;
                if (!placeId) return;
                const isSplitOpen = isDesktopOrTabletSplitViewport() && this._splitMapOpen.days;
                if (!isSplitOpen && this._tlMobilePane !== 'map') {
                    enterSplitMapSurface(this, 'days', placeId);
                    void this.enrichPlaceAddress(placeId);
                    void enrichSinglePlaceImage(this, placeId);
                    return;
                }
                focusTimelinePlace(placeId, true);
            }, { signal: this.getBindSignal() });
        });

        root.querySelector<TripMapElement>('#el-timeline-map')?.addEventListener('tp:place-focus', e => {
            const placeId = (e as CustomEvent<string | null>).detail || null;
            if (placeId) {
                focusTimelinePlace(placeId, false);
            } else {
                this._tlFocusedPlaceId = null;
                root.querySelectorAll<HTMLElement>('[data-tl-place-id]').forEach(li => {
                    li.classList.remove('is-selected', 'is-map-focused');
                });
            }
        }, { signal: this.getBindSignal() });

        bindSafeImages(root);
        bindDirectionsClusters(root, true);
    }

    bindPlaceSearchAndActions(this: ItineraryViewElement): void {
        const root = this.getBindRoot();
        root.querySelectorAll<HTMLButtonElement>('[data-map-day]').forEach(btn => {
            btn.addEventListener('click', () => {
                this._mapDay = Number(btn.dataset.mapDay || 0);
                this._focusedPlaceId = null;
                this._tripMapView = null;
                this.renderView(`[data-map-day="${this._mapDay}"]`, false, 'active');
            }, { signal: this.getBindSignal() });
        });

        const searchInput = root.querySelector<HTMLInputElement>('[data-canonical-id="tp-place-search"], #tp-place-search');
        searchInput?.addEventListener('input', e => {
            this._placeSearch = (e.target as HTMLInputElement).value;
            this.renderView(undefined, false, ['food', 'play', 'map']);
        }, { signal: this.getBindSignal() });
        searchInput?.addEventListener('keydown', e => {
            if (e.key !== 'Enter') return;
            e.preventDefault();
            collapseTabFiltersAndFocus(this, this._activeTab);
        }, { signal: this.getBindSignal() });
        root.querySelector<HTMLButtonElement>('[data-place-search-submit]')?.addEventListener('click', () => {
            collapseTabFiltersAndFocus(this, this._activeTab);
        }, { signal: this.getBindSignal() });

        root.querySelector<HTMLSelectElement>('[data-food-price-select]')?.addEventListener('change', e => {
            this._foodPriceFilter = ((e.target as HTMLSelectElement).value || 'all') as typeof this._foodPriceFilter;
            this.renderView('[data-food-price-select]', false, 'active');
        }, { signal: this.getBindSignal() });

        root.querySelector<HTMLSelectElement>('[data-place-rating-select]')?.addEventListener('change', e => {
            this._placeMinRating = Number((e.target as HTMLSelectElement).value || 0);
            this.renderView('[data-place-rating-select]', false, 'active');
        }, { signal: this.getBindSignal() });

        root.querySelector('[data-canonical-id="btn-open-add-place"], #btn-open-add-place')?.addEventListener('click', () => {
            this._editingPlaceId = null;
            this._isAddPlaceOpen = true;
            this.renderView('#tp-add-online-search', false, 'none');
        }, { signal: this.getBindSignal() });

        root.querySelectorAll<HTMLButtonElement>('[data-place-edit]').forEach(btn => {
            btn.addEventListener('click', e => {
                e.stopPropagation();
                const id = btn.dataset.placeEdit || null;
                if (!id) return;
                this._editingPlaceId = id;
                this._isAddPlaceOpen = true;
                this.renderView('#tp-add-name', false, 'none');
            }, { signal: this.getBindSignal() });
        });

        root.querySelector<HTMLSelectElement>('#tp-day-start-select')?.addEventListener('change', e => {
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

        root.querySelector<HTMLInputElement>('#tp-day-return-hotel')?.addEventListener('change', e => {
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

        root.querySelectorAll<HTMLButtonElement>('[data-place-remove]').forEach(btn => {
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
