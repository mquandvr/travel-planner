import { formatVnd } from '../../../../common';
import { currentLang, escapeHtml, t } from '../../../../core';
import type { TripPlan } from '../../../../core';
import type { DetailedBudgetReport } from '../../domain/day-budget.helper';
import { buildSplitBudgetSummary } from '../../domain/budget-fx.helper';

export function renderBudgetFxAndSplitSection(plan: TripPlan, report: DetailedBudgetReport): string {
    const lang = currentLang();
    const isEn = lang === 'en';
    const split = buildSplitBudgetSummary(plan, report, lang);
    const cnyVal = split.rates.rates.CNY;
    const usdVal = split.rates.rates.USD;

    const bookedRowsHtml = split.partA.items.length > 0
        ? `<ul class="tp-budget-sublines tp-booked-list">
            ${split.partA.items.map(it => `
                <li class="tp-budget-line tp-booked-row">
                    <div class="tp-budget-line-main">
                        <span class="tp-booked-title-row">
                            <span class="tp-status-badge is-${escapeHtml(it.status)}">${escapeHtml(it.statusLabel)}</span>
                            <span>${escapeHtml(it.label)}</span>
                        </span>
                        <small class="tp-muted tp-mono">
                            ${it.currency !== 'VND' ? `${it.originalAmount.toLocaleString(isEn ? 'en-US' : 'vi-VN')} ${escapeHtml(it.currency)} → ` : ''}${escapeHtml(formatVnd(it.perPersonVnd))}/${escapeHtml(isEn ? 'pax' : 'người')}${it.ticketNote ? ` · ${escapeHtml(it.ticketNote)}` : ''}
                        </small>
                    </div>
                    <div class="tp-booked-row-right">
                        <span class="tp-mono tp-budget-line-amt">${escapeHtml(formatVnd(it.amountVnd))}</span>
                        <button type="button" class="tp-btn-mini-del" data-booked-remove="${escapeHtml(it.id)}" aria-label="${escapeHtml(t('btn.close'))}" title="${escapeHtml(t('btn.close'))}">
                            <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                        </button>
                    </div>
                </li>
            `).join('')}
        </ul>`
        : `<p class="tp-muted tp-booked-empty">${escapeHtml(t('budget.partAEmpty'))}</p>`;

    const hasHotelLine = split.partB.lines.some(l => l.isHotel);

    return `
    <div class="tp-fx-split-wrap">
        <details class="tp-fx-details">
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

        <div class="tp-budget-section tp-part-a-box">
            <div class="tp-budget-sec-head">
                <span>${escapeHtml(t('budget.partATitle'))}</span>
                <strong class="tp-mono">${escapeHtml(formatVnd(split.partA.totalVnd))}</strong>
            </div>
            ${bookedRowsHtml}
            <details class="tp-booked-add-details">
                <summary class="tp-booked-add-trigger">+ ${escapeHtml(t('budget.addBookedBtn'))}</summary>
                <form id="tp-booked-add-form" class="tp-booked-add-form">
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
                            <option value="pending">${escapeHtml(isEn ? 'Requested' : 'Chờ xuất vé')}</option>
                        </select>
                    </div>
                    <button type="submit" class="btn btn-sm btn-accent">${escapeHtml(t('budget.saveBookedBtn'))}</button>
                </form>
            </details>
        </div>

        <div class="tp-budget-section tp-part-b-box">
            <div class="tp-budget-sec-head">
                <span>${escapeHtml(t('budget.partBTitle'))}</span>
                <strong class="tp-mono">${escapeHtml(formatVnd(split.partB.excludeHotelsActive ? split.partB.exclHotelsAvgVnd : split.partB.avgVnd))}</strong>
            </div>
            <div class="tp-range-summary-grid tp-mono">
                <div class="tp-range-cell">
                    <span>${escapeHtml(t('budget.rangeMin'))}</span>
                    <strong>${escapeHtml(formatVnd(split.partB.excludeHotelsActive ? split.partB.exclHotelsMinVnd : split.partB.minVnd))}</strong>
                </div>
                <div class="tp-range-cell is-avg">
                    <span>${escapeHtml(t('budget.rangeAvg'))}</span>
                    <strong>${escapeHtml(formatVnd(split.partB.excludeHotelsActive ? split.partB.exclHotelsAvgVnd : split.partB.avgVnd))}</strong>
                </div>
                <div class="tp-range-cell">
                    <span>${escapeHtml(t('budget.rangeMax'))}</span>
                    <strong>${escapeHtml(formatVnd(split.partB.excludeHotelsActive ? split.partB.exclHotelsMaxVnd : split.partB.maxVnd))}</strong>
                </div>
            </div>
            ${hasHotelLine ? `
                <label class="tp-check tp-excl-hotel-toggle">
                    <input type="checkbox" id="tp-toggle-excl-hotels"${split.partB.excludeHotelsActive ? ' checked' : ''}>
                    <span>${escapeHtml(t('budget.excludeHotelsLabel'))}</span>
                </label>` : ''}
            ${split.partA.totalVnd > 0 ? `
                <div class="tp-grand-range-bar">
                    <span>${escapeHtml(t('budget.grandTotalAB'))}</span>
                    <strong class="tp-mono">${escapeHtml(formatVnd(split.grandTotal.minVnd))} – ${escapeHtml(formatVnd(split.grandTotal.maxVnd))}</strong>
                    <small class="tp-muted tp-mono">${escapeHtml(t('budget.rangeAvg'))}: ${escapeHtml(formatVnd(split.grandTotal.avgVnd))} (${escapeHtml(formatVnd(split.grandTotal.perPersonAvgVnd))}/${escapeHtml(isEn ? 'pax' : 'người')})</small>
                </div>` : ''}
        </div>
    </div>`;
}
