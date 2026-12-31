import {
    initProgressiveImageLoader, reapplyImagePreferences, registerCommonNotifier,
    registerTripMediaGallery, registerTripPlaceActions, registerTripPlaceCard,
    registerTripSkeletonPlayer, setImageLoadTimeoutMs, setImageQualityMode
} from '../common';
import { applyLanguage, currentLang, registerAppShell } from '../core';
import { showToast } from '../features/notifications';
import { applyUiPreferencesToDom, loadUiPreferences } from '../core/ui/ui-preferences.store';
import { enhanceCustomSelects } from '../components/app-select';
import { syncGliders } from '../core/ui/glider.helper';
import { attachAutoHideScrollbars } from '../core/ui/scrollbar.helper';
import { loadTripsFromDb, requestPersistentStorage, subscribeSync } from '../services/db.service';
import { isCloudDbConfigured, pullTripsFromCloud } from '../services/cloud-db.service';
import { initFirebaseApp } from '../services/firebase-env';
import { initTestTelemetry } from '../services/test-telemetry.service';
import { initNavigationSync, loadIntentState } from '../services/ux.service';
import { loadDeletedTombstones, loadSavedTrips, mergeDeletedTombstones, mergeTrips, saveAllTrips } from '../features/trip-history';
import { S } from './app-state';
import { restoreSavedTripForMode, setVisiblePage, syncHistoryViews, syncToolsPageView } from './page-nav';
import { registerAppRouter } from './pages/app-router.element';
import { registerPageTrips } from './pages/page-trips.element';
import { registerPagePlanner } from './pages/page-planner.element';
import { registerPageItinerary } from './pages/page-itinerary.element';
import { registerPageTools } from './pages/page-tools.element';
import { syncServerHealth, syncTestEnvBadge, updateNetworkStatus, updatePrefButtons } from './app-state';
import { installShellListeners } from './boot-shell';
import { installTripEvents } from './boot-trip-events';
import { maybeShowFirstVisitGuideHint } from './guide-hint';
import { attachBilingualAssertIfTest, ensureItineraryStyles } from './lazy-itinerary';
import { startPlatformRuntime } from './platform/platform-shell.loader';

