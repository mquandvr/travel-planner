import { formatVnd } from '../../../../common';
import { currentLang, escapeHtml, t } from '../../../../core';
import type { OptimizedDayRoute, TripPlan } from '../../../../core';
import type { PriceDisplayMode } from '../../../transport';
import { buildUnifiedBudgetLedger, type LedgerGroup, type LedgerLineItem } from '../../domain/budget-ledger.helper';

const PANEL_CLOSE_SVG = `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`;
const MINI_DEL_SVG = `<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`;
const MINI_EDIT_SVG = `<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z"/></svg>`;

function renderLedgerLine(line: LedgerLineItem, isEn: boolean): string {
    const badgeCls = `tp-status-badge is-${escapeHtml(line.statusBadge.replace(/_/g, '-'))}`;
    const editBtn = line.isEditableBooked && line.id
        ? `<button type="button" class="tp-btn-mini-edit" data-booked-edit="${escapeHtml(line.id)}" data-booked-label="${escapeHtml(line.label)}" data-booked-amount="${escapeHtml(String(line.originalAmount ?? line.amountVnd))}" data-booked-currency="${escapeHtml(line.currency || 'VND')}" data-booked-status="${escapeHtml(line.bookedStatus || 'booked')}" aria-label="${escapeHtml(t('budget.editBookedAria'))}" title="${escapeHtml(t('budget.editBookedAria'))}">${MINI_EDIT_SVG}</button>`
        : '';
    const delBtn = line.isEditableBooked && line.id
        ? `<button type="button" class="tp-btn-mini-del" data-booked-remove="${escapeHtml(line.id)}" aria-label="${escapeHtml(t('btn.close'))}" title="${escapeHtml(t('btn.close'))}">${MINI_DEL_SVG}</button>`
        : '';
    const amtText = line.statusBadge === 'free' && line.amountVnd === 0
        ? (isEn ? 'Free' : 'Miễn phí')
        : formatVnd(line.amountVnd);

    return `
    <li class="tp-budget-line${line.isEmpty ? ' is-empty' : ''}${line.isEditableBooked ? ' tp-booked-row' : ''}">
        <div class="tp-budget-line-main">
            <span class="tp-booked-title-row">
                <span class="${badgeCls}">${escapeHtml(line.statusText)}</span>
                <span>${escapeHtml(line.label)}</span>
            </span>
            ${line.detail ? `<small class="tp-muted tp-mono">${escapeHtml(line.detail)}</small>` : ''}
        </div>
        <div class="tp-booked-row-right">
            <span class="tp-mono tp-budget-line-amt">${escapeHtml(amtText)}</span>
            ${editBtn}${delBtn}
        </div>
    </li>`;
}

function renderBookedFormHtml(isEn: boolean): string {
    return `
    <details class="tp-booked-add-details" id="tp-booked-add-details">
        <summary class="tp-booked-add-trigger">+ ${escapeHtml(t('budget.addOrEditBookedBtn'))}</summary>
        <form id="tp-booked-add-form" class="tp-booked-add-form">
            <input type="hidden" id="tp-booked-edit-id" value="">
            <input type="text" id="tp-booked-label" required placeholder="${escapeHtml(t('budget.bookedLabelPh'))}" aria-label="${escapeHtml(t('budget.bookedLabelPh'))}">
            <div class="tp-booked-add-row">
                <input type="number" id="tp-booked-amount" required min="1" step="any" placeholder="${escapeHtml(t('budget.bookedAmtPh'))}" aria-label="${escapeHtml(t('budget.bookedAmtPh'))}">
                <select id="tp-booked-currency" aria-label="Currency">
                    <option value="VND">VND</option>
                    <option value="CNY">CNY</option>
                    <option value="USD">USD</option>
                </select>
                <select id="tp-booked-status" aria-label="Status">
                    <option value="booked">${escapeHtml(isEn ? 'Booked' : 'Đã đặt')}</option>
                    <option value="paid">${escapeHtml(isEn ? 'Paid' : 'Đã thanh toán')}</option>
                    <option value="pending">${escapeHtml(isEn ? 'Pending' : 'Chờ xuất vé')}</option>
                </select>
            </div>
            <button type="submit" class="btn btn-sm btn-accent">${escapeHtml(t('budget.saveBookedBtn'))}</button>
        </form>
    </details>`;
}

function renderLedgerGroup(group: LedgerGroup, idx: number, isEn: boolean): string {
    const hotelToggleHtml = group.id === 'hotels' && group.hasUnbookedHotels
        ? `<label class="tp-check tp-excl-hotel-toggle">
            <input type="checkbox" id="tp-toggle-excl-hotels"${group.excludeHotelsActive ? ' checked' : ''}>
            <span>${escapeHtml(t('budget.excludeHotelsLabel'))}</span>
        </label>`
        : '';
    return `
    <div class="tp-budget-section tp-ledger-group" data-ledger-group="${escapeHtml(group.id)}">
        <div class="tp-budget-sec-head">
            <span>${idx + 1}. ${escapeHtml(group.title)}</span>
            <strong class="tp-mono">${escapeHtml(formatVnd(group.subtotalVnd))}</strong>
        </div>
        <ul class="tp-budget-sublines">
            ${group.lines.map(line => renderLedgerLine(line, isEn)).join('')}
        </ul>
        ${hotelToggleHtml}
        ${group.canAddBooked ? renderBookedFormHtml(isEn) : ''}
    </div>`;
}

