import { getDisplayPlaceName } from '../../../../common';
import { escapeHtml, matchesBilingualQuery, t } from '../../../../core';
import type { DayRoutePref, LangCode, OptimizedDayRoute, PlaceCategory, TripPlace } from '../../../../core';
import { getCachedBilingualCatalog } from '../../../../services/bilingual-catalog.service';
import type { OpeningStatusResult } from '../../domain/timezone-hours.helper';
import { DAY_COLORS } from '../../../map';

export type PlaceFilter = 'selected' | 'unassigned' | 'all' | PlaceCategory;
export type PlaceHoursFilter = 'all' | 'open_now' | 'late_night';

export function dayColorFor(day: number): string {
    return DAY_COLORS[(Math.max(1, day || 1) - 1) % DAY_COLORS.length];
}

export function filterMapTabPlaces(
    places: TripPlace[],
    opts: {
        activeCategory: PlaceFilter;
        hoursFilter: PlaceHoursFilter;
        query: string;
        statusById: Map<string, OpeningStatusResult>;
    }
): TripPlace[] {
    const bilingualCatalog = opts.query ? getCachedBilingualCatalog() : null;
    return places.filter(p => {
        if (opts.activeCategory === 'selected' && !p.selected) return false;
        if (opts.activeCategory === 'unassigned' && (p.selected || (Array.isArray(p.days) && p.days.length > 0))) return false;
        if (opts.activeCategory !== 'all' && opts.activeCategory !== 'selected' && opts.activeCategory !== 'unassigned' && p.category !== opts.activeCategory) return false;
        if (opts.hoursFilter === 'open_now') {
            const st = opts.statusById.get(p.id);
            if (!st || (st.code !== 'open' && st.code !== 'closing_soon' && st.code !== 'open_24h')) return false;
        } else if (opts.hoursFilter === 'late_night') {
            if (!opts.statusById.get(p.id)?.isLateNight) return false;
        }
        if (!opts.query) return true;
        const dineRec = bilingualCatalog?.dining.find(d => d.id === p.id);
        const attrRec = bilingualCatalog?.attractions.find(a => a.id === p.id);
        return matchesBilingualQuery(opts.query, [
            p.name, p.area, p.address, p.highlight, p.signatureItems || [],
            dineRec?.name, dineRec?.area, dineRec?.address, dineRec?.description, dineRec?.specialty, dineRec?.tags,
            attrRec?.name, attrRec?.area, attrRec?.address, attrRec?.description, attrRec?.tags
        ]);
    });
}

export function renderMapAtlasHeader(routes: OptimizedDayRoute[], activeDay: number): string {
    return `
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
    `;
}

export function renderMapDayRouteOptions(
    activeDay: number,
    selectedPlaces: TripPlace[],
    dayPref: DayRoutePref
): string {
    if (activeDay <= 0) return '';
    return `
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
    `;
}

export function renderMapRouteSummaryStrip(visibleRoutes: OptimizedDayRoute[], lang: LangCode): string {
    if (visibleRoutes.length === 0) return '';
    return `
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
                                    <span>${escapeHtml(getDisplayPlaceName({ name: s.name, bilingual: s.bilingual }, lang))}</span>
                                </button>
                                ${idx < r.legs.length ? `<span class="tp-route-arrow tp-mono" aria-hidden="true">→ ${r.legs[idx].distanceKm} km</span>` : ''}
                            </li>
                        `).join('')}
                    </ol>
                </article>`;
            }).join('')}
        </section>
    `;
}
