import { BACK_ARROW_ICON_SVG } from '../../../../common';
import { currentLang, escapeHtml, formatDateDdMmYyyy, t, type LangCode } from '../../../../core';
import type { CityWeatherReport, DailyWeatherSummary, TripPlan } from '../../../../core';
import { buildWeatherPackingAdvice } from '../../domain/weather-advisory.helper';
import { WEATHER_PATTERNS_EN, WEATHER_PATTERNS_VI } from '../../domain/weather-simulation.data';
import { resolveWeatherIconSvg } from './weather-icons.data';

const EXTRA_WEATHER_COND_PAIRS: ReadonlyArray<readonly [string, string]> = [
    ['Nắng nhẹ, trời quang', 'Clear & bright skies'],
    ['Trời quang mây', 'Clear skies'],
    ['Quang mây', 'Clear skies'],
    ['Ít mây', 'Partly cloudy'],
    ['Nhiều mây', 'Cloudy'],
    ['Mưa nhẹ', 'Light rain'],
    ['Mưa rào', 'Rain showers'],
    ['Mưa phùn', 'Light drizzle'],
    ['Sương mù', 'Foggy'],
    ['Se lạnh', 'Chilly'],
    ['Có giông', 'Thunderstorms']
];

const VI_TO_EN_COND = new Map<string, string>([
    ...WEATHER_PATTERNS_VI.map((p, idx): [string, string] => [p.condition.toLowerCase(), WEATHER_PATTERNS_EN[idx]?.condition || p.condition]),
    ...EXTRA_WEATHER_COND_PAIRS.map(([vi, en]): [string, string] => [vi.toLowerCase(), en])
]);

const EN_TO_VI_COND = new Map<string, string>([
    ...WEATHER_PATTERNS_EN.map((p, idx): [string, string] => [p.condition.toLowerCase(), WEATHER_PATTERNS_VI[idx]?.condition || p.condition]),
    ...EXTRA_WEATHER_COND_PAIRS.map(([vi, en]): [string, string] => [en.toLowerCase(), vi])
]);

export function localizeWeatherCondition(raw: string, lang: LangCode = currentLang()): string {
    const trimmed = String(raw || '').trim();
    if (!trimmed) return '';
    const key = trimmed.toLowerCase();
    return lang === 'en' ? (VI_TO_EN_COND.get(key) ?? trimmed) : (EN_TO_VI_COND.get(key) ?? trimmed);
}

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

