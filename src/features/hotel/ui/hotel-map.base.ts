import {
    TILE_SIZE,
    formatShortPrice as formatShortPriceCommon,
    latLngToWorld,
    worldToLatLng
} from '../../../common';
import { CoreElement, t } from '../../../core';
import type { HotelOption } from '../../../core';
import { haversineKm } from '../../../services/place-reconcile.service';
import type { MapBounds } from '../../itinerary/infrastructure/osm-places.api';
import {
    MAX_OFFLINE_OVERZOOM, attachMapOfflineListeners, closeOpenDirectionMenus, computeFitViewport,
    createInitialOfflineUiState, inspectAreaCacheState, isLowBandwidthOrOffline
} from '../../map';
import type { LatLngPoint, OfflineMapUiState } from '../../map';

export { TILE_SIZE, latLngToWorld, worldToLatLng };

export interface MapDestinationContext {
    key: string;
    lat: number;
    lng: number;
}

export interface HotelMapViewportState {
    lat: number;
    lng: number;
    zoom: number;
    isAreaDirty?: boolean;
}

export function formatShortPrice(vnd: number): string {
    return formatShortPriceCommon(vnd, t('hotel.checkLivePrice'));
}

export abstract class HotelMapBase extends CoreElement {
    protected _hotels: HotelOption[] = [];
    protected _focusedId: string | null = null;
    protected _priceDivisor = 1;
    protected _hasFitted = false;
    protected _zoom = 13;
    protected _centerLat = 0;
    protected _centerLng = 0;
    protected _destinationKey = '';
    protected _destLat: number | null = null;
    protected _destLng: number | null = null;
    protected _width = 560;
    protected _height = 620;
    protected _isDragging = false;
    protected _dragStartX = 0;
    protected _dragStartY = 0;
    protected _hasDragMoved = false;
    protected _isAreaDirty = false;
    protected _isSearchingArea = false;
    protected _resizeObs: ResizeObserver | null = null;
    protected _offlineState: OfflineMapUiState = createInitialOfflineUiState();
    protected _renderSeq = 0;
    protected _eventsAbort: AbortController | null = null;
    protected _precacheAbort: AbortController | null = null;
    protected _detachEnvListeners: (() => void) | null = null;
    protected handleDocumentPointerDown: ((e: PointerEvent) => void) | null = null;

    public override connectedCallback(): void {
        super.connectedCallback();
        if (typeof ResizeObserver !== 'undefined' && !this._resizeObs) {
            this._resizeObs = new ResizeObserver(() => this.invalidateSize());
            this._resizeObs.observe(this);
        }
        if (!this._detachEnvListeners) {
            this._detachEnvListeners = attachMapOfflineListeners(() => this.refreshCachedAreaStatus(true));
        }
    }

    public disconnectedCallback(): void {
        if (this._resizeObs) {
            this._resizeObs.disconnect();
            this._resizeObs = null;
        }
        if (this.handleDocumentPointerDown) {
            document.removeEventListener('pointerdown', this.handleDocumentPointerDown);
            this.handleDocumentPointerDown = null;
        }
        this._eventsAbort?.abort();
        this._eventsAbort = null;
        this._detachEnvListeners?.();
        this._detachEnvListeners = null;
    }

    protected getPrecachePoints(): LatLngPoint[] {
        const pts: LatLngPoint[] = this._hotels
            .filter(h => Number.isFinite(h.lat) && Number.isFinite(h.lng))
            .map(h => ({ lat: h.lat!, lng: h.lng! }));
        if (pts.length === 0 && this._destLat !== null && this._destLng !== null) pts.push({ lat: this._destLat, lng: this._destLng });
        if (pts.length === 0 && (this._centerLat !== 0 || this._centerLng !== 0)) pts.push({ lat: this._centerLat, lng: this._centerLng });
        return pts;
    }

