import 'virtual:theme-manifests';
import 'virtual:event-manifests';
import { applyLanguage, currentLang, escapeHtml, formatDateDdMmYyyy, onLanguageChange, setLanguage, t, ThemeRegistry } from './core';
import type { AppPage, PlannerStep, TripPlan, TripRequest } from './core';
import { applyUiPrefsToDom, loadUiPrefs, saveUiPrefs, type UiPrefs } from './core/ui/ui-prefs.store';
import { registerToastElement, showToast } from './features/notifications/toast.element';
import { registerTripFormElement, TripFormElement } from './features/trip-form/ui/trip-form.element';
import { registerPipelineStatusElement } from './features/planner-pipeline/ui/pipeline-status.element';
import { registerItineraryViewElement, ItineraryViewElement } from './features/itinerary/ui/itinerary-view.element';
import { registerTripMapElement } from './features/itinerary/ui/trip-map.element';
import { registerHotelMapElement } from './features/itinerary/ui/hotel-map.element';
import { registerHistoryPageElement, HistoryPageElement } from './features/trip-history/ui/history-page.element';
import { registerOfflineBanner, type AppOfflineBanner } from './components/app-offline-banner';
import { registerBottomNav, type AppBottomNav } from './components/app-bottom-nav';
import { registerBottomSheet, type AppBottomSheet } from './components/app-bottom-sheet';
import { registerIntentPanel, type AppIntentPanel } from './components/app-intent-panel';
import { registerLoadingStage } from './components/app-loading-stage';
import { registerScraperStage, type AppScraperStage } from './components/app-scraper-stage';
import { enhanceCustomSelects } from './components/app-select';
import { syncGliders } from './core/ui/glider.helper';
import { attachAutoHideScrollbars } from './core/ui/scrollbar.helper';
import { broadcastSync, loadTripsFromDb, requestPersistentStorage, subscribeSync } from './services/db.service';
import { isCloudDbConfigured, pullTripsFromCloud, pushTripsToCloud, type CloudPullResult } from './services/cloud-db.service';
import { initNavigationSync, loadIntentState, pushRouteHash, runViewTransition, saveIntentState, toggleWakeLock } from './services/ux.service';
import { fetchServerHealth, scrapeTripApi } from './features/planner-pipeline/infrastructure/planner.api';
import { deleteTripPlan, findDuplicateTrip, loadDeletedTombstones, loadSavedTrips, mergeDeletedTombstones, saveAllTrips, saveTripPlan } from './features/trip-history/infrastructure/history.store';
import { mergeTrips } from './features/trip-history/domain/data-transfer';
import { createServerlessTripPlan } from './features/itinerary/domain/serverless-plan.factory';
import { addDaysToIso, createDefaultTripRequest } from './features/trip-form/domain/trip-form.validator';

const IS_STATIC_MODE = typeof __TP_STATIC_MODE__ !== 'undefined' && __TP_STATIC_MODE__;

function isLocalApiHost(): boolean {
    if (IS_STATIC_MODE) return false;
    if (typeof location === 'undefined') return false;
    return /^(localhost|127\.0\.0\.1)$/i.test(location.hostname);
}

registerToastElement();
registerTripFormElement();
registerPipelineStatusElement();
registerItineraryViewElement();
registerTripMapElement();
registerHotelMapElement();
registerHistoryPageElement();
registerOfflineBanner();
registerBottomNav();
registerBottomSheet();
registerIntentPanel();
registerLoadingStage();
registerScraperStage();

let _activePage: AppPage = 'home';
let _activeStep: PlannerStep = 'result';
let _runToken = 0;
let _uiPrefs: UiPrefs = loadUiPrefs();

