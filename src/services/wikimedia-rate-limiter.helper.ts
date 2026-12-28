import { fetchWithFailFastTimeout } from '../core';

const WIKIMEDIA_HOST_RE = /^https?:\/\/([^/]+\.)?(wikipedia|wikidata|wikimedia)\.org\//i;
const MINUTE_WINDOW_MS = 60_000;

export type LimiterFetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface WikimediaLimiterConfig {
    maxConcurrent?: number;
    minSpacingMs?: number;
    maxPerMinute?: number;
    maxRetries?: number;
    baseRetryMs?: number;
    maxRetryMs?: number;
    jitterMs?: number;
    nowFn?: () => number;
    sleepFn?: (ms: number, signal?: AbortSignal) => Promise<void>;
}

export interface WikimediaLimiterStats {
    activeCount: number;
    queueLength: number;
    recentWindowCount: number;
    cooldownUntil: number;
    totalRequests: number;
    retried429Count: number;
    dedupedCount: number;
}

const DEFAULT_CONFIG: Required<Omit<WikimediaLimiterConfig, 'nowFn' | 'sleepFn'>> = {
    maxConcurrent: 3,
    minSpacingMs: typeof window !== 'undefined' ? 220 : 0,
    maxPerMinute: 140,
    maxRetries: 2,
    baseRetryMs: 5000,
    maxRetryMs: 30000,
    jitterMs: 600
};

let cfg: Required<Omit<WikimediaLimiterConfig, 'nowFn' | 'sleepFn'>> = { ...DEFAULT_CONFIG };
let nowFn: () => number = () => Date.now();
let sleepFn: (ms: number, signal?: AbortSignal) => Promise<void> = defaultSleep;

let activeCount = 0;
let lastDispatchAt = 0;
let cooldownUntil = 0;
let totalRequests = 0;
let retried429Count = 0;
let dedupedCount = 0;
let limiterEpoch = 0;
let pumpAbortCtrl: AbortController | null = null;
const requestTimestamps: number[] = [];
const waitQueue: Array<() => void> = [];
const inFlightUrls = new Map<string, Promise<Response>>();
let isPumping = false;

function defaultSleep(ms: number, signal?: AbortSignal): Promise<void> {
    if (ms <= 0 || signal?.aborted) return Promise.resolve();
    return new Promise(resolve => {
        const onAbort = () => {
            clearTimeout(timer);
            resolve();
        };
        const timer = setTimeout(() => {
            signal?.removeEventListener('abort', onAbort);
            resolve();
        }, ms);
        signal?.addEventListener('abort', onAbort, { once: true });
    });
}

export function isWikimediaUrl(url: string): boolean {
    return WIKIMEDIA_HOST_RE.test(String(url || '').trim());
}

export function configureWikimediaRateLimiter(overrides: WikimediaLimiterConfig): void {
    if (typeof overrides.maxConcurrent === 'number') cfg.maxConcurrent = Math.max(1, Math.min(3, overrides.maxConcurrent));
    if (typeof overrides.minSpacingMs === 'number') cfg.minSpacingMs = Math.max(0, overrides.minSpacingMs);
    if (typeof overrides.maxPerMinute === 'number') cfg.maxPerMinute = Math.max(1, overrides.maxPerMinute);
    if (typeof overrides.maxRetries === 'number') cfg.maxRetries = Math.max(0, overrides.maxRetries);
    if (typeof overrides.baseRetryMs === 'number') cfg.baseRetryMs = Math.max(0, overrides.baseRetryMs);
    if (typeof overrides.maxRetryMs === 'number') cfg.maxRetryMs = Math.max(0, overrides.maxRetryMs);
    if (typeof overrides.jitterMs === 'number') cfg.jitterMs = Math.max(0, overrides.jitterMs);
    if (overrides.nowFn) nowFn = overrides.nowFn;
    if (overrides.sleepFn) sleepFn = overrides.sleepFn;
}

export function resetWikimediaRateLimiter(): void {
    limiterEpoch++;
    pumpAbortCtrl?.abort();
    pumpAbortCtrl = null;
    cfg = {
        ...DEFAULT_CONFIG,
        minSpacingMs: typeof window !== 'undefined' ? 220 : 0
    };
    nowFn = () => Date.now();
    sleepFn = defaultSleep;
    activeCount = 0;
    lastDispatchAt = 0;
    cooldownUntil = 0;
    totalRequests = 0;
    retried429Count = 0;
    dedupedCount = 0;
    requestTimestamps.length = 0;
    waitQueue.length = 0;
    inFlightUrls.clear();
    isPumping = false;
}

export function getWikimediaLimiterStats(): WikimediaLimiterStats {
    pruneWindow(nowFn());
    return {
        activeCount,
        queueLength: waitQueue.length,
        recentWindowCount: requestTimestamps.length,
        cooldownUntil,
        totalRequests,
        retried429Count,
        dedupedCount
    };
}

function pruneWindow(now: number): void {
    while (requestTimestamps.length > 0 && now - requestTimestamps[0] >= MINUTE_WINDOW_MS) {
        requestTimestamps.shift();
    }
}

