import { FAIL_FAST_TIMEOUT_MS, fetchWithFailFastTimeout, isOfflineOrDataSaverMode } from '../core';
import type { TripPlan } from '../core';
import {
    buildStableSyncFingerprint,
    CLOUD_PAYLOAD_CHUNK_THRESHOLD_BYTES,
    CLOUD_PAYLOAD_TARGET_BYTES,
    CLOUD_PAYLOAD_WARN_BYTES,
    deduplicateTripsForCloud,
    fitTripsWithinByteBudget,
    formatBytesKb,
    getUtf8ByteLength,
    packTripsIntoBatches,
    sanitizeTripForCloud,
    trimTombstonesForCloud
} from './cloud-payload.helper';
import { ensureFirebaseInitialized } from './firebase-env';
import {
    buildCloudHeaders,
    encodeSafeTripKey,
    extractTombstones,
    extractTripsList,
    isCloudDbConfigured,
    isDirectFirebaseUrl,
    loadCloudDbConfig,
    normalizeCloudEndpoint,
    normalizeCloudTripEndpoint,
    saveCloudDbConfig
} from './cloud-db-config.helper';
import type { CloudPullResult, FirebaseConfig } from './cloud-db-config.helper';
import { isTelemetryEnabled, logNetApi } from './test-telemetry.service';

export { sanitizeTripForCloud } from './cloud-payload.helper';
export {
    isCloudDbConfigured,
    loadCloudDbConfig,
    normalizeCloudEndpoint,
    normalizeCloudTripEndpoint,
    saveCloudDbConfig
} from './cloud-db-config.helper';
export type { CloudPullResult, FirebaseConfig } from './cloud-db-config.helper';

export type CloudSyncRuntimeStatus = 'idle' | 'ok' | 'error';

export const CLOUD_SYNC_DEBOUNCE_MS = 1600;

let _syncChain: Promise<unknown> = Promise.resolve();
let _cloudSyncStatus: CloudSyncRuntimeStatus = 'idle';
const _lastSyncedHashByEndpoint = new Map<string, string>();

export function getCloudSyncStatus(): CloudSyncRuntimeStatus {
    return _cloudSyncStatus;
}

export function resetCloudSyncDiffCache(): void {
    _lastSyncedHashByEndpoint.clear();
    _cloudSyncStatus = 'idle';
}

function enqueueSync<T>(fn: () => Promise<T>): Promise<T> {
    const run = _syncChain.then(fn, fn);
    _syncChain = run.catch(() => undefined);
    return run;
}

export type CloudPushPayloadSource =
    | TripPlan[]
    | (() => { trips: TripPlan[]; tombstones: Record<string, string> });

function logDiagnostic(op: string, detail: Record<string, unknown>): void {
    if (isTelemetryEnabled() && typeof console.info === 'function') {
        console.info(`[Firebase/CloudDB] ${op}`, detail);
    }
}

function logNetworkError(op: string, url: string, err: unknown, extra: Record<string, unknown> = {}): void {
    const errObj = err as { code?: string; name?: string; stack?: string } | null;
    const code = (typeof errObj?.code === 'string' && errObj.code)
        || (typeof errObj?.name === 'string' && errObj.name)
        || 'NETWORK_ERROR';
    const message = err instanceof Error ? err.message : String(err || 'network_error');
    if (code === 'AbortError' || /abort/i.test(message)) {
        logDiagnostic(`${op}-aborted`, { url, code, message, ...extra });
        return;
    }
    console.warn(`[Firebase/CloudDB] ${code} (${op} ${url}): ${message}`, {
        op,
        url,
        code,
        message,
        ...extra
    });
}

