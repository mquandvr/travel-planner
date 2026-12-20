import type { HotelOption, LangCode, TripPlace } from '../../../core';
import {
    FAIL_FAST_TIMEOUT_MS,
    fetchWithFailFastTimeout,
    isOfflineOrDataSaverMode
} from '../../../core';
import {
    normalizeOsmDestinationElements,
    type NormalizedOsmDestination,
    type RawOverpassElement
} from './osm-destination.normalize.helper';

export interface GeocodedDestination {
    lat: number;
    lng: number;
    displayName: string;
    cached: boolean;
}

export interface OsmDestinationResult {
    ok: boolean;
    source: 'overpass' | 'cache' | 'fallback';
    center: { lat: number; lng: number } | null;
    places: TripPlace[];
    hotels: HotelOption[];
    osmTagsByHotelId: Record<string, Record<string, string>>;
    osmTagsByPlaceId: Record<string, Record<string, string>>;
}

export interface OsmServiceOptions {
    radiusMeters?: number;
    days?: number;
    nights?: number;
    rooms?: number;
    lang?: LangCode;
    signal?: AbortSignal;
    fallbackPlaces?: TripPlace[];
    fallbackHotels?: HotelOption[];
    fallbackCenter?: { lat: number; lng: number };
    fetchFn?: (input: string, init?: RequestInit) => Promise<Response>;
    nowFn?: () => number;
    debounceMs?: number;
}

interface CacheEntry<T> {
    ts: number;
    value: T;
}

export const NOMINATIM_ENDPOINT = 'https://nominatim.openstreetmap.org/search';
export const OVERPASS_MIRRORS: readonly string[] = [
    'https://overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
    'https://overpass.private.coffee/api/interpreter'
];
export const NOMINATIM_DEBOUNCE_MS = 700;
export const NOMINATIM_MIN_INTERVAL_MS = 1000;
export const OSM_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

const NOMINATIM_CACHE_KEY = 'tp_osm_nominatim_cache_v1';
const OVERPASS_CACHE_KEY = 'tp_osm_overpass_cache_v1';
const memCache = new Map<string, CacheEntry<unknown>>();
let lastNominatimAt = 0;
let nominatimQueue: Promise<void> = Promise.resolve();
let debounceTimer: ReturnType<typeof setTimeout> | null = null;
let debounceRejectPrev: (() => void) | null = null;

function readCache<T>(storeKey: string, entryKey: string, now: number): T | null {
    const memKey = `${storeKey}:${entryKey}`;
    const memHit = memCache.get(memKey);
    if (memHit && now - memHit.ts < OSM_CACHE_TTL_MS) return memHit.value as T;
    if (typeof localStorage === 'undefined') return null;
    try {
        const raw = localStorage.getItem(storeKey);
        if (!raw) return null;
        const bag = JSON.parse(raw) as Record<string, CacheEntry<T>>;
        const hit = bag[entryKey];
        if (!hit || now - hit.ts >= OSM_CACHE_TTL_MS) return null;
        memCache.set(memKey, hit);
        return hit.value;
    } catch {
        return null;
    }
}

function writeCache<T>(storeKey: string, entryKey: string, value: T, now: number): void {
    const entry: CacheEntry<T> = { ts: now, value };
    memCache.set(`${storeKey}:${entryKey}`, entry);
    if (typeof localStorage === 'undefined') return;
    try {
        const raw = localStorage.getItem(storeKey);
        const bag = raw ? (JSON.parse(raw) as Record<string, CacheEntry<T>>) : {};
        bag[entryKey] = entry;
        const keys = Object.keys(bag);
        if (keys.length > 40) {
            keys.sort((a, b) => (bag[a]?.ts || 0) - (bag[b]?.ts || 0));
            for (const old of keys.slice(0, keys.length - 40)) delete bag[old];
        }
        localStorage.setItem(storeKey, JSON.stringify(bag));
    } catch {
        // Ignore storage quota errors.
    }
}

export function clearOsmDestinationCache(): void {
    memCache.clear();
    lastNominatimAt = 0;
    if (typeof localStorage !== 'undefined') {
        try {
            localStorage.removeItem(NOMINATIM_CACHE_KEY);
            localStorage.removeItem(OVERPASS_CACHE_KEY);
        } catch {
            // Ignore storage errors.
        }
    }
}

function waitMs(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
}

export async function acquireNominatimSlot(nowFn: () => number): Promise<void> {
    const prev = nominatimQueue;
    let release!: () => void;
    nominatimQueue = new Promise<void>(resolve => { release = resolve; });
    await prev;
    try {
        const wait = NOMINATIM_MIN_INTERVAL_MS - (nowFn() - lastNominatimAt);
        if (wait > 0) await waitMs(wait);
        lastNominatimAt = nowFn();
    } finally {
        release();
    }
}