function computeDispatchDelayMs(now: number): number {
    pruneWindow(now);
    let waitMs = 0;
    if (cooldownUntil > now) {
        waitMs = Math.max(waitMs, cooldownUntil - now);
    }
    if (cfg.minSpacingMs > 0 && lastDispatchAt > 0) {
        const nextAllowed = lastDispatchAt + cfg.minSpacingMs;
        if (nextAllowed > now) waitMs = Math.max(waitMs, nextAllowed - now);
    }
    if (requestTimestamps.length >= cfg.maxPerMinute) {
        const windowReady = requestTimestamps[0] + MINUTE_WINDOW_MS + 50;
        if (windowReady > now) waitMs = Math.max(waitMs, windowReady - now);
    }
    return waitMs;
}

function pumpQueue(): void {
    if (isPumping) return;
    isPumping = true;
    const epoch = limiterEpoch;
    const step = () => {
        if (epoch !== limiterEpoch) {
            isPumping = false;
            return;
        }
        if (waitQueue.length === 0 || activeCount >= cfg.maxConcurrent) {
            isPumping = false;
            return;
        }
        const now = nowFn();
        const delayMs = computeDispatchDelayMs(now);
        if (delayMs > 0) {
            const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
            pumpAbortCtrl = ctrl;
            void sleepFn(delayMs, ctrl?.signal).then(() => {
                if (pumpAbortCtrl === ctrl) pumpAbortCtrl = null;
                if (epoch !== limiterEpoch) return;
                isPumping = false;
                pumpQueue();
            });
            return;
        }
        const grant = waitQueue.shift()!;
        activeCount++;
        lastDispatchAt = now;
        requestTimestamps.push(now);
        totalRequests++;
        grant();
        if (waitQueue.length > 0 && activeCount < cfg.maxConcurrent) {
            step();
        } else {
            isPumping = false;
        }
    };
    step();
}

function acquireSlot(signal?: AbortSignal): Promise<boolean> {
    if (signal?.aborted) return Promise.resolve(false);
    return new Promise(resolve => {
        const grant = () => {
            if (signal?.aborted) {
                releaseSlot();
                resolve(false);
                return;
            }
            resolve(true);
        };
        waitQueue.push(grant);
        pumpQueue();
    });
}

function releaseSlot(): void {
    activeCount = Math.max(0, activeCount - 1);
    pumpQueue();
}

function parseRetryAfterMs(res: Response, attempt: number): number {
    const rawHeader = res.headers?.get?.('retry-after') || res.headers?.get?.('Retry-After') || '';
    const trimmed = String(rawHeader).trim();
    if (trimmed) {
        const asSec = Number(trimmed);
        if (Number.isFinite(asSec) && asSec >= 0) {
            return Math.min(cfg.maxRetryMs, Math.round(asSec * 1000));
        }
        const asDate = Date.parse(trimmed);
        if (Number.isFinite(asDate)) {
            return Math.min(cfg.maxRetryMs, Math.max(0, asDate - nowFn()));
        }
    }
    const exp = Math.min(cfg.maxRetryMs, cfg.baseRetryMs * (2 ** attempt));
    const jitter = cfg.jitterMs > 0 ? Math.floor(Math.random() * cfg.jitterMs) : 0;
    return Math.min(cfg.maxRetryMs, exp + jitter);
}

async function runThrottledWithRetry(
    url: string,
    init: RequestInit | undefined,
    timeoutMs: number,
    doFetch: LimiterFetchLike
): Promise<Response> {
    let attempt = 0;
    for (;;) {
        const isAcquired = await acquireSlot(init?.signal ?? undefined);
        if (!isAcquired) {
            throw new DOMException('Aborted', 'AbortError');
        }
        let res: Response;
        try {
            res = await fetchWithFailFastTimeout(url, init, timeoutMs, doFetch);
        } finally {
            releaseSlot();
        }
        if (res.status !== 429 || attempt >= cfg.maxRetries || init?.signal?.aborted) {
            return res;
        }
        retried429Count++;
        const waitMs = parseRetryAfterMs(res, attempt);
        attempt++;
        cooldownUntil = Math.max(cooldownUntil, nowFn() + waitMs);
        await sleepFn(waitMs, init?.signal ?? undefined);
    }
}

export async function fetchWikimediaThrottled(
    url: string,
    init: RequestInit | undefined,
    timeoutMs: number,
    doFetch: LimiterFetchLike
): Promise<Response> {
    if (!isWikimediaUrl(url)) {
        return fetchWithFailFastTimeout(url, init, timeoutMs, doFetch);
    }
    const method = String(init?.method || 'GET').toUpperCase();
    const canDedup = method === 'GET' && !init?.signal;
    if (canDedup) {
        const existing = inFlightUrls.get(url);
        if (existing) {
            dedupedCount++;
            const sharedRes = await existing;
            return typeof sharedRes.clone === 'function' ? sharedRes.clone() : sharedRes;
        }
    }
    const work = runThrottledWithRetry(url, init, timeoutMs, doFetch);
    if (!canDedup) return work;
    inFlightUrls.set(url, work);
    try {
        const res = await work;
        return typeof res.clone === 'function' ? res.clone() : res;
    } finally {
        inFlightUrls.delete(url);
    }
}
