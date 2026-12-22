import { escapeHtml } from '../../core';

export interface DaySelectorPillsOptions {
    placeId: string;
    placeName: string;
    totalDays: number;
    assignedDays: number[];
    dayColors: readonly string[];
    dayShort: string;
    label: string;
    ariaLabel: string;
    dayTitlePrefix: string;
}

export function renderDaySelectorPills(opts: DaySelectorPillsOptions): string {
    const safeDays = Math.max(1, Math.round(opts.totalDays) || 1);
    const palette = opts.dayColors.length > 0 ? opts.dayColors : ['#0f766e'];
    const chipsHtml = Array.from({ length: safeDays }, (_, i) => {
        const dayNum = i + 1;
        const isActive = opts.assignedDays.includes(dayNum);
        const dayColor = palette[(dayNum - 1) % palette.length];
        const title = `${opts.dayTitlePrefix} ${dayNum}`;
        return `<button type="button" class="tp-day-chip tp-mono${isActive ? ' is-active' : ''}" data-place-day-chip="${escapeHtml(opts.placeId)}" data-day-num="${dayNum}" style="--day-color:${escapeHtml(dayColor)};" aria-pressed="${isActive ? 'true' : 'false'}" title="${escapeHtml(title)}">${escapeHtml(opts.dayShort)}${dayNum}</button>`;
    }).join('');
    const labelHtml = opts.label
        ? `<span class="tp-day-chips-label">${escapeHtml(opts.label)}</span>`
        : '';
    return `<div class="tp-day-chips" role="group" aria-label="${escapeHtml(opts.ariaLabel)}: ${escapeHtml(opts.placeName)}">${labelHtml}${chipsHtml}</div>`;
}
