import { bindPopoverDismiss, reapplyImagePreferences, setImageLoadTimeoutMs, setImageQualityMode } from '../common';
import { currentLang, isOfflineOrDataSaverMode, onLanguageChange, onNetworkConditionChange, setDataSaverPref, setLanguage } from '../core';
import { applyUiPreferencesToDom, saveUiPreferences, type ImageQualityPreset, type ImageTimeoutMs, type ImportProgressDefaultMode } from '../core/ui/ui-preferences.store';
import { showToast } from '../features/notifications';
import { t } from '../core';
import type { TripFormElement } from '../features/trip-form';
import type { ItineraryViewElement, TripToolAction } from '../features/itinerary';
import type { HistoryPageElement } from '../features/trip-history';
import type { AppOfflineBanner } from '../components/app-offline-banner';
import type { AppBottomNav } from '../components/app-bottom-nav';
import type { AppBottomSheet } from '../components/app-bottom-sheet';
import type { AppIntentPanel } from '../components/app-intent-panel';
import type { AppScraperStage } from '../components/app-scraper-stage';
import { broadcastSync } from '../services/db.service';
import { toggleWakeLock } from '../services/ux.service';
import { loadSavedTrips } from '../features/trip-history';
import { IS_STATIC_MODE, S } from './app-state';
import { autoPushCloud } from './cloud-sync';
import { enhanceCustomSelects } from '../components/app-select';
import { setVisiblePage, syncHistoryViews } from './page-nav';
import { syncServerHealth, syncTestEnvBadge, updateNetworkStatus, updatePrefButtons } from './app-state';
import { openUserGuideLazy, refreshGuideUiLanguage } from './guide-hint';

function applyOfflineModeToggle(isNextActive: boolean): void {
    setDataSaverPref(isNextActive);
    updateNetworkStatus();
    window.dispatchEvent(new CustomEvent('tp:network-mode-change'));
    if (!isNextActive && S.isCloudDirty) autoPushCloud(false);
    showToast(t(isNextActive ? 'net.dataSaverTip' : 'net.online'), isNextActive ? 'info' : 'success');
    const itineraryEl = document.getElementById('el-itinerary') as ItineraryViewElement | null;
    itineraryEl?.refreshLanguage?.();
}

async function handleManualNetworkSync(): Promise<void> {
    if (isOfflineOrDataSaverMode()) {
        updateNetworkStatus();
        showToast(t('net.syncOfflineToast'), 'warn');
        return;
    }
    await syncServerHealth();
    if (S.isCloudDirty) autoPushCloud(false);
    showToast(t('net.syncDoneToast'), 'success');
}

function updateMediaPreference<K extends 'imageQuality' | 'imageTimeoutMs' | 'importProgressDefault'>(
    key: K,
    value: UiPrefValue<K>,
    toastKey: string
): void {
    S.uiPrefs = { ...S.uiPrefs, [key]: value };
    applyUiPreferencesToDom(S.uiPrefs);
    saveUiPreferences(S.uiPrefs);
    if (key === 'imageQuality') {
        setImageQualityMode(value as ImageQualityPreset);
        reapplyImagePreferences(document);
    } else if (key === 'imageTimeoutMs') {
        setImageLoadTimeoutMs(value as ImageTimeoutMs);
    }
    broadcastSync('prefs-updated');
    updatePrefButtons();
    showToast(t(toastKey), 'info');
}

type UiPrefValue<K> = K extends 'imageQuality' ? ImageQualityPreset : K extends 'imageTimeoutMs' ? ImageTimeoutMs : ImportProgressDefaultMode;

function openToolsSheet(): void {
    const sheet = document.getElementById('el-bottom-sheet') as AppBottomSheet | null;
    const itineraryEl = document.getElementById('el-itinerary') as ItineraryViewElement | null;
    const tripCtx = typeof itineraryEl?.getTripToolsContext === 'function'
        ? itineraryEl.getTripToolsContext()
        : { hasTrip: false, routeLabel: '', isEditingTripBar: false };
    sheet?.openSheet(S.uiPrefs, IS_STATIC_MODE, tripCtx);
}

