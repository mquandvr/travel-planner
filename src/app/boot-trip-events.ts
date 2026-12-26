import { currentLang, t } from '../core';
import type { TripPlan, TripRequest } from '../core';
import { showToast } from '../features/notifications';
import type { TripFormElement } from '../features/trip-form';
import type { ItineraryViewElement } from '../features/itinerary';
import type { AppIntentPanel } from '../components/app-intent-panel';
import type { AppScraperStage } from '../components/app-scraper-stage';
import { loadIntentState, saveIntentState } from '../services/ux.service';
import type { CloudPullResult } from '../services/cloud-db.service';
import { deleteTripPlan, findDuplicateTrip, loadDeletedTombstones, loadSavedTrips, mergeDeletedTombstones, mergeTrips, saveAllTrips, saveTripPlan } from '../features/trip-history';
import { addDaysToIso, createDefaultTripRequest } from '../features/trip-form';
import { S } from './app-state';
import { autoPushCloud, scheduleCloudAutoPush } from './cloud-sync';
import { askDuplicateTripAction } from './duplicate-trip-dialog';
import { createServerlessPlanLazy, ensureItineraryReady } from './lazy-itinerary';
import { runPlanningPipeline, showBodyLoadingTransition } from './planning-pipeline';
import {
    getPlannerItineraryView, getTimelineItineraryView, setPlannerStep,
    setVisiblePage, syncHistoryViews, syncItineraryPageFromPlan, syncToolsPageView
} from './page-nav';

async function runWithTripScraperLoading(
    routeLabel: string,
    targetPage: 'planner' | 'timeline',
    task: () => Promise<TripPlan | null>
): Promise<void> {
    const token = ++S.runToken;
    const scraperEl = document.getElementById('el-scraper') as AppScraperStage | null;
    setVisiblePage('planner');
    setPlannerStep('pipeline');
    scraperEl?.setProgress({
        mode: 'full',
        title: t('load.openingTrip'),
        routeLabel,
        progress: 38,
        channels: { flights: 'done', hotels: 'done', food: 'running', attractions: 'running', images: 'running' },
        visibleChannels: [],
        report: null
    });
    let readyPlan: TripPlan | null = null;
    try {
        await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
        readyPlan = await task();
    } catch {
        readyPlan = null;
    } finally {
        if (token === S.runToken) {
            if (readyPlan) {
                getPlannerItineraryView()?.setPlan(readyPlan, 'workspace');
                syncItineraryPageFromPlan(readyPlan);
                setPlannerStep('result');
                setVisiblePage(targetPage);
                syncToolsPageView();
            } else {
                const hasExistingPlan = Boolean(getPlannerItineraryView()?.hasPlan?.());
                setPlannerStep(hasExistingPlan ? 'result' : 'form');
                setVisiblePage('home');
            }
        }
    }
}

async function openSavedTimelineDirectly(plan: TripPlan): Promise<void> {
    const token = ++S.runToken;
    const routeLabel = `${plan.request.origin} → ${plan.request.destination}`;
    saveIntentState({
        lastTripId: plan.id,
        lastDestination: plan.request.destination,
        lastRoute: routeLabel,
        lastPage: 'timeline'
    });
    (document.getElementById('el-intent-panel') as AppIntentPanel | null)?.setIntent(loadIntentState());
    await ensureItineraryReady();
    let hydrated = plan;
    try {
        const { hydratePlanFromOfflinePackage } = await import('../services/offline-package.service');
        hydrated = await hydratePlanFromOfflinePackage(plan);
    } catch {
        // Keep original plan on offline hydrate error.
    }
    if (token !== S.runToken) return;
    syncItineraryPageFromPlan(hydrated, true);
    setVisiblePage('timeline');
    syncToolsPageView();
}