function setVisiblePage(page: AppPage, pushHash = true): void {
    const prevPage = _activePage;
    const apply = () => {
        _activePage = page;
        const plannerEl = document.getElementById('tp-page-planner');
        const historyEl = document.getElementById('tp-page-history');
        const btnHome = document.getElementById('btn-nav-home');
        const btnPlanner = document.getElementById('btn-nav-planner');
        const btnTimeline = document.getElementById('btn-nav-timeline');
        const header = document.querySelector('.tp-header');
        const prefsBtn = document.getElementById('btn-mobile-prefs');
        const itineraryEl = document.getElementById('el-itinerary') as ItineraryViewElement | null;

        if (page === 'timeline') {
            itineraryEl?.setViewMode('timeline');
            setPlannerStep('result');
        } else if (page === 'planner') {
            itineraryEl?.setViewMode('workspace');
            if (!itineraryEl?.hasPlan()) {
                setPlannerStep('form');
            } else if (_activeStep === 'form') {
                setPlannerStep('result');
            }
        }
        if (plannerEl) plannerEl.hidden = page === 'home';
        if (historyEl) historyEl.hidden = page !== 'home';
        btnHome?.classList.toggle('is-active', page === 'home');
        btnPlanner?.classList.toggle('is-active', page === 'planner');
        btnTimeline?.classList.toggle('is-active', page === 'timeline');
        btnHome?.setAttribute('aria-current', page === 'home' ? 'page' : 'false');
        btnPlanner?.setAttribute('aria-current', page === 'planner' ? 'page' : 'false');
        btnTimeline?.setAttribute('aria-current', page === 'timeline' ? 'page' : 'false');
        header?.classList.remove('is-prefs-open');
        prefsBtn?.setAttribute('aria-expanded', 'false');
        const trips = loadSavedTrips();
        (document.getElementById('el-bottom-nav') as AppBottomNav | null)?.setState(page, trips.length);
        requestAnimationFrame(() => syncGliders(document));
    };
    if (prevPage !== page) {
        runViewTransition(apply);
        window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    } else {
        apply();
    }
    saveIntentState({ lastPage: page });
    if (pushHash) pushRouteHash(page === 'home' ? '#home' : (page === 'timeline' ? '#timeline' : '#planner'));
}

function setPlannerStep(step: PlannerStep): void {
    const apply = () => {
        _activeStep = step;
        const formWrap = document.getElementById('tp-step-form');
        const pipeWrap = document.getElementById('tp-step-pipeline');
        const resWrap = document.getElementById('tp-step-result');

        if (formWrap) formWrap.hidden = step !== 'form';
        if (pipeWrap) pipeWrap.hidden = step !== 'pipeline';
        if (resWrap) resWrap.hidden = step !== 'result';
        if (step === 'result') {
            requestAnimationFrame(() => syncGliders(document));
        }
    };
    if (_activeStep !== step) runViewTransition(apply);
    else apply();
}

function syncHistoryViews(): void {
    const trips = loadSavedTrips();
    const countEl = document.getElementById('tp-history-count');
    if (countEl) countEl.textContent = String(trips.length);
    const historyEl = document.getElementById('el-history') as HistoryPageElement | null;
    historyEl?.setTrips(trips);
    (document.getElementById('el-bottom-nav') as AppBottomNav | null)?.setState(_activePage, trips.length);
    (document.getElementById('el-intent-panel') as AppIntentPanel | null)?.setIntent(loadIntentState());
}

function updatePrefButtons(): void {
    const schemeInput = document.getElementById('btn-scheme') as HTMLInputElement | null;
    if (schemeInput) {
        const isDark = _uiPrefs.colorScheme === 'dark';
        schemeInput.checked = isDark;
        const lbl = t(isDark ? 'btn.lightMode' : 'btn.darkMode');
        schemeInput.setAttribute('aria-label', lbl);
        schemeInput.closest('.tp-theme-switch')?.setAttribute('title', lbl);
    }
    const layoutBtn = document.getElementById('btn-layout');
    if (layoutBtn) {
        layoutBtn.textContent = t(_uiPrefs.layout === 'sidebar' ? 'pref.layoutTop' : 'pref.layoutSide');
    }
    const densityBtn = document.getElementById('btn-density');
    if (densityBtn) {
        densityBtn.textContent = t(_uiPrefs.density === 'compact' ? 'pref.densityComfy' : 'pref.densityCompact');
    }
    const themeSel = document.getElementById('tp-theme-select') as HTMLSelectElement | null;
    if (themeSel) {
        const lang = currentLang();
        const themes = ThemeRegistry.list();
        themeSel.innerHTML = '';
        for (const item of themes) {
            const opt = document.createElement('option');
            opt.value = item.id;
            opt.textContent = item.name[lang] || item.id;
            if (item.id === _uiPrefs.theme) opt.selected = true;
            themeSel.appendChild(opt);
        }
        const themeTriggerLabel = themeSel.closest('.tp-cselect-wrap')?.querySelector<HTMLElement>('.tp-cselect-label');
        if (themeTriggerLabel && themeSel.selectedOptions[0]) {
            themeTriggerLabel.textContent = themeSel.selectedOptions[0].textContent || '';
        }
    }
}

