import { renderFilterChipGroup, renderFilterSummaryBar, renderFullscreenPopoverView, renderMobileMapChip } from '../../../common';
import { currentLang, escapeHtml, t } from '../../../core';
import type { HotelOption, TripPlan } from '../../../core';
import { classifyHotelPropType, matchesQuickFlag } from './hotel-filters.helper';
import type { HotelFilterState } from './hotel-filters.helper';

function buildHotelFilterSummary(state: HotelFilterState, visibleCount: number, totalCount: number): { text: string; count: number } {
    const parts: string[] = [];
    if (String(state.query || '').trim()) parts.push(`“${String(state.query).trim()}”`);
    if (state.star && state.star !== 'all') parts.push(`${state.star}★`);
    if (state.propType && state.propType !== 'all') parts.push(t(state.propType === 'hotels' ? 'hotel.typeHotels' : state.propType === 'homes' ? 'hotel.typeHomes' : 'hotel.typeHostels'));
    if ((state.budgetPreset && state.budgetPreset !== 'all') || String(state.minPriceM || '').trim() || String(state.maxPriceM || '').trim()) parts.push(t('hotel.budgetLabel'));
    if (state.minRating && state.minRating !== 'all') parts.push(`${state.minRating}+`);
    if (state.bedType && state.bedType !== 'any') parts.push(t('hotel.lblRooms'));
    const extraCount = (state.quickToggles?.length || 0) + (state.extraPerks?.length || 0) + (String(state.extraNotes || '').trim() ? 1 : 0);
    if (extraCount > 0) parts.push(`${t('filter.badgeBtn')} +${extraCount}`);
    const count = parts.length;
    const base = count > 0 ? parts.join(' · ') : t('filter.summaryAll');
    return { text: `${base} (${visibleCount}/${totalCount})`, count };
}

export interface RenderHotelToolbarOptions {
    plan: TripPlan;
    state: HotelFilterState;
    allHotels: HotelOption[];
    visibleCount: number;
    rooms: number;
    isHotelsLoading: boolean;
    shouldShowHotelMap: boolean;
}

