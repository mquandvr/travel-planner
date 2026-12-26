import { BaseElement, defineElement } from '../../core';
import type { AppPage } from '../../core';
import { logPageEnter } from '../../services/test-telemetry.service';

export interface KeepAlivePageElement extends HTMLElement {
    onPageEnter?: () => void;
    onPageLeave?: () => void;
    refreshLanguage?: () => void;
}

const PAGE_SELECTORS: Record<AppPage, string> = {
    home: 'page-trips',
    planner: 'page-planner',
    timeline: 'page-itinerary',
    tools: 'page-tools'
};

const PRESERVED_ROOT_IDS = new Set([
    'el-itinerary',
    'el-itinerary-timeline',
    'tp-page-history',
    'tp-page-planner',
    'tp-page-itinerary',
    'tp-page-tools',
    'tp-step-form',
    'tp-step-pipeline',
    'tp-step-result'
]);

function toggleScopeIds(root: Element | null, isActive: boolean, suffix: string): void {
    if (!root) return;
    const nodes = root.querySelectorAll<HTMLElement>('[id], [data-page-canon-id]');
    for (const el of nodes) {
        if (PRESERVED_ROOT_IDS.has(el.id)) continue;
        if (isActive) {
            const canon = el.dataset.pageCanonId;
            if (canon) {
                if (el.id !== canon) el.id = canon;
                delete el.dataset.pageCanonId;
            }
        } else {
            const currentId = el.dataset.pageCanonId || el.id;
            if (!currentId) continue;
            el.dataset.pageCanonId = currentId;
            const bgId = `${currentId}--bg-${suffix}`;
            if (el.id !== bgId) el.id = bgId;
        }
    }
}

let _lastSyncedItineraryScope: 'planner' | 'timeline' | null = null;

export function syncActiveItineraryIds(activePage: AppPage, isForce = false): void {
    if (typeof document === 'undefined') return;
    const targetScope: 'planner' | 'timeline' = activePage === 'timeline' ? 'timeline' : 'planner';
    if (!isForce && _lastSyncedItineraryScope === targetScope) return;
    _lastSyncedItineraryScope = targetScope;
    const plannerView = document.getElementById('el-itinerary');
    const timelineView = document.getElementById('el-itinerary-timeline');
    if (targetScope === 'timeline') {
        toggleScopeIds(plannerView, false, 'planner');
        toggleScopeIds(timelineView, true, 'timeline');
    } else {
        toggleScopeIds(timelineView, false, 'timeline');
        toggleScopeIds(plannerView, true, 'planner');
    }
}

export function resetActiveItineraryIdScope(): void {
    _lastSyncedItineraryScope = null;
}

export class AppRouterElement extends BaseElement {
    private _activePage: AppPage = 'home';

    public get activePage(): AppPage {
        return this._activePage;
    }

    public getPageElement(page: AppPage): KeepAlivePageElement | null {
        return this.querySelector<KeepAlivePageElement>(PAGE_SELECTORS[page]);
    }

    public activate(nextPage: AppPage): KeepAlivePageElement | null {
        const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
        const prevPage = this._activePage;
        const prevEl = prevPage !== nextPage ? this.getPageElement(prevPage) : null;
        this._activePage = nextPage;
        this.setAttribute('data-active-page', nextPage);

        let nextEl: KeepAlivePageElement | null = null;
        for (const pageKey of Object.keys(PAGE_SELECTORS) as AppPage[]) {
            const pageEl = this.getPageElement(pageKey);
            if (!pageEl) continue;
            const isTarget = pageKey === nextPage;
            if (!isTarget) pageEl.classList.remove('tp-view-enter');
            if (pageEl.hidden === isTarget) pageEl.hidden = !isTarget;
            pageEl.setAttribute('aria-hidden', isTarget ? 'false' : 'true');
            if (isTarget) nextEl = pageEl;
        }

        syncActiveItineraryIds(nextPage);

        if (prevEl && prevPage !== nextPage) {
            prevEl.onPageLeave?.();
        }
        nextEl?.onPageEnter?.();

        const elapsed = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt;
        logPageEnter(nextPage, prevPage, elapsed);
        return nextEl;
    }

    protected override onMount(): void {
        this.setAttribute('data-router-ready', '1');
    }
}

export function registerAppRouter(): void {
    defineElement('app-router', AppRouterElement);
}
