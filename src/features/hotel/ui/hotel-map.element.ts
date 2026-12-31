import { bindMapPanGesture, bindSafeImages, morphElementFromHtml } from '../../../common';
import { currentLang, defineElement, escapeHtml, t } from '../../../core';
import {
    buildTileLayerMarkup, clearAreaPrecache, closeOpenDirectionMenus,
    estimateTileCountForPoints, hydrateMapTileImages, isBrowserOnline, isLowBandwidthOrOffline,
    renderOfflineEmptyState, renderOfflineMapToolbar, startAreaPrecache, updateOfflineToolbarInPlace
} from '../../map';
import { HotelMapBase, TILE_SIZE, latLngToWorld } from './hotel-map.base';
import { renderHotelMapPins, renderHotelMapPopup } from './hotel-map-popup.renderer';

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
        void hydrateMapTileImages(this, isOfflineMode, () => this._renderSeq === seq, currentLang());
    }

    protected buildMarkup(): string {
        const lang = currentLang();
        const isOfflineMode = isLowBandwidthOrOffline();
        const hasBrowserOnline = isBrowserOnline();
        if (isOfflineMode && this._offlineState.isCacheChecked && !this._offlineState.cachedRange) {
            return renderOfflineEmptyState(this._offlineState, hasBrowserOnline);
        }

        const limits = this.getZoomLimits(isOfflineMode);
        const z = Math.max(limits.min, Math.min(limits.max, Math.round(this._zoom)));
        this._zoom = z;
        const centerWorld = latLngToWorld(this._centerLat, this._centerLng, z);
        const pinsHtml = renderHotelMapPins({
            hotels: this._hotels,
            focusedId: this._focusedId,
            priceDivisor: this._priceDivisor,
            zoom: z,
            centerWorld,
            halfW: this._width / 2,
            halfH: this._height / 2,
            lang
        });
        const estTiles = this._offlineState.cachedRange ? 0 : estimateTileCountForPoints(this.getPrecachePoints());
        const focusedHotel = this._focusedId ? (this._hotels.find(h => h.id === this._focusedId) ?? null) : null;
        const focusedPopupHtml = focusedHotel
            ? renderHotelMapPopup(focusedHotel, {
                isOfflineMode,
                destinationCity: this._destinationCity,
                priceDivisor: this._priceDivisor,
                lang,
                hotelStay: this._hotelStay
            })
            : '';

        return `
        <div class="tp-hmap-stage" data-map-lang="${lang}" role="region" aria-label="${escapeHtml(t('hotel.mapAria'))}">
            <div class="tp-map-tiles">${buildTileLayerMarkup(centerWorld, z, this._width, this._height, isOfflineMode, TILE_SIZE, lang)}</div>
            <div class="tp-map-pins">${pinsHtml}</div>
            ${renderOfflineMapToolbar(this._offlineState, isOfflineMode, hasBrowserOnline, estTiles)}
            ${!isOfflineMode && (this._isAreaDirty || this._isSearchingArea) ? `
                <button type="button" class="tp-hmap-search-area-btn" id="btn-hmap-search-area" aria-busy="${this._isSearchingArea ? 'true' : 'false'}">
                    ${escapeHtml(t(this._isSearchingArea && !this._isAreaDirty ? 'hotel.searchingArea' : 'hotel.searchThisArea'))}
                </button>` : ''}
            <div class="tp-map-controls">
                <button type="button" class="tp-map-ctrl" id="btn-hmap-in" aria-label="${escapeHtml(t('map.zoomIn'))}"${z >= limits.max ? ' disabled' : ''}>+</button>
                <button type="button" class="tp-map-ctrl" id="btn-hmap-out" aria-label="${escapeHtml(t('map.zoomOut'))}"${z <= limits.min ? ' disabled' : ''}>−</button>
                <button type="button" class="tp-map-ctrl" id="btn-hmap-fit" aria-label="${escapeHtml(t('map.fitBounds'))}">⌖</button>
            </div>
            <span class="tp-hmap-attrib">© OpenStreetMap contributors, © CARTO</span>
            ${focusedPopupHtml}
        </div>`;
    }

    private emitMoveEnd(): void {
        this.dispatchEvent(new CustomEvent('tp:hotel-map-moveend', {
            bubbles: true,
            detail: { bounds: this.getBounds(), center: { lat: this._centerLat, lng: this._centerLng }, zoom: this._zoom, isAreaDirty: this._isAreaDirty }
        }));
    }

    private bindEvents(signal: AbortSignal): void {
        const opts = { signal };
        this.querySelector('[data-canonical-id="btn-map-offline-dl"], #btn-map-offline-dl')?.addEventListener('click', e => {
            e.stopPropagation();
            if (this._offlineState.isDownloading) return;
            this._precacheAbort?.abort();
            this._precacheAbort = new AbortController();
            const hotelImgUrls = this._hotels.flatMap(h => [h.imageUrl, ...(h.images || [])].filter((u): u is string => Boolean(u)));
            const patchProgress = () => {
                const html = renderOfflineMapToolbar(this._offlineState, isLowBandwidthOrOffline(), isBrowserOnline(), 0);
                if (!updateOfflineToolbarInPlace(this, html, () => this._precacheAbort?.abort()) && !this._isDragging) this.renderView();
            };
            const finishPrecache = () => {
                if (this._isDragging) { this._hasPendingRenderAfterDrag = true; return; }
                this.renderView();
            };
            void startAreaPrecache(
                this.getPrecachePoints(), this._offlineState, this._precacheAbort,
                patchProgress, finishPrecache, this._destinationKey, hotelImgUrls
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
            this.emitMoveEnd();
        }, opts);
        this.querySelector('#btn-hmap-out')?.addEventListener('click', () => {
            const limits = this.getZoomLimits(isLowBandwidthOrOffline());
            this._zoom = Math.max(limits.min, this._zoom - 1);
            this._isAreaDirty = true;
            this.renderView();
            this.emitMoveEnd();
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
            if (this._isSearchingArea && !this._isAreaDirty) return;
            this._isAreaDirty = false;
            this.dispatchEvent(new CustomEvent('tp:hotel-map-search-bounds', { bubbles: true, detail: this.getBounds() }));
        }, opts);
        this.querySelectorAll<HTMLButtonElement>('[data-hmap-pin]').forEach(btn => {
            btn.addEventListener('pointerdown', () => { this._hasDragMoved = false; }, opts);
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
                if (!isDragging && !hasMoved && this._hasPendingRenderAfterDrag) {
                    this._hasPendingRenderAfterDrag = false;
                    this.renderView();
                }
            },
            onPanCommit: (dragDx, dragDy) => {
                const z = Math.round(this._zoom);
                const scale = TILE_SIZE * Math.pow(2, z);
                const world = latLngToWorld(this._centerLat, this._centerLng, z);
                const nextX = world.x - dragDx;
                const nextY = Math.max(0, Math.min(scale, world.y - dragDy));
                this._hasPendingRenderAfterDrag = false;
                this._centerLng = ((((nextX / scale) * 360 - 180 + 180) % 360) + 360) % 360 - 180;
                const n = Math.PI - (2 * Math.PI * nextY) / scale;
                this._centerLat = Math.max(-85, Math.min(85, (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)))));
                this._isAreaDirty = true;
                this.renderView();
                this.emitMoveEnd();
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
