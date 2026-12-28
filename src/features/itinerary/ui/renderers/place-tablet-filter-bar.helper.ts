import { renderFullscreenPopoverView, type AreaPillItem, type FilterChipItem } from '../../../../common';
import { escapeHtml, t } from '../../../../core';
import type { PlaceHoursFilter } from './itinerary-map-tab-sections.renderer';
import type { FoodPriceFilter, PlaceSortKey } from './place-picker-filters.helper';

export interface PlaceTabletFilterBarOptions {
    stepKind: 'food' | 'play';
    headingTitle: string;
    filteredCount: number;
    totalCount: number;
    unitLabel: string;
    addLabel: string;
    searchQuery: string;
    searchPlaceholder: string;
    categoryItems: FilterChipItem[];
    activeCategoryValue: string;
    hoursFilter: PlaceHoursFilter;
    openNowCount: number;
    lateNightCount: number;
    foodPriceFilter: FoodPriceFilter;
    isPlayFreeOnly: boolean;
    minRating: number;
    sortKey: PlaceSortKey;
    areaPills: AreaPillItem[];
}

function countActivePlaceFilters(opts: PlaceTabletFilterBarOptions): number {
    let count = 0;
    if (opts.activeCategoryValue && opts.activeCategoryValue !== 'all') count++;
    if (opts.hoursFilter !== 'all') count++;
    if (opts.stepKind === 'food' && opts.foodPriceFilter !== 'all') count++;
    if (opts.stepKind === 'play' && opts.isPlayFreeOnly) count++;
    if (opts.minRating > 0) count++;
    if (opts.sortKey !== 'recommended') count++;
    if (opts.areaPills.some(pill => pill.isActive)) count++;
    return count;
}

