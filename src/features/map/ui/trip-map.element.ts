import { bindMapPanGesture, bindSafeImages, morphElementFromHtml, worldToLatLng } from '../../../common';
import { currentLang, defineElement, escapeHtml, formatLocalizedLocationText, formatLocalizedPlaceName, t } from '../../../core';
import { getPlaceDays } from '../../itinerary/domain/route-optimizer';
import { getPlaceImages } from '../../itinerary/domain/place-media.helper';
import { TripMapBase, buildMapViewportContextKey } from './trip-map.base';
import type { TripMapViewportState } from './trip-map.base';
import {
    buildTileLayerMarkup, clearAreaPrecache, estimateTileCountForPoints,
    hydrateMapTileImages, isBrowserOnline, renderOfflineMapToolbar,
    renderOfflineReminderBar, startAreaPrecache, updateOfflineToolbarInPlace
} from './map-offline-ui.helper';
import { renderOfflineRouteSchematic } from './offline-schematic.renderer';
import { bindMobileMapSheetEvents, computeUpperHalfCenter, isMobileMapSheetViewport, renderMobileMarkerBottomSheet } from './mobile-map-sheet.helper';
import {
    DAY_COLORS, TILE_SIZE, bindDirectionsClusters, categoryIconSvg,
    closeOpenDirectionMenus, formatMapPricePill, isLowBandwidthOrOffline,
    latLngToWorld, renderTripMapPopup
} from './trip-map.renderer';

export { DAY_COLORS } from './trip-map.renderer';
export { buildMapViewportContextKey };
export type { TripMapData } from './trip-map.renderer';
export type { TripMapViewportState };

