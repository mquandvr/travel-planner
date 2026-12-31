import { formatVnd, renderAdaptiveDialogCloseButton } from '../../../../common';
import { currentLang, escapeHtml, t } from '../../../../core';
import type { ChecklistItem, OptimizedDayRoute, TripPlan } from '../../../../core';
import type { PriceDisplayMode } from '../../../transport';
import { buildDetailedBudgetBreakdown } from '../../domain/budget-detail.helper';
import { buildSmartCountdownChecklist, formatShortDueDate } from '../../domain/pre-trip-checklist.helper';
import { buildWeatherPackingAdvice } from '../../domain/weather-advisory.helper';
import { renderBudgetFxAndSplitSection } from './budget-fx-card.renderer';
import { renderPackingAndLuggageSection } from './packing-guide.renderer';

export type BudgetPanelSide = 'left' | 'right';

const PANEL_CLOSE_SVG = `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`;

function renderCountdownBadge(item: ChecklistItem, isEn: boolean): string {
    const parts: string[] = [];
    if (typeof item.dueOffsetDays === 'number') {
        if (item.dueOffsetDays === 0) parts.push(isEn ? 'On-site' : 'Tại chỗ');
        else if (item.dueOffsetDays >= 25) parts.push(isEn ? 'Now' : 'Ngay bây giờ');
        else parts.push(`T-${item.dueOffsetDays}${item.dueDate ? ` · ${formatShortDueDate(item.dueDate)}` : ''}`);
    }
    if (item.channel) parts.push(item.channel);
    if (parts.length === 0) return '';
    const priCls = item.priority === 'critical' ? ' is-critical' : item.priority === 'high' ? ' is-high' : '';
    return `<span class="tp-check-meta tp-mono${priCls}">${escapeHtml(parts.join(' · '))}</span>`;
}

export function renderChecklistCard(plan: TripPlan, opts: { isCompact?: boolean; titleId?: string } = {}): string {
    const lang = currentLang();
    const isEn = lang === 'en';
    const items = buildSmartCountdownChecklist(plan, lang);
    const doneCount = items.filter(i => i.done).length;
    const titleId = opts.titleId || (opts.isCompact ? 'tp-checklist-rail-title' : 'tp-checklist-title');
    return `
    <section class="tp-option-card tp-checklist-card${opts.isCompact ? ' is-compact' : ''}" aria-labelledby="${titleId}">
        <div class="tp-budget-card-head">
            <h3 id="${titleId}">${escapeHtml(t('res.checklistTitle'))}</h3>
            <span class="tp-checklist-count tp-mono">${doneCount}/${items.length}</span>
        </div>
        <ul class="tp-checklist">
            ${items.map(item => `
                <li class="tp-check-row${item.priority === 'critical' ? ' is-critical' : ''}">
                    <label class="tp-check">
                        <input type="checkbox" data-check-id="${escapeHtml(item.id)}"${item.done ? ' checked' : ''}>
                        <span class="tp-check-body">
                            ${renderCountdownBadge(item, isEn)}
                            <span class="${item.done ? 'is-done-text' : ''}">${escapeHtml(item.text)}</span>
                        </span>
                    </label>
                </li>
            `).join('')}
        </ul>
        <form id="tp-checklist-add-form" class="tp-checklist-add-form">
            <input type="text" id="tp-checklist-new-text" placeholder="${escapeHtml(t('checklist.addPh'))}" aria-label="${escapeHtml(t('checklist.addPh'))}">
            <button type="submit" class="btn btn-sm">${escapeHtml(t('checklist.addBtn'))}</button>
        </form>
    </section>`;
}

export function renderBudgetChecklistRail(
    plan: TripPlan,
    routes: OptimizedDayRoute[] = [],
    priceMode: PriceDisplayMode = 'group'
): string {
    return `${renderBudgetBreakdownCard(plan, routes, priceMode, { isCompact: true, hasSideToggle: true, hasCollapseToggle: true })}${renderChecklistCard(plan, { isCompact: true })}`;
}

