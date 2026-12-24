import { bindMapPanGesture, bindSafeImages, morphElementFromHtml } from '../../../common';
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
    DAY_COLORS, TILE_SIZE, bindDirectionsClusters, categoryIconSvg,
    closeOpenDirectionMenus, isLowBandwidthOrOffline,
    latLngToWorld, renderTripMapPopup
} from './trip-map.renderer';

export { DAY_COLORS } from './trip-map.renderer';
export type { TripMapData } from './trip-map.renderer';

export class TripMapElement extends TripMapBase {
    protected renderView(): void {
        this._isDragging = false;
        this._hasDragMoved = false;
        const seq = ++this._renderSeq;
        this._eventsAbort?.abort();
        this._eventsAbort = new AbortController();
        const signal = this._eventsAbort.signal;
        morphElementFromHtml(this, this.buildMarkup());
        this.bindEvents(signal);
        const isOfflineMode = isLowBandwidthOrOffline();
        void hydrateMapTileImages(this, isOfflineMode, () => this._renderSeq === seq);
    }

    protected buildMarkup(): string {
        const isOfflineMode = isLowBandwidthOrOffline();
        const hasBrowserOnline = isBrowserOnline();
        const shouldUseOfflineSvgFallback = isOfflineMode && this._offlineState.isCacheChecked && !this._offlineState.cachedRange;

        const limits = this.getZoomLimits(isOfflineMode);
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
        const popupHtml = focused ? renderTripMapPopup(focused, destCity, isOfflineMode, this._popupPhotoIdx) : '';
        if (shouldUseOfflineSvgFallback) {
            const vectorHtml = renderOfflineRouteSchematic({
                routes: this._data.routes, places: pins, activeDay: this._data.activeDay,
                width: this._width, height: this._height, destinationCity: destCity, focusedPlace: focused
            });
            return `<div class="tp-map-card"><div class="tp-map-stage is-vector-fallback" role="region" aria-label="${escapeHtml(t('map.stageAria'))}">${vectorHtml}${renderOfflineReminderBar(this._offlineState, hasBrowserOnline)}${popupHtml}</div></div>`;
        }
        const estTiles = this._offlineState.cachedRange ? 0 : estimateTileCountForPoints(this.getPrecachePoints());
        const toolbarHtml = renderOfflineMapToolbar(this._offlineState, isOfflineMode, hasBrowserOnline, estTiles);

        return `
        <div class="tp-map-card">
            <div class="tp-map-stage${this._mapStyle === 'minimal' ? ' is-minimal' : ''}" role="region" aria-label="${escapeHtml(t('map.stageAria'))}">
                <div class="tp-map-tiles">${buildTileLayerMarkup(centerWorld, z, this._width, this._height, isOfflineMode, TILE_SIZE)}</div>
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

    private bindEvents(signal: AbortSignal): void {
        const opts = { signal };
        this.querySelector('#btn-map-offline-dl')?.addEventListener('click', e => {
            e.stopPropagation();
            if (this._offlineState.isDownloading) return;
            this._precacheAbort?.abort();
            this._precacheAbort = new AbortController();
            const placeImgUrls = this._data.places.flatMap(p => getPlaceImages(p));
            void startAreaPrecache(
                this.getPrecachePoints(), this._offlineState, this._precacheAbort,
                () => this.renderView(), () => this.renderView(), this._data.tripId || this._destinationKey, placeImgUrls
            );
        }, opts);
        this.querySelector('#btn-map-offline-clear')?.addEventListener('click', e => {
            e.stopPropagation();
            void clearAreaPrecache(this.getPrecachePoints(), this._offlineState, () => this.renderView(), this._data.tripId || this._destinationKey);
        }, opts);
        this.querySelector('#btn-map-offline-cancel')?.addEventListener('click', e => { e.stopPropagation(); this._precacheAbort?.abort(); }, opts);
        this.querySelector('#btn-map-zoom-in')?.addEventListener('click', () => { this._zoom = Math.min(this.getZoomLimits(isLowBandwidthOrOffline()).max, this._zoom + 1); this.renderView(); }, opts);
        this.querySelector('#btn-map-zoom-out')?.addEventListener('click', () => { this._zoom = Math.max(this.getZoomLimits(isLowBandwidthOrOffline()).min, this._zoom - 1); this.renderView(); }, opts);
        this.querySelector('#btn-map-fit')?.addEventListener('click', () => {
            this.measureViewport();
            this.computeFitBounds();
            const limits = this.getZoomLimits(isLowBandwidthOrOffline());
            this._zoom = Math.max(limits.min, Math.min(limits.max, this._zoom));
            this.renderView();
        }, opts);
        this.querySelector('#btn-map-style')?.addEventListener('click', () => {
            this._mapStyle = this._mapStyle === 'minimal' ? 'streets' : 'minimal';
            this.renderView();
        }, opts);
        this.querySelector('#btn-map-close-popup')?.addEventListener('click', () => {
            this.closePopup(true);
        }, opts);

        bindDirectionsClusters(this);

        this.querySelector('.tp-map-popup')?.addEventListener('click', e => {
            closeOpenDirectionMenus(this, e.target);
        }, opts);

        bindSafeImages(this);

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
                const isActive = Number(tBtn.dataset.popupThumbIdx) === this._popupPhotoIdx;
                tBtn.classList.toggle('is-active', isActive);
                tBtn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
            });
        };
        this.querySelector('#btn-popup-img-prev')?.addEventListener('click', e => setPopupPhoto(this._popupPhotoIdx - 1, e), opts);
        this.querySelector('#btn-popup-img-next')?.addEventListener('click', e => setPopupPhoto(this._popupPhotoIdx + 1, e), opts);
        this.querySelectorAll<HTMLButtonElement>('[data-popup-thumb-idx]').forEach(tBtn => {
            tBtn.addEventListener('click', e => setPopupPhoto(Number(tBtn.dataset.popupThumbIdx || 0), e), opts);
        });

        this.querySelectorAll<HTMLButtonElement>('[data-pin-id]').forEach(btn => {
            btn.addEventListener('pointerdown', () => {
                this._hasDragMoved = false;
            }, opts);
            btn.addEventListener('click', e => {
                e.stopPropagation();
                if (this._hasDragMoved) return;
                const id = btn.dataset.pinId || null;
                const nextId = this._data.focusedPlaceId === id ? null : id;
                this.closePopup();
                this._data.focusedPlaceId = nextId;
                this.renderView();
                this.dispatchEvent(new CustomEvent('tp:place-focus', { bubbles: true, detail: nextId }));
            }, opts);
        });

        const stageElement = this.querySelector<HTMLElement>('.tp-map-stage');
        if (stageElement && stageElement.dataset.panBound !== '1') {
            stageElement.dataset.panBound = '1';
            bindMapPanGesture(stageElement, {
                ignoreSelector: 'button, .tp-map-popup',
                getPanLayers: () => Array.from(this.querySelectorAll<HTMLElement>('.tp-map-tiles, .tp-map-svg, .tp-map-pins')),
                thresholdPx: 3,
                onStateChange: (isDragging, hasMoved) => {
                    this._isDragging = isDragging;
                    this._hasDragMoved = hasMoved;
                },
                onPanCommit: (dragDx, dragDy) => {
                    const scale = TILE_SIZE * Math.pow(2, Math.round(this._zoom));
                    const lngPerPx = 360 / scale;
                    const latPerPx = (360 / scale) * Math.cos((this._centerLat * Math.PI) / 180);
                    this._centerLng -= dragDx * lngPerPx;
                    this._centerLat = Math.max(-80, Math.min(80, this._centerLat + dragDy * latPerPx));
                    this.renderView();
                },
                onTapWithoutMove: e => {
                    if (!this._data.focusedPlaceId) return;
                    const targetElement = e.target as HTMLElement | null;
                    if (!targetElement?.closest('.tp-map-popup, [data-pin-id], .tp-map-controls')) {
                        this.closePopup(true);
                    }
                }
            });
        }
        this.querySelector<HTMLElement>('.tp-map-popup')?.addEventListener('keydown', e => {
            if (e.key === 'Escape') {
                this.closePopup(true);
            }
        }, opts);
    }
}

export function registerTripMapElement(): void {
    defineElement('tp-trip-map', TripMapElement);
}
