import { getActiveUiPlatform } from '../../../../core';
import { type MapBounds } from '../../infrastructure/osm-places.api';
import { filterAndSortHotels, HOTELS_PER_PAGE } from '../../../hotel';
import { HotelMapElement } from '../../../hotel';
import { collapseTabFiltersAndFocus, expandTabFilters } from './filter-collapse.helper';
import { isDesktopOrTabletSplitViewport, openInPlaceListDetail } from './bind-inline-detail.helper';
import { enterSplitMapSurface, exitSplitMapSurface, openPlaceDetailDrawer } from './bind-split-drawer.helper';
import { enrichSinglePlaceImage } from '../controllers/place-image-sync.controller';
import type { ItineraryViewElement } from '../itinerary-view.element';

export class BindHotelsMethods {
    bindHotelList(this: ItineraryViewElement): void {
        const root = this.getBindRoot();
        const toggleMapBtn = root.querySelector<HTMLButtonElement>('#btn-toggle-hotel-map');
        toggleMapBtn?.addEventListener('click', () => {
            if (toggleMapBtn.hasAttribute('data-enter-split-map') || toggleMapBtn.hasAttribute('data-exit-split-map')) return;
            if (this._shouldShowHotelMap) exitSplitMapSurface(this, 'hotels');
            else enterSplitMapSurface(this, 'hotels');
        }, { signal: this.getBindSignal() });

        root.querySelectorAll<HTMLButtonElement>('[data-hotel-page]').forEach(btn => {
            btn.addEventListener('click', () => {
                const next = Number(btn.dataset.hotelPage || 1);
                if (!Number.isFinite(next) || next < 1) return;
                this._hotelPage = next;
                this.renderView(undefined, false, 'active');
            }, { signal: this.getBindSignal() });
        });

        this._hotelLazyObserver?.disconnect();
        this._hotelLazyObserver = null;
        const sentinelElement = root.querySelector<HTMLElement>('#tp-hotel-load-sentinel');
        if (sentinelElement && typeof IntersectionObserver !== 'undefined') {
            const listCol = root.querySelector<HTMLElement>('.tp-hotels-list-col');
            const isScrollBox = listCol && listCol.scrollHeight > listCol.clientHeight + 8;
            this._hotelLazyObserver = new IntersectionObserver(entries => {
                if (entries.some(en => en.isIntersecting)) {
                    const nextPage = Number(sentinelElement.dataset.hotelNextPage || (this._hotelPage + 1));
                    this._hotelLazyObserver?.disconnect();
                    this._hotelLazyObserver = null;
                    this._hotelPage = nextPage;
                    this.renderView(undefined, false, 'active');
                }
            }, {
                root: isScrollBox ? listCol : null,
                rootMargin: '120px'
            });
            this._hotelLazyObserver.observe(sentinelElement);
        }

        const focusHotelCard = (id: string) => {
            this._focusedHotelId = id;
            if (!this._shouldShowHotelMap || getActiveUiPlatform() === 'mobile') {
                enterSplitMapSurface(this, 'hotels', id);
            } else {
                root.querySelector<HotelMapElement>('#el-hotel-map')?.focusHotel(id);
                root.querySelectorAll<HTMLElement>('[data-hotel-card-id]').forEach(card => {
                    card.classList.toggle('is-map-focused', card.dataset.hotelCardId === id);
                });
            }
            void this.enrichHotelAddress(id);
            void enrichSinglePlaceImage(this, id);
        };

        root.querySelectorAll<HTMLElement>('[data-hotel-card-id]').forEach(card => {
            const id = card.dataset.hotelCardId || null;
            if (!id) return;
            card.addEventListener('click', e => {
                const targetElement = e.target as HTMLElement | null;
                if (!targetElement?.closest('[data-open-detail-hotel]') && targetElement?.closest('a, button, summary, details, input, trip-place-actions')) return;
                const isSplitMapActive = this._shouldShowHotelMap && isDesktopOrTabletSplitViewport();
                if (isSplitMapActive) {
                    openInPlaceListDetail(this, { kind: 'hotel', id, surface: 'hotels' }, card);
                    return;
                }
                openPlaceDetailDrawer(this, { kind: 'hotel', id, surface: 'hotels' });
                void this.enrichHotelAddress(id);
                void enrichSinglePlaceImage(this, id);
            }, { signal: this.getBindSignal() });
        });

        root.querySelectorAll<HTMLButtonElement>('[data-focus-hotel-map]').forEach(btn => {
            btn.addEventListener('click', e => {
                e.stopPropagation();
                const id = btn.dataset.focusHotelMap || null;
                if (id) focusHotelCard(id);
            }, { signal: this.getBindSignal() });
        });

        root.querySelector<HotelMapElement>('#el-hotel-map')?.addEventListener('tp:hotel-pin-select', e => {
            if (!this._plan) return;
            const id = (e as CustomEvent<string | null>).detail || null;
            this._focusedHotelId = id;
            if (!id) {
                root.querySelectorAll<HTMLElement>('[data-hotel-card-id]').forEach(card => {
                    card.classList.remove('is-map-focused');
                });
                return;
            }
            const visible = filterAndSortHotels(this._hotelCache.getHotelsInActiveBounds(), this._hotelFilter);
            const idx = visible.findIndex(h => h.id === id);
            if (idx >= 0) {
                const targetPage = Math.floor(idx / HOTELS_PER_PAGE) + 1;
                if (targetPage !== this._hotelPage) {
                    this._hotelPage = targetPage;
                    this.renderView(undefined, false, 'active');
                } else {
                    root.querySelectorAll<HTMLElement>('[data-hotel-card-id]').forEach(card => {
                        card.classList.toggle('is-map-focused', card.dataset.hotelCardId === id);
                    });
                }
                root.querySelector<HTMLElement>(`[data-hotel-card-id="${id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }
            void this.enrichHotelAddress(id);
        }, { signal: this.getBindSignal() });

        root.querySelector<HotelMapElement>('#el-hotel-map')?.addEventListener('tp:hotel-map-search-bounds', e => {
            const bounds = (e as CustomEvent<MapBounds>).detail;
            if (!bounds || !this._plan) return;
            void this.searchHotelsInMapBounds(bounds);
        }, { signal: this.getBindSignal() });

        root.querySelector<HotelMapElement>('#el-hotel-map')?.addEventListener('tp:hotel-map-moveend', e => {
            const detail = (e as CustomEvent<{ center?: { lat: number; lng: number }; zoom?: number; isAreaDirty?: boolean }>).detail;
            if (!detail?.center || !Number.isFinite(detail.zoom)) return;
            this._hotelMapView = {
                destinationKey: this._hotelDestKey || this.resolveDestinationCoords().key,
                lat: detail.center.lat,
                lng: detail.center.lng,
                zoom: detail.zoom!,
                isAreaDirty: Boolean(detail.isAreaDirty)
            };
        }, { signal: this.getBindSignal() });

        root.querySelectorAll<HTMLButtonElement>('[data-focus-pinned-hotel]').forEach(btn => {
            btn.addEventListener('click', () => {
                const id = btn.dataset.focusPinnedHotel || '';
                const target = this._hotelCache.getAllCached().find(h => h.id === id);
                if (!target || !Number.isFinite(target.lat) || !Number.isFinite(target.lng)) return;
                const zoom = this._hotelMapView?.zoom ?? 13;
                this._focusedHotelId = id;
                this._hotelMapView = {
                    destinationKey: this._hotelDestKey || this.resolveDestinationCoords().key,
                    lat: target.lat!,
                    lng: target.lng!,
                    zoom,
                    isAreaDirty: false
                };
                this._hotelCache.setActiveBounds(null);
                const mapEl = root.querySelector<HotelMapElement>('#el-hotel-map');
                if (mapEl) {
                    mapEl.setView(target.lat!, target.lng!, zoom);
                    this._hotelCache.setActiveBounds(mapEl.getBounds());
                }
                this._hotelPage = 1;
                this.renderView(`[data-hotel-card-id="${id}"]`, false, 'active');
            }, { signal: this.getBindSignal() });
        });
    }

    bindHotelPaneControls(this: ItineraryViewElement, paneEl: HTMLElement, signal: AbortSignal): void {
        paneEl.querySelector('#btn-search-hotels')?.addEventListener('click', () => {
            collapseTabFiltersAndFocus(this, 'hotels', paneEl);
            void this.searchHotelsExplicit();
        }, { signal });
        paneEl.querySelector<HTMLInputElement>('#tp-hotel-search')?.addEventListener('keydown', e => {
            if (e.key !== 'Enter') return;
            e.preventDefault();
            collapseTabFiltersAndFocus(this, 'hotels', paneEl);
            void this.searchHotelsExplicit();
        }, { signal });
        paneEl.querySelector('#tp-hotel-search')?.addEventListener('focus', () => {
            if (paneEl.classList.contains('is-filter-collapsed')) expandTabFilters(this, 'hotels', paneEl);
        }, { signal });
        paneEl.querySelector('app-scraper-stage[cancel-event="tp:cancel-hotel-search"]')?.addEventListener('tp:cancel-hotel-search', () => {
            this._hotelReloadCtrl?.abort();
            this._hotelReloadCtrl = null;
            this._isHotelsLoading = false;
            this.renderView('#btn-search-hotels', false, 'active');
        }, { signal });
    }
}
