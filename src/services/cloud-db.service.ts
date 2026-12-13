import type { TripPlan } from '../core';

export interface FirebaseConfig {
    databaseUrl: string;
    authToken: string;
    lastSyncedAt?: string;
}

const FIREBASE_CFG_KEY = 'tp_firebase_cfg_v1';

function normalizeFirebaseUrl(raw: string): string {
    const trimmed = String(raw || '').trim();
    if (!trimmed) return '';
    if (!/^https?:\/\//i.test(trimmed)) return '';
    if (/\.json(\?|$)/i.test(trimmed)) return trimmed;
    const clean = trimmed.replace(/\/+$/, '');
    return `${clean}/trips.json`;
}

export function loadCloudDbConfig(): FirebaseConfig {
    if (typeof localStorage === 'undefined') return { databaseUrl: '', authToken: '' };
    try {
        const raw = localStorage.getItem(FIREBASE_CFG_KEY);
        if (!raw) return { databaseUrl: '', authToken: '' };
        const parsed = JSON.parse(raw) as Partial<FirebaseConfig & { endpointUrl?: string }>;
        return {
            databaseUrl: String(parsed.databaseUrl || parsed.endpointUrl || '').trim(),
            authToken: String(parsed.authToken || '').trim(),
            lastSyncedAt: parsed.lastSyncedAt || ''
        };
    } catch {
        return { databaseUrl: '', authToken: '' };
    }
}

export function saveCloudDbConfig(cfg: Partial<FirebaseConfig>): FirebaseConfig {
    const prev = loadCloudDbConfig();
    const next: FirebaseConfig = {
        databaseUrl: cfg.databaseUrl !== undefined ? String(cfg.databaseUrl).trim() : prev.databaseUrl,
        authToken: cfg.authToken !== undefined ? String(cfg.authToken).trim() : prev.authToken,
        lastSyncedAt: cfg.lastSyncedAt !== undefined ? cfg.lastSyncedAt : prev.lastSyncedAt
    };
    if (typeof localStorage !== 'undefined') {
        try {
            localStorage.setItem(FIREBASE_CFG_KEY, JSON.stringify(next));
        } catch {

        }
    }
    return next;
}

export function isCloudDbConfigured(cfg: FirebaseConfig = loadCloudDbConfig()): boolean {
    return Boolean(normalizeFirebaseUrl(cfg.databaseUrl));
}

function buildFirebaseRequestUrl(cfg: FirebaseConfig): string {
    const base = normalizeFirebaseUrl(cfg.databaseUrl);
    if (!base) return '';
    if (!cfg.authToken || base.includes('auth=')) return base;
    const sep = base.includes('?') ? '&' : '?';
    return `${base}${sep}auth=${encodeURIComponent(cfg.authToken)}`;
}

export async function pushTripsToCloud(trips: TripPlan[], cfg: FirebaseConfig = loadCloudDbConfig()): Promise<boolean> {
    if (!isCloudDbConfigured(cfg) || typeof fetch !== 'function') return false;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
    try {
        const res = await fetch(buildFirebaseRequestUrl(cfg), {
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
        const res = await fetch(buildFirebaseRequestUrl(cfg), { method: 'GET' });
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
