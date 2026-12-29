import {
    renderDesktopFilterStrip,
    renderDesktopMapToggleBtn,
    renderDesktopWorkspaceToolbarShell,
    renderDesktopWorkspaceTopBar,
    renderFilterChipGroup,
    renderFullscreenPopoverView
} from '../../../common';
import { escapeHtml, t } from '../../../core';
import { classifyHotelPropType, matchesQuickFlag } from './hotel-filters.helper';
import type { RenderHotelToolbarOptions } from './hotel-toolbar.renderer';

function countActiveHotelDesktopFilters(opts: RenderHotelToolbarOptions): number {
    const { state } = opts;
    let count = 0;
    if (state.star && state.star !== 'all') count++;
    if (state.propType && state.propType !== 'all') count++;
    if ((state.budgetPreset && state.budgetPreset !== 'all') || String(state.minPriceM || '').trim() || String(state.maxPriceM || '').trim()) count++;
    if (state.minRating && state.minRating !== 'all') count++;
    if (state.bedType && state.bedType !== 'any') count++;
    count += (state.quickToggles?.length || 0) + (state.extraPerks?.length || 0) + (String(state.extraNotes || '').trim() ? 1 : 0);
    return count;
}

function renderHotelDesktopSplitFilterStrip(opts: RenderHotelToolbarOptions): string {
    const { plan, state, allHotels, rooms } = opts;
    const activeCount = countActiveHotelDesktopFilters(opts);
    const budgetPreset = state.budgetPreset || 'all';
    const minRating = state.minRating || 'all';
    const bedType = state.bedType || 'any';
    const activeQuick = new Set(state.quickToggles || []);
    const activeExtra = new Set(state.extraPerks || []);

    const filterPopoverHtml = renderFullscreenPopoverView({
        id: 'tp-hotel-split-filter-pop',
        triggerClass: `tp-cat-btn tp-pop-trigger${activeCount > 0 ? ' is-active' : ''}`,
        triggerHtml: `<span>${escapeHtml(t('filter.badgeBtn'))}${activeCount > 0 ? ` (${activeCount})` : ''}</span>`,
        title: t('hotel.lblBudget'),
        backLabel: t('btn.back'),
        doneLabel: t('btn.applyFilter'),
        bodyClass: 'tp-pop-wide',
        bodyHtml: `
            <div class="tp-pop-presets">${([
                { id: 'all', label: t('hotel.budgetAll') }, { id: 'under1', label: t('form.budgetUnder1m') },
                { id: '1to2', label: t('form.budget1to2m') }, { id: '2to35', label: t('form.budget2to35m') }, { id: 'over35', label: t('form.budgetOver35m') }
            ] as const).map(p => `<button type="button" class="tp-cat-btn${budgetPreset === p.id ? ' is-active' : ''}" data-hotel-budget-preset="${p.id}">${escapeHtml(p.label)}</button>`).join('')}</div>
            <div class="tp-pop-minmax">
                <input type="text" inputmode="decimal" id="tp-hotel-min-m" value="${escapeHtml(state.minPriceM || '')}" placeholder="${escapeHtml(t('hotel.budgetMinPh'))}" aria-label="${escapeHtml(t('hotel.budgetMinPh'))}">
                <span>–</span>
                <input type="text" inputmode="decimal" id="tp-hotel-max-m" value="${escapeHtml(state.maxPriceM || '')}" placeholder="${escapeHtml(t('hotel.budgetMaxPh'))}" aria-label="${escapeHtml(t('hotel.budgetMaxPh'))}">
            </div>
            <label class="tp-pop-field"><span>${escapeHtml(t('hotel.lblRating'))}</span><select id="tp-hotel-rating-select"><option value="all"${minRating === 'all' ? ' selected' : ''}>${escapeHtml(t('hotel.ratingAll'))}</option><option value="8.0"${minRating === '8.0' ? ' selected' : ''}>${escapeHtml(t('hotel.rating80'))}</option><option value="8.5"${minRating === '8.5' ? ' selected' : ''}>${escapeHtml(t('hotel.rating85'))}</option><option value="9.0"${minRating === '9.0' ? ' selected' : ''}>${escapeHtml(t('hotel.rating90'))}</option></select></label>
            <label class="tp-pop-field"><span>${escapeHtml(t('form.hotelRooms'))}</span><input type="number" id="tp-hotel-rooms-input" min="1" max="10" value="${rooms}"></label>
            <label class="tp-pop-field"><span>${escapeHtml(t('form.hotelBedType'))}</span><select id="tp-hotel-bed-select"><option value="any"${bedType === 'any' ? ' selected' : ''}>${escapeHtml(t('form.bedAny'))}</option><option value="double"${bedType === 'double' ? ' selected' : ''}>${escapeHtml(t('hotel.bedDouble'))}</option><option value="twin"${bedType === 'twin' ? ' selected' : ''}>${escapeHtml(t('hotel.bedTwin'))}</option><option value="king_twin"${bedType === 'king_twin' ? ' selected' : ''}>${escapeHtml(t('hotel.bedKingTwin'))}</option></select></label>`
    });

    const secondaryQuick = ['bidet', 'beach', 'pool'] as const;
    const secondaryQuickLabels: Record<string, string> = { bidet: 'hotel.quickBidet', beach: 'hotel.quickBeach', pool: 'hotel.quickPool' };
    const extraPerkOptions = [
        { id: 'bathtub', key: 'form.perkBathtub' }, { id: 'family', key: 'form.perkFamily' },
        { id: 'airport_shuttle', key: 'form.perkShuttle' }, { id: 'parking', key: 'form.perkParking' },
        { id: 'gym_spa', key: 'form.perkGymSpa' }
    ] as const;
    const extraCount = secondaryQuick.filter(k => activeQuick.has(k)).length + activeExtra.size + (String(state.extraNotes || '').trim() ? 1 : 0);

    const extraPerksPopoverHtml = renderFullscreenPopoverView({
        id: 'tp-hotel-extra-pop',
        triggerClass: `tp-cat-btn tp-pop-trigger${extraCount > 0 ? ' is-active' : ''}`,
        triggerHtml: `<span>${escapeHtml(t('hotel.extraPerksBtn'))}${extraCount > 0 ? ` (${extraCount})` : ' (+)'}</span>`,
        title: t('hotel.extraPerksBtn'),
        backLabel: t('btn.back'),
        doneLabel: t('btn.applyFilter'),
        bodyClass: 'tp-pop-wide',
        bodyHtml: `
            <div class="tp-pop-presets">${secondaryQuick.map(qKey => `<button type="button" class="tp-cat-btn${activeQuick.has(qKey) ? ' is-active' : ''}" data-hotel-quick-toggle="${qKey}">${escapeHtml(t(secondaryQuickLabels[qKey]))} (${allHotels.filter(h => matchesQuickFlag(h, qKey)).length})</button>`).join('')}</div>
            <div class="tp-pop-list">${extraPerkOptions.map(ep => `<label class="tp-pop-check"><input type="checkbox" data-hotel-extra-chk="${ep.id}"${activeExtra.has(ep.id) ? ' checked' : ''}><span>${escapeHtml(t(ep.key))}</span></label>`).join('')}</div>
            <label class="tp-pop-field"><span>${escapeHtml(t('form.hotelAmenities'))}</span><input type="text" id="tp-hotel-extra-notes" value="${escapeHtml(state.extraNotes ?? plan.request?.hotelAmenities ?? '')}" placeholder="${escapeHtml(t('hotel.extraNotesPh'))}"></label>`
    });

    const chipGroupHtml = renderFilterChipGroup({
        items: [
            ...(['3', '4', '5'] as const).map(star => ({
                key: `star-${star}`, label: `${star}★`,
                count: allHotels.filter(h => String(h.stars || '').includes(star)).length,
                dataAttr: 'data-hotel-star', value: star, isActive: state.star === star
            })),
            ...([
                { key: 'hotels', label: t('hotel.typeHotels') },
                { key: 'homes', label: t('hotel.typeHomes') },
                { key: 'hostels', label: t('hotel.typeHostels') }
            ] as const).map(pt => ({
                key: `type-${pt.key}`, label: pt.label,
                count: allHotels.filter(h => classifyHotelPropType(h) === pt.key).length,
                dataAttr: 'data-hotel-type', value: pt.key, isActive: (state.propType || 'all') === pt.key
            })),
            ...([
                { key: 'freeCancel', label: t('hotel.quickCancel') },
                { key: 'breakfast', label: t('hotel.quickBreakfast') }
            ] as const).map(q => ({
                key: `quick-${q.key}`, label: q.label,
                count: allHotels.filter(h => matchesQuickFlag(h, q.key)).length,
                dataAttr: 'data-hotel-quick-toggle', value: q.key, isActive: activeQuick.has(q.key)
            }))
        ],
        ariaLabel: t('hotel.quickFilterAria'),
        listClass: 'tp-cat-filters',
        chipClass: 'tp-cat-btn',
        trailingHtml: extraPerksPopoverHtml
    });

    return renderDesktopFilterStrip({
        surface: 'hotels',
        isHidden: !opts.shouldShowHotelMap,
        innerHtml: `${filterPopoverHtml}${chipGroupHtml}`
    });
}

