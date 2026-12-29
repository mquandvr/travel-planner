import { formatVnd, renderPlaceDetailDrawerMarkup } from '../../../../common';
import { currentLang, escapeHtml, t } from '../../../../core';
import { findCachedPlaceImageUrlSync } from '../../../../services/place-image-cache.helper';
import { buildDetailedBudgetBreakdown } from '../../domain/budget-detail.helper';
import { buildPlaceDetailViewModel } from '../../domain/place-detail.helper';
import { renderAddPlaceDialog } from '../renderers/add-place-dialog.renderer';
import {
    renderBudgetChecklistRail,
    renderBudgetFullscreenDialog,
    renderDaysTab,
    renderFlightsStep,
    renderHotelsStep,
    renderMissingPrereqNote,
    renderSourcesTab
} from '../renderers/itinerary-days.renderer';
import { renderCalendarPopover, renderCityCombobox, formatDisplayDate } from '../../../trip-form';
import { formatTransportShortLabel, getSelectedLegTransport } from '../../../transport';
import { renderHotelGalleryDialog } from '../../../hotel';
import { renderMapPlannerTab } from '../renderers/itinerary-map-tab.renderer';
import { renderWeatherFullscreenDialog } from '../renderers/itinerary-weather.renderer';
import { renderPlaceCategoryPickerTab } from '../renderers/place-category-picker.renderer';
import { renderNotebookBridgeDialog } from '../../../notebook-bridge';
import {
    buildKeepAliveContainersHtml,
    resolveEffectiveTab,
    shouldShowMobileMapControl
} from './keep-alive.helper';
import type { ItineraryViewElement, TabKey } from '../itinerary-view.element';

const MAP_ICON_SVG = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6"/><line x1="8" y1="2" x2="8" y2="18"/><line x1="16" y1="6" x2="16" y2="22"/></svg>';

export class MarkupMethods {
    buildTabPanelHtml(this: ItineraryViewElement, effectiveTab: TabKey): string {
        const plan = this._plan;
        if (!plan) return '';
        if (effectiveTab === 'days') {
            return renderDaysTab(plan, this._activeDay, this._tlFocusedPlaceId, {
                routes: this._routes,
                priceMode: this._priceMode,
                mobilePane: this._tlMobilePane === 'map' ? 'map' : 'schedule',
                isSplitMap: this._splitMapOpen.days,
                isSplitCollapsed: this._splitListCollapsed.days,
                activeArea: this._activeAreaBySurface.days
            });
        }
        if (effectiveTab === 'food' || effectiveTab === 'play') {
            return renderPlaceCategoryPickerTab(plan, this.getPlaces(), effectiveTab, {
                subFilter: effectiveTab === 'food' ? this._foodSubFilter : this._playSubFilter,
                focusedPlaceId: this._focusedPlaceId,
                searchQuery: this._placeSearch,
                hoursFilter: this._placeHoursFilter,
                isSplitMap: this._splitMapOpen[effectiveTab],
                isSplitCollapsed: this._splitListCollapsed[effectiveTab],
                activeArea: this._activeAreaBySurface[effectiveTab],
                activeBounds: this._activeBoundsBySurface[effectiveTab],
                minRating: this._placeMinRating,
                foodPriceFilter: this._foodPriceFilter,
                playFreeOnly: this._isPlayFreeOnly,
                placeSort: this._placeSort,
                priceMode: this._priceMode
            });
        }
        if (effectiveTab === 'map') {
            return `${renderMissingPrereqNote(plan, 'map')}${renderMapPlannerTab(plan, this.getPlaces(), this._routes, {
                activeDay: this._mapDay,
                activeCategory: this._activeCategory,
                focusedPlaceId: this._focusedPlaceId,
                searchQuery: this._placeSearch,
                hoursFilter: this._placeHoursFilter,
                isSplitMap: this._splitMapOpen.map,
                isSplitCollapsed: this._splitListCollapsed.map,
                activeArea: this._activeAreaBySurface.map,
                activeBounds: this._activeBoundsBySurface.map
            })}`;
        }
        if (effectiveTab === 'sources') {
            return renderSourcesTab(plan);
        }
        const stayOpts = {
            flightFilter: this._flightFilter, trainFilter: this._trainFilter, activeTransportMode: this._activeTransportMode,
            focusedTrainId: this._focusedTrainId, expandedFlightId: this._expandedFlightId, flightPage: this._flightPage,
            isFlightsLoading: this._isFlightsLoading, hotelFilter: this._hotelFilter, activePhotoByHotel: this._activePhotoByHotel,
            hotelPage: this._hotelPage, isHotelsLoading: this._isHotelsLoading, focusedHotelId: this._focusedHotelId,
            shouldShowHotelMap: this._shouldShowHotelMap, isSplitCollapsed: this._splitListCollapsed.hotels,
            activeArea: this._activeAreaBySurface.hotels, priceMode: this._priceMode, activeFlightLeg: this._activeFlightLeg,
            regionHotels: this._shouldShowHotelMap ? this._hotelCache.getHotelsInActiveBounds() : this._hotelCache.getAllCached(),
            outOfBoundsSelected: this._shouldShowHotelMap ? this._hotelCache.getSelectedOutsideActiveBounds() : []
        };
        return effectiveTab === 'flights' ? renderFlightsStep(plan, stayOpts) : renderHotelsStep(plan, stayOpts);
    }