function updateNetworkStatus(forceOnline?: boolean): void {
    const badge = document.getElementById('tp-net-badge');
    const online = typeof forceOnline === 'boolean'
        ? forceOnline
        : (typeof navigator === 'undefined' ? true : navigator.onLine);
    if (badge) {
        const label = t(online ? 'net.online' : 'net.offlineTip');
        badge.className = `tp-net-pill ${online ? 'is-online' : 'is-offline'}`;
        badge.setAttribute('aria-label', label);
        badge.setAttribute('title', label);
        const ico = online
            ? '<svg class="tp-net-ico" viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M2.5 6.5a8 8 0 0 1 11 0"/><path d="M4.8 9.2a4.8 4.8 0 0 1 6.4 0"/><circle cx="8" cy="12" r="1" fill="currentColor" stroke="none"/></svg>'
            : '<svg class="tp-net-ico" viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M2 2l12 12"/><path d="M4.8 9.2a4.8 4.8 0 0 1 4.2-.8"/><circle cx="8" cy="12" r="1" fill="currentColor" stroke="none"/></svg>';
        badge.innerHTML = `${ico}<span>${online ? 'Live' : escapeHtml(t('net.offlineBadge'))}</span>`;
    }
    (document.getElementById('el-offline-banner') as AppOfflineBanner | null)?.setOffline(false);
}

function registerOfflineServiceWorker(): void {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (refreshing) return;
        refreshing = true;
        window.location.reload();
    });
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then(reg => {
            reg.update().catch(() => undefined);
            const banner = document.getElementById('el-offline-banner') as AppOfflineBanner | null;
            const checkWaiting = () => {
                if (reg.waiting && navigator.serviceWorker.controller) {
                    reg.waiting.postMessage({ type: 'SKIP_WAITING' });
                }
            };
            checkWaiting();
            reg.addEventListener('updatefound', () => {
                const nw = reg.installing;
                nw?.addEventListener('statechange', () => {
                    if (nw.state === 'installed' && navigator.serviceWorker.controller) {
                        window.setTimeout(() => {
                            if (reg.waiting) banner?.setWaitingWorker(reg.waiting);
                        }, 800);
                    }
                });
            });
            document.addEventListener('visibilitychange', () => {
                if (document.visibilityState === 'visible') {
                    reg.update().catch(() => undefined);
                }
            });
        }).catch(() => undefined);
    });
    document.addEventListener('app:sw-update', () => {
        window.location.reload();
    });
}

async function syncServerHealth(): Promise<void> {
    if (!isLocalApiHost()) {
        updateNetworkStatus(typeof navigator === 'undefined' ? true : navigator.onLine);
        return;
    }
    try {
        await fetchServerHealth();
        updateNetworkStatus(true);
    } catch {
        updateNetworkStatus(false);
    }
}

async function showBodyLoadingTransition(
    routeLabel: string,
    work: () => Promise<TripPlan>
): Promise<TripPlan | null> {
    const token = ++_runToken;
    const scraperEl = document.getElementById('el-scraper') as AppScraperStage | null;

    setVisiblePage('planner');
    setPlannerStep('pipeline');
    scraperEl?.setProgress({
        routeLabel,
        progress: 26,
        channels: {
            flights: 'running',
            hotels: 'running',
            food: 'running',
            attractions: 'running',
            images: 'pending'
        },
        report: null
    });

    const midTimer = window.setTimeout(() => {
        if (token !== _runToken) return;
        scraperEl?.setProgress({
            routeLabel,
            progress: 72,
            channels: {
                flights: 'done',
                hotels: 'done',
                food: 'running',
                attractions: 'running',
                images: 'running'
            },
            report: null
        });
    }, 320);

    const minDelay = new Promise<void>(resolve => window.setTimeout(resolve, 680));
    const [plan] = await Promise.all([work(), minDelay]);
    window.clearTimeout(midTimer);
    if (token !== _runToken) return null;

    scraperEl?.setProgress({
        routeLabel,
        progress: 100,
        channels: {
            flights: 'done',
            hotels: 'done',
            food: 'done',
            attractions: 'done',
            images: 'done'
        },
        report: null
    });
    return plan;
}

