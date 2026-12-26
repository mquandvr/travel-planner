import { currentLang, escapeHtml, formatDateDdMmYyyy, t } from '../../../../core';
import type { CityWeatherReport, DailyWeatherSummary, TripPlan } from '../../../../core';
import { buildWeatherPackingAdvice } from '../../domain/weather-advisory.helper';
import { resolveWeatherIconSvg } from './weather-icons.data';

export function renderSafeWeatherIcon(icon: string): string {
    const resolved = resolveWeatherIconSvg(icon);
    if (resolved !== null) return resolved;
    return escapeHtml(String(icon).trim());
}

function cityTempText(report: CityWeatherReport): string {
    return typeof report.currentTempC === 'number'
        ? `${report.currentTempC}°C`
        : `${report.avgMinC}–${report.avgMaxC}°C`;
}

function renderPopoverCity(report: CityWeatherReport): string {
    const icon = renderSafeWeatherIcon(report.currentIcon || '');
    const cond = report.currentCondition || report.rainyDaysHint || '';
    const metaParts: string[] = [];
    if (typeof report.currentHumidityPct === 'number') metaParts.push(`${t('wx.humidity')} ${report.currentHumidityPct}%`);
    if (typeof report.currentWindKmh === 'number') metaParts.push(`${t('wx.wind')} ${report.currentWindKmh} km/h`);
    return `
    <div class="tp-wx-pop-city">
        <strong>${escapeHtml(report.city)}</strong>
        <span class="tp-mono tp-wx-pop-temp">${icon} ${escapeHtml(cityTempText(report))}</span>
        ${cond ? `<small class="tp-muted">${escapeHtml(cond)}</small>` : ''}
        ${metaParts.length > 0 ? `<small class="tp-wx-pop-meta tp-mono">${escapeHtml(metaParts.join(' · '))}</small>` : ''}
    </div>`;
}

function renderDailyTempChartRows(days: DailyWeatherSummary[]): string {
    const minAll = Math.min(...days.map(d => d.minC));
    const maxAll = Math.max(...days.map(d => d.maxC));
    const span = Math.max(1, maxAll - minAll);
    return days.map((d, idx) => {
        const leftPct = Math.round(((d.minC - minAll) / span) * 100);
        const widthPct = Math.max(14, Math.round(((d.maxC - d.minC) / span) * 100));
        const safeWidth = Math.min(100 - leftPct, widthPct);
        const windText = typeof d.windSpeedKmh === 'number' ? ` · ${d.windSpeedKmh} km/h` : '';
        return `
        <li class="tp-wx-pop-day">
            <div class="tp-wx-pop-day-top">
                <span class="tp-mono tp-wx-pop-date">${escapeHtml(t('res.dayPrefix'))} ${idx + 1} · ${escapeHtml(formatDateDdMmYyyy(d.date).slice(0, 5))}</span>
                <span class="tp-wx-pop-cond">${renderSafeWeatherIcon(d.icon)}<span>${escapeHtml(d.condition)}</span></span>
                <span class="tp-mono tp-wx-pop-mm">${d.minC}–${d.maxC}°C · ${d.rainProb}% ${escapeHtml(t('wx.rainShort'))}${escapeHtml(windText)}</span>
            </div>
            <div class="tp-wx-bar-track" aria-hidden="true">
                <span class="tp-wx-bar-fill" style="left:${leftPct}%;width:${safeWidth}%"></span>
            </div>
        </li>`;
    }).join('');
}

export function renderInlineWeatherBar(plan: TripPlan, isLoading = false): string {
    const wx = plan.weather;
    const lang = currentLang();
    const isLive = wx?.mode === 'live';
    const modeKey = isLive ? 'wx.modeLive' : wx?.mode === 'historical' ? 'wx.modeHist' : 'wx.modeSeasonal';
    const shortBadgeKey = isLive ? 'wx.liveBadge' : 'wx.seasonalBadge';
    const destDays = wx?.destination.days || [];
    const firstDay = destDays[0] || wx?.origin.days[0];
    const refreshLabel = t(isLoading ? 'wx.btnLoading' : 'wx.btnRefresh');
    const packingTips = wx ? buildWeatherPackingAdvice(wx.destination, lang) : [];
    const destIcon = renderSafeWeatherIcon(wx?.destination.currentIcon || firstDay?.icon || 'partlyCloudy');
    const destTemp = wx ? cityTempText(wx.destination) : '';
    const rainText = firstDay && firstDay.rainProb > 0 ? ` · ${firstDay.rainProb}%` : '';

    const summaryContent = wx
        ? `${destIcon}<strong class="tp-mono tp-wx-pill-temp">${escapeHtml(destTemp)}</strong>${rainText ? `<span class="tp-mono tp-wx-pill-rain">${escapeHtml(rainText)}</span>` : ''}`
        : `${destIcon}<span class="tp-wx-pill-empty">${escapeHtml(t('wx.title'))}</span>`;

    const refreshBtnHtml = `<button type="button" class="tp-wx-inline-refresh${isLoading ? ' is-loading' : ''}" id="btn-refresh-weather"${isLoading ? ' disabled' : ''} aria-label="${escapeHtml(refreshLabel)}" title="${escapeHtml(refreshLabel)}"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/></svg></button>`;

    return `
    <div class="tp-wx-inline-host">
        <details class="tp-wx-pop" id="tp-wx-pop">
            <summary class="tp-wx-inline-trigger${isLoading ? ' is-loading' : ''}" title="${escapeHtml(t('wx.forecastHint'))}" aria-label="${escapeHtml(t('wx.forecastHint'))}">
                <span class="tp-wx-inline-summary">${summaryContent}</span>
                <span class="tp-wx-inline-caret" aria-hidden="true">▾</span>
            </summary>
            ${wx ? `
                <div class="tp-wx-popover" role="region" aria-label="${escapeHtml(t('wx.title'))}">
                    <div class="tp-wx-pop-head">
                        <strong>${escapeHtml(t('wx.title'))}</strong>
                        <div class="tp-wx-pop-head-right">
                            <span class="tp-wx-mode-badge${isLive ? ' is-live' : ' is-seasonal'}" title="${escapeHtml(t(modeKey))}">${escapeHtml(t(shortBadgeKey))}</span>
                            ${refreshBtnHtml}
                        </div>
                    </div>
                    <div class="tp-wx-pop-cities">
                        ${renderPopoverCity(wx.origin)}
                        <span class="tp-wx-arrow" aria-hidden="true">↔</span>
                        ${renderPopoverCity(wx.destination)}
                    </div>
                    ${destDays.length > 0 ? `
                        <div class="tp-wx-chart-head">${escapeHtml(t('wx.chartTitle'))}</div>
                        <ul class="tp-wx-pop-days">${renderDailyTempChartRows(destDays)}</ul>
                    ` : ''}
                    <div class="tp-wx-packing-box">
                        <strong class="tp-wx-packing-title">${escapeHtml(t('wx.packingTitle'))}</strong>
                        <ul class="tp-wx-packing-list">
                            ${packingTips.map(tip => `<li>${escapeHtml(tip)}</li>`).join('')}
                        </ul>
                    </div>
                </div>
            ` : ''}
        </details>
    </div>`;
}