export function installTripEvents(): void {
    document.addEventListener('tp:submit-trip', e => {
        const req = (e as CustomEvent<TripRequest>).detail;
        void runPlanningPipeline(req);
    });

    document.addEventListener('tp:inline-loading-update', e => {
        const detail = (e as CustomEvent<{ plan: TripPlan; toastMsg: string }>).detail;
        if (!detail?.plan) return;
        const req = detail.plan.request;
        const routeLabel = `${req.origin} → ${req.destination} (${req.departDate} — ${req.returnDate})`;
        void showBodyLoadingTransition(routeLabel, async () => {
            await ensureItineraryReady();
            return detail.plan;
        }).then(readyPlan => {
            if (!readyPlan) return;
            const isAlreadySaved = loadSavedTrips().some(item => item.id === readyPlan.id);
            if (isAlreadySaved || !findDuplicateTrip(readyPlan)) {
                saveTripPlan(readyPlan);
                autoPushCloud(false);
            }
            syncHistoryViews();
            const itineraryEl = document.getElementById('el-itinerary') as ItineraryViewElement | null;
            itineraryEl?.setPlan(readyPlan, 'workspace');
            syncItineraryPageFromPlan(readyPlan, true);
            setVisiblePage('planner');
            setPlannerStep('result');
            syncToolsPageView();
            showToast(detail.toastMsg, 'success');
        });
    });

    document.addEventListener('tp:cancel-pipeline', () => {
        S.runToken++;
        const itineraryEl = document.getElementById('el-itinerary') as ItineraryViewElement | null;
        const hasPlan = typeof itineraryEl?.hasPlan === 'function' ? itineraryEl.hasPlan() : false;
        setPlannerStep(hasPlan ? 'result' : 'form');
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
            getPlannerItineraryView()?.syncSavedPlanMeta(finalPlan);
            getTimelineItineraryView()?.syncSavedPlanMeta(finalPlan);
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
        const sourceEl = e.target as HTMLElement | null;
        if (!sourceEl?.closest('[hidden]')) {
            const plannerEl = getPlannerItineraryView();
            const timelineEl = getTimelineItineraryView();
            if (sourceEl === timelineEl && plannerEl?.hasPlan?.() && plannerEl.getPlanId?.() === plan.id) {
                const prevTab = plannerEl._activeTab;
                plannerEl._plan = plan;
                plannerEl._hotelCache.syncFromPlanHotels(plan.hotels || []);
                plannerEl.recomputeRoutes();
                plannerEl._activeTab = prevTab;
                plannerEl.renderView(undefined, true, 'all');
            }
        }
        syncHistoryViews();
        syncToolsPageView();
        scheduleCloudAutoPush();
    });

    document.addEventListener('tp:open-timeline-view', e => {
        const detail = (e as CustomEvent<{ activeDay?: number } | null>).detail;
        const plannerPlan = getPlannerItineraryView()?.getPlan?.() ?? null;
        if (plannerPlan) syncItineraryPageFromPlan(plannerPlan, true);
        if (typeof detail?.activeDay === 'number' && Number.isFinite(detail.activeDay)) {
            const tlView = getTimelineItineraryView();
            if (tlView) {
                tlView._activeDay = detail.activeDay;
                tlView._activeTab = 'days';
                tlView.renderView(undefined, true, ['days']);
            }
        }
        setVisiblePage('timeline');
    });

    document.addEventListener('tp:open-planner-view', () => {
        setVisiblePage('planner');
        setPlannerStep('result');
    });

    document.addEventListener('tp:open-saved-timeline', e => {
        const plan = (e as CustomEvent<TripPlan>).detail;
        void openSavedTimelineDirectly(plan);
    });

    document.addEventListener('tp:open-demo-trip', e => {
        const key = (e as CustomEvent<string>).detail;
        const lang = currentLang();
        const base = createDefaultTripRequest(lang);
        const defaultOrigin = lang === 'en' ? 'Ho Chi Minh City' : 'TP. Hồ Chí Minh';
        const defaultDest = lang === 'en' ? 'Da Nang' : 'Đà Nẵng';
        const demoReq: TripRequest = key === 'shanghai'
            ? {
                ...base,
                origin: defaultOrigin,
                destination: lang === 'en' ? 'Shanghai' : 'Thượng Hải',
                days: 5,
                returnDate: addDaysToIso(base.departDate, 4)
            }
            : {
                ...base,
                origin: defaultOrigin,
                destination: defaultDest
            };
        const routeLabel = `${demoReq.origin} → ${demoReq.destination}`;
        void runWithTripScraperLoading(routeLabel, 'planner', async () => createServerlessPlanLazy(demoReq, lang));
    });

    document.addEventListener('tp:go-home', () => {
        syncHistoryViews();
        setVisiblePage('home');
    });

    document.addEventListener('tp:new-trip', () => {
        S.runToken++;
        const itineraryEl = getPlannerItineraryView();
        if (typeof itineraryEl?.clearPlan === 'function') itineraryEl.clearPlan();
        syncItineraryPageFromPlan(null, true);
        (document.getElementById('el-trip-form') as TripFormElement | null)?.resetForNewTrip();
        setVisiblePage('planner');
        setPlannerStep('form');
        syncToolsPageView();
    });

    document.addEventListener('tp:open-saved-trip', e => {
        const raw = (e as CustomEvent<TripPlan | { plan: TripPlan; tab?: 'stay' | 'map' }>).detail;
        const plan = 'plan' in raw ? raw.plan : raw;
        const targetTab = 'plan' in raw ? raw.tab : undefined;
        const routeLabel = `${plan.request.origin} → ${plan.request.destination}`;
        saveIntentState({
            lastTripId: plan.id,
            lastDestination: plan.request.destination,
            lastRoute: routeLabel
        });
        (document.getElementById('el-intent-panel') as AppIntentPanel | null)?.setIntent(loadIntentState());
        const openToken = S.runToken + 1;
        void runWithTripScraperLoading(routeLabel, 'planner', async () => {
            await ensureItineraryReady();
            let hydrated = plan;
            try {
                const { hydratePlanFromOfflinePackage } = await import('../services/offline-package.service');
                hydrated = await hydratePlanFromOfflinePackage(plan);
            } catch {
                // Keep original plan on offline hydrate error.
            }
            return hydrated;
        }).then(() => {
            if (targetTab === 'map' && S.runToken === openToken) {
                getPlannerItineraryView()?.switchTab?.('map');
            }
        });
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
        void import('../services/offline-package.service')
            .then(mod => mod.deleteTripOfflinePackage(id))
            .catch(() => undefined);
        const itineraryEl = getPlannerItineraryView();
        if (itineraryEl && typeof itineraryEl.getPlanId === 'function' && itineraryEl.getPlanId() === id) {
            itineraryEl.clearPlan();
        }
        const timelineEl = getTimelineItineraryView();
        if (timelineEl && typeof timelineEl.getPlanId === 'function' && timelineEl.getPlanId() === id) {
            syncItineraryPageFromPlan(null, true);
        }
        if (loadIntentState()?.lastTripId === id) {
            saveIntentState({ lastTripId: undefined, lastDestination: undefined, lastRoute: undefined, lastStep: 'form' });
            (document.getElementById('el-intent-panel') as AppIntentPanel | null)?.setIntent(loadIntentState());
        }
        syncHistoryViews();
        syncToolsPageView();
        autoPushCloud(false);
        showToast(t('toast.deleted'), 'info');
    });

    document.addEventListener('tp:cloud-pulled', e => {
        const pulled = (e as CustomEvent<CloudPullResult>).detail;
        if (!pulled) return;
        const tombstones = mergeDeletedTombstones(loadDeletedTombstones(), pulled.tombstones || {});
        const merged = mergeTrips(loadSavedTrips(), pulled.trips || [], tombstones);
        saveAllTrips(merged);
        const aliveIds = new Set(merged.map(trip => trip.id));
        const plannerEl = getPlannerItineraryView();
        const plannerId = plannerEl?.getPlanId?.();
        if (plannerId && tombstones[plannerId] && !aliveIds.has(plannerId)) plannerEl?.clearPlan();
        const timelineEl = getTimelineItineraryView();
        const timelineId = timelineEl?.getPlanId?.();
        if (timelineId && tombstones[timelineId] && !aliveIds.has(timelineId)) syncItineraryPageFromPlan(null, true);
        syncHistoryViews();
        syncToolsPageView();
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
