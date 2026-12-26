import { bindMapPanGesture, bindSafeImages, formatVnd, morphElementFromHtml, renderCloseButton, renderTripMediaGallery, renderVerifiedBadge } from '../../../common';
import { currentLang, defineElement, escapeHtml, formatHotelFallbackAddress, formatPlaceTitle, t } from '../../../core';
import {
    bindDirectionsClusters, buildCopyAddressText, buildTileLayerMarkup, clearAreaPrecache, closeOpenDirectionMenus,
    estimateTileCountForPoints, hydrateMapTileImages, isBrowserOnline, isLowBandwidthOrOffline,
    renderDirectionsGroup, renderOfflineEmptyState, renderOfflineMapToolbar, startAreaPrecache
} from '../../map';
import { getHotelImages } from './hotel-card.renderer';
import { HotelMapBase, TILE_SIZE, formatShortPrice, latLngToWorld } from './hotel-map.base';

export type { HotelMapViewportState, MapDestinationContext } from './hotel-map.base';

export class HotelMapElement extends HotelMapBase {
    protected renderView(): void {
        this._isDragging = false;
        this._hasDragMoved = false;
        const seq = ++this._renderSeq;
        this._eventsAbort?.abort();
        this._eventsAbort = new AbortController();
        const signal = this._eventsAbort.signal;
        morphElementFromHtml(this, this.buildMarkup());
        const hiddenPane = this.closest<HTMLElement>('.tp-keep-alive-pane[hidden]');
        if (hiddenPane?.dataset.keepAliveTab) {
            const suffix = hiddenPane.dataset.keepAliveTab;
            this.querySelectorAll<HTMLElement>('[data-canonical-id]').forEach(el => {
                if (el.dataset.canonicalId) el.id = `${el.dataset.canonicalId}-${suffix}`;
            });
        }
        const hiddenPage = this.closest<HTMLElement>('page-itinerary[hidden], page-planner[hidden]');
        if (hiddenPage) {
            const bgSuffix = hiddenPage.tagName.toLowerCase() === 'page-itinerary' ? 'timeline' : 'planner';
            this.querySelectorAll<HTMLElement>('[id]').forEach(el => {
                if (!el.id || el.id.endsWith(`--bg-${bgSuffix}`)) return;
                el.dataset.pageCanonId = el.id;
                el.id = `${el.id}--bg-${bgSuffix}`;
            });
        }
        this.bindEvents(signal);
        const isOfflineMode = isLowBandwidthOrOffline();
        void hydrateMapTileImages(this, isOfflineMode, () => this._renderSeq === seq);
    }