    buildBudgetRailHtml(this: ItineraryViewElement, _effectiveTab: TabKey): string {
        return (!this._plan || this._isBudgetRailCollapsed) ? '' : renderBudgetChecklistRail(this._plan, this._routes, this._priceMode);
    }

    buildDialogsHtml(this: ItineraryViewElement, effectiveTab: TabKey): string {
        const plan = this._plan;
        if (!plan) return '';
        const galleryHtml = renderHotelGalleryDialog(this._galleryHotelId ? (plan.hotels.find(h => h.id === this._galleryHotelId) ?? null) : null, this._galleryIdx);
        const defaultAddCat = effectiveTab === 'play' ? 'play' : effectiveTab === 'food' ? 'food' : (this._activeCategory === 'all' || this._activeCategory === 'selected' || this._activeCategory === 'unassigned' ? 'food' : this._activeCategory);
        const addPlaceHtml = renderAddPlaceDialog(this._isAddPlaceOpen, defaultAddCat, plan.request.days, this._mapDay > 0 ? this._mapDay : 1, this._editingPlaceId ? (this.getPlaces().find(p => p.id === this._editingPlaceId) ?? null) : null, plan.request.destination);
        const notebookHtml = renderNotebookBridgeDialog({
            isOpen: this._isNotebookOpen, scope: this._notebookScope, detailLevel: this._notebookDetailLevel,
            activeTab: this._notebookTab, importMode: this._notebookImportMode, progressDefault: this._notebookProgressDefault,
            isSampleVisible: this._isNotebookSampleVisible, isHydrating: this._isNotebookHydrating,
            rawJsonText: this._notebookJsonText, validation: this._notebookValidation, progress: this._notebookProgress,
            context: this.getNotebookPromptContext()
        });
        const budgetDialogHtml = renderBudgetFullscreenDialog(this._isBudgetDialogOpen, plan, this._routes, this._priceMode, this._tlBudgetSide);
        const weatherDialogHtml = renderWeatherFullscreenDialog(this._isWeatherDialogOpen, plan, this._isWeatherLoading);
        const detailModel = this._detailDrawerTarget
            ? buildPlaceDetailViewModel(this._detailDrawerTarget, plan, this._routes, this._priceMode, currentLang(), (name, dest) => findCachedPlaceImageUrlSync(name, dest))
            : null;
        return `${galleryHtml}${addPlaceHtml}${notebookHtml}${budgetDialogHtml}${weatherDialogHtml}${renderPlaceDetailDrawerMarkup(detailModel)}`;
    }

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
        const effectiveTab: TabKey = resolveEffectiveTab(this);
        const tabLabels = {
            flights: { full: t('res.tabFlights'), short: t('res.tabFlightsShort') },
            hotels: { full: t('res.tabHotels'), short: t('res.tabHotelsShort') },
            food: { full: t('res.tabFood'), short: t('res.tabFoodShort') },
            play: { full: t('res.tabPlay'), short: t('res.tabPlayShort') },
            map: { full: t('res.tabMap'), short: t('res.tabMapShort') },
            days: { full: t('res.tabDays') },
            sources: { full: t('res.tabSources'), short: t('res.tabSourcesShort') }
        };
        const chosenFlight = getSelectedLegTransport(plan, 'outbound');
        const chosenHotel = (plan.hotels || []).find(h => h.selected) || null;
        const allPlaces = this.getPlaces();
        const pickedFoodCount = allPlaces.filter(p => p.category === 'food' && p.selected).length;
        const pickedPlayCount = allPlaces.filter(p => p.category === 'play' && p.selected).length;
        const flightSummaryText = chosenFlight ? formatTransportShortLabel(chosenFlight) : `✈ ${t('step5.flightMissing')}`;
        const hotelSummaryText = `🏨 ${chosenHotel ? chosenHotel.name : t('step5.hotelMissing')}`;
        const foodSummaryText = `🍜 ${pickedFoodCount} ${t('step5.foodsUnit')}`;
        const playSummaryText = `📍 ${pickedPlayCount} ${t('step5.activitiesUnit')}`;
        const detailedBudget = buildDetailedBudgetBreakdown(plan, this._routes || [], this._priceMode, currentLang());
        const shownBudgetVnd = detailedBudget.displayedTotalVnd > 0
            ? detailedBudget.displayedTotalVnd
            : (this._priceMode === 'perPerson' ? plan.budget.perPersonVnd : plan.budget.totalVnd);
        const summaryDates = `${formatDisplayDate(plan.request.departDate)} – ${formatDisplayDate(plan.request.returnDate)}`;
        const shouldShowMobileMapFab = shouldShowMobileMapControl(this, effectiveTab);

