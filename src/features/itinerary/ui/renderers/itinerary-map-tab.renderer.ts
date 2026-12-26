import {
    CLOSE_ICON_SVG,
    formatFullAddress,
    renderActionCluster,
    renderDaySelectorPills,
    renderFilterChipGroup,
    renderFilterSummaryBar,
    renderSafeImage,
    renderVerifiedBadge
} from '../../../../common';
import { currentLang, escapeHtml, matchesBilingualQuery, t } from '../../../../core';
import type { OptimizedDayRoute, PlaceCategory, TripPlace, TripPlan } from '../../../../core';
import { getCachedBilingualCatalog } from '../../../../services/bilingual-catalog.service';
import { getPlaceDays } from '../../domain/route-optimizer';
import { checkOpeningStatus, getDestinationTimeZone } from '../../domain/timezone-hours.helper';
import { enrichPlaceMeta, getPlaceCategoryIcon } from '../../domain/place-media.helper';
import { buildCopyAddressText, DAY_COLORS, renderCopyAddressButton } from '../../../map';

export function dayColorFor(day: number): string {
    return DAY_COLORS[(Math.max(1, day || 1) - 1) % DAY_COLORS.length];
}

export type PlaceFilter = 'selected' | 'all' | PlaceCategory;
export type PlaceHoursFilter = 'all' | 'open_now' | 'late_night';