export function renderBudgetFullscreenDialog(
    isOpen: boolean,
    plan: TripPlan,
    routes: OptimizedDayRoute[] = [],
    priceMode: PriceDisplayMode = 'group',
    side: BudgetPanelSide = 'right'
): string {
    if (!isOpen) return '';
    const safeSide: BudgetPanelSide = side === 'left' ? 'left' : 'right';
    return `
    <dialog class="tp-budget-fs-dialog is-side-${safeSide}" id="tp-budget-fs-dialog" aria-labelledby="tp-budget-fs-title">
        <trip-fullscreen-view class="tp-budget-fs-view" mode="dialog" title="${escapeHtml(t('tl.budgetPanelTitle'))}" back-label="${escapeHtml(t('btn.back'))}">
            <header class="tp-budget-fs-head">
                <h3 class="tp-fs-title" id="tp-budget-fs-title">${escapeHtml(t('tl.budgetPanelTitle'))}</h3>
                <div class="tp-budget-head-actions">
                    <button type="button" class="btn btn-sm tp-btn-swap-budget" id="btn-swap-budget-side" title="${escapeHtml(t('tl.swapBudgetSide'))}">${escapeHtml(t('tl.swapBudgetSide'))}</button>
                    ${renderAdaptiveDialogCloseButton({ id: 'btn-budget-fs-close', closeAriaLabel: t('btn.close'), backLabel: t('btn.back') })}
                </div>
            </header>
            <div class="tp-budget-drawer-tabs" role="tablist" aria-label="${escapeHtml(t('tl.budgetPanelTitle'))}">
                <button type="button" role="tab" class="tp-pill is-active" data-budget-drawer-tab="budget" aria-selected="true">${escapeHtml(t('res.budgetTitle'))}</button>
                <button type="button" role="tab" class="tp-pill" data-budget-drawer-tab="checklist" aria-selected="false">${escapeHtml(t('res.checklistTitle'))}</button>
            </div>
            <div class="tp-budget-fs-body">
                <div data-budget-drawer-panel="budget">
                    ${renderBudgetBreakdownCard(plan, routes, priceMode, { isCompact: false, hasSideToggle: false, hasCollapseToggle: false })}
                </div>
                <div data-budget-drawer-panel="checklist" hidden>
                    ${renderChecklistCard(plan, { isCompact: false, titleId: 'tp-checklist-fs-title' })}
                </div>
            </div>
        </trip-fullscreen-view>
    </dialog>`;
}

export function renderBudgetBreakdownCard(
    plan: TripPlan,
    routes: OptimizedDayRoute[] = [],
    priceMode: PriceDisplayMode = 'group',
    opts: { isCompact?: boolean; hasSideToggle?: boolean; hasCollapseToggle?: boolean } = {}
): string {
    const lang = currentLang();
    const report = buildDetailedBudgetBreakdown(plan, routes, priceMode, lang);
    return `
    <section class="tp-option-card tp-budget-detail-card${opts.isCompact ? ' is-compact' : ''}" aria-label="${escapeHtml(t('tl.budgetPanelTitle'))}">
        <div class="tp-budget-card-head">
            <h3>${escapeHtml(opts.isCompact ? t('tl.budgetPanelTitle') : t('res.budgetTitle'))}${priceMode === 'perPerson' ? ` <small class="tp-muted">(${escapeHtml(t('price.modePerPerson'))})</small>` : ''}</h3>
            <div class="tp-budget-head-actions">
                ${opts.hasSideToggle ? `<button type="button" class="btn btn-sm tp-btn-swap-budget" id="btn-swap-budget-side" title="${escapeHtml(t('tl.swapBudgetSide'))}">${escapeHtml(t('tl.swapBudgetSide'))}</button>` : ''}
                ${opts.hasCollapseToggle ? `<button type="button" class="btn btn-sm tp-btn-collapse-rail" id="btn-close-budget-rail" aria-label="${escapeHtml(t('tl.collapseBudget'))}" title="${escapeHtml(t('tl.collapseBudget'))}">${PANEL_CLOSE_SVG}</button>` : ''}
            </div>
        </div>
        <div class="tp-budget-sections">
            ${report.sections.map(sec => `
                <div class="tp-budget-section">
                    <div class="tp-budget-sec-head">
                        <span>${escapeHtml(sec.title)}</span>
                        <strong class="tp-mono">${escapeHtml(formatVnd(sec.subtotalVnd))}</strong>
                    </div>
                    <ul class="tp-budget-sublines">
                        ${sec.lines.map(line => `
                            <li class="tp-budget-line${line.isEmpty ? ' is-empty' : ''}">
                                <div class="tp-budget-line-main">
                                    <span>${escapeHtml(line.label)}</span>
                                    ${line.detail ? `<small class="tp-muted tp-mono">${escapeHtml(line.detail)}</small>` : ''}
                                </div>
                                <span class="tp-mono tp-budget-line-amt">${escapeHtml(formatVnd(line.amountVnd))}</span>
                            </li>
                        `).join('')}
                    </ul>
                </div>
            `).join('')}
        </div>
        <div class="tp-budget-totals">
            <div class="tp-budget-row is-total">
                <span>${escapeHtml(t(priceMode === 'perPerson' ? 'res.budgetPerPerson' : 'res.budgetTotal'))}</span>
                <strong class="tp-mono">${escapeHtml(formatVnd(report.displayedTotalVnd))}</strong>
            </div>
            <div class="tp-budget-row">
                <span class="tp-muted">${escapeHtml(t(priceMode === 'perPerson' ? 'res.budgetTotal' : 'res.budgetPerPerson'))}</span>
                <span class="tp-mono">${escapeHtml(formatVnd(report.displayedSecondaryVnd))}</span>
            </div>
        </div>
        ${renderBudgetFxAndSplitSection(plan, report)}
    </section>`;
}

