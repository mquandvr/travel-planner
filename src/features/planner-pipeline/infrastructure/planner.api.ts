import type { ResearchResult, TripPlan, TripRequest } from '../../../core';

export interface ServerHealth {
    ok: boolean;
    mode: 'live' | 'demo';
    freeApis?: string[];
    notebookBridgeConfigured: boolean;
}

async function fetchWithTimeout(url: string, init: RequestInit = {}, timeoutMs = 12000): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        return await fetch(url, { ...init, signal: controller.signal });
    } finally {
        clearTimeout(timer);
    }
}

export async function fetchServerHealth(): Promise<ServerHealth> {
    const res = await fetchWithTimeout('/api/health', {}, 5000);
    if (!res.ok) throw new Error('HEALTH_FAILED');
    return res.json() as Promise<ServerHealth>;
}

export async function collectResearchApi(input: TripRequest): Promise<ResearchResult> {
    const res = await fetchWithTimeout('/api/plan/collect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input)
    }, 15000);
    if (!res.ok) throw new Error('COLLECT_FAILED');
    const data = await res.json() as { research: ResearchResult };
    return data.research;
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

export async function refinePlanApi(input: TripRequest, research: ResearchResult): Promise<TripPlan> {
    const res = await fetchWithTimeout('/api/plan/refine', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ input, research })
    }, 15000);
    if (!res.ok) throw new Error('REFINE_FAILED');
    const data = await res.json() as { plan: TripPlan };
    return data.plan;
}
