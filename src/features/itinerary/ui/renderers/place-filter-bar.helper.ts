import {
    renderFilterChipGroup,
    renderFilterSummaryBar,
    type FilterChipItem,
    type SplitSurfaceId
} from '../../../../common';
import { escapeHtml, t } from '../../../../core';
import type { PlaceHoursFilter } from './itinerary-map-tab-sections.renderer';
import type { PlaceSortKey } from './place-picker-filters.helper';

export interface PlaceFilterBarOptions {
    tabKey: 'food' | 'play' | 'map';
    surface: SplitSurfaceId;
    headingTitle: string;
    summaryText: string;
    activeSummaryCount: number;
    filteredCount: number;
    totalCount: number;
    unitLabel: string;
    addLabel: string;
    searchQuery: string;
    searchPlaceholder: string;
    categoryItems: FilterChipItem[];
    categoryDataAttr: string;
    activeCategoryValue: string;
    hoursFilter: PlaceHoursFilter;
    openNowCount: number;
    lateNightCount: number;
    isSplitMap: boolean;
    sortKey?: PlaceSortKey;
}

export function renderPlaceFilterBar(opts: PlaceFilterBarOptions): string {
    const shellCls = opts.isSplitMap
        ? 'tp-place-filter-shell tp-split-top-toolbar'
        : 'tp-place-filter-shell';
    const mapToggleBtn = opts.isSplitMap
        ? `<button type="button" class="btn btn-sm tp-btn-toggle-map tp-btn-gmaps" data-exit-split-map="${escapeHtml(opts.surface)}">${escapeHtml(t('hotel.btnHideMap'))}</button>`
        : `<button type="button" class="btn btn-sm tp-btn-toggle-map" data-enter-split-map="${escapeHtml(opts.surface)}">${escapeHtml(t('hotel.btnShowMap'))}</button>`;
    const sortSelectHtml = opts.sortKey ? `
        <select id="tp-place-sort" data-canonical-id="tp-place-sort" class="tp-gf-select tp-place-sort" aria-label="${escapeHtml(t('hotel.sortLabel'))}">
            <option value="recommended"${opts.sortKey === 'recommended' ? ' selected' : ''}>${escapeHtml(t('hotel.sortRecommended'))}</option>
            <option value="ratingDesc"${opts.sortKey === 'ratingDesc' ? ' selected' : ''}>${escapeHtml(t('hotel.sortRatingDesc'))}</option>
            <option value="priceAsc"${opts.sortKey === 'priceAsc' ? ' selected' : ''}>${escapeHtml(t('hotel.sortPriceAsc'))}</option>
        </select>` : '';

    return `
        <div class="${shellCls}" data-place-filter-surface="${escapeHtml(opts.surface)}">
            <div class="tp-step-search-bar tp-place-toolbar">
                ${renderFilterSummaryBar({
                    tabKey: opts.tabKey,
                    summaryText: opts.summaryText,
                    activeCount: opts.activeSummaryCount,
                    expandLabel: t('filter.expandBtn')
                })}
                <div class="tp-atlas-filter-body tp-place-toolbar-row">
                    <h3 class="sr-only" id="tp-picker-heading" data-canonical-id="tp-picker-heading">${escapeHtml(opts.headingTitle)}</h3>
                    <input type="search" id="tp-place-search" data-canonical-id="tp-place-search" class="tp-place-search"
                        value="${escapeHtml(opts.searchQuery)}" placeholder="${escapeHtml(opts.searchPlaceholder)}" aria-label="${escapeHtml(opts.searchPlaceholder)}">
                    <div class="tp-step-search-action">
                        <span class="tp-search-count tp-mono">${opts.filteredCount}/${opts.totalCount} ${escapeHtml(opts.unitLabel)}</span>
                        <button type="button" class="btn btn-sm tp-btn-add-place" id="btn-open-add-place" data-canonical-id="btn-open-add-place">${escapeHtml(opts.addLabel)}</button>
                        <button type="button" class="btn btn-accent btn-sm tp-btn-search-primary tp-btn-place-search" data-place-search-submit="1">${escapeHtml(t('filter.searchBtn'))}</button>
                        ${sortSelectHtml}
                        ${mapToggleBtn}
                    </div>
                </div>
            </div>
            <div class="tp-place-filters-bar tp-atlas-filter-body">
                <div class="tp-single-chip-row">
                    ${renderFilterChipGroup({
                        items: opts.categoryItems,
                        dataAttr: opts.categoryDataAttr,
                        activeValue: opts.activeCategoryValue,
                        ariaLabel: t('map.catFilterAria'),
                        listClass: 'tp-cat-filters',
                        chipClass: 'tp-cat-btn'
                    })}
                    ${renderFilterChipGroup({
                        items: [
                            {
                                key: 'open_now',
                                label: t('place.filterOpenNow'),
                                count: opts.openNowCount,
                                value: opts.hoursFilter === 'open_now' ? 'all' : 'open_now',
                                isActive: opts.hoursFilter === 'open_now'
                            },
                            {
                                key: 'late_night',
                                label: t('place.filterLateNight'),
                                count: opts.lateNightCount,
                                value: opts.hoursFilter === 'late_night' ? 'all' : 'late_night',
                                isActive: opts.hoursFilter === 'late_night'
                            }
                        ],
                        dataAttr: 'data-place-hours',
                        ariaLabel: t('map.filterGroupHours'),
                        listClass: 'tp-hours-filters',
                        chipClass: 'tp-hours-chip',
                        isPressable: true
                    })}
                </div>
            </div>
        </div>`;
}
