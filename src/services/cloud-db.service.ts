import type { TripPlan } from '../core';

export interface FirebaseConfig {
    databaseUrl: string;
    lastSyncedAt?: string;
    usingDefault?: boolean;
    disabled?: boolean;
}

export interface CloudPullResult {
    trips: TripPlan[];
    tombstones: Record<string, string>;
}

const FIREBASE_CFG_KEY = 'tp_firebase_cfg_v1';
const DEFAULT_CLOUD_PROXY_URL = 'https://du-hi-cloud-proxy.mquandvr.workers.dev';
const BUILD_CLOUD_PROXY_URL = typeof __TP_CLOUD_PROXY_URL__ !== 'undefined' && String(__TP_CLOUD_PROXY_URL__ || '').trim()
    ? String(__TP_CLOUD_PROXY_URL__).trim()
    : DEFAULT_CLOUD_PROXY_URL;
const BUILD_CLOUD_SYNC_KEY = typeof __TP_CLOUD_SYNC_KEY__ !== 'undefined'
    ? String(__TP_CLOUD_SYNC_KEY__ || '').trim()
    : '';

function buildCloudHeaders(url: string, extra: Record<string, string> = {}): Record<string, string> {
    const headers: Record<string, string> = { ...extra };
    if (BUILD_CLOUD_SYNC_KEY && !isDirectFirebaseUrl(url)) {
        headers['X-Sync-Key'] = BUILD_CLOUD_SYNC_KEY;
    }
    return headers;
}

function isDirectFirebaseUrl(url: string): boolean {
    return /firebaseio\.com|firebasedatabase\.app|\.json(\?|$)/i.test(url);
}

function normalizeCloudEndpoint(raw: string): string {
    const trimmed = String(raw || '').trim();
    if (!trimmed) return '';
    if (!/^https?:\/\//i.test(trimmed)) return '';
    if (isDirectFirebaseUrl(trimmed)) {
        if (/\.json(\?|$)/i.test(trimmed)) return trimmed;
        return `${trimmed.replace(/\/+$/, '')}/trips.json`;
    }
    const clean = trimmed.replace(/\/+$/, '');
    return /\/trips$/i.test(clean) ? clean : `${clean}/trips`;
}

function isValidCloudTrip(raw: unknown): raw is TripPlan {
    if (!raw || typeof raw !== 'object') return false;
    const obj = raw as Record<string, unknown>;
    const req = obj.request as Record<string, unknown> | undefined;
    return typeof obj.id === 'string'
        && obj.id.trim().length > 0
        && typeof obj.headline === 'string'
        && Boolean(req && typeof req.destination === 'string')
        && Array.isArray(obj.itinerary);
}

function extractTripsList(raw: unknown): TripPlan[] {
    let list: unknown[] = [];
    if (Array.isArray(raw)) {
        list = raw;
    } else if (raw && typeof raw === 'object') {
        const obj = raw as Record<string, unknown>;
        if (Array.isArray(obj.trips)) {
            list = obj.trips;
        } else if (obj.trips && typeof obj.trips === 'object') {
            list = Object.values(obj.trips as Record<string, unknown>);
        } else {
            list = Object.values(obj);
        }
    }
    return list.filter(isValidCloudTrip).map(item => ({
        ...item,
        flights: Array.isArray(item.flights) ? item.flights : [],
        hotels: Array.isArray(item.hotels) ? item.hotels : [],
        places: Array.isArray(item.places) ? item.places : [],
        checklist: Array.isArray(item.checklist) ? item.checklist : [],
        sources: Array.isArray(item.sources) ? item.sources : []
    }));
}

function extractTombstones(raw: unknown): Record<string, string> {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const obj = raw as { tombstones?: unknown };
    if (!obj.tombstones || typeof obj.tombstones !== 'object' || Array.isArray(obj.tombstones)) return {};
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(obj.tombstones as Record<string, unknown>)) {
        if (typeof k === 'string' && typeof v === 'string' && k.trim() && v.trim()) {
            out[k] = v;
        }
    }
    return out;
}

