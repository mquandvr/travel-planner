import { renderFullscreenPopoverView, type AreaPillItem } from '../../../common';
import { escapeHtml, t } from '../../../core';
import type { HotelOption, TripPlan } from '../../../core';
import { classifyHotelPropType, matchesQuickFlag, type HotelFilterState } from './hotel-filters.helper';

export interface HotelTabletToolbarOptions {
    plan: TripPlan;
    state: HotelFilterState;
    allHotels: HotelOption[];
    visibleCount: number;
    rooms: number;
    isHotelsLoading: boolean;
    areaPills: AreaPillItem[];
}

function countActiveHotelDrawerFilters(state: HotelFilterState, rooms: number): number {
    let count = 0;
    if (state.star && state.star !== 'all') count++;
    if (state.propType && state.propType !== 'all') count++;
    if (state.budgetPreset && state.budgetPreset !== 'all') count++;
    if (String(state.minPriceM || '').trim() || String(state.maxPriceM || '').trim()) count++;
    if (state.minRating && state.minRating !== 'all') count++;
    if (rooms > 1 || (state.bedType && state.bedType !== 'any')) count++;
    count += (state.quickToggles?.length || 0) + (state.extraPerks?.length || 0);
    if (String(state.extraNotes || '').trim()) count++;
    if (state.sort && state.sort !== 'recommended') count++;
    return count;
}