export interface MapPlannerTabOptions {
    activeDay: number;
    activeCategory: PlaceFilter;
    focusedPlaceId?: string | null;
    searchQuery?: string;
    hoursFilter?: PlaceHoursFilter;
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
        hoursFilter = 'all'
    } = opts;
    const lang = currentLang();
    const destCity = plan.request.destination;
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
    const bilingualCatalog = q ? getCachedBilingualCatalog() : null;
    const filteredPlaces = places.filter(p => {
        if (activeCategory === 'selected' && !p.selected) return false;
        if (activeCategory !== 'all' && activeCategory !== 'selected' && p.category !== activeCategory) return false;
        if (hoursFilter === 'open_now') {
            const st = statusById.get(p.id);
            if (!st || (st.code !== 'open' && st.code !== 'closing_soon' && st.code !== 'open_24h')) return false;
        } else if (hoursFilter === 'late_night') {
            if (!statusById.get(p.id)?.isLateNight) return false;
        }
        if (!q) return true;
        const dineRec = bilingualCatalog?.dining.find(d => d.id === p.id);
        const attrRec = bilingualCatalog?.attractions.find(a => a.id === p.id);
        return matchesBilingualQuery(q, [
            p.name,
            p.area,
            p.address,
            p.highlight,
            p.signatureItems || [],
            dineRec?.name,
            dineRec?.area,
            dineRec?.address,
            dineRec?.description,
            dineRec?.specialty,
            dineRec?.tags,
            attrRec?.name,
            attrRec?.area,
            attrRec?.address,
            attrRec?.description,
            attrRec?.tags
        ]);
    });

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

    return `
    <div class="tp-atlas-workspace">
        <header class="tp-atlas-bar">
            <div class="tp-day-pills" role="group" aria-label="${escapeHtml(t('map.dayFilterAria'))}">
                <button type="button" class="tp-pill${activeDay === 0 ? ' is-active' : ''}" data-map-day="0">${escapeHtml(t('res.allDays'))}</button>
                ${routes.map(r => {
                    const dc = dayColorFor(r.day);
                    return `
                    <button type="button" class="tp-pill has-day-color${activeDay === r.day ? ' is-active' : ''}" data-map-day="${r.day}" style="--day-color:${dc};">
                        ${escapeHtml(t('res.dayPrefix'))} ${r.day} (${r.stops.length})
                    </button>`;
                }).join('')}
            </div>

            <div class="tp-atlas-bar-right">
                <button type="button" class="btn btn-sm" id="btn-map-optimize">${escapeHtml(t('map.btnOptimize'))}</button>
                <button type="button" class="btn btn-accent btn-sm" id="btn-map-apply">${escapeHtml(t('map.btnApplyDays'))}</button>
            </div>
        </header>

        ${activeDay > 0 ? `
            <div class="tp-day-route-opts">
                <label class="tp-day-opt-field">
                    <span>${escapeHtml(t('map.startPointLabel'))} (${escapeHtml(t('res.dayPrefix'))} ${activeDay})</span>
                    <select id="tp-day-start-select" class="tp-day-start-select">
                        <option value="">${escapeHtml(t('map.startAuto'))}</option>
                        ${selectedPlaces.map(sp => `
                            <option value="${escapeHtml(sp.id)}"${dayPref.startPlaceId === sp.id ? ' selected' : ''}>
                                ${escapeHtml(sp.name)} (${escapeHtml(t(`map.cat.${sp.category}`))})
                            </option>
                        `).join('')}
                    </select>
                </label>
                <label class="tp-check tp-day-opt-check">
                    <input type="checkbox" id="tp-day-return-hotel"${dayPref.returnToHotel ? ' checked' : ''}>
                    <span>${escapeHtml(t('map.returnToHotel'))}</span>
                </label>
            </div>
        ` : ''}

        <div class="tp-atlas-frame">
            <aside class="tp-atlas-sidebar" aria-labelledby="tp-picker-heading">
                <div class="tp-atlas-side-head">
                    ${renderFilterSummaryBar({
                        tabKey: 'map',
                        summaryText: mapSummaryText,
                        activeCount: mapSummaryParts.length,
                        expandLabel: t('filter.expandBtn')
                    })}
                    <div class="tp-atlas-filter-body">
                        <div class="tp-atlas-side-title-row">
                            <h3 id="tp-picker-heading" data-canonical-id="tp-picker-heading" title="${escapeHtml(t('map.pickerTitle'))}">${escapeHtml(t('map.pickerTitle'))}</h3>
                            <button type="button" class="btn btn-sm tp-btn-add-place" id="btn-open-add-place" data-canonical-id="btn-open-add-place">${escapeHtml(t('map.btnAddPlace'))}</button>
                        </div>
                        <div class="tp-place-search-row">
                            <input type="search" id="tp-place-search" data-canonical-id="tp-place-search" class="tp-place-search"
                                value="${escapeHtml(searchQuery)}"
                                placeholder="${escapeHtml(t('map.searchPh'))}"
                                aria-label="${escapeHtml(t('map.searchPh'))}">
                            <button type="button" class="btn btn-accent btn-sm tp-btn-place-search" data-place-search-submit="1">${escapeHtml(t('filter.searchBtn'))}</button>
                        </div>
                        <div class="tp-single-chip-row">
                            ${renderFilterChipGroup({
                                items: categories, dataAttr: 'data-place-cat', activeValue: activeCategory,
                                ariaLabel: t('map.catFilterAria'),
                                listClass: 'tp-cat-filters', chipClass: 'tp-cat-btn'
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
                </div>

                <ul class="tp-place-list" id="tp-place-list" data-canonical-id="tp-place-list">
                    ${filteredPlaces.length === 0 ? `
                        <li class="tp-place-empty">
                            <p class="tp-muted">${escapeHtml(t('map.emptyManual'))}</p>
                        </li>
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
                        const dayShort = currentLang() === 'en' ? 'D' : 'N';
                        const openSt = statusById.get(place.id);
                        const statusCls = openSt?.code === 'open' || openSt?.code === 'open_24h' ? 'is-open'
                            : openSt?.code === 'closing_soon' ? 'is-closing' : openSt?.code === 'closed' ? 'is-closed' : 'is-unknown';
                        const meta = enrichPlaceMeta(place, lang);
                        const displayAddr = formatFullAddress({ address: place.address, area: place.area, name: place.name, destination: destCity });
                        return `
                        <li class="${rowCls}" data-place-row-id="${escapeHtml(place.id)}"${placeColor ? ` style="--day-color:${placeColor};"` : ''}>
                            <trip-item-card kind="place" data-item-id="${escapeHtml(place.id)}" selected="${isSelectedAny ? 'true' : 'false'}" focused="${isFocused ? 'true' : 'false'}">
                            <label class="tp-place-check-wrap">
                                <input type="checkbox" name="place-check-${escapeHtml(place.id)}" data-place-toggle="${escapeHtml(place.id)}"${isCheckedForView ? ' checked' : ''}
                                    aria-label="${escapeHtml(place.name)}">
                            </label>
                            <div class="tp-place-row-content">
                                <button type="button" class="tp-place-row-btn" data-place-focus="${escapeHtml(place.id)}">
                                    <span class="tp-place-row-main">
                                        ${renderSafeImage({
                                            src: meta.coverUrl, alt: place.name, className: 'tp-place-thumb', width: 44, height: 44,
                                            emptyHtml: `<span class="tp-place-thumb tp-place-thumb-empty" aria-hidden="true">${getPlaceCategoryIcon(place.category)}</span>`
                                        })}
                                        <span class="tp-place-row-info">
                                            <span class="tp-place-row-top">
                                                <strong class="tp-place-name">${escapeHtml(place.name)}</strong>
                                                ${renderVerifiedBadge(place.verifiedSource, t('nb.verifiedBadge'))}
                                            </span>
                                            <span class="tp-place-row-sub">
                                                <span class="tp-cat-pill is-${place.category}">${escapeHtml(t(`map.cat.${place.category}`))}</span>
                                                ${openSt && openSt.code !== 'unknown' ? `<span class="tp-open-badge ${statusCls}">${escapeHtml(openSt.label)}</span>` : ''}
                                                ${place.priceNote ? `<span class="tp-mono tp-place-price">${escapeHtml(place.priceNote)}</span>` : ''}
                                            </span>
                                            <span class="tp-place-row-addr" title="${escapeHtml(displayAddr)}">📍 ${escapeHtml(displayAddr)}</span>
                                        </span>
                                    </span>
                                </button>
                                <div class="tp-place-row-controls">
                                    ${renderDaySelectorPills({
                                        placeId: place.id, placeName: place.name, totalDays, assignedDays,
                                        dayColors: DAY_COLORS, dayShort, label: t('map.dayAssignLabel'),
                                        ariaLabel: t('map.assignDayAria'), dayTitlePrefix: t('res.dayPrefix')
                                    })}
                                    ${renderActionCluster([
                                        renderCopyAddressButton(buildCopyAddressText(place.name, displayAddr)),
                                        `<button type="button" class="tp-place-edit-btn" data-place-edit="${escapeHtml(place.id)}" aria-label="${escapeHtml(t('map.editPlaceAria'))}: ${escapeHtml(place.name)}">✎</button>`,
                                        `<button type="button" class="tp-place-del-btn tp-close-btn is-compact" data-place-remove="${escapeHtml(place.id)}" aria-label="${escapeHtml(t('map.removeCustomAria'))}: ${escapeHtml(place.name)}" title="${escapeHtml(t('map.removeCustomAria'))}">${CLOSE_ICON_SVG}</button>`
                                    ], { className: 'tp-place-row-btns' })}
                                </div>
                            </div>
                            </trip-item-card>
                        </li>`;
                    }).join('')}
                </ul>
            </aside>

            <div class="tp-atlas-canvas">
                <map-panel visible="true">
                    <tp-trip-map id="el-trip-map" data-canonical-id="el-trip-map"></tp-trip-map>
                </map-panel>
            </div>
        </div>

        ${visibleRoutes.length > 0 ? `
            <section class="tp-route-strip" aria-label="${escapeHtml(t('map.routeSummaryTitle'))}">
                ${visibleRoutes.map(r => {
                    const dc = dayColorFor(r.day);
                    return `
                    <article class="tp-route-row" style="--day-color:${dc};">
                        <div class="tp-route-row-meta">
                            <span class="tp-route-day-pill tp-mono">${escapeHtml(t('res.dayPrefix'))} ${r.day}</span>
                            <span class="tp-muted tp-mono">${r.stops.length} ${escapeHtml(t('map.stopsUnit'))} · ${r.totalDistanceKm} km · ~${r.totalDurationMin} ${escapeHtml(t('map.minUnit'))}</span>
                        </div>
                        <ol class="tp-route-chain">
                            ${r.stops.map((s, idx) => `
                                <li>
                                    <button type="button" class="tp-route-stop-btn" data-place-focus="${escapeHtml(s.id)}">
                                        <span class="tp-route-idx tp-mono">${idx + 1}</span>
                                        <span>${escapeHtml(s.name)}</span>
                                    </button>
                                    ${idx < r.legs.length ? `<span class="tp-route-arrow tp-mono" aria-hidden="true">→ ${r.legs[idx].distanceKm} km</span>` : ''}
                                </li>
                            `).join('')}
                        </ol>
                    </article>`;
                }).join('')}
            </section>
        ` : ''}
    </div>`;
}
