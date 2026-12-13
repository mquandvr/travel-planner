import type { TripPlan } from '../core';

export interface CloudDbConfig {
    endpointUrl: string;
    authToken: string;
}

const CLOUD_CFG_KEY = 'tp_cloud_db_cfg_v1';

export function loadCloudDbConfig(): CloudDbConfig {
    if (typeof localStorage === 'undefined') return { endpointUrl: '', authToken: '' };
    try {
        const raw = localStorage.getItem(CLOUD_CFG_KEY);
        if (!raw) return { endpointUrl: '', authToken: '' };
        const parsed = JSON.parse(raw) as Partial<CloudDbConfig>;
        return {
            endpointUrl: String(parsed.endpointUrl || '').trim(),
            authToken: String(parsed.authToken || '').trim()
        };
    } catch {
        return { endpointUrl: '', authToken: '' };
    }
}

export function saveCloudDbConfig(cfg: CloudDbConfig): void {
    if (typeof localStorage === 'undefined') return;
    try {
        localStorage.setItem(CLOUD_CFG_KEY, JSON.stringify({
            endpointUrl: String(cfg.endpointUrl || '').trim(),
            authToken: String(cfg.authToken || '').trim()
        }));
    } catch {

    }
}

export function isCloudDbConfigured(cfg: CloudDbConfig = loadCloudDbConfig()): boolean {
    return /^https?:\/\/.+/i.test(cfg.endpointUrl);
}

function buildRequestUrl(cfg: CloudDbConfig): string {
    const base = cfg.endpointUrl.trim();
    if (!cfg.authToken) return base;
    if (/firebaseio\.com|firebasedatabase\.app/i.test(base) && !base.includes('auth=')) {
        const sep = base.includes('?') ? '&' : '?';
        return `${base}${sep}auth=${encodeURIComponent(cfg.authToken)}`;
    }
    return base;
}

function buildHeaders(cfg: CloudDbConfig): Record<string, string> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (cfg.authToken && !/firebaseio\.com|firebasedatabase\.app/i.test(cfg.endpointUrl)) {
        headers.Authorization = `Bearer ${cfg.authToken}`;
    }
    return headers;
}

export async function pushTripsToCloud(trips: TripPlan[], cfg: CloudDbConfig = loadCloudDbConfig()): Promise<boolean> {
    if (!isCloudDbConfigured(cfg) || typeof fetch !== 'function') return false;
    try {
        const res = await fetch(buildRequestUrl(cfg), {
            method: 'PUT',
            headers: buildHeaders(cfg),
            body: JSON.stringify({
                updatedAt: new Date().toISOString(),
                trips
            })
        });
        return res.ok;
    } catch {
        return false;
    }
}

export async function pullTripsFromCloud(cfg: CloudDbConfig = loadCloudDbConfig()): Promise<TripPlan[] | null> {
    if (!isCloudDbConfigured(cfg) || typeof fetch !== 'function') return null;
    try {
        const res = await fetch(buildRequestUrl(cfg), {
            method: 'GET',
            headers: buildHeaders(cfg)
        });
        if (!res.ok) return null;
        const data = await res.json() as unknown;
        if (Array.isArray(data)) return data as TripPlan[];
        if (data && typeof data === 'object') {
            const obj = data as { trips?: unknown };
            if (Array.isArray(obj.trips)) return obj.trips as TripPlan[];
            return Object.values(data as Record<string, TripPlan>).filter(v => v && typeof v === 'object' && 'id' in v);
        }
        return [];
    } catch {
        return null;
    }
}
