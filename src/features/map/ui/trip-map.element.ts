import { defineElement, escapeHtml, t } from '../../../core';
import { getPlaceDays } from '../../itinerary/domain/route-optimizer';
import { getPlaceImages } from '../../itinerary/domain/place-media.helper';
import { TripMapBase } from './trip-map.base';
import {
    buildTileLayerMarkup, clearAreaPrecache, estimateTileCountForPoints,
    hydrateMapTileImages, isBrowserOnline, renderOfflineMapToolbar,
    renderOfflineReminderBar, startAreaPrecache
} from './map-offline-ui.helper';
import { renderOfflineRouteSchematic } from './offline-schematic.renderer';
import {
    DAY_COLORS, TILE_SIZE, categoryIconSvg,
    closeOpenDirectionMenus, copyAddressWithFeedback, isLowBandwidthOrOffline,
    latLngToWorld, renderTripMapPopup
} from './trip-map.renderer';

export { DAY_COLORS } from './trip-map.renderer';
export type { TripMapData } from './trip-map.renderer';

export class TripMapElement extends TripMapBase {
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
        const useOfflineSvgFallback = offlineMode && this._offlineState.cacheChecked && !this._offlineState.cachedRange;

        const limits = this.getZoomLimits(offlineMode);
        const z = Math.max(limits.min, Math.min(limits.max, Math.round(this._zoom)));
        this._zoom = z;
        const centerWorld = latLngToWorld(this._centerLat, this._centerLng, z);
        const halfW = this._width / 2;
        const halfH = this._height / 2;

        const toScreen = (lat: number, lng: number) => {
            const w = latLngToWorld(lat, lng, z);
            return { x: Math.round(w.x - centerWorld.x + halfW), y: Math.round(w.y - centerWorld.y + halfH) };
        };

        const visibleRoutes = this._data.activeDay > 0
            ? this._data.routes.filter(r => r.day === this._data.activeDay)
            : this._data.routes;

        const polylinesHtml = visibleRoutes.map(route => {
            if (route.stops.length < 2) return '';
            const color = DAY_COLORS[(route.day - 1) % DAY_COLORS.length];
            const ptsStr = route.stops.map(s => { const p = toScreen(s.lat, s.lng); return `${p.x},${p.y}`; }).join(' ');
            return `<polyline points="${ptsStr}" fill="none" stroke="rgba(255,255,255,0.85)" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"></polyline><polyline points="${ptsStr}" fill="none" stroke="${color}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="${this._data.activeDay === 0 ? '6 4' : 'none'}"></polyline>`;
        }).join('');

        const stopOrderMap = new Map<string, string>();
        for (const r of visibleRoutes) {
            r.stops.forEach((s, idx) => {
                if (!stopOrderMap.has(s.id)) {
                    stopOrderMap.set(s.id, this._data.activeDay > 0 ? String(idx + 1) : `D${r.day}`);
                }
            });
        }

        const focused = this.findFocusedPlace();
        const selectedPins = this.visibleSelectedPlaces();
        const pins = focused && Number.isFinite(focused.lat) && Number.isFinite(focused.lng) && !selectedPins.some(p => p.id === focused.id)
            ? [...selectedPins, focused]
            : selectedPins;
        const pinsHtml = pins.map(place => {
            const pos = toScreen(place.lat, place.lng);
            const badge = stopOrderMap.get(place.id) || '';
            const isFocused = this._data.focusedPlaceId === place.id;
            const isHovered = this._hoveredPlaceId === place.id;
            const tipText = isHovered && this._hoveredMeta?.time
                ? `${this._hoveredMeta.time} · ${this._hoveredMeta.name || place.name}`
                : (isHovered && this._hoveredMeta?.name ? this._hoveredMeta.name : place.name);
            const assignedDays = getPlaceDays(place);
            const isPreview = assignedDays.length === 0;
            const pinDay = this._data.activeDay > 0 ? this._data.activeDay : (assignedDays[0] || place.day || 1);
            const dayColor = isPreview ? 'var(--brand-600)' : DAY_COLORS[(Math.max(1, pinDay) - 1) % DAY_COLORS.length];
            return `
                <button type="button"
                    class="tp-map-pin is-${place.category}${isFocused ? ' is-focused' : ''}${isPreview ? ' is-preview' : ''}${isHovered ? ' marker-hovered' : ''}"
                    data-pin-id="${escapeHtml(place.id)}"
                    data-pin-name="${escapeHtml(place.name)}"
                    aria-label="${escapeHtml(badge ? `${badge} ${place.name} — ${place.area}` : `${place.name} — ${place.area}`)}"
                    style="left:${pos.x}px;top:${pos.y}px;--day-color:${dayColor};">
                    <span class="tp-map-pin-icon">${categoryIconSvg(place.category)}</span>
                    ${badge ? `<span class="tp-map-pin-badge tp-mono" aria-hidden="true">${escapeHtml(badge)}</span>` : ''}
                    <span class="tp-map-pin-tip" aria-hidden="true">${escapeHtml(tipText)}</span>
                </button>`;
        }).join('');

