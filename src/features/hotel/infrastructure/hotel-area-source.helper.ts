/**
 * Resilient OSM hotel sources for the "search this area" map action.
 * Overpass public instances frequently return 502/504 (capacity) or HTTP 200
 * with an HTML/remark error body, so we rotate mirrors, validate payloads,
 * and finally fall back to Nominatim's bounded search.
 */

import { FAIL_FAST_TIMEOUT_MS, isOfflineOrDataSaverMode } from '../../../core';

export interface AreaBounds {
    south: number;
    west: number;
    north: number;
    east: number;
}

export interface OsmHotelElement {
    id: number | string;
    type: string;
    lat?: number;
    lon?: number;
    center?: { lat: number; lon: number };
    tags?: Record<string, string>;
}

export type AreaSourceResult =
    | { status: 'ok'; source: 'overpass' | 'nominatim'; elements: OsmHotelElement[] }
    | { status: 'aborted' }
    | { status: 'unavailable' };

export const OVERPASS_ENDPOINTS: readonly string[] = [
    'https://overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
    'https://overpass.private.coffee/api/interpreter',
    'https://maps.mail.ru/osm/tools/overpass/api/interpreter'
];

const OVERPASS_TIMEOUT_MS = FAIL_FAST_TIMEOUT_MS;
const NOMINATIM_TIMEOUT_MS = FAIL_FAST_TIMEOUT_MS;

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

function buildOverpassQuery(b: AreaBounds): string {
    const box = `${b.south.toFixed(5)},${b.west.toFixed(5)},${b.north.toFixed(5)},${b.east.toFixed(5)}`;
    const tag = '["tourism"~"^(hotel|hostel|guest_house|apartment|motel|resort)$"]';
    return `[out:json][timeout:10];(node${tag}(${box});way${tag}(${box}););out center 50;`;
}

/** Runs `fn` with a timeout-bound signal linked to the caller's signal. */
async function withTimeout<T>(ms: number, external: AbortSignal | undefined, fn: (signal?: AbortSignal) => Promise<T>): Promise<T> {
    if (typeof AbortController === 'undefined') return fn(undefined);
    const ctrl = new AbortController();
    const onAbort = () => ctrl.abort();
    external?.addEventListener('abort', onAbort, { once: true });
    const timer = setTimeout(() => ctrl.abort(), ms);
    try {
        return await fn(ctrl.signal);
    } finally {
        clearTimeout(timer);
        external?.removeEventListener('abort', onAbort);
    }
}

/** Accepts only a real Overpass JSON payload; rejects HTML/remark error bodies. */
export function parseOverpassPayload(text: string): OsmHotelElement[] | null {
    let data: { elements?: unknown; remark?: unknown };
    try {
        data = JSON.parse(text) as { elements?: unknown; remark?: unknown };
    } catch {
        return null;
    }
    if (!data || !Array.isArray(data.elements)) return null;
    const remark = typeof data.remark === 'string' ? data.remark : '';
    if (data.elements.length === 0 && /error|timed out|out of memory/i.test(remark)) return null;
    return data.elements as OsmHotelElement[];
}

