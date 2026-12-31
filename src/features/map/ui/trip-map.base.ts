import { CoreElement } from '../../../core';
import { worldToLatLng } from '../../../common';
import type { TripPlace } from '../../../core';
import { haversineKm } from '../../../services/place-reconcile.service';
import { getPlaceDays } from '../../itinerary/domain/route-optimizer';
import { computeFitViewport } from '../domain/map-tile-bounds.helper';
import type { LatLngPoint } from '../domain/map-tile-bounds.helper';
import { MAX_OFFLINE_OVERZOOM } from '../domain/map-smart-tiles.helper';
import { attachMapOfflineListeners, createInitialOfflineUiState, inspectAreaCacheState } from './map-offline-ui.helper';
import type { OfflineMapUiState } from './map-offline-ui.helper';
import { computeUpperHalfCenter, isMobileMapSheetViewport } from './mobile-map-sheet.helper';
import { closeOpenDirectionMenus, latLngToWorld, isLowBandwidthOrOffline, TILE_SIZE } from './trip-map.renderer';
import type { TripMapData } from './trip-map.renderer';

export interface TripMapViewportState {
    lat: number;
    lng: number;
    zoom: number;
    destinationKey: string;
    contextKey: string;
    isUserControlled: boolean;
}

export function buildMapViewportContextKey(data: TripMapData): string {
    return `${data.tripId || ''}|${data.activeDay}|${data.destinationKey || ''}|${data.pinMode || 'order'}`;
}

export abstract class TripMapBase extends CoreElement {
    protected _data: TripMapData = { places: [], routes: [], activeDay: 0, focusedPlaceId: null };
    protected _zoom = 13;
    protected _centerLat = 0;
    protected _centerLng = 0;
    protected _destinationKey = '';
    protected _viewportContextKey = '';
    protected _isUserControlled = false;
    protected _hasPendingRenderAfterDrag = false;
    protected _destLat: number | null = null;
    protected _destLng: number | null = null;
    protected _width = 680;
    protected _height = 560;
    protected _isDragging = false;
    protected _dragStartX = 0;
    protected _dragStartY = 0;
    protected _hasDragMoved = false;
    protected _mapStyle: 'minimal' | 'streets' = 'streets';
    protected _popupPhotoIdx = 0;
    protected _isAreaDirty = false;
    protected _isSearchingArea = false;
    protected handleDocumentPointerDown: ((e: PointerEvent) => void) | null = null;
    protected _resizeObserver: ResizeObserver | null = null;
    protected _offlineState: OfflineMapUiState = createInitialOfflineUiState();
    protected _renderSeq = 0;
    protected _eventsAbort: AbortController | null = null;
    protected _precacheAbort: AbortController | null = null;
    protected _detachEnvListeners: (() => void) | null = null;

    public connectedCallback(): void {
        super.connectedCallback();
        if (typeof ResizeObserver !== 'undefined' && !this._resizeObserver) {
            this._resizeObserver = new ResizeObserver(() => this.invalidateSize({ pan: false }));
            this._resizeObserver.observe(this);
        }
        if (!this._detachEnvListeners) {
            this._detachEnvListeners = attachMapOfflineListeners(() => this.refreshCachedAreaStatus(true));
        }
    }

    public getViewportState(): TripMapViewportState {
        return { lat: this._centerLat, lng: this._centerLng, zoom: this._zoom, destinationKey: this._destinationKey, contextKey: this._viewportContextKey, isUserControlled: this._isUserControlled };
    }

    public isUserControlled(): boolean { return this._isUserControlled; }
    public resetViewportControl(): void { this._isUserControlled = false; }

    public getBounds(): { south: number; west: number; north: number; east: number } {
        const z = Math.round(this._zoom);
        const scale = TILE_SIZE * Math.pow(2, z);
        const center = latLngToWorld(this._centerLat, this._centerLng, z);
        const nw = worldToLatLng(center.x - this._width / 2, Math.max(0, Math.min(scale, center.y - this._height / 2)), z);
        const se = worldToLatLng(center.x + this._width / 2, Math.max(0, Math.min(scale, center.y + this._height / 2)), z);
        return {
            south: Number(Math.max(-80, Math.min(nw.lat, se.lat)).toFixed(5)),
            north: Number(Math.min(80, Math.max(nw.lat, se.lat)).toFixed(5)),
            west: Number(Math.min(nw.lng, se.lng).toFixed(5)),
            east: Number(Math.max(nw.lng, se.lng).toFixed(5))
        };
    }

    public setAreaSearching(isLoading: boolean): void {
        this._isSearchingArea = isLoading;
        if (!isLoading) this._isAreaDirty = false;
        this.renderView();
    }

