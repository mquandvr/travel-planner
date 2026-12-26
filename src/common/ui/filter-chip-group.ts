import { escapeHtml } from '../../core';

export interface FilterChipItem {
    key: string;
    label: string;
    count?: number;
    dataAttr?: string;
    value?: string;
    isActive?: boolean;
    isPressable?: boolean;
}

export interface FilterChipGroupOptions {
    items: FilterChipItem[];
    dataAttr?: string;
    activeValue?: string;
    activeValues?: ReadonlySet<string>;
    ariaLabel: string;
    groupLabel?: string;
    groupClass?: string;
    listClass?: string;
    chipClass?: string;
    isPressable?: boolean;
    trailingHtml?: string;
}

export interface FilterSummaryBarOptions {
    tabKey: string;
    summaryText: string;
    activeCount: number;
    expandLabel: string;
}

export function renderFilterSummaryBar(opts: FilterSummaryBarOptions): string {
    const badgeHtml = opts.activeCount > 0 ? ` <span class="tp-filter-badge tp-mono">${opts.activeCount}</span>` : '';
    return `<div class="tp-filter-summary-bar" data-filter-summary="${escapeHtml(opts.tabKey)}"><span class="tp-filter-summary-text" title="${escapeHtml(opts.summaryText)}">${escapeHtml(opts.summaryText)}</span><button type="button" class="btn btn-sm tp-btn-expand-filter" data-expand-filters="${escapeHtml(opts.tabKey)}">${escapeHtml(opts.expandLabel)}${badgeHtml}</button></div>`;
}

export function renderFilterChipGroup(opts: FilterChipGroupOptions): string {
    const listClass = opts.listClass ?? 'tp-cat-filters';
    const chipClass = opts.chipClass ?? 'tp-cat-btn';
    const chipsHtml = opts.items.map(item => {
        const isActive = typeof item.isActive === 'boolean'
            ? item.isActive
            : (opts.activeValues ? opts.activeValues.has(item.key) : opts.activeValue === item.key);
        const attrName = item.dataAttr ?? opts.dataAttr ?? 'data-filter-chip';
        const attrVal = item.value ?? item.key;
        const isPressable = item.isPressable ?? opts.isPressable ?? false;
        const pressedAttr = isPressable ? ` aria-pressed="${isActive ? 'true' : 'false'}"` : '';
        const countHtml = typeof item.count === 'number'
            ? `<span class="tp-cat-count tp-mono">${item.count}</span>`
            : '';
        return `<button type="button" class="${escapeHtml(chipClass)}${isActive ? ' is-active' : ''}" data-chip-key="${escapeHtml(item.key)}" ${attrName}="${escapeHtml(attrVal)}"${pressedAttr}><span>${escapeHtml(item.label)}</span>${countHtml}</button>`;
    }).join('');
    const activeAttr = opts.activeValue ? ` active-value="${escapeHtml(opts.activeValue)}"` : '';
    const listHtml = `<trip-filter-bar${activeAttr}><div class="${escapeHtml(listClass)}" role="group" aria-label="${escapeHtml(opts.ariaLabel)}">${chipsHtml}${opts.trailingHtml ?? ''}</div></trip-filter-bar>`;
    if (!opts.groupLabel) {
        return listHtml;
    }
    const groupClass = opts.groupClass ? `tp-filter-group ${opts.groupClass}` : 'tp-filter-group';
    return `<div class="${escapeHtml(groupClass)}"><span class="tp-filter-group-lbl">${escapeHtml(opts.groupLabel)}</span>${listHtml}</div>`;
}
