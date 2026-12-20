import { escapeHtml, formatDateDdMmYyyy, t } from '../../../../core';
import type { CityWeatherReport, TripPlan } from '../../../../core';
import { resolveWeatherIconSvg } from './weather-icons.data';

export function renderSafeWeatherIcon(icon: string): string {
    const resolved = resolveWeatherIconSvg(icon);
    if (resolved !== null) return resolved;
    return escapeHtml(String(icon || '').trim());
}

function shortCityName(city: string): string {
    const clean = String(city || '').trim();
    if (/^(tp\.?\s*|thành phố\s*)?hồ chí minh$/i.test(clean)) return 'HCM';
    if (/^ho chi minh(\s+city)?$/i.test(clean)) return 'HCMC';
    return clean;
}

function cityTempText(report: CityWeatherReport): string {
    return typeof report.currentTempC === 'number'
        ? `${report.currentTempC}°C`
        : `${report.avgMinC}–${report.avgMaxC}°C`;
}

function renderPopoverCity(report: CityWeatherReport): string {
    const icon = renderSafeWeatherIcon(report.currentIcon || '');
    const cond = report.currentCondition || report.rainyDaysHint || '';
    return `
    <div class="tp-wx-pop-city">
        <strong>${escapeHtml(report.city)}</strong>
        <span class="tp-mono tp-wx-pop-temp">${icon} ${escapeHtml(cityTempText(report))}</span>
        ${cond ? `<small class="tp-muted">${escapeHtml(cond)}</small>` : ''}
    </div>`;
}

export function renderInlineWeatherBar(plan: TripPlan, isLoading = false): string {
    const wx = plan.weather;
    const isStatic = typeof __TP_STATIC_MODE__ !== 'undefined' && __TP_STATIC_MODE__;
    const modeKey = wx?.mode === 'live' ? 'wx.modeLive' : wx?.mode === 'historical' ? 'wx.modeHist' : 'wx.modeSeasonal';
    const destDays = wx?.destination.days || [];
    const firstDay = destDays[0] || wx?.origin.days[0];
    const lastDay = destDays[destDays.length - 1] || wx?.origin.days[wx.origin.days.length - 1];
    const refreshLabel = t(isLoading ? 'wx.btnLoading' : 'wx.btnRefresh');

    const summaryContent = wx
        ? `
            <span class="tp-wx-inline-city">${renderSafeWeatherIcon(wx.origin.currentIcon || '')}<strong>${escapeHtml(shortCityName(wx.origin.city))}</strong> <span class="tp-mono">${escapeHtml(cityTempText(wx.origin))}</span></span>
            <span class="tp-wx-arrow" aria-hidden="true">→</span>
            <span class="tp-wx-inline-city">${renderSafeWeatherIcon(wx.destination.currentIcon || '')}<strong>${escapeHtml(shortCityName(wx.destination.city))}</strong> <span class="tp-mono">${escapeHtml(cityTempText(wx.destination))}</span></span>
            ${firstDay ? `
                <span class="tp-wx-sep" aria-hidden="true">·</span>
                <span class="tp-wx-inline-range tp-mono">${escapeHtml(t('wx.departShort'))} ${firstDay.minC}–${firstDay.maxC}°C</span>
                ${lastDay && lastDay.date !== firstDay.date ? `
                    <span class="tp-wx-sep" aria-hidden="true">·</span>
                    <span class="tp-wx-inline-range tp-mono">${escapeHtml(t('wx.returnShort'))} ${lastDay.minC}–${lastDay.maxC}°C</span>
                ` : ''}
            ` : ''}
        `
        : `<span class="tp-muted">${escapeHtml(t('wx.emptyHint'))}</span>`;

    return `
    <div class="tp-wx-inline-host">
        <details class="tp-wx-pop" id="tp-wx-pop">
            <summary class="tp-wx-inline-trigger" title="${escapeHtml(t('wx.forecastHint'))}">
                <span class="tp-wx-inline-summary">${summaryContent}</span>
                <span class="tp-wx-inline-caret" aria-hidden="true">▾</span>
            </summary>
            ${wx ? `
                <div class="tp-wx-popover" role="region" aria-label="${escapeHtml(t('wx.title'))}">
                    <div class="tp-wx-pop-head">
                        <strong>${escapeHtml(t('wx.title'))}</strong>
                        <span class="tp-wx-mode">${escapeHtml(t(modeKey))}</span>
                    </div>
                    <div class="tp-wx-pop-cities">
                        ${renderPopoverCity(wx.origin)}
                        <span class="tp-wx-arrow" aria-hidden="true">↔</span>
                        ${renderPopoverCity(wx.destination)}
                    </div>
                    ${destDays.length > 0 ? `
                        <ul class="tp-wx-pop-days">
                            ${destDays.map((d, idx) => `
                                <li class="tp-wx-pop-day">
                                    <span class="tp-mono tp-wx-pop-date">${escapeHtml(t('res.dayPrefix'))} ${idx + 1} · ${escapeHtml(formatDateDdMmYyyy(d.date).slice(0, 5))}</span>
                                    <span class="tp-wx-pop-cond">${renderSafeWeatherIcon(d.icon)}<span>${escapeHtml(d.condition)}</span></span>
                                    <span class="tp-mono tp-wx-pop-mm">${d.minC}–${d.maxC}°C · ${d.rainProb}% ${escapeHtml(t('wx.rainShort'))}</span>
                                </li>
                            `).join('')}
                        </ul>
                    ` : ''}
                </div>
            ` : ''}
        </details>
        ${!isStatic ? `
            <button type="button" class="tp-wx-inline-refresh${isLoading ? ' is-loading' : ''}" id="btn-refresh-weather"${isLoading ? ' disabled' : ''} aria-label="${escapeHtml(refreshLabel)}" title="${escapeHtml(refreshLabel)}">
                <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/></svg>
            </button>
        ` : ''}
    </div>`;
}
