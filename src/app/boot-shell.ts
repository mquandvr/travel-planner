import { currentLang, onLanguageChange, onNetworkConditionChange, setDataSaverPref, setLanguage } from '../core';
import { applyUiPrefsToDom, saveUiPrefs } from '../core/ui/ui-prefs.store';
import { showToast } from '../features/notifications';
import { t } from '../core';
import type { TripFormElement } from '../features/trip-form';
import type { ItineraryViewElement } from '../features/itinerary';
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
import { ensureItineraryReady } from './lazy-itinerary';
import { enhanceCustomSelects } from '../components/app-select';
import { setPlannerStep, setVisiblePage, syncHistoryViews } from './page-nav';
import { syncServerHealth, syncTestEnvBadge, updateNetworkStatus, updatePrefButtons } from './app-state';
import { openUserGuideLazy, refreshGuideUiLanguage } from './guide-hint';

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
            (document.getElementById('el-bottom-sheet') as AppBottomSheet | null)?.openSheet(S.uiPrefs, IS_STATIC_MODE);
        }
    });

    document.addEventListener('app:sheet-action', e => {
        const detail = (e as CustomEvent<{ action?: string; value?: string }>).detail;
        const sheet = document.getElementById('el-bottom-sheet') as AppBottomSheet | null;
        if (detail?.action === 'theme' && detail.value) {
            S.uiPrefs = { ...S.uiPrefs, theme: detail.value };
            applyUiPrefsToDom(S.uiPrefs);
            saveUiPrefs(S.uiPrefs);
            broadcastSync('prefs-updated');
            updatePrefButtons();
        } else if (detail?.action === 'scheme') {
            S.uiPrefs = { ...S.uiPrefs, colorScheme: S.uiPrefs.colorScheme === 'dark' ? 'light' : 'dark' };
            applyUiPrefsToDom(S.uiPrefs);
            saveUiPrefs(S.uiPrefs);
            broadcastSync('prefs-updated');
            updatePrefButtons();
            (document.getElementById('el-itinerary') as ItineraryViewElement | null)?.refreshLanguage?.();
            sheet?.openSheet(S.uiPrefs, IS_STATIC_MODE);
        } else if (detail?.action === 'layout') {
            S.uiPrefs = { ...S.uiPrefs, layout: S.uiPrefs.layout === 'sidebar' ? 'topbar' : 'sidebar' };
            applyUiPrefsToDom(S.uiPrefs);
            saveUiPrefs(S.uiPrefs);
            broadcastSync('prefs-updated');
            updatePrefButtons();
            sheet?.openSheet(S.uiPrefs, IS_STATIC_MODE);
        } else if (detail?.action === 'lang') {
            setLanguage(currentLang() === 'vi' ? 'en' : 'vi');
            sheet?.openSheet(S.uiPrefs, IS_STATIC_MODE);
        } else if (detail?.action === 'wakelock') {
            void toggleWakeLock().then(() => sheet?.openSheet(S.uiPrefs, IS_STATIC_MODE));
        }
    });

    document.addEventListener('app:intent-resume', e => {
        const detail = (e as CustomEvent<{ tripId?: string; tab?: 'stay' | 'map' }>).detail;
        const plan = loadSavedTrips().find(item => item.id === detail?.tripId);
        if (!plan) return;
        void ensureItineraryReady().then(() => {
            const itineraryEl = document.getElementById('el-itinerary') as ItineraryViewElement | null;
            itineraryEl?.setPlan(plan);
            setVisiblePage('planner');
            setPlannerStep('result');
            if (detail?.tab === 'map') {
                itineraryEl?.querySelector<HTMLButtonElement>('#tp-tab-map')?.click();
            }
        });
    });

    window.addEventListener('online', () => {
        updateNetworkStatus();
        void syncServerHealth();
        if (S.cloudDirty) autoPushCloud(false);
    });
    window.addEventListener('pagehide', () => {
        if (S.cloudDirty) autoPushCloud(false);
    });
    window.addEventListener('offline', () => {
        updateNetworkStatus();
        showToast(t('net.offlineToast'), 'warn');
    });
    onNetworkConditionChange(() => {
        updateNetworkStatus();
    });

    document.getElementById('btn-data-saver')?.addEventListener('change', e => {
        const next = (e.target as HTMLInputElement).checked;
        setDataSaverPref(next);
        updateNetworkStatus();
        window.dispatchEvent(new CustomEvent('tp:network-mode-change'));
        if (!next && S.cloudDirty) autoPushCloud(false);
        showToast(t(next ? 'net.dataSaverTip' : 'net.online'), next ? 'info' : 'success');
        const itineraryEl = document.getElementById('el-itinerary') as ItineraryViewElement | null;
        itineraryEl?.refreshLanguage?.();
    });

    document.getElementById('btn-mobile-prefs')?.addEventListener('click', e => {
        e.stopPropagation();
        const header = document.querySelector('.tp-header');
        const btn = document.getElementById('btn-mobile-prefs');
        if (!header || !btn) return;
        const expanded = header.classList.toggle('is-prefs-open');
        btn.setAttribute('aria-expanded', expanded ? 'true' : 'false');
    });

    document.addEventListener('click', e => {
        const header = document.querySelector('.tp-header.is-prefs-open');
        if (!header) return;
        const target = e.target as Node | null;
        if (target && header.querySelector('.tp-prefs-wrap')?.contains(target)) return;
        header.classList.remove('is-prefs-open');
        document.getElementById('btn-mobile-prefs')?.setAttribute('aria-expanded', 'false');
    });

    document.addEventListener('keydown', e => {
        if (e.key !== 'Escape') return;
        const header = document.querySelector('.tp-header.is-prefs-open');
        if (!header) return;
        header.classList.remove('is-prefs-open');
        document.getElementById('btn-mobile-prefs')?.setAttribute('aria-expanded', 'false');
    });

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

    document.getElementById('btn-lang')?.addEventListener('click', () => {
        setLanguage(currentLang() === 'vi' ? 'en' : 'vi');
    });

    document.getElementById('btn-guide')?.addEventListener('click', () => {
        void openUserGuideLazy('screens');
    });

    document.getElementById('tp-theme-select')?.addEventListener('change', e => {
        const val = (e.target as HTMLSelectElement).value;
        S.uiPrefs = { ...S.uiPrefs, theme: val };
        applyUiPrefsToDom(S.uiPrefs);
        saveUiPrefs(S.uiPrefs);
        broadcastSync('prefs-updated');
    });

    document.getElementById('btn-layout')?.addEventListener('click', () => {
        S.uiPrefs = { ...S.uiPrefs, layout: S.uiPrefs.layout === 'sidebar' ? 'topbar' : 'sidebar' };
        applyUiPrefsToDom(S.uiPrefs);
        saveUiPrefs(S.uiPrefs);
        broadcastSync('prefs-updated');
        updatePrefButtons();
    });

    document.getElementById('btn-scheme')?.addEventListener('change', e => {
        const checked = (e.target as HTMLInputElement).checked;
        S.uiPrefs = { ...S.uiPrefs, colorScheme: checked ? 'dark' : 'light' };
        applyUiPrefsToDom(S.uiPrefs);
        saveUiPrefs(S.uiPrefs);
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
