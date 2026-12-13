import { escapeHtml, formatDateDdMmYyyy, t } from '../../../core';
import type { CityWeatherReport, TripPlan } from '../../../core';

function renderCityCard(label: string, report: CityWeatherReport, isOrigin: boolean): string {
    const firstDay = report.days[0];
    const lastDay = report.days[report.days.length - 1];
    return `
    <article class="tp-wx-city">
        <div class="tp-wx-city-top">
            <div>
                <span class="tp-wx-role">${escapeHtml(label)}</span>
                <h4>${escapeHtml(report.city)}</h4>
            </div>
            ${typeof report.currentTempC === 'number' ? `
                <div class="tp-wx-now">
                    <span class="tp-wx-temp tp-mono">${report.currentIcon || ''} ${report.currentTempC}°C</span>
                    <small>${escapeHtml(report.currentCondition || '')}</small>
                </div>
            ` : ''}
        </div>

        <div class="tp-wx-meta-row">
            <span class="tp-mono"><strong>${report.avgMinC}–${report.avgMaxC}°C</strong></span>
            <span>${escapeHtml(report.rainyDaysHint)}</span>
        </div>

        <p class="tp-wx-hist">${escapeHtml(report.historicalNote)}</p>

        ${isOrigin && firstDay ? `
            <div class="tp-wx-origin-dates tp-mono">
                <span>${escapeHtml(t('wx.departLabel'))} (${escapeHtml(formatDateDdMmYyyy(firstDay.date))}): ${firstDay.icon} ${firstDay.minC}–${firstDay.maxC}°C · ${firstDay.rainProb}%</span>
                ${lastDay && lastDay.date !== firstDay.date ? `
                    <span>${escapeHtml(t('wx.returnLabel'))} (${escapeHtml(formatDateDdMmYyyy(lastDay.date))}): ${lastDay.icon} ${lastDay.minC}–${lastDay.maxC}°C · ${lastDay.rainProb}%</span>
                ` : ''}
            </div>
        ` : ''}
    </article>`;
}

export function renderWeatherPanel(plan: TripPlan, isLoading = false): string {
    const wx = plan.weather;
    const isStatic = typeof __TP_STATIC_MODE__ !== 'undefined' && __TP_STATIC_MODE__;
    const modeKey = wx?.mode === 'live' ? 'wx.modeLive' : wx?.mode === 'historical' ? 'wx.modeHist' : 'wx.modeSeasonal';

    return `
    <section class="tp-wx-panel" aria-labelledby="tp-wx-heading">
        <header class="tp-wx-head">
            <div>
                <h3 id="tp-wx-heading">${escapeHtml(t('wx.title'))}</h3>
                <span class="tp-muted">${wx ? escapeHtml(t(modeKey)) : escapeHtml(t('wx.emptyHint'))}</span>
            </div>
            ${!isStatic ? `
                <button type="button" class="btn btn-sm" id="btn-refresh-weather"${isLoading ? ' disabled' : ''}>
                    ${escapeHtml(t(isLoading ? 'wx.btnLoading' : 'wx.btnRefresh'))}
                </button>
            ` : ''}
        </header>

        ${wx ? `
            <div class="tp-wx-grid">
                ${renderCityCard(t('wx.originLabel'), wx.origin, true)}
                ${renderCityCard(t('wx.destLabel'), wx.destination, false)}
            </div>
        ` : ''}
    </section>`;
}