    protected getZoomLimits(isOfflineMode: boolean): { min: number; max: number } {
        return isOfflineMode && this._offlineState.cachedRange
            ? { min: this._offlineState.cachedRange.minZoom, max: MAX_OFFLINE_OVERZOOM }
            : { min: 9, max: MAX_OFFLINE_OVERZOOM };
    }

    protected refreshCachedAreaStatus(shouldForceRender = false): void {
        void inspectAreaCacheState(this.getPrecachePoints(), this._offlineState).then(hasChanged => {
            if (isLowBandwidthOrOffline() && this._offlineState.cachedRange) {
                const minZ = this._offlineState.cachedRange.minZoom;
                this._zoom = Math.max(minZ, Math.min(MAX_OFFLINE_OVERZOOM, Math.round(this._zoom)));
            }
            if (hasChanged || shouldForceRender) this.renderView();
        });
    }

    public getViewportState(): { lat: number; lng: number; zoom: number; isAreaDirty: boolean; destinationKey: string } {
        return { lat: this._centerLat, lng: this._centerLng, zoom: this._zoom, isAreaDirty: this._isAreaDirty, destinationKey: this._destinationKey };
    }

    public setView(lat: number, lng: number, zoom = 13): void {
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
        this._centerLat = lat;
        this._centerLng = lng;
        this._zoom = zoom;
    }

    public invalidateSize(): void {
        const prevW = this._width;
        const prevH = this._height;
        this.measureViewport();
        if (Math.abs(this._width - prevW) > 4 || Math.abs(this._height - prevH) > 4) this.renderView();
    }

    public getBounds(): MapBounds {
        this.measureViewport();
        if (
            this._destLat !== null
            && this._destLng !== null
            && haversineKm(this._centerLat, this._centerLng, this._destLat, this._destLng) > 100
        ) {
            this.setView(this._destLat, this._destLng, 13);
        }
        const z = Math.round(this._zoom);
        const centerWorld = latLngToWorld(this._centerLat, this._centerLng, z);
        const halfW = this._width / 2;
        const halfH = this._height / 2;
        const nw = worldToLatLng(centerWorld.x - halfW, centerWorld.y - halfH, z);
        const se = worldToLatLng(centerWorld.x + halfW, centerWorld.y + halfH, z);
        return { south: se.lat, west: nw.lng, north: nw.lat, east: se.lng };
    }

    public setAreaSearching(isLoading: boolean): void {
        this._isSearchingArea = isLoading;
        if (!isLoading) this._isAreaDirty = false;
        this.renderView();
    }

    public setHotels(
        hotels: HotelOption[],
        focusedId: string | null = null,
        shouldFit = true,
        priceDivisor = 1,
        destContext?: MapDestinationContext,
        preservedView?: HotelMapViewportState | null
    ): void {
        if (
            preservedView
            && Number.isFinite(preservedView.lat)
            && Number.isFinite(preservedView.lng)
            && Number.isFinite(preservedView.zoom)
        ) {
            if (destContext?.key) this._destinationKey = destContext.key;
            if (destContext && Number.isFinite(destContext.lat) && Number.isFinite(destContext.lng)) {
                this._destLat = destContext.lat;
                this._destLng = destContext.lng;
            }
            this._centerLat = preservedView.lat;
            this._centerLng = preservedView.lng;
            this._zoom = preservedView.zoom;
            this._isAreaDirty = Boolean(preservedView.isAreaDirty);
            this._hasFitted = true;
            this._hotels = hotels.filter(h => Number.isFinite(h.lat) && Number.isFinite(h.lng));
            this._focusedId = focusedId;
            this._priceDivisor = Math.max(1, priceDivisor);
            this.renderView();
            this.refreshCachedAreaStatus(false);
            return;
        }
        const hasDestinationChanged = Boolean(destContext && destContext.key && destContext.key !== this._destinationKey);
        if (destContext && Number.isFinite(destContext.lat) && Number.isFinite(destContext.lng)) {
            this._destLat = destContext.lat;
            this._destLng = destContext.lng;
            if (hasDestinationChanged) {
                this._destinationKey = destContext.key;
                this._hotels = [];
                this._focusedId = null;
                this._hasFitted = false;
                this._isAreaDirty = false;
                this.setView(destContext.lat, destContext.lng, 13);
            } else if (haversineKm(this._centerLat, this._centerLng, destContext.lat, destContext.lng) > 100) {
                this.setView(destContext.lat, destContext.lng, 13);
            }
        }
        this._hotels = hotels.filter(h => Number.isFinite(h.lat) && Number.isFinite(h.lng));
        this._focusedId = focusedId;
        this._priceDivisor = Math.max(1, priceDivisor);
        if (hasDestinationChanged || shouldFit || !this._hasFitted) {
            this.computeFitBounds();
            if (this._hotels.length > 0 || this._destLat !== null) this._hasFitted = true;
        }
        this.renderView();
        this.refreshCachedAreaStatus(false);
    }

