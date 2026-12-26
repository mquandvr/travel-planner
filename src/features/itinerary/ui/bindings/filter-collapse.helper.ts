import type { ItineraryViewElement, TabKey } from '../itinerary-view.element';

export const MOBILE_FILTER_MAX_WIDTH = 767;

export function isMobileFilterViewport(): boolean {
    return typeof window !== 'undefined' && window.innerWidth <= MOBILE_FILTER_MAX_WIDTH;
}

export function resolvePaneElement(view: ItineraryViewElement, tab: TabKey): HTMLElement | null {
    return view.querySelector<HTMLElement>(`#tp-tabpanel > .tp-keep-alive-pane[data-keep-alive-tab="${tab}"]`);
}

export function findResultsFocusTarget(paneEl: HTMLElement | null): HTMLElement | null {
    if (!paneEl) return null;
    return paneEl.querySelector<HTMLElement>('.tp-results-region, [data-canonical-id="tp-place-list"], #tp-place-list');
}

export function focusResultsRegion(paneEl: HTMLElement | null): void {
    const target = findResultsFocusTarget(paneEl);
    if (!target) return;
    if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
    const isReducedMotion = typeof window !== 'undefined'
        && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    const runScroll = () => {
        target.scrollIntoView?.({ behavior: isReducedMotion ? 'auto' : 'smooth', block: 'start' });
        target.focus?.({ preventScroll: true });
    };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(runScroll);
    else runScroll();
}

export function collapseTabFiltersAndFocus(
    view: ItineraryViewElement,
    tab: TabKey,
    paneEl?: HTMLElement | null
): boolean {
    if (!isMobileFilterViewport()) return false;
    const resolvedPane = paneEl ?? resolvePaneElement(view, tab);
    if (!resolvedPane) return false;
    view._collapsedFilterTabs?.add(tab);
    resolvedPane.classList.add('is-filter-collapsed');
    focusResultsRegion(resolvedPane);
    return true;
}

export function expandTabFilters(
    view: ItineraryViewElement,
    tab: TabKey,
    paneEl?: HTMLElement | null
): void {
    view._collapsedFilterTabs?.delete(tab);
    const resolvedPane = paneEl ?? resolvePaneElement(view, tab);
    if (!resolvedPane) return;
    resolvedPane.classList.remove('is-filter-collapsed');
    const focusEl = resolvedPane.querySelector<HTMLElement>(
        '#tp-hotel-search, [data-canonical-id="tp-place-search"], #tp-place-search, .tp-flight-search-bar button, .tp-train-search-bar button'
    );
    focusEl?.focus?.({ preventScroll: true });
}

export function syncCollapsedFilterClass(
    view: ItineraryViewElement,
    tab: TabKey,
    paneEl: HTMLElement | null
): void {
    if (!paneEl) return;
    const isCollapsed = isMobileFilterViewport() && Boolean(view._collapsedFilterTabs?.has(tab));
    paneEl.classList.toggle('is-filter-collapsed', isCollapsed);
}
