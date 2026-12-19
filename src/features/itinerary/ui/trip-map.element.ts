import { CoreElement, defineElement, escapeHtml, t } from '../../../core';
import type { OptimizedDayRoute, PlaceCategory, TripPlace } from '../../../core';
import { getPlaceDays } from '../domain/route-optimizer';

const TILE_SIZE = 256;
export const DAY_COLORS = ['#0f766e', '#2563eb', '#be123c', '#b45309', '#6d28d9', '#0e7490', '#a21caf'];

function latLngToWorld(lat: number, lng: number, zoom: number): { x: number; y: number } {
    const scale = TILE_SIZE * Math.pow(2, zoom);
    const x = ((lng + 180) / 360) * scale;
    const sinLat = Math.sin((lat * Math.PI) / 180);
    const clamped = Math.max(-0.9999, Math.min(0.9999, sinLat));
    const y = (0.5 - Math.log((1 + clamped) / (1 - clamped)) / (4 * Math.PI)) * scale;
    return { x, y };
}

function categoryIconSvg(category: PlaceCategory): string {
    if (category === 'airport') {
        return `<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z"/></svg>`;
    }
    if (category === 'hotel') {
        return `<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M7 13c1.66 0 3-1.34 3-3S8.66 7 7 7s-3 1.34-3 3 1.34 3 3 3zm12-6h-8v7H3V5H1v15h2v-3h18v3h2v-9c0-2.21-1.79-4-4-4z"/></svg>`;
    }
    if (category === 'food') {
        return `<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M11 9H9V2H7v7H5V2H3v7c0 2.12 1.66 3.84 3.75 3.97V22h2.5v-9.03C11.34 12.84 13 11.12 13 9V2h-2v7zm5-3v8h2.5v8H21V2c-2.76 0-5 2.24-5 4z"/></svg>`;
    }
    return `<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z"/></svg>`;
}

export interface TripMapData {
    places: TripPlace[];
    routes: OptimizedDayRoute[];
    activeDay: number;
    focusedPlaceId?: string | null;
}

export class TripMapElement extends CoreElement {
    private _data: TripMapData = { places: [], routes: [], activeDay: 0, focusedPlaceId: null };
    private _zoom = 13;
    private _centerLat = 16.0544;
    private _centerLng = 108.2222;
    private _width = 680;
    private _height = 560;
    private _dragging = false;
    private _dragStartX = 0;
    private _dragStartY = 0;
    private _dragMoved = false;
    private _mapStyle: 'minimal' | 'streets' = 'streets';
    private _onDocPointerDown: ((e: PointerEvent) => void) | null = null;

    public disconnectedCallback(): void {
        if (this._onDocPointerDown) {
            document.removeEventListener('pointerdown', this._onDocPointerDown);
            this._onDocPointerDown = null;
        }
    }

    public setMapData(data: TripMapData, shouldFit = true): void {
        this._data = { ...data };
        if (shouldFit) this.computeFitBounds();
        this.renderView();
    }

    public focusPlace(placeId: string): void {
        const target = this._data.places.find(p => p.id === placeId);
        if (!target) return;
        this._data.focusedPlaceId = placeId;
        this._centerLat = target.lat;
        this._centerLng = target.lng;
        this._zoom = Math.max(13, this._zoom);
        this.renderView();
    }

    protected template(): string {
        return this.buildMarkup();
    }

    protected onMount(): void {
        this.measureViewport();
        this.computeFitBounds();
        this.renderView();
        if (!this._onDocPointerDown) {
            this._onDocPointerDown = (e: PointerEvent) => {
                if (!this._data.focusedPlaceId) return;
                const target = e.target as HTMLElement | null;
                if (target?.closest('.tp-map-popup, [data-pin-id], [data-place-focus], [data-tl-focus-id], .tp-map-controls')) return;
                this._data.focusedPlaceId = null;
                this.renderView();
            };
            document.addEventListener('pointerdown', this._onDocPointerDown);
        }
    }

    private measureViewport(): void {
        const stage = this.querySelector<HTMLElement>('.tp-map-stage');
        if (!stage) return;
        const rect = stage.getBoundingClientRect();
        if (rect.width > 120) this._width = Math.round(rect.width);
        if (rect.height > 120) this._height = Math.round(rect.height);
    }

    private visibleSelectedPlaces(): TripPlace[] {
        const { places, routes, activeDay } = this._data;
        if (activeDay > 0) {
            const route = routes.find(r => r.day === activeDay);
            if (route && route.stops.length > 0) return route.stops;
            return places.filter(p => getPlaceDays(p).includes(activeDay));
        }
        return places.filter(p => getPlaceDays(p).length > 0);
    }