    public closePopup(shouldRender = false): void {
        closeOpenDirectionMenus(this);
        if (!this._focusedId) return;
        this._focusedId = null;
        if (shouldRender) {
            this.renderView();
            this.dispatchEvent(new CustomEvent('tp:hotel-pin-select', { bubbles: true, detail: null }));
        }
    }

    public focusHotel(hotelId: string): void {
        const hit = this._hotels.find(h => h.id === hotelId);
        if (!hit || !Number.isFinite(hit.lat) || !Number.isFinite(hit.lng)) return;
        this.closePopup();
        this._focusedId = hotelId;
        this._centerLat = hit.lat!;
        this._centerLng = hit.lng!;
        this._zoom = Math.max(13, this._zoom);
        this.renderView();
    }

    public setHoveredHotel(hotelId: string | null): void {
        this.querySelectorAll<HTMLElement>('[data-hmap-pin]').forEach(btn => {
            const isMatched = Boolean(hotelId) && btn.dataset.hmapPin === hotelId;
            btn.classList.toggle('is-hovered', isMatched);
            btn.closest<HTMLElement>('.tp-hmap-pin')?.classList.toggle('is-hovered', isMatched);
        });
    }

    protected template(): string {
        return this.buildMarkup();
    }

    protected abstract renderView(): void;
    protected abstract buildMarkup(): string;

    protected measureViewport(): void {
        const stageElement = this.querySelector<HTMLElement>('.tp-hmap-stage');
        if (!stageElement) return;
        const r = stageElement.getBoundingClientRect();
        if (r.width > 120) this._width = Math.round(r.width);
        if (r.height > 120) this._height = Math.round(r.height);
    }

    protected onMount(): void {
        this.measureViewport();
        this.computeFitBounds();
        this.renderView();
        this.refreshCachedAreaStatus(false);
        if (!this.handleDocumentPointerDown) {
            this.handleDocumentPointerDown = (e: PointerEvent) => {
                if (!this._focusedId) return;
                const targetElement = e.target as HTMLElement | null;
                if (targetElement?.closest('.tp-map-popup, [data-hmap-pin], [data-hotel-card-id], [data-focus-hotel-map], .tp-map-controls')) return;
                this.closePopup(true);
            };
            document.addEventListener('pointerdown', this.handleDocumentPointerDown);
        }
    }

    protected computeFitBounds(): void {
        const pts = this._hotels.map(h => ({ lat: h.lat!, lng: h.lng! }));
        const nearDest = (this._destLat !== null && this._destLng !== null)
            ? pts.filter(p => haversineKm(p.lat, p.lng, this._destLat!, this._destLng!) <= 100)
            : pts;
        const next = computeFitViewport(nearDest, {
            width: this._width,
            height: this._height,
            padX: 96,
            padY: 96,
            fallbackLat: this._destLat,
            fallbackLng: this._destLng,
            fallbackZoom: 13,
            outlierDelta: 1.2
        });
        if (next) this.setView(next.lat, next.lng, next.zoom);
    }
}
