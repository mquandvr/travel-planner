import { morphElementFromHtml, openModalDialogWithScrollLock } from '../../../../common';
import { enhanceCustomSelects } from '../../../../components/app-select';
import { syncGliders } from '../../../../core/ui/glider.helper';
import { renderInlineWeatherBar } from '../renderers/itinerary-weather.renderer';
import type { TripHeaderBarElement } from '../elements/trip-header-bar';
import type { ItineraryViewElement, TabKey } from '../itinerary-view.element';
import {
    activateKeepAlivePane, markTabsDirty, resetKeepAliveState, resolveEffectiveTab,
    syncActivePaneIds, syncShellChrome
} from './keep-alive.helper';
import { syncCollapsedFilterClass } from '../bindings/filter-collapse.helper';
import { closeMobileMapSheet } from '../bindings/bind-split-drawer.helper';
import { closeInPlaceListDetail, syncInPlaceListDetailOnPaneMount } from '../bindings/bind-inline-detail.helper';
import { toggleBudgetRail } from '../bindings/bind-shell-delegation.helper';
import { logPerfPatch, logTabSwitch } from '../../../../services/test-telemetry.service';
import { attachPlaceImageScrollObserver } from './place-image-scroll-queue.helper';
import {
    captureActiveMapViewportsForView,
    syncHotelMapForView,
    syncTripAndTimelineMapsForView
} from './render-maps.helper';

export type DirtyTabScope = 'all' | 'active' | 'none' | TabKey[];

export class RenderMethods {
    switchTab(this: ItineraryViewElement, nextTab: TabKey, shouldScrollTop = false): void {
        if (!this._plan) return;
        if (this._viewMode === 'timeline' && nextTab === 'budget') {
            toggleBudgetRail(this);
            return;
        }
        const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
        closeMobileMapSheet(this);
        closeInPlaceListDetail(this);
        this._activeTab = nextTab;
        this._focusedPlaceId = null;
        this._tripMapView = null;
        this._isMobileMapMode = false;
        this.renderView(`#tp-tab-${nextTab}`, shouldScrollTop, 'none');
        const elapsed = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt;
        logTabSwitch(this._viewMode, nextTab, elapsed);
        if (shouldScrollTop) {
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }
    }

    renderView(
        this: ItineraryViewElement,
        focusSelector?: string,
        shouldSkipScrollRestore = false,
        dirtyScope: DirtyTabScope = 'all'
    ): void {
        if (!this._plan) {
            resetKeepAliveState(this);
            morphElementFromHtml(this, this.buildMarkup());
            this.bindShellEvents();
            return;
        }

        const effectiveTab = resolveEffectiveTab(this);
        const prevWinX = window.scrollX;
        const prevWinY = window.scrollY;
        const existingShell = this.querySelector<HTMLElement>('.tp-result-shell:not(.tp-empty-timeline-shell)');
        const isFreshShell = !existingShell || this._mountedPlanId !== this._plan.id;

        if (isFreshShell) {
            resetKeepAliveState(this);
            morphElementFromHtml(this, this.buildMarkup());
            this._mountedPlanId = this._plan.id;
            this.bindShellEvents();
            const heroEl = this.querySelector<HTMLElement>('.tp-hero-card');
            if (heroEl) enhanceCustomSelects(heroEl);
        } else if (dirtyScope !== 'none') {
            markTabsDirty(this, dirtyScope, effectiveTab);
        }

        const tabPanelEl = this.querySelector<HTMLElement>('.tp-tab-panel');
        if (!tabPanelEl) return;

        const isPaneMounted = this._mountedTabs.has(effectiveTab);
        const shouldMorphPane = !isPaneMounted || this._dirtyTabs.has(effectiveTab);

        if (shouldMorphPane) {
            const activeElId = document.activeElement instanceof HTMLElement ? document.activeElement.id : '';
            const focusedTextId = ['#tp-place-search', '#tp-hotel-search', '#tp-hotel-min-m', '#tp-hotel-max-m'].includes(`#${activeElId}`)
                ? activeElId
                : '';
            const curPane = tabPanelEl.querySelector<HTMLElement>(`:scope > .tp-keep-alive-pane[data-keep-alive-tab="${effectiveTab}"]`);
            const prevListScroll = curPane?.querySelector<HTMLElement>('[data-canonical-id="tp-place-list"], #tp-place-list')?.scrollTop ?? 0;
            const prevHotelListScroll = curPane?.querySelector<HTMLElement>('.tp-hotels-list-col')?.scrollTop ?? 0;
            const prevSplitListScroll = curPane?.querySelector<HTMLElement>('.tp-tl-scroll-col, .tp-split-list-col')?.scrollTop ?? 0;
            const openPopIds = Array.from(curPane?.querySelectorAll<HTMLDetailsElement>('details.tp-filter-pop[open]') ?? [])
                .map(el => el.id)
                .filter(Boolean);

            this.captureActiveMapViewports();
            syncShellChrome(this, effectiveTab);
            const activePane = activateKeepAlivePane(tabPanelEl, effectiveTab);
            if (activePane) {
                morphElementFromHtml(activePane, this.buildTabPanelHtml(effectiveTab));
                this._mountedTabs.add(effectiveTab);
                this._dirtyTabs.delete(effectiveTab);
                syncActivePaneIds(tabPanelEl, effectiveTab);
                for (const popId of openPopIds) {
                    const popEl = activePane.querySelector<HTMLDetailsElement>(`#${popId}`);
                    if (popEl) popEl.open = true;
                }
                this.bindPaneEvents(effectiveTab, activePane);
                syncCollapsedFilterClass(this, effectiveTab, activePane);
                enhanceCustomSelects(activePane);
                const nextList = activePane.querySelector<HTMLElement>('#tp-place-list');
                if (nextList && prevListScroll > 0) nextList.scrollTop = prevListScroll;
                const nextHotelList = activePane.querySelector<HTMLElement>('.tp-hotels-list-col');
                if (nextHotelList && prevHotelListScroll > 0) nextHotelList.scrollTop = prevHotelListScroll;
                const nextSplitList = activePane.querySelector<HTMLElement>('.tp-tl-scroll-col, .tp-split-list-col');
                if (nextSplitList && prevSplitListScroll > 0) nextSplitList.scrollTop = prevSplitListScroll;
                syncInPlaceListDetailOnPaneMount(this, effectiveTab, activePane);
                attachPlaceImageScrollObserver(this, activePane, effectiveTab);
            }
            this.syncMapElement();
            this.syncHotelMapElement();
            if (focusedTextId) {
                const inputEl = this.querySelector<HTMLInputElement>(`#${focusedTextId}`);
                if (inputEl) {
                    inputEl.focus({ preventScroll: true });
                    if (inputEl.type === 'text' || inputEl.type === 'search') {
                        inputEl.setSelectionRange(inputEl.value.length, inputEl.value.length);
                    }
                }
            } else if (focusSelector) {
                const targetEl = this.querySelector<HTMLElement>(focusSelector);
                const focusEl = targetEl?.tagName === 'SELECT'
                    ? (targetEl.closest('.tp-cselect-wrap')?.querySelector<HTMLElement>('.tp-cselect-trigger') ?? targetEl)
                    : targetEl;
                focusEl?.focus({ preventScroll: true });
            }
        } else {
            syncShellChrome(this, effectiveTab);
            const activePane = activateKeepAlivePane(tabPanelEl, effectiveTab);
            syncCollapsedFilterClass(this, effectiveTab, activePane);
            attachPlaceImageScrollObserver(this, activePane, effectiveTab);
            this.invalidateVisibleMaps();
            if (focusSelector) {
                this.querySelector<HTMLElement>(focusSelector)?.focus({ preventScroll: true });
            }
        }

        const headerBar = this.querySelector<TripHeaderBarElement>('trip-header-bar');
        headerBar?.syncWeatherHtml?.(renderInlineWeatherBar(this._plan, this._isWeatherLoading));
        this.syncBudgetRail(effectiveTab);
        this.syncDialogsHost(effectiveTab);
        syncGliders(this);
        this.dispatchEvent(new CustomEvent('tp:view-rendered', { bubbles: true, detail: { scope: this._viewMode, tab: effectiveTab } }));
        logPerfPatch(`itinerary:${this._viewMode}:${effectiveTab}`, 0, { isMorph: shouldMorphPane });

        if (!shouldSkipScrollRestore && !this.closest('[hidden]')) {
            window.scrollTo(prevWinX, prevWinY);
            requestAnimationFrame(() => { if (!this.closest('[hidden]')) window.scrollTo(prevWinX, prevWinY); });
        }
    }