    public setView(lat: number, lng: number, zoom = 13): void {
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
        this._centerLat = lat; this._centerLng = lng; this._zoom = zoom;
    }

    public panToCoords(lat: number, lng: number, zoom = 14): void {
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
        this._isUserControlled = true;
        this.setView(lat, lng, Math.max(this._zoom, zoom));
        this.renderView();
    }

    public closePopup(shouldRender = false): void {
        closeOpenDirectionMenus(this);
        if (!this._data.focusedPlaceId) return;
        this._data.focusedPlaceId = null;
        if (shouldRender) {
            this.renderView();
            this.dispatchEvent(new CustomEvent('tp:place-focus', { bubbles: true, detail: null }));
        }
    }

    public invalidateSize(options: { pan?: boolean; animate?: boolean; fitBounds?: boolean } = { pan: false }): void {
        if (this._isDragging) return;
        const prevW = this._width;
        const prevH = this._height;
        this.measureViewport();
        if (options.fitBounds && !this._isUserControlled) {
            this.computeFitBounds();
            this.renderView();
            return;
        }
        if (Math.abs(this._width - prevW) > 4 || Math.abs(this._height - prevH) > 4) {
            this.renderView();
        }
    }

    public disconnectedCallback(): void {
        if (this._resizeObserver) { this._resizeObserver.disconnect(); this._resizeObserver = null; }
        if (this.handleDocumentPointerDown) {
            document.removeEventListener('pointerdown', this.handleDocumentPointerDown);
            this.handleDocumentPointerDown = null;
        }
        this._eventsAbort?.abort(); this._eventsAbort = null;
        this._precacheAbort?.abort(); this._precacheAbort = null;
        this._detachEnvListeners?.(); this._detachEnvListeners = null;
    }

    protected getPrecachePoints(): LatLngPoint[] {
        const pts: LatLngPoint[] = [];
        for (const p of this._data.places) if (Number.isFinite(p.lat) && Number.isFinite(p.lng)) pts.push({ lat: p.lat, lng: p.lng });
        for (const r of this._data.routes) for (const s of r.stops) if (Number.isFinite(s.lat) && Number.isFinite(s.lng)) pts.push({ lat: s.lat, lng: s.lng });
        if (pts.length === 0 && this._destLat !== null && this._destLng !== null) pts.push({ lat: this._destLat, lng: this._destLng });
        if (pts.length === 0 && (this._centerLat !== 0 || this._centerLng !== 0)) pts.push({ lat: this._centerLat, lng: this._centerLng });
        return pts;
    }

    protected getZoomLimits(isOfflineMode: boolean): { min: number; max: number } {
        return isOfflineMode && this._offlineState.cachedRange
            ? { min: this._offlineState.cachedRange.minZoom, max: MAX_OFFLINE_OVERZOOM }
            : { min: 6, max: MAX_OFFLINE_OVERZOOM };
    }

    protected refreshCachedAreaStatus(shouldForceRender = false): void {
        void inspectAreaCacheState(this.getPrecachePoints(), this._offlineState).then(hasChanged => {
            if (isLowBandwidthOrOffline() && this._offlineState.cachedRange) {
                const minZ = this._offlineState.cachedRange.minZoom;
                this._zoom = Math.max(minZ, Math.min(MAX_OFFLINE_OVERZOOM, Math.round(this._zoom)));
            }
            if (!hasChanged && !shouldForceRender) return;
            if (this._isDragging) { this._hasPendingRenderAfterDrag = true; return; }
            this.renderView();
        });
    }

    public setMapData(
        data: TripMapData,
        shouldFit = true,
        preservedView?: { lat: number; lng: number; zoom: number; isUserControlled?: boolean } | null
    ): void {
        const nextContextKey = buildMapViewportContextKey(data);
        const hasContextChanged = Boolean(this._viewportContextKey && nextContextKey !== this._viewportContextKey);
        if (hasContextChanged) this._isUserControlled = false;
        this._viewportContextKey = nextContextKey;

        const hasDestinationChanged = Boolean(data.destinationKey && data.destinationKey !== this._destinationKey);
        const hasFocusChanged = (data.focusedPlaceId ?? null) !== (this._data.focusedPlaceId ?? null);
        this._data = { ...data };
        if (hasFocusChanged) this._popupPhotoIdx = 0;
        if (Number.isFinite(data.destLat) && Number.isFinite(data.destLng)) {
            this._destLat = data.destLat!;
            this._destLng = data.destLng!;
        }

        const hasValidPreserved = Boolean(
            preservedView && Number.isFinite(preservedView.lat) && Number.isFinite(preservedView.lng) && Number.isFinite(preservedView.zoom)
        );
        if (hasValidPreserved && preservedView) {
            if (data.destinationKey) this._destinationKey = data.destinationKey;
            if (typeof preservedView.isUserControlled === 'boolean') this._isUserControlled = preservedView.isUserControlled;
            this.setView(preservedView.lat, preservedView.lng, preservedView.zoom);
        } else {
            if (Number.isFinite(data.destLat) && Number.isFinite(data.destLng)) {
                const visiblePts = this.visibleSelectedPlaces().filter(p => Number.isFinite(p.lat) && Number.isFinite(p.lng));
                if (hasDestinationChanged) {
                    this._destinationKey = data.destinationKey!;
                    if (!this._isUserControlled) this.setView(data.destLat!, data.destLng!, 13);
                } else if (!this._isUserControlled && visiblePts.length === 0 && haversineKm(this._centerLat, this._centerLng, data.destLat!, data.destLng!) > 100) {
                    this.setView(data.destLat!, data.destLng!, 13);
                }
            }
            if (!this._isUserControlled && (hasDestinationChanged || hasContextChanged || shouldFit)) this.computeFitBounds();
        }
        if (this._isDragging) { this._hasPendingRenderAfterDrag = true; return; }
        this.renderView();
        this.refreshCachedAreaStatus(false);
    }