async function runPlanningPipeline(req: TripRequest, isBootDefault = false): Promise<void> {
    const itineraryEl = document.getElementById('el-itinerary') as ItineraryViewElement | null;
    const routeLabel = `${req.origin} → ${req.destination} (${req.departDate} — ${req.returnDate})`;

    if (!isLocalApiHost()) {
        const staticPlan = await showBodyLoadingTransition(routeLabel, async () =>
            createServerlessTripPlan(req, currentLang())
        );
        if (!staticPlan) return;
        const dup = findDuplicateTrip(staticPlan);
        if (!dup && !isBootDefault) {
            saveTripPlan(staticPlan);
            autoPushCloud(false);
        }
        if (!dup && !isBootDefault) {
            saveIntentState({
                lastTripId: staticPlan.id,
                lastDestination: staticPlan.request.destination,
                lastRoute: `${staticPlan.request.origin} → ${staticPlan.request.destination}`
            });
        }
        syncHistoryViews();
        itineraryEl?.setPlan(staticPlan);
        setVisiblePage('planner');
        setPlannerStep('result');
        if (!isBootDefault) showToast(t('scrape.successToast'), 'success');
        return;
    }

    const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
    if (isOffline) {
        setVisiblePage('planner');
        setPlannerStep('result');
        showToast(t('scrape.errOffline'), 'error');
        return;
    }

    const token = ++_runToken;
    const scraperEl = document.getElementById('el-scraper') as AppScraperStage | null;

    setVisiblePage('planner');
    setPlannerStep('pipeline');
    scraperEl?.setProgress({
        routeLabel,
        progress: 28,
        channels: {
            flights: 'running',
            hotels: 'running',
            food: 'running',
            attractions: 'running',
            images: 'pending'
        },
        report: null
    });

    const tickTimer = window.setTimeout(() => {
        if (token !== _runToken) return;
        scraperEl?.setProgress({
            routeLabel,
            progress: 68,
            channels: {
                flights: 'done',
                hotels: 'running',
                food: 'done',
                attractions: 'running',
                images: 'running'
            },
            report: null
        });
    }, 650);

    try {
        const res = await scrapeTripApi(req);
        window.clearTimeout(tickTimer);
        if (token !== _runToken) return;
        if (!res.ok || !res.plan) {
            setPlannerStep('form');
            showToast(res.error ? `${t('scrape.errFailed')} (${res.error})` : t('scrape.errFailed'), 'error');
            return;
        }

        const plan = res.plan;
        scraperEl?.setProgress({
            routeLabel,
            progress: 100,
            channels: {
                flights: 'done',
                hotels: 'done',
                food: 'done',
                attractions: 'done',
                images: 'done'
            },
            report: res.report?.stages || null
        });

        const dup = findDuplicateTrip(plan);
        if (!dup && !isBootDefault) {
            saveTripPlan(plan);
            autoPushCloud(false);
            saveIntentState({
                lastTripId: plan.id,
                lastDestination: plan.request.destination,
                lastRoute: `${plan.request.origin} → ${plan.request.destination}`
            });
        }
        syncHistoryViews();
        itineraryEl?.setPlan(plan);

        setPlannerStep('result');
        if (!isBootDefault) showToast(t('scrape.successToast'), 'success');
    } catch (err) {
        window.clearTimeout(tickTimer);
        if (token !== _runToken) return;
        setVisiblePage('planner');
        setPlannerStep('form');
        const detail = err instanceof Error && err.message ? ` (${err.message})` : '';
        showToast(`${t('scrape.errFailed')}${detail}`, 'error');
    }
}

let _cloudSyncTimer: number | null = null;
let _cloudDirty = false;

function autoPushCloud(notifySuccess = false): void {
    if (_cloudSyncTimer !== null) {
        window.clearTimeout(_cloudSyncTimer);
        _cloudSyncTimer = null;
    }
    if (!isCloudDbConfigured()) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        _cloudDirty = true;
        return;
    }
    _cloudDirty = false;
    void pushTripsToCloud(() => ({
        trips: loadSavedTrips(),
        tombstones: loadDeletedTombstones()
    })).then(ok => {
        if (!ok) {
            _cloudDirty = true;
            showToast(t('cloud.err'), 'warn');
        } else if (notifySuccess) {
            showToast(t('cloud.pushOk'), 'success');
        }
    });
}

function scheduleCloudAutoPush(): void {
    if (!isCloudDbConfigured()) return;
    if (_cloudSyncTimer !== null) window.clearTimeout(_cloudSyncTimer);
    _cloudSyncTimer = window.setTimeout(() => {
        _cloudSyncTimer = null;
        autoPushCloud(false);
    }, 1200);
}

