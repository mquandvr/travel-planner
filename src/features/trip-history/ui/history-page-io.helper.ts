import { t } from '../../../core';
import type { TripPlan } from '../../../core';
import { loadDeletedTombstones } from '../infrastructure/history.store';
import { MAX_HISTORY_IMPORT_BYTES, parseImportedTrips, serializeTripsExport } from '../domain/data-transfer';
import { showToast } from '../../notifications';
import {
    isCloudDbConfigured,
    pullTripsFromCloud,
    pushTripsToCloud,
    saveCloudDbConfig
} from '../../../services/cloud-db.service';

export function exportAllTripsToJsonFile(trips: TripPlan[]): void {
    if (trips.length === 0) return;
    const json = serializeTripsExport(trips);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const downloadAnchorElement = document.createElement('a');
    downloadAnchorElement.href = url;
    downloadAnchorElement.download = `travel-planner-backup-${new Date().toISOString().slice(0, 10)}.json`;
    downloadAnchorElement.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(t('toast.exportedJson'), 'success');
}

export async function importTripsFromJsonFile(
    host: HTMLElement,
    fileInput: HTMLInputElement
): Promise<void> {
    const file = fileInput.files?.[0];
    if (!file) return;
    const fileType = String(file.type || '').toLowerCase().split(';')[0].trim();
    const isAllowedMime = ['', 'application/json', 'text/json', 'text/plain', 'application/x-json'].includes(fileType);
    if (!/\.json$/i.test(file.name) || !isAllowedMime) {
        showToast(t('io.errInvalidFileType'), 'error');
        fileInput.value = '';
        return;
    }
    if (file.size > MAX_HISTORY_IMPORT_BYTES) {
        showToast(t('io.errFileTooLarge'), 'error');
        fileInput.value = '';
        return;
    }
    try {
        const text = await file.text();
        const parsed = parseImportedTrips(text);
        if (!parsed.isOk) {
            showToast(t(parsed.errorKey || 'io.errInvalidJson'), 'error');
            return;
        }
        host.dispatchEvent(new CustomEvent('tp:import-trips', { bubbles: true, detail: parsed.trips }));
    } catch {
        showToast(t('io.errInvalidJson'), 'error');
    } finally {
        fileInput.value = '';
    }
}

export async function saveAndSyncCloudConfig(
    host: HTMLElement,
    trips: TripPlan[],
    renderCloudPanel: () => void
): Promise<void> {
    const databaseUrl = host.querySelector<HTMLInputElement>('#tp-cloud-url')?.value.trim() || '';
    const savedCfg = saveCloudDbConfig({ databaseUrl, isDisabled: false });
    renderCloudPanel();
    if (isCloudDbConfigured(savedCfg)) {
        const pulled = await pullTripsFromCloud(savedCfg);
        if (pulled) {
            host.dispatchEvent(new CustomEvent('tp:cloud-pulled', { bubbles: true, detail: pulled }));
        }
        const isOk = await pushTripsToCloud(trips, loadDeletedTombstones(), savedCfg);
        showToast(t(isOk ? 'cloud.pushOk' : 'cloud.err'), isOk ? 'success' : 'error');
    } else {
        showToast(t('cloud.savedCfg'), 'success');
    }
}
