import { importWithChunkRecovery } from '../common';
import { currentLang, FAIL_FAST_TIMEOUT_MS, fetchWithFailFastTimeout, t } from '../core';
import type { TripPlan, TripRequest } from '../core';
import { showToast } from '../features/notifications';
import type { TripFormElement } from '../features/trip-form';
import type { ItineraryViewElement } from '../features/itinerary';
import type { AppIntentPanel } from '../components/app-intent-panel';
import type { AppScraperStage } from '../components/app-scraper-stage';
import { loadIntentState, saveIntentState } from '../services/ux.service';
import { findDuplicateTrip, loadSavedTrips, saveTripPlan } from '../features/trip-history';
import { isLocalApiHost, S } from './app-state';
import { autoPushCloud, scheduleCloudAutoPush } from './cloud-sync';
import { askDuplicateTripAction } from './duplicate-trip-dialog';
import { ensureItineraryReady } from './lazy-itinerary';
import { runPlanningPipeline, showBodyLoadingTransition } from './planning-pipeline';
import { installTripHistoryEvents } from './boot-trip-history-events';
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

async function hydratePlanOfflineSafe(plan: TripPlan): Promise<TripPlan> {
    try {
        const { hydratePlanFromOfflinePackage } = await importWithChunkRecovery(
            'offline-package.service',
            () => import('../services/offline-package.service')
        );
        return await hydratePlanFromOfflinePackage(plan);
    } catch { return plan; }
}

async function openSavedTimelineDirectly(plan: TripPlan): Promise<void> {
    const token = ++S.runToken;
    const routeLabel = `${plan.request.origin} → ${plan.request.destination}`;
    saveIntentState({ lastTripId: plan.id, lastDestination: plan.request.destination, lastRoute: routeLabel, lastPage: 'timeline' });
    (document.getElementById('el-intent-panel') as AppIntentPanel | null)?.setIntent(loadIntentState());
    await ensureItineraryReady();
    const hydrated = await hydratePlanOfflineSafe(plan);
    if (token !== S.runToken) return;
    syncItineraryPageFromPlan(hydrated, true);
    setVisiblePage('timeline');
    syncToolsPageView();
}

async function refreshFlightsApiFirst(plan: TripPlan): Promise<TripPlan> {
    const req = plan.request;
    const prevOutId = (plan.flights || []).find(f => f.selected)?.id;
    const prevRetId = (plan.returnFlights || []).find(f => f.selected)?.id;
    if (isLocalApiHost() && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
        try {
            const qs = new URLSearchParams({
                origin: req.origin,
                destination: req.destination,
                departDate: req.departDate,
                returnDate: req.returnDate,
                adults: String(req.adults || 2),
                children: String(req.children || 0),
                cabin: req.flightCabin || 'Economy',
                directOnly: String(Boolean(req.directOnly)),
                lang: currentLang(),
                refresh: '1'
            });
            const res = await fetchWithFailFastTimeout(`/api/flights?${qs.toString()}`, {}, FAIL_FAST_TIMEOUT_MS);
            if (res.ok) {
                const data = await res.json() as { ok?: boolean; flights?: TripPlan['flights']; returnFlights?: TripPlan['returnFlights'] };
                if (data?.ok && Array.isArray(data.flights) && data.flights.length > 0) {
                    return {
                        ...plan,
                        flights: data.flights.map(f => ({ ...f, selected: Boolean(prevOutId && f.id === prevOutId) })),
                        returnFlights: Array.isArray(data.returnFlights) && data.returnFlights.length > 0
                            ? data.returnFlights.map(f => ({ ...f, selected: Boolean(prevRetId && f.id === prevRetId) }))
                            : plan.returnFlights
                    };
                }
            }
        } catch { /* fallback to local strategy below */ }
    }
    try {
        const transportMod = await importWithChunkRecovery(
            'transport',
            () => import('../features/transport')
        );
        transportMod.ensureDefaultTransportsRegistered();
        const strategy = transportMod.TransportRegistry.get('flight');
        if (!strategy) return plan;
        const found = strategy.search({
            origin: req.origin, destination: req.destination, departDate: req.departDate,
            returnDate: req.returnDate, adults: req.adults, children: req.children,
            cabin: req.flightCabin || '', directOnly: Boolean(req.directOnly), lang: currentLang()
        });
        return {
            ...plan,
            flights: found.outbound.map(f => ({ ...f, selected: Boolean(prevOutId && f.id === prevOutId) })),
            returnFlights: found.returnLeg.map(f => ({ ...f, selected: Boolean(prevRetId && f.id === prevRetId) }))
        };
    } catch { return plan; }
}

export function installTripEvents(): void {
    document.addEventListener('tp:submit-trip', e => { void runPlanningPipeline((e as CustomEvent<TripRequest>).detail); });

    document.addEventListener('tp:inline-loading-update', e => {
        const detail = (e as CustomEvent<{ plan: TripPlan; toastMsg: string; shouldRefreshFlights?: boolean }>).detail;
        if (!detail?.plan) return;
        const req = detail.plan.request;
        const routeLabel = `${req.origin} → ${req.destination} (${req.departDate} — ${req.returnDate})`;
        void showBodyLoadingTransition(routeLabel, async () => {
            await ensureItineraryReady();
            return detail.shouldRefreshFlights ? refreshFlightsApiFirst(detail.plan) : detail.plan;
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

    installTripHistoryEvents({ runWithTripScraperLoading, hydratePlanOfflineSafe });
}
