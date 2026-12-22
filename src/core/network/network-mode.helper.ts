export const FAIL_FAST_TIMEOUT_MS = 5000;

const DATA_SAVER_KEY = 'tp_data_saver_v1';

export type NetworkModeReason = 'offline' | 'manual' | 'slow' | 'online';

interface NetworkInfoLike {
    saveData?: boolean;
    effectiveType?: string;
    addEventListener?: (type: string, listener: () => void) => void;
}

function getConnection(): NetworkInfoLike | null {
    if (typeof navigator === 'undefined') return null;
    const nav = navigator as Navigator & { connection?: NetworkInfoLike };
    return nav.connection || null;
}

export function isSlowConnection(): boolean {
    const conn = getConnection();
    if (!conn) return false;
    if (conn.saveData) return true;
    return conn.effectiveType === 'slow-2g' || conn.effectiveType === '2g' || conn.effectiveType === '3g';
}

export function getDataSaverPref(storage: Storage | null = typeof localStorage !== 'undefined' ? localStorage : null): boolean {
    if (!storage) return false;
    try {
        return storage.getItem(DATA_SAVER_KEY) === '1';
    } catch {
        return false;
    }
}

export function setDataSaverPref(isEnabled: boolean, storage: Storage | null = typeof localStorage !== 'undefined' ? localStorage : null): void {
    if (!storage) return;
    try {
        if (isEnabled) storage.setItem(DATA_SAVER_KEY, '1');
        else storage.removeItem(DATA_SAVER_KEY);
    } catch {
        // Ignore storage quota errors.
    }
}

export function getNetworkModeReason(): NetworkModeReason {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'offline';
    if (getDataSaverPref()) return 'manual';
    if (isSlowConnection()) return 'slow';
    return 'online';
}

export function isOfflineOrDataSaverMode(): boolean {
    return getNetworkModeReason() !== 'online';
}

export function onNetworkConditionChange(handleNetworkChange: () => void): () => void {
    const conn = getConnection();
    if (!conn?.addEventListener) return () => {};
    conn.addEventListener('change', handleNetworkChange);
    return () => {};
}

export async function fetchWithFailFastTimeout(
    input: string,
    init: RequestInit = {},
    timeoutMs = FAIL_FAST_TIMEOUT_MS,
    fetchFn: (u: string, i?: RequestInit) => Promise<Response> = (u, i) => fetch(u, i)
): Promise<Response> {
    if (typeof AbortController === 'undefined') {
        return fetchFn(input, init);
    }
    const ctrl = new AbortController();
    const external = init.signal;
    if (external?.aborted) {
        ctrl.abort();
        throw new Error('ABORTED');
    }
    const handleExternalAbort = () => ctrl.abort();
    external?.addEventListener('abort', handleExternalAbort, { once: true });
    const timer = setTimeout(() => ctrl.abort(), Math.max(100, timeoutMs));
    try {
        return await fetchFn(input, { ...init, signal: ctrl.signal });
    } finally {
        clearTimeout(timer);
        external?.removeEventListener('abort', handleExternalAbort);
    }
}