export function renderPlaceTabletFilterBar(opts: PlaceTabletFilterBarOptions): string {
    const isFood = opts.stepKind === 'food';
    const activeCount = countActivePlaceFilters(opts);
    const primaryCats = opts.categoryItems.slice(0, 3);
    const drawerId = `tp-place-tablet-filter-drawer-${opts.stepKind}`;

    const priceOrFreeHtml = isFood
        ? `<div class="tp-sidebar-filter-group">
            <h5 class="tp-sidebar-group-title">${escapeHtml(t('hotel.lblBudget'))}</h5>
            <div class="tp-pop-presets">
                ${([
                    { val: 'all', label: t('food.priceAll') },
                    { val: 'budget', label: t('food.priceBudget') },
                    { val: 'mid', label: t('food.priceMid') },
                    { val: 'premium', label: t('food.pricePremium') }
                ] as const).map(item => `<button type="button" class="tp-cat-btn${opts.foodPriceFilter === item.val ? ' is-active' : ''}" data-food-price="${item.val}">${escapeHtml(item.label)}</button>`).join('')}
            </div>
        </div>`
        : `<div class="tp-sidebar-filter-group">
            <h5 class="tp-sidebar-group-title">${escapeHtml(t('play.filterFree'))}</h5>
            <div class="tp-pop-presets">
                <button type="button" class="tp-cat-btn${!opts.isPlayFreeOnly ? ' is-active' : ''}" data-play-free="0">${escapeHtml(t('play.subAll'))}</button>
                <button type="button" class="tp-cat-btn${opts.isPlayFreeOnly ? ' is-active' : ''}" data-play-free="1">${escapeHtml(t('play.filterFree'))}</button>
            </div>
        </div>`;

    const drawerBodyHtml = `
        <div class="tp-sidebar-filter-group">
            <h5 class="tp-sidebar-group-title">${escapeHtml(t('map.catFilterAria'))}</h5>
            <div class="tp-pop-presets">
                ${opts.categoryItems.map(item => `<button type="button" class="tp-cat-btn${opts.activeCategoryValue === item.key ? ' is-active' : ''}" data-step-subcat="${escapeHtml(item.key)}">${escapeHtml(item.label)} (${item.count ?? 0})</button>`).join('')}
            </div>
        </div>
        <div class="tp-sidebar-filter-group">
            <h5 class="tp-sidebar-group-title">${escapeHtml(t('map.filterGroupHours'))}</h5>
            <div class="tp-pop-presets">
                <button type="button" class="tp-hours-chip${opts.hoursFilter === 'open_now' ? ' is-active' : ''}" data-place-hours="${opts.hoursFilter === 'open_now' ? 'all' : 'open_now'}">${escapeHtml(t('place.filterOpenNow'))} (${opts.openNowCount})</button>
                <button type="button" class="tp-hours-chip${opts.hoursFilter === 'late_night' ? ' is-active' : ''}" data-place-hours="${opts.hoursFilter === 'late_night' ? 'all' : 'late_night'}">${escapeHtml(t('place.filterLateNight'))} (${opts.lateNightCount})</button>
            </div>
        </div>
        ${priceOrFreeHtml}
        <div class="tp-sidebar-filter-group">
            <h5 class="tp-sidebar-group-title">${escapeHtml(t('hotel.lblRating'))} &amp; ${escapeHtml(t('hotel.lblSort'))}</h5>
            <div class="tp-pop-presets">
                <button type="button" class="tp-cat-btn${opts.minRating === 4.5 ? ' is-active' : ''}" data-place-rating="4.5">★ 4.5+</button>
                <button type="button" class="tp-cat-btn${opts.minRating === 4.0 ? ' is-active' : ''}" data-place-rating="4.0">★ 4.0+</button>
            </div>
            <label class="tp-pop-field"><span>${escapeHtml(t('hotel.lblSort'))}</span>
                <select id="tp-place-sort" data-canonical-id="tp-place-sort" class="tp-gf-select" aria-label="${escapeHtml(t('hotel.sortLabel'))}">
                    <option value="recommended"${opts.sortKey === 'recommended' ? ' selected' : ''}>${escapeHtml(t('hotel.sortRecommended'))}</option>
                    <option value="ratingDesc"${opts.sortKey === 'ratingDesc' ? ' selected' : ''}>${escapeHtml(t('hotel.sortRatingDesc'))}</option>
                    <option value="priceAsc"${opts.sortKey === 'priceAsc' ? ' selected' : ''}>${escapeHtml(t('hotel.sortPriceAsc'))}</option>
                </select>
            </label>
        </div>
        ${opts.areaPills.length > 0 ? `
        <div class="tp-sidebar-filter-group">
            <h5 class="tp-sidebar-group-title">${escapeHtml(t('map.areaPillsAria'))}</h5>
            <div class="tp-pop-presets">
                ${opts.areaPills.slice(0, 6).map(pill => `<button type="button" class="tp-cat-btn${pill.isActive ? ' is-active' : ''}" data-map-area-pill="${escapeHtml(pill.key)}" data-area-surface="${opts.stepKind}">${escapeHtml(pill.label)} (${pill.count})</button>`).join('')}
            </div>
        </div>` : ''}`;

    const drawerHtml = renderFullscreenPopoverView({
        id: drawerId,
        triggerClass: `tp-cat-btn tp-pop-trigger tp-tablet-filter-trigger${activeCount > 0 ? ' is-active' : ''}`,
        triggerHtml: `<span>${escapeHtml(t('filter.badgeBtn'))}${activeCount > 0 ? ` (${activeCount})` : ''}</span>`,
        title: t('filter.badgeBtn'),
        backLabel: t('btn.back'),
        doneLabel: t('btn.applyFilter'),
        bodyClass: 'tp-pop-wide',
        bodyHtml: drawerBodyHtml
    }).replace('<details class="tp-filter-pop"', '<details class="tp-filter-pop tp-tablet-filter-drawer"');

    return `
    <div class="tp-place-filter-shell tp-tablet-filter-bar" data-place-filter-surface="${opts.stepKind}" data-tablet-filter-bar="${opts.stepKind}">
        <div class="tp-tablet-filter-row">
            <h3 class="sr-only" id="tp-picker-heading" data-canonical-id="tp-picker-heading">${escapeHtml(opts.headingTitle)}</h3>
            <input type="search" id="tp-place-search" data-canonical-id="tp-place-search" class="tp-place-search" value="${escapeHtml(opts.searchQuery)}" placeholder="${escapeHtml(opts.searchPlaceholder)}" aria-label="${escapeHtml(opts.searchPlaceholder)}">
            <span class="tp-search-count tp-mono">${opts.filteredCount}/${opts.totalCount} ${escapeHtml(opts.unitLabel)}</span>
            <button type="button" class="btn btn-sm tp-btn-add-place" id="btn-open-add-place" data-canonical-id="btn-open-add-place">${escapeHtml(opts.addLabel)}</button>
            <button type="button" class="btn btn-accent btn-sm tp-btn-search-primary tp-btn-place-search" data-place-search-submit="1">${escapeHtml(t('filter.searchBtn'))}</button>
        </div>
        <div class="tp-tablet-chips-row" role="group" aria-label="${escapeHtml(t('map.catFilterAria'))}">
            ${primaryCats.map(item => `<button type="button" class="tp-cat-btn${opts.activeCategoryValue === item.key ? ' is-active' : ''}" data-step-subcat="${escapeHtml(item.key)}">${escapeHtml(item.label)} <span class="tp-mono">(${item.count ?? 0})</span></button>`).join('')}
            <button type="button" class="tp-hours-chip${opts.hoursFilter === 'open_now' ? ' is-active' : ''}" data-place-hours="${opts.hoursFilter === 'open_now' ? 'all' : 'open_now'}">${escapeHtml(t('place.filterOpenNow'))} <span class="tp-mono">(${opts.openNowCount})</span></button>
            ${drawerHtml}
            <button type="button" class="btn btn-sm tp-btn-toggle-map tp-tablet-map-pill" data-enter-split-map="${opts.stepKind}">${escapeHtml(t('mob.fabMap'))}</button>
        </div>
    </div>`;
}