    private computeFitBounds(): void {
        const rawPts = this.visibleSelectedPlaces().filter(p => Number.isFinite(p.lat) && Number.isFinite(p.lng));
        if (rawPts.length === 0) return;

        const sortedLat = [...rawPts].map(p => p.lat).sort((a, b) => a - b);
        const sortedLng = [...rawPts].map(p => p.lng).sort((a, b) => a - b);
        const medLat = sortedLat[Math.floor(sortedLat.length / 2)];
        const medLng = sortedLng[Math.floor(sortedLng.length / 2)];

        const inlierPts = rawPts.filter(p => Math.abs(p.lat - medLat) <= 1.35 && Math.abs(p.lng - medLng) <= 1.35);
        const pts = inlierPts.length > 0 ? inlierPts : rawPts;

        let minLat = Infinity;
        let maxLat = -Infinity;
        let minLng = Infinity;
        let maxLng = -Infinity;
        for (const p of pts) {
            if (p.lat < minLat) minLat = p.lat;
            if (p.lat > maxLat) maxLat = p.lat;
            if (p.lng < minLng) minLng = p.lng;
            if (p.lng > maxLng) maxLng = p.lng;
        }

        this._centerLat = (minLat + maxLat) / 2;
        this._centerLng = (minLng + maxLng) / 2;

        if (pts.length === 1) {
            this._zoom = 14;
            return;
        }

        const padX = Math.max(80, this._width * 0.22);
        const padY = Math.max(80, this._height * 0.24);
        const availW = Math.max(160, this._width - padX);
        const availH = Math.max(160, this._height - padY);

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

    private isLowBandwidthOrOffline(): boolean {
        if (typeof __TP_STATIC_MODE__ !== 'undefined' && __TP_STATIC_MODE__) return true;
        if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
        const nav = typeof navigator !== 'undefined'
            ? (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } })
            : null;
        const conn = nav?.connection;
        if (conn?.saveData) return true;
        if (conn?.effectiveType === '2g' || conn?.effectiveType === 'slow-2g') return true;
        return false;
    }

    private buildTilesHtml(centerWorld: { x: number; y: number }): string {
        if (this.isLowBandwidthOrOffline()) {
            return '';
        }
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
                const wrappedX = ((tx % maxTile) + maxTile) % maxTile;
                const left = Math.round(tx * TILE_SIZE - centerWorld.x + halfW);
                const top = Math.round(ty * TILE_SIZE - centerWorld.y + halfH);
                const url = useLocalProxy
                    ? `/api/map-tile/${z}/${wrappedX}/${ty}.png?v=gm`
                    : `https://mt1.google.com/vt/lyrs=m&x=${wrappedX}&y=${ty}&z=${z}&hl=vi`;
                tiles.push(`<img class="tp-map-tile" src="${url}" alt="" loading="lazy" style="left:${left}px;top:${top}px;width:${TILE_SIZE}px;height:${TILE_SIZE}px;">`);
            }
        }
        return tiles.join('');
    }

    private buildMarkup(): string {
        const z = Math.round(this._zoom);
        const centerWorld = latLngToWorld(this._centerLat, this._centerLng, z);
        const halfW = this._width / 2;
        const halfH = this._height / 2;

        const toScreen = (lat: number, lng: number) => {
            const w = latLngToWorld(lat, lng, z);
            return {
                x: Math.round(w.x - centerWorld.x + halfW),
                y: Math.round(w.y - centerWorld.y + halfH)
            };
        };

        const visibleRoutes = this._data.activeDay > 0
            ? this._data.routes.filter(r => r.day === this._data.activeDay)
            : this._data.routes;

        const polylinesHtml = visibleRoutes.map(route => {
            if (route.stops.length < 2) return '';
            const color = DAY_COLORS[(route.day - 1) % DAY_COLORS.length];
            const ptsStr = route.stops
                .map(s => {
                    const p = toScreen(s.lat, s.lng);
                    return `${p.x},${p.y}`;
                })
                .join(' ');
            return `
                <polyline points="${ptsStr}" fill="none" stroke="rgba(255,255,255,0.85)" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"></polyline>
                <polyline points="${ptsStr}" fill="none" stroke="${color}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="${this._data.activeDay === 0 ? '6 4' : 'none'}"></polyline>
            `;
        }).join('');

        const stopOrderMap = new Map<string, string>();
        for (const r of visibleRoutes) {
            r.stops.forEach((s, idx) => {
                if (!stopOrderMap.has(s.id)) {
                    stopOrderMap.set(s.id, this._data.activeDay > 0 ? String(idx + 1) : `D${r.day}`);
                }
            });
        }

        const pins = this.visibleSelectedPlaces();
        const pinsHtml = pins.map(place => {
            const pos = toScreen(place.lat, place.lng);
            const badge = stopOrderMap.get(place.id) || '';
            const isFocused = this._data.focusedPlaceId === place.id;
            const pinDay = this._data.activeDay > 0 ? this._data.activeDay : (getPlaceDays(place)[0] || place.day || 1);
            const dayColor = DAY_COLORS[(Math.max(1, pinDay) - 1) % DAY_COLORS.length];
            return `
                <button type="button"
                    class="tp-map-pin is-${place.category}${isFocused ? ' is-focused' : ''}"
                    data-pin-id="${escapeHtml(place.id)}"
                    aria-label="${escapeHtml(place.name)} — ${escapeHtml(place.area)}"
                    style="left:${pos.x}px;top:${pos.y}px;--day-color:${dayColor};">
                    <span class="tp-map-pin-icon">${categoryIconSvg(place.category)}</span>
                    ${badge ? `<span class="tp-map-pin-badge tp-mono" aria-hidden="true">${escapeHtml(badge)}</span>` : ''}
                    <span class="tp-map-pin-tip" aria-hidden="true">${escapeHtml(place.name)}</span>
                </button>`;
        }).join('');

        const focused = pins.find(p => p.id === this._data.focusedPlaceId) || null;
        const canShowPhoto = !this.isLowBandwidthOrOffline();
        const popupHtml = focused ? `
            <aside class="tp-map-popup" role="dialog" aria-label="${escapeHtml(focused.name)}">
                ${canShowPhoto && focused.imageUrl ? `<img class="tp-map-popup-img" src="${escapeHtml(focused.imageUrl)}" alt="${escapeHtml(focused.name)}" width="320" height="120" loading="lazy">` : ''}
                <div class="tp-map-popup-head">
                    <span class="tp-cat-pill is-${focused.category}">${escapeHtml(t(`map.cat.${focused.category}`))}</span>
                    ${focused.openHours ? `<span class="tp-muted tp-mono">${escapeHtml(focused.openHours)}</span>` : ''}
                    <button type="button" class="tp-map-popup-close" id="btn-map-close-popup" aria-label="${escapeHtml(t('btn.close'))}">×</button>
                </div>
                <h4>${escapeHtml(focused.name)}</h4>
                <p class="tp-map-popup-addr">${escapeHtml(focused.address)}</p>
                <p class="tp-map-popup-hl">${escapeHtml(focused.highlight)}</p>
                ${Array.isArray(focused.signatureItems) && focused.signatureItems.length > 0 ? `
                    <div class="tp-sig-row">
                        <span class="tp-sig-label">${escapeHtml(t('place.signatureLabel'))}:</span>
                        ${focused.signatureItems.slice(0, 3).map(sig => `<span class="tp-sig-chip">${escapeHtml(sig)}</span>`).join('')}
                    </div>
                ` : ''}
                <div class="tp-map-popup-meta">
                    <span class="tp-mono">${escapeHtml(focused.priceNote)}</span>
                    <span>${escapeHtml(focused.transportHint)}</span>
                </div>
            </aside>` : '';

        return `
        <div class="tp-map-card">
            <div class="tp-map-stage${this._mapStyle === 'minimal' ? ' is-minimal' : ''}" role="region" aria-label="${escapeHtml(t('map.stageAria'))}">
                <div class="tp-map-tiles">${this.buildTilesHtml(centerWorld)}</div>
                <svg class="tp-map-svg" viewBox="0 0 ${this._width} ${this._height}" width="${this._width}" height="${this._height}" aria-hidden="true">
                    ${polylinesHtml}
                </svg>
                <div class="tp-map-pins">${pinsHtml}</div>
                <div class="tp-map-controls">
                    <button type="button" class="tp-map-ctrl" id="btn-map-zoom-in" aria-label="${escapeHtml(t('map.zoomIn'))}">+</button>
                    <button type="button" class="tp-map-ctrl" id="btn-map-zoom-out" aria-label="${escapeHtml(t('map.zoomOut'))}">−</button>
                    <button type="button" class="tp-map-ctrl" id="btn-map-fit" aria-label="${escapeHtml(t('map.fitBounds'))}">⌖</button>
                    <button type="button" class="tp-map-ctrl${this._mapStyle === 'minimal' ? ' is-active' : ''}" id="btn-map-style" aria-label="${escapeHtml(t('map.styleToggle'))}" title="${escapeHtml(t('map.styleToggle'))}">◫</button>
                </div>
                <div class="tp-map-legend-float">
                    <span class="tp-legend-item"><i class="tp-legend-dot is-airport"></i>${escapeHtml(t('map.cat.airport'))}</span>
                    <span class="tp-legend-item"><i class="tp-legend-dot is-hotel"></i>${escapeHtml(t('map.cat.hotel'))}</span>
                    <span class="tp-legend-item"><i class="tp-legend-dot is-food"></i>${escapeHtml(t('map.cat.food'))}</span>
                    <span class="tp-legend-item"><i class="tp-legend-dot is-play"></i>${escapeHtml(t('map.cat.play'))}</span>
                    <span class="tp-map-attrib">© OSM</span>
                </div>
                ${popupHtml}
            </div>
        </div>`;
    }

    private bindEvents(): void {
        this.querySelectorAll<HTMLImageElement>('.tp-map-tile').forEach(img => {
            img.addEventListener('error', () => {
                img.hidden = true;
            });
        });

        this.querySelector('#btn-map-zoom-in')?.addEventListener('click', () => {
            this._zoom = Math.min(16, this._zoom + 1);
            this.renderView();
        });
        this.querySelector('#btn-map-zoom-out')?.addEventListener('click', () => {
            this._zoom = Math.max(9, this._zoom - 1);
            this.renderView();
        });
        this.querySelector('#btn-map-fit')?.addEventListener('click', () => {
            this.measureViewport();
            this.computeFitBounds();
            this.renderView();
        });
        this.querySelector('#btn-map-style')?.addEventListener('click', () => {
            this._mapStyle = this._mapStyle === 'minimal' ? 'streets' : 'minimal';
            this.renderView();
        });
        this.querySelector('#btn-map-close-popup')?.addEventListener('click', () => {
            this._data.focusedPlaceId = null;
            this.renderView();
        });

        this.querySelectorAll<HTMLButtonElement>('[data-pin-id]').forEach(btn => {
            btn.addEventListener('pointerdown', () => {
                this._dragMoved = false;
            });
            btn.addEventListener('click', e => {
                e.stopPropagation();
                if (this._dragMoved) return;
                const id = btn.dataset.pinId || null;
                this._data.focusedPlaceId = this._data.focusedPlaceId === id ? null : id;
                this.renderView();
            });
        });

        const stage = this.querySelector<HTMLElement>('.tp-map-stage');
        const panLayers = (): HTMLElement[] => Array.from(
            this.querySelectorAll<HTMLElement>('.tp-map-tiles, .tp-map-svg, .tp-map-pins')
        );
        let dragDx = 0;
        let dragDy = 0;
        stage?.addEventListener('pointerdown', e => {
            if ((e.target as HTMLElement).closest('button, .tp-map-popup')) return;
            this._dragging = true;
            this._dragMoved = false;
            this._dragStartX = e.clientX;
            this._dragStartY = e.clientY;
            dragDx = 0;
            dragDy = 0;
            stage.setPointerCapture(e.pointerId);
        });
        stage?.addEventListener('pointermove', e => {
            if (!this._dragging) return;
            const dx = e.clientX - this._dragStartX;
            const dy = e.clientY - this._dragStartY;
            if (!this._dragMoved && Math.abs(dx) < 3 && Math.abs(dy) < 3) return;
            this._dragMoved = true;
            dragDx = dx;
            dragDy = dy;
            for (const layer of panLayers()) {
                layer.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
            }
        });
        const commitPan = (e: PointerEvent, allowPopupClose: boolean) => {
            const wasDragging = this._dragging;
            const hadMoved = this._dragMoved;
            this._dragging = false;
            this._dragMoved = false;
            if (wasDragging && hadMoved) {
                const scale = TILE_SIZE * Math.pow(2, Math.round(this._zoom));
                const lngPerPx = 360 / scale;
                const latPerPx = (360 / scale) * Math.cos((this._centerLat * Math.PI) / 180);
                this._centerLng -= dragDx * lngPerPx;
                this._centerLat = Math.max(-80, Math.min(80, this._centerLat + dragDy * latPerPx));
                dragDx = 0;
                dragDy = 0;
                this.renderView();
                return;
            }
            if (allowPopupClose && wasDragging && !hadMoved && this._data.focusedPlaceId) {
                const target = e.target as HTMLElement | null;
                if (!target?.closest('.tp-map-popup, [data-pin-id], .tp-map-controls')) {
                    this._data.focusedPlaceId = null;
                    this.renderView();
                }
            }
        };
        stage?.addEventListener('pointerup', e => commitPan(e, true));
        stage?.addEventListener('pointercancel', e => commitPan(e, false));
        stage?.addEventListener('pointercancel', () => {
            this._dragging = false;
            this._dragMoved = false;
        });
        this.querySelector<HTMLElement>('.tp-map-popup')?.addEventListener('keydown', e => {
            if (e.key === 'Escape') {
                this._data.focusedPlaceId = null;
                this.renderView();
            }
        });
    }
}

export function registerTripMapElement(): void {
    defineElement('tp-trip-map', TripMapElement);
}