export function renderUnifiedBudgetLedgerCard(
    plan: TripPlan,
    routes: OptimizedDayRoute[] = [],
    priceMode: PriceDisplayMode = 'group',
    opts: { isCompact?: boolean; hasSideToggle?: boolean; hasCollapseToggle?: boolean } = {}
): string {
    const lang = currentLang();
    const isEn = lang === 'en';
    const ledger = buildUnifiedBudgetLedger(plan, routes, priceMode, lang);
    const { summary, rates, groups } = ledger;
    const cnyVal = rates.rates.CNY;
    const usdVal = rates.rates.USD;
    const paxLbl = isEn ? 'pax' : 'người';

    return `
    <section class="tp-option-card tp-budget-detail-card tp-single-ledger-card${opts.isCompact ? ' is-compact' : ''}" aria-label="${escapeHtml(t('tl.budgetPanelTitle'))}">
        <div class="tp-budget-card-head">
            <h3>${escapeHtml(opts.isCompact ? t('tl.budgetPanelTitle') : t('res.budgetTitle'))}${priceMode === 'perPerson' ? ` <small class="tp-muted">(${escapeHtml(t('price.modePerPerson'))})</small>` : ''}</h3>
            <div class="tp-budget-head-actions">
                ${opts.hasSideToggle ? `<button type="button" class="btn btn-sm tp-btn-swap-budget" id="btn-swap-budget-side" title="${escapeHtml(t('tl.swapBudgetSide'))}">${escapeHtml(t('tl.swapBudgetSide'))}</button>` : ''}
                ${opts.hasCollapseToggle ? `<button type="button" class="btn btn-sm tp-btn-collapse-rail" id="btn-close-budget-rail" aria-label="${escapeHtml(t('tl.collapseBudget'))}" title="${escapeHtml(t('tl.collapseBudget'))}">${PANEL_CLOSE_SVG}</button>` : ''}
            </div>
        </div>

        <div class="tp-ledger-summary-strip" role="region" aria-label="${escapeHtml(t('budget.summaryStripAria'))}">
            <div class="tp-ledger-kpi is-primary">
                <span class="tp-ledger-kpi-lbl">${escapeHtml(t('budget.summaryGrandTitle'))}</span>
                <strong class="tp-ledger-kpi-val tp-mono" data-ledger-grand-vnd="${summary.grandDisplayedAvgVnd}">${escapeHtml(formatVnd(summary.grandDisplayedAvgVnd))}</strong>
                <small class="tp-muted tp-mono">${escapeHtml(formatVnd(summary.grandPerPersonAvgVnd))}/${escapeHtml(paxLbl)} · ${escapeHtml(formatVnd(summary.grandDisplayedMinVnd))} – ${escapeHtml(formatVnd(summary.grandDisplayedMaxVnd))}</small>
            </div>
            <div class="tp-ledger-kpi-pair">
                <div class="tp-ledger-kpi is-booked">
                    <span class="tp-ledger-kpi-lbl">${escapeHtml(t('budget.summaryBookedTitle'))}</span>
                    <strong class="tp-ledger-kpi-val tp-mono" data-ledger-booked-vnd="${summary.bookedDisplayedVnd}">${escapeHtml(formatVnd(summary.bookedDisplayedVnd))}</strong>
                    <small class="tp-muted">${escapeHtml(t('budget.summaryBookedSub'))}</small>
                </div>
                <div class="tp-ledger-kpi is-remaining">
                    <span class="tp-ledger-kpi-lbl">${escapeHtml(t('budget.summaryRemainingTitle'))}</span>
                    <strong class="tp-ledger-kpi-val tp-mono" data-ledger-remaining-vnd="${summary.remainingDisplayedAvgVnd}">${escapeHtml(formatVnd(summary.remainingDisplayedAvgVnd))}</strong>
                    <small class="tp-muted">${escapeHtml(summary.excludeHotelsActive ? t('budget.summaryRemainingExclHotel') : t('budget.summaryRemainingSub'))}</small>
                </div>
            </div>
        </div>

        <div class="tp-budget-sections tp-ledger-groups">
            ${groups.map((g, i) => renderLedgerGroup(g, i, isEn)).join('')}
        </div>

        <details class="tp-fx-details tp-ledger-fx-bar">
            <summary class="tp-fx-summary">
                <span>${escapeHtml(t('budget.fxTitle'))}</span>
                <span class="tp-mono tp-fx-preview">1 CNY = ${escapeHtml(cnyVal.toLocaleString(isEn ? 'en-US' : 'vi-VN'))} đ · 1 USD = ${escapeHtml(usdVal.toLocaleString(isEn ? 'en-US' : 'vi-VN'))} đ</span>
            </summary>
            <div class="tp-fx-inputs-grid">
                <label class="tp-fx-field">
                    <span>1 CNY (VND)</span>
                    <input type="number" id="tp-fx-cny" step="0.01" min="100" value="${escapeHtml(String(cnyVal))}" inputmode="decimal">
                </label>
                <label class="tp-fx-field">
                    <span>1 USD (VND)</span>
                    <input type="number" id="tp-fx-usd" step="1" min="1000" value="${escapeHtml(String(usdVal))}" inputmode="numeric">
                </label>
            </div>
        </details>
    </section>`;
}
