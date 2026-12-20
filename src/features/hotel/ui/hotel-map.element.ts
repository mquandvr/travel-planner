import { defineElement, escapeHtml, t } from '../../../core';
import {
    buildTileLayerMarkup, clearAreaPrecache, estimateTileCountForPoints,
    hydrateMapTileImages, isBrowserOnline, isLowBandwidthOrOffline,
    renderOfflineEmptyState, renderOfflineMapToolbar, startAreaPrecache
} from '../../map';
import { HotelMapBase, TILE_SIZE, formatShortPrice, latLngToWorld } from './hotel-map.base';

export type { HotelMapViewportState, MapDestinationContext } from './hotel-map.base';

export class HotelMapElement extends HotelMapBase {
    protected renderView(): void {
        this._dragging = false;
        this._dragMoved = false;
        const seq = ++this._renderSeq;
        this.innerHTML = this.buildMarkup();
        this.bindEvents();
        const offlineMode = isLowBandwidthOrOffline();
        void hydrateMapTileImages(this, offlineMode, () => this._renderSeq === seq);
    }

    protected buildMarkup(): string {
        const offlineMode = isLowBandwidthOrOffline();
        const browserOnline = isBrowserOnline();
        if (offlineMode && this._offlineState.cacheChecked && !this._offlineState.cachedRange) {
            return renderOfflineEmptyState(this._offlineState, browserOnline);
        }

        const limits = this.getZoomLimits(offlineMode);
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
            const liveUrl = h.otaLinks?.googleHotels || h.bookingUrl || '#';
            return `
                <div class="${cls}" style="left:${x}px;top:${y}px;">
                    <button type="button" class="tp-hmap-pin-btn" data-hmap-pin="${escapeHtml(h.id)}"
                        aria-label="${escapeHtml(h.name)} — ${escapeHtml(label)}">
                        <span class="tp-mono">${escapeHtml(label)}</span>
                    </button>
                    <div class="tp-map-pin-tip">
                        <strong>${escapeHtml(h.name)}${h.stars ? ` · ${escapeHtml(h.stars)}` : ''}</strong>
                        ${/^https?:\/\//i.test(liveUrl) ? `<a class="tp-hmap-live-link" href="${escapeHtml(liveUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(t('hotel.viewLivePrice'))}</a>` : ''}
                    </div>
                </div>`;
        }).join('');

        const estTiles = this._offlineState.cachedRange ? 0 : estimateTileCountForPoints(this.getPrecachePoints());
        return `
        <div class="tp-hmap-stage" role="region" aria-label="${escapeHtml(t('hotel.mapAria'))}">
            <div class="tp-map-tiles">${buildTileLayerMarkup(centerWorld, z, this._width, this._height, offlineMode, TILE_SIZE)}</div>
            <div class="tp-map-pins">${pinsHtml}</div>
            ${renderOfflineMapToolbar(this._offlineState, offlineMode, browserOnline, estTiles)}
            ${!offlineMode && (this._areaDirty || this._searchingArea) ? `
                <button type="button" class="tp-hmap-search-area-btn" id="btn-hmap-search-area"${this._searchingArea ? ' disabled' : ''}>
                    ${escapeHtml(t(this._searchingArea ? 'hotel.searchingArea' : 'hotel.searchThisArea'))}
                </button>` : ''}
            <div class="tp-map-controls">
                <button type="button" class="tp-map-ctrl" id="btn-hmap-in" aria-label="${escapeHtml(t('map.zoomIn'))}"${z >= limits.max ? ' disabled' : ''}>+</button>
                <button type="button" class="tp-map-ctrl" id="btn-hmap-out" aria-label="${escapeHtml(t('map.zoomOut'))}"${z <= limits.min ? ' disabled' : ''}>−</button>
                <button type="button" class="tp-map-ctrl" id="btn-hmap-fit" aria-label="${escapeHtml(t('map.fitBounds'))}">⌖</button>
            </div>
            <span class="tp-hmap-attrib">© OpenStreetMap contributors</span>
        </div>`;
    }

    private bindEvents(): void {
        this.querySelector('#btn-map-offline-dl')?.addEventListener('click', e => {
            e.stopPropagation();
            if (this._offlineState.downloading) return;
            this._precacheAbort?.abort();
            this._precacheAbort = new AbortController();
            const hotelImgUrls = this._hotels.flatMap(h => [h.imageUrl, ...(h.images || [])].filter((u): u is string => Boolean(u)));
            void startAreaPrecache(
                this.getPrecachePoints(), this._offlineState, this._precacheAbort,
                () => this.renderView(), () => this.renderView(), this._destinationKey, hotelImgUrls
            );
        });
        this.querySelector('#btn-map-offline-clear')?.addEventListener('click', e => {
            e.stopPropagation();
            void clearAreaPrecache(this.getPrecachePoints(), this._offlineState, () => this.renderView(), this._destinationKey);
        });
        this.querySelector('#btn-map-offline-cancel')?.addEventListener('click', e => {
            e.stopPropagation();
            this._precacheAbort?.abort();
        });
        this.querySelector('#btn-hmap-in')?.addEventListener('click', () => {
            const limits = this.getZoomLimits(isLowBandwidthOrOffline());
            this._zoom = Math.min(limits.max, this._zoom + 1);
            this._areaDirty = true;
            this.renderView();
            this.dispatchEvent(new CustomEvent('tp:hotel-map-moveend', {
                bubbles: true,
                detail: { bounds: this.getBounds(), center: { lat: this._centerLat, lng: this._centerLng }, zoom: this._zoom, areaDirty: this._areaDirty }
            }));
        });
        this.querySelector('#btn-hmap-out')?.addEventListener('click', () => {
            const limits = this.getZoomLimits(isLowBandwidthOrOffline());
            this._zoom = Math.max(limits.min, this._zoom - 1);
            this._areaDirty = true;
            this.renderView();
            this.dispatchEvent(new CustomEvent('tp:hotel-map-moveend', {
                bubbles: true,
                detail: { bounds: this.getBounds(), center: { lat: this._centerLat, lng: this._centerLng }, zoom: this._zoom, areaDirty: this._areaDirty }
            }));
        });
        this.querySelector('#btn-hmap-fit')?.addEventListener('click', () => {
            this.computeFitBounds();
            const limits = this.getZoomLimits(isLowBandwidthOrOffline());
            this._zoom = Math.max(limits.min, Math.min(limits.max, this._zoom));
            this._areaDirty = false;
            this.renderView();
        });
        this.querySelector('#btn-hmap-search-area')?.addEventListener('click', e => {
            e.stopPropagation();
            if (this._searchingArea) return;
            this.dispatchEvent(new CustomEvent('tp:hotel-map-search-bounds', {
                bubbles: true,
                detail: this.getBounds()
            }));
        });
        this.querySelectorAll<HTMLButtonElement>('[data-hmap-pin]').forEach(btn => {
            btn.addEventListener('click', e => {
                e.stopPropagation();
                if (this._dragMoved) return;
                const id = btn.dataset.hmapPin;
                if (!id) return;
                this._focusedId = id;
                this.renderView();
                this.dispatchEvent(new CustomEvent('tp:hotel-pin-select', { bubbles: true, detail: id }));
            });
        });

        const stage = this.querySelector<HTMLElement>('.tp-hmap-stage');
        if (!stage) return;
        const panLayers = (): HTMLElement[] => Array.from(
            this.querySelectorAll<HTMLElement>('.tp-map-tiles, .tp-map-pins')
        );
        let dragDx = 0;
        let dragDy = 0;
        stage.addEventListener('pointerdown', e => {
            if ((e.target as HTMLElement).closest('button, a')) return;
            this._dragging = true;
            this._dragMoved = false;
            this._dragStartX = e.clientX;
            this._dragStartY = e.clientY;
            dragDx = 0;
            dragDy = 0;
            stage.setPointerCapture(e.pointerId);
        });
        stage.addEventListener('pointermove', e => {
            if (!this._dragging) return;
            const dx = e.clientX - this._dragStartX;
            const dy = e.clientY - this._dragStartY;
            if (!this._dragMoved && Math.abs(dx) + Math.abs(dy) <= 4) return;
            this._dragMoved = true;
            dragDx = dx;
            dragDy = dy;
            for (const layer of panLayers()) {
                layer.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
            }
        });
        const endDrag = () => {
            const wasDragging = this._dragging;
            const hadMoved = this._dragMoved;
            this._dragging = false;
            this._dragMoved = false;
            if (wasDragging && hadMoved) {
                const z = Math.round(this._zoom);
                const scale = TILE_SIZE * Math.pow(2, z);
                const world = latLngToWorld(this._centerLat, this._centerLng, z);
                const nextX = world.x - dragDx;
                const nextY = Math.max(0, Math.min(scale, world.y - dragDy));
                this._centerLng = (nextX / scale) * 360 - 180;
                const n = Math.PI - (2 * Math.PI * nextY) / scale;
                this._centerLat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
                dragDx = 0;
                dragDy = 0;
                this._areaDirty = true;
                this.renderView();
                this.dispatchEvent(new CustomEvent('tp:hotel-map-moveend', {
                    bubbles: true,
                    detail: { bounds: this.getBounds(), center: { lat: this._centerLat, lng: this._centerLng }, zoom: this._zoom, areaDirty: this._areaDirty }
                }));
            }
        };
        stage.addEventListener('pointerup', endDrag);
        stage.addEventListener('pointercancel', () => {
            this._dragging = false;
            this._dragMoved = false;
            dragDx = 0;
            dragDy = 0;
            for (const layer of panLayers()) {
                layer.style.transform = '';
            }
        });
    }
}

export function registerHotelMapElement(): void {
    defineElement('tp-hotel-map', HotelMapElement);
}
