import { bindDragScroll, bindPopoverDismiss, reapplyImagePreferences, setImageLoadTimeoutMs, setImageQualityMode } from '../common';
import { currentLang, isOfflineOrDataSaverMode, onLanguageChange, onNetworkConditionChange, setDataSaverPref, setLanguage, t } from '../core';
import { applyUiPreferencesToDom, saveUiPreferences, type ImageQualityPreset, type ImageTimeoutMs, type ImportProgressDefaultMode } from '../core/ui/ui-preferences.store';
import { showToast } from '../features/notifications';
import type { TripToolAction } from '../features/itinerary';
import type { NotebookScope } from '../features/notebook-bridge';
import type { AppOfflineBanner } from '../components/app-offline-banner';
import type { AppBottomNav } from '../components/app-bottom-nav';
import type { AppBottomSheet } from '../components/app-bottom-sheet';
import { broadcastSync } from '../services/db.service';
import { toggleWakeLock } from '../services/ux.service';
import { loadSavedTrips } from '../features/trip-history';
import { IS_STATIC_MODE, S, syncServerHealth, syncTestEnvBadge, updateNetworkStatus, updatePrefButtons } from './app-state';
import { autoPushCloud } from './cloud-sync';
import { enhanceCustomSelects } from '../components/app-select';
import {
    getActiveItineraryView,
    getPlannerItineraryView,
    getTimelineItineraryView,
    setVisiblePage,
    syncToolsPageView
} from './page-nav';
import { syncActiveItineraryIds } from './pages/app-router.element';
import type { PageTripsElement } from './pages/page-trips.element';
import type { PagePlannerElement } from './pages/page-planner.element';
import type { PageItineraryElement } from './pages/page-itinerary.element';
import type { PageToolsElement } from './pages/page-tools.element';
import { openUserGuideLazy, refreshGuideUiLanguage } from './guide-hint';

type UiPrefValue<K> = K extends 'imageQuality'
    ? ImageQualityPreset
    : K extends 'imageTimeoutMs'
        ? ImageTimeoutMs
        : ImportProgressDefaultMode;

function applyOfflineModeToggle(isNextActive: boolean): void {
    setDataSaverPref(isNextActive);
    updateNetworkStatus();
    window.dispatchEvent(new CustomEvent('tp:network-mode-change'));
    if (!isNextActive && S.isCloudDirty) autoPushCloud(false);
    showToast(t(isNextActive ? 'net.dataSaverTip' : 'net.online'), isNextActive ? 'info' : 'success');
    getPlannerItineraryView()?.refreshLanguage?.();
    getTimelineItineraryView()?.refreshLanguage?.();
    syncToolsPageView();
}

async function handleManualNetworkSync(): Promise<void> {
    if (isOfflineOrDataSaverMode()) {
        updateNetworkStatus();
        syncToolsPageView();
        showToast(t('net.syncOfflineToast'), 'warn');
        return;
    }
    await syncServerHealth();
    if (S.isCloudDirty) autoPushCloud(false);
    syncToolsPageView();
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
    syncToolsPageView();
    showToast(t(toastKey), 'info');
}

function refreshToolsSurfaces(sheet: AppBottomSheet | null): void {
    syncToolsPageView();
    sheet?.refreshIfOpen?.();
}

