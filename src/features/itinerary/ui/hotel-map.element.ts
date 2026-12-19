import { CoreElement, defineElement, escapeHtml, t } from '../../../core';
import type { HotelOption } from '../../../core';
import type { MapBounds } from '../infrastructure/osm-places.api';

const TILE_SIZE = 256;

function worldToLatLng(wx: number, wy: number, zoom: number): { lat: number; lng: number } {
    const scale = TILE_SIZE * Math.pow(2, zoom);
    const lng = (wx / scale) * 360 - 180;
    const n = Math.PI - (2 * Math.PI * Math.max(0, Math.min(scale, wy))) / scale;
    const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
    return { lat, lng };
}

function latLngToWorld(lat: number, lng: number, zoom: number): { x: number; y: number } {
    const scale = TILE_SIZE * Math.pow(2, zoom);
    const x = ((lng + 180) / 360) * scale;
    const sinLat = Math.sin((lat * Math.PI) / 180);
    const clamped = Math.max(-0.9999, Math.min(0.9999, sinLat));
    const y = (0.5 - Math.log((1 + clamped) / (1 - clamped)) / (4 * Math.PI)) * scale;
    return { x, y };
}

function formatShortPrice(vnd: number): string {
    if (!Number.isFinite(vnd) || vnd <= 0) return t('hotel.checkLivePrice');
    if (vnd >= 1000000) {
        return `${(vnd / 1000000).toFixed(2).replace(/\.?0+$/, '')}tr ₫`;
    }
    return `${Math.round(vnd / 1000)}k ₫`;
}

export class HotelMapElement extends CoreElement {
    private _hotels: HotelOption[] = [];
    private _focusedId: string | null = null;
    private _priceDivisor = 1;
    private _hasFitted = false;
    private _zoom = 13;
    private _centerLat = 16.0544;
    private _centerLng = 108.2222;
    private _width = 560;
    private _height = 620;
    private _dragging = false;
    private _dragStartX = 0;
    private _dragStartY = 0;
    private _dragMoved = false;
    private _areaDirty = false;
    private _searchingArea = false;

    public getBounds(): MapBounds {
        this.measureViewport();
        const z = Math.round(this._zoom);
        const centerWorld = latLngToWorld(this._centerLat, this._centerLng, z);
        const halfW = this._width / 2;
        const halfH = this._height / 2;
        const nw = worldToLatLng(centerWorld.x - halfW, centerWorld.y - halfH, z);
        const se = worldToLatLng(centerWorld.x + halfW, centerWorld.y + halfH, z);
        return { south: se.lat, west: nw.lng, north: nw.lat, east: se.lng };
    }

    public setAreaSearching(loading: boolean): void {
        this._searchingArea = loading;
        if (!loading) this._areaDirty = false;
        this.renderView();
    }

    public setHotels(hotels: HotelOption[], focusedId: string | null = null, shouldFit = true, priceDivisor = 1): void {
        this._hotels = hotels.filter(h => Number.isFinite(h.lat) && Number.isFinite(h.lng));
        this._focusedId = focusedId;
        this._priceDivisor = Math.max(1, priceDivisor);
        if (shouldFit || !this._hasFitted) {
            this.computeFitBounds();
            if (this._hotels.length > 0) this._hasFitted = true;
        }
        this.renderView();
    }

    public focusHotel(hotelId: string): void {
        const hit = this._hotels.find(h => h.id === hotelId);
        if (!hit || !Number.isFinite(hit.lat) || !Number.isFinite(hit.lng)) return;
        this._focusedId = hotelId;
        this._centerLat = hit.lat!;
        this._centerLng = hit.lng!;
        this._zoom = Math.max(13, this._zoom);
        this.renderView();
    }

    public setHoveredHotel(hotelId: string | null): void {
        this.querySelectorAll<HTMLElement>('[data-hmap-pin]').forEach(btn => {
            const match = Boolean(hotelId) && btn.dataset.hmapPin === hotelId;
            btn.classList.toggle('is-hovered', match);
            btn.closest<HTMLElement>('.tp-hmap-pin')?.classList.toggle('is-hovered', match);
        });
    }

    protected template(): string {
        return this.buildMarkup();
    }

    private measureViewport(): void {
        const stage = this.querySelector<HTMLElement>('.tp-hmap-stage');
        if (!stage) return;
        const r = stage.getBoundingClientRect();
        if (r.width > 120) this._width = Math.round(r.width);
        if (r.height > 120) this._height = Math.round(r.height);
    }

    protected onMount(): void {
        this.measureViewport();
        this.computeFitBounds();
        this.renderView();
    }

