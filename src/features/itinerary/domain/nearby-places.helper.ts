import { formatLocalizedPlaceName, t, type LangCode, type TripPlan } from '../../../core';
import type { DrawerNearbyItem } from '../../../common';
import { normalizeEntityNameKey } from './place-media.helper';

export interface NearbyAnchorPoint {
    id?: string;
    name?: string;
    lat?: number;
    lng?: number;
}

export interface NearbySearchOptions {
    maxCount?: number;
    maxDistanceKm?: number;
    lang?: LangCode;
}

const EARTH_RADIUS_KM = 6371;

export function haversineDistanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a = Math.sin(dLat / 2) ** 2
        + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    return 2 * EARTH_RADIUS_KM * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
}

export function formatNearbyDistance(km: number, lang: LangCode): string {
    if (km < 1) {
        const meters = Math.max(50, Math.round((km * 1000) / 10) * 10);
        return `${meters} m`;
    }
    const rounded = km < 10 ? km.toFixed(1) : String(Math.round(km));
    return lang === 'vi' ? `${rounded.replace('.', ',')} km` : `${rounded} km`;
}

export function estimateNearbyTravelHint(km: number, lang: LangCode): string {
    if (km <= 1.5) {
        const mins = Math.max(2, Math.round((km / 4.5) * 60));
        return lang === 'en' ? `~${mins} min walk` : `~${mins} phút đi bộ`;
    }
    const mins = Math.max(4, Math.round((km / 24) * 60));
    return lang === 'en' ? `~${mins} min drive` : `~${mins} phút taxi`;
}

export function findNearbyPlanPlaces(
    anchor: NearbyAnchorPoint,
    plan: Pick<TripPlan, 'places' | 'hotels'>,
    opts: NearbySearchOptions = {}
): DrawerNearbyItem[] {
    if (typeof anchor.lat !== 'number' || typeof anchor.lng !== 'number'
        || !Number.isFinite(anchor.lat) || !Number.isFinite(anchor.lng)) {
        return [];
    }
    const maxCount = Math.max(1, opts.maxCount ?? 6);
    const maxDistanceKm = Math.max(0.5, opts.maxDistanceKm ?? 25);
    const lang = opts.lang ?? 'vi';
    const anchorId = String(anchor.id || '').trim();
    const anchorNameKey = normalizeEntityNameKey(anchor.name);

    interface Candidate {
        id: string;
        name: string;
        category: string;
        lat: number;
        lng: number;
    }

    const candidates: Candidate[] = [];
    const seenKeys = new Set<string>();
    const addCandidate = (cand: Candidate) => {
        if (!Number.isFinite(cand.lat) || !Number.isFinite(cand.lng)) return;
        const nameKey = normalizeEntityNameKey(cand.name);
        if (!nameKey) return;
        if (anchorId && cand.id === anchorId) return;
        if (anchorNameKey && nameKey === anchorNameKey) return;
        if (seenKeys.has(nameKey)) return;
        seenKeys.add(nameKey);
        candidates.push(cand);
    };

    for (const p of plan.places || []) {
        addCandidate({
            id: p.id,
            name: formatLocalizedPlaceName(p.name, lang, p.bilingual?.name),
            category: p.category || 'play',
            lat: p.lat,
            lng: p.lng
        });
    }
    for (const h of plan.hotels || []) {
        if (typeof h.lat !== 'number' || typeof h.lng !== 'number') continue;
        addCandidate({
            id: h.id,
            name: formatLocalizedPlaceName(h.name, lang, h.bilingual?.name),
            category: 'hotel',
            lat: h.lat,
            lng: h.lng
        });
    }

    return candidates
        .map(c => ({ c, distKm: haversineDistanceKm(anchor.lat!, anchor.lng!, c.lat, c.lng) }))
        .filter(row => row.distKm >= 0.015 && row.distKm <= maxDistanceKm)
        .sort((a, b) => a.distKm - b.distKm)
        .slice(0, maxCount)
        .map(({ c, distKm }) => ({
            id: c.id,
            name: c.name,
            category: c.category,
            categoryLabel: t(`map.cat.${c.category}`),
            distanceLabel: formatNearbyDistance(distKm, lang),
            travelHint: estimateNearbyTravelHint(distKm, lang)
        }));
}