export function boot(): void {
    initTestTelemetry();
    startPlatformRuntime(document, window);
    registerAppShell();
    registerAppRouter();
    registerPageTrips();
    registerPagePlanner();
    registerPageItinerary();
    registerPageTools();
    registerTripSkeletonPlayer();
    registerTripMediaGallery();
    registerTripPlaceActions();
    registerTripPlaceCard();
    registerCommonNotifier(showToast);
    S.uiPrefs = loadUiPreferences();
    setImageQualityMode(S.uiPrefs.imageQuality);
    setImageLoadTimeoutMs(S.uiPrefs.imageTimeoutMs);
    initProgressiveImageLoader();
    void initFirebaseApp();
    applyUiPreferencesToDom(S.uiPrefs);
    applyLanguage(currentLang());
    syncTestEnvBadge();
    syncHistoryViews();
    updatePrefButtons();
    updateNetworkStatus();
    enhanceCustomSelects(document);
    attachAutoHideScrollbars();
    syncGliders(document);
    window.addEventListener('resize', () => syncGliders(document), { passive: true });

    const initialHash = typeof location !== 'undefined' ? location.hash : '';
    const initialIntent = loadIntentState();
    if (initialHash === '#planner') {
        const shouldRestorePlanner = initialIntent?.lastStep === 'result' && Boolean(initialIntent?.lastTripId);
        setVisiblePage('planner', false);
        if (shouldRestorePlanner) void restoreSavedTripForMode('workspace');
    } else if (initialHash === '#timeline') {
        setVisiblePage('timeline', false);
    } else if (initialHash === '#tools') {
        setVisiblePage('tools', false);
    } else {
        setVisiblePage('home', false);
    }
    syncToolsPageView();
    document.documentElement.dataset.appReady = '1';
    delete document.documentElement.dataset.pendingRoute;

    initNavigationSync(hash => {
        if (hash === '#planner') setVisiblePage('planner', false);
        else if (hash === '#timeline') setVisiblePage('timeline', false);
        else if (hash === '#tools') setVisiblePage('tools', false);
        else setVisiblePage('home', false);
    });

    const scheduleIdle = typeof window !== 'undefined' && typeof (window as unknown as { requestIdleCallback?: (cb: () => void) => void }).requestIdleCallback === 'function'
        ? (cb: () => void) => (window as unknown as { requestIdleCallback: (cb: () => void) => void }).requestIdleCallback(cb)
        : (cb: () => void) => window.setTimeout(cb, 0);

    scheduleIdle(() => {
        if (typeof __TP_PROD_BUILD__ !== 'undefined' && __TP_PROD_BUILD__ && document.getElementById('tp-main-inline') && !document.getElementById('tp-trip-form-stylesheet')) {
            const formLinkElement = document.createElement('link');
            formLinkElement.id = 'tp-trip-form-stylesheet';
            formLinkElement.rel = 'stylesheet';
            formLinkElement.href = './trip-form.min.css';
            document.head.appendChild(formLinkElement);
            ensureItineraryStyles();
        }
        attachBilingualAssertIfTest();
        maybeShowFirstVisitGuideHint();
        void syncServerHealth();
        void requestPersistentStorage();
        void loadTripsFromDb().then(dbTrips => {
            const localTrips = loadSavedTrips();
            const hasLocalTripsBefore = localTrips.length > 0;
            if (dbTrips.length > 0) {
                const tombstones = loadDeletedTombstones();
                const restored = mergeTrips(localTrips, dbTrips, tombstones);
                if (restored.length > 0) {
                    saveAllTrips(restored);
                    syncHistoryViews();
                    const activeId = (document.getElementById('el-itinerary') as { getPlanId?: () => string | null } | null)?.getPlanId?.();
                    const richer = activeId ? restored.find(trip => trip.id === activeId) : null;
                    if (richer) {
                        const plannerView = document.getElementById('el-itinerary') as { getPlan?: () => { flights?: unknown[]; returnFlights?: unknown[] } | null; setPlan?: (p: typeof richer, m?: 'workspace') => void } | null;
                        const cur = plannerView?.getPlan?.();
                        const hasMore = (richer.flights?.length || 0) > (cur?.flights?.length || 0)
                            || (richer.returnFlights?.length || 0) > (cur?.returnFlights?.length || 0);
                        if (hasMore) plannerView?.setPlan?.(richer, 'workspace');
                    }
                }
            }
            if (isCloudDbConfigured() && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
                const startCloudPull = () => {
                    void pullTripsFromCloud().then(cloudRes => {
                        if (!cloudRes) {
                            syncHistoryViews();
                            return;
                        }
                        const tombstones = mergeDeletedTombstones(loadDeletedTombstones(), cloudRes.tombstones);
                        const merged = mergeTrips(loadSavedTrips(), cloudRes.trips, tombstones);
                        saveAllTrips(merged);
                        syncHistoryViews();
                    });
                };
                if (typeof window !== 'undefined' && typeof window.setTimeout === 'function') {
                    window.setTimeout(startCloudPull, hasLocalTripsBefore ? 1200 : 2600);
                } else {
                    startCloudPull();
                }
            }
        });
    });

    subscribeSync(type => {
        if (type === 'trips-updated') syncHistoryViews();
        if (type === 'prefs-updated') {
            S.uiPrefs = loadUiPreferences();
            setImageQualityMode(S.uiPrefs.imageQuality);
            setImageLoadTimeoutMs(S.uiPrefs.imageTimeoutMs);
            applyUiPreferencesToDom(S.uiPrefs);
            reapplyImagePreferences(document);
            updatePrefButtons();
            syncToolsPageView();
        }
    });

    installShellListeners();
    installTripEvents();
}
