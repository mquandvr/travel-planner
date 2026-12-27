import { renderMapPreviewCard, type AreaPillItem, type SplitSurfaceId } from '../../../../common';
import { escapeHtml, t } from '../../../../core';

export interface SidebarChipOption {
    label: string;
    count?: number;
    dataAttr: string;
    value: string;
    isActive: boolean;
}

export interface SurfaceSidebarOptions {
    surface: SplitSurfaceId;
    destination: string;
    countLabel: string;
    popularItems: SidebarChipOption[];
    categoryItems: SidebarChipOption[];
    ratingItems?: SidebarChipOption[];
    areaPills: AreaPillItem[];
}

function renderSidebarGroup(title: string, items: SidebarChipOption[]): string {
    if (items.length === 0) return '';
    return `
    <div class="tp-sidebar-filter-group">
        <h4 class="tp-sidebar-group-title">${escapeHtml(title)}</h4>
        <div class="tp-sidebar-chip-col">
            ${items.map(item => `
                <button type="button" class="tp-sidebar-filter-btn${item.isActive ? ' is-active' : ''}" ${item.dataAttr}="${escapeHtml(item.value)}" aria-pressed="${item.isActive ? 'true' : 'false'}">
                    <span>${escapeHtml(item.label)}</span>
                    ${typeof item.count === 'number' ? `<span class="tp-muted tp-mono">${item.count}</span>` : ''}
                </button>
            `).join('')}
        </div>
    </div>`;
}

export function renderSurfaceListSidebar(opts: SurfaceSidebarOptions): string {
    const areaItems: SidebarChipOption[] = opts.areaPills.slice(0, 6).map(area => ({
        label: area.label,
        count: area.count,
        dataAttr: `data-area-surface="${escapeHtml(opts.surface)}" data-map-area-pill`,
        value: area.key,
        isActive: area.isActive
    }));

    return `
    <aside class="tp-list-sidebar" aria-label="${escapeHtml(t('map.catFilterAria'))}">
        ${renderMapPreviewCard({
            surface: opts.surface,
            ctaLabel: t('map.showOnMap'),
            destinationLabel: opts.destination,
            countLabel: opts.countLabel
        })}
        <div class="tp-sidebar-filter-card">
            ${renderSidebarGroup(t('map.sidebarPopular'), opts.popularItems)}
            ${renderSidebarGroup(t('map.sidebarCategory'), opts.categoryItems)}
            ${opts.ratingItems ? renderSidebarGroup(t('map.sidebarRating'), opts.ratingItems) : ''}
            ${renderSidebarGroup(t('map.sidebarAreas'), areaItems)}
        </div>
    </aside>`;
}
