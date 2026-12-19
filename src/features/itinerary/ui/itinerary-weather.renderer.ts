import { escapeHtml, formatDateDdMmYyyy, t } from '../../../core';
import type { CityWeatherReport, TripPlan } from '../../../core';

const COLORED_WEATHER_SVGS: Record<string, string> = {
    sun: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="4.5" fill="#f59e0b"/><path d="M12 2.5v2.2M12 19.3v2.2M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6" stroke="#f59e0b" stroke-width="2" stroke-linecap="round"/></svg>',
    partly: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" aria-hidden="true"><circle cx="9.5" cy="9" r="3.5" fill="#f59e0b"/><path d="M9.5 3.2v1.3M4.5 9H3.2M6 5.5l-.9-.9M13 5.5l.9-.9" stroke="#f59e0b" stroke-width="1.6" stroke-linecap="round"/><path d="M7.5 18.5h9.2a3.3 3.3 0 0 0 .4-6.58A4.6 4.6 0 0 0 8.2 10.7a3.8 3.8 0 0 0-.7 7.8Z" fill="#94a3b8"/></svg>',
    cloud: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" aria-hidden="true"><path d="M6.8 18.5h10.4a3.6 3.6 0 0 0 .45-7.17A5.1 5.1 0 0 0 7.7 10a4.2 4.2 0 0 0-.9 8.5Z" fill="#94a3b8"/></svg>',
    rain: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" aria-hidden="true"><path d="M6.5 15.5h10.7a3.4 3.4 0 0 0 .4-6.77A4.9 4.9 0 0 0 7.9 7.5a4 4 0 0 0-1.4 8Z" fill="#64748b"/><path d="M8.5 18l-1 2.6M12.5 18l-1 2.6M16.5 18l-1 2.6" stroke="#3b82f6" stroke-width="1.8" stroke-linecap="round"/></svg>',
    storm: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" aria-hidden="true"><path d="M6.5 14.8h10.7a3.4 3.4 0 0 0 .4-6.77A4.9 4.9 0 0 0 7.9 6.8a4 4 0 0 0-1.4 8Z" fill="#475569"/><path d="M13 15.2l-2 3.4h2.4l-1.4 3.2" stroke="#eab308" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    snow: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" aria-hidden="true"><path d="M6.5 15.2h10.7a3.4 3.4 0 0 0 .4-6.77A4.9 4.9 0 0 0 7.9 7.2a4 4 0 0 0-1.4 8Z" fill="#94a3b8"/><circle cx="9" cy="18.8" r="1.1" fill="#38bdf8"/><circle cx="12.5" cy="19.5" r="1.1" fill="#38bdf8"/><circle cx="16" cy="18.8" r="1.1" fill="#38bdf8"/></svg>'
};

export function renderSafeWeatherIcon(icon: string): string {
    const raw = String(icon || '').trim();
    if (!raw) return '';
    if (/⛈|⚡/.test(raw)) return COLORED_WEATHER_SVGS.storm;
    if (/❄|🌨/.test(raw)) return COLORED_WEATHER_SVGS.snow;
    if (/🌧|🌦|☂/.test(raw)) return COLORED_WEATHER_SVGS.rain;
    if (/⛅|🌤/.test(raw)) return COLORED_WEATHER_SVGS.partly;
    if (/☁|🌫/.test(raw)) return COLORED_WEATHER_SVGS.cloud;
    if (/☀|🌞/.test(raw)) return COLORED_WEATHER_SVGS.sun;
    if (/^<svg\b/i.test(raw)) return '';
    return escapeHtml(raw);
}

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
                    <span class="tp-wx-temp tp-mono">${renderSafeWeatherIcon(report.currentIcon || '')} ${report.currentTempC}°C</span>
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
                <span>${escapeHtml(t('wx.departLabel'))} (${escapeHtml(formatDateDdMmYyyy(firstDay.date))}): ${renderSafeWeatherIcon(firstDay.icon)} ${firstDay.minC}–${firstDay.maxC}°C · ${firstDay.rainProb}%</span>
                ${lastDay && lastDay.date !== firstDay.date ? `
                    <span>${escapeHtml(t('wx.returnLabel'))} (${escapeHtml(formatDateDdMmYyyy(lastDay.date))}): ${renderSafeWeatherIcon(lastDay.icon)} ${lastDay.minC}–${lastDay.maxC}°C · ${lastDay.rainProb}%</span>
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
