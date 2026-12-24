import { type MapBounds } from '../../infrastructure/osm-places.api';
import { filterAndSortHotels, HOTELS_PER_PAGE } from '../../../hotel';
import { HotelMapElement } from '../../../hotel';
import type { ItineraryViewElement } from '../itinerary-view.element';

export class BindHotelsMethods {
    bindHotelList(this: ItineraryViewElement): void {
        this.querySelector('#btn-toggle-hotel-map')?.addEventListener('click', () => {
            this._shouldShowHotelMap = !this._shouldShowHotelMap;
            this.renderView('#btn-toggle-hotel-map');
            if (this._shouldShowHotelMap) this.invalidateVisibleMaps();
        }, { signal: this.getBindSignal() });

        this.querySelectorAll<HTMLButtonElement>('[data-hotel-page]').forEach(btn => {
            btn.addEventListener('click', () => {
                const next = Number(btn.dataset.hotelPage || 1);
                if (!Number.isFinite(next) || next < 1) return;
                this._hotelPage = next;
                this.renderView();
            }, { signal: this.getBindSignal() });
        });

        this._hotelLazyObserver?.disconnect();
        this._hotelLazyObserver = null;
        const sentinelElement = this.querySelector<HTMLElement>('#tp-hotel-load-sentinel');
        if (sentinelElement && typeof IntersectionObserver !== 'undefined') {
            const listCol = this.querySelector<HTMLElement>('.tp-hotels-list-col');
            const isScrollBox = listCol && listCol.scrollHeight > listCol.clientHeight + 8;
            this._hotelLazyObserver = new IntersectionObserver(entries => {
                if (entries.some(en => en.isIntersecting)) {
                    const nextPage = Number(sentinelElement.dataset.hotelNextPage || (this._hotelPage + 1));
                    this._hotelLazyObserver?.disconnect();
                    this._hotelLazyObserver = null;
                    this._hotelPage = nextPage;
                    this.renderView();
                }
            }, {
                root: isScrollBox ? listCol : null,
                rootMargin: '120px'
            });
            this._hotelLazyObserver.observe(sentinelElement);
        }

        const focusHotelCard = (id: string) => {
            this._focusedHotelId = id;
            this.querySelector<HotelMapElement>('#el-hotel-map')?.focusHotel(id);
            this.querySelectorAll<HTMLElement>('[data-hotel-card-id]').forEach(card => {
                card.classList.toggle('is-map-focused', card.dataset.hotelCardId === id);
            });
            void this.enrichHotelAddress(id);
        };

        this.querySelectorAll<HTMLElement>('[data-hotel-card-id]').forEach(card => {
            const id = card.dataset.hotelCardId || null;
            if (!id) return;
            card.addEventListener('click', e => {
                const targetElement = e.target as HTMLElement | null;
                if (targetElement?.closest('a, button, summary, details, input')) return;
                focusHotelCard(id);
            }, { signal: this.getBindSignal() });
        });

        this.querySelectorAll<HTMLButtonElement>('[data-focus-hotel-map]').forEach(btn => {
            btn.addEventListener('click', e => {
                e.stopPropagation();
                const id = btn.dataset.focusHotelMap || null;
                if (id) focusHotelCard(id);
            }, { signal: this.getBindSignal() });
        });

        this.querySelector<HotelMapElement>('#el-hotel-map')?.addEventListener('tp:hotel-pin-select', e => {
            if (!this._plan) return;
            const id = (e as CustomEvent<string | null>).detail || null;
            this._focusedHotelId = id;
            if (!id) {
                this.querySelectorAll<HTMLElement>('[data-hotel-card-id]').forEach(card => {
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
                    this.renderView();
                } else {
                    this.querySelectorAll<HTMLElement>('[data-hotel-card-id]').forEach(card => {
                        card.classList.toggle('is-map-focused', card.dataset.hotelCardId === id);
                    });
                }
                this.querySelector<HTMLElement>(`[data-hotel-card-id="${id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }
            void this.enrichHotelAddress(id);
        }, { signal: this.getBindSignal() });

        this.querySelector<HotelMapElement>('#el-hotel-map')?.addEventListener('tp:hotel-map-search-bounds', e => {
            const bounds = (e as CustomEvent<MapBounds>).detail;
            if (!bounds || !this._plan) return;
            void this.searchHotelsInMapBounds(bounds);
        }, { signal: this.getBindSignal() });

        this.querySelector<HotelMapElement>('#el-hotel-map')?.addEventListener('tp:hotel-map-moveend', e => {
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

        this.querySelectorAll<HTMLButtonElement>('[data-focus-pinned-hotel]').forEach(btn => {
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
                const mapEl = this.querySelector<HotelMapElement>('#el-hotel-map');
                if (mapEl) {
                    mapEl.setView(target.lat!, target.lng!, zoom);
                    this._hotelCache.setActiveBounds(mapEl.getBounds());
                }
                this._hotelPage = 1;
                this.renderView(`[data-hotel-card-id="${id}"]`);
            }, { signal: this.getBindSignal() });
        });
    }
}
