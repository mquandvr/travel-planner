import { initProgressiveImageLoader, registerCommonNotifier } from '../common';
import { applyLanguage, currentLang } from '../core';
import { showToast } from '../features/notifications';
import { applyUiPreferencesToDom, loadUiPreferences } from '../core/ui/ui-preferences.store';
import { enhanceCustomSelects } from '../components/app-select';
import { syncGliders } from '../core/ui/glider.helper';
import { attachAutoHideScrollbars } from '../core/ui/scrollbar.helper';
import { loadTripsFromDb, requestPersistentStorage, subscribeSync } from '../services/db.service';
import { isCloudDbConfigured, pullTripsFromCloud } from '../services/cloud-db.service';
import { initFirebaseApp } from '../services/firebase-env';
import { initNavigationSync } from '../services/ux.service';
import { loadDeletedTombstones, loadSavedTrips, mergeDeletedTombstones, mergeTrips, saveAllTrips } from '../features/trip-history';
import { S } from './app-state';
import { setVisiblePage, syncHistoryViews } from './page-nav';
import { syncServerHealth, syncTestEnvBadge, updateNetworkStatus, updatePrefButtons } from './app-state';
import { installShellListeners } from './boot-shell';
import { installTripEvents } from './boot-trip-events';
import { maybeShowFirstVisitGuideHint } from './guide-hint';
import { attachBilingualAssertIfTest } from './lazy-itinerary';

export function boot(): void {
    registerCommonNotifier(showToast);
    initProgressiveImageLoader();
    void initFirebaseApp();
    attachBilingualAssertIfTest();
    S.uiPrefs = loadUiPreferences();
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
    if (initialHash === '#planner') setVisiblePage('planner', false);
    else if (initialHash === '#timeline') setVisiblePage('timeline', false);
    else setVisiblePage('home', false);

    initNavigationSync(hash => {
        if (hash === '#planner') setVisiblePage('planner', false);
        else if (hash === '#timeline') setVisiblePage('timeline', false);
        else setVisiblePage('home', false);
    });

    const scheduleIdle = typeof window !== 'undefined' && typeof (window as unknown as { requestIdleCallback?: (cb: () => void) => void }).requestIdleCallback === 'function'
        ? (cb: () => void) => (window as unknown as { requestIdleCallback: (cb: () => void) => void }).requestIdleCallback(cb)
        : (cb: () => void) => window.setTimeout(cb, 0);

    scheduleIdle(() => {
        maybeShowFirstVisitGuideHint();
        void syncServerHealth();
        void requestPersistentStorage();
        void loadTripsFromDb().then(dbTrips => {
            const hasLocalTripsBefore = loadSavedTrips().length > 0;
            if (dbTrips.length > 0 && !hasLocalTripsBefore) {
                const tombstones = loadDeletedTombstones();
                const restored = mergeTrips([], dbTrips, tombstones);
                if (restored.length > 0) {
                    saveAllTrips(restored);
                    syncHistoryViews();
                }
            }
            if (isCloudDbConfigured() && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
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
            }
        });
    });

    subscribeSync(type => {
        if (type === 'trips-updated') syncHistoryViews();
        if (type === 'prefs-updated') {
            S.uiPrefs = loadUiPreferences();
            applyUiPreferencesToDom(S.uiPrefs);
            updatePrefButtons();
        }
    });

    installShellListeners();
    installTripEvents();
}