function askDuplicateTripAction(dup: TripPlan): Promise<'overwrite' | 'new' | 'cancel'> {
    return new Promise(resolve => {
        const dialog = document.createElement('dialog');
        dialog.className = 'tp-dup-dialog';
        dialog.setAttribute('aria-labelledby', 'tp-dup-title');
        const routeText = `${dup.request.origin} → ${dup.request.destination}`;
        const dateText = `${formatDateDdMmYyyy(dup.request.departDate)} — ${formatDateDdMmYyyy(dup.request.returnDate)}`;
        dialog.innerHTML = `
            <h3 id="tp-dup-title" class="tp-dup-title">${escapeHtml(t('dup.title'))}</h3>
            <p class="tp-dup-desc">${escapeHtml(t('dup.desc'))}</p>
            <div class="tp-dup-meta">
                <strong>${escapeHtml(routeText)}</strong>
                <span class="tp-muted tp-mono">${escapeHtml(dateText)}</span>
            </div>
            <div class="tp-dup-actions">
                <button type="button" class="btn btn-sm" data-dup-act="cancel">${escapeHtml(t('dup.cancel'))}</button>
                <button type="button" class="btn btn-sm" data-dup-act="new">${escapeHtml(t('dup.createNew'))}</button>
                <button type="button" class="btn btn-sm btn-accent" data-dup-act="overwrite">${escapeHtml(t('dup.overwrite'))}</button>
            </div>
        `;
        let settled = false;
        const finish = (choice: 'overwrite' | 'new' | 'cancel') => {
            if (settled) return;
            settled = true;
            if (dialog.open) dialog.close();
            dialog.remove();
            resolve(choice);
        };
        dialog.addEventListener('cancel', ev => {
            ev.preventDefault();
            finish('cancel');
        });
        dialog.addEventListener('click', ev => {
            if (ev.target === dialog) finish('cancel');
        });
        dialog.querySelectorAll<HTMLButtonElement>('[data-dup-act]').forEach(btn => {
            btn.addEventListener('click', () => {
                const act = btn.dataset.dupAct as 'overwrite' | 'new' | 'cancel';
                finish(act || 'cancel');
            });
        });
        document.body.appendChild(dialog);
        if (typeof dialog.showModal === 'function') {
            dialog.showModal();
        } else {
            dialog.setAttribute('open', 'true');
        }
    });
}

