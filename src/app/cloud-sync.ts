import { isOfflineOrDataSaverMode, t } from '../core';
import { showToast } from '../features/notifications';
import { isCloudDbConfigured, pushTripsToCloud } from '../services/cloud-db.service';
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
    });
}

export function scheduleCloudAutoPush(): void {
    if (!isCloudDbConfigured()) return;
    if (S.cloudSyncTimer !== null) window.clearTimeout(S.cloudSyncTimer);
    S.cloudSyncTimer = window.setTimeout(() => {
        S.cloudSyncTimer = null;
        autoPushCloud(false);
    }, 1200);
}