export function renderHotelTabletCompactToolbar(opts: HotelTabletToolbarOptions): string {
    const { plan, state, allHotels, visibleCount, rooms, isHotelsLoading, areaPills } = opts;
    const activeQuick = new Set(state.quickToggles || []);
    const activePerks = new Set(state.extraPerks || []);
    const activeFilterCount = countActiveHotelDrawerFilters(state, rooms);
    const budgetPreset = state.budgetPreset || 'all';
    const minRating = state.minRating || 'all';
    const bedType = state.bedType || 'any';

    const priorityChips = [
        { attr: 'data-hotel-star', val: '4', label: '4★', count: allHotels.filter(h => String(h.stars || '').includes('4')).length, isActive: state.star === '4' },
        { attr: 'data-hotel-star', val: '5', label: '5★', count: allHotels.filter(h => String(h.stars || '').includes('5')).length, isActive: state.star === '5' },
        { attr: 'data-hotel-quick-toggle', val: 'freeCancel', label: t('hotel.quickCancel'), count: allHotels.filter(h => matchesQuickFlag(h, 'freeCancel')).length, isActive: activeQuick.has('freeCancel') },
        { attr: 'data-hotel-quick-toggle', val: 'breakfast', label: t('hotel.quickBreakfast'), count: allHotels.filter(h => matchesQuickFlag(h, 'breakfast')).length, isActive: activeQuick.has('breakfast') }
    ];

    const propTypes = [
        { key: 'hotels', label: t('hotel.typeHotels'), count: allHotels.filter(h => classifyHotelPropType(h) === 'hotels').length },
        { key: 'homes', label: t('hotel.typeHomes'), count: allHotels.filter(h => classifyHotelPropType(h) === 'homes').length },
        { key: 'hostels', label: t('hotel.typeHostels'), count: allHotels.filter(h => classifyHotelPropType(h) === 'hostels').length }
    ];

    const extraPerks = [
        { id: 'bathtub', key: 'form.perkBathtub' },
        { id: 'family', key: 'form.perkFamily' },
        { id: 'airport_shuttle', key: 'form.perkShuttle' },
        { id: 'parking', key: 'form.perkParking' },
        { id: 'gym_spa', key: 'form.perkGymSpa' }
    ];

    const drawerBodyHtml = `
        <div class="tp-sidebar-filter-group">
            <h5 class="tp-sidebar-group-title">${escapeHtml(t('hotel.lblBudget'))}</h5>
            <div class="tp-pop-presets">
                ${([
                    { id: 'all', label: t('hotel.budgetAll') },
                    { id: 'under1', label: t('form.budgetUnder1m') },
                    { id: '1to2', label: t('form.budget1to2m') },
                    { id: '2to35', label: t('form.budget2to35m') },
                    { id: 'over35', label: t('form.budgetOver35m') }
                ] as const).map(preset => `
                    <button type="button" class="tp-cat-btn${budgetPreset === preset.id ? ' is-active' : ''}" data-hotel-budget-preset="${preset.id}">${escapeHtml(preset.label)}</button>
                `).join('')}
            </div>
            <div class="tp-pop-minmax">
                <input type="text" inputmode="decimal" id="tp-hotel-min-m" value="${escapeHtml(state.minPriceM || '')}" placeholder="${escapeHtml(t('hotel.budgetMinPh'))}" aria-label="${escapeHtml(t('hotel.budgetMinPh'))}">
                <span>–</span>
                <input type="text" inputmode="decimal" id="tp-hotel-max-m" value="${escapeHtml(state.maxPriceM || '')}" placeholder="${escapeHtml(t('hotel.budgetMaxPh'))}" aria-label="${escapeHtml(t('hotel.budgetMaxPh'))}">
            </div>
        </div>
        <div class="tp-sidebar-filter-group">
            <h5 class="tp-sidebar-group-title">${escapeHtml(t('hotel.lblRating'))} &amp; ${escapeHtml(t('hotel.lblSort'))}</h5>
            <label class="tp-pop-field"><span>${escapeHtml(t('hotel.lblRating'))}</span>
                <select id="tp-hotel-rating-select"><option value="all"${minRating === 'all' ? ' selected' : ''}>${escapeHtml(t('hotel.ratingAll'))}</option><option value="8.0"${minRating === '8.0' ? ' selected' : ''}>${escapeHtml(t('hotel.rating80'))}</option><option value="8.5"${minRating === '8.5' ? ' selected' : ''}>${escapeHtml(t('hotel.rating85'))}</option><option value="9.0"${minRating === '9.0' ? ' selected' : ''}>${escapeHtml(t('hotel.rating90'))}</option></select>
            </label>
            <label class="tp-pop-field"><span>${escapeHtml(t('hotel.lblSort'))}</span>
                <select id="tp-hotel-sort"><option value="recommended"${state.sort === 'recommended' ? ' selected' : ''}>${escapeHtml(t('hotel.sortRecommended'))}</option><option value="priceAsc"${state.sort === 'priceAsc' ? ' selected' : ''}>${escapeHtml(t('hotel.sortPriceAsc'))}</option><option value="ratingDesc"${state.sort === 'ratingDesc' ? ' selected' : ''}>${escapeHtml(t('hotel.sortRatingDesc'))}</option></select>
            </label>
        </div>
        <div class="tp-sidebar-filter-group">
            <h5 class="tp-sidebar-group-title">${escapeHtml(t('hotel.lblRooms'))}</h5>
            <label class="tp-pop-field"><span>${escapeHtml(t('form.hotelRooms'))}</span><input type="number" id="tp-hotel-rooms-input" min="1" max="10" value="${rooms}"></label>
            <label class="tp-pop-field"><span>${escapeHtml(t('form.hotelBedType'))}</span>
                <select id="tp-hotel-bed-select"><option value="any"${bedType === 'any' ? ' selected' : ''}>${escapeHtml(t('form.bedAny'))}</option><option value="double"${bedType === 'double' ? ' selected' : ''}>${escapeHtml(t('hotel.bedDouble'))}</option><option value="twin"${bedType === 'twin' ? ' selected' : ''}>${escapeHtml(t('hotel.bedTwin'))}</option><option value="king_twin"${bedType === 'king_twin' ? ' selected' : ''}>${escapeHtml(t('hotel.bedKingTwin'))}</option></select>
            </label>
        </div>
        <div class="tp-sidebar-filter-group">
            <h5 class="tp-sidebar-group-title">${escapeHtml(t('hotel.typeHotels'))}</h5>
            <div class="tp-pop-presets">
                <button type="button" class="tp-cat-btn${state.star === '3' ? ' is-active' : ''}" data-hotel-star="3">3★</button>
                ${propTypes.map(pt => `<button type="button" class="tp-cat-btn${(state.propType || 'all') === pt.key ? ' is-active' : ''}" data-hotel-type="${pt.key}">${escapeHtml(pt.label)} (${pt.count})</button>`).join('')}
            </div>
        </div>
        ${areaPills.length > 0 ? `
        <div class="tp-sidebar-filter-group">
            <h5 class="tp-sidebar-group-title">${escapeHtml(t('map.areaPillsAria'))}</h5>
            <div class="tp-pop-presets">
                ${areaPills.slice(0, 6).map(pill => `<button type="button" class="tp-cat-btn${pill.isActive ? ' is-active' : ''}" data-map-area-pill="${escapeHtml(pill.key)}" data-area-surface="hotels">${escapeHtml(pill.label)} (${pill.count})</button>`).join('')}
            </div>
        </div>` : ''}
        <div class="tp-sidebar-filter-group">
            <h5 class="tp-sidebar-group-title">${escapeHtml(t('hotel.extraPerksBtn'))}</h5>
            <div class="tp-pop-list">${extraPerks.map(ep => `<label class="tp-pop-check"><input type="checkbox" data-hotel-extra-chk="${ep.id}"${activePerks.has(ep.id) ? ' checked' : ''}><span>${escapeHtml(t(ep.key))}</span></label>`).join('')}</div>
            <label class="tp-pop-field"><span>${escapeHtml(t('form.hotelAmenities'))}</span><input type="text" id="tp-hotel-extra-notes" value="${escapeHtml(state.extraNotes ?? plan.request?.hotelAmenities ?? '')}" placeholder="${escapeHtml(t('hotel.extraNotesPh'))}"></label>
        </div>`;

    const drawerHtml = renderFullscreenPopoverView({
        id: 'tp-hotel-tablet-filter-drawer',
        triggerClass: `tp-cat-btn tp-pop-trigger tp-tablet-filter-trigger${activeFilterCount > 0 ? ' is-active' : ''}`,
        triggerHtml: `<span>${escapeHtml(t('filter.badgeBtn'))}${activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>`,
        title: t('filter.badgeBtn'),
        backLabel: t('btn.back'),
        doneLabel: t('btn.applyFilter'),
        bodyClass: 'tp-pop-wide',
        bodyHtml: drawerBodyHtml
    }).replace('<details class="tp-filter-pop"', '<details class="tp-filter-pop tp-tablet-filter-drawer"');

    return `
    <div class="tp-hotels-toolbar tp-step-search-bar tp-tablet-filter-bar" data-tablet-filter-bar="hotels">
        <div class="tp-tablet-filter-row">
            <input type="search" id="tp-hotel-search" class="tp-hotel-search" value="${escapeHtml(state.query || '')}" placeholder="${escapeHtml(t('hotel.searchCombinedPh'))}" aria-label="${escapeHtml(t('hotel.searchCombinedPh'))}">
            <span class="tp-search-count tp-mono">${visibleCount}/${allHotels.length} ${escapeHtml(t('hotel.countLabel'))}</span>
            <button type="button" class="btn btn-accent btn-sm tp-btn-search-primary" id="btn-search-hotels"${isHotelsLoading ? ' disabled' : ''}>${escapeHtml(t(isHotelsLoading ? 'hotel.reloading' : 'hotel.btnSearch'))}</button>
        </div>
        <div class="tp-tablet-chips-row" role="group" aria-label="${escapeHtml(t('hotel.quickFilterAria'))}">
            ${priorityChips.map(chip => `<button type="button" class="tp-cat-btn${chip.isActive ? ' is-active' : ''}" ${chip.attr}="${chip.val}">${escapeHtml(chip.label)} <span class="tp-mono">(${chip.count})</span></button>`).join('')}
            ${drawerHtml}
            <button type="button" class="btn btn-sm tp-btn-toggle-hmap tp-tablet-map-pill" id="btn-toggle-hotel-map">${escapeHtml(t('mob.fabMap'))}</button>
        </div>
    </div>`;
}
