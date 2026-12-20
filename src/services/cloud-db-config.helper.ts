import type { TripPlan } from '../core';
import { getActiveFirebaseConfig, getCollectionName, isTestEnvironment } from './firebase-env';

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

const FIREBASE_CFG_KEY_PROD = 'tp_firebase_cfg_v1';
const FIREBASE_CFG_KEY_TEST = 'tp_firebase_cfg_v1_test';
const BUILD_CLOUD_SYNC_KEY = typeof __TP_CLOUD_SYNC_KEY__ !== 'undefined'
    ? String(__TP_CLOUD_SYNC_KEY__ || '').trim()
    : '';

function getActiveCfgStorageKey(): string {
    return isTestEnvironment() ? FIREBASE_CFG_KEY_TEST : FIREBASE_CFG_KEY_PROD;
}

function getDefaultCloudUrl(): string {
    return getActiveFirebaseConfig().databaseUrl;
}

export function isDirectFirebaseUrl(url: string): boolean {
    return /firebaseio\.com|firebasedatabase\.app|\.json(\?|$)/i.test(url);
}

export function buildCloudHeaders(url: string, extra: Record<string, string> = {}): Record<string, string> {
    const headers: Record<string, string> = { ...extra };
    if (BUILD_CLOUD_SYNC_KEY && !isDirectFirebaseUrl(url)) {
        headers['X-Sync-Key'] = BUILD_CLOUD_SYNC_KEY;
    }
    return headers;
}

function encodeSafeTripKey(tripId: string): string {
    return encodeURIComponent(String(tripId || '').replace(/[.#$[\]/]/g, '_'));
}

export function normalizeCloudEndpoint(raw: string, collection: string = getCollectionName('trips')): string {
    const trimmed = String(raw || '').trim();
    if (!trimmed || !/^https?:\/\//i.test(trimmed)) return '';
    if (isDirectFirebaseUrl(trimmed)) {
        if (/\.json(\?|$)/i.test(trimmed)) return trimmed;
        return `${trimmed.replace(/\/+$/, '')}/${collection}.json`;
    }
    const clean = trimmed.replace(/\/+$/, '');
    const suffixRe = new RegExp(`/${collection}$`, 'i');
    return suffixRe.test(clean) ? clean : `${clean}/${collection}`;
}

export function normalizeCloudTripEndpoint(
    raw: string,
    tripId: string,
    collection: string = getCollectionName('trips')
): string {
    const base = normalizeCloudEndpoint(raw, collection);
    if (!base || !tripId.trim()) return '';
    const key = encodeSafeTripKey(tripId.trim());
    if (isDirectFirebaseUrl(base)) {
        return base.replace(/\.json(\?.*)?$/i, `/trips/${key}.json$1`);
    }
    return `${base}/${key}`;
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

export function extractTripsList(raw: unknown): TripPlan[] {
    let list: unknown[] = [];
    if (Array.isArray(raw)) {
        list = raw;
    } else if (raw && typeof raw === 'object') {
        const obj = raw as Record<string, unknown>;
        if (Array.isArray(obj.trips)) list = obj.trips;
        else if (obj.trips && typeof obj.trips === 'object') list = Object.values(obj.trips as Record<string, unknown>);
        else list = Object.values(obj);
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

export function extractTombstones(raw: unknown): Record<string, string> {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const obj = raw as { tombstones?: unknown };
    if (!obj.tombstones || typeof obj.tombstones !== 'object' || Array.isArray(obj.tombstones)) return {};
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(obj.tombstones as Record<string, unknown>)) {
        if (typeof k === 'string' && typeof v === 'string' && k.trim() && v.trim()) out[k] = v;
    }
    return out;
}

export function loadCloudDbConfig(): FirebaseConfig {
    const defaultUrl = getDefaultCloudUrl();
    if (typeof localStorage === 'undefined') {
        return { databaseUrl: defaultUrl, usingDefault: true, disabled: false };
    }
    try {
        const raw = localStorage.getItem(getActiveCfgStorageKey());
        if (!raw) return { databaseUrl: defaultUrl, usingDefault: true, disabled: false };
        const parsed = JSON.parse(raw) as Partial<FirebaseConfig & { endpointUrl?: string }>;
        const manualUrl = String(parsed.databaseUrl || parsed.endpointUrl || '').trim();
        const isDefault = !manualUrl || manualUrl === defaultUrl;
        return {
            databaseUrl: isDefault ? defaultUrl : manualUrl,
            lastSyncedAt: parsed.lastSyncedAt || '',
            usingDefault: isDefault,
            disabled: Boolean(parsed.disabled)
        };
    } catch {
        return { databaseUrl: defaultUrl, usingDefault: true, disabled: false };
    }
}

export function saveCloudDbConfig(cfg: Partial<FirebaseConfig>): FirebaseConfig {
    const defaultUrl = getDefaultCloudUrl();
    const prev = loadCloudDbConfig();
    const rawNextUrl = cfg.databaseUrl !== undefined
        ? String(cfg.databaseUrl).trim()
        : (prev.usingDefault ? '' : prev.databaseUrl);
    const storedUrl = rawNextUrl === defaultUrl ? '' : rawNextUrl;
    const nextDisabled = cfg.disabled !== undefined ? Boolean(cfg.disabled) : Boolean(prev.disabled);
    const next: FirebaseConfig = {
        databaseUrl: storedUrl,
        lastSyncedAt: cfg.lastSyncedAt !== undefined ? cfg.lastSyncedAt : prev.lastSyncedAt,
        disabled: nextDisabled
    };
    if (typeof localStorage !== 'undefined') {
        try {
            localStorage.setItem(getActiveCfgStorageKey(), JSON.stringify(next));
        } catch {
            // Ignore localStorage quota errors.
        }
    }
    return { ...next, databaseUrl: storedUrl || defaultUrl, usingDefault: !storedUrl };
}

export function isCloudDbConfigured(cfg: FirebaseConfig = loadCloudDbConfig()): boolean {
    if (cfg.disabled) return false;
    return Boolean(normalizeCloudEndpoint(cfg.databaseUrl));
}
