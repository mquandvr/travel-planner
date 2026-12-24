import { CoreElement } from '../../../core';
import type { TripPlace } from '../../../core';
import { haversineKm } from '../../../services/place-reconcile.service';
import { getPlaceDays } from '../../itinerary/domain/route-optimizer';
import { computeFitViewport } from '../domain/map-tile-bounds.helper';
import type { LatLngPoint } from '../domain/map-tile-bounds.helper';
import { MAX_OFFLINE_OVERZOOM } from '../domain/map-smart-tiles.helper';
import { attachMapOfflineListeners, createInitialOfflineUiState, inspectAreaCacheState } from './map-offline-ui.helper';
import type { OfflineMapUiState } from './map-offline-ui.helper';
import { closeOpenDirectionMenus, isLowBandwidthOrOffline, latLngToWorld } from './trip-map.renderer';
import type { TripMapData } from './trip-map.renderer';

export abstract class TripMapBase extends CoreElement {
    protected _data: TripMapData = { places: [], routes: [], activeDay: 0, focusedPlaceId: null };
    protected _zoom = 13;
    protected _centerLat = 0;
    protected _centerLng = 0;
    protected _destinationKey = '';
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
    protected _hoveredPlaceId: string | null = null;
    protected _hoveredMeta: { time?: string; name?: string } | null = null;
    protected _panTimer: number | null = null;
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
            this._resizeObserver = new ResizeObserver(() => this.invalidateSize());
            this._resizeObserver.observe(this);
        }
        if (!this._detachEnvListeners) {
            this._detachEnvListeners = attachMapOfflineListeners(() => this.refreshCachedAreaStatus(true));
        }
    }

    public getViewportState(): { lat: number; lng: number; zoom: number; destinationKey: string } {
        return { lat: this._centerLat, lng: this._centerLng, zoom: this._zoom, destinationKey: this._destinationKey };
    }

    public setView(lat: number, lng: number, zoom = 13): void {
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
        this._centerLat = lat;
        this._centerLng = lng;
        this._zoom = zoom;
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

    public invalidateSize(): void {
        const prevW = this._width;
        const prevH = this._height;
        this.measureViewport();
        if (Math.abs(this._width - prevW) > 4 || Math.abs(this._height - prevH) > 4) {
            this.renderView();
        }
    }

    public disconnectedCallback(): void {
        if (this._resizeObserver) {
            this._resizeObserver.disconnect();
            this._resizeObserver = null;
        }
        if (this._panTimer !== null) {
            window.clearTimeout(this._panTimer);
            this._panTimer = null;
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

    public setMapData(
        data: TripMapData,
        shouldFit = true,
        preservedView?: { lat: number; lng: number; zoom: number } | null
    ): void {
        if (
            preservedView
            && Number.isFinite(preservedView.lat)
            && Number.isFinite(preservedView.lng)
            && Number.isFinite(preservedView.zoom)
        ) {
            const hasFocusChanged = (data.focusedPlaceId ?? null) !== (this._data.focusedPlaceId ?? null);
            this._data = { ...data };
            if (hasFocusChanged) this._popupPhotoIdx = 0;
            if (data.destinationKey) this._destinationKey = data.destinationKey;
            if (Number.isFinite(data.destLat) && Number.isFinite(data.destLng)) {
                this._destLat = data.destLat!;
                this._destLng = data.destLng!;
            }
            this.setView(preservedView.lat, preservedView.lng, preservedView.zoom);
            this.renderView();
            this.refreshCachedAreaStatus(false);
            return;
        }
        const hasDestinationChanged = Boolean(data.destinationKey && data.destinationKey !== this._destinationKey);
        const hasFocusChanged = (data.focusedPlaceId ?? null) !== (this._data.focusedPlaceId ?? null);
        this._data = { ...data };
        if (hasFocusChanged) this._popupPhotoIdx = 0;
        if (Number.isFinite(data.destLat) && Number.isFinite(data.destLng)) {
            this._destLat = data.destLat!;
            this._destLng = data.destLng!;
            if (hasDestinationChanged) {
                this._destinationKey = data.destinationKey!;
                this.setView(data.destLat!, data.destLng!, 13);
            } else if (haversineKm(this._centerLat, this._centerLng, data.destLat!, data.destLng!) > 100) {
                this.setView(data.destLat!, data.destLng!, 13);
            }
        }
        if (hasDestinationChanged || shouldFit) this.computeFitBounds();
        this.renderView();
        this.refreshCachedAreaStatus(false);
    }

    public focusPlace(placeId: string): void {
        const target = this._data.places.find(p => p.id === placeId)
            || this._data.routes.flatMap(r => r.stops).find(s => s.id === placeId);
        if (!target) return;
        this.closePopup();
        this._data.focusedPlaceId = placeId;
        this._popupPhotoIdx = 0;
        this._centerLat = target.lat;
        this._centerLng = target.lng;
        this._zoom = Math.max(14, this._zoom);
        this.renderView();
    }

    public setHoveredPlace(placeId: string | null, meta?: { time?: string; name?: string }): void {
        this._hoveredPlaceId = placeId;
        this._hoveredMeta = placeId ? (meta || null) : null;
        const tipLabel = (btn: HTMLElement): string => {
            const base = btn.dataset.pinName || '';
            if (this._hoveredMeta?.time) return `${this._hoveredMeta.time} · ${this._hoveredMeta.name || base}`;
            return this._hoveredMeta?.name || base;
        };
        this.querySelectorAll<HTMLElement>('[data-pin-id]').forEach(btn => {
            const isHit = Boolean(placeId) && btn.dataset.pinId === placeId;
            btn.classList.toggle('marker-hovered', isHit);
            const tooltipElement = btn.querySelector<HTMLElement>('.tp-map-pin-tip');
            if (tooltipElement) tooltipElement.textContent = isHit ? tipLabel(btn) : (btn.dataset.pinName || '');
        });
        if (placeId) {
            const target = this._data.places.find(p => p.id === placeId)
                || this._data.routes.flatMap(r => r.stops).find(s => s.id === placeId);
            if (!target || !Number.isFinite(target.lat) || !Number.isFinite(target.lng)) return;
            const z = Math.round(this._zoom);
            const centerWorld = latLngToWorld(this._centerLat, this._centerLng, z);
            const targetWorld = latLngToWorld(target.lat, target.lng, z);
            const sx = Math.round(targetWorld.x - centerWorld.x + this._width / 2);
            const sy = Math.round(targetWorld.y - centerWorld.y + this._height / 2);
            const margin = 42;
            if (sx < margin || sx > this._width - margin || sy < margin || sy > this._height - margin) {
                this.panTo(target.lat, target.lng);
            }
        }
    }

    protected panTo(lat: number, lng: number): void {
        if (this._panTimer !== null) {
            window.clearTimeout(this._panTimer);
            this._panTimer = null;
        }
        const z = Math.round(this._zoom);
        const curWorld = latLngToWorld(this._centerLat, this._centerLng, z);
        const nextWorld = latLngToWorld(lat, lng, z);
        const dx = Math.round(curWorld.x - nextWorld.x);
        const dy = Math.round(curWorld.y - nextWorld.y);
        const isReducedMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        const commit = () => {
            this._panTimer = null;
            this._centerLat = lat;
            this._centerLng = lng;
            this.renderView();
        };
        if (isReducedMotion || (Math.abs(dx) < 2 && Math.abs(dy) < 2)) {
            commit();
            return;
        }
        const layers = this.querySelectorAll<HTMLElement>('.tp-map-tiles, .tp-map-svg, .tp-map-pins');
        layers.forEach(l => {
            l.style.transition = 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)';
            l.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
        });
        this._panTimer = window.setTimeout(commit, 230);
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
                if (targetElement?.closest('.tp-map-popup, [data-pin-id], [data-place-focus], [data-tl-focus-id], [data-tl-place-id], .tp-map-controls')) return;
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
        return this._data.places.find(p => p.id === id)
            || this._data.routes.flatMap(r => r.stops).find(s => s.id === id)
            || null;
    }

    protected visibleSelectedPlaces(): TripPlace[] {
        const { places, routes, activeDay } = this._data;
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
        const next = computeFitViewport(destPts, {
            width: this._width, height: this._height,
            padX: Math.max(80, this._width * 0.22), padY: Math.max(80, this._height * 0.24),
            fallbackLat: this._destLat, fallbackLng: this._destLng, fallbackZoom: 12, outlierDelta: 1.35
        });
        if (next) this.setView(next.lat, next.lng, next.zoom);
    }
}
