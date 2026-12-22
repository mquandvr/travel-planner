import { FAIL_FAST_TIMEOUT_MS } from '../../core';

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface MirrorFallbackOptions {
    signal?: AbortSignal;
    timeoutMs?: number;
}

export async function withAbortTimeout<T>(
    timeoutMs: number,
    externalSignal: AbortSignal | undefined,
    fn: (signal?: AbortSignal) => Promise<T>
): Promise<T> {
    if (typeof AbortController === 'undefined') {
        return fn(undefined);
    }
    if (externalSignal?.aborted) {
        throw new Error('ABORTED');
    }
    const ctrl = new AbortController();
    const handleExternalAbort = () => ctrl.abort();
    externalSignal?.addEventListener('abort', handleExternalAbort, { once: true });
    const timer = setTimeout(() => ctrl.abort(), Math.max(100, timeoutMs));
    try {
        return await fn(ctrl.signal);
    } finally {
        clearTimeout(timer);
        externalSignal?.removeEventListener('abort', handleExternalAbort);
    }
}

export async function fetchWithTimeout(
    url: string,
    init: RequestInit = {},
    timeoutMs = FAIL_FAST_TIMEOUT_MS,
    fetchFn: FetchLike = (input, reqInit) => fetch(input, reqInit)
): Promise<Response> {
    const external = init.signal ?? undefined;
    return withAbortTimeout(timeoutMs, external, signal =>
        fetchFn(url, signal ? { ...init, signal } : init)
    );
}

export async function fetchWithMirrorFallback<T>(
    urls: readonly string[],
    attempt: (url: string, signal?: AbortSignal) => Promise<T | null>,
    opts: MirrorFallbackOptions = {}
): Promise<T | null> {
    const { signal, timeoutMs } = opts;
    for (const url of urls) {
        if (signal?.aborted) return null;
        try {
            const result = typeof timeoutMs === 'number' && timeoutMs > 0
                ? await withAbortTimeout(timeoutMs, signal, s => attempt(url, s))
                : await attempt(url, signal);
            if (result !== null) return result;
        } catch {
            // Rotate to the next mirror on timeout, network, or HTTP error.
        }
    }
    return null;
}