/** Maps Nominatim jsonv2 rows (with addressdetails/namedetails/extratags) to Overpass-like elements. */
export function nominatimToElements(rows: unknown): OsmHotelElement[] {
    if (!Array.isArray(rows)) return [];
    const out: OsmHotelElement[] = [];
    for (const raw of rows as Array<Record<string, unknown>>) {
        const lat = Number(raw.lat);
        const lon = Number(raw.lon);
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
        const category = String(raw.category ?? raw.class ?? '');
        if (category && category !== 'tourism') continue;
        const addr = (raw.address || {}) as Record<string, string>;
        const names = (raw.namedetails || {}) as Record<string, string>;
        const extra = (raw.extratags || {}) as Record<string, string>;
        const tags: Record<string, string> = {
            tourism: String(raw.type || 'hotel'),
            name: names.name || String(raw.name || '')
        };
        if (names['name:en']) tags['name:en'] = names['name:en'];
        if (names['name:vi']) tags['name:vi'] = names['name:vi'];
        if (extra.stars) tags.stars = extra.stars;
        if (addr.house_number) tags['addr:housenumber'] = addr.house_number;
        if (addr.road) tags['addr:street'] = addr.road;
        if (addr.quarter || addr.neighbourhood) tags['addr:quarter'] = addr.quarter || addr.neighbourhood;
        if (addr.suburb) tags['addr:suburb'] = addr.suburb;
        if (addr.city_district || addr.district) tags['addr:district'] = addr.city_district || addr.district;
        if (addr.city || addr.town) tags['addr:city'] = addr.city || addr.town;
        out.push({ id: String(raw.osm_id ?? raw.place_id ?? out.length), type: String(raw.osm_type || 'node'), lat, lon, tags });
    }
    return out;
}

async function tryOverpass(endpoint: string, query: string, signal: AbortSignal | undefined, doFetch: FetchLike): Promise<OsmHotelElement[] | null> {
    return withTimeout(OVERPASS_TIMEOUT_MS, signal, async (s) => {
        const res = await doFetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
            body: `data=${encodeURIComponent(query)}`,
            signal: s
        });
        if (!res.ok) return null;
        return parseOverpassPayload(await res.text());
    });
}

async function tryNominatim(b: AreaBounds, lang: string, signal: AbortSignal | undefined, doFetch: FetchLike): Promise<OsmHotelElement[] | null> {
    const params = new URLSearchParams({
        q: 'hotel',
        format: 'jsonv2',
        limit: '40',
        bounded: '1',
        viewbox: `${b.west.toFixed(5)},${b.north.toFixed(5)},${b.east.toFixed(5)},${b.south.toFixed(5)}`,
        addressdetails: '1',
        namedetails: '1',
        extratags: '1',
        'accept-language': lang === 'en' ? 'en,vi' : 'vi,en'
    });
    return withTimeout(NOMINATIM_TIMEOUT_MS, signal, async (s) => {
        const res = await doFetch(`https://nominatim.openstreetmap.org/search?${params.toString()}`, { signal: s });
        if (!res.ok) return null;
        return nominatimToElements(await res.json());
    });
}

export async function fetchOverpassWithFallback(
    query: string,
    signal?: AbortSignal,
    doFetch: FetchLike = (input, init) => fetch(input, init)
): Promise<OsmHotelElement[] | null> {
    for (const endpoint of OVERPASS_ENDPOINTS) {
        if (signal?.aborted) return null;
        try {
            const elements = await tryOverpass(endpoint, query, signal, doFetch);
            if (elements) return elements;
        } catch {
            // Network/timeout/502/504 on this mirror: rotate to the next one.
        }
    }
    return null;
}

export async function fetchAreaHotelElements(
    bounds: AreaBounds,
    lang: string,
    signal?: AbortSignal,
    doFetch: FetchLike = (input, init) => fetch(input, init)
): Promise<AreaSourceResult> {
    if (isOfflineOrDataSaverMode()) return { status: 'unavailable' };
    const query = buildOverpassQuery(bounds);
    if (signal?.aborted) return { status: 'aborted' };
    const overpassElements = await fetchOverpassWithFallback(query, signal, doFetch);
    if (signal?.aborted) return { status: 'aborted' };
    if (overpassElements) return { status: 'ok', source: 'overpass', elements: overpassElements };
    try {
        const elements = await tryNominatim(bounds, lang, signal, doFetch);
        if (elements) return { status: 'ok', source: 'nominatim', elements };
    } catch {
        // Fall through to "unavailable" so caller can provide fallback stays.
    }
    return signal?.aborted ? { status: 'aborted' } : { status: 'unavailable' };
}