    private computeFitBounds(): void {
        const pts = this._hotels;
        if (pts.length === 0) return;
        const lats = pts.map(p => p.lat!).sort((a, b) => a - b);
        const lngs = pts.map(p => p.lng!).sort((a, b) => a - b);
        const medLat = lats[Math.floor(lats.length / 2)];
        const medLng = lngs[Math.floor(lngs.length / 2)];
        const inliers = pts.filter(p => Math.abs(p.lat! - medLat) <= 1.2 && Math.abs(p.lng! - medLng) <= 1.2);
        const list = inliers.length > 0 ? inliers : pts;

        let minLat = Infinity;
        let maxLat = -Infinity;
        let minLng = Infinity;
        let maxLng = -Infinity;
        for (const p of list) {
            if (p.lat! < minLat) minLat = p.lat!;
            if (p.lat! > maxLat) maxLat = p.lat!;
            if (p.lng! < minLng) minLng = p.lng!;
            if (p.lng! > maxLng) maxLng = p.lng!;
        }
        this._centerLat = (minLat + maxLat) / 2;
        this._centerLng = (minLng + maxLng) / 2;
        if (list.length === 1) {
            this._zoom = 14;
            return;
        }
        const availW = Math.max(160, this._width - 96);
        const availH = Math.max(160, this._height - 96);
        for (let z = 15; z >= 10; z--) {
            const nw = latLngToWorld(maxLat, minLng, z);
            const se = latLngToWorld(minLat, maxLng, z);
            if (Math.abs(se.x - nw.x) <= availW && Math.abs(se.y - nw.y) <= availH) {
                this._zoom = z;
                return;
            }
        }
        this._zoom = 11;
    }

    private renderView(): void {
        this._dragging = false;
        this._dragMoved = false;
        this.innerHTML = this.buildMarkup();
        this.bindEvents();
    }

    private buildTilesHtml(centerWorld: { x: number; y: number }): string {
        if (typeof navigator !== 'undefined' && navigator.onLine === false) return '';
        const z = Math.round(this._zoom);
        const maxTile = Math.pow(2, z);
        const halfW = this._width / 2;
        const halfH = this._height / 2;
        const minTx = Math.floor((centerWorld.x - halfW) / TILE_SIZE);
        const maxTx = Math.floor((centerWorld.x + halfW) / TILE_SIZE);
        const minTy = Math.floor((centerWorld.y - halfH) / TILE_SIZE);
        const maxTy = Math.floor((centerWorld.y + halfH) / TILE_SIZE);
        const useLocalProxy = typeof location !== 'undefined' && /^(localhost|127\.0\.0\.1)$/i.test(location.hostname);
        const tiles: string[] = [];
        for (let tx = minTx; tx <= maxTx; tx++) {
            for (let ty = minTy; ty <= maxTy; ty++) {
                if (ty < 0 || ty >= maxTile) continue;
                const wx = ((tx % maxTile) + maxTile) % maxTile;
                const left = Math.round(tx * TILE_SIZE - centerWorld.x + halfW);
                const top = Math.round(ty * TILE_SIZE - centerWorld.y + halfH);
                const src = useLocalProxy
                    ? `/api/map-tile/${z}/${wx}/${ty}.png?v=gm`
                    : `https://mt1.google.com/vt/lyrs=m&x=${wx}&y=${ty}&z=${z}&hl=vi`;
                tiles.push(`<img class="tp-map-tile" src="${src}" alt="" loading="lazy" decoding="async" style="left:${left}px;top:${top}px;width:${TILE_SIZE}px;height:${TILE_SIZE}px;">`);
            }
        }
        return tiles.join('');
    }

    private buildMarkup(): string {
        const z = Math.round(this._zoom);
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

        return `
        <div class="tp-hmap-stage" role="region" aria-label="${escapeHtml(t('hotel.mapAria'))}">
            <div class="tp-map-tiles">${this.buildTilesHtml(centerWorld)}</div>
            <div class="tp-map-pins">${pinsHtml}</div>
            ${this._areaDirty || this._searchingArea ? `
                <button type="button" class="tp-hmap-search-area-btn" id="btn-hmap-search-area"${this._searchingArea ? ' disabled' : ''}>
                    ${escapeHtml(t(this._searchingArea ? 'hotel.searchingArea' : 'hotel.searchThisArea'))}
                </button>` : ''}
            <div class="tp-map-controls">
                <button type="button" class="tp-map-ctrl" id="btn-hmap-in" aria-label="${escapeHtml(t('map.zoomIn'))}">+</button>
                <button type="button" class="tp-map-ctrl" id="btn-hmap-out" aria-label="${escapeHtml(t('map.zoomOut'))}">−</button>
                <button type="button" class="tp-map-ctrl" id="btn-hmap-fit" aria-label="${escapeHtml(t('map.fitBounds'))}">⌖</button>
            </div>
        </div>`;
    }

    private bindEvents(): void {
        this.querySelector('#btn-hmap-in')?.addEventListener('click', () => {
            this._zoom = Math.min(17, this._zoom + 1);
            this._areaDirty = true;
            this.renderView();
        });
        this.querySelector('#btn-hmap-out')?.addEventListener('click', () => {
            this._zoom = Math.max(9, this._zoom - 1);
            this._areaDirty = true;
            this.renderView();
        });
        this.querySelector('#btn-hmap-fit')?.addEventListener('click', () => {
            this.computeFitBounds();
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
