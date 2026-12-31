import { formatVnd } from '../../../../common';
import { currentLang, t } from '../../../../core';
import { formatDisplayDate } from '../../../trip-form';
import { formatTransportShortLabel, getSelectedLegTransport } from '../../../transport';
import { buildUnifiedBudgetLedger } from '../../domain/budget-ledger.helper';
import type { ItineraryViewElement, TabKey } from '../itinerary-view.element';

export const PLANNER_KEEP_ALIVE_TABS: readonly TabKey[] = [
    'flights', 'hotels', 'food', 'play', 'map', 'sources'
];

export const TIMELINE_KEEP_ALIVE_TABS: readonly TabKey[] = [
    'days', 'sources'
];

export const KEEP_ALIVE_TABS: readonly TabKey[] = [
    'flights', 'hotels', 'food', 'play', 'map', 'days', 'sources'
];

export function resolveEffectiveTab(view: ItineraryViewElement): TabKey {
    if (view._viewMode === 'timeline') {
        return view._activeTab === 'sources' ? 'sources' : 'days';
    }
    return view._activeTab === 'hotels'
        || view._activeTab === 'food'
        || view._activeTab === 'play'
        || view._activeTab === 'map'
        || view._activeTab === 'sources'
        ? view._activeTab
        : 'flights';
}

export function resolveHeaderNotebookScope(tab: TabKey): 'flights' | 'hotels' | 'foods' | 'activities' | 'all' {
    if (tab === 'flights') return 'flights';
    if (tab === 'hotels') return 'hotels';
    if (tab === 'food') return 'foods';
    if (tab === 'play') return 'activities';
    return 'all';
}

export function shouldShowMobileMapControl(view: ItineraryViewElement, effectiveTab: TabKey): boolean {
    if (view._viewMode === 'timeline') return false;
    return effectiveTab === 'food'
        || effectiveTab === 'play'
        || effectiveTab === 'map'
        || effectiveTab === 'hotels';
}

export function markTabsDirty(
    view: ItineraryViewElement,
    scope: 'all' | 'active' | TabKey[] = 'all',
    effectiveTab?: TabKey
): void {
    if (!view._dirtyTabs) return;
    if (scope === 'all') {
        for (const tab of KEEP_ALIVE_TABS) view._dirtyTabs.add(tab);
    } else if (scope === 'active') {
        view._dirtyTabs.add(effectiveTab ?? resolveEffectiveTab(view));
    } else {
        for (const tab of scope) view._dirtyTabs.add(tab);
    }
}

export function resetKeepAliveState(view: ItineraryViewElement): void {
    view._mountedTabs?.clear();
    view._dirtyTabs?.clear();
    if (view._paneAborts) {
        for (const ctrl of view._paneAborts.values()) ctrl.abort();
        view._paneAborts.clear();
    }
    view._lastDialogsHash = '';
    view._lastRailHash = '';
    view._mountedPlanId = null;
}

export function resetScopedAbort(
    current: AbortController | null
): AbortController {
    current?.abort();
    return new AbortController();
}

export function buildKeepAliveContainersHtml(viewMode: 'workspace' | 'timeline' = 'workspace'): string {
    const tabs = viewMode === 'timeline' ? TIMELINE_KEEP_ALIVE_TABS : PLANNER_KEEP_ALIVE_TABS;
    return tabs.map(tab =>
        `<div class="tp-keep-alive-pane" data-keep-alive-tab="${tab}" hidden aria-hidden="true"></div>`
    ).join('');
}

export function syncActivePaneIds(panelEl: HTMLElement, activeTab: TabKey): void {
    panelEl.querySelectorAll<HTMLElement>(':scope > .tp-keep-alive-pane').forEach(pane => {
        const tab = pane.dataset.keepAliveTab || '';
        const isActive = tab === activeTab;
        pane.querySelectorAll<HTMLElement>('[data-canonical-id]').forEach(el => {
            const baseId = el.dataset.canonicalId || '';
            if (!baseId) return;
            const targetId = isActive ? baseId : `${baseId}-${tab}`;
            if (el.id !== targetId) el.id = targetId;
        });
        const aside = pane.querySelector<HTMLElement>('aside.tp-atlas-sidebar');
        if (aside) {
            const headingId = isActive ? 'tp-picker-heading' : `tp-picker-heading-${tab}`;
            if (aside.getAttribute('aria-labelledby') !== headingId) {
                aside.setAttribute('aria-labelledby', headingId);
            }
        }
    });
}

