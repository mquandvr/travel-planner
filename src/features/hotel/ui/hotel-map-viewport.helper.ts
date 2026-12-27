import { formatShortPrice as formatShortPriceCommon, latLngToWorld, worldToLatLng, type HotelStayContext } from '../../../common';
import { t } from '../../../core';
import type { HotelOption } from '../../../core';
import { haversineKm } from '../../../services/place-reconcile.service';
import type { MapBounds } from '../../itinerary/infrastructure/osm-places.api';
import { MAX_OFFLINE_OVERZOOM, computeFitViewport } from '../../map';
import type { LatLngPoint, OfflineMapUiState } from '../../map';

export interface MapDestinationContext {
    key: string;
    city?: string;
    lat: number;
    lng: number;
    hotelStay?: HotelStayContext;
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

export function collectHotelPrecachePoints(
    hotels: HotelOption[],
    destLat: number | null,
    destLng: number | null,
    centerLat: number,
    centerLng: number
): LatLngPoint[] {
    const pts: LatLngPoint[] = hotels
        .filter(h => Number.isFinite(h.lat) && Number.isFinite(h.lng))
        .map(h => ({ lat: h.lat!, lng: h.lng! }));
    if (pts.length === 0 && destLat !== null && destLng !== null) pts.push({ lat: destLat, lng: destLng });
    if (pts.length === 0 && (centerLat !== 0 || centerLng !== 0)) pts.push({ lat: centerLat, lng: centerLng });
    return pts;
}

export function resolveHotelZoomLimits(
    isOfflineMode: boolean,
    offlineState: OfflineMapUiState
): { min: number; max: number } {
    return isOfflineMode && offlineState.cachedRange
        ? { min: offlineState.cachedRange.minZoom, max: MAX_OFFLINE_OVERZOOM }
        : { min: 9, max: MAX_OFFLINE_OVERZOOM };
}

export function computeHotelMapBounds(
    centerLat: number,
    centerLng: number,
    zoom: number,
    width: number,
    height: number
): MapBounds {
    const z = Math.round(zoom);
    const centerWorld = latLngToWorld(centerLat, centerLng, z);
    const halfW = width / 2;
    const halfH = height / 2;
    const nw = worldToLatLng(centerWorld.x - halfW, centerWorld.y - halfH, z);
    const se = worldToLatLng(centerWorld.x + halfW, centerWorld.y + halfH, z);
    return { south: se.lat, west: nw.lng, north: nw.lat, east: se.lng };
}

export function computeHotelMapFitView(
    hotels: HotelOption[],
    width: number,
    height: number,
    destLat: number | null,
    destLng: number | null
): { lat: number; lng: number; zoom: number } | null {
    const pts = hotels.map(h => ({ lat: h.lat!, lng: h.lng! }));
    const nearDest = (destLat !== null && destLng !== null)
        ? pts.filter(p => haversineKm(p.lat, p.lng, destLat, destLng) <= 100)
        : pts;
    return computeFitViewport(nearDest, {
        width,
        height,
        padX: 96,
        padY: 96,
        fallbackLat: destLat,
        fallbackLng: destLng,
        fallbackZoom: 13,
        outlierDelta: 1.2
    });
}
