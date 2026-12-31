import type { AppPage, PlannerStep, TripPlan } from '../core';
import type { ActiveTripToolsContext, ItineraryViewElement } from '../features/itinerary';
import type { HistoryPageElement } from '../features/trip-history';
import type { AppBottomNav } from '../components/app-bottom-nav';
import type { AppIntentPanel } from '../components/app-intent-panel';
import { syncGliders } from '../core/ui/glider.helper';
import { loadSavedTrips } from '../features/trip-history';
import { loadIntentState, pushRouteHash, saveIntentState } from '../services/ux.service';
import { S } from './app-state';
import { ensureItineraryReady } from './lazy-itinerary';
import { syncActiveItineraryIds, type AppRouterElement } from './pages/app-router.element';
import type { PageItineraryElement } from './pages/page-itinerary.element';
import type { PageToolsElement } from './pages/page-tools.element';

let _hasActivatedInitialPage = false;

const _viewEnterTimers = new WeakMap<HTMLElement, number>();

function animateViewEnter(el: HTMLElement | null): void {
    if (!el) return;
    const prev = _viewEnterTimers.get(el);
    if (prev !== undefined) window.clearTimeout(prev);
    el.classList.add('tp-view-enter');
    const timer = window.setTimeout(() => {
        el.classList.remove('tp-view-enter');
        _viewEnterTimers.delete(el);
    }, 140);
    _viewEnterTimers.set(el, timer);
}

export function getPlannerItineraryView(): ItineraryViewElement | null {
    return document.getElementById('el-itinerary') as ItineraryViewElement | null;
}

export function getTimelineItineraryView(): ItineraryViewElement | null {
    return document.getElementById('el-itinerary-timeline') as ItineraryViewElement | null;
}

export function getActiveItineraryView(): ItineraryViewElement | null {
    const timelineEl = getTimelineItineraryView();
    const plannerEl = getPlannerItineraryView();
    if (S.activePage === 'timeline') {
        return timelineEl?.hasPlan?.() ? timelineEl : (plannerEl?.hasPlan?.() ? plannerEl : timelineEl);
    }
    return plannerEl?.hasPlan?.() ? plannerEl : (timelineEl?.hasPlan?.() ? timelineEl : plannerEl);
}

export function getActiveTripToolsContext(): ActiveTripToolsContext {
    const activeView = getActiveItineraryView();
    if (typeof activeView?.getTripToolsContext === 'function') {
        return activeView.getTripToolsContext();
    }
    return { hasTrip: false, routeLabel: '', isEditingTripBar: false, notebookScope: 'all' };
}

export function syncToolsPageView(): void {
    const toolsPage = document.getElementById('tp-page-tools') as PageToolsElement | null;
    toolsPage?.setState?.(S.uiPrefs, getActiveTripToolsContext());
}

export function syncItineraryPageFromPlan(plan: TripPlan | null, isForce = false): void {
    const itineraryPage = document.getElementById('tp-page-itinerary') as PageItineraryElement | null;
    const hasUpdated = Boolean(itineraryPage?.syncPlan?.(plan, isForce));
    syncActiveItineraryIds(S.activePage, hasUpdated);
}

export async function restoreSavedTripForMode(targetMode: 'timeline' | 'workspace'): Promise<boolean> {
    const trips = loadSavedTrips();
    if (trips.length === 0) return false;
    const intent = loadIntentState();
    const targetPlan = (intent?.lastTripId ? trips.find(item => item.id === intent.lastTripId) : undefined)
        ?? (targetMode === 'timeline' ? trips[0] : undefined);
    if (!targetPlan) return false;
    const token = ++S.runToken;
    await ensureItineraryReady();
    let hydrated = targetPlan;
    try {
        const { hydratePlanFromOfflinePackage } = await import('../services/offline-package.service');
        hydrated = await hydratePlanFromOfflinePackage(targetPlan);
    } catch {
        // Keep original plan on offline hydrate error.
    }
    if (token !== S.runToken) return false;
    if (targetMode === 'timeline') {
        syncItineraryPageFromPlan(hydrated, true);
        const tlView = getTimelineItineraryView();
        requestAnimationFrame(() => {
            syncGliders(document);
            tlView?.invalidateVisibleMaps?.();
        });
        return Boolean(tlView);
    }
    const plannerView = getPlannerItineraryView();
    if (!plannerView) return false;
    plannerView.setPlan(hydrated, 'workspace');
    setPlannerStep('result');
    syncActiveItineraryIds(S.activePage, true);
    requestAnimationFrame(() => {
        syncGliders(document);
        plannerView.invalidateVisibleMaps?.();
    });
    return true;
}

function resolveRouteHash(page: AppPage): string {
    if (page === 'planner') return '#planner';
    if (page === 'timeline') return '#timeline';
    if (page === 'tools') return '#tools';
    return '#home';
}