function boot(): void {
    _uiPrefs = loadUiPrefs();
    applyUiPrefsToDom(_uiPrefs);
    applyLanguage(currentLang());
    syncHistoryViews();
    updatePrefButtons();
    updateNetworkStatus();
    enhanceCustomSelects(document);
    attachAutoHideScrollbars();
    syncGliders(document);
    window.addEventListener('resize', () => syncGliders(document), { passive: true });
    registerOfflineServiceWorker();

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
        void syncServerHealth();
        void requestPersistentStorage();
        void loadTripsFromDb().then(dbTrips => {
            const hadLocalBefore = loadSavedTrips().length > 0;
            if (dbTrips.length > 0 && !hadLocalBefore) {
                const tombstones = loadDeletedTombstones();
                const restored = mergeTrips([], dbTrips, tombstones);
                if (restored.length > 0) {
                    saveAllTrips(restored);
                    syncHistoryViews();
                }
            }
            if (isCloudDbConfigured() && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
                void pullTripsFromCloud().then(cloudRes => {
                    if (!cloudRes) return;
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
            _uiPrefs = loadUiPrefs();
            applyUiPrefsToDom(_uiPrefs);
            updatePrefButtons();
        }
    });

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
            (document.getElementById('el-bottom-sheet') as AppBottomSheet | null)?.openSheet(_uiPrefs, IS_STATIC_MODE);
        }
    });

    document.addEventListener('app:sheet-action', e => {
        const detail = (e as CustomEvent<{ action?: string; value?: string }>).detail;
        const sheet = document.getElementById('el-bottom-sheet') as AppBottomSheet | null;
        if (detail?.action === 'theme' && detail.value) {
            _uiPrefs = { ..._uiPrefs, theme: detail.value };
            applyUiPrefsToDom(_uiPrefs);
            saveUiPrefs(_uiPrefs);
            broadcastSync('prefs-updated');
            updatePrefButtons();
        } else if (detail?.action === 'scheme') {
            _uiPrefs = { ..._uiPrefs, colorScheme: _uiPrefs.colorScheme === 'dark' ? 'light' : 'dark' };
            applyUiPrefsToDom(_uiPrefs);
            saveUiPrefs(_uiPrefs);
            broadcastSync('prefs-updated');
            updatePrefButtons();
            sheet?.openSheet(_uiPrefs, IS_STATIC_MODE);
        } else if (detail?.action === 'layout') {
            _uiPrefs = { ..._uiPrefs, layout: _uiPrefs.layout === 'sidebar' ? 'topbar' : 'sidebar' };
            applyUiPrefsToDom(_uiPrefs);
            saveUiPrefs(_uiPrefs);
            broadcastSync('prefs-updated');
            updatePrefButtons();
            sheet?.openSheet(_uiPrefs, IS_STATIC_MODE);
        } else if (detail?.action === 'density') {
            _uiPrefs = { ..._uiPrefs, density: _uiPrefs.density === 'compact' ? 'comfortable' : 'compact' };
            applyUiPrefsToDom(_uiPrefs);
            saveUiPrefs(_uiPrefs);
            broadcastSync('prefs-updated');
            updatePrefButtons();
            sheet?.openSheet(_uiPrefs, IS_STATIC_MODE);
        } else if (detail?.action === 'lang') {
            setLanguage(currentLang() === 'vi' ? 'en' : 'vi');
            sheet?.openSheet(_uiPrefs, IS_STATIC_MODE);
        } else if (detail?.action === 'wakelock') {
            void toggleWakeLock().then(() => sheet?.openSheet(_uiPrefs, IS_STATIC_MODE));
        }
    });

    document.addEventListener('app:intent-resume', e => {
        const detail = (e as CustomEvent<{ tripId?: string; tab?: 'stay' | 'map' }>).detail;
        const plan = loadSavedTrips().find(item => item.id === detail?.tripId);
        if (!plan) return;
        const itineraryEl = document.getElementById('el-itinerary') as ItineraryViewElement | null;
        itineraryEl?.setPlan(plan);
        setVisiblePage('planner');
        setPlannerStep('result');
        if (detail?.tab === 'map') {
            itineraryEl?.querySelector<HTMLButtonElement>('#tp-tab-map')?.click();
        }
    });

    window.addEventListener('online', () => {
        updateNetworkStatus();
        void syncServerHealth();
        if (_cloudDirty) autoPushCloud(false);
    });
    window.addEventListener('pagehide', () => {
        if (_cloudDirty) autoPushCloud(false);
    });
    window.addEventListener('offline', () => {
        updateNetworkStatus();
        showToast(t('net.offlineToast'), 'warn');
    });

    const lockMobileZoom = (ev: Event) => {
        if (!window.matchMedia('(max-width: 920px)').matches) return;
        const target = ev.target as HTMLElement | null;
        if (target?.closest('.tp-hmap-stage, .tp-map-canvas')) return;
        ev.preventDefault();
    };
    document.addEventListener('gesturestart', lockMobileZoom, { passive: false });
    document.addEventListener('gesturechange', lockMobileZoom, { passive: false });
    let lastTouchEnd = 0;
    document.addEventListener('touchend', ev => {
        if (!window.matchMedia('(max-width: 920px)').matches) return;
        const target = ev.target as HTMLElement | null;
        if (target?.closest('.tp-hmap-stage, .tp-map-canvas, input, textarea, select')) return;
        const now = Date.now();
        if (now - lastTouchEnd <= 300) {
            ev.preventDefault();
        }
        lastTouchEnd = now;
    }, { passive: false });

    document.getElementById('btn-mobile-prefs')?.addEventListener('click', () => {
        const header = document.querySelector('.tp-header');
        const btn = document.getElementById('btn-mobile-prefs');
        if (!header || !btn) return;
        const expanded = header.classList.toggle('is-prefs-open');
        btn.setAttribute('aria-expanded', expanded ? 'true' : 'false');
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

    document.getElementById('tp-theme-select')?.addEventListener('change', e => {
        const val = (e.target as HTMLSelectElement).value;
        _uiPrefs = { ..._uiPrefs, theme: val };
        applyUiPrefsToDom(_uiPrefs);
        saveUiPrefs(_uiPrefs);
    });

    document.getElementById('btn-layout')?.addEventListener('click', () => {
        _uiPrefs = { ..._uiPrefs, layout: _uiPrefs.layout === 'sidebar' ? 'topbar' : 'sidebar' };
        applyUiPrefsToDom(_uiPrefs);
        saveUiPrefs(_uiPrefs);
        updatePrefButtons();
    });

    document.getElementById('btn-density')?.addEventListener('click', () => {
        _uiPrefs = { ..._uiPrefs, density: _uiPrefs.density === 'compact' ? 'comfortable' : 'compact' };
        applyUiPrefsToDom(_uiPrefs);
        saveUiPrefs(_uiPrefs);
        updatePrefButtons();
    });

    document.getElementById('btn-scheme')?.addEventListener('change', e => {
        const checked = (e.target as HTMLInputElement).checked;
        _uiPrefs = { ..._uiPrefs, colorScheme: checked ? 'dark' : 'light' };
        applyUiPrefsToDom(_uiPrefs);
        saveUiPrefs(_uiPrefs);
        broadcastSync('prefs-updated');
        updatePrefButtons();
        (document.getElementById('el-itinerary') as ItineraryViewElement | null)?.refreshLanguage();
    });

    onLanguageChange(() => {
        updatePrefButtons();
        updateNetworkStatus();
        void syncServerHealth();
        (document.getElementById('el-trip-form') as TripFormElement | null)?.refreshLanguage();
        (document.getElementById('el-scraper') as AppScraperStage | null)?.refreshLanguage();
        (document.getElementById('el-itinerary') as ItineraryViewElement | null)?.refreshLanguage();
        (document.getElementById('el-history') as HistoryPageElement | null)?.refreshLanguage();
        (document.getElementById('el-offline-banner') as AppOfflineBanner | null)?.refreshLanguage();
        (document.getElementById('el-bottom-nav') as AppBottomNav | null)?.refreshLanguage();
        (document.getElementById('el-intent-panel') as AppIntentPanel | null)?.refreshLanguage();
    });

    document.addEventListener('tp:submit-trip', e => {
        const req = (e as CustomEvent<TripRequest>).detail;
        void runPlanningPipeline(req);
    });

    document.addEventListener('tp:inline-loading-update', e => {
        const detail = (e as CustomEvent<{ plan: TripPlan; toastMsg: string }>).detail;
        if (!detail?.plan) return;
        const req = detail.plan.request;
        const routeLabel = `${req.origin} → ${req.destination} (${req.departDate} — ${req.returnDate})`;
        const itineraryEl = document.getElementById('el-itinerary') as ItineraryViewElement | null;
        void showBodyLoadingTransition(routeLabel, async () => detail.plan).then(readyPlan => {
            if (!readyPlan) return;
            const alreadySaved = loadSavedTrips().some(item => item.id === readyPlan.id);
            if (alreadySaved || !findDuplicateTrip(readyPlan)) {
                saveTripPlan(readyPlan);
                autoPushCloud(false);
            }
            syncHistoryViews();
            itineraryEl?.setPlan(readyPlan);
            setVisiblePage('planner');
            setPlannerStep('result');
            showToast(detail.toastMsg, 'success');
        });
    });

    document.addEventListener('tp:cancel-pipeline', () => {
        _runToken++;
        setPlannerStep('result');
    });

    document.addEventListener('tp:edit-request', e => {
        const req = (e as CustomEvent<TripRequest>).detail;
        (document.getElementById('el-trip-form') as TripFormElement | null)?.setRequest(req);
        setVisiblePage('planner');
        setPlannerStep('form');
    });

    document.addEventListener('tp:save-plan', e => {
        const plan = (e as CustomEvent<TripPlan>).detail;
        const dup = findDuplicateTrip(plan);
        const commitSave = (finalPlan: TripPlan, toastKey: string) => {
            saveTripPlan(finalPlan);
            syncHistoryViews();
            (document.getElementById('el-itinerary') as ItineraryViewElement | null)?.syncSavedPlanMeta(finalPlan);
            showToast(t(toastKey), 'success');
            autoPushCloud(false);
        };
        if (!dup) {
            commitSave(plan, 'toast.saved');
            return;
        }
        void askDuplicateTripAction(dup).then(choice => {
            if (choice === 'overwrite') {
                commitSave({ ...plan, id: dup.id, createdAt: dup.createdAt }, 'dup.overwrittenToast');
            } else if (choice === 'new') {
                commitSave({ ...plan, id: `trip-${Date.now()}` }, 'dup.createdNewToast');
            }
        });
    });

    document.addEventListener('tp:update-plan', e => {
        const plan = (e as CustomEvent<TripPlan>).detail;
        saveTripPlan(plan);
        syncHistoryViews();
        scheduleCloudAutoPush();
    });

    document.addEventListener('tp:open-timeline-view', () => {
        setVisiblePage('timeline');
        setPlannerStep('result');
    });

    document.addEventListener('tp:open-planner-view', () => {
        setVisiblePage('planner');
        setPlannerStep('result');
    });

    document.addEventListener('tp:open-saved-timeline', e => {
        const plan = (e as CustomEvent<TripPlan>).detail;
        saveIntentState({
            lastTripId: plan.id,
            lastDestination: plan.request.destination,
            lastRoute: `${plan.request.origin} → ${plan.request.destination}`
        });
        (document.getElementById('el-intent-panel') as AppIntentPanel | null)?.setIntent(loadIntentState());
        (document.getElementById('el-itinerary') as ItineraryViewElement | null)?.setPlan(plan);
        setPlannerStep('result');
        setVisiblePage('timeline');
    });

    document.addEventListener('tp:open-demo-trip', e => {
        const key = (e as CustomEvent<string>).detail;
        const lang = currentLang();
        const base = createDefaultTripRequest(lang);
        const demoReq: TripRequest = key === 'shanghai'
            ? {
                ...base,
                destination: lang === 'en' ? 'Shanghai' : 'Thượng Hải',
                days: 5,
                returnDate: addDaysToIso(base.departDate, 4)
            }
            : base;
        const plan = createServerlessTripPlan(demoReq, lang);
        (document.getElementById('el-itinerary') as ItineraryViewElement | null)?.setPlan(plan);
        setPlannerStep('result');
        setVisiblePage('planner');
    });

    document.addEventListener('tp:go-home', () => {
        setVisiblePage('home');
    });

    document.addEventListener('tp:new-trip', () => {
        const itineraryEl = document.getElementById('el-itinerary') as ItineraryViewElement | null;
        itineraryEl?.clearPlan();
        (document.getElementById('el-trip-form') as TripFormElement | null)?.resetForNewTrip();
        setPlannerStep('form');
        setVisiblePage('planner');
    });

    document.addEventListener('tp:open-saved-trip', e => {
        const plan = (e as CustomEvent<TripPlan>).detail;
        saveIntentState({
            lastTripId: plan.id,
            lastDestination: plan.request.destination,
            lastRoute: `${plan.request.origin} → ${plan.request.destination}`
        });
        (document.getElementById('el-intent-panel') as AppIntentPanel | null)?.setIntent(loadIntentState());
        (document.getElementById('el-itinerary') as ItineraryViewElement | null)?.setPlan(plan);
        setVisiblePage('planner');
        setPlannerStep('result');
    });

    document.addEventListener('tp:reuse-saved-trip', e => {
        const req = (e as CustomEvent<TripRequest>).detail;
        (document.getElementById('el-trip-form') as TripFormElement | null)?.setRequest(req);
        setVisiblePage('planner');
        setPlannerStep('form');
        showToast(t('toast.loadedIntoForm'), 'info');
    });

    document.addEventListener('tp:delete-saved-trip', e => {
        const id = (e as CustomEvent<string>).detail;
        deleteTripPlan(id);
        syncHistoryViews();
        autoPushCloud(false);
        showToast(t('toast.deleted'), 'info');
    });

    document.addEventListener('tp:cloud-pulled', e => {
        const pulled = (e as CustomEvent<CloudPullResult>).detail;
        if (!pulled) return;
        const tombstones = mergeDeletedTombstones(loadDeletedTombstones(), pulled.tombstones || {});
        const merged = mergeTrips(loadSavedTrips(), pulled.trips || [], tombstones);
        saveAllTrips(merged);
        syncHistoryViews();
    });

    document.addEventListener('tp:import-trips', e => {
        const incoming = (e as CustomEvent<TripPlan[]>).detail;
        if (!Array.isArray(incoming) || incoming.length === 0) return;
        const merged = mergeTrips(loadSavedTrips(), incoming, loadDeletedTombstones());
        saveAllTrips(merged);
        syncHistoryViews();
        autoPushCloud(false);
        showToast(`${t('toast.importedJson')} (${incoming.length})`, 'success');
    });
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
} else {
    boot();
}

export { setLanguage, _activePage, _activeStep };