    protected buildMarkup(): string {
        const isOfflineMode = isLowBandwidthOrOffline();
        const hasBrowserOnline = isBrowserOnline();
        if (isOfflineMode && this._offlineState.isCacheChecked && !this._offlineState.cachedRange) {
            return renderOfflineEmptyState(this._offlineState, hasBrowserOnline);
        }

        const limits = this.getZoomLimits(isOfflineMode);
        const z = Math.max(limits.min, Math.min(limits.max, Math.round(this._zoom)));
        this._zoom = z;
        const centerWorld = latLngToWorld(this._centerLat, this._centerLng, z);
        const halfW = this._width / 2;
        const halfH = this._height / 2;

        const pinsHtml = this._hotels.map(h => {
            const w = latLngToWorld(h.lat!, h.lng!, z);
            const x = Math.round(w.x - centerWorld.x + halfW);
            const y = Math.round(w.y - centerWorld.y + halfH);
            const isSelected = Boolean(h.selected);
            const isFocused = this._focusedId === h.id;
            const cls = ['tp-hmap-pin', isSelected ? 'is-selected' : '', isFocused ? 'is-focused' : ''].filter(Boolean).join(' ');
            const shownVnd = h.estimatedNightlyVnd > 0 ? Math.round(h.estimatedNightlyVnd / this._priceDivisor) : 0;
            const label = shownVnd > 0 ? formatShortPrice(shownVnd) : (t('hotel.viewLivePrice').startsWith('View') ? 'Price ↗' : 'Giá ↗');
            return `
                <div class="${cls}" style="left:${x}px;top:${y}px;">
                    <button type="button" class="tp-hmap-pin-btn" data-hmap-pin="${escapeHtml(h.id)}"
                        title="${escapeHtml(formatPlaceTitle(h.name))}"
                        aria-label="${escapeHtml(formatPlaceTitle(h.name))} — ${escapeHtml(label)}">
                        <span class="tp-mono">${escapeHtml(label)}</span>
                    </button>
                </div>`;
        }).join('');

        const estTiles = this._offlineState.cachedRange ? 0 : estimateTileCountForPoints(this.getPrecachePoints());
        const focusedHotel = this._focusedId ? (this._hotels.find(h => h.id === this._focusedId) ?? null) : null;
        const focusedPopupHtml = focusedHotel ? (() => {
            const rawImgs = getHotelImages(focusedHotel);
            const imgs = isOfflineMode ? rawImgs.filter(u => u.startsWith('blob:')) : rawImgs;
            const displayName = formatPlaceTitle(focusedHotel.name);
            const addr = formatHotelFallbackAddress({
                address: focusedHotel.address,
                area: focusedHotel.area,
                destination: this._destinationCity || undefined,
                lat: focusedHotel.lat,
                lng: focusedHotel.lng,
                lang: currentLang()
            });
            const amenities = (focusedHotel.amenities && focusedHotel.amenities.length > 0 ? focusedHotel.amenities : focusedHotel.highlights) || [];
            const shownVnd = focusedHotel.estimatedNightlyVnd > 0 ? Math.round(focusedHotel.estimatedNightlyVnd / this._priceDivisor) : 0;
            const liveUrl = focusedHotel.otaLinks?.googleHotels || focusedHotel.bookingUrl || '';
            return `
            <aside class="tp-map-popup tp-hmap-popup" role="dialog" aria-label="${escapeHtml(displayName)}">
                ${renderTripMediaGallery({
                    topic: 'hotel',
                    images: imgs,
                    alt: displayName,
                    aspect: '16/9',
                    variant: 'popup',
                    maxThumbs: 4,
                    noPhotoLabel: t('media.noRealPhoto'),
                    loadingLabel: t('media.loadingPhoto'),
                    topicLabel: t('media.topic.hotel'),
                    prevLabel: t('hotel.prevPhoto'),
                    nextLabel: t('hotel.nextPhoto'),
                    thumbsAriaLabel: displayName,
                    openGalleryHotelId: imgs.length > 1 ? focusedHotel.id : undefined,
                    photoCountLabel: t('hotel.photoCount')
                })}
                <div class="tp-map-popup-body">
                    <div class="tp-map-popup-head">
                        <span class="tp-cat-pill is-hotel">${escapeHtml(t('map.cat.hotel'))}</span>
                        ${renderVerifiedBadge(focusedHotel.verifiedSource, t('nb.verifiedBadge'))}
                        <span class="tp-hotel-stars">${escapeHtml(focusedHotel.stars || '★')}</span>
                        ${focusedHotel.rating && focusedHotel.rating !== '—' ? `<span class="tp-hotel-score-pill tp-mono">${escapeHtml(focusedHotel.rating)}</span>` : ''}
                        ${renderCloseButton({ id: 'btn-hmap-close-popup', ariaLabel: t('btn.close'), className: 'tp-map-popup-close', isCompact: true })}
                    </div>
                    <h4>${escapeHtml(displayName)}</h4>
                    ${addr ? `<div class="tp-map-popup-addr-row"><p class="tp-map-popup-addr" title="${escapeHtml(addr)}">📍 ${escapeHtml(addr)}</p></div>` : ''}
                    ${focusedHotel.reason ? `<p class="tp-map-popup-hl">${escapeHtml(focusedHotel.reason)}</p>` : ''}
                    ${amenities.length > 0 ? `<div class="tp-popup-tags">${amenities.slice(0, 5).map(a => `<span class="tp-popup-tag">${escapeHtml(a)}</span>`).join('')}</div>` : ''}
                    <div class="tp-map-popup-meta">
                        <span class="tp-mono">${shownVnd > 0 ? escapeHtml(formatVnd(shownVnd)) : escapeHtml(t('hotel.checkLivePrice'))}</span>
                        ${/^https?:\/\//i.test(liveUrl) ? `<a class="tp-hmap-live-link" href="${escapeHtml(liveUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(t('hotel.viewLivePrice'))}</a>` : ''}
                        ${renderDirectionsGroup({ name: displayName, address: addr, lat: focusedHotel.lat, lng: focusedHotel.lng, copyText: buildCopyAddressText(displayName, addr), variant: 'popup' })}
                    </div>
                </div>
            </aside>`;
        })() : '';
        return `
        <div class="tp-hmap-stage" role="region" aria-label="${escapeHtml(t('hotel.mapAria'))}">
            <div class="tp-map-tiles">${buildTileLayerMarkup(centerWorld, z, this._width, this._height, isOfflineMode, TILE_SIZE)}</div>
            <div class="tp-map-pins">${pinsHtml}</div>
            ${renderOfflineMapToolbar(this._offlineState, isOfflineMode, hasBrowserOnline, estTiles)}
            ${!isOfflineMode && (this._isAreaDirty || this._isSearchingArea) ? `
                <button type="button" class="tp-hmap-search-area-btn" id="btn-hmap-search-area"${this._isSearchingArea ? ' disabled' : ''}>
                    ${escapeHtml(t(this._isSearchingArea ? 'hotel.searchingArea' : 'hotel.searchThisArea'))}
                </button>` : ''}
            <div class="tp-map-controls">
                <button type="button" class="tp-map-ctrl" id="btn-hmap-in" aria-label="${escapeHtml(t('map.zoomIn'))}"${z >= limits.max ? ' disabled' : ''}>+</button>
                <button type="button" class="tp-map-ctrl" id="btn-hmap-out" aria-label="${escapeHtml(t('map.zoomOut'))}"${z <= limits.min ? ' disabled' : ''}>−</button>
                <button type="button" class="tp-map-ctrl" id="btn-hmap-fit" aria-label="${escapeHtml(t('map.fitBounds'))}">⌖</button>
            </div>
            <span class="tp-hmap-attrib">© OpenStreetMap contributors</span>
            ${focusedPopupHtml}
        </div>`;
    }

    private bindEvents(signal: AbortSignal): void {
        const opts = { signal };
        this.querySelector('[data-canonical-id="btn-map-offline-dl"], #btn-map-offline-dl')?.addEventListener('click', e => {
            e.stopPropagation();
            if (this._offlineState.isDownloading) return;
            this._precacheAbort?.abort();
            this._precacheAbort = new AbortController();
            const hotelImgUrls = this._hotels.flatMap(h => [h.imageUrl, ...(h.images || [])].filter((u): u is string => Boolean(u)));
            void startAreaPrecache(
                this.getPrecachePoints(), this._offlineState, this._precacheAbort,
                () => this.renderView(), () => this.renderView(), this._destinationKey, hotelImgUrls
            );
        }, opts);
        this.querySelector('[data-canonical-id="btn-map-offline-clear"], #btn-map-offline-clear')?.addEventListener('click', e => {
            e.stopPropagation();
            void clearAreaPrecache(this.getPrecachePoints(), this._offlineState, () => this.renderView(), this._destinationKey);
        }, opts);
        this.querySelector('[data-canonical-id="btn-map-offline-cancel"], #btn-map-offline-cancel')?.addEventListener('click', e => {
            e.stopPropagation();
            this._precacheAbort?.abort();
        }, opts);
        this.querySelector('#btn-hmap-in')?.addEventListener('click', () => {
            const limits = this.getZoomLimits(isLowBandwidthOrOffline());
            this._zoom = Math.min(limits.max, this._zoom + 1);
            this._isAreaDirty = true;
            this.renderView();
            this.dispatchEvent(new CustomEvent('tp:hotel-map-moveend', {
                bubbles: true,
                detail: { bounds: this.getBounds(), center: { lat: this._centerLat, lng: this._centerLng }, zoom: this._zoom, isAreaDirty: this._isAreaDirty }
            }));
        }, opts);
        this.querySelector('#btn-hmap-out')?.addEventListener('click', () => {
            const limits = this.getZoomLimits(isLowBandwidthOrOffline());
            this._zoom = Math.max(limits.min, this._zoom - 1);
            this._isAreaDirty = true;
            this.renderView();
            this.dispatchEvent(new CustomEvent('tp:hotel-map-moveend', {
                bubbles: true,
                detail: { bounds: this.getBounds(), center: { lat: this._centerLat, lng: this._centerLng }, zoom: this._zoom, isAreaDirty: this._isAreaDirty }
            }));
        }, opts);
        this.querySelector('#btn-hmap-fit')?.addEventListener('click', () => {
            this.computeFitBounds();
            const limits = this.getZoomLimits(isLowBandwidthOrOffline());
            this._zoom = Math.max(limits.min, Math.min(limits.max, this._zoom));
            this._isAreaDirty = false;
            this.renderView();
        }, opts);
        this.querySelector('#btn-hmap-search-area')?.addEventListener('click', e => {
            e.stopPropagation();
            if (this._isSearchingArea) return;
            this.dispatchEvent(new CustomEvent('tp:hotel-map-search-bounds', {
                bubbles: true,
                detail: this.getBounds()
            }));
        }, opts);
        this.querySelectorAll<HTMLButtonElement>('[data-hmap-pin]').forEach(btn => {
            btn.addEventListener('pointerdown', () => {
                this._hasDragMoved = false;
            }, opts);
            btn.addEventListener('click', e => {
                e.stopPropagation();
                if (this._hasDragMoved) return;
                const id = btn.dataset.hmapPin;
                if (!id) return;
                const nextId = this._focusedId === id ? null : id;
                this.closePopup();
                this._focusedId = nextId;
                this.renderView();
                this.dispatchEvent(new CustomEvent('tp:hotel-pin-select', { bubbles: true, detail: nextId }));
            }, opts);
        });

        this.querySelector('#btn-hmap-close-popup')?.addEventListener('click', e => {
            e.stopPropagation();
            this.closePopup(true);
        }, opts);
        bindDirectionsClusters(this);
        this.querySelector('.tp-hmap-popup')?.addEventListener('click', e => {
            closeOpenDirectionMenus(this, e.target);
        }, opts);
        this.querySelector<HTMLElement>('.tp-hmap-popup')?.addEventListener('keydown', e => {
            if (e.key === 'Escape') this.closePopup(true);
        }, opts);
        bindSafeImages(this);

        const stageElement = this.querySelector<HTMLElement>('.tp-hmap-stage');
        if (!stageElement) return;
        bindMapPanGesture(stageElement, {
            ignoreSelector: 'button, a, .tp-hmap-popup',
            getPanLayers: () => Array.from(this.querySelectorAll<HTMLElement>('.tp-map-tiles, .tp-map-pins')),
            thresholdPx: 4,
            shouldUseManhattanThreshold: true,
            signal,
            onStateChange: (isDragging, hasMoved) => {
                this._isDragging = isDragging;
                this._hasDragMoved = hasMoved;
            },
            onPanCommit: (dragDx, dragDy) => {
                const z = Math.round(this._zoom);
                const scale = TILE_SIZE * Math.pow(2, z);
                const world = latLngToWorld(this._centerLat, this._centerLng, z);
                const nextX = world.x - dragDx;
                const nextY = Math.max(0, Math.min(scale, world.y - dragDy));
                this._centerLng = (nextX / scale) * 360 - 180;
                const n = Math.PI - (2 * Math.PI * nextY) / scale;
                this._centerLat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
                this._isAreaDirty = true;
                this.renderView();
                this.dispatchEvent(new CustomEvent('tp:hotel-map-moveend', {
                    bubbles: true,
                    detail: { bounds: this.getBounds(), center: { lat: this._centerLat, lng: this._centerLng }, zoom: this._zoom, isAreaDirty: this._isAreaDirty }
                }));
            },
            onTapWithoutMove: e => {
                if (!this._focusedId) return;
                const targetElement = e.target as HTMLElement | null;
                if (!targetElement?.closest('.tp-map-popup, [data-hmap-pin], .tp-map-controls')) {
                    this.closePopup(true);
                }
            }
        });
    }
}

export function registerHotelMapElement(): void {
    defineElement('tp-hotel-map', HotelMapElement);
}
