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
    statusItems?: SidebarChipOption[];
    priceItems?: SidebarChipOption[];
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
    const areaGroupHtml = opts.areaPills.length > 0 ? `
    <div class="tp-sidebar-filter-group">
        <h4 class="tp-sidebar-group-title">${escapeHtml(t('map.sidebarAreas'))}</h4>
        <div class="tp-sidebar-chip-col">
            ${opts.areaPills.slice(0, 6).map(area => `
                <button type="button" class="tp-sidebar-filter-btn${area.isActive ? ' is-active' : ''}"
                    data-map-area-pill="${escapeHtml(area.key)}" data-area-surface="${escapeHtml(opts.surface)}"
                    ${typeof area.lat === 'number' ? `data-area-lat="${area.lat}"` : ''}
                    ${typeof area.lng === 'number' ? `data-area-lng="${area.lng}"` : ''}
                    aria-pressed="${area.isActive ? 'true' : 'false'}">
                    <span>${escapeHtml(area.label)}</span>
                    <span class="tp-muted tp-mono">${area.count}</span>
                </button>
            `).join('')}
        </div>
    </div>` : '';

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
            ${opts.statusItems ? renderSidebarGroup(t('map.sidebarStatus'), opts.statusItems) : ''}
            ${opts.priceItems ? renderSidebarGroup(t('map.sidebarPrice'), opts.priceItems) : ''}
            ${opts.ratingItems ? renderSidebarGroup(t('map.sidebarRating'), opts.ratingItems) : ''}
            ${areaGroupHtml}
        </div>
    </aside>`;
}
