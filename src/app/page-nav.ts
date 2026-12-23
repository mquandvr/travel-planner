import type { AppPage, PlannerStep } from '../core';
import type { ItineraryViewElement } from '../features/itinerary';
import type { HistoryPageElement } from '../features/trip-history';
import type { AppBottomNav } from '../components/app-bottom-nav';
import type { AppIntentPanel } from '../components/app-intent-panel';
import { syncGliders } from '../core/ui/glider.helper';
import { loadSavedTrips } from '../features/trip-history';
import { loadIntentState, pushRouteHash, runViewTransition, saveIntentState } from '../services/ux.service';
import { S } from './app-state';
import { ensureItineraryReady } from './lazy-itinerary';

export function setVisiblePage(page: AppPage, shouldPushHash = true): void {
    const prevPage = S.activePage;
    S.activePage = page;
    const syncNavButtons = () => {
        const homeNavButton = document.getElementById('btn-nav-home');
        const plannerNavButton = document.getElementById('btn-nav-planner');
        const timelineNavButton = document.getElementById('btn-nav-timeline');
        homeNavButton?.classList.toggle('is-active', page === 'home');
        plannerNavButton?.classList.toggle('is-active', page === 'planner');
        timelineNavButton?.classList.toggle('is-active', page === 'timeline');
        homeNavButton?.setAttribute('aria-current', page === 'home' ? 'page' : 'false');
        plannerNavButton?.setAttribute('aria-current', page === 'planner' ? 'page' : 'false');
        timelineNavButton?.setAttribute('aria-current', page === 'timeline' ? 'page' : 'false');
    };
    syncNavButtons();
    const apply = () => {
        S.activePage = page;
        const plannerEl = document.getElementById('tp-page-planner');
        const historyEl = document.getElementById('tp-page-history');
        const customizePopoverDetails = document.getElementById('tp-customize-pop') as HTMLDetailsElement | null;
        const itineraryEl = document.getElementById('el-itinerary') as ItineraryViewElement | null;

        if (page === 'timeline') {
            if (typeof itineraryEl?.setViewMode === 'function') {
                itineraryEl.setViewMode('timeline');
            } else {
                void ensureItineraryReady().then(() => {
                    (document.getElementById('el-itinerary') as ItineraryViewElement | null)?.setViewMode('timeline');
                });
            }
            setPlannerStep('result');
        } else if (page === 'planner') {
            if (typeof __TP_PROD_BUILD__ !== 'undefined' && __TP_PROD_BUILD__ && document.getElementById('tp-main-inline') && !document.getElementById('tp-trip-form-stylesheet')) {
                const formLinkElement = document.createElement('link');
                formLinkElement.id = 'tp-trip-form-stylesheet';
                formLinkElement.rel = 'stylesheet';
                formLinkElement.href = './trip-form.min.css';
                document.head.appendChild(formLinkElement);
            }
            if (typeof itineraryEl?.setViewMode === 'function') {
                itineraryEl.setViewMode('workspace');
            }
            const hasPlan = typeof itineraryEl?.hasPlan === 'function' ? itineraryEl.hasPlan() : false;
            if (!hasPlan) {
                setPlannerStep('form');
            } else if (S.activeStep === 'form') {
                setPlannerStep('result');
            }
        }
        if (plannerEl) plannerEl.hidden = page === 'home';
        if (historyEl) historyEl.hidden = page !== 'home';
        syncNavButtons();
        if (customizePopoverDetails) customizePopoverDetails.open = false;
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
    if (shouldPushHash) pushRouteHash(page === 'home' ? '#home' : (page === 'timeline' ? '#timeline' : '#planner'));
}

export function setPlannerStep(step: PlannerStep): void {
    const apply = () => {
        S.activeStep = step;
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
    if (S.activeStep !== step) runViewTransition(apply);
    else apply();
}

export function syncHistoryViews(): void {
    const trips = loadSavedTrips();
    const countEl = document.getElementById('tp-history-count');
    if (countEl) countEl.textContent = String(trips.length);
    const historyEl = document.getElementById('el-history') as HistoryPageElement | null;
    historyEl?.setTrips(trips);
    (document.getElementById('el-bottom-nav') as AppBottomNav | null)?.setState(S.activePage, trips.length);
    (document.getElementById('el-intent-panel') as AppIntentPanel | null)?.setIntent(loadIntentState());
}
