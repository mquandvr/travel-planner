import { FAIL_FAST_TIMEOUT_MS, fetchWithFailFastTimeout, isOfflineOrDataSaverMode } from '../core';
import type { TripPlan } from '../core';
import {
    CLOUD_PAYLOAD_MAX_BYTES,
    CLOUD_PAYLOAD_WARN_BYTES,
    CLOUD_SINGLE_TRIP_WARN_BYTES,
    fitTripsWithinByteBudget,
    formatBytesKb,
    getUtf8ByteLength,
    packTripsIntoBatches,
    sanitizeTripForCloud
} from './cloud-payload.helper';
import { ensureFirebaseInitialized } from './firebase-env';
import {
    buildCloudHeaders,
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

let _syncChain: Promise<unknown> = Promise.resolve();
let _cloudSyncStatus: CloudSyncRuntimeStatus = 'idle';

export function getCloudSyncStatus(): CloudSyncRuntimeStatus {
    return _cloudSyncStatus;
}

function enqueueSync<T>(fn: () => Promise<T>): Promise<T> {
    const run = _syncChain.then(fn, fn);
    _syncChain = run.catch(() => undefined);
    return run;
}

export type CloudPushPayloadSource =
    | TripPlan[]
    | (() => { trips: TripPlan[]; tombstones: Record<string, string> });

function logNetworkError(op: string, url: string, err: unknown): void {
    const errObj = err as { code?: string; name?: string } | null;
    const code = (typeof errObj?.code === 'string' && errObj.code)
        || (typeof errObj?.name === 'string' && errObj.name)
        || 'NETWORK_ERROR';
    const message = err instanceof Error ? err.message : String(err || 'network_error');
    console.warn(`[Firebase/CloudDB] ${code} (${op} ${url}): ${message}`);
}

async function putJsonPayload(url: string, body: string, opLabel: string): Promise<Response> {
    const bytes = getUtf8ByteLength(body);
    let timeoutMs = FAIL_FAST_TIMEOUT_MS;
    if (bytes > CLOUD_PAYLOAD_WARN_BYTES) {
        timeoutMs = 12000;
        console.warn(
            `[Firebase/CloudDB] Large payload warning (${opLabel}): ${formatBytesKb(bytes)} ` +
            `(threshold ${formatBytesKb(CLOUD_PAYLOAD_WARN_BYTES)})`
        );
    }
    return fetchWithFailFastTimeout(url, {
        method: 'PUT',
        headers: buildCloudHeaders(url, { 'Content-Type': 'application/json' }),
        body
    }, timeoutMs);
}

async function pushPerTripDirectFirebase(
    baseUrl: string,
    trips: TripPlan[],
    tombstones: Record<string, string>
): Promise<boolean> {
    const batches = packTripsIntoBatches(trips);
    for (const batch of batches) {
        for (const trip of batch) {
            const tripUrl = normalizeCloudTripEndpoint(baseUrl, trip.id);
            const body = JSON.stringify(trip);
            const res = await putJsonPayload(tripUrl, body, `push trip ${trip.id}`);
            if (!res.ok) {
                const snippet = await res.text().then(t => t.slice(0, 200)).catch(() => '');
                console.warn(`[Firebase/CloudDB] HTTP_${res.status} (push ${tripUrl}): ${snippet || res.statusText}`);
                return false;
            }
        }
    }
    const metaBody = JSON.stringify({ updatedAt: new Date().toISOString(), tombstones });
    const metaRes = await fetchWithFailFastTimeout(baseUrl, {
        method: 'PATCH',
        headers: buildCloudHeaders(baseUrl, { 'Content-Type': 'application/json' }),
        body: metaBody
    }, FAIL_FAST_TIMEOUT_MS);
    return metaRes.ok;
}

export async function pushSingleTripToCloud(
    trip: TripPlan,
    cfg: FirebaseConfig = loadCloudDbConfig()
): Promise<boolean> {
    if (!isCloudDbConfigured(cfg) || typeof fetch !== 'function') return false;
    if (isOfflineOrDataSaverMode()) return false;
    return enqueueSync(async () => {
        const cleanTrip = sanitizeTripForCloud(trip);
        const tripUrl = normalizeCloudTripEndpoint(cfg.databaseUrl, cleanTrip.id);
        try {
            await ensureFirebaseInitialized();
            const body = JSON.stringify(cleanTrip);
            const bytes = getUtf8ByteLength(body);
            if (bytes > CLOUD_SINGLE_TRIP_WARN_BYTES) {
                console.warn(
                    `[Firebase/CloudDB] Single trip "${cleanTrip.id}" is ${formatBytesKb(bytes)} ` +
                    `(threshold ${formatBytesKb(CLOUD_SINGLE_TRIP_WARN_BYTES)})`
                );
            }
            const res = await putJsonPayload(tripUrl, body, `push trip ${cleanTrip.id}`);
            if (res.ok) {
                _cloudSyncStatus = 'ok';
                saveCloudDbConfig({ lastSyncedAt: new Date().toISOString() });
                return true;
            }
            _cloudSyncStatus = 'error';
            const snippet = await res.text().then(t => t.slice(0, 200)).catch(() => '');
            console.warn(`[Firebase/CloudDB] HTTP_${res.status} (push ${tripUrl}): ${snippet || res.statusText}`);
            return false;
        } catch (err) {
            _cloudSyncStatus = 'error';
            logNetworkError('push', tripUrl, err);
            return false;
        }
    });
}

export async function pushTripsToCloud(
    tripsOrGetter: CloudPushPayloadSource,
    tombstones: Record<string, string> = {},
    cfg: FirebaseConfig = loadCloudDbConfig()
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
            const sanitizedTrips = (rawPayload.trips || []).map(trip => {
                const clean = sanitizeTripForCloud(trip);
                const tripBytes = getUtf8ByteLength(JSON.stringify(clean));
                if (tripBytes > CLOUD_SINGLE_TRIP_WARN_BYTES) {
                    console.warn(
                        `[Firebase/CloudDB] Trip "${clean.id}" payload is ${formatBytesKb(tripBytes)} ` +
                        `(exceeds ${formatBytesKb(CLOUD_SINGLE_TRIP_WARN_BYTES)} soft limit)`
                    );
                }
                return clean;
            });

            if (isDirectFirebaseUrl(url)) {
                const ok = await pushPerTripDirectFirebase(url, sanitizedTrips, rawPayload.tombstones || {});
                _cloudSyncStatus = ok ? 'ok' : 'error';
                if (ok) saveCloudDbConfig({ lastSyncedAt: new Date().toISOString() });
                return ok;
            }

            const fitted = fitTripsWithinByteBudget(sanitizedTrips, rawPayload.tombstones || {}, CLOUD_PAYLOAD_MAX_BYTES);
            if (fitted.droppedCount > 0) {
                console.warn(
                    `[Firebase/CloudDB] Cloud payload exceeded ${formatBytesKb(CLOUD_PAYLOAD_MAX_BYTES)} limit; ` +
                    `syncing ${fitted.trips.length}/${sanitizedTrips.length} most recent trips (${formatBytesKb(fitted.bytes)}).`
                );
            }

            const res = await putJsonPayload(url, fitted.body, 'push collection');
            if (res.ok) {
                _cloudSyncStatus = 'ok';
                saveCloudDbConfig({ lastSyncedAt: new Date().toISOString() });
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
            const res = await fetchWithFailFastTimeout(url, { method: 'GET', headers: buildCloudHeaders(url) }, FAIL_FAST_TIMEOUT_MS);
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