export async function geocodeDestinationWithNominatim(
    query: string,
    opts: Pick<OsmServiceOptions, 'lang' | 'signal' | 'fetchFn' | 'nowFn'> = {}
): Promise<GeocodedDestination | null> {
    const q = String(query || '').trim();
    if (q.length < 2) return null;
    const nowFn = opts.nowFn || (() => Date.now());
    const cacheKey = q.toLowerCase();
    const cached = readCache<{ lat: number; lng: number; displayName: string }>(NOMINATIM_CACHE_KEY, cacheKey, nowFn());
    if (cached) return { ...cached, cached: true };
    if (isOfflineOrDataSaverMode()) return null;

    await acquireNominatimSlot(nowFn);
    if (opts.signal?.aborted) return null;

    const doFetch = opts.fetchFn || ((input: string, init?: RequestInit) => fetch(input, init));
    const params = new URLSearchParams({
        q,
        format: 'jsonv2',
        limit: '1',
        'accept-language': opts.lang === 'en' ? 'en,vi' : 'vi,en'
    });
    try {
        const res = await fetchWithFailFastTimeout(
            `${NOMINATIM_ENDPOINT}?${params.toString()}`,
            { signal: opts.signal },
            FAIL_FAST_TIMEOUT_MS,
            doFetch
        );
        if (!res.ok) return null;
        const rows = (await res.json()) as Array<{ lat?: string; lon?: string; display_name?: string }>;
        const first = Array.isArray(rows) ? rows[0] : null;
        const lat = first ? Number(first.lat) : NaN;
        const lng = first ? Number(first.lon) : NaN;
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
        const result = { lat, lng, displayName: String(first?.display_name || q) };
        writeCache(NOMINATIM_CACHE_KEY, cacheKey, result, nowFn());
        return { ...result, cached: false };
    } catch {
        return null;
    }
}

export function debouncedGeocodeDestination(
    query: string,
    opts: Pick<OsmServiceOptions, 'lang' | 'signal' | 'fetchFn' | 'nowFn' | 'debounceMs'> = {}
): Promise<GeocodedDestination | null> {
    const delay = opts.debounceMs ?? NOMINATIM_DEBOUNCE_MS;
    if (debounceTimer) {
        clearTimeout(debounceTimer);
        debounceTimer = null;
    }
    if (debounceRejectPrev) {
        debounceRejectPrev();
        debounceRejectPrev = null;
    }
    return new Promise<GeocodedDestination | null>(resolve => {
        debounceRejectPrev = () => resolve(null);
        debounceTimer = setTimeout(() => {
            debounceTimer = null;
            debounceRejectPrev = null;
            void geocodeDestinationWithNominatim(query, opts).then(resolve, () => resolve(null));
        }, Math.max(0, delay));
    });
}

export function buildDestinationOverpassQuery(lat: number, lng: number, radiusMeters = 5000): string {
    const r = Math.max(500, Math.min(25000, Math.round(radiusMeters)));
    const la = lat.toFixed(5);
    const ln = lng.toFixed(5);
    return [
        '[out:json][timeout:12];',
        '(',
        `nwr(around:${r},${la},${ln})["amenity"~"^(restaurant|cafe|fast_food)$"]["name"];`,
        `nwr(around:${r},${la},${ln})["tourism"~"^(attraction|museum|viewpoint|theme_park|gallery)$"]["name"];`,
        `nwr(around:${r},${la},${ln})["tourism"~"^(hotel|resort|guest_house|hostel)$"]["name"];`,
        ');',
        'out center 40;'
    ].join('');
}

export async function fetchDestinationPlacesOverpass(
    destination: string,
    opts: OsmServiceOptions = {}
): Promise<OsmDestinationResult> {
    const lang = opts.lang || 'vi';
    const days = Math.max(1, opts.days || 4);
    const nights = Math.max(1, opts.nights || Math.max(1, days - 1));
    const rooms = Math.max(1, opts.rooms || 1);
    const radius = opts.radiusMeters ?? 5000;
    const nowFn = opts.nowFn || (() => Date.now());
    const fallbackResult = (center: { lat: number; lng: number } | null): OsmDestinationResult => ({
        ok: false,
        source: 'fallback',
        center,
        places: opts.fallbackPlaces || [],
        hotels: opts.fallbackHotels || [],
        osmTagsByHotelId: {},
        osmTagsByPlaceId: {}
    });

    const isOfflineOrSaver = isOfflineOrDataSaverMode();
    const geo = await geocodeDestinationWithNominatim(destination, opts);
    const center = geo ? { lat: geo.lat, lng: geo.lng } : (opts.fallbackCenter || null);
    if (!center) return fallbackResult(null);

    const cacheKey = `${destination.trim().toLowerCase()}|${center.lat.toFixed(3)},${center.lng.toFixed(3)}|${radius}|${lang}`;
    const cached = readCache<NormalizedOsmDestination>(
        OVERPASS_CACHE_KEY,
        cacheKey,
        nowFn()
    );
    if (cached) {
        return {
            ok: true,
            source: 'cache',
            center,
            ...cached,
            osmTagsByPlaceId: cached.osmTagsByPlaceId || {}
        };
    }
    if (isOfflineOrSaver) return fallbackResult(center);

    const query = buildDestinationOverpassQuery(center.lat, center.lng, radius);
    const doFetch = opts.fetchFn || ((input: string, init?: RequestInit) => fetch(input, init));

    for (const endpoint of OVERPASS_MIRRORS) {
        if (opts.signal?.aborted) break;
        try {
            const res = await fetchWithFailFastTimeout(
                endpoint,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
                    body: `data=${encodeURIComponent(query)}`,
                    signal: opts.signal
                },
                FAIL_FAST_TIMEOUT_MS,
                doFetch
            );
            if (!res.ok) continue;
            const data = (await res.json()) as { elements?: RawOverpassElement[] };
            if (!data || !Array.isArray(data.elements) || data.elements.length === 0) continue;
            const normalized = normalizeOsmDestinationElements(data.elements, destination, days, nights, rooms, lang);
            if (normalized.places.length > 0 || normalized.hotels.length > 0) {
                writeCache(OVERPASS_CACHE_KEY, cacheKey, normalized, nowFn());
                return { ok: true, source: 'overpass', center, ...normalized };
            }
        } catch {
            // Try fallback mirror.
        }
    }
    return fallbackResult(center);
}