export function activateKeepAlivePane(panelEl: HTMLElement, activeTab: TabKey): HTMLElement | null {
    let activePane: HTMLElement | null = null;
    panelEl.querySelectorAll<HTMLElement>(':scope > .tp-keep-alive-pane').forEach(pane => {
        const isTarget = pane.dataset.keepAliveTab === activeTab;
        const isPreviouslyHidden = pane.hidden;
        if (pane.hidden === isTarget) pane.hidden = !isTarget;
        const nextAriaHidden = isTarget ? 'false' : 'true';
        if (pane.getAttribute('aria-hidden') !== nextAriaHidden) {
            pane.setAttribute('aria-hidden', nextAriaHidden);
        }
        if (isTarget) {
            activePane = pane;
            if (isPreviouslyHidden) {
                pane.classList.remove('is-tab-entering');
                pane.classList.add('is-tab-entering');
                pane.addEventListener('animationend', () => pane.classList.remove('is-tab-entering'), { once: true });
            }
        } else {
            pane.classList.remove('is-tab-entering');
        }
    });
    syncActivePaneIds(panelEl, activeTab);
    return activePane;
}

export function formatHeaderRouteLabel(plan: Pick<NonNullable<ItineraryViewElement['_plan']>, 'request'>): string {
    const origin = String(plan.request.origin || '').trim();
    const dest = String(plan.request.destination || '').trim();
    const cityLegs = Array.isArray(plan.request.cityLegs) ? plan.request.cityLegs : [];
    const uniqueCities: string[] = [];
    const pushCity = (raw?: string) => {
        const clean = String(raw || '').trim();
        if (clean && !uniqueCities.includes(clean)) uniqueCities.push(clean);
    };
    if (cityLegs.length > 1) {
        pushCity(dest);
        for (const leg of cityLegs) pushCity(leg.city);
    }
    const destDisplay = uniqueCities.length > 1 ? uniqueCities.join(' – ') : dest;
    return origin ? `${origin} → ${destDisplay}` : destDisplay;
}

function setAttrIfChanged(el: Element | null, name: string, val: string): void {
    if (el && el.getAttribute(name) !== val) el.setAttribute(name, val);
}

