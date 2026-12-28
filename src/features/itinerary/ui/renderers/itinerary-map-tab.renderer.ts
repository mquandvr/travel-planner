import {
    CLOSE_ICON_SVG,
    buildHotelStayContext,
    extractQuickAreaPills,
    getDisplayPlaceName,
    matchesSelectedAreaKey,
    renderDaySelectorPills,
    renderFilterChipGroup,
    renderFilterSummaryBar,
    renderMobileMapChip,
    renderSplitMapOverlayChrome,
    renderTripPlaceCard
} from '../../../../common';
import { currentLang, escapeHtml, t } from '../../../../core';
import type { OptimizedDayRoute, TripPlace, TripPlan } from '../../../../core';
import { getPlaceDays } from '../../domain/route-optimizer';
import { checkOpeningStatus, getDestinationTimeZone } from '../../domain/timezone-hours.helper';
import { enrichPlaceMeta } from '../../domain/place-media.helper';
import { DAY_COLORS } from '../../../map';
import {
    dayColorFor,
    filterMapTabPlaces,
    renderMapAtlasHeader,
    renderMapDayRouteOptions,
    renderMapRouteSummaryStrip,
    type PlaceFilter,
    type PlaceHoursFilter
} from './itinerary-map-tab-sections.renderer';
import { renderSurfaceListSidebar } from './surface-sidebar.renderer';

export { dayColorFor };
export type { PlaceFilter, PlaceHoursFilter };

export interface MapPlannerTabOptions {
    activeDay: number;
    activeCategory: PlaceFilter;
    focusedPlaceId?: string | null;
    searchQuery?: string;
    hoursFilter?: PlaceHoursFilter;
    isSplitMap?: boolean;
    isSplitCollapsed?: boolean;
    activeArea?: string;
}