export function renderHotelDesktopToolbar(opts: RenderHotelToolbarOptions): string {
    const { state, allHotels, visibleCount, isHotelsLoading, shouldShowHotelMap } = opts;
    const leftHtml = `
        <input type="search" id="tp-hotel-search" class="tp-hotel-search"
            value="${escapeHtml(state.query || '')}"
            placeholder="${escapeHtml(t('hotel.searchCombinedPh'))}"
            aria-label="${escapeHtml(t('hotel.searchCombinedPh'))}">
        <button type="button" class="btn btn-accent btn-sm tp-btn-search-primary" id="btn-search-hotels"${isHotelsLoading ? ' disabled' : ''}>
            ${escapeHtml(t(isHotelsLoading ? 'hotel.reloading' : 'filter.searchBtn'))}
        </button>`;
    const rightHtml = `
        <span class="tp-search-count tp-mono">${visibleCount}/${allHotels.length} ${escapeHtml(t('hotel.countLabel'))}</span>
        <select id="tp-hotel-sort" class="tp-gf-select" aria-label="${escapeHtml(t('hotel.sortLabel'))}">
            <option value="recommended"${state.sort === 'recommended' ? ' selected' : ''}>${escapeHtml(t('hotel.sortRecommended'))}</option>
            <option value="priceAsc"${state.sort === 'priceAsc' ? ' selected' : ''}>${escapeHtml(t('hotel.sortPriceAsc'))}</option>
            <option value="ratingDesc"${state.sort === 'ratingDesc' ? ' selected' : ''}>${escapeHtml(t('hotel.sortRatingDesc'))}</option>
        </select>
        ${renderDesktopMapToggleBtn({
            surface: 'hotels',
            isMapOpen: shouldShowHotelMap,
            showLabel: t('map.btnShowMap'),
            closeLabel: t('map.closeMap'),
            id: 'btn-toggle-hotel-map',
            extraClass: 'tp-btn-toggle-hmap'
        })}`;

    return renderDesktopWorkspaceToolbarShell({
        surface: 'hotels',
        isSplitMap: shouldShowHotelMap,
        topBarHtml: renderDesktopWorkspaceTopBar({ surface: 'hotels', leftHtml, rightHtml }),
        filterStripHtml: renderHotelDesktopSplitFilterStrip(opts),
        extraClass: shouldShowHotelMap ? 'tp-hotel-split-head' : ''
    });
}
