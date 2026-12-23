import type { FlightOption, HotelOption, TripPlace } from '../../../core';
import { haversineMeters, normalizePlaceName } from '../../../services/place-reconcile.service';
import type { NotebookImportMode } from './notebook-schema.types';

function hasValidCoordPair(item: { lat?: number; lng?: number }): boolean {
    return typeof item.lat === 'number' && typeof item.lng === 'number'
        && Number.isFinite(item.lat) && Number.isFinite(item.lng)
        && (Math.abs(item.lat) > 0.001 || Math.abs(item.lng) > 0.001);
}

function hasRealImageUrl(item: { imageUrl?: string; images?: string[] }): boolean {
    const candidates = [item.imageUrl, ...(item.images || [])];
    return candidates.some(url => /^https?:\/\//i.test(String(url || '').trim()));
}

function matchByNameOrCoord(
    a: { id?: string; name: string; lat?: number; lng?: number },
    b: { id?: string; name: string; lat?: number; lng?: number }
): boolean {
    if (a.id && b.id && a.id === b.id) return true;
    const na = normalizePlaceName(a.name);
    const nb = normalizePlaceName(b.name);
    if (na.length >= 2 && nb.length >= 2 && na === nb) return true;
    return hasValidCoordPair(a) && hasValidCoordPair(b)
        && haversineMeters(a.lat!, a.lng!, b.lat!, b.lng!) < 60;
}

export function mergeFlightsByMode(
    existing: FlightOption[],
    incoming: FlightOption[],
    mode: NotebookImportMode
): { list: FlightOption[]; added: number; merged: number } {
    if (incoming.length === 0 || mode === 'fill_missing') return { list: existing, added: 0, merged: 0 };
    if (mode === 'replace') return { list: incoming, added: incoming.length, merged: 0 };
    const next = [...existing];
    let added = 0;
    let merged = 0;
    const keyOf = (f: FlightOption) => `${f.leg || 'outbound'}|${f.airline.trim().toLowerCase()}|${(f.flightNumber || f.departureTime).trim().toLowerCase()}`;
    const idxByKey = new Map(next.map((f, idx) => [keyOf(f), idx]));
    for (const f of incoming) {
        const key = keyOf(f);
        const found = idxByKey.get(key);
        if (found !== undefined) {
            next[found] = { ...next[found], ...f, id: next[found].id, selected: next[found].selected };
            merged++;
        } else {
            idxByKey.set(key, next.length);
            next.push(f);
            added++;
        }
    }
    return { list: next, added, merged };
}

function patchMissingMediaAndCoords<T extends { imageUrl?: string; images?: string[]; lat?: number; lng?: number }>(
    prev: T,
    inc: T
): { next: T; isChanged: boolean } {
    const patch: Partial<T> = {};
    let isChanged = false;
    if (!hasRealImageUrl(prev) && hasRealImageUrl(inc)) {
        patch.imageUrl = inc.imageUrl;
        patch.images = inc.images;
        isChanged = true;
    }
    if (!hasValidCoordPair(prev) && hasValidCoordPair(inc)) {
        patch.lat = inc.lat;
        patch.lng = inc.lng;
        isChanged = true;
    }
    return { next: isChanged ? { ...prev, ...patch } : prev, isChanged };
}

export function mergeHotelsByMode(
    existing: HotelOption[],
    incoming: HotelOption[],
    mode: NotebookImportMode
): { list: HotelOption[]; added: number; merged: number } {
    if (incoming.length === 0) return { list: existing, added: 0, merged: 0 };
    if (mode === 'replace') return { list: incoming, added: incoming.length, merged: 0 };
    const next = [...existing];
    let added = 0;
    let merged = 0;
    for (const inc of incoming) {
        const idx = next.findIndex(prev => matchByNameOrCoord(prev, inc));
        if (idx >= 0) {
            if (mode === 'fill_missing') {
                const patched = patchMissingMediaAndCoords(next[idx], inc);
                next[idx] = patched.next;
                if (patched.isChanged) merged++;
            } else {
                next[idx] = { ...next[idx], ...inc, id: next[idx].id, selected: next[idx].selected };
                merged++;
            }
        } else if (mode === 'merge') {
            next.push(inc);
            added++;
        }
    }
    return { list: next, added, merged };
}

export function mergePlacesByMode(
    existing: TripPlace[],
    incoming: TripPlace[],
    mode: NotebookImportMode
): { list: TripPlace[]; added: number; merged: number } {
    if (incoming.length === 0) return { list: existing, added: 0, merged: 0 };
    if (mode === 'replace') return { list: incoming, added: incoming.length, merged: 0 };
    const next = [...existing];
    let added = 0;
    let merged = 0;
    for (const inc of incoming) {
        const idx = next.findIndex(prev => matchByNameOrCoord(prev, inc));
        if (idx >= 0) {
            if (mode === 'fill_missing') {
                const patched = patchMissingMediaAndCoords(next[idx], inc);
                next[idx] = patched.next;
                if (patched.isChanged) merged++;
            } else {
                next[idx] = { ...next[idx], ...inc, id: next[idx].id, selected: next[idx].selected, day: next[idx].day, days: next[idx].days };
                merged++;
            }
        } else if (mode === 'merge') {
            next.push(inc);
            added++;
        }
    }
    return { list: next, added, merged };
}