export function renderHotelToolbar(opts: RenderHotelToolbarOptions): string {
    const { plan, state, allHotels, visibleCount, rooms, isHotelsLoading, shouldShowHotelMap } = opts;
    const budgetPreset = state.budgetPreset || 'all';
    const hasBudgetFilter = budgetPreset !== 'all' || Boolean(String(state.minPriceM || '').trim() || String(state.maxPriceM || '').trim());
    const minRating = state.minRating || 'all';
    const bedType = state.bedType || 'any';
    const summary = buildHotelFilterSummary(state, visibleCount, allHotels.length);
    return `
        <div class="tp-hotels-toolbar tp-step-search-bar">
            ${renderFilterSummaryBar({
                tabKey: 'hotels',
                summaryText: summary.text,
                activeCount: summary.count,
                expandLabel: t('filter.expandBtn')
            })}
            <div class="tp-hotel-search-row">
                <label class="tp-filter-labeled is-search">
                    <span class="tp-filter-lbl">${escapeHtml(t('hotel.lblSearch'))}</span>
                    <input type="search" id="tp-hotel-search" class="tp-hotel-search"
                        value="${escapeHtml(state.query || '')}"
                        placeholder="${escapeHtml(t('hotel.searchCombinedPh'))}"
                        aria-label="${escapeHtml(t('hotel.searchCombinedPh'))}">
                </label>
                <div class="tp-step-search-action">
                    <span class="tp-search-count tp-mono">${visibleCount}/${allHotels.length} ${escapeHtml(t('hotel.countLabel'))}</span>
                    <button type="button" class="btn btn-accent btn-sm tp-btn-search-primary" id="btn-search-hotels"${isHotelsLoading ? ' disabled' : ''}>
                        ${escapeHtml(t(isHotelsLoading ? 'hotel.reloading' : 'hotel.btnSearch'))}
                    </button>
                    <button type="button" class="btn btn-sm tp-btn-toggle-hmap${shouldShowHotelMap ? ' tp-btn-gmaps' : ''}" id="btn-toggle-hotel-map">
                        ${escapeHtml(t(shouldShowHotelMap ? 'hotel.btnHideMap' : 'hotel.btnShowMap'))}
                    </button>
                </div>
            </div>
        </div>
        <div class="tp-hotel-filters">
            <div class="tp-hotels-head-right">
                <div class="tp-filter-labeled">
                    <span class="tp-filter-lbl">${escapeHtml(t('hotel.lblBudget'))}</span>
                    ${renderFullscreenPopoverView({
                        id: 'tp-hotel-budget-pop',
                        triggerClass: `tp-gf-select tp-pop-trigger${hasBudgetFilter ? ' is-active' : ''}`,
                        triggerHtml: `<span>${escapeHtml(t('hotel.budgetLabel'))} ▾</span>`,
                        title: t('hotel.lblBudget'),
                        backLabel: t('btn.back'),
                        doneLabel: t('btn.applyFilter'),
                        bodyClass: 'tp-pop-wide',
                        bodyHtml: `
                            <div class="tp-pop-presets">
                                ${([
                                    { id: 'all', label: t('hotel.budgetAll') },
                                    { id: 'under1', label: t('form.budgetUnder1m') },
                                    { id: '1to2', label: t('form.budget1to2m') },
                                    { id: '2to35', label: t('form.budget2to35m') },
                                    { id: 'over35', label: t('form.budgetOver35m') }
                                ] as const).map(p => `
                                    <button type="button" class="tp-cat-btn${budgetPreset === p.id ? ' is-active' : ''}" data-hotel-budget-preset="${p.id}">
                                        ${escapeHtml(p.label)}
                                    </button>
                                `).join('')}
                            </div>
                            <div class="tp-pop-minmax">
                                <input type="text" inputmode="decimal" id="tp-hotel-min-m" value="${escapeHtml(state.minPriceM || '')}" placeholder="${escapeHtml(t('hotel.budgetMinPh'))}" aria-label="${escapeHtml(t('hotel.budgetMinPh'))}">
                                <span>–</span>
                                <input type="text" inputmode="decimal" id="tp-hotel-max-m" value="${escapeHtml(state.maxPriceM || '')}" placeholder="${escapeHtml(t('hotel.budgetMaxPh'))}" aria-label="${escapeHtml(t('hotel.budgetMaxPh'))}">
                            </div>`
                    })}
                </div>

                <label class="tp-filter-labeled">
                    <span class="tp-filter-lbl">${escapeHtml(t('hotel.lblRating'))}</span>
                    <select id="tp-hotel-rating-select" class="tp-gf-select" aria-label="${escapeHtml(t('hotel.ratingLabel'))}">
                        <option value="all"${minRating === 'all' ? ' selected' : ''}>${escapeHtml(t('hotel.ratingAll'))}</option>
                        <option value="8.0"${minRating === '8.0' ? ' selected' : ''}>${escapeHtml(t('hotel.rating80'))}</option>
                        <option value="8.5"${minRating === '8.5' ? ' selected' : ''}>${escapeHtml(t('hotel.rating85'))}</option>
                        <option value="9.0"${minRating === '9.0' ? ' selected' : ''}>${escapeHtml(t('hotel.rating90'))}</option>
                    </select>
                </label>

                <div class="tp-filter-labeled">
                    <span class="tp-filter-lbl">${escapeHtml(t('hotel.lblRooms'))}</span>
                    ${renderFullscreenPopoverView({
                        id: 'tp-hotel-room-pop',
                        triggerClass: `tp-gf-select tp-pop-trigger${rooms > 1 || bedType !== 'any' ? ' is-active' : ''}`,
                        triggerHtml: `<span>${rooms} ${escapeHtml(currentLang() === 'en' ? (rooms > 1 ? 'rooms' : 'room') : 'phòng')} ▾</span>`,
                        title: t('hotel.lblRooms'),
                        backLabel: t('btn.back'),
                        doneLabel: t('btn.applyFilter'),
                        bodyClass: 'tp-pop-wide',
                        bodyHtml: `
                            <label class="tp-pop-field">
                                <span>${escapeHtml(t('form.hotelRooms'))}</span>
                                <input type="number" id="tp-hotel-rooms-input" min="1" max="10" value="${rooms}">
                            </label>
                            <label class="tp-pop-field">
                                <span>${escapeHtml(t('form.hotelBedType'))}</span>
                                <select id="tp-hotel-bed-select">
                                    <option value="any"${bedType === 'any' ? ' selected' : ''}>${escapeHtml(t('form.bedAny'))}</option>
                                    <option value="double"${bedType === 'double' ? ' selected' : ''}>${escapeHtml(t('hotel.bedDouble'))}</option>
                                    <option value="twin"${bedType === 'twin' ? ' selected' : ''}>${escapeHtml(t('hotel.bedTwin'))}</option>
                                    <option value="king_twin"${bedType === 'king_twin' ? ' selected' : ''}>${escapeHtml(t('hotel.bedKingTwin'))}</option>
                                </select>
                            </label>`
                    })}
                </div>

                <label class="tp-filter-labeled">
                    <span class="tp-filter-lbl">${escapeHtml(t('hotel.lblSort'))}</span>
                    <select id="tp-hotel-sort" aria-label="${escapeHtml(t('hotel.sortLabel'))}">
                        <option value="recommended"${state.sort === 'recommended' ? ' selected' : ''}>${escapeHtml(t('hotel.sortRecommended'))}</option>
                        <option value="priceAsc"${state.sort === 'priceAsc' ? ' selected' : ''}>${escapeHtml(t('hotel.sortPriceAsc'))}</option>
                        <option value="ratingDesc"${state.sort === 'ratingDesc' ? ' selected' : ''}>${escapeHtml(t('hotel.sortRatingDesc'))}</option>
                    </select>
                </label>
            </div>
            ${renderHotelFilterChips(plan, state, allHotels)}
        </div>
    `;
}