export function renderMapPlannerTab(
    plan: TripPlan,
    places: TripPlace[],
    routes: OptimizedDayRoute[],
    opts: MapPlannerTabOptions
): string {
    const {
        activeDay,
        activeCategory,
        focusedPlaceId = null,
        searchQuery = '',
        hoursFilter = 'all',
        isSplitMap = true,
        isSplitCollapsed = false,
        activeArea = ''
    } = opts;
    const lang = currentLang();
    const destCity = plan.request.destination;
    const hotelStay = buildHotelStayContext(plan.request);
    const destTz = getDestinationTimeZone(destCity);
    const totalDays = Math.max(1, plan.request.days || routes.length || 1);
    const statusById = new Map(places.map(p => [p.id, checkOpeningStatus(p.openHours, destTz, undefined, lang)]));
    const countByCat = (cat: PlaceFilter) =>
        cat === 'all' ? places.length : (cat === 'selected' ? places.filter(p => p.selected).length : places.filter(p => p.category === cat).length);
    const openNowCount = places.filter(p => {
        const st = statusById.get(p.id);
        return st && (st.code === 'open' || st.code === 'closing_soon' || st.code === 'open_24h');
    }).length;
    const lateNightCount = places.filter(p => statusById.get(p.id)?.isLateNight).length;

    const categories = ([
        { key: 'all' as const, label: t('map.filterAll'), count: countByCat('all') },
        { key: 'selected' as const, label: t('map.filterSelected'), count: countByCat('selected') },
        { key: 'hotel' as const, label: t('map.cat.hotel'), count: countByCat('hotel') },
        { key: 'food' as const, label: t('map.cat.food'), count: countByCat('food') },
        { key: 'play' as const, label: t('map.cat.play'), count: countByCat('play') },
        { key: 'station' as const, label: t('map.cat.station'), count: countByCat('station') },
        { key: 'airport' as const, label: t('map.cat.airport'), count: countByCat('airport') }
    ]).filter(cat => cat.key === 'all' || cat.key === 'selected' || cat.count > 0);

    const q = searchQuery.trim();
    const areaPills = extractQuickAreaPills(places, activeArea, lang);
    const filteredPlaces = filterMapTabPlaces(places, { activeCategory, hoursFilter, query: q, statusById })
        .filter(p => matchesSelectedAreaKey(p.area, activeArea));
    const activeRoute = activeDay > 0 ? routes.find(r => r.day === activeDay) : null;
    const visibleRoutes = activeRoute ? [activeRoute] : routes;
    const dayPref = activeDay > 0 ? (plan.dayRoutePrefs?.[activeDay] || {}) : {};
    const selectedPlaces = places.filter(p => p.selected);

    const sortedFiltered = [...filteredPlaces].sort((a, b) => Number(b.selected) - Number(a.selected));
    const mapSummaryParts: string[] = [];
    if (q) mapSummaryParts.push(`“${q}”`);
    if (activeCategory !== 'all') mapSummaryParts.push(categories.find(c => c.key === activeCategory)?.label || activeCategory);
    if (hoursFilter !== 'all') mapSummaryParts.push(t(hoursFilter === 'open_now' ? 'place.filterOpenNow' : 'place.filterLateNight'));
    const mapSummaryText = `${mapSummaryParts.length > 0 ? mapSummaryParts.join(' · ') : t('filter.summaryAll')} (${filteredPlaces.length}/${places.length})`;

    const filterHeaderHtml = `
        <div class="tp-atlas-side-head${isSplitMap ? ' tp-split-top-toolbar tp-split-sticky-bar' : ''}">
            ${renderFilterSummaryBar({ tabKey: 'map', summaryText: mapSummaryText, activeCount: mapSummaryParts.length, expandLabel: t('filter.expandBtn') })}
            <div class="tp-atlas-filter-body">
                <div class="tp-atlas-side-title-row">
                    <h3 id="tp-picker-heading" data-canonical-id="tp-picker-heading" title="${escapeHtml(t('map.pickerTitle'))}">${escapeHtml(t('map.pickerTitle'))}</h3>
                    <button type="button" class="btn btn-sm tp-btn-add-place" id="btn-open-add-place" data-canonical-id="btn-open-add-place">${escapeHtml(t('map.btnAddPlace'))}</button>
                </div>
                <div class="tp-place-search-row">
                    <input type="search" id="tp-place-search" data-canonical-id="tp-place-search" class="tp-place-search"
                        value="${escapeHtml(searchQuery)}" placeholder="${escapeHtml(t('map.searchPh'))}" aria-label="${escapeHtml(t('map.searchPh'))}">
                    <button type="button" class="btn btn-accent btn-sm tp-btn-place-search" data-place-search-submit="1">${escapeHtml(t('filter.searchBtn'))}</button>
                </div>
                <div class="tp-single-chip-row">
                    ${renderFilterChipGroup({
                        items: categories, dataAttr: 'data-place-cat', activeValue: activeCategory,
                        ariaLabel: t('map.catFilterAria'), listClass: 'tp-cat-filters', chipClass: 'tp-cat-btn',
                        trailingHtml: renderMobileMapChip({ surface: 'map', label: t('map.showOnMap') })
                    })}
                    ${renderFilterChipGroup({
                        items: [
                            { key: 'open_now', label: t('place.filterOpenNow'), count: openNowCount, value: hoursFilter === 'open_now' ? 'all' : 'open_now', isActive: hoursFilter === 'open_now' },
                            { key: 'late_night', label: t('place.filterLateNight'), count: lateNightCount, value: hoursFilter === 'late_night' ? 'all' : 'late_night', isActive: hoursFilter === 'late_night' }
                        ],
                        dataAttr: 'data-place-hours', ariaLabel: t('map.filterGroupHours'),
                        listClass: 'tp-hours-filters', chipClass: 'tp-hours-chip', isPressable: true
                    })}
                </div>
            </div>
        </div>`;

    const listHtml = `
        <ul class="tp-place-list" id="tp-place-list" data-canonical-id="tp-place-list">
            ${filteredPlaces.length === 0 ? `
                <li class="tp-place-empty"><p class="tp-muted">${escapeHtml(t('map.emptyManual'))}</p></li>
            ` : sortedFiltered.map(place => {
                const assignedDays = getPlaceDays(place, totalDays);
                const isSelectedAny = assignedDays.length > 0;
                const isFocused = focusedPlaceId === place.id;
                const isCheckedForView = activeDay > 0 ? assignedDays.includes(activeDay) : isSelectedAny;
                const isCurrentDay = activeDay > 0 && assignedDays.includes(activeDay);
                const isOtherDay = activeDay > 0 && isSelectedAny && !assignedDays.includes(activeDay);
                const rowCls = ['tp-place-row', isSelectedAny ? 'is-selected' : '', isFocused ? 'is-focused' : '', isCurrentDay ? 'is-current-day' : '', isOtherDay ? 'is-other-day' : ''].filter(Boolean).join(' ');
                const leadDay = isCurrentDay ? activeDay : (assignedDays[0] || place.day || 1);
                const placeColor = isSelectedAny ? dayColorFor(leadDay) : '';
                const dayShort = lang === 'en' ? 'D' : 'N';
                const openSt = statusById.get(place.id);
                const statusCls = openSt?.code === 'open' || openSt?.code === 'open_24h' ? 'is-open'
                    : openSt?.code === 'closing_soon' ? 'is-closing' : openSt?.code === 'closed' ? 'is-closed' : 'is-unknown';
                const meta = enrichPlaceMeta(place, lang);
                const placeInput = {
                    name: place.name, address: place.address, addressEn: place.addressEn,
                    addressVi: place.addressVi, addressLocal: place.addressLocal, area: place.area,
                    destination: destCity, lat: place.lat, lng: place.lng, googlePlaceId: place.googlePlaceId,
                    hotelStay: place.category === 'hotel' ? hotelStay : undefined, bilingual: place.bilingual
                };
                const displayName = getDisplayPlaceName(placeInput, lang);
                return `
                <li class="${rowCls}" data-place-row-id="${escapeHtml(place.id)}"${placeColor ? ` style="--day-color:${placeColor};"` : ''}>
                    ${renderTripPlaceCard({
                        id: place.id, kind: 'place', category: place.category, place: placeInput, lang,
                        layout: isSplitMap ? 'compact' : 'rich', surface: 'map',
                        isSelected: isSelectedAny, isFocused, coverUrl: meta.coverUrl,
                        categoryBadgeLabel: t(`map.cat.${place.category}`), verifiedSource: place.verifiedSource,
                        openStatusLabel: openSt && openSt.code !== 'unknown' ? openSt.label : undefined,
                        openStatusClass: statusCls, ratingText: meta.hasRating ? meta.ratingText : undefined,
                        ratingScale: '5', highlightText: place.highlight, priceNote: place.priceNote,
                        leadingHtml: `<label class="tp-place-check-wrap"><input type="checkbox" name="place-check-${escapeHtml(place.id)}" data-place-toggle="${escapeHtml(place.id)}"${isCheckedForView ? ' checked' : ''} aria-label="${escapeHtml(displayName)}"></label>`,
                        controlsLeadingHtml: renderDaySelectorPills({
                            placeId: place.id, placeName: displayName, totalDays, assignedDays,
                            dayColors: DAY_COLORS, dayShort, label: t('map.dayAssignLabel'),
                            ariaLabel: t('map.assignDayAria'), dayTitlePrefix: t('res.dayPrefix')
                        }),
                        actions: {
                            variant: 'compact',
                            locateAction: { attrName: 'data-place-focus', value: place.id },
                            extraButtonsHtml: [
                                `<button type="button" class="tp-place-edit-btn" data-place-edit="${escapeHtml(place.id)}" aria-label="${escapeHtml(t('map.editPlaceAria'))}: ${escapeHtml(displayName)}">✎</button>`,
                                `<button type="button" class="tp-place-del-btn tp-close-btn is-compact" data-place-remove="${escapeHtml(place.id)}" aria-label="${escapeHtml(t('map.removeCustomAria'))}: ${escapeHtml(displayName)}" title="${escapeHtml(t('map.removeCustomAria'))}">${CLOSE_ICON_SVG}</button>`
                            ]
                        }
                    })}
                </li>`;
            }).join('')}
        </ul>`;

    const mapCanvasHtml = `
        <div class="tp-atlas-canvas tp-split-map-col">
            ${isSplitMap ? renderSplitMapOverlayChrome({
                surface: 'map', closeLabel: t('map.closeMap'), collapseLabel: t('map.collapseList'),
                expandLabel: t('map.expandList'), isListCollapsed: isSplitCollapsed, areaPills,
                areaAriaLabel: t('map.areaPillsAria'), allAreasLabel: t('map.allAreas')
            }) : ''}
            <map-panel visible="true">
                <tp-trip-map id="el-trip-map" data-canonical-id="el-trip-map"></tp-trip-map>
            </map-panel>
        </div>`;

    const surfaceCls = ['tp-atlas-workspace tp-split-surface', isSplitMap ? 'is-split-map' : 'is-list-mode', isSplitCollapsed && isSplitMap ? 'is-list-collapsed' : ''].filter(Boolean).join(' ');

    return `
    <div class="${surfaceCls}" data-split-surface="map">
        ${renderMapAtlasHeader(routes, activeDay)}
        ${renderMapDayRouteOptions(activeDay, selectedPlaces, dayPref)}
        ${isSplitMap ? `
            <div class="tp-atlas-frame tp-split-grid">
                ${filterHeaderHtml}
                <aside class="tp-atlas-sidebar tp-split-list-col" aria-labelledby="tp-picker-heading">${listHtml}</aside>
                ${mapCanvasHtml}
            </div>
        ` : `
            <div class="tp-atlas-frame tp-list-desktop-grid">
                ${renderSurfaceListSidebar({
                    surface: 'map', destination: destCity, countLabel: `${filteredPlaces.length}/${places.length}`,
                    popularItems: [
                        { label: t('place.filterOpenNow'), count: openNowCount, dataAttr: 'data-place-hours', value: hoursFilter === 'open_now' ? 'all' : 'open_now', isActive: hoursFilter === 'open_now' },
                        { label: t('place.filterLateNight'), count: lateNightCount, dataAttr: 'data-place-hours', value: hoursFilter === 'late_night' ? 'all' : 'late_night', isActive: hoursFilter === 'late_night' }
                    ],
                    categoryItems: categories.map(c => ({ label: c.label, count: c.count, dataAttr: 'data-place-cat', value: c.key, isActive: activeCategory === c.key })),
                    areaPills
                })}
                <aside class="tp-atlas-sidebar" aria-labelledby="tp-picker-heading">${filterHeaderHtml}${listHtml}</aside>
            </div>
            ${mapCanvasHtml}
        `}
        ${renderMapRouteSummaryStrip(visibleRoutes, lang)}
    </div>`;
}