export function syncShellChrome(view: ItineraryViewElement, effectiveTab: TabKey): void {
    const plan = view._plan;
    if (!plan) return;
    const isTimelineView = view._viewMode === 'timeline';
    const totalGuests = plan.request.adults + plan.request.children;
    const ledger = buildUnifiedBudgetLedger(plan, view._routes || [], view._priceMode, currentLang());
    const shownBudgetVnd = ledger.summary.grandDisplayedAvgVnd > 0
        ? ledger.summary.grandDisplayedAvgVnd
        : (view._priceMode === 'perPerson' ? plan.budget.perPersonVnd : plan.budget.totalVnd);
    const summaryDates = `${formatDisplayDate(plan.request.departDate)} – ${formatDisplayDate(plan.request.returnDate)}`;
    const tabLabels = {
        flights: { full: t('res.tabFlights'), short: t('res.tabFlightsShort') },
        hotels: { full: t('res.tabHotels'), short: t('res.tabHotelsShort') },
        food: { full: t('res.tabFood'), short: t('res.tabFoodShort') },
        play: { full: t('res.tabPlay'), short: t('res.tabPlayShort') },
        map: { full: t('res.tabMap'), short: t('res.tabMapShort') },
        days: { full: t('res.tabDays') },
        sources: { full: t('res.tabSources'), short: t('res.tabSourcesShort') }
    };

    const shellEl = view.querySelector<HTMLElement>('.tp-result-shell');
    shellEl?.classList.toggle('is-timeline-view', isTimelineView);

    const headerBar = view.querySelector<HTMLElement>('trip-header-bar');
    if (headerBar) {
        setAttrIfChanged(headerBar, 'origin', plan.request.origin);
        setAttrIfChanged(headerBar, 'destination', plan.request.destination);
        setAttrIfChanged(headerBar, 'route-label', formatHeaderRouteLabel(plan));
        setAttrIfChanged(headerBar, 'dates', summaryDates);
        setAttrIfChanged(headerBar, 'days', String(plan.request.days));
        setAttrIfChanged(headerBar, 'days-label', t('res.metaDays'));
        setAttrIfChanged(headerBar, 'guests', String(totalGuests));
        setAttrIfChanged(headerBar, 'guests-label', t('res.metaGuests'));
        setAttrIfChanged(headerBar, 'price-mode', view._priceMode);
        setAttrIfChanged(headerBar, 'editing', view._isEditingTripBar ? 'true' : 'false');
        setAttrIfChanged(headerBar, 'back-label', t('res.btnBackHome'));
        setAttrIfChanged(headerBar, 'group-label', t('price.modeGroup'));
        setAttrIfChanged(headerBar, 'per-person-label', t('price.modePerPerson'));
        setAttrIfChanged(headerBar, 'price-mode-aria', t('price.modeAria'));
    }

    const planTabs = view.querySelector<HTMLElement>('trip-plan-tabs');
    if (planTabs) {
        setAttrIfChanged(planTabs, 'view-mode', isTimelineView ? 'timeline' : 'workspace');
        setAttrIfChanged(planTabs, 'active-tab', effectiveTab);
        setAttrIfChanged(planTabs, 'labels-json', JSON.stringify(tabLabels));
        setAttrIfChanged(planTabs, 'nav-aria', t('res.eyebrow'));
        setAttrIfChanged(planTabs, 'scroll-next-aria', t('res.scrollTabsNext'));
        const isBudgetOpen = Boolean(view._isBudgetDialogOpen);
        setAttrIfChanged(planTabs, 'budget-amount', formatVnd(shownBudgetVnd));
        setAttrIfChanged(planTabs, 'budget-label', t('res.tabBudget'));
        setAttrIfChanged(planTabs, 'budget-open', isBudgetOpen ? 'true' : 'false');
        setAttrIfChanged(planTabs, 'budget-tooltip', t(isBudgetOpen ? 'tl.collapseBudget' : 'tl.expandBudget'));
    }

    const summaryStrip = view.querySelector<HTMLElement>('selection-summary-strip');
    if (summaryStrip) {
        summaryStrip.hidden = effectiveTab !== 'map';
        const chosenFlight = getSelectedLegTransport(plan, 'outbound');
        const chosenHotel = (plan.hotels || []).find(h => h.selected) || null;
        const allPlaces = view.getPlaces();
        const pickedFoodCount = allPlaces.filter(p => p.category === 'food' && p.selected).length;
        const pickedPlayCount = allPlaces.filter(p => p.category === 'play' && p.selected).length;
        setAttrIfChanged(summaryStrip, 'aria-label', t('res.tabMap'));
        setAttrIfChanged(summaryStrip, 'flight-text', chosenFlight ? formatTransportShortLabel(chosenFlight) : `✈ ${t('step5.flightMissing')}`);
        setAttrIfChanged(summaryStrip, 'flight-ready', chosenFlight ? 'true' : 'false');
        setAttrIfChanged(summaryStrip, 'hotel-text', `🏨 ${chosenHotel ? chosenHotel.name : t('step5.hotelMissing')}`);
        setAttrIfChanged(summaryStrip, 'hotel-ready', chosenHotel ? 'true' : 'false');
        setAttrIfChanged(summaryStrip, 'food-text', `🍜 ${pickedFoodCount} ${t('step5.foodsUnit')}`);
        setAttrIfChanged(summaryStrip, 'food-ready', pickedFoodCount > 0 ? 'true' : 'false');
        setAttrIfChanged(summaryStrip, 'play-text', `📍 ${pickedPlayCount} ${t('step5.activitiesUnit')}`);
        setAttrIfChanged(summaryStrip, 'play-ready', pickedPlayCount > 0 ? 'true' : 'false');
    }

    const editHero = view.querySelector<HTMLElement>('.tp-hero-card.is-compact');
    if (editHero) editHero.hidden = !view._isEditingTripBar;

    const layoutEl = view.querySelector<HTMLElement>('.tp-workspace-layout');
    if (layoutEl) {
        layoutEl.classList.toggle('is-rail-left', view._tlBudgetSide === 'left');
        layoutEl.classList.toggle('is-rail-right', view._tlBudgetSide !== 'left');
        layoutEl.classList.toggle('is-rail-collapsed', view._isBudgetRailCollapsed);
    }

    const hasMobileMap = shouldShowMobileMapControl(view, effectiveTab);
    const tabPanelEl = view.querySelector<HTMLElement>('.tp-tab-panel');
    if (tabPanelEl) {
        tabPanelEl.classList.toggle('is-mobile-map-mode', view._isMobileMapMode && hasMobileMap);
        setAttrIfChanged(tabPanelEl, 'aria-labelledby', `tp-tab-${effectiveTab}`);
    }

    const dockEl = view.querySelector<HTMLElement>('.tp-mobile-map-dock');
    const fabBtn = view.querySelector<HTMLButtonElement>('.tp-mobile-map-fab');
    if (dockEl) dockEl.hidden = !hasMobileMap;
    if (fabBtn) {
        fabBtn.hidden = !hasMobileMap;
        setAttrIfChanged(fabBtn, 'aria-pressed', view._isMobileMapMode ? 'true' : 'false');
        const fabLabel = t(view._isMobileMapMode ? 'mob.fabList' : 'mob.fabMap');
        const labelSpan = fabBtn.querySelector<HTMLElement>('[data-bind="fab-label"]');
        if (labelSpan) {
            if (labelSpan.textContent !== fabLabel) labelSpan.textContent = fabLabel;
        } else if (fabBtn.textContent !== fabLabel) {
            fabBtn.textContent = fabLabel;
        }
    }
}