export function installShellListeners(): void {
    document.addEventListener('app:nav', e => {
        const act = (e as CustomEvent<{ action?: string }>).detail?.action;
        if (act === 'home' || act === 'history') {
            syncHistoryViews();
            setVisiblePage('home');
        } else if (act === 'planner') {
            setVisiblePage('planner');
        } else if (act === 'timeline') {
            setVisiblePage('timeline');
        } else if (act === 'tools') {
            openToolsSheet();
        }
    });

    document.addEventListener('app:sheet-action', e => {
        const detail = (e as CustomEvent<{ action?: string; value?: string }>).detail;
        const sheet = document.getElementById('el-bottom-sheet') as AppBottomSheet | null;
        if (detail?.action === 'theme' && detail.value) {
            S.uiPrefs = { ...S.uiPrefs, theme: detail.value };
            applyUiPreferencesToDom(S.uiPrefs);
            saveUiPreferences(S.uiPrefs);
            broadcastSync('prefs-updated');
            updatePrefButtons();
        } else if (detail?.action === 'scheme') {
            S.uiPrefs = { ...S.uiPrefs, colorScheme: S.uiPrefs.colorScheme === 'dark' ? 'light' : 'dark' };
            applyUiPreferencesToDom(S.uiPrefs);
            saveUiPreferences(S.uiPrefs);
            broadcastSync('prefs-updated');
            updatePrefButtons();
            (document.getElementById('el-itinerary') as ItineraryViewElement | null)?.refreshLanguage?.();
            sheet?.openSheet(S.uiPrefs, IS_STATIC_MODE);
        } else if (detail?.action === 'layout') {
            S.uiPrefs = { ...S.uiPrefs, layout: S.uiPrefs.layout === 'sidebar' ? 'topbar' : 'sidebar' };
            applyUiPreferencesToDom(S.uiPrefs);
            saveUiPreferences(S.uiPrefs);
            broadcastSync('prefs-updated');
            updatePrefButtons();
            sheet?.openSheet(S.uiPrefs, IS_STATIC_MODE);
        } else if (detail?.action === 'lang') {
            setLanguage(currentLang() === 'vi' ? 'en' : 'vi');
            sheet?.openSheet(S.uiPrefs, IS_STATIC_MODE);
        } else if (detail?.action === 'wakelock') {
            void toggleWakeLock().then(() => sheet?.openSheet(S.uiPrefs, IS_STATIC_MODE));
        } else if (detail?.action === 'network-toggle') {
            applyOfflineModeToggle(!isOfflineOrDataSaverMode());
            sheet?.openSheet(S.uiPrefs, IS_STATIC_MODE);
        } else if (detail?.action === 'network-sync') {
            void handleManualNetworkSync().then(() => sheet?.refreshIfOpen?.());
        } else if (detail?.action === 'image-quality' && detail.value) {
            const val = detail.value as ImageQualityPreset;
            updateMediaPreference('imageQuality', val, 'pref.imgQualitySaved');
            sheet?.openSheet(S.uiPrefs, IS_STATIC_MODE);
        } else if (detail?.action === 'image-timeout' && detail.value) {
            const parsed = Number(detail.value);
            const val: ImageTimeoutMs = parsed === 3000 || parsed === 8000 ? parsed : 5000;
            updateMediaPreference('imageTimeoutMs', val, 'pref.imgTimeoutSaved');
            sheet?.openSheet(S.uiPrefs, IS_STATIC_MODE);
        } else if (detail?.action === 'import-progress-default' && detail.value) {
            const val: ImportProgressDefaultMode = detail.value === 'auto_minimize' ? 'auto_minimize' : 'expanded';
            updateMediaPreference('importProgressDefault', val, 'pref.importProgSaved');
            sheet?.openSheet(S.uiPrefs, IS_STATIC_MODE);
        } else if (detail?.action?.startsWith('trip-')) {
            const itineraryEl = document.getElementById('el-itinerary') as ItineraryViewElement | null;
            if (typeof itineraryEl?.runTripToolAction === 'function') {
                void itineraryEl.runTripToolAction(detail.action as TripToolAction);
            }
        }
    });

    document.addEventListener('app:intent-resume', e => {
        const detail = (e as CustomEvent<{ tripId?: string; tab?: 'stay' | 'map' }>).detail;
        const plan = loadSavedTrips().find(item => item.id === detail?.tripId);
        if (!plan) return;
        document.dispatchEvent(new CustomEvent('tp:open-saved-trip', {
            detail: { plan, tab: detail?.tab }
        }));
    });

    window.addEventListener('online', () => {
        updateNetworkStatus();
        void syncServerHealth();
        if (S.isCloudDirty) autoPushCloud(false);
    });
    window.addEventListener('pagehide', () => {
        if (S.isCloudDirty) autoPushCloud(false);
    });
    window.addEventListener('offline', () => {
        updateNetworkStatus();
        showToast(t('net.offlineToast'), 'warn');
    });
    onNetworkConditionChange(() => {
        updateNetworkStatus();
    });

    document.getElementById('btn-data-saver')?.addEventListener('change', e => {
        applyOfflineModeToggle((e.target as HTMLInputElement).checked);
    });

    document.getElementById('btn-network-sync')?.addEventListener('click', () => {
        void handleManualNetworkSync();
    });

    bindPopoverDismiss(document, 'details.tp-pop-menu[open]');

    document.getElementById('btn-nav-home')?.addEventListener('click', () => {
        syncHistoryViews();
        setVisiblePage('home');
    });

    document.getElementById('btn-nav-planner')?.addEventListener('click', () => {
        setVisiblePage('planner');
    });

    document.getElementById('btn-nav-timeline')?.addEventListener('click', () => {
        setVisiblePage('timeline');
    });

    document.getElementById('btn-nav-tools')?.addEventListener('click', () => {
        openToolsSheet();
    });

    document.getElementById('btn-lang')?.addEventListener('click', () => {
        setLanguage(currentLang() === 'vi' ? 'en' : 'vi');
    });

    document.getElementById('btn-guide')?.addEventListener('click', () => {
        void openUserGuideLazy('screens');
    });

    document.getElementById('tp-theme-select')?.addEventListener('change', e => {
        const val = (e.target as HTMLSelectElement).value;
        S.uiPrefs = { ...S.uiPrefs, theme: val };
        applyUiPreferencesToDom(S.uiPrefs);
        saveUiPreferences(S.uiPrefs);
        broadcastSync('prefs-updated');
    });
    document.getElementById('tp-img-quality-select')?.addEventListener('change', e => {
        updateMediaPreference('imageQuality', (e.target as HTMLSelectElement).value as ImageQualityPreset, 'pref.imgQualitySaved');
    });
    document.getElementById('tp-img-timeout-select')?.addEventListener('change', e => {
        const parsed = Number((e.target as HTMLSelectElement).value);
        updateMediaPreference('imageTimeoutMs', parsed === 3000 || parsed === 8000 ? parsed : 5000, 'pref.imgTimeoutSaved');
    });
    document.getElementById('tp-import-prog-select')?.addEventListener('change', e => {
        const val = (e.target as HTMLSelectElement).value === 'auto_minimize' ? 'auto_minimize' : 'expanded';
        updateMediaPreference('importProgressDefault', val, 'pref.importProgSaved');
    });

    document.getElementById('btn-layout')?.addEventListener('click', () => {
        S.uiPrefs = { ...S.uiPrefs, layout: S.uiPrefs.layout === 'sidebar' ? 'topbar' : 'sidebar' };
        applyUiPreferencesToDom(S.uiPrefs);
        saveUiPreferences(S.uiPrefs);
        broadcastSync('prefs-updated');
        updatePrefButtons();
        const popoverElement = document.getElementById('tp-customize-pop') as HTMLDetailsElement | null;
        if (popoverElement) popoverElement.open = false;
    });

    document.getElementById('btn-scheme')?.addEventListener('change', e => {
        const isChecked = (e.target as HTMLInputElement).checked;
        S.uiPrefs = { ...S.uiPrefs, colorScheme: isChecked ? 'dark' : 'light' };
        applyUiPreferencesToDom(S.uiPrefs);
        saveUiPreferences(S.uiPrefs);
        broadcastSync('prefs-updated');
        updatePrefButtons();
        (document.getElementById('el-itinerary') as ItineraryViewElement | null)?.refreshLanguage?.();
    });

    onLanguageChange(() => {
        updatePrefButtons();
        enhanceCustomSelects(document);
        updateNetworkStatus();
        syncTestEnvBadge();
        void syncServerHealth();
        (document.getElementById('el-trip-form') as TripFormElement | null)?.refreshLanguage?.();
        (document.getElementById('el-scraper') as AppScraperStage | null)?.refreshLanguage?.();
        (document.getElementById('el-itinerary') as ItineraryViewElement | null)?.refreshLanguage?.();
        (document.getElementById('el-history') as HistoryPageElement | null)?.refreshLanguage?.();
        (document.getElementById('el-offline-banner') as AppOfflineBanner | null)?.refreshLanguage?.();
        (document.getElementById('el-bottom-nav') as AppBottomNav | null)?.refreshLanguage?.();
        (document.getElementById('el-intent-panel') as AppIntentPanel | null)?.refreshLanguage?.();
        refreshGuideUiLanguage();
    });
}