async function putJsonPayload(url: string, body: string, opLabel: string): Promise<Response> {
    const bytes = getUtf8ByteLength(body);
    const timeoutMs = bytes > CLOUD_PAYLOAD_CHUNK_THRESHOLD_BYTES ? 12000 : FAIL_FAST_TIMEOUT_MS;
    if (bytes > CLOUD_PAYLOAD_WARN_BYTES) {
        logDiagnostic('payload-trimmed-warning', { opLabel, bytes, sizeKb: formatBytesKb(bytes) });
    }
    return fetchWithFailFastTimeout(url, {
        method: 'PUT',
        headers: buildCloudHeaders(url, { 'Content-Type': 'application/json' }),
        body
    }, timeoutMs);
}

async function pushPerTripChunked(
    baseUrl: string,
    trips: TripPlan[],
    tombstones: Record<string, string>,
    isDirectRtdb: boolean
): Promise<'ok' | 'unsupported' | 'error'> {
    const batches = packTripsIntoBatches(trips);
    for (const batch of batches) {
        for (const trip of batch) {
            const tripUrl = normalizeCloudTripEndpoint(baseUrl, trip.id);
            const body = JSON.stringify(trip);
            const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
            try {
                const res = await putJsonPayload(tripUrl, body, `push trip ${trip.id}`);
                logNetApi(`cloud-db:trip:${trip.id}`, res.status, (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt);
                if (!res.ok) {
                    if (!isDirectRtdb && (res.status === 404 || res.status === 405)) return 'unsupported';
                    const snippet = await res.text().then(t => t.slice(0, 200)).catch(() => '');
                    console.warn(`[Firebase/CloudDB] HTTP_${res.status} (push ${tripUrl}): ${snippet || res.statusText}`);
                    return 'error';
                }
            } catch (err) {
                logNetworkError('push-trip', tripUrl, err, { tripId: trip.id, bytes: getUtf8ByteLength(body) });
                return 'error';
            }
        }
    }
    const cleanTombstones = trimTombstonesForCloud(tombstones);
    const metaPayload: Record<string, unknown> = { updatedAt: new Date().toISOString(), tombstones: cleanTombstones };
    if (isDirectRtdb) {
        for (const deadId of Object.keys(cleanTombstones)) {
            const safeKey = encodeSafeTripKey(deadId.trim());
            if (safeKey) metaPayload[`trips/${safeKey}`] = null;
        }
    }
    const metaBody = JSON.stringify(metaPayload);
    try {
        const metaRes = await fetchWithFailFastTimeout(baseUrl, {
            method: 'PATCH',
            headers: buildCloudHeaders(baseUrl, { 'Content-Type': 'application/json' }),
            body: metaBody
        }, FAIL_FAST_TIMEOUT_MS);
        if (!metaRes.ok && !isDirectRtdb && (metaRes.status === 404 || metaRes.status === 405)) return 'unsupported';
        return metaRes.ok ? 'ok' : 'error';
    } catch (err) {
        logNetworkError('patch-meta', baseUrl, err, { bytes: getUtf8ByteLength(metaBody) });
        return 'error';
    }
}

export async function pushTripsToCloud(
    tripsOrGetter: CloudPushPayloadSource,
    tombstones: Record<string, string> = {},
    cfg: FirebaseConfig = loadCloudDbConfig(),
    opts: { isForce?: boolean } = {}
): Promise<boolean> {
    if (!isCloudDbConfigured(cfg) || typeof fetch !== 'function') return false;
    if (isOfflineOrDataSaverMode()) return false;
    return enqueueSync(async () => {
        const url = normalizeCloudEndpoint(cfg.databaseUrl);
        try {
            await ensureFirebaseInitialized();
            const rawPayload = typeof tripsOrGetter === 'function'
                ? tripsOrGetter()
                : { trips: tripsOrGetter, tombstones };
            const dedupedRaw = deduplicateTripsForCloud(rawPayload.trips || []);
            const sanitizedTrips = dedupedRaw.map(trip => sanitizeTripForCloud(trip));
            const cleanTombstones = trimTombstonesForCloud(rawPayload.tombstones || {});

            // Diff-check hash: skip redundant network push when sanitized data did not change
            const nextHash = buildStableSyncFingerprint(sanitizedTrips, cleanTombstones);
            if (!opts.isForce && _lastSyncedHashByEndpoint.get(url) === nextHash) {
                logDiagnostic('push-skipped-unchanged', { url, hash: nextHash, trips: sanitizedTrips.length });
                return true;
            }

            const rawSanitizedBytes = getUtf8ByteLength(JSON.stringify({ trips: sanitizedTrips, tombstones: cleanTombstones }));
            const isDirectRtdb = isDirectFirebaseUrl(url);

            if (isDirectRtdb) {
                logDiagnostic('push-chunked-per-trip', { url, trips: sanitizedTrips.length, sizeKb: formatBytesKb(rawSanitizedBytes) });
                const chunkOutcome = await pushPerTripChunked(url, sanitizedTrips, cleanTombstones, true);
                const isOk = chunkOutcome === 'ok';
                _cloudSyncStatus = isOk ? 'ok' : 'error';
                if (isOk) {
                    _lastSyncedHashByEndpoint.set(url, nextHash);
                    saveCloudDbConfig({ lastSyncedAt: new Date().toISOString() });
                }
                return isOk;
            }

            const fitted = fitTripsWithinByteBudget(sanitizedTrips, cleanTombstones, CLOUD_PAYLOAD_TARGET_BYTES);
            const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
            const res = await putJsonPayload(url, fitted.body, 'push collection');
            logNetApi('cloud-db:push', res.status, (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt);
            if (res.ok) {
                _cloudSyncStatus = 'ok';
                _lastSyncedHashByEndpoint.set(url, nextHash);
                saveCloudDbConfig({ lastSyncedAt: new Date().toISOString() });
                logDiagnostic('push-ok', { url, trips: fitted.trips.length, sizeKb: formatBytesKb(fitted.bytes), hash: nextHash });
                return true;
            }
            _cloudSyncStatus = 'error';
            const snippet = await res.text().then(t => t.slice(0, 200)).catch(() => '');
            console.warn(
                `[Firebase/CloudDB] HTTP_${res.status} (push ${url}, ${formatBytesKb(fitted.bytes)}): ` +
                `${snippet || res.statusText || 'Request failed'}`
            );
            return false;
        } catch (err) {
            _cloudSyncStatus = 'error';
            logNetworkError('push', url, err);
            return false;
        }
    });
}

export async function pullTripsFromCloud(cfg: FirebaseConfig = loadCloudDbConfig()): Promise<CloudPullResult | null> {
    if (!isCloudDbConfigured(cfg) || typeof fetch !== 'function') return null;
    if (isOfflineOrDataSaverMode()) return null;
    return enqueueSync(async () => {
        const url = normalizeCloudEndpoint(cfg.databaseUrl);
        try {
            await ensureFirebaseInitialized();
            const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
            const res = await fetchWithFailFastTimeout(url, { method: 'GET', headers: buildCloudHeaders(url) }, FAIL_FAST_TIMEOUT_MS);
            logNetApi('cloud-db:pull', res.status, (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt);
            if (!res.ok) {
                _cloudSyncStatus = 'error';
                const snippet = await res.text().then(t => t.slice(0, 200)).catch(() => '');
                console.warn(`[Firebase/CloudDB] HTTP_${res.status} (pull ${url}): ${snippet || res.statusText || 'Request failed'}`);
                return null;
            }
            const data = await res.json() as unknown;
            _cloudSyncStatus = 'ok';
            saveCloudDbConfig({ lastSyncedAt: new Date().toISOString() });
            if (!data) return { trips: [], tombstones: {} };
            return { trips: extractTripsList(data), tombstones: extractTombstones(data) };
        } catch (err) {
            _cloudSyncStatus = 'error';
            logNetworkError('pull', url, err);
            return null;
        }
    });
}