export function renderHotelSplitCompactHeader(opts: RenderHotelToolbarOptions): string {
    const { plan, state, allHotels, visibleCount, rooms, isHotelsLoading } = opts;
    const summary = buildHotelFilterSummary(state, visibleCount, allHotels.length);
    const budgetPreset = state.budgetPreset || 'all'; const minRating = state.minRating || 'all'; const bedType = state.bedType || 'any';
    return `<div class="tp-split-top-toolbar tp-split-sticky-bar tp-hotel-split-head">
            <div class="tp-place-search-row">
                <input type="search" id="tp-hotel-search" class="tp-hotel-search tp-place-search"
                    value="${escapeHtml(state.query || '')}" placeholder="${escapeHtml(t('hotel.searchCombinedPh'))}" aria-label="${escapeHtml(t('hotel.searchCombinedPh'))}">
                <button type="button" class="btn btn-accent btn-sm tp-btn-search-primary" id="btn-search-hotels"${isHotelsLoading ? ' disabled' : ''}>${escapeHtml(t('filter.searchBtn'))}</button>
                ${renderFullscreenPopoverView({
                    id: 'tp-hotel-split-filter-pop',
                    triggerClass: `tp-cat-btn tp-pop-trigger${summary.count > 0 ? ' is-active' : ''}`,
                    triggerHtml: `<span>${escapeHtml(t('filter.badgeBtn'))}${summary.count > 0 ? ` (${summary.count})` : ''}</span>`,
                    title: t('hotel.lblBudget'), backLabel: t('btn.back'), doneLabel: t('btn.applyFilter'), bodyClass: 'tp-pop-wide',
                    bodyHtml: `<div class="tp-pop-presets">${([
                        { id: 'all', label: t('hotel.budgetAll') }, { id: 'under1', label: t('form.budgetUnder1m') },
                        { id: '1to2', label: t('form.budget1to2m') }, { id: '2to35', label: t('form.budget2to35m') }, { id: 'over35', label: t('form.budgetOver35m') }
                    ] as const).map(p => `<button type="button" class="tp-cat-btn${budgetPreset === p.id ? ' is-active' : ''}" data-hotel-budget-preset="${p.id}">${escapeHtml(p.label)}</button>`).join('')}</div>
                    <label class="tp-pop-field"><span>${escapeHtml(t('hotel.lblRating'))}</span><select id="tp-hotel-rating-select"><option value="all"${minRating === 'all' ? ' selected' : ''}>${escapeHtml(t('hotel.ratingAll'))}</option><option value="8.0"${minRating === '8.0' ? ' selected' : ''}>${escapeHtml(t('hotel.rating80'))}</option><option value="8.5"${minRating === '8.5' ? ' selected' : ''}>${escapeHtml(t('hotel.rating85'))}</option><option value="9.0"${minRating === '9.0' ? ' selected' : ''}>${escapeHtml(t('hotel.rating90'))}</option></select></label>
                    <label class="tp-pop-field"><span>${escapeHtml(t('form.hotelRooms'))}</span><input type="number" id="tp-hotel-rooms-input" min="1" max="10" value="${rooms}"></label>
                    <label class="tp-pop-field"><span>${escapeHtml(t('form.hotelBedType'))}</span><select id="tp-hotel-bed-select"><option value="any"${bedType === 'any' ? ' selected' : ''}>${escapeHtml(t('form.bedAny'))}</option><option value="double"${bedType === 'double' ? ' selected' : ''}>${escapeHtml(t('hotel.bedDouble'))}</option><option value="twin"${bedType === 'twin' ? ' selected' : ''}>${escapeHtml(t('hotel.bedTwin'))}</option><option value="king_twin"${bedType === 'king_twin' ? ' selected' : ''}>${escapeHtml(t('hotel.bedKingTwin'))}</option></select></label>
                    <label class="tp-pop-field"><span>${escapeHtml(t('hotel.lblSort'))}</span><select id="tp-hotel-sort"><option value="recommended"${state.sort === 'recommended' ? ' selected' : ''}>${escapeHtml(t('hotel.sortRecommended'))}</option><option value="priceAsc"${state.sort === 'priceAsc' ? ' selected' : ''}>${escapeHtml(t('hotel.sortPriceAsc'))}</option><option value="ratingDesc"${state.sort === 'ratingDesc' ? ' selected' : ''}>${escapeHtml(t('hotel.sortRatingDesc'))}</option></select></label>`
                })}
            </div>
            <div class="tp-single-chip-row">${renderHotelFilterChips(plan, state, allHotels)}</div>
        </div>`;
}

