import { isOfflineOrDataSaverMode, t } from '../core';
import { showToast } from '../features/notifications';
import { CLOUD_SYNC_DEBOUNCE_MS, isCloudDbConfigured, pushTripsToCloud } from '../services/cloud-db.service';
import { loadDeletedTombstones, loadSavedTrips } from '../features/trip-history';
import { S } from './app-state';

export function autoPushCloud(shouldNotifySuccess = false): void {
    if (S.cloudSyncTimer !== null) {
        window.clearTimeout(S.cloudSyncTimer);
        S.cloudSyncTimer = null;
    }
    if (!isCloudDbConfigured()) return;
    if (isOfflineOrDataSaverMode()) {
        S.isCloudDirty = true;
        return;
    }
    S.isCloudDirty = false;
    void pushTripsToCloud(() => ({
        trips: loadSavedTrips(),
        tombstones: loadDeletedTombstones()
    })).then(isOk => {
        if (!isOk) {
            S.isCloudDirty = true;
            showToast(t('cloud.err'), 'warn');
        } else if (shouldNotifySuccess) {
            showToast(t('cloud.pushOk'), 'success');
        }
    }).catch(err => {
        S.isCloudDirty = true;
        console.warn('[Firebase/CloudDB] autoPushCloud failed:', err instanceof Error ? err.message : String(err));
    });
}

export function scheduleCloudAutoPush(delayMs = CLOUD_SYNC_DEBOUNCE_MS): void {
    if (!isCloudDbConfigured()) return;
    if (S.cloudSyncTimer !== null) window.clearTimeout(S.cloudSyncTimer);
    const safeDelay = Math.max(1500, delayMs);
    S.cloudSyncTimer = window.setTimeout(() => {
        S.cloudSyncTimer = null;
        autoPushCloud(false);
    }, safeDelay);
}