const FIT_BOUNDS_ICON_SVG = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>`;

export class TripMapElement extends TripMapBase {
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
            this.querySelectorAll<HTMLElement>('[data-canonical-id]').forEach(el => { if (el.dataset.canonicalId) el.id = `${el.dataset.canonicalId}-${suffix}`; });
        }
        const hiddenPage = this.closest<HTMLElement>('page-itinerary[hidden], page-planner[hidden]');
        if (hiddenPage) {
            const bgSuffix = hiddenPage.tagName.toLowerCase() === 'page-itinerary' ? 'timeline' : 'planner';
            this.querySelectorAll<HTMLElement>('[id]').forEach(el => {
                if (!el.id || el.id.endsWith(`--bg-${bgSuffix}`)) return;
                el.dataset.pageCanonId = el.id; el.id = `${el.id}--bg-${bgSuffix}`;
            });
        }
        this.bindEvents(signal);
        void hydrateMapTileImages(this, isLowBandwidthOrOffline(), () => this._renderSeq === seq, currentLang());
    }

    protected buildMarkup(): string {
        const lang = currentLang();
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
                    stopOrderMap.set(s.id, this._data.activeDay > 0 ? `#${idx + 1}` : `D${r.day}`);
                }
            });
        }

        const isPricePinMode = this._data.pinMode === 'price';
        const priceMult = Math.max(1, Number(this._data.priceMultiplier || 1));
        const focused = this.findFocusedPlace();
        const selectedPins = this.visibleSelectedPlaces();
        const pins = focused && Number.isFinite(focused.lat) && Number.isFinite(focused.lng) && !selectedPins.some(p => p.id === focused.id)
            ? [...selectedPins, focused]
            : selectedPins;
        const pinsHtml = pins.map(place => {
            const pos = toScreen(place.lat, place.lng);
            const badge = stopOrderMap.get(place.id) || '';
            const isFocused = this._data.focusedPlaceId === place.id;
            const assignedDays = getPlaceDays(place);
            const isSelectedPin = Boolean(place.selected || assignedDays.length > 0);
            const isPreview = !isSelectedPin;
            const pinDay = this._data.activeDay > 0 ? this._data.activeDay : (assignedDays[0] || place.day || 1);
            const dayColor = isPreview ? 'var(--brand-600)' : DAY_COLORS[(Math.max(1, pinDay) - 1) % DAY_COLORS.length];
            const displayName = formatLocalizedPlaceName(place.name, lang, place.bilingual?.name);
            const displayArea = formatLocalizedLocationText(place.area, lang, place.bilingual?.area);
            if (isPricePinMode) {
                const pillPrice = formatMapPricePill((place.priceVnd || 0) * priceMult, lang);
                return `<button type="button" class="tp-map-pin is-price-pill is-${place.category}${isSelectedPin ? ' is-selected' : ''}${isFocused ? ' is-focused' : ''}" data-pin-id="${escapeHtml(place.id)}" data-pin-name="${escapeHtml(displayName)}" aria-label="${escapeHtml(`${displayName} — ${pillPrice}`)}" style="left:${pos.x}px;top:${pos.y}px;--day-color:${dayColor};"><span class="tp-map-pill-text tp-mono">${escapeHtml(pillPrice)}</span><span class="tp-map-pin-tip" aria-hidden="true">${escapeHtml(displayName)}</span></button>`;
            }
            return `<button type="button" class="tp-map-pin is-${place.category}${isFocused ? ' is-focused' : ''}${isPreview ? ' is-preview' : ''}" data-pin-id="${escapeHtml(place.id)}" data-pin-name="${escapeHtml(displayName)}" aria-label="${escapeHtml(badge ? `${badge} ${displayName} — ${displayArea}` : `${displayName} — ${displayArea}`)}" style="left:${pos.x}px;top:${pos.y}px;--day-color:${dayColor};"><span class="tp-map-pin-icon">${categoryIconSvg(place.category)}</span>${badge ? `<span class="tp-map-pin-badge tp-mono" aria-hidden="true">${escapeHtml(badge)}</span>` : ''}<span class="tp-map-pin-tip" aria-hidden="true">${escapeHtml(displayName)}</span></button>`;
        }).join('');

        const destCity = this._data.destinationCity || focused?.area || '';
        const popupHtml = focused
            ? (isMobileMapSheetViewport()
                ? renderMobileMarkerBottomSheet(focused, destCity, isOfflineMode, this._data)
                : renderTripMapPopup(focused, destCity, isOfflineMode, this._popupPhotoIdx))
            : '';
        if (shouldUseOfflineSvgFallback) {
            const vectorHtml = renderOfflineRouteSchematic({
                routes: this._data.routes, places: pins, activeDay: this._data.activeDay,
                width: this._width, height: this._height, destinationCity: destCity, focusedPlace: focused
            });
            return `<div class="tp-map-card"><div class="tp-map-stage is-vector-fallback" role="region" aria-label="${escapeHtml(t('map.stageAria'))}">${vectorHtml}${renderOfflineReminderBar(this._offlineState, hasBrowserOnline)}${popupHtml}</div></div>`;
        }
        const estTiles = this._offlineState.cachedRange ? 0 : estimateTileCountForPoints(this.getPrecachePoints());
        const toolbarHtml = renderOfflineMapToolbar(this._offlineState, isOfflineMode, hasBrowserOnline, estTiles);

        const fitLabel = this._data.activeDay > 0 ? t('map.resetDayBounds') : t('map.fitBounds');

        return `
        <div class="tp-map-card">
            <div class="tp-map-stage${this._mapStyle === 'minimal' ? ' is-minimal' : ''}" data-map-lang="${lang}" role="region" aria-label="${escapeHtml(t('map.stageAria'))}">
                <div class="tp-map-tiles">${buildTileLayerMarkup(centerWorld, z, this._width, this._height, isOfflineMode, TILE_SIZE, lang)}</div>
                <svg class="tp-map-svg" viewBox="0 0 ${this._width} ${this._height}" width="${this._width}" height="${this._height}" aria-hidden="true">
                    ${polylinesHtml}
                </svg>
                <div class="tp-map-pins">${pinsHtml}</div>
                ${toolbarHtml}
                ${!isOfflineMode && this._data.areaSearchCategory && (this._isAreaDirty || this._isSearchingArea) ? `
                    <button type="button" class="tp-hmap-search-area-btn" id="btn-tmap-search-area" data-canonical-id="btn-tmap-search-area" aria-busy="${this._isSearchingArea ? 'true' : 'false'}">
                        ${escapeHtml(t(this._isSearchingArea && !this._isAreaDirty ? 'map.updatingArea' : (this._data.areaSearchCategory === 'food' ? 'map.searchFoodArea' : 'map.searchPlayArea')))}
                    </button>` : ''}
                <div class="tp-map-controls">
                    <button type="button" class="tp-map-ctrl" id="btn-map-zoom-in" data-canonical-id="btn-map-zoom-in" aria-label="${escapeHtml(t('map.zoomIn'))}" title="${escapeHtml(t('map.zoomIn'))}"${z >= limits.max ? ' disabled' : ''}>+</button>
                    <button type="button" class="tp-map-ctrl" id="btn-map-zoom-out" data-canonical-id="btn-map-zoom-out" aria-label="${escapeHtml(t('map.zoomOut'))}" title="${escapeHtml(t('map.zoomOut'))}"${z <= limits.min ? ' disabled' : ''}>−</button>
                    <button type="button" class="tp-map-ctrl${this._isUserControlled ? ' is-reset-ready' : ''}" id="btn-map-fit" data-canonical-id="btn-map-fit" aria-label="${escapeHtml(fitLabel)}" title="${escapeHtml(fitLabel)}">${FIT_BOUNDS_ICON_SVG}</button>
                    <button type="button" class="tp-map-ctrl${this._mapStyle === 'minimal' ? ' is-active' : ''}" id="btn-map-style" data-canonical-id="btn-map-style" aria-label="${escapeHtml(t('map.styleToggle'))}" title="${escapeHtml(t('map.styleToggle'))}">◫</button>
                </div>
                <div class="tp-map-legend-float">
                    <span class="tp-legend-item"><i class="tp-legend-dot is-airport"></i>${escapeHtml(t('map.cat.airport'))}</span>
                    <span class="tp-legend-item"><i class="tp-legend-dot is-hotel"></i>${escapeHtml(t('map.cat.hotel'))}</span>
                    <span class="tp-legend-item"><i class="tp-legend-dot is-food"></i>${escapeHtml(t('map.cat.food'))}</span>
                    <span class="tp-legend-item"><i class="tp-legend-dot is-play"></i>${escapeHtml(t('map.cat.play'))}</span>
                    <span class="tp-map-attrib">© OpenStreetMap contributors, © CARTO</span>
                </div>
                ${popupHtml}
            </div>
        </div>`;
    }

    private bindEvents(signal: AbortSignal): void {
        const opts = { signal };
        this.querySelector('[data-canonical-id="btn-map-offline-dl"], #btn-map-offline-dl')?.addEventListener('click', e => {
            e.stopPropagation();
            if (this._offlineState.isDownloading) return;
            this._precacheAbort?.abort();
            this._precacheAbort = new AbortController();
            const placeImgUrls = this._data.places.flatMap(p => getPlaceImages(p));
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
                patchProgress, finishPrecache, this._data.tripId || this._destinationKey, placeImgUrls
            );
        }, opts);
        this.querySelector('[data-canonical-id="btn-map-offline-clear"], #btn-map-offline-clear')?.addEventListener('click', e => {
            e.stopPropagation();
            void clearAreaPrecache(this.getPrecachePoints(), this._offlineState, () => this.renderView(), this._data.tripId || this._destinationKey);
        }, opts);
        this.querySelector('[data-canonical-id="btn-map-offline-cancel"], #btn-map-offline-cancel')?.addEventListener('click', e => { e.stopPropagation(); this._precacheAbort?.abort(); }, opts);
        this.querySelector('[data-canonical-id="btn-map-zoom-in"], #btn-map-zoom-in')?.addEventListener('click', () => { this._isUserControlled = true; this._zoom = Math.min(this.getZoomLimits(isLowBandwidthOrOffline()).max, this._zoom + 1); if (this._data.areaSearchCategory) this._isAreaDirty = true; this.renderView(); }, opts);
        this.querySelector('[data-canonical-id="btn-map-zoom-out"], #btn-map-zoom-out')?.addEventListener('click', () => { this._isUserControlled = true; this._zoom = Math.max(this.getZoomLimits(isLowBandwidthOrOffline()).min, this._zoom - 1); if (this._data.areaSearchCategory) this._isAreaDirty = true; this.renderView(); }, opts);
        this.querySelector('[data-canonical-id="btn-tmap-search-area"], #btn-tmap-search-area')?.addEventListener('click', e => {
            e.stopPropagation();
            if (!this._data.areaSearchCategory || (this._isSearchingArea && !this._isAreaDirty)) return;
            this._isAreaDirty = false;
            this.dispatchEvent(new CustomEvent('tp:trip-map-search-bounds', {
                bubbles: true,
                detail: { bounds: this.getBounds(), category: this._data.areaSearchCategory }
            }));
        }, opts);
        this.querySelector('[data-canonical-id="btn-map-fit"], #btn-map-fit')?.addEventListener('click', () => {
            this._isUserControlled = false;
            this.measureViewport();
            this.computeFitBounds();
            const limits = this.getZoomLimits(isLowBandwidthOrOffline());
            this._zoom = Math.max(limits.min, Math.min(limits.max, this._zoom));
            this.renderView();
        }, opts);
        this.querySelector('[data-canonical-id="btn-map-style"], #btn-map-style')?.addEventListener('click', () => {
            this._mapStyle = this._mapStyle === 'minimal' ? 'streets' : 'minimal';
            this.renderView();
        }, opts);
        this.querySelector('#btn-map-close-popup')?.addEventListener('click', () => this.closePopup(true), opts);
        bindDirectionsClusters(this);
        bindMobileMapSheetEvents(this, signal);
        this.querySelector('.tp-map-popup')?.addEventListener('click', e => closeOpenDirectionMenus(this, e.target), opts);
        bindSafeImages(this);
        this.querySelector('trip-media-gallery')?.addEventListener('tp:gallery-index', e => {
            const nextIdx = Number((e as CustomEvent<number>).detail);
            if (Number.isFinite(nextIdx) && nextIdx >= 0) this._popupPhotoIdx = nextIdx;
        }, opts);

        this.querySelectorAll<HTMLButtonElement>('[data-pin-id]').forEach(btn => {
            btn.addEventListener('pointerdown', () => { this._hasDragMoved = false; }, opts);
            btn.addEventListener('click', e => {
                e.stopPropagation();
                if (this._hasDragMoved) return;
                const id = btn.dataset.pinId || null;
                const nextId = this._data.focusedPlaceId === id ? null : id;
                this.closePopup();
                this._data.focusedPlaceId = nextId;
                if (nextId && isMobileMapSheetViewport()) {
                    const hit = this.findFocusedPlace();
                    if (hit && Number.isFinite(hit.lat) && Number.isFinite(hit.lng)) {
                        this._isUserControlled = true;
                        const shifted = computeUpperHalfCenter(hit.lat, hit.lng, this._zoom, this._height);
                        this._centerLat = shifted.lat; this._centerLng = shifted.lng;
                    }
                }
                this.renderView();
                this.dispatchEvent(new CustomEvent('tp:place-focus', { bubbles: true, detail: nextId }));
            }, opts);
        });

        const stageElement = this.querySelector<HTMLElement>('.tp-map-stage');
        if (stageElement) {
            bindMapPanGesture(stageElement, {
                ignoreSelector: 'button, .tp-map-popup',
                getPanLayers: () => Array.from(this.querySelectorAll<HTMLElement>('.tp-map-tiles, .tp-map-svg, .tp-map-pins')),
                thresholdPx: 3,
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
                    const next = worldToLatLng(world.x - dragDx, Math.max(0, Math.min(scale, world.y - dragDy)), z);
                    this._isUserControlled = true;
                    this._hasPendingRenderAfterDrag = false;
                    this._centerLng = ((((next.lng + 180) % 360) + 360) % 360) - 180;
                    this._centerLat = Math.max(-85, Math.min(85, next.lat));
                    if (this._data.areaSearchCategory) this._isAreaDirty = true;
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
        this.querySelector<HTMLElement>('.tp-map-popup')?.addEventListener('keydown', e => { if (e.key === 'Escape') this.closePopup(true); }, opts);
    }
}

export function registerTripMapElement(): void { defineElement('tp-trip-map', TripMapElement); }
