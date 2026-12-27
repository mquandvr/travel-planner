import { renderMapPreviewCard, type AreaPillItem } from '../../../common';
import { escapeHtml, t } from '../../../core';
import type { HotelOption } from '../../../core';
import { classifyHotelPropType, matchesQuickFlag, type HotelFilterState } from './hotel-filters.helper';

export interface HotelSidebarOptions {
    destination: string;
    allHotels: HotelOption[];
    visibleCount: number;
    state: HotelFilterState;
    areaPills: AreaPillItem[];
}

export function renderHotelListSidebar(opts: HotelSidebarOptions): string {
    const { destination, allHotels, visibleCount, state, areaPills } = opts;
    const activeQuick = new Set(state.quickToggles || []);
    const starItems = (['5', '4', '3'] as const).map(star => ({
        key: star,
        label: `${star}★`,
        count: allHotels.filter(h => String(h.stars || '').includes(star)).length,
        isActive: state.star === star
    }));
    const typeItems = ([
        { key: 'hotels', label: t('hotel.typeHotels') },
        { key: 'homes', label: t('hotel.typeHomes') },
        { key: 'hostels', label: t('hotel.typeHostels') }
    ] as const).map(pt => ({
        ...pt,
        count: allHotels.filter(h => classifyHotelPropType(h) === pt.key).length,
        isActive: (state.propType || 'all') === pt.key
    }));
    const quickItems = [
        { key: 'freeCancel', label: t('hotel.quickCancel') },
        { key: 'breakfast', label: t('hotel.quickBreakfast') },
        { key: 'pool', label: t('hotel.quickPool') },
        { key: 'beach', label: t('hotel.quickBeach') },
        { key: 'bidet', label: t('hotel.quickBidet') }
    ].map(q => ({
        ...q,
        count: allHotels.filter(h => matchesQuickFlag(h, q.key)).length,
        isActive: activeQuick.has(q.key)
    }));
    const ratingItems = ([
        { key: '9.0', label: t('hotel.rating90') },
        { key: '8.5', label: t('hotel.rating85') },
        { key: '8.0', label: t('hotel.rating80') }
    ] as const).map(r => ({
        ...r,
        isActive: (state.minRating || 'all') === r.key
    }));

    return `
    <aside class="tp-list-sidebar" aria-label="${escapeHtml(t('hotel.quickFilterAria'))}">
        ${renderMapPreviewCard({
            surface: 'hotels',
            ctaLabel: t('map.showOnMap'),
            destinationLabel: destination,
            countLabel: `${visibleCount}/${allHotels.length}`
        })}
        <div class="tp-sidebar-filter-card">
            <div class="tp-sidebar-filter-group">
                <h4 class="tp-sidebar-group-title">${escapeHtml(t('map.sidebarPopular'))}</h4>
                <div class="tp-sidebar-chip-col">
                    ${quickItems.map(item => `
                        <button type="button" class="tp-sidebar-filter-btn${item.isActive ? ' is-active' : ''}" data-hotel-quick-toggle="${item.key}" aria-pressed="${item.isActive ? 'true' : 'false'}">
                            <span>${escapeHtml(item.label)}</span>
                            <span class="tp-muted tp-mono">${item.count}</span>
                        </button>
                    `).join('')}
                </div>
            </div>
            <div class="tp-sidebar-filter-group">
                <h4 class="tp-sidebar-group-title">${escapeHtml(t('map.sidebarCategory'))}</h4>
                <div class="tp-sidebar-chip-col">
                    ${starItems.map(item => `
                        <button type="button" class="tp-sidebar-filter-btn${item.isActive ? ' is-active' : ''}" data-hotel-star="${item.key}" aria-pressed="${item.isActive ? 'true' : 'false'}">
                            <span>${escapeHtml(item.label)}</span>
                            <span class="tp-muted tp-mono">${item.count}</span>
                        </button>
                    `).join('')}
                    ${typeItems.map(item => `
                        <button type="button" class="tp-sidebar-filter-btn${item.isActive ? ' is-active' : ''}" data-hotel-type="${item.key}" aria-pressed="${item.isActive ? 'true' : 'false'}">
                            <span>${escapeHtml(item.label)}</span>
                            <span class="tp-muted tp-mono">${item.count}</span>
                        </button>
                    `).join('')}
                </div>
            </div>
            <div class="tp-sidebar-filter-group">
                <h4 class="tp-sidebar-group-title">${escapeHtml(t('map.sidebarRating'))}</h4>
                <div class="tp-sidebar-chip-col">
                    ${ratingItems.map(item => `
                        <button type="button" class="tp-sidebar-filter-btn${item.isActive ? ' is-active' : ''}" data-hotel-rating-chip="${item.key}" aria-pressed="${item.isActive ? 'true' : 'false'}">
                            <span>${escapeHtml(item.label)}</span>
                        </button>
                    `).join('')}
                </div>
            </div>
            ${areaPills.length > 0 ? `
            <div class="tp-sidebar-filter-group">
                <h4 class="tp-sidebar-group-title">${escapeHtml(t('map.sidebarAreas'))}</h4>
                <div class="tp-sidebar-chip-col">
                    ${areaPills.slice(0, 6).map(area => `
                        <button type="button" class="tp-sidebar-filter-btn${area.isActive ? ' is-active' : ''}"
                            data-map-area-pill="${escapeHtml(area.key)}" data-area-surface="hotels"
                            ${typeof area.lat === 'number' ? `data-area-lat="${area.lat}"` : ''}
                            ${typeof area.lng === 'number' ? `data-area-lng="${area.lng}"` : ''}
                            aria-pressed="${area.isActive ? 'true' : 'false'}">
                            <span>${escapeHtml(area.label)}</span>
                            <span class="tp-muted tp-mono">${area.count}</span>
                        </button>
                    `).join('')}
                </div>
            </div>` : ''}
        </div>
    </aside>`;
}