export function installShellListeners(): void {
    document.addEventListener('tp:view-rendered', () => {
        syncActiveItineraryIds(S.activePage, true);
    });

    document.addEventListener('app:nav', e => {
        const act = (e as CustomEvent<{ action?: string }>).detail?.action;
        if (act === 'home' || act === 'history') {
            setVisiblePage('home');
        } else if (act === 'planner') {
            setVisiblePage('planner');
        } else if (act === 'timeline') {
            setVisiblePage('timeline');
        } else if (act === 'tools') {
            setVisiblePage('tools');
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
            refreshToolsSurfaces(sheet);
        } else if (detail?.action === 'scheme') {
            S.uiPrefs = { ...S.uiPrefs, colorScheme: S.uiPrefs.colorScheme === 'dark' ? 'light' : 'dark' };
            applyUiPreferencesToDom(S.uiPrefs);
            saveUiPreferences(S.uiPrefs);
            broadcastSync('prefs-updated');
            updatePrefButtons();
            refreshToolsSurfaces(sheet);
            if (sheet?.shadowRoot?.querySelector('dialog')?.open) sheet.openSheet(S.uiPrefs, IS_STATIC_MODE);
        } else if (detail?.action === 'layout') {
            S.uiPrefs = { ...S.uiPrefs, layout: S.uiPrefs.layout === 'sidebar' ? 'topbar' : 'sidebar' };
            applyUiPreferencesToDom(S.uiPrefs);
            saveUiPreferences(S.uiPrefs);
            broadcastSync('prefs-updated');
            updatePrefButtons();
            refreshToolsSurfaces(sheet);
        } else if (detail?.action === 'lang') {
            setLanguage(currentLang() === 'vi' ? 'en' : 'vi');
            refreshToolsSurfaces(sheet);
        } else if (detail?.action === 'wakelock') {
            void toggleWakeLock().then(() => refreshToolsSurfaces(sheet));
        } else if (detail?.action === 'network-toggle') {
            applyOfflineModeToggle(!isOfflineOrDataSaverMode());
            refreshToolsSurfaces(sheet);
        } else if (detail?.action === 'network-sync') {
            void handleManualNetworkSync().then(() => refreshToolsSurfaces(sheet));
        } else if (detail?.action === 'image-quality' && detail.value) {
            const val = detail.value as ImageQualityPreset;
            updateMediaPreference('imageQuality', val, 'pref.imgQualitySaved');
            refreshToolsSurfaces(sheet);
        } else if (detail?.action === 'image-timeout' && detail.value) {
            const parsed = Number(detail.value);
            const val: ImageTimeoutMs = parsed === 3000 || parsed === 8000 ? parsed : 5000;
            updateMediaPreference('imageTimeoutMs', val, 'pref.imgTimeoutSaved');
            refreshToolsSurfaces(sheet);
        } else if (detail?.action === 'import-progress-default' && detail.value) {
            const val: ImportProgressDefaultMode = detail.value === 'auto_minimize' ? 'auto_minimize' : 'expanded';
            updateMediaPreference('importProgressDefault', val, 'pref.importProgSaved');
            refreshToolsSurfaces(sheet);
        } else if (detail?.action?.startsWith('trip-')) {
            if (detail.action === 'trip-notebook') {
                const plannerEl = getPlannerItineraryView();
                const timelineEl = getTimelineItineraryView();
                const hasPlanner = Boolean(plannerEl?.hasPlan?.());
                const targetPage = hasPlanner ? 'planner' : (timelineEl?.hasPlan?.() ? 'timeline' : 'planner');
                const targetView = hasPlanner ? plannerEl : timelineEl;
                setVisiblePage(targetPage);
                targetView?.openNotebookModal?.((detail.value || 'all') as NotebookScope);
                return;
            }
            if (detail.action === 'trip-edit') {
                setVisiblePage('planner');
                const plannerEl = getPlannerItineraryView();
                if (typeof plannerEl?.runTripToolAction === 'function') {
                    void plannerEl.runTripToolAction(detail.action as TripToolAction);
                }
                return;
            }
            const activeItineraryEl = getActiveItineraryView();
            if (typeof activeItineraryEl?.runTripToolAction === 'function') {
                void activeItineraryEl.runTripToolAction(detail.action as TripToolAction);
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
        syncToolsPageView();
        void syncServerHealth();
        if (S.isCloudDirty) autoPushCloud(false);
    });
    window.addEventListener('pagehide', () => {
        if (S.isCloudDirty) autoPushCloud(false);
    });
    window.addEventListener('offline', () => {
        updateNetworkStatus();
        syncToolsPageView();
        showToast(t('net.offlineToast'), 'warn');
    });
    onNetworkConditionChange(() => {
        updateNetworkStatus();
        syncToolsPageView();
    });

    bindPopoverDismiss(document, 'details.tp-pop-menu[open], details.tp-dir-more[open], details.tp-more-menu[open]');
    bindDragScroll(document);

    document.getElementById('btn-nav-home')?.addEventListener('click', () => {
        setVisiblePage('home');
    });

    document.getElementById('btn-nav-planner')?.addEventListener('click', () => {
        setVisiblePage('planner');
    });

    document.getElementById('btn-nav-timeline')?.addEventListener('click', () => {
        setVisiblePage('timeline');
    });

    document.getElementById('btn-nav-tools')?.addEventListener('click', () => {
        setVisiblePage('tools');
    });

    document.getElementById('btn-lang')?.addEventListener('click', () => {
        setLanguage(currentLang() === 'vi' ? 'en' : 'vi');
    });

    document.getElementById('btn-guide')?.addEventListener('click', () => {
        void openUserGuideLazy('screens');
    });

    document.getElementById('btn-scheme')?.addEventListener('change', e => {
        const isChecked = (e.target as HTMLInputElement).checked;
        S.uiPrefs = { ...S.uiPrefs, colorScheme: isChecked ? 'dark' : 'light' };
        applyUiPreferencesToDom(S.uiPrefs);
        saveUiPreferences(S.uiPrefs);
        broadcastSync('prefs-updated');
        updatePrefButtons();
        syncToolsPageView();
    });

    onLanguageChange(() => {
        updatePrefButtons();
        enhanceCustomSelects(document);
        updateNetworkStatus();
        syncTestEnvBadge();
        void syncServerHealth();
        (document.getElementById('tp-page-history') as PageTripsElement | null)?.refreshLanguage?.();
        (document.getElementById('tp-page-planner') as PagePlannerElement | null)?.refreshLanguage?.();
        (document.getElementById('tp-page-itinerary') as PageItineraryElement | null)?.refreshLanguage?.();
        (document.getElementById('tp-page-tools') as PageToolsElement | null)?.refreshLanguage?.();
        (document.getElementById('el-offline-banner') as AppOfflineBanner | null)?.refreshLanguage?.();
        (document.getElementById('el-bottom-nav') as AppBottomNav | null)?.refreshLanguage?.();
        refreshGuideUiLanguage();
    });
}