function renderCityComparisonCard(report: CityWeatherReport, roleLabel: string): string {
    const icon = renderSafeWeatherIcon(report.currentIcon || '');
    const cond = localizeWeatherCondition(report.currentCondition || report.rainyDaysHint || '', currentLang());
    const metaParts: string[] = [];
    if (typeof report.currentHumidityPct === 'number') metaParts.push(`${t('wx.humidity')} ${report.currentHumidityPct}%`);
    if (typeof report.currentWindKmh === 'number') metaParts.push(`${t('wx.wind')} ${report.currentWindKmh} km/h`);
    return `
    <div class="tp-wx-fs-city">
        <span class="tp-wx-fs-city-role">${escapeHtml(roleLabel)}</span>
        <strong class="tp-wx-fs-city-name">${escapeHtml(report.city)}</strong>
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
                <span class="tp-wx-pop-cond">${renderSafeWeatherIcon(d.icon)}<span>${escapeHtml(localizeWeatherCondition(d.condition, currentLang()))}</span></span>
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
    const destDays = wx?.destination.days || [];
    const firstDay = destDays[0] || wx?.origin.days[0];
    const destIcon = renderSafeWeatherIcon(wx?.destination.currentIcon || firstDay?.icon || 'partlyCloudy');
    const destTemp = wx ? cityTempText(wx.destination) : '';
    const rawCond = localizeWeatherCondition(String(wx?.destination.currentCondition || firstDay?.condition || '').trim(), lang);
    const shortCond = rawCond ? ` · ${rawCond}` : '';
    const rainText = firstDay && firstDay.rainProb > 0 ? ` · ${firstDay.rainProb}%` : '';
    const routeCompare = wx
        ? `${wx.origin.city} ${cityTempText(wx.origin)} → ${wx.destination.city} ${destTemp}`
        : t('wx.forecastHint');
    const visibleText = wx ? `${destTemp}${shortCond}${rainText}` : t('wx.title');

    const summaryContent = wx
        ? `${destIcon}<span class="tp-wx-inline-text"><strong class="tp-mono tp-wx-pill-temp">${escapeHtml(destTemp)}</strong>${shortCond ? `<span class="tp-wx-pill-cond">${escapeHtml(shortCond)}</span>` : ''}${rainText ? `<span class="tp-mono tp-wx-pill-rain">${escapeHtml(rainText)}</span>` : ''}</span>`
        : `${destIcon}<span class="tp-wx-inline-text tp-wx-pill-empty">${escapeHtml(t('wx.title'))}</span>`;

    return `
    <span class="tp-wx-inline-host">
        <button type="button" class="tp-wx-inline-trigger${isLoading ? ' is-loading' : ''}" id="btn-open-weather-fs" data-open-weather-fs="1" aria-haspopup="dialog" title="${escapeHtml(routeCompare)}" aria-label="${escapeHtml(`${visibleText} — ${t('wx.title')}: ${routeCompare}`)}">
            <span class="tp-wx-inline-summary">${summaryContent}</span>
        </button>
    </span>`;
}

export function renderWeatherFullscreenDialog(isOpen: boolean, plan: TripPlan, isLoading = false): string {
    if (!isOpen) return '';
    const wx = plan.weather;
    const lang = currentLang();
    const isLive = wx?.mode === 'live';
    const modeKey = isLive ? 'wx.modeLive' : wx?.mode === 'historical' ? 'wx.modeHist' : 'wx.modeSeasonal';
    const shortBadgeKey = isLive ? 'wx.liveBadge' : 'wx.seasonalBadge';
    const destDays = wx?.destination.days || [];
    const refreshLabel = t(isLoading ? 'wx.btnLoading' : 'wx.btnRefresh');
    const packingTips = wx ? buildWeatherPackingAdvice(wx.destination, lang) : [];
    const routeSubtitle = `${plan.request.origin} → ${plan.request.destination}`;

    const refreshBtnHtml = `<button type="button" class="tp-wx-inline-refresh${isLoading ? ' is-loading' : ''}" id="btn-refresh-weather"${isLoading ? ' disabled' : ''} aria-label="${escapeHtml(refreshLabel)}" title="${escapeHtml(refreshLabel)}"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/></svg></button>`;

    return `
    <dialog class="tp-wx-fs-dialog" id="tp-wx-fs-dialog" aria-labelledby="tp-wx-fs-title">
        <trip-fullscreen-view class="tp-wx-fs-view" mode="dialog" title="${escapeHtml(t('wx.title'))}" back-label="${escapeHtml(t('btn.back'))}">
            <header class="tp-wx-fs-head">
                <button type="button" class="tp-fs-back-btn" id="btn-wx-fs-close" aria-label="${escapeHtml(t('btn.back'))}">
                    ${BACK_ARROW_ICON_SVG}<span>${escapeHtml(t('btn.back'))}</span>
                </button>
                <div class="tp-wx-fs-head-info">
                    <h3 class="tp-fs-title" id="tp-wx-fs-title">${escapeHtml(t('wx.title'))}</h3>
                    <p class="tp-wx-fs-sub">${escapeHtml(routeSubtitle)}</p>
                </div>
                <div class="tp-wx-pop-head-right">
                    ${wx ? `<span class="tp-wx-mode-badge${isLive ? ' is-live' : ' is-seasonal'}" title="${escapeHtml(t(modeKey))}">${escapeHtml(t(shortBadgeKey))}</span>` : ''}
                    ${refreshBtnHtml}
                </div>
            </header>
            <div class="tp-wx-fs-body">
                <div class="tp-wx-fs-inner">
                    ${wx ? `
                        <section class="tp-wx-fs-section" aria-label="${escapeHtml(routeSubtitle)}">
                            <div class="tp-wx-fs-cities">
                                ${renderCityComparisonCard(wx.origin, t('form.origin'))}
                                <span class="tp-wx-arrow tp-wx-fs-arrow" aria-hidden="true">↔</span>
                                ${renderCityComparisonCard(wx.destination, t('form.destination'))}
                            </div>
                        </section>
                        ${destDays.length > 0 ? `
                            <section class="tp-wx-fs-section" aria-labelledby="tp-wx-fs-days-title">
                                <h4 class="tp-wx-chart-head" id="tp-wx-fs-days-title">${escapeHtml(t('wx.chartTitle'))}</h4>
                                <ul class="tp-wx-fs-days">${renderDailyTempChartRows(destDays)}</ul>
                            </section>
                        ` : ''}
                        <section class="tp-wx-packing-box" aria-labelledby="tp-wx-fs-pack-title">
                            <strong class="tp-wx-packing-title" id="tp-wx-fs-pack-title">${escapeHtml(t('wx.packingTitle'))}</strong>
                            <ul class="tp-wx-packing-list">
                                ${packingTips.map(tip => `<li>${escapeHtml(tip)}</li>`).join('')}
                            </ul>
                        </section>
                    ` : `
                        <div class="tp-wx-fs-empty">
                            <p class="tp-muted">${escapeHtml(t('wx.forecastHint'))}</p>
                        </div>
                    `}
                </div>
            </div>
        </trip-fullscreen-view>
    </dialog>`;
}