export function loadCloudDbConfig(): FirebaseConfig {
    if (typeof localStorage === 'undefined') {
        return {
            databaseUrl: BUILD_CLOUD_PROXY_URL,
            usingDefault: true,
            disabled: false
        };
    }
    try {
        const raw = localStorage.getItem(FIREBASE_CFG_KEY);
        if (!raw) {
            return {
                databaseUrl: BUILD_CLOUD_PROXY_URL,
                usingDefault: true,
                disabled: false
            };
        }
        const parsed = JSON.parse(raw) as Partial<FirebaseConfig & { endpointUrl?: string }>;
        const manualUrl = String(parsed.databaseUrl || parsed.endpointUrl || '').trim();
        const isDefault = !manualUrl || manualUrl === BUILD_CLOUD_PROXY_URL;
        return {
            databaseUrl: isDefault ? BUILD_CLOUD_PROXY_URL : manualUrl,
            lastSyncedAt: parsed.lastSyncedAt || '',
            usingDefault: isDefault,
            disabled: Boolean(parsed.disabled)
        };
    } catch {
        return {
            databaseUrl: BUILD_CLOUD_PROXY_URL,
            usingDefault: true,
            disabled: false
        };
    }
}

export function saveCloudDbConfig(cfg: Partial<FirebaseConfig>): FirebaseConfig {
    const prev = loadCloudDbConfig();
    const rawNextUrl = cfg.databaseUrl !== undefined
        ? String(cfg.databaseUrl).trim()
        : (prev.usingDefault ? '' : prev.databaseUrl);
    const storedUrl = rawNextUrl === BUILD_CLOUD_PROXY_URL ? '' : rawNextUrl;
    const nextDisabled = cfg.disabled !== undefined ? Boolean(cfg.disabled) : Boolean(prev.disabled);
    const next: FirebaseConfig = {
        databaseUrl: storedUrl,
        lastSyncedAt: cfg.lastSyncedAt !== undefined ? cfg.lastSyncedAt : prev.lastSyncedAt,
        disabled: nextDisabled
    };
    if (typeof localStorage !== 'undefined') {
        try {
            localStorage.setItem(FIREBASE_CFG_KEY, JSON.stringify(next));
        } catch {

        }
    }
    return {
        ...next,
        databaseUrl: storedUrl || BUILD_CLOUD_PROXY_URL,
        usingDefault: !storedUrl
    };
}

export function isCloudDbConfigured(cfg: FirebaseConfig = loadCloudDbConfig()): boolean {
    if (cfg.disabled) return false;
    return Boolean(normalizeCloudEndpoint(cfg.databaseUrl));
}

let _syncChain: Promise<unknown> = Promise.resolve();

function enqueueSync<T>(fn: () => Promise<T>): Promise<T> {
    const run = _syncChain.then(fn, fn);
    _syncChain = run.catch(() => undefined);
    return run;
}

export type CloudPushPayloadSource =
    | TripPlan[]
    | (() => { trips: TripPlan[]; tombstones: Record<string, string> });

export async function pushTripsToCloud(
    tripsOrGetter: CloudPushPayloadSource,
    tombstones: Record<string, string> = {},
    cfg: FirebaseConfig = loadCloudDbConfig()
): Promise<boolean> {
    if (!isCloudDbConfigured(cfg) || typeof fetch !== 'function') return false;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
    return enqueueSync(async () => {
        try {
            const payload = typeof tripsOrGetter === 'function'
                ? tripsOrGetter()
                : { trips: tripsOrGetter, tombstones };
            const url = normalizeCloudEndpoint(cfg.databaseUrl);
            const res = await fetch(url, {
                method: 'PUT',
                keepalive: true,
                headers: buildCloudHeaders(url, { 'Content-Type': 'application/json' }),
                body: JSON.stringify({
                    updatedAt: new Date().toISOString(),
                    trips: payload.trips,
                    tombstones: payload.tombstones
                })
            });
            if (res.ok) {
                saveCloudDbConfig({ lastSyncedAt: new Date().toISOString() });
            }
            return res.ok;
        } catch {
            return false;
        }
    });
}

export async function pullTripsFromCloud(cfg: FirebaseConfig = loadCloudDbConfig()): Promise<CloudPullResult | null> {
    if (!isCloudDbConfigured(cfg) || typeof fetch !== 'function') return null;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;
    return enqueueSync(async () => {
        try {
            const url = normalizeCloudEndpoint(cfg.databaseUrl);
            const res = await fetch(url, { method: 'GET', headers: buildCloudHeaders(url) });
            if (!res.ok) return null;
            const data = await res.json() as unknown;
            saveCloudDbConfig({ lastSyncedAt: new Date().toISOString() });
            if (!data) return { trips: [], tombstones: {} };
            return {
                trips: extractTripsList(data),
                tombstones: extractTombstones(data)
            };
        } catch {
            return null;
        }
    });
}
