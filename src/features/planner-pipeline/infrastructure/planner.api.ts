import { fetchWithTimeout } from '../../../common';
import type { TripPlan, TripRequest } from '../../../core';

export interface ServerHealth {
    ok: boolean;
    mode: 'live' | 'demo';
    freeApis?: string[];
    notebookBridgeConfigured: boolean;
}

export async function fetchServerHealth(): Promise<ServerHealth> {
    const res = await fetchWithTimeout('/api/health', {}, 5000);
    if (!res.ok) throw new Error('HEALTH_FAILED');
    return res.json() as Promise<ServerHealth>;
}

export interface ScrapeTripResponse {
    ok: boolean;
    code?: string;
    error?: string;
    plan: TripPlan | null;
    report?: {
        totalMs: number;
        stages: {
            flights: { ok: boolean; count: number; ms: number; error?: string };
            hotels: { ok: boolean; count: number; imageCount: number; ms: number; error?: string };
            food: { ok: boolean; count: number; ms: number; error?: string };
            attractions: { ok: boolean; count: number; ms: number; error?: string };
            images: { ok: boolean; count: number; ms: number };
        };
    } | null;
}

export async function scrapeTripApi(input: TripRequest): Promise<ScrapeTripResponse> {
    const res = await fetchWithTimeout('/api/scrape/trip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input)
    }, 18000);
    const data = await res.json().catch(() => ({ ok: false, error: `HTTP_${res.status}`, plan: null })) as ScrapeTripResponse;
    if (!res.ok || !data?.ok || !data.plan) {
        throw new Error(data?.error || `SCRAPE_HTTP_${res.status}`);
    }
    return data;
}
