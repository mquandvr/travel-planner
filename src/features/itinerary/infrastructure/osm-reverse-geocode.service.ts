import {
    FAIL_FAST_TIMEOUT_MS,
    fetchWithFailFastTimeout,
    formatNominatimReverseAddress,
    isOfflineOrDataSaverMode,
    type FormattedOsmAddress,
    type LangCode
} from '../../../core';
import { acquireNominatimSlot } from './osm-destination.service';

export const NOMINATIM_REVERSE_ENDPOINT = 'https://nominatim.openstreetmap.org/reverse';
const REVERSE_CACHE_KEY = 'tp_osm_reverse_cache_v1';
const REVERSE_CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const REVERSE_CACHE_MAX_ENTRIES = 200;

export interface ReverseGeocodeResult extends FormattedOsmAddress {
    isCached: boolean;
}

export interface ReverseGeocodeOptions {
    destination?: string;
    lang?: LangCode;
    signal?: AbortSignal;
    fetchFn?: (input: string, init?: RequestInit) => Promise<Response>;
    nowFn?: () => number;
}

interface ReverseCacheEntry {
    ts: number;
    value: FormattedOsmAddress;
}

const memCache = new Map<string, ReverseCacheEntry>();
const inFlight = new Map<string, Promise<ReverseGeocodeResult | null>>();

function makeCoordKey(lat: number, lng: number, lang: LangCode): string {
    return `${lat.toFixed(5)},${lng.toFixed(5)}|${lang}`;
}

function readReverseCache(key: string, now: number): FormattedOsmAddress | null {
    const memHit = memCache.get(key);
    if (memHit && now - memHit.ts < REVERSE_CACHE_TTL_MS) return memHit.value;
    if (typeof localStorage === 'undefined') return null;
    try {
        const raw = localStorage.getItem(REVERSE_CACHE_KEY);
        if (!raw) return null;
        const bag = JSON.parse(raw) as Record<string, ReverseCacheEntry>;
        const hit = bag[key];
        if (!hit || now - hit.ts >= REVERSE_CACHE_TTL_MS) return null;
        memCache.set(key, hit);
        return hit.value;
    } catch {
        return null;
    }
}

function writeReverseCache(key: string, value: FormattedOsmAddress, now: number): void {
    const entry: ReverseCacheEntry = { ts: now, value };
    memCache.set(key, entry);
    if (typeof localStorage === 'undefined') return;
    try {
        const raw = localStorage.getItem(REVERSE_CACHE_KEY);
        const bag = raw ? (JSON.parse(raw) as Record<string, ReverseCacheEntry>) : {};
        bag[key] = entry;
        const keys = Object.keys(bag);
        if (keys.length > REVERSE_CACHE_MAX_ENTRIES) {
            keys.sort((a, b) => (bag[a]?.ts || 0) - (bag[b]?.ts || 0));
            for (const old of keys.slice(0, keys.length - REVERSE_CACHE_MAX_ENTRIES)) {
                delete bag[old];
            }
        }
        localStorage.setItem(REVERSE_CACHE_KEY, JSON.stringify(bag));
    } catch {
        // Ignore storage quota errors.
    }
}

export function clearReverseGeocodeCache(): void {
    memCache.clear();
    inFlight.clear();
    if (typeof localStorage !== 'undefined') {
        try {
            localStorage.removeItem(REVERSE_CACHE_KEY);
        } catch {
            // Ignore storage errors.
        }
    }
}

export async function reverseGeocodeCoordinate(
    lat: number,
    lng: number,
    opts: ReverseGeocodeOptions = {}
): Promise<ReverseGeocodeResult | null> {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    const lang: LangCode = opts.lang || 'vi';
    const dest = String(opts.destination || '').trim();
    const nowFn = opts.nowFn || (() => Date.now());
    const key = makeCoordKey(lat, lng, lang);

    const cached = readReverseCache(key, nowFn());
    if (cached) return { ...cached, isCached: true };
    if (isOfflineOrDataSaverMode()) return null;

    const pending = inFlight.get(key);
    if (pending) return pending;

    const task = (async (): Promise<ReverseGeocodeResult | null> => {
        await acquireNominatimSlot(nowFn);
        if (opts.signal?.aborted) return null;

        const doFetch = opts.fetchFn || ((input: string, init?: RequestInit) => fetch(input, init));
        const params = new URLSearchParams({
            format: 'jsonv2',
            lat: lat.toFixed(6),
            lon: lng.toFixed(6),
            addressdetails: '1',
            zoom: '18',
            'accept-language': lang === 'en' ? 'en,vi' : 'vi,en'
        });
        try {
            const res = await fetchWithFailFastTimeout(
                `${NOMINATIM_REVERSE_ENDPOINT}?${params.toString()}`,
                { signal: opts.signal },
                FAIL_FAST_TIMEOUT_MS,
                doFetch
            );
            if (!res.ok) return null;
            const data = (await res.json()) as {
                display_name?: string;
                address?: Record<string, string>;
            };
            if (!data || (!data.address && !data.display_name)) return null;
            const formatted = formatNominatimReverseAddress(data.address, data.display_name, dest);
            if (!formatted.address) return null;
            writeReverseCache(key, formatted, nowFn());
            return { ...formatted, isCached: false };
        } catch {
            return null;
        }
    })();

    inFlight.set(key, task);
    try {
        return await task;
    } finally {
        inFlight.delete(key);
    }
}