    public focusPlace(placeId: string): void {
        const target = this._data.places.find(p => p.id === placeId)
            || this._data.routes.flatMap(r => r.stops).find(s => s.id === placeId);
        if (!target) return;
        this.closePopup();
        this._isUserControlled = true;
        this._data.focusedPlaceId = placeId;
        this._popupPhotoIdx = 0;
        this._zoom = Math.max(14, this._zoom);
        const targetPos = isMobileMapSheetViewport() ? computeUpperHalfCenter(target.lat, target.lng, this._zoom, this._height) : target;
        this._centerLat = targetPos.lat;
        this._centerLng = targetPos.lng;
        this.renderView();
    }

    protected template(): string { return this.buildMarkup(); }

    protected abstract renderView(): void;
    protected abstract buildMarkup(): string;

    protected onMount(): void {
        this.measureViewport();
        this.computeFitBounds();
        this.renderView();
        this.refreshCachedAreaStatus(false);
        if (!this.handleDocumentPointerDown) {
            this.handleDocumentPointerDown = (e: PointerEvent) => {
                if (!this._data.focusedPlaceId) return;
                const targetElement = e.target as HTMLElement | null;
                if (targetElement?.closest('.tp-map-popup, [data-pin-id], [data-place-focus], [data-open-detail-place], [data-tl-focus-id], [data-tl-place-id], .tp-map-controls')) return;
                this.closePopup(true);
            };
            document.addEventListener('pointerdown', this.handleDocumentPointerDown);
        }
    }

    protected measureViewport(): void {
        const rect = this.querySelector<HTMLElement>('.tp-map-stage')?.getBoundingClientRect();
        if (!rect) return;
        if (rect.width > 120) this._width = Math.round(rect.width);
        if (rect.height > 120) this._height = Math.round(rect.height);
    }

    protected findFocusedPlace(): TripPlace | null {
        const id = this._data.focusedPlaceId;
        if (!id) return null;
        return this._data.places.find(p => p.id === id) || this._data.routes.flatMap(r => r.stops).find(s => s.id === id) || null;
    }

    protected visibleSelectedPlaces(): TripPlace[] {
        const { places, routes, activeDay, pinMode } = this._data;
        if (pinMode === 'price') {
            return places.filter(p => Number.isFinite(p.lat) && Number.isFinite(p.lng));
        }
        if (activeDay > 0) {
            const route = routes.find(r => r.day === activeDay);
            return route && route.stops.length > 0 ? route.stops : places.filter(p => getPlaceDays(p).includes(activeDay));
        }
        return places.filter(p => getPlaceDays(p).length > 0);
    }

    protected computeFitBounds(): void {
        const rawPts = this.visibleSelectedPlaces().filter(p => Number.isFinite(p.lat) && Number.isFinite(p.lng));
        const destPts = (this._destLat !== null && this._destLng !== null)
            ? rawPts.filter(p => haversineKm(p.lat, p.lng, this._destLat!, this._destLng!) <= 120)
            : rawPts;
        const fitPts = this._data.activeDay > 0
            ? rawPts
            : (destPts.length > 0 ? destPts : rawPts);
        const next = computeFitViewport(fitPts, {
            width: this._width, height: this._height,
            padX: Math.max(80, this._width * 0.22), padY: Math.max(80, this._height * 0.24),
            fallbackLat: this._destLat, fallbackLng: this._destLng, fallbackZoom: 12,
            outlierDelta: this._data.activeDay > 0 ? 5.0 : 1.35
        });
        if (next) this.setView(next.lat, next.lng, next.zoom);
    }
}