    captureActiveMapViewports(this: ItineraryViewElement): void {
        captureActiveMapViewportsForView(this);
    }

    syncBudgetRail(this: ItineraryViewElement, effectiveTab: TabKey): void {
        const railEl = this.querySelector<HTMLElement>('.tp-budget-rail');
        if (!railEl) return;
        const shouldHide = this._isBudgetRailCollapsed;
        railEl.hidden = shouldHide;
        if (shouldHide) return;
        const nextHtml = this.buildBudgetRailHtml(effectiveTab);
        if (this._lastRailHash !== nextHtml) {
            this._lastRailHash = nextHtml;
            morphElementFromHtml(railEl, nextHtml);
            this.bindBudgetRailEvents(railEl);
        }
    }

    syncDialogsHost(this: ItineraryViewElement, effectiveTab: TabKey): void {
        const hostEl = this.querySelector<HTMLElement>('.tp-dialogs-host, #tp-dialogs-host');
        if (!hostEl) return;
        const hasOpenDialog = Boolean(
            this._isAddPlaceOpen || this._isNotebookOpen
            || this._isBudgetDialogOpen || this._isWeatherDialogOpen || this._detailDrawerTarget
        );
        const nextHtml = hasOpenDialog ? this.buildDialogsHtml(effectiveTab) : '';
        if (this._lastDialogsHash !== nextHtml) {
            this._lastDialogsHash = nextHtml;
            morphElementFromHtml(hostEl, nextHtml);
            if (hasOpenDialog) {
                enhanceCustomSelects(hostEl);
                this.bindDialogsEvents(hostEl);
                this.syncGalleryDialog();
            }
        } else if (hasOpenDialog) {
            this.syncGalleryDialog();
        }
    }

    syncHotelMapElement(this: ItineraryViewElement): void {
        syncHotelMapForView(this);
    }

    syncGalleryDialog(this: ItineraryViewElement): void {
        const dialogConfigs: ReadonlyArray<readonly [string, string]> = [
            ['#tp-add-place-dialog', '.tp-add-body'],
            ['#tp-notebook-bridge-dialog', '.tp-nb-body'],
            ['#tp-budget-fs-dialog', '.tp-budget-fs-body'],
            ['#tp-wx-fs-dialog', '.tp-wx-fs-body'],
            ['#tp-place-detail-drawer', '.tp-drawer-scroll-body']
        ];
        dialogConfigs.forEach(([sel, scrollSelector]) => {
            const dlg = this.querySelector<HTMLDialogElement>(sel);
            if (dlg) openModalDialogWithScrollLock(dlg, { scrollContainerSelector: scrollSelector });
        });
    }

    syncMapElement(this: ItineraryViewElement): void {
        syncTripAndTimelineMapsForView(this);
    }
}
