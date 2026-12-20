import { currentLang, escapeHtml, matchesBilingualQuery, sanitizeAddressText, t } from '../../../../core';
import type { OptimizedDayRoute, PlaceCategory, TripPlace, TripPlan } from '../../../../core';
import { getCachedBilingualCatalog } from '../../../../services/bilingual-catalog.service';
import { getPlaceDays } from '../../domain/route-optimizer';
import { checkOpeningStatus, getDestinationTimeZone } from '../../domain/timezone-hours.helper';
import { enrichPlaceMeta, getPlaceCategoryIcon } from '../../domain/place-media.helper';
import { buildCopyAddressText, DAY_COLORS, renderCopyAddrButton } from '../../../map';

function dayColorFor(day: number): string {
    return DAY_COLORS[(Math.max(1, day || 1) - 1) % DAY_COLORS.length];
}

export type PlaceFilter = 'all' | PlaceCategory;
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
        cat === 'all' ? places.length : places.filter(p => p.category === cat).length;
    const openNowCount = places.filter(p => {
        const st = statusById.get(p.id);
        return st && (st.code === 'open' || st.code === 'closing_soon' || st.code === 'open_24h');
    }).length;
    const lateNightCount = places.filter(p => statusById.get(p.id)?.isLateNight).length;

    const categories = ([
        { key: 'all' as const, label: t('map.filterAll'), count: countByCat('all') },
        { key: 'hotel' as const, label: t('map.cat.hotel'), count: countByCat('hotel') },
        { key: 'food' as const, label: t('map.cat.food'), count: countByCat('food') },
        { key: 'play' as const, label: t('map.cat.play'), count: countByCat('play') },
        { key: 'airport' as const, label: t('map.cat.airport'), count: countByCat('airport') }
    ]).filter(cat => cat.key === 'all' || cat.count > 0);

    const q = searchQuery.trim();
    const bilingualCatalog = q ? getCachedBilingualCatalog() : null;
    const filteredPlaces = places.filter(p => {
        if (activeCategory !== 'all' && p.category !== activeCategory) return false;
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

    const selectedCount = places.filter(p => p.selected).length;
    const totalKm = Math.round(routes.reduce((sum, r) => sum + r.totalDistanceKm, 0) * 10) / 10;
    const totalMin = routes.reduce((sum, r) => sum + r.totalDurationMin, 0);
    const activeRoute = activeDay > 0 ? routes.find(r => r.day === activeDay) : null;
    const visibleRoutes = activeRoute ? [activeRoute] : routes;
    const dayPref = activeDay > 0 ? (plan.dayRoutePrefs?.[activeDay] || {}) : {};
    const selectedPlaces = places.filter(p => p.selected);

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
                <span class="tp-atlas-stat tp-mono">
                    <strong>${selectedCount}</strong> ${escapeHtml(t('map.stopsUnit'))} · <strong>${totalKm} km</strong> · ~${totalMin} ${escapeHtml(t('map.minUnit'))}
                </span>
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
                    <div class="tp-atlas-side-title-row">
                        <h3 id="tp-picker-heading">${escapeHtml(t('map.pickerTitle'))}</h3>
                        <button type="button" class="btn btn-sm tp-btn-add-place" id="btn-open-add-place">${escapeHtml(t('map.btnAddPlace'))}</button>
                    </div>
                    <input type="search" id="tp-place-search" class="tp-place-search"
                        value="${escapeHtml(searchQuery)}"
                        placeholder="${escapeHtml(t('map.searchPh'))}"
                        aria-label="${escapeHtml(t('map.searchPh'))}">
                    <div class="tp-cat-filters" role="group" aria-label="${escapeHtml(t('map.catFilterAria'))}">
                        ${categories.map(cat => `
                            <button type="button" class="tp-cat-btn${activeCategory === cat.key ? ' is-active' : ''}" data-place-cat="${cat.key}">
                                <span>${escapeHtml(cat.label)}</span>
                                <span class="tp-cat-count tp-mono">${cat.count}</span>
                            </button>
                        `).join('')}
                    </div>
                    <div class="tp-hours-filters" role="group" aria-label="${escapeHtml(t('place.filterOpenNow'))}">
                        <button type="button" class="tp-hours-chip${hoursFilter === 'open_now' ? ' is-active' : ''}" data-place-hours="${hoursFilter === 'open_now' ? 'all' : 'open_now'}" aria-pressed="${hoursFilter === 'open_now' ? 'true' : 'false'}">
                            <span>${escapeHtml(t('place.filterOpenNow'))}</span>
                            <span class="tp-cat-count tp-mono">${openNowCount}</span>
                        </button>
                        <button type="button" class="tp-hours-chip${hoursFilter === 'late_night' ? ' is-active' : ''}" data-place-hours="${hoursFilter === 'late_night' ? 'all' : 'late_night'}" aria-pressed="${hoursFilter === 'late_night' ? 'true' : 'false'}">
                            <span>${escapeHtml(t('place.filterLateNight'))}</span>
                            <span class="tp-cat-count tp-mono">${lateNightCount}</span>
                        </button>
                    </div>
                </div>

                <ul class="tp-place-list" id="tp-place-list">
                    ${filteredPlaces.length === 0 ? `
                        <li class="tp-place-empty">
                            <p class="tp-muted">${escapeHtml(t('map.emptyManual'))}</p>
                        </li>
                    ` : filteredPlaces.map(place => {
                        const assignedDays = getPlaceDays(place, totalDays);
                        const isSelectedAny = assignedDays.length > 0;
                        const isFocused = focusedPlaceId === place.id;
                        const isCheckedForView = activeDay > 0 ? assignedDays.includes(activeDay) : isSelectedAny;
                        const isCurrentDay = activeDay > 0 && assignedDays.includes(activeDay);
                        const isOtherDay = activeDay > 0 && isSelectedAny && !assignedDays.includes(activeDay);
                        const rowCls = [
                            'tp-place-row',
                            isSelectedAny ? 'is-selected' : '',
                            isFocused ? 'is-focused' : '',
                            isCurrentDay ? 'is-current-day' : '',
                            isOtherDay ? 'is-other-day' : ''
                        ].filter(Boolean).join(' ');
                        const leadDay = isCurrentDay ? activeDay : (assignedDays[0] || place.day || 1);
                        const placeColor = isSelectedAny ? dayColorFor(leadDay) : '';
                        const dayShort = currentLang() === 'en' ? 'D' : 'N';
                        const openSt = statusById.get(place.id);
                        const statusCls = openSt?.code === 'open' || openSt?.code === 'open_24h'
                            ? 'is-open'
                            : openSt?.code === 'closing_soon'
                                ? 'is-closing'
                                : openSt?.code === 'closed'
                                    ? 'is-closed'
                                    : 'is-unknown';
                        const meta = enrichPlaceMeta(place, lang);
                        const displayAddr = sanitizeAddressText(place.address || place.area, destCity);
                        return `
                        <li class="${rowCls}" data-place-row-id="${escapeHtml(place.id)}"${placeColor ? ` style="--day-color:${placeColor};"` : ''}>
                            <label class="tp-place-check-wrap">
                                <input type="checkbox" name="place-check-${escapeHtml(place.id)}" data-place-toggle="${escapeHtml(place.id)}"${isCheckedForView ? ' checked' : ''}
                                    aria-label="${escapeHtml(place.name)}">
                            </label>
                            <div class="tp-place-row-content">
                                <button type="button" class="tp-place-row-btn" data-place-focus="${escapeHtml(place.id)}">
                                    <span class="tp-place-row-main">
                                        ${meta.coverUrl ? `
                                            <img class="tp-place-thumb" src="${escapeHtml(meta.coverUrl)}"
                                                alt="${escapeHtml(place.name)}" width="56" height="56" loading="lazy" decoding="async">
                                        ` : `
                                            <span class="tp-place-thumb tp-place-thumb-empty" aria-hidden="true">${getPlaceCategoryIcon(place.category)}</span>
                                        `}
                                        <span class="tp-place-row-info">
                                            <span class="tp-place-row-top">
                                                <strong class="tp-place-name">${escapeHtml(place.name)}</strong>
                                                <span class="tp-cat-pill is-${place.category}">${escapeHtml(t(`map.cat.${place.category}`))}</span>
                                            </span>
                                            ${(meta.hasRating || (openSt && openSt.code !== 'unknown')) ? `
                                            <span class="tp-place-row-sub">
                                                ${meta.hasRating ? `<span class="tp-place-rating-inline tp-mono">${escapeHtml(meta.ratingText)} ★${meta.reviewCountText ? ` (${escapeHtml(meta.reviewCountText)})` : ''}</span>` : ''}
                                                ${openSt && openSt.code !== 'unknown' ? `<span class="tp-open-badge ${statusCls}">${escapeHtml(openSt.label)}</span>` : ''}
                                            </span>` : ''}
                                            <span class="tp-place-row-addr" title="${escapeHtml(displayAddr)}">📍 ${escapeHtml(displayAddr)}</span>
                                            <span class="tp-place-row-sub">
                                                ${place.openHours ? `<span class="tp-mono">${escapeHtml(place.openHours)}</span><span class="tp-dot-sep" aria-hidden="true">·</span>` : ''}
                                                <span class="tp-mono tp-place-price">${escapeHtml(place.priceNote)}</span>
                                            </span>
                                            ${Array.isArray(place.signatureItems) && place.signatureItems.length > 0 ? `
                                                <span class="tp-sig-row">
                                                    <span class="tp-sig-label">${escapeHtml(t('place.signatureLabel'))}:</span>
                                                    ${place.signatureItems.slice(0, 2).map(sig => `<span class="tp-sig-chip">${escapeHtml(sig)}</span>`).join('')}
                                                </span>
                                            ` : `<span class="tp-place-row-hl">${escapeHtml(place.highlight)}</span>`}
                                        </span>
                                    </span>
                                </button>
                                <div class="tp-place-row-controls">
                                    <div class="tp-day-chips" role="group" aria-label="${escapeHtml(t('map.assignDayAria'))}: ${escapeHtml(place.name)}">
                                        ${Array.from({ length: totalDays }, (_, i) => {
                                            const dNum = i + 1;
                                            const active = assignedDays.includes(dNum);
                                            const dc = dayColorFor(dNum);
                                            return `<button type="button" class="tp-day-chip tp-mono${active ? ' is-active' : ''}" data-place-day-chip="${escapeHtml(place.id)}" data-day-num="${dNum}" style="--day-color:${dc};" aria-pressed="${active ? 'true' : 'false'}" title="${escapeHtml(t('res.dayPrefix'))} ${dNum}">${dayShort}${dNum}</button>`;
                                        }).join('')}
                                    </div>
                                    <div class="tp-place-row-btns">
                                        ${renderCopyAddrButton(buildCopyAddressText(place.name, displayAddr))}
                                        <button type="button" class="tp-place-edit-btn" data-place-edit="${escapeHtml(place.id)}"
                                            aria-label="${escapeHtml(t('map.editPlaceAria'))}: ${escapeHtml(place.name)}">✎</button>
                                        <button type="button" class="tp-place-del-btn" data-place-remove="${escapeHtml(place.id)}"
                                            aria-label="${escapeHtml(t('map.removeCustomAria'))}: ${escapeHtml(place.name)}">×</button>
                                    </div>
                                </div>
                            </div>
                        </li>`;
                    }).join('')}
                </ul>
            </aside>

            <div class="tp-atlas-canvas">
                <tp-trip-map id="el-trip-map"></tp-trip-map>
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
