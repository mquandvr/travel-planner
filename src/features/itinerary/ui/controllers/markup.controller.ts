import { formatVnd } from '../../../../common';
import { currentLang, escapeHtml, t } from '../../../../core';
import { renderAddPlaceDialog } from '../renderers/add-place-dialog.renderer';
import {
    renderBudgetChecklistRail,
    renderBudgetTab,
    renderDaysTab,
    renderFlightsStep,
    renderHotelsStep,
    renderMissingPrereqNote,
    renderSourcesTab
} from '../renderers/itinerary-days.renderer';
import { formatCompactLocalClock, formatLocalClockNote } from '../../domain/timezone-hours.helper';
import { renderCalendarPopover } from '../../../trip-form';
import { renderCityCombobox } from '../../../trip-form';
import { formatDisplayDate } from '../../../trip-form';
import { renderHotelGalleryDialog } from '../../../hotel';
import { renderMapPlannerTab } from '../renderers/itinerary-map-tab.renderer';
import { renderInlineWeatherBar } from '../renderers/itinerary-weather.renderer';
import type { ItineraryViewElement } from '../itinerary-view.element';
import type { TabKey } from '../itinerary-view.element';

export class MarkupMethods {
    buildMarkup(this: ItineraryViewElement): string {
        const plan = this._plan;
        if (!plan) {
            return `
            <section class="tp-result-shell tp-empty-timeline-shell">
                <div class="tp-view-back-row">
                    <button type="button" class="btn btn-sm tp-back-home-btn" id="btn-back-home">${escapeHtml(t('res.btnBackHome'))}</button>
                </div>
                <div class="tp-empty-state">
                    <h2>${escapeHtml(t('timeline.emptyTitle'))}</h2>
                    <p class="tp-muted">${escapeHtml(t('timeline.emptyDesc'))}</p>
                    <div class="tp-empty-actions">
                        <button type="button" class="btn btn-accent btn-sm" id="btn-empty-go-home">${escapeHtml(t('timeline.btnGoHome'))}</button>
                        <button type="button" class="btn btn-sm" id="btn-empty-new-trip">${escapeHtml(t('timeline.btnStartNew'))}</button>
                    </div>
                </div>
            </section>`;
        }

        const totalGuests = plan.request.adults + plan.request.children;
        const isTimelineView = this._viewMode === 'timeline';
        const effectiveTab: TabKey = isTimelineView
            ? (this._activeTab === 'budget' || this._activeTab === 'sources' ? this._activeTab : 'days')
            : (this._activeTab === 'days' ? 'flights' : this._activeTab);
        const workspaceSteps: Array<{ key: TabKey; label: string; shortLabel?: string }> = [
            { key: 'flights', label: t('res.tabFlights') },
            { key: 'hotels', label: t('res.tabHotels') },
            { key: 'map', label: t('res.tabMap'), shortLabel: t('res.tabMapShort') }
        ];
        const utilityTabs: Array<{ key: TabKey; label: string; shortLabel?: string }> = [
            { key: 'budget', label: t('res.tabBudget'), shortLabel: t('res.tabBudgetShort') },
            { key: 'sources', label: t('res.tabSources'), shortLabel: t('res.tabSourcesShort') }
        ];
        const timelinePrimaryTabs: Array<{ key: TabKey; label: string; shortLabel?: string; isSub?: boolean; isMobileOnly?: boolean }> = [
            { key: 'days', label: t('res.tabDays') },
            { key: 'sources', label: t('res.tabSources'), shortLabel: t('res.tabSourcesShort') },
            { key: 'budget', label: t('res.tabBudget'), shortLabel: t('res.tabBudgetShort'), isMobileOnly: true }
        ];
        const renderTabLabel = (tab: { label: string; shortLabel?: string }) => (
            tab.shortLabel
                ? `<span class="tp-tab-lbl-full">${escapeHtml(tab.label)}</span><span class="tp-tab-lbl-short">${escapeHtml(tab.shortLabel)}</span>`
                : escapeHtml(tab.label)
        );

        const stayOpts = {
            flightFilter: this._flightFilter,
            expandedFlightId: this._expandedFlightId,
            flightPage: this._flightPage,
            isFlightsLoading: this._flightsLoading,
            hotelFilter: this._hotelFilter,
            activePhotoByHotel: this._activePhotoByHotel,
            hotelPage: this._hotelPage,
            isHotelsLoading: this._hotelsLoading,
            focusedHotelId: this._focusedHotelId,
            shouldShowHotelMap: this._showHotelMap,
            priceMode: this._priceMode,
            activeFlightLeg: this._activeFlightLeg,
            regionHotels: this._hotelCache.getHotelsInActiveBounds(),
            outOfBoundsSelected: this._hotelCache.getSelectedOutsideActiveBounds()
        };

        const panelHtml = effectiveTab === 'days'
            ? renderDaysTab(plan, this._activeDay, this._tlFocusedPlaceId, {
                routes: this._routes,
                priceMode: this._priceMode,
                mobilePane: this._tlMobilePane === 'map' ? 'map' : 'schedule'
            })
            : effectiveTab === 'map'
                ? `${renderMissingPrereqNote(plan, 'map')}${renderMapPlannerTab(plan, this.getPlaces(), this._routes, { activeDay: this._mapDay, activeCategory: this._activeCategory, focusedPlaceId: this._focusedPlaceId, searchQuery: this._placeSearch, hoursFilter: this._placeHoursFilter })}`
                : effectiveTab === 'flights'
                    ? renderFlightsStep(plan, stayOpts)
                    : effectiveTab === 'hotels'
                        ? renderHotelsStep(plan, stayOpts)
                        : effectiveTab === 'budget'
                            ? renderBudgetTab(plan, this._priceMode, this._routes)
                            : renderSourcesTab(plan);

        const shownBudgetVnd = this._priceMode === 'perPerson' ? plan.budget.perPersonVnd : plan.budget.totalVnd;
        const summaryDates = `${formatDisplayDate(plan.request.departDate)} – ${formatDisplayDate(plan.request.returnDate)}`;
        const shouldShowMobileMapFab = !isTimelineView && (
            effectiveTab === 'map'
            || (effectiveTab === 'hotels' && this._showHotelMap)
        );
        const leftTabs = isTimelineView ? timelinePrimaryTabs : workspaceSteps;
        const budgetPillHtml = effectiveTab !== 'budget'
            ? `<button type="button" class="tp-budget-pill-toggle${!this._isBudgetRailCollapsed ? ' is-open' : ''}" id="btn-toggle-budget-rail" aria-expanded="${!this._isBudgetRailCollapsed ? 'true' : 'false'}" title="${escapeHtml(t(this._isBudgetRailCollapsed ? 'tl.expandBudget' : 'tl.collapseBudget'))}"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12V7H5a2 2 0 0 1 0-4h14v4"/><path d="M3 5v14a2 2 0 0 0 2 2h16v-5"/><path d="M18 12a2 2 0 0 0 0 4h4v-4Z"/></svg><span>${escapeHtml(t('res.tabBudget'))}: <strong class="tp-mono">${escapeHtml(formatVnd(shownBudgetVnd))}</strong></span><span class="tp-budget-pill-caret" aria-hidden="true">▾</span></button>`
            : '';

        return `
        <section class="tp-result-shell${isTimelineView ? ' is-timeline-view' : ''}" aria-labelledby="tp-res-headline">
            <div class="tp-trip-sticky-bar${this._editingTripBar ? ' is-editing' : ''}">
                <div class="tp-trip-summary-row">
                    <div class="tp-trip-summary-lead">
                        <button type="button" class="tp-back-icon-btn" id="btn-back-home"
                            aria-label="${escapeHtml(t('res.btnBackHome'))}"
                            title="${escapeHtml(t('res.btnBackHome'))}">
                            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5"/><path d="M12 19l-7-7 7-7"/></svg>
                        </button>
                        <div class="tp-trip-summary-text">
                            <h2 id="tp-res-headline">${escapeHtml(plan.request.origin)} → ${escapeHtml(plan.request.destination)}</h2>
                            <p class="tp-trip-summary-meta tp-mono">
                                <span>${escapeHtml(summaryDates)}</span>
                                <span aria-hidden="true">·</span>
                                <span>${plan.request.days} ${escapeHtml(t('res.metaDays'))}</span>
                                <span aria-hidden="true">·</span>
                                <span>${totalGuests} ${escapeHtml(t('res.metaGuests'))}</span>
                            </p>
                        </div>
                    </div>
                    <div class="tp-trip-summary-right">
                        <div class="tp-price-mode-toggle is-display-bar" role="group" aria-label="${escapeHtml(t('price.modeAria'))}">
                            <button type="button" class="tp-price-mode-btn${this._priceMode === 'group' ? ' is-active' : ''}" data-price-mode="group">${escapeHtml(t('price.modeGroup'))}</button>
                            <button type="button" class="tp-price-mode-btn${this._priceMode === 'perPerson' ? ' is-active' : ''}" data-price-mode="perPerson">${escapeHtml(t('price.modePerPerson'))}</button>
                        </div>
                        <span class="tp-trip-local-clock tp-mono" data-local-clock-dest="${escapeHtml(plan.request.destination)}" title="${escapeHtml(formatLocalClockNote(plan.request.destination, currentLang()))}">${escapeHtml(formatCompactLocalClock(plan.request.destination, currentLang()))}</span>
                    </div>
                </div>
            </div>

            <header class="tp-hero-card is-compact"${this._editingTripBar ? '' : ' hidden'}>
                <form class="tp-inline-trip-bar" id="tp-inline-trip-form" novalidate>
                    ${renderCityCombobox({
                        id: 'tp-inline-origin',
                        label: t('form.origin'),
                        value: plan.request.origin,
                        placeholder: t('form.originPh')
                    })}
                    <button type="button" class="btn btn-sm tp-city-swap-btn" id="btn-inline-swap-city" aria-label="${escapeHtml(t('city.swapAria'))}" title="${escapeHtml(t('city.swapAria'))}">⇄</button>
                    ${renderCityCombobox({
                        id: 'tp-inline-dest',
                        label: t('form.destination'),
                        value: plan.request.destination,
                        placeholder: t('form.destinationPh')
                    })}
                    <div class="tp-inline-field is-date">
                        <label for="tp-inline-depart-display">${escapeHtml(t('wx.departLabel'))}</label>
                        <div class="tp-date-input-wrap tp-inline-date-wrap">
                            <input type="hidden" id="tp-inline-depart" value="${escapeHtml(plan.request.departDate)}">
                            <input type="text" id="tp-inline-depart-display" inputmode="none" readonly autocomplete="off"
                                value="${escapeHtml(formatDisplayDate(plan.request.departDate))}" placeholder="dd/MM/yyyy"
                                aria-label="${escapeHtml(t('wx.departLabel'))} (dd/MM/yyyy)">
                            <button type="button" class="tp-date-trigger" data-inline-cal="depart" aria-label="${escapeHtml(t('form.calOpenDepart'))}">📅</button>
                        </div>
                    </div>
                    <div class="tp-inline-field is-date">
                        <label for="tp-inline-return-display">${escapeHtml(t('wx.returnLabel'))}</label>
                        <div class="tp-date-input-wrap tp-inline-date-wrap">
                            <input type="hidden" id="tp-inline-return" value="${escapeHtml(plan.request.returnDate)}">
                            <input type="text" id="tp-inline-return-display" inputmode="none" readonly autocomplete="off"
                                value="${escapeHtml(formatDisplayDate(plan.request.returnDate))}" placeholder="dd/MM/yyyy"
                                aria-label="${escapeHtml(t('wx.returnLabel'))} (dd/MM/yyyy)">
                            <button type="button" class="tp-date-trigger" data-inline-cal="return" aria-label="${escapeHtml(t('form.calOpenReturn'))}">📅</button>
                        </div>
                    </div>
                    <label class="tp-inline-field is-num">
                        <span>${escapeHtml(t('res.inlineDays'))}</span>
                        <input type="text" id="tp-inline-days-display" class="tp-days-readonly" readonly tabindex="-1" value="${plan.request.days}">
                    </label>
                    <label class="tp-inline-field is-num">
                        <span>${escapeHtml(t('form.adults'))}</span>
                        <input type="number" id="tp-inline-adults" min="1" max="12" value="${plan.request.adults}">
                    </label>
                    <label class="tp-inline-field is-num">
                        <span>${escapeHtml(t('form.children'))}</span>
                        <input type="number" id="tp-inline-children" min="0" max="8" value="${plan.request.children}">
                    </label>
                    <button type="submit" class="btn btn-sm btn-accent" id="btn-inline-trip-apply">${escapeHtml(t('res.inlineApply'))}</button>
                </form>
                <div id="tp-inline-cal-host">${renderCalendarPopover(this._inlineCal, plan.request.departDate, plan.request.returnDate)}</div>
            </header>

            <div class="tp-tabs-scroll-wrap">
                <div class="tp-tabs${isTimelineView ? ' has-inline-wx' : ''}">
                    <div class="tp-tabs-group" role="tablist" aria-label="${escapeHtml(t('res.eyebrow'))}">
                        ${leftTabs.map(tab => {
                            const subCls = 'isSub' in tab && tab.isSub ? ' is-sub' : '';
                            const mobCls = 'isMobileOnly' in tab && tab.isMobileOnly ? ' tp-tab-budget-mobile-only' : '';
                            return `
                            <button type="button" role="tab" id="tp-tab-${tab.key}"
                                class="tp-tab${subCls}${mobCls}${effectiveTab === tab.key ? ' is-active' : ''}"
                                aria-selected="${effectiveTab === tab.key ? 'true' : 'false'}"
                                aria-controls="tp-tabpanel"
                                data-tab="${tab.key}">
                                ${renderTabLabel(tab)}
                            </button>`;
                        }).join('')}
                    </div>
                    ${isTimelineView ? `<div class="tp-tabs-right-cluster">${renderInlineWeatherBar(plan, this._weatherLoading)}${budgetPillHtml}</div>` : `
                    <span class="tp-tabs-divider" aria-hidden="true"></span>
                    <div class="tp-tabs-tools" role="tablist" aria-label="${escapeHtml(t('res.eyebrow'))}">
                        ${utilityTabs.map(tab => `
                            <button type="button" role="tab" id="tp-tab-${tab.key}"
                                class="tp-tab is-tool${tab.key === 'budget' ? ' tp-tab-budget-mobile-only' : ''}${effectiveTab === tab.key ? ' is-active' : ''}"
                                aria-selected="${effectiveTab === tab.key ? 'true' : 'false'}"
                                aria-controls="tp-tabpanel"
                                data-tab="${tab.key}">
                                ${renderTabLabel(tab)}
                            </button>
                        `).join('')}
                    </div>
                    <div class="tp-tabs-right-cluster">${budgetPillHtml}</div>`}
                </div>
                <button type="button" class="tp-tabs-scroll-hint" id="btn-tabs-scroll-next" aria-label="${escapeHtml(t('res.scrollTabsNext'))}">›</button>
            </div>

            <div class="tp-workspace-layout is-rail-${this._tlBudgetSide}${this._isBudgetRailCollapsed && effectiveTab !== 'budget' ? ' is-rail-collapsed' : ''}${effectiveTab === 'budget' ? ' is-budget-tab' : ''}">
                <div class="tp-tab-panel${this._mobileMapMode && shouldShowMobileMapFab ? ' is-mobile-map-mode' : ''}" id="tp-tabpanel" role="tabpanel" aria-labelledby="tp-tab-${effectiveTab}">
                    ${panelHtml}
                </div>
                ${effectiveTab !== 'budget' && !this._isBudgetRailCollapsed ? `
                <aside class="tp-budget-rail" aria-label="${escapeHtml(t('rail.title'))}">
                    ${renderBudgetChecklistRail(plan, this._routes, this._priceMode)}
                </aside>` : ''}
            </div>
            ${shouldShowMobileMapFab ? `
                <button type="button" class="tp-mobile-map-fab" id="btn-mobile-map-fab" aria-pressed="${this._mobileMapMode ? 'true' : 'false'}">
                    ${escapeHtml(t(this._mobileMapMode ? 'mob.fabList' : 'mob.fabMap'))}
                </button>` : ''}
            ${renderHotelGalleryDialog(
                this._galleryHotelId ? (plan.hotels.find(h => h.id === this._galleryHotelId) ?? null) : null,
                this._galleryIdx
            )}
            ${renderAddPlaceDialog(
                this._addPlaceOpen,
                this._activeCategory === 'all' ? 'food' : this._activeCategory,
                plan.request.days,
                this._mapDay > 0 ? this._mapDay : 1,
                this._editingPlaceId ? (this.getPlaces().find(p => p.id === this._editingPlaceId) ?? null) : null,
                plan.request.destination
            )}
        </section>`;
    }
}