export function renderHotelFilterChips(plan: TripPlan, state: HotelFilterState, allHotels: HotelOption[]): string {
    const countStar = (k: '3' | '4' | '5') =>
        allHotels.filter(h => String(h.stars || '').includes(k)).length;
    const stars: Array<{ key: '3' | '4' | '5'; label: string; count: number }> = [
        { key: '3', label: '3★', count: countStar('3') },
        { key: '4', label: '4★', count: countStar('4') },
        { key: '5', label: '5★', count: countStar('5') }
    ];

    const countType = (k: 'hotels' | 'homes' | 'hostels') =>
        allHotels.filter(h => classifyHotelPropType(h) === k).length;
    const propTypes: Array<{ key: 'hotels' | 'homes' | 'hostels'; label: string; count: number }> = [
        { key: 'hotels', label: t('hotel.typeHotels'), count: countType('hotels') },
        { key: 'homes', label: t('hotel.typeHomes'), count: countType('homes') },
        { key: 'hostels', label: t('hotel.typeHostels'), count: countType('hostels') }
    ];

    const activeQuickToggles = new Set(state.quickToggles || []);
    const activeExtraPerks = new Set(state.extraPerks || []);
    const quickChips: Array<{ key: string; label: string; count: number }> = [
        { key: 'freeCancel', label: t('hotel.quickCancel'), count: allHotels.filter(h => matchesQuickFlag(h, 'freeCancel')).length },
        { key: 'breakfast', label: t('hotel.quickBreakfast'), count: allHotels.filter(h => matchesQuickFlag(h, 'breakfast')).length },
        { key: 'bidet', label: t('hotel.quickBidet'), count: allHotels.filter(h => matchesQuickFlag(h, 'bidet')).length },
        { key: 'beach', label: t('hotel.quickBeach'), count: allHotels.filter(h => matchesQuickFlag(h, 'beach')).length },
        { key: 'pool', label: t('hotel.quickPool'), count: allHotels.filter(h => matchesQuickFlag(h, 'pool')).length }
    ];
    const extraPerkOptions: Array<{ id: string; key: string }> = [
        { id: 'bathtub', key: 'form.perkBathtub' },
        { id: 'family', key: 'form.perkFamily' },
        { id: 'airport_shuttle', key: 'form.perkShuttle' },
        { id: 'parking', key: 'form.perkParking' },
        { id: 'gym_spa', key: 'form.perkGymSpa' }
    ];
    const extraCount = activeExtraPerks.size + (String(state.extraNotes || '').trim() ? 1 : 0);
    return renderFilterChipGroup({
        items: [
            ...stars.map(s => ({
                key: `star-${s.key}`,
                label: s.label,
                count: s.count,
                dataAttr: 'data-hotel-star',
                value: s.key,
                isActive: state.star === s.key
            })),
            ...propTypes.map(pt => ({
                key: `type-${pt.key}`,
                label: pt.label,
                count: pt.count,
                dataAttr: 'data-hotel-type',
                value: pt.key,
                isActive: (state.propType || 'all') === pt.key
            })),
            ...quickChips.map(q => ({
                key: `quick-${q.key}`,
                label: q.label,
                count: q.count,
                dataAttr: 'data-hotel-quick-toggle',
                value: q.key,
                isActive: activeQuickToggles.has(q.key)
            }))
        ],
        ariaLabel: t('hotel.quickFilterAria'),
        listClass: 'tp-cat-filters',
        chipClass: 'tp-cat-btn',
        trailingHtml: renderMobileMapChip({ surface: 'hotels', label: t('map.showOnMap') }) + renderFullscreenPopoverView({
            id: 'tp-hotel-extra-pop',
            triggerClass: `tp-cat-btn tp-pop-trigger${extraCount > 0 ? ' is-active' : ''}`,
            triggerHtml: `<span>${escapeHtml(t('hotel.extraPerksBtn'))}${extraCount > 0 ? ` (${extraCount})` : ' (+)'}</span>`,
            title: t('hotel.extraPerksBtn'),
            backLabel: t('btn.back'),
            doneLabel: t('btn.applyFilter'),
            bodyClass: 'tp-pop-wide',
            bodyHtml: `
                <div class="tp-pop-list">
                    ${extraPerkOptions.map(ep => `
                        <label class="tp-pop-check">
                            <input type="checkbox" data-hotel-extra-chk="${ep.id}"${activeExtraPerks.has(ep.id) ? ' checked' : ''}>
                            <span>${escapeHtml(t(ep.key))}</span>
                        </label>
                    `).join('')}
                </div>
                <label class="tp-pop-field">
                    <span>${escapeHtml(t('form.hotelAmenities'))}</span>
                    <input type="text" id="tp-hotel-extra-notes"
                        value="${escapeHtml(state.extraNotes ?? plan.request?.hotelAmenities ?? '')}"
                        placeholder="${escapeHtml(t('hotel.extraNotesPh'))}">
                </label>`
        })
    });
}
