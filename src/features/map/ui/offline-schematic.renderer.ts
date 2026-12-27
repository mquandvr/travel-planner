import { escapeHtml, t } from '../../../core';
import type { OptimizedDayRoute, TripPlace } from '../../../core';
import { haversineKm } from '../../../services/place-reconcile.service';
import { buildMultiMapLinks } from '../../../common';
import { DAY_COLORS } from './trip-map.renderer';

export interface OfflineSchematicInput {
    routes: OptimizedDayRoute[];
    places: TripPlace[];
    activeDay: number;
    width: number;
    height: number;
    destinationCity: string;
    focusedPlace?: TripPlace | null;
}

interface ProjectedStop {
    stop: TripPlace;
    x: number;
    y: number;
    order: number;
    day: number;
}

function projectPoints(
    pts: Array<{ lat: number; lng: number }>,
    width: number,
    height: number
): (lat: number, lng: number) => { x: number; y: number } {
    const padLeft = Math.max(66, Math.round(width * 0.14));
    const padRight = Math.max(84, Math.round(width * 0.16));
    const padTop = 64;
    const padBottom = Math.min(132, Math.max(108, Math.round(height * 0.28)));
    const usableW = Math.max(110, width - padLeft - padRight);
    const usableH = Math.max(110, height - padTop - padBottom);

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
    const spanLat = Math.max(0.004, maxLat - minLat);
    const spanLng = Math.max(0.004, maxLng - minLng);

    return (lat: number, lng: number) => ({
        x: Math.round(padLeft + ((lng - minLng) / spanLng) * usableW),
        y: Math.round(padTop + ((maxLat - lat) / spanLat) * usableH)
    });
}

