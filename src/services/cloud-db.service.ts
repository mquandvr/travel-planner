import type { TripPlan } from '../core';

export interface FirebaseConfig {
    databaseUrl: string;
    lastSyncedAt?: string;
    usingProxy?: boolean;
}

const FIREBASE_CFG_KEY = 'tp_firebase_cfg_v1';
const BUILD_CLOUD_PROXY_URL = typeof __TP_CLOUD_PROXY_URL__ !== 'undefined'
    ? String(__TP_CLOUD_PROXY_URL__ || '').trim()
    : '';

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

export function loadCloudDbConfig(): FirebaseConfig {
    if (typeof localStorage === 'undefined') {
        return {
            databaseUrl: BUILD_CLOUD_PROXY_URL,
            usingProxy: Boolean(BUILD_CLOUD_PROXY_URL)
        };
    }
    try {
        const raw = localStorage.getItem(FIREBASE_CFG_KEY);
        if (!raw) {
            return {
                databaseUrl: BUILD_CLOUD_PROXY_URL,
                usingProxy: Boolean(BUILD_CLOUD_PROXY_URL)
            };
        }
        const parsed = JSON.parse(raw) as Partial<FirebaseConfig & { endpointUrl?: string }>;
        const manualUrl = String(parsed.databaseUrl || parsed.endpointUrl || '').trim();
        const effectiveUrl = manualUrl || BUILD_CLOUD_PROXY_URL;
        return {
            databaseUrl: effectiveUrl,
            lastSyncedAt: parsed.lastSyncedAt || '',
            usingProxy: !manualUrl && Boolean(BUILD_CLOUD_PROXY_URL)
        };
    } catch {
        return {
            databaseUrl: BUILD_CLOUD_PROXY_URL,
            usingProxy: Boolean(BUILD_CLOUD_PROXY_URL)
        };
    }
}

export function saveCloudDbConfig(cfg: Partial<FirebaseConfig>): FirebaseConfig {
    const prev = loadCloudDbConfig();
    const nextUrl = cfg.databaseUrl !== undefined ? String(cfg.databaseUrl).trim() : (prev.usingProxy ? '' : prev.databaseUrl);
    const next: FirebaseConfig = {
        databaseUrl: nextUrl,
        lastSyncedAt: cfg.lastSyncedAt !== undefined ? cfg.lastSyncedAt : prev.lastSyncedAt
    };
    if (typeof localStorage !== 'undefined') {
        try {
            localStorage.setItem(FIREBASE_CFG_KEY, JSON.stringify(next));
        } catch {

        }
    }
    return {
        ...next,
        databaseUrl: next.databaseUrl || BUILD_CLOUD_PROXY_URL,
        usingProxy: !next.databaseUrl && Boolean(BUILD_CLOUD_PROXY_URL)
    };
}

export function isCloudDbConfigured(cfg: FirebaseConfig = loadCloudDbConfig()): boolean {
    return Boolean(normalizeCloudEndpoint(cfg.databaseUrl));
}

export async function pushTripsToCloud(trips: TripPlan[], cfg: FirebaseConfig = loadCloudDbConfig()): Promise<boolean> {
    if (!isCloudDbConfigured(cfg) || typeof fetch !== 'function') return false;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
    try {
        const url = normalizeCloudEndpoint(cfg.databaseUrl);
        const res = await fetch(url, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                updatedAt: new Date().toISOString(),
                trips
            })
        });
        if (res.ok) {
            saveCloudDbConfig({ lastSyncedAt: new Date().toISOString() });
        }
        return res.ok;
    } catch {
        return false;
    }
}

export async function pullTripsFromCloud(cfg: FirebaseConfig = loadCloudDbConfig()): Promise<TripPlan[] | null> {
    if (!isCloudDbConfigured(cfg) || typeof fetch !== 'function') return null;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;
    try {
        const url = normalizeCloudEndpoint(cfg.databaseUrl);
        const res = await fetch(url, { method: 'GET' });
        if (!res.ok) return null;
        const data = await res.json() as unknown;
        saveCloudDbConfig({ lastSyncedAt: new Date().toISOString() });
        if (!data) return [];
        if (Array.isArray(data)) return data.filter(Boolean) as TripPlan[];
        if (typeof data === 'object') {
            const obj = data as { trips?: unknown };
            if (Array.isArray(obj.trips)) return obj.trips.filter(Boolean) as TripPlan[];
            return Object.values(data as Record<string, TripPlan>).filter(v => v && typeof v === 'object' && 'id' in v);
        }
        return [];
    } catch {
        return null;
    }
}