function sanitizeHttpUrl(raw: string): string {
    const trimmed = String(raw || '').trim();
    return /^https?:\/\//i.test(trimmed) ? trimmed : '#';
}

export function renderSourcesTab(plan: TripPlan): string {
    const guide = plan.guide;
    const lang = currentLang();
    const fallbackWxGuideHtml = !guide && plan.weather ? (() => {
        const destWx = plan.weather.destination;
        const tips = buildWeatherPackingAdvice(destWx, lang);
        const summary = `${destWx.city}: ${destWx.avgMinC}–${destWx.avgMaxC}°C${destWx.rainyDaysHint ? ` · ${destWx.rainyDaysHint}` : ''}`;
        return `
        <section class="tp-option-card" aria-labelledby="tp-guide-clothes-title">
            <h3 id="tp-guide-clothes-title">${escapeHtml(t('guide.clothesTitle'))}</h3>
            <p class="tp-guide-weather">${escapeHtml(summary)}</p>
            <ul class="tp-guide-list">
                ${tips.map(item => `<li>${escapeHtml(item)}</li>`).join('')}
            </ul>
        </section>`;
    })() : '';
    const guideHtml = guide ? `
        <div class="tp-guide-grid">
            <section class="tp-option-card" aria-labelledby="tp-guide-clothes-title">
                <h3 id="tp-guide-clothes-title">${escapeHtml(t('guide.clothesTitle'))}</h3>
                <p class="tp-guide-weather">${escapeHtml(guide.weatherSummary)}</p>
                <ul class="tp-guide-list">
                    ${guide.clothingTips.map(item => `<li>${escapeHtml(item)}</li>`).join('')}
                </ul>
            </section>
            <section class="tp-option-card" aria-labelledby="tp-guide-tips-title">
                <h3 id="tp-guide-tips-title">${escapeHtml(t('guide.localTipsTitle'))}</h3>
                <ul class="tp-guide-list">
                    ${guide.localTips.map(item => `<li>${escapeHtml(item)}</li>`).join('')}
                </ul>
            </section>
        </div>
        <section class="tp-option-card tp-emergency-card" aria-labelledby="tp-guide-emg-title">
            <div class="tp-option-top">
                <h3 id="tp-guide-emg-title">${escapeHtml(t(guide.isInternational ? 'guide.embassyTitle' : 'guide.emergencyTitle'))}</h3>
                <span class="tp-tag ${guide.isInternational ? 'tp-tag-warm' : ''}">
                    ${escapeHtml(t(guide.isInternational ? 'guide.badgeIntl' : 'guide.badgeDomestic'))}
                </span>
            </div>
            ${guide.embassy ? `
                <div class="tp-embassy-box">
                    <strong>${escapeHtml(guide.embassy.name)}</strong>
                    <p class="tp-muted">${escapeHtml(guide.embassy.address)}</p>
                    <div class="tp-embassy-phones">
                        <a class="btn btn-sm btn-accent tp-mono" href="tel:${escapeHtml(guide.embassy.phone.split('/')[0].replace(/[^\d+]/g, ''))}">
                            ${escapeHtml(t('guide.embassyPhone'))}: ${escapeHtml(guide.embassy.phone)}
                        </a>
                        <a class="btn btn-sm tp-mono" href="tel:${escapeHtml(guide.embassy.hotline.split('/')[0].replace(/[^\d+]/g, ''))}">
                            ${escapeHtml(t('guide.embassyHotline'))}: ${escapeHtml(guide.embassy.hotline)}
                        </a>
                    </div>
                </div>
            ` : ''}
            <ul class="tp-emergency-list">
                ${guide.emergencyContacts.map(c => `
                    <li class="tp-emergency-row">
                        <div>
                            <strong>${escapeHtml(c.label)}</strong>
                            <div class="tp-muted">${escapeHtml(c.note)}</div>
                        </div>
                        <a class="btn btn-sm tp-mono" href="tel:${escapeHtml(c.phone.replace(/[^\d+]/g, ''))}">${escapeHtml(c.phone)}</a>
                    </li>
                `).join('')}
            </ul>
        </section>
    ` : '';

    return `
    <div class="tp-tab-stack">
        ${renderPackingAndLuggageSection(plan)}
        ${guideHtml || fallbackWxGuideHtml}
        <section class="tp-option-card" aria-labelledby="tp-sources-title">
            <h3 id="tp-sources-title">${escapeHtml(t('res.sourcesTitle'))}</h3>
            <ul class="tp-source-list">
                ${plan.sources.map(src => `
                    <li>
                        <a href="${escapeHtml(sanitizeHttpUrl(src.url))}" target="_blank" rel="noopener noreferrer">
                            <span class="tp-source-title">${escapeHtml(src.title)}</span>
                            <span class="tp-source-host">${escapeHtml(src.source)} ↗</span>
                        </a>
                    </li>
                `).join('')}
            </ul>
        </section>
    </div>`;
}