        return `
        <section class="tp-result-shell${isTimelineView ? ' is-timeline-view' : ''}" aria-labelledby="tp-res-headline">
            <div class="tp-itinerary-sticky-header">
                <trip-header-bar
                    origin="${escapeHtml(plan.request.origin)}"
                    destination="${escapeHtml(plan.request.destination)}"
                    dates="${escapeHtml(summaryDates)}"
                    days="${plan.request.days}"
                    days-label="${escapeHtml(t('res.metaDays'))}"
                    guests="${totalGuests}"
                    guests-label="${escapeHtml(t('res.metaGuests'))}"
                    price-mode="${escapeHtml(this._priceMode)}"
                    editing="${this._isEditingTripBar ? 'true' : 'false'}"
                    back-label="${escapeHtml(t('res.btnBackHome'))}"
                    group-label="${escapeHtml(t('price.modeGroup'))}"
                    per-person-label="${escapeHtml(t('price.modePerPerson'))}"
                    price-mode-aria="${escapeHtml(t('price.modeAria'))}">
                </trip-header-bar>

                <trip-plan-tabs
                    view-mode="${isTimelineView ? 'timeline' : 'workspace'}"
                    active-tab="${escapeHtml(effectiveTab)}"
                    labels-json="${escapeHtml(JSON.stringify(tabLabels))}"
                    nav-aria="${escapeHtml(t('res.eyebrow'))}"
                    scroll-next-aria="${escapeHtml(t('res.scrollTabsNext'))}"
                    budget-amount="${escapeHtml(formatVnd(shownBudgetVnd))}"
                    budget-label="${escapeHtml(t('res.tabBudget'))}"
                    budget-open="${this._isBudgetDialogOpen ? 'true' : 'false'}"
                    budget-tooltip="${escapeHtml(t(this._isBudgetDialogOpen ? 'tl.collapseBudget' : 'tl.expandBudget'))}">
                </trip-plan-tabs>
            </div>

            <selection-summary-strip${effectiveTab === 'map' ? '' : ' hidden'}
                aria-label="${escapeHtml(t('res.tabMap'))}"
                flight-text="${escapeHtml(flightSummaryText)}"
                flight-ready="${chosenFlight ? 'true' : 'false'}"
                hotel-text="${escapeHtml(hotelSummaryText)}"
                hotel-ready="${chosenHotel ? 'true' : 'false'}"
                food-text="${escapeHtml(foodSummaryText)}"
                food-ready="${pickedFoodCount > 0 ? 'true' : 'false'}"
                play-text="${escapeHtml(playSummaryText)}"
                play-ready="${pickedPlayCount > 0 ? 'true' : 'false'}">
            </selection-summary-strip>

            <div class="tp-mobile-map-dock"${shouldShowMobileMapFab ? '' : ' hidden'}>
                <button type="button" class="tp-mobile-map-fab" id="btn-mobile-map-fab" aria-pressed="${this._isMobileMapMode ? 'true' : 'false'}"${shouldShowMobileMapFab ? '' : ' hidden'}>
                    ${MAP_ICON_SVG}<span data-bind="fab-label">${escapeHtml(t(this._isMobileMapMode ? 'mob.fabList' : 'mob.fabMap'))}</span>
                </button>
            </div>

            <header class="tp-hero-card is-compact"${this._isEditingTripBar ? '' : ' hidden'}>
                <form class="tp-inline-trip-bar" id="tp-inline-trip-form" novalidate>
                    ${renderCityCombobox({ id: 'tp-inline-origin', label: t('form.origin'), value: plan.request.origin, placeholder: t('form.originPh') })}
                    <button type="button" class="btn btn-sm tp-city-swap-btn" id="btn-inline-swap-city" aria-label="${escapeHtml(t('city.swapAria'))}" title="${escapeHtml(t('city.swapAria'))}">⇄</button>
                    ${renderCityCombobox({ id: 'tp-inline-dest', label: t('form.destination'), value: plan.request.destination, placeholder: t('form.destinationPh') })}
                    <div class="tp-inline-field is-date">
                        <label for="tp-inline-depart-display">${escapeHtml(t('wx.departLabel'))}</label>
                        <div class="tp-date-input-wrap tp-inline-date-wrap">
                            <input type="hidden" id="tp-inline-depart" value="${escapeHtml(plan.request.departDate)}">
                            <input type="text" id="tp-inline-depart-display" inputmode="none" readonly autocomplete="off" value="${escapeHtml(formatDisplayDate(plan.request.departDate))}" placeholder="dd/MM/yyyy" aria-label="${escapeHtml(t('wx.departLabel'))} (dd/MM/yyyy)">
                            <button type="button" class="tp-date-trigger" data-inline-cal="depart" aria-label="${escapeHtml(t('form.calOpenDepart'))}">📅</button>
                        </div>
                    </div>
                    <div class="tp-inline-field is-date">
                        <label for="tp-inline-return-display">${escapeHtml(t('wx.returnLabel'))}</label>
                        <div class="tp-date-input-wrap tp-inline-date-wrap">
                            <input type="hidden" id="tp-inline-return" value="${escapeHtml(plan.request.returnDate)}">
                            <input type="text" id="tp-inline-return-display" inputmode="none" readonly autocomplete="off" value="${escapeHtml(formatDisplayDate(plan.request.returnDate))}" placeholder="dd/MM/yyyy" aria-label="${escapeHtml(t('wx.returnLabel'))} (dd/MM/yyyy)">
                            <button type="button" class="tp-date-trigger" data-inline-cal="return" aria-label="${escapeHtml(t('form.calOpenReturn'))}">📅</button>
                        </div>
                    </div>
                    <label class="tp-inline-field is-num"><span>${escapeHtml(t('res.inlineDays'))}</span><input type="text" id="tp-inline-days-display" class="tp-days-readonly" readonly tabindex="-1" value="${plan.request.days}"></label>
                    <label class="tp-inline-field is-num"><span>${escapeHtml(t('form.adults'))}</span><input type="number" id="tp-inline-adults" min="1" max="12" value="${plan.request.adults}"></label>
                    <label class="tp-inline-field is-num"><span>${escapeHtml(t('form.children'))}</span><input type="number" id="tp-inline-children" min="0" max="8" value="${plan.request.children}"></label>
                    <button type="submit" class="btn btn-sm btn-accent" id="btn-inline-trip-apply">${escapeHtml(t('res.inlineApply'))}</button>
                </form>
                <div id="tp-inline-cal-host">${renderCalendarPopover(this._inlineCal, plan.request.departDate, plan.request.returnDate)}</div>
            </header>

            <div class="tp-workspace-layout is-rail-${this._tlBudgetSide}${this._isBudgetRailCollapsed ? ' is-rail-collapsed' : ''}">
                <div class="tp-tab-panel${this._isMobileMapMode && shouldShowMobileMapFab ? ' is-mobile-map-mode' : ''}" id="tp-tabpanel" role="tabpanel" aria-labelledby="tp-tab-${effectiveTab}">
                    ${buildKeepAliveContainersHtml(this._viewMode)}
                </div>
                <aside class="tp-budget-rail" id="tp-budget-rail" aria-label="${escapeHtml(t('rail.title'))}"${this._isBudgetRailCollapsed ? ' hidden' : ''}></aside>
            </div>
            <div class="tp-dialogs-host" id="tp-dialogs-host"></div>
        </section>`;
    }
}
