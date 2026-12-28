import { currentLang, FAIL_FAST_TIMEOUT_MS, fetchWithFailFastTimeout, t } from '../core';
import type { TripPlan, TripRequest } from '../core';
import { showToast } from '../features/notifications';
import type { ItineraryViewElement } from '../features/itinerary';
import type { AppScraperStage } from '../components/app-scraper-stage';
import { saveIntentState } from '../services/ux.service';
import { scrapeTripApi } from '../features/planner-pipeline';
import { findDuplicateTrip, saveTripPlan } from '../features/trip-history';
import { isLocalApiHost, S } from './app-state';
import { autoPushCloud } from './cloud-sync';
import { createServerlessPlanLazy, ensureItineraryReady, syncDynamicBilingualLazy } from './lazy-itinerary';
import { setPlannerStep, setVisiblePage, syncHistoryViews, syncItineraryPageFromPlan, syncToolsPageView } from './page-nav';

export async function showBodyLoadingTransition(
    routeLabel: string,
    work: () => Promise<TripPlan>
): Promise<TripPlan | null> {
    const token = ++S.runToken;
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
        if (token !== S.runToken) return;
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
    let plan: TripPlan;
    try {
        [plan] = await Promise.all([work(), minDelay]);
    } finally {
        window.clearTimeout(midTimer);
    }
    if (token !== S.runToken) return null;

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

export async function runPlanningPipeline(req: TripRequest, isBootDefault = false): Promise<void> {
    const routeLabel = `${req.origin} → ${req.destination} (${req.departDate} — ${req.returnDate})`;

    if (!isLocalApiHost()) {
        const staticPlan = await showBodyLoadingTransition(routeLabel, async () =>
            createServerlessPlanLazy(req, currentLang())
        );
        if (!staticPlan) return;
        const dup = findDuplicateTrip(staticPlan);
        if (!dup && !isBootDefault) {
            saveTripPlan(staticPlan);
            autoPushCloud(false);
        }
        void syncDynamicBilingualLazy(staticPlan).catch(() => undefined);
        if (!dup && !isBootDefault) {
            saveIntentState({
                lastTripId: staticPlan.id,
                lastDestination: staticPlan.request.destination,
                lastRoute: `${staticPlan.request.origin} → ${staticPlan.request.destination}`
            });
        }
        syncHistoryViews();
        (document.getElementById('el-itinerary') as ItineraryViewElement | null)?.setPlan(staticPlan, 'workspace');
        syncItineraryPageFromPlan(staticPlan);
        setVisiblePage('planner');
        setPlannerStep('result');
        syncToolsPageView();
        if (!isBootDefault) showToast(t('scrape.successToast'), 'success');
        return;
    }

    const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
    if (isOffline) {
        const itineraryEl = document.getElementById('el-itinerary') as ItineraryViewElement | null;
        const hasPlan = typeof itineraryEl?.hasPlan === 'function' ? itineraryEl.hasPlan() : false;
        setVisiblePage('planner');
        setPlannerStep(hasPlan ? 'result' : 'form');
        showToast(t('scrape.errOffline'), 'error');
        return;
    }

    const token = ++S.runToken;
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
        if (token !== S.runToken) return;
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
        const [res] = await Promise.all([scrapeTripApi(req), ensureItineraryReady()]);
        window.clearTimeout(tickTimer);
        if (token !== S.runToken) return;
        if (!res.ok || !res.plan) {
            setPlannerStep('form');
            showToast(res.error ? `${t('scrape.errFailed')} (${res.error})` : t('scrape.errFailed'), 'error');
            return;
        }

        let rawFlights = res.plan.flights || [];
        let rawReturnFlights = res.plan.returnFlights || [];
        if (rawFlights.length === 0) {
            try {
                const qs = new URLSearchParams({
                    origin: req.origin, destination: req.destination, departDate: req.departDate,
                    returnDate: req.returnDate, adults: String(req.adults || 2), children: String(req.children || 0),
                    cabin: req.flightCabin || 'Economy', directOnly: String(Boolean(req.directOnly)),
                    lang: currentLang(), refresh: '1'
                });
                const flRes = await fetchWithFailFastTimeout(`/api/flights?${qs.toString()}`, {}, FAIL_FAST_TIMEOUT_MS);
                if (flRes.ok) {
                    const flData = await flRes.json() as { ok?: boolean; flights?: TripPlan['flights']; returnFlights?: TripPlan['returnFlights'] };
                    if (flData?.ok && Array.isArray(flData.flights) && flData.flights.length > 0) {
                        rawFlights = flData.flights;
                        if (Array.isArray(flData.returnFlights) && flData.returnFlights.length > 0) rawReturnFlights = flData.returnFlights;
                    }
                }
            } catch { /* keep empty fallback */ }
        }
        const plan: TripPlan = {
            ...res.plan,
            flights: rawFlights.map(f => ({ ...f, selected: false })),
            returnFlights: rawReturnFlights.map(f => ({ ...f, selected: false })),
            hotels: (res.plan.hotels || []).map(h => ({ ...h, selected: false })),
            budget: {
                ...res.plan.budget,
                totalVnd: 0,
                perPersonVnd: 0,
                items: (res.plan.budget?.items || []).map(it => ({ ...it, amountVnd: 0, subItems: [] }))
            }
        };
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
        void syncDynamicBilingualLazy(plan).catch(() => undefined);
        syncHistoryViews();
        (document.getElementById('el-itinerary') as ItineraryViewElement | null)?.setPlan(plan, 'workspace');
        syncItineraryPageFromPlan(plan);

        setPlannerStep('result');
        syncToolsPageView();
        if (!isBootDefault) showToast(t('scrape.successToast'), 'success');
    } catch (err) {
        window.clearTimeout(tickTimer);
        if (token !== S.runToken) return;
        setVisiblePage('planner');
        setPlannerStep('form');
        const detail = err instanceof Error && err.message ? ` (${err.message})` : '';
        showToast(`${t('scrape.errFailed')}${detail}`, 'error');
    }
}