export function setVisiblePage(page: AppPage, shouldPushHash = true): void {
    const prevPage = S.activePage;
    const routerEl = document.getElementById('el-router') as AppRouterElement | null;
    const currentTargetEl = routerEl?.getPageElement(page) ?? null;
    if (_hasActivatedInitialPage && prevPage === page && currentTargetEl && !currentTargetEl.hidden) {
        if (shouldPushHash) pushRouteHash(resolveRouteHash(page));
        return;
    }
    _hasActivatedInitialPage = true;
    S.activePage = page;
    document.querySelector('app-shell')?.setAttribute('data-active-route', page);
    const navMap: Array<[string, AppPage]> = [
        ['btn-nav-home', 'home'],
        ['btn-nav-planner', 'planner'],
        ['btn-nav-timeline', 'timeline'],
        ['btn-nav-tools', 'tools']
    ];
    for (const [id, key] of navMap) {
        const btn = document.getElementById(id);
        const isAct = page === key;
        btn?.classList.toggle('is-active', isAct);
        btn?.setAttribute('aria-current', isAct ? 'page' : 'false');
    }

    const plannerView = getPlannerItineraryView();
    const timelineView = getTimelineItineraryView();

    if (page === 'timeline') {
        const plannerPlan = typeof plannerView?.getPlan === 'function' ? plannerView.getPlan() : null;
        if (plannerPlan) {
            syncItineraryPageFromPlan(plannerPlan);
        } else {
            const hasTimelinePlan = typeof timelineView?.hasPlan === 'function' ? timelineView.hasPlan() : false;
            if (!hasTimelinePlan) {
                void ensureItineraryReady().then(() => {
                    const readyPlannerPlan = getPlannerItineraryView()?.getPlan?.() ?? null;
                    if (readyPlannerPlan) {
                        syncItineraryPageFromPlan(readyPlannerPlan, true);
                    } else {
                        void restoreSavedTripForMode('timeline');
                    }
                });
            }
        }
    } else if (page === 'planner') {
        if (typeof __TP_PROD_BUILD__ !== 'undefined' && __TP_PROD_BUILD__ && document.getElementById('tp-main-inline') && !document.getElementById('tp-trip-form-stylesheet')) {
            const formLinkElement = document.createElement('link');
            formLinkElement.id = 'tp-trip-form-stylesheet';
            formLinkElement.rel = 'stylesheet';
            formLinkElement.href = './trip-form.min.css';
            document.head.appendChild(formLinkElement);
        }
        const hasPlannerPlan = typeof plannerView?.hasPlan === 'function' ? plannerView.hasPlan() : false;
        const timelinePlan = typeof timelineView?.getPlan === 'function' ? timelineView.getPlan() : null;
        if (!hasPlannerPlan && timelinePlan && typeof plannerView?.setPlan === 'function') {
            plannerView.setPlan(timelinePlan, 'workspace');
            setPlannerStep('result');
        } else if (!hasPlannerPlan) {
            setPlannerStep('form');
        } else if (S.activeStep === 'form') {
            setPlannerStep('result');
        }
    } else if (page === 'tools') {
        syncToolsPageView();
    }

    const activePageEl = routerEl?.activate(page) ?? null;
    if (!routerEl) {
        const pageIds: Record<AppPage, string> = {
            home: 'tp-page-history',
            planner: 'tp-page-planner',
            timeline: 'tp-page-itinerary',
            tools: 'tp-page-tools'
        };
        (Object.keys(pageIds) as AppPage[]).forEach(key => {
            const el = document.getElementById(pageIds[key]);
            if (el) {
                if (key !== page) el.classList.remove('tp-view-enter');
                el.hidden = key !== page;
            }
        });
        syncActiveItineraryIds(page);
    }

    if (prevPage !== page && window.scrollY > 0) {
        window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    }
    if (prevPage !== page && activePageEl) animateViewEnter(activePageEl);
    (document.getElementById('el-bottom-nav') as AppBottomNav | null)?.setState(page, S.savedTripCount);

    if (page === 'planner' || page === 'timeline') {
        requestAnimationFrame(() => {
            if (activePageEl) syncGliders(activePageEl);
            if (page === 'planner') plannerView?.invalidateVisibleMaps?.();
            else timelineView?.invalidateVisibleMaps?.();
        });
    }

    saveIntentState({ lastPage: page });
    if (shouldPushHash) pushRouteHash(resolveRouteHash(page));
}

export function setPlannerStep(step: PlannerStep): void {
    const prevStep = S.activeStep;
    if (step === 'form' || step === 'result') {
        saveIntentState({ lastStep: step });
    }
    S.activeStep = step;
    const formWrap = document.getElementById('tp-step-form');
    const pipeWrap = document.getElementById('tp-step-pipeline');
    const resWrap = document.getElementById('tp-step-result');

    for (const el of [formWrap, pipeWrap, resWrap]) {
        if (el) el.classList.remove('tp-view-enter');
    }
    if (formWrap) formWrap.hidden = step !== 'form';
    if (pipeWrap) pipeWrap.hidden = step !== 'pipeline';
    if (resWrap) resWrap.hidden = step !== 'result';
    if (prevStep !== step) {
        animateViewEnter(step === 'form' ? formWrap : (step === 'pipeline' ? pipeWrap : resWrap));
    }
    if (step === 'result' && resWrap) {
        requestAnimationFrame(() => {
            syncGliders(resWrap);
            getPlannerItineraryView()?.invalidateVisibleMaps?.();
        });
    }
}

export function syncHistoryViews(tripsOverride?: TripPlan[], opts: { clearSearch?: boolean } = {}): void {
    const trips = Array.isArray(tripsOverride) ? tripsOverride : loadSavedTrips();
    S.savedTripCount = trips.length;
    const countEl = document.getElementById('tp-history-count');
    if (countEl) countEl.textContent = String(trips.length);
    const historyEl = document.getElementById('el-history') as HistoryPageElement | null;
    if (opts.clearSearch) historyEl?.clearSearchQuery?.();
    historyEl?.setTrips(trips);
    (document.getElementById('el-bottom-nav') as AppBottomNav | null)?.setState(S.activePage, trips.length);
    (document.getElementById('el-intent-panel') as AppIntentPanel | null)?.setIntent(loadIntentState());
}