export function renderOfflineRouteSchematic(input: OfflineSchematicInput): string {
    const { routes, places, activeDay, destinationCity, focusedPlace } = input;
    const w = Math.max(320, Math.round(input.width || 640));
    const h = Math.max(320, Math.round(input.height || 520));

    const visibleRoutes = activeDay > 0
        ? routes.filter(r => r.day === activeDay)
        : routes;

    const validStops: Array<{ day: number; stops: TripPlace[] }> = visibleRoutes
        .map(r => ({
            day: r.day,
            stops: r.stops.filter(s => Number.isFinite(s.lat) && Number.isFinite(s.lng))
        }))
        .filter(r => r.stops.length > 0);

    const fallbackStops = validStops.length === 0
        ? places.filter(p => Number.isFinite(p.lat) && Number.isFinite(p.lng))
        : [];

    const allPts = validStops.length > 0
        ? validStops.flatMap(r => r.stops)
        : fallbackStops;

    const targetPlace = focusedPlace || allPts[0] || null;
    const nativeLinks = targetPlace
        ? buildMultiMapLinks({
            name: targetPlace.name,
            address: targetPlace.address,
            addressEn: targetPlace.addressEn,
            addressVi: targetPlace.addressVi,
            area: targetPlace.area,
            lat: targetPlace.lat,
            lng: targetPlace.lng,
            googlePlaceId: targetPlace.googlePlaceId,
            bilingual: targetPlace.bilingual,
            destination: destinationCity
        })
        : buildMultiMapLinks({ name: destinationCity || 'Destination', destination: destinationCity });

    const gridLines: string[] = [];
    for (let x = 48; x < w; x += 64) {
        gridLines.push(`<line x1="${x}" y1="0" x2="${x}" y2="${h}" class="tp-vec-grid"/>`);
    }
    for (let y = 48; y < h; y += 64) {
        gridLines.push(`<line x1="0" y1="${y}" x2="${w}" y2="${y}" class="tp-vec-grid"/>`);
    }

    let pathsHtml = '';
    let distBadgesHtml = '';
    let nodesHtml = '';

    if (allPts.length > 0) {
        const toXY = projectPoints(allPts, w, h);
        const groups = validStops.length > 0
            ? validStops
            : [{ day: activeDay > 0 ? activeDay : 1, stops: fallbackStops }];

        for (const grp of groups) {
            const color = DAY_COLORS[(Math.max(1, grp.day) - 1) % DAY_COLORS.length];
            const projected: ProjectedStop[] = grp.stops.map((stop, idx) => {
                const pos = toXY(stop.lat, stop.lng);
                return { stop, x: pos.x, y: pos.y, order: idx + 1, day: grp.day };
            });

            if (projected.length >= 2) {
                const ptsStr = projected.map(p => `${p.x},${p.y}`).join(' ');
                pathsHtml += `<polyline points="${ptsStr}" fill="none" stroke="${color}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="${activeDay === 0 ? '7 5' : 'none'}"/>`;

                for (let i = 0; i < projected.length - 1; i++) {
                    const a = projected[i];
                    const b = projected[i + 1];
                    const distKm = Math.round(haversineKm(a.stop.lat, a.stop.lng, b.stop.lat, b.stop.lng) * 10) / 10;
                    const mx = Math.round((a.x + b.x) / 2);
                    const my = Math.round((a.y + b.y) / 2);
                    distBadgesHtml += `
                        <g transform="translate(${mx},${my})">
                            <rect x="-24" y="-10" width="48" height="20" rx="10" class="tp-vec-dist-bg"/>
                            <text x="0" y="4" text-anchor="middle" class="tp-vec-dist-txt">${escapeHtml(`${distKm} km`)}</text>
                        </g>`;
                }
            }

            for (const item of projected) {
                const isFocused = focusedPlace?.id === item.stop.id;
                const badge = activeDay > 0 ? String(item.order) : `D${item.day}.${item.order}`;
                const shortName = item.stop.name.length > 22 ? `${item.stop.name.slice(0, 21)}…` : item.stop.name;
                nodesHtml += `
                    <g class="tp-vec-node${isFocused ? ' is-focused' : ''}" data-pin-id="${escapeHtml(item.stop.id)}" transform="translate(${item.x},${item.y})">
                        <circle r="${isFocused ? 15 : 13}" fill="${color}" stroke="#ffffff" stroke-width="2.5"/>
                        <text x="0" y="4" text-anchor="middle" class="tp-vec-node-num">${escapeHtml(badge)}</text>
                        <text x="0" y="27" text-anchor="middle" class="tp-vec-node-lbl">${escapeHtml(shortName)}</text>
                    </g>`;
            }
        }
    }

    return `
    <div class="tp-map-vector-layer" role="region" aria-label="${escapeHtml(t('map.vectorFallbackTitle'))}">
        <div class="tp-vector-badge">
            <span>${escapeHtml(t('map.vectorFallbackTitle'))}</span>
        </div>
        <svg class="tp-vector-svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${escapeHtml(t('map.vectorFallbackTitle'))}">
            <g aria-hidden="true">${gridLines.join('')}</g>
            <g class="tp-vec-compass" transform="translate(${w - 34}, 32)" aria-hidden="true">
                <circle r="14" class="tp-vec-dist-bg"/>
                <text x="0" y="4" text-anchor="middle" class="tp-vec-dist-txt">N</text>
            </g>
            ${pathsHtml}
            ${distBadgesHtml}
            ${nodesHtml}
        </svg>
        <div class="tp-vector-native-bar" role="group" aria-label="${escapeHtml(t('map.nativeAppsAria'))}">
            <span class="tp-vector-native-lbl">${escapeHtml(targetPlace ? targetPlace.name : t('map.nativeAppsAria'))}:</span>
            <a class="btn btn-sm tp-vector-native-link" href="${escapeHtml(nativeLinks.geoUri)}">${escapeHtml(t('map.openGeoUri'))}</a>
            <a class="btn btn-sm tp-vector-native-link" href="${escapeHtml(nativeLinks.appleMapsUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(t('place.openAppleMaps'))}</a>
            <a class="btn btn-sm tp-vector-native-link" href="${escapeHtml(nativeLinks.amapUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(t('place.openAmapShort'))}</a>
        </div>
    </div>`;
}
