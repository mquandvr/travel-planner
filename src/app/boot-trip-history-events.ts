import { importWithChunkRecovery } from '../common';
import { currentLang, t } from '../core';
import type { TripPlan, TripRequest } from '../core';
import { showToast } from '../features/notifications';
import type { TripFormElement } from '../features/trip-form';
import { addDaysToIso, createDefaultTripRequest } from '../features/trip-form';
import type { AppIntentPanel } from '../components/app-intent-panel';
import { loadIntentState, saveIntentState } from '../services/ux.service';
import type { CloudPullResult } from '../services/cloud-db.service';
import {
    deleteTripPlan,
    loadDeletedTombstones,
    loadSavedTrips,
    mergeDeletedTombstones,
    mergeTrips,
    saveAllTrips,
    saveDeletedTombstones,
    upsertImportedTrips
} from '../features/trip-history';
import { S } from './app-state';
import { autoPushCloud } from './cloud-sync';
import { createServerlessPlanLazy, ensureItineraryReady } from './lazy-itinerary';
import {
    getPlannerItineraryView,
    getTimelineItineraryView,
    setPlannerStep,
    setVisiblePage,
    syncHistoryViews,
    syncItineraryPageFromPlan,
    syncToolsPageView
} from './page-nav';

export interface TripHistoryEventDeps {
    runWithTripScraperLoading: (
        routeLabel: string,
        targetPage: 'planner' | 'timeline',
        task: () => Promise<TripPlan | null>
    ) => Promise<void>;
    hydratePlanOfflineSafe: (plan: TripPlan) => Promise<TripPlan>;
}

export function installTripHistoryEvents(deps: TripHistoryEventDeps): void {
    document.addEventListener('tp:open-demo-trip', e => {
        const key = (e as CustomEvent<string>).detail;
        const lang = currentLang();
        const base = createDefaultTripRequest(lang);
        const defaultOrigin = lang === 'en' ? 'Ho Chi Minh City' : 'TP. Hồ Chí Minh';
        const defaultDest = lang === 'en' ? 'Da Nang' : 'Đà Nẵng';
        const demoReq: TripRequest = key === 'shanghai'
            ? { ...base, origin: defaultOrigin, destination: lang === 'en' ? 'Shanghai' : 'Thượng Hải', days: 5, returnDate: addDaysToIso(base.departDate, 4) }
            : { ...base, origin: defaultOrigin, destination: defaultDest };
        void deps.runWithTripScraperLoading(
            `${demoReq.origin} → ${demoReq.destination}`,
            'planner',
            async () => createServerlessPlanLazy(demoReq, lang)
        );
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
        saveIntentState({ lastTripId: plan.id, lastDestination: plan.request.destination, lastRoute: routeLabel });
        (document.getElementById('el-intent-panel') as AppIntentPanel | null)?.setIntent(loadIntentState());
        const openToken = S.runToken + 1;
        void deps.runWithTripScraperLoading(routeLabel, 'planner', async () => {
            await ensureItineraryReady();
            return deps.hydratePlanOfflineSafe(plan);
        }).then(() => {
            if (targetTab === 'map' && S.runToken === openToken) getPlannerItineraryView()?.switchTab?.('map');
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
        void importWithChunkRecovery('offline-package.service', () => import('../services/offline-package.service'))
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
        const tombstones = loadDeletedTombstones();
        let hasTombChange = false;
        for (const trip of incoming) {
            if (trip?.id && tombstones[trip.id]) {
                delete tombstones[trip.id];
                hasTombChange = true;
            }
        }
        if (hasTombChange) saveDeletedTombstones(tombstones);
        const upserted = upsertImportedTrips(loadSavedTrips(), incoming);
        const saved = saveAllTrips(upserted);
        syncHistoryViews(saved, { clearSearch: true });
        autoPushCloud(false);
        showToast(`${t('toast.importedJson')} (${incoming.length})`, 'success');
    });
}
