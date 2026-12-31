import {
    CLOSE_ICON_SVG,
    buildHotelStayContext,
    extractQuickAreaPills,
    getDisplayPlaceName,
    getItemImageState,
    matchesSelectedAreaKey,
    renderDaySelectorPills,
    renderDesktopFilterStrip,
    renderDesktopMapToggleBtn,
    renderDesktopWorkspaceToolbarShell,
    renderDesktopWorkspaceTopBar,
    renderFilterChipGroup,
    renderSplitMapOverlayChrome,
    renderTripPlaceCard
} from '../../../../common';
import { currentLang, escapeHtml, getActiveUiPlatform, t } from '../../../../core';
import type { OptimizedDayRoute, TripPlace, TripPlan, UiPlatform } from '../../../../core';
import { boundsContains, type GeoBounds } from '../../../hotel';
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
import { renderPlaceFilterBar } from './place-filter-bar.helper';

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
    activeBounds?: GeoBounds | null;
    platform?: UiPlatform;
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
        activeArea = '',
        activeBounds = null
    } = opts;
    const lang = currentLang();
    const platform = opts.platform ?? getActiveUiPlatform();
    const isDesktopPlatform = platform === 'desktop';
    const destCity = plan.request.destination;
    const hotelStay = buildHotelStayContext(plan.request);
    const destTz = getDestinationTimeZone(destCity);
    const totalDays = Math.max(1, plan.request.days || routes.length || 1);
    const areaPills = extractQuickAreaPills(places, activeArea, lang);
    const scopedPlaces = places
        .filter(p => matchesSelectedAreaKey(p.area, activeArea))
        .filter(p => (!isSplitMap || activeArea || !activeBounds || boundsContains(activeBounds, p.lat, p.lng)));
    const statusById = new Map(places.map(p => [p.id, checkOpeningStatus(p.openHours, destTz, undefined, lang)]));
    const countByCat = (cat: PlaceFilter) => {
        if (cat === 'all') return scopedPlaces.length;
        if (cat === 'selected') return scopedPlaces.filter(p => p.selected).length;
        if (cat === 'unassigned') return scopedPlaces.filter(p => !p.selected && getPlaceDays(p, totalDays).length === 0).length;
        return scopedPlaces.filter(p => p.category === cat).length;
    };
    const openNowCount = scopedPlaces.filter(p => {
        const st = statusById.get(p.id);
        return st && (st.code === 'open' || st.code === 'closing_soon' || st.code === 'open_24h');
    }).length;
    const lateNightCount = scopedPlaces.filter(p => statusById.get(p.id)?.isLateNight).length;

    const categories = ([
        { key: 'all' as const, label: t('map.filterAll'), count: countByCat('all') },
        { key: 'unassigned' as const, label: t('map.filterUnassigned'), count: countByCat('unassigned') },
        { key: 'selected' as const, label: t('map.filterSelected'), count: countByCat('selected') },
        { key: 'hotel' as const, label: t('map.cat.hotel'), count: countByCat('hotel') },
        { key: 'food' as const, label: t('map.cat.food'), count: countByCat('food') },
        { key: 'play' as const, label: t('map.cat.play'), count: countByCat('play') },
        { key: 'station' as const, label: t('map.cat.station'), count: countByCat('station') },
        { key: 'airport' as const, label: t('map.cat.airport'), count: countByCat('airport') }
    ]).filter(cat => cat.key === 'all' || cat.key === 'unassigned' || cat.key === 'selected' || cat.count > 0);

    const q = searchQuery.trim();
    const filteredPlaces = filterMapTabPlaces(scopedPlaces, { activeCategory, hoursFilter, query: q, statusById });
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

    const desktopDayPillsHtml = `
        <div class="tp-day-pills" role="group" aria-label="${escapeHtml(t('map.dayFilterAria'))}">
            <button type="button" class="tp-pill${activeDay === 0 ? ' is-active' : ''}" data-map-day="0">${escapeHtml(t('res.allDays'))}</button>
            ${routes.map(r => `<button type="button" class="tp-pill has-day-color${activeDay === r.day ? ' is-active' : ''}" data-map-day="${r.day}" style="--day-color:${dayColorFor(r.day)};">${escapeHtml(t('res.dayPrefix'))} ${r.day} (${r.stops.length})</button>`).join('')}
        </div>`;

    const filterBarHtml = isDesktopPlatform
        ? renderDesktopWorkspaceToolbarShell({
            surface: 'map',
            isSplitMap,
            extraClass: 'tp-place-filter-shell',
            topBarHtml: renderDesktopWorkspaceTopBar({
                surface: 'map',
                leftHtml: `
                    <h3 class="sr-only" id="tp-picker-heading" data-canonical-id="tp-picker-heading">${escapeHtml(t('map.pickerTitle'))}</h3>
                    ${desktopDayPillsHtml}
                    <input type="search" id="tp-place-search" data-canonical-id="tp-place-search" class="tp-place-search"
                        value="${escapeHtml(searchQuery)}" placeholder="${escapeHtml(t('map.searchPh'))}" aria-label="${escapeHtml(t('map.searchPh'))}">`,
                rightHtml: `
                    <button type="button" class="btn btn-sm tp-btn-add-place" id="btn-open-add-place" data-canonical-id="btn-open-add-place">${escapeHtml(t('map.btnAddPlace'))}</button>
                    <button type="button" class="btn btn-sm" id="btn-map-optimize">${escapeHtml(t('map.btnOptimize'))}</button>
                    <button type="button" class="btn btn-accent btn-sm" id="btn-map-apply">${escapeHtml(t('map.btnApplyDays'))}</button>
                    ${renderDesktopMapToggleBtn({ surface: 'map', isMapOpen: isSplitMap, showLabel: t('map.btnShowMap'), closeLabel: t('map.closeMap') })}`
            }),
            filterStripHtml: renderDesktopFilterStrip({
                surface: 'map',
                innerHtml: `
                    ${renderFilterChipGroup({ items: categories, dataAttr: 'data-place-cat', activeValue: activeCategory, ariaLabel: t('map.catFilterAria'), listClass: 'tp-cat-filters', chipClass: 'tp-cat-btn' })}
                    ${renderFilterChipGroup({
                        items: [
                            { key: 'open_now', label: t('place.filterOpenNow'), count: openNowCount, value: hoursFilter === 'open_now' ? 'all' : 'open_now', isActive: hoursFilter === 'open_now' },
                            { key: 'late_night', label: t('place.filterLateNight'), count: lateNightCount, value: hoursFilter === 'late_night' ? 'all' : 'late_night', isActive: hoursFilter === 'late_night' }
                        ],
                        dataAttr: 'data-place-hours', ariaLabel: t('map.filterGroupHours'), listClass: 'tp-hours-filters', chipClass: 'tp-hours-chip', isPressable: true
                    })}`
            })
        })
        : renderPlaceFilterBar({
            tabKey: 'map', surface: 'map', headingTitle: t('map.pickerTitle'), summaryText: mapSummaryText,
            activeSummaryCount: mapSummaryParts.length, filteredCount: filteredPlaces.length, totalCount: places.length,
            unitLabel: t('step5.activitiesUnit'), addLabel: t('map.btnAddPlace'), searchQuery,
            searchPlaceholder: t('map.searchPh'), categoryItems: categories, categoryDataAttr: 'data-place-cat',
            activeCategoryValue: activeCategory, hoursFilter, openNowCount, lateNightCount, isSplitMap, platform
        });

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
                const rawPriceNote = String(place.priceNote || '').trim();
                const localizedPriceNote = /^mi[eễ]n\s*ph[ií]$|^free$/i.test(rawPriceNote) ? t('tl.freeLabel') : place.priceNote;
                return `
                <li class="${rowCls}" data-place-row-id="${escapeHtml(place.id)}"${placeColor ? ` style="--day-color:${placeColor};"` : ''}>
                    ${renderTripPlaceCard({
                        id: place.id, kind: 'place', category: place.category, place: placeInput, lang, platform,
                        layout: isSplitMap ? 'compact' : 'rich', surface: 'map',
                        isSelected: isSelectedAny, isFocused, coverUrl: meta.coverUrl, images: meta.images, imageState: getItemImageState(`place:${place.id}`),
                        categoryBadgeLabel: t(`map.cat.${place.category}`), verifiedSource: place.verifiedSource,
                        openStatusLabel: openSt && openSt.code !== 'unknown' ? openSt.label : undefined,
                        openStatusClass: statusCls, ratingText: meta.hasRating ? meta.ratingText : undefined,
                        ratingScale: '5', highlightText: place.highlight, priceNote: localizedPriceNote,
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
                expandLabel: t('map.expandList'), isListCollapsed: isSplitCollapsed, hideCloseBtn: isDesktopPlatform, areaPills,
                areaAriaLabel: t('map.areaPillsAria'), allAreasLabel: t('map.allAreas')
            }) : ''}
            <map-panel visible="true">
                <tp-trip-map id="el-trip-map" data-canonical-id="el-trip-map"></tp-trip-map>
            </map-panel>
        </div>`;

    const surfaceCls = ['tp-atlas-workspace tp-split-surface', isSplitMap ? 'is-split-map' : 'is-list-mode', isSplitCollapsed && isSplitMap ? 'is-list-collapsed' : ''].filter(Boolean).join(' ');

    return `
    <div class="${surfaceCls}" data-split-surface="map">
        ${isDesktopPlatform ? '' : renderMapAtlasHeader(routes, activeDay)}
        ${renderMapDayRouteOptions(activeDay, selectedPlaces, dayPref)}
        ${isSplitMap ? `
            <div class="tp-atlas-frame tp-split-grid">
                ${filterBarHtml}
                <aside class="tp-atlas-sidebar tp-split-list-col" aria-labelledby="tp-picker-heading"><div class="tp-list-items-wrap">${listHtml}</div><div class="tp-inline-detail-host" hidden></div></aside>
                ${mapCanvasHtml}
            </div>
        ` : `
            ${filterBarHtml}
            <div class="tp-atlas-frame is-list-single-col">
                <aside class="tp-atlas-sidebar" aria-labelledby="tp-picker-heading">${listHtml}</aside>
            </div>
            ${mapCanvasHtml}
        `}
        ${renderMapRouteSummaryStrip(visibleRoutes, lang)}
    </div>`;
}