        const destCity = this._data.destinationCity || focused?.area || '';
        const popupHtml = focused ? renderTripMapPopup(focused, destCity, offlineMode, this._popupPhotoIdx) : '';
        if (useOfflineSvgFallback) {
            const vectorHtml = renderOfflineRouteSchematic({
                routes: this._data.routes, places: pins, activeDay: this._data.activeDay,
                width: this._width, height: this._height, destinationCity: destCity, focusedPlace: focused
            });
            return `<div class="tp-map-card"><div class="tp-map-stage is-vector-fallback" role="region" aria-label="${escapeHtml(t('map.stageAria'))}">${vectorHtml}${renderOfflineReminderBar(this._offlineState, browserOnline)}${popupHtml}</div></div>`;
        }
        const estTiles = this._offlineState.cachedRange ? 0 : estimateTileCountForPoints(this.getPrecachePoints());
        const toolbarHtml = renderOfflineMapToolbar(this._offlineState, offlineMode, browserOnline, estTiles);

        return `
        <div class="tp-map-card">
            <div class="tp-map-stage${this._mapStyle === 'minimal' ? ' is-minimal' : ''}" role="region" aria-label="${escapeHtml(t('map.stageAria'))}">
                <div class="tp-map-tiles">${buildTileLayerMarkup(centerWorld, z, this._width, this._height, offlineMode, TILE_SIZE)}</div>
                <svg class="tp-map-svg" viewBox="0 0 ${this._width} ${this._height}" width="${this._width}" height="${this._height}" aria-hidden="true">
                    ${polylinesHtml}
                </svg>
                <div class="tp-map-pins">${pinsHtml}</div>
                ${toolbarHtml}
                <div class="tp-map-controls">
                    <button type="button" class="tp-map-ctrl" id="btn-map-zoom-in" aria-label="${escapeHtml(t('map.zoomIn'))}"${z >= limits.max ? ' disabled' : ''}>+</button>
                    <button type="button" class="tp-map-ctrl" id="btn-map-zoom-out" aria-label="${escapeHtml(t('map.zoomOut'))}"${z <= limits.min ? ' disabled' : ''}>−</button>
                    <button type="button" class="tp-map-ctrl" id="btn-map-fit" aria-label="${escapeHtml(t('map.fitBounds'))}">⌖</button>
                    <button type="button" class="tp-map-ctrl${this._mapStyle === 'minimal' ? ' is-active' : ''}" id="btn-map-style" aria-label="${escapeHtml(t('map.styleToggle'))}" title="${escapeHtml(t('map.styleToggle'))}">◫</button>
                </div>
                <div class="tp-map-legend-float">
                    <span class="tp-legend-item"><i class="tp-legend-dot is-airport"></i>${escapeHtml(t('map.cat.airport'))}</span>
                    <span class="tp-legend-item"><i class="tp-legend-dot is-hotel"></i>${escapeHtml(t('map.cat.hotel'))}</span>
                    <span class="tp-legend-item"><i class="tp-legend-dot is-food"></i>${escapeHtml(t('map.cat.food'))}</span>
                    <span class="tp-legend-item"><i class="tp-legend-dot is-play"></i>${escapeHtml(t('map.cat.play'))}</span>
                    <span class="tp-map-attrib">© OpenStreetMap contributors</span>
                </div>
                ${popupHtml}
            </div>
        </div>`;
    }

    private bindEvents(): void {
        this.querySelector('#btn-map-offline-dl')?.addEventListener('click', e => {
            e.stopPropagation();
            if (this._offlineState.downloading) return;
            this._precacheAbort?.abort();
            this._precacheAbort = new AbortController();
            const placeImgUrls = this._data.places.flatMap(p => getPlaceImages(p));
            void startAreaPrecache(
                this.getPrecachePoints(), this._offlineState, this._precacheAbort,
                () => this.renderView(), () => this.renderView(), this._data.tripId || this._destinationKey, placeImgUrls
            );
        });
        this.querySelector('#btn-map-offline-clear')?.addEventListener('click', e => {
            e.stopPropagation();
            void clearAreaPrecache(this.getPrecachePoints(), this._offlineState, () => this.renderView(), this._data.tripId || this._destinationKey);
        });
        this.querySelector('#btn-map-offline-cancel')?.addEventListener('click', e => { e.stopPropagation(); this._precacheAbort?.abort(); });
        this.querySelector('#btn-map-zoom-in')?.addEventListener('click', () => { this._zoom = Math.min(this.getZoomLimits(isLowBandwidthOrOffline()).max, this._zoom + 1); this.renderView(); });
        this.querySelector('#btn-map-zoom-out')?.addEventListener('click', () => { this._zoom = Math.max(this.getZoomLimits(isLowBandwidthOrOffline()).min, this._zoom - 1); this.renderView(); });
        this.querySelector('#btn-map-fit')?.addEventListener('click', () => {
            this.measureViewport();
            this.computeFitBounds();
            const limits = this.getZoomLimits(isLowBandwidthOrOffline());
            this._zoom = Math.max(limits.min, Math.min(limits.max, this._zoom));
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

        this.querySelectorAll<HTMLButtonElement>('.tp-map-popup [data-copy-addr]').forEach(btn => {
            btn.addEventListener('click', e => {
                e.stopPropagation();
                copyAddressWithFeedback(btn);
            });
        });

        this.querySelector('.tp-map-popup')?.addEventListener('click', e => {
            closeOpenDirectionMenus(this, e.target);
        });

        this.querySelector<HTMLImageElement>('.tp-map-popup-img')?.addEventListener('error', e => {
            const img = e.currentTarget as HTMLImageElement;
            img.hidden = true;
        });

        const focusedForCarousel = this.findFocusedPlace();
        const setPopupPhoto = (nextIdx: number, e: Event) => {
            e.stopPropagation();
            if (!focusedForCarousel) return;
            const allImgs = getPlaceImages(focusedForCarousel);
            const imgs = isLowBandwidthOrOffline() ? allImgs.filter(u => u.startsWith('blob:')) : allImgs;
            if (imgs.length <= 1) return;
            this._popupPhotoIdx = ((nextIdx % imgs.length) + imgs.length) % imgs.length;
            const imgEl = this.querySelector<HTMLImageElement>('.tp-map-popup-img');
            const cntEl = this.querySelector<HTMLElement>('#tp-popup-img-count');
            if (imgEl) { imgEl.hidden = false; imgEl.src = imgs[this._popupPhotoIdx]; }
            if (cntEl) cntEl.textContent = `${this._popupPhotoIdx + 1}/${imgs.length}`;
            this.querySelectorAll<HTMLButtonElement>('[data-popup-thumb-idx]').forEach(tBtn => {
                const active = Number(tBtn.dataset.popupThumbIdx) === this._popupPhotoIdx;
                tBtn.classList.toggle('is-active', active);
                tBtn.setAttribute('aria-pressed', active ? 'true' : 'false');
            });
        };
        this.querySelector('#btn-popup-img-prev')?.addEventListener('click', e => setPopupPhoto(this._popupPhotoIdx - 1, e));
        this.querySelector('#btn-popup-img-next')?.addEventListener('click', e => setPopupPhoto(this._popupPhotoIdx + 1, e));
        this.querySelectorAll<HTMLButtonElement>('[data-popup-thumb-idx]').forEach(tBtn => {
            tBtn.addEventListener('click', e => setPopupPhoto(Number(tBtn.dataset.popupThumbIdx || 0), e));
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
                if (this._data.focusedPlaceId) {
                    this.dispatchEvent(new CustomEvent('tp:place-focus', { bubbles: true, detail: this._data.focusedPlaceId }));
                }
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
        stage?.addEventListener('pointercancel', () => {
            this._dragging = false;
            this._dragMoved = false;
            stage.classList.remove('is-dragging');
            this.querySelectorAll<HTMLElement>('.tp-map-tiles, .tp-map-svg, .tp-map-pins')
                .forEach(layer => { layer.style.transform = ''; });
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
