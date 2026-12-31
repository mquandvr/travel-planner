import {
    CLOSE_ICON_SVG, extractQuickAreaPills, formatVnd, getDisplayAddress, getDisplayPlaceName,
    getTopicPlaceholderDataUri, normalizeMediaTopic, renderDesktopMapToggleBtn,
    renderDesktopWorkspaceToolbarShell, renderDesktopWorkspaceTopBar, renderSafeImage,
    renderSplitMapOverlayChrome, renderTripPlaceActions, renderTripSkeletonPlayer
} from '../../../../common';
import { currentLang, escapeHtml, getActiveUiPlatform, t } from '../../../../core';
import type { OptimizedDayRoute, TripPlan, UiPlatform } from '../../../../core';
import { findCachedPlaceImageUrlSync } from '../../../../services/place-image-cache.helper';
import { type PriceDisplayMode } from '../../../transport';
import { buildDetailedBudgetBreakdown, formatCompactVnd } from '../../domain/budget-detail.helper';
import { formatLunarDayBadge } from '../../domain/lunar-calendar.helper';
import { normalizeEntityNameKey, resolveItemDisplayImage } from '../../domain/place-media.helper';
import { buildPeriodSummarySlots, getOutdoorActivityWeatherAlert } from '../../domain/weather-advisory.helper';
import { checkOpeningStatus, getDestinationTimeZone } from '../../domain/timezone-hours.helper';
import {
    getTimelineBlockFocusId,
    getTimelineDayAreaPlaces,
    isTimelineTransitOrRoutineBlock
} from '../../domain/timeline-map-route.helper';
import { findDayWeather, findHourlyWeather } from '../../infrastructure/weather.api';
import { renderSafeWeatherIcon } from './itinerary-weather.renderer';
import { dayColorFor } from './itinerary-map-tab.renderer';

export { renderChecklistCard, renderBudgetChecklistRail, renderBudgetFullscreenDialog, renderBudgetBreakdownCard, renderSourcesTab, type BudgetPanelSide } from './itinerary-sections.renderer';
export { renderFlightsStep, renderHotelsStep, renderMissingPrereqNote, type StaySubTab, type StayTabViewOptions } from './itinerary-stay-steps.renderer';

const PIN_ICON_SVG = `<svg class="tp-vtl-pin-ico" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>`;

function formatShortClock(rawTime: string): string { return String(rawTime || '').trim().replace(/^0(\d:\d\d)/, '$1'); }

function formatDurationLabel(durationMin: number): string {
    if (!durationMin || durationMin <= 0) return '';
    const hours = Math.floor(durationMin / 60);
    const mins = durationMin % 60;
    if (hours === 0) return `${mins} ${t('tl.durationUnit')}`;
    if (mins === 0) return `${hours} ${t('tl.hourUnit')}`;
    return `${hours} ${t('tl.hourUnit')} ${mins} ${t('tl.durationUnit')}`;
}

function renderStopCostHtml(costEntry: { kind: string; stopCostVnd: number }, costNote?: string): string {
    if (costEntry.kind === 'activity') return `<span class="tp-vtl-cost tp-mono" data-block-cost-vnd="${costEntry.stopCostVnd}">${escapeHtml(formatVnd(costEntry.stopCostVnd))}</span>`;
    if (costEntry.kind === 'included_hotel') return `<span class="tp-vtl-cost-note" data-cost-kind="included-hotel">${escapeHtml(t('tl.includedInHotel'))}</span>`;
    if (costEntry.kind === 'included_transport') return `<span class="tp-vtl-cost-note" data-cost-kind="included-transport">${escapeHtml(t('tl.includedInTransport'))}</span>`;
    return costNote && /miễn phí|free/i.test(costNote) ? `<span class="tp-vtl-cost-note" data-cost-kind="free">${escapeHtml(t('tl.freeLabel'))}</span>` : '';
}

export type TimelineMobilePane = 'schedule' | 'map';

export function renderDaysTab(
    plan: TripPlan,
    activeDay: number,
    focusedPlaceId: string | null = null,
    opts: {
        routes?: OptimizedDayRoute[];
        priceMode?: PriceDisplayMode;
        mobilePane?: TimelineMobilePane;
        isSplitMap?: boolean;
        isSplitCollapsed?: boolean;
        activeArea?: string;
        platform?: UiPlatform;
    } = {}
): string {
    const lang = currentLang();
    const platform = opts.platform ?? getActiveUiPlatform();
    const isDesktopPlatform = platform === 'desktop';
    const isSplitPlatform = platform === 'desktop' || platform === 'tablet';
    const isDesktopSplit = isSplitPlatform && opts.isSplitMap !== false;
    const routes = opts.routes || [];
    const priceMode = opts.priceMode || 'group';
    const mobilePane = opts.mobilePane === 'map' ? 'map' : 'schedule';
    const isSplitCollapsed = Boolean(opts.isSplitCollapsed);
    const activeArea = opts.activeArea || '';
    const destCity = plan.request.destination;
    const destTz = getDestinationTimeZone(destCity);
    const budgetReport = buildDetailedBudgetBreakdown(plan, routes, priceMode, lang);
    const placeById = new Map((plan.places || []).map(p => [p.id, p]));
    const placeByName = new Map((plan.places || []).map(p => [normalizeEntityNameKey(p.name), p]));
    const areaPills = extractQuickAreaPills(getTimelineDayAreaPlaces(plan, activeDay), activeArea, lang);
    const cacheLookup = (name: string, dest?: string) => findCachedPlaceImageUrlSync(name, dest);
    let hasRenderedFirstThumb = false;
    const visibleDays = activeDay === 0 ? plan.itinerary : plan.itinerary.filter(d => d.day === activeDay);

    const dayTotalCost = (dayNum: number): number => budgetReport.daySchedules[dayNum].dayTotalVnd;
    const isMapView = mobilePane === 'map';
    const dayPillsStripHtml = `<trip-filter-bar active-value="${activeDay}">
        <div class="tp-day-pills tp-tl-day-strip" role="group" aria-label="${escapeHtml(t('res.tabDays'))}">
            ${plan.itinerary.map(d => {
                const dc = dayColorFor(d.day);
                const dCost = dayTotalCost(d.day);
                const subText = dCost > 0 ? formatCompactVnd(dCost, lang) : `${d.blocks.length} ${t('tl.activitiesUnit')}`;
                return `<button type="button" class="tp-pill tp-day-card-pill${activeDay === d.day ? ' is-active' : ''}" data-day-filter="${d.day}" data-day-total-vnd="${dCost}" style="--day-color:${dc};"><span class="tp-day-pill-title">${escapeHtml(t('res.dayPrefix'))} ${d.day}</span><span class="tp-day-pill-sub tp-mono">${escapeHtml(subText)}</span></button>`;
            }).join('')}
            <button type="button" class="tp-pill tp-day-card-pill${activeDay === 0 ? ' is-active' : ''}" data-day-filter="0"><span class="tp-day-pill-title">${escapeHtml(t('tl.totalShort'))}</span><span class="tp-day-pill-sub tp-mono">${plan.itinerary.length} ${escapeHtml(t('res.metaDays'))}</span></button>
        </div>
        </trip-filter-bar>`;

    const topBarHtml = isDesktopPlatform
        ? renderDesktopWorkspaceToolbarShell({
            surface: 'days',
            isSplitMap: isDesktopSplit,
            topBarHtml: renderDesktopWorkspaceTopBar({
                surface: 'days',
                leftHtml: dayPillsStripHtml,
                rightHtml: renderDesktopMapToggleBtn({ surface: 'days', isMapOpen: isDesktopSplit, showLabel: t('map.btnShowMap'), closeLabel: t('map.closeMap') })
            })
        })
        : (isSplitPlatform
            ? `<div class="tp-tl-tablet-topbar">${dayPillsStripHtml}${renderDesktopMapToggleBtn({ surface: 'days', isMapOpen: isDesktopSplit, showLabel: t('map.btnShowMap'), closeLabel: t('map.closeMap') })}</div>`
            : `${dayPillsStripHtml}
        <div class="tp-tl-mobile-switcher" role="tablist" aria-label="${escapeHtml(t('res.tabDays'))}">
            <button type="button" role="tab" class="tp-tl-mob-tab${mobilePane === 'schedule' ? ' is-active' : ''}" aria-selected="${mobilePane === 'schedule' ? 'true' : 'false'}" data-tl-pane="schedule">${escapeHtml(t('tl.viewScheduleTab'))}</button>
            <button type="button" role="tab" class="tp-tl-mob-tab${mobilePane === 'map' ? ' is-active' : ''}" aria-selected="${mobilePane === 'map' ? 'true' : 'false'}" data-tl-pane="map">${escapeHtml(t('tl.viewMapTab'))}</button>
        </div>`);

    const pairModeCls = isSplitPlatform
        ? (isDesktopSplit ? 'is-desktop-split' : 'is-desktop-list')
        : `is-tl-${mobilePane} is-mob-${mobilePane}`;

    const mobMapTopbarHtml = !isSplitPlatform
        ? `<div class="tp-mob-map-topbar" role="toolbar" aria-label="${escapeHtml(t('res.tabDays'))}">
            <div class="tp-mob-map-day-strip" role="group" aria-label="${escapeHtml(t('res.tabDays'))}">
                ${plan.itinerary.map(d => `<button type="button" class="tp-mob-map-day-pill${activeDay === d.day ? ' is-active' : ''}" data-day-filter="${d.day}" style="--day-color:${dayColorFor(d.day)};">${escapeHtml(t('res.dayPrefix'))} ${d.day}</button>`).join('')}
                <button type="button" class="tp-mob-map-day-pill${activeDay === 0 ? ' is-active' : ''}" data-day-filter="0">${escapeHtml(t('tl.totalShort'))}</button>
            </div>
            <button type="button" class="tp-mob-map-close-btn" data-exit-split-map="days" aria-label="${escapeHtml(t('map.closeMap'))}" title="${escapeHtml(t('map.closeMap'))}">${CLOSE_ICON_SVG}</button>
        </div>`
        : '';

    return `
    <div class="tp-tab-stack tp-tl-readonly-wrap${isMapView ? ' is-tl-map-active' : ' is-tl-schedule-active'}" data-tl-surface="days">
        ${topBarHtml}
        <div class="tp-tl-main-pair ${pairModeCls}">
            <div class="tp-days-list tp-tl-scroll-col">
                <div class="tp-list-items-wrap">
                ${visibleDays.map(day => {
                    const dayWx = findDayWeather(plan.weather, day.date);
                    const dc = dayColorFor(day.day);
                    const daySchedule = budgetReport.daySchedules[day.day];
                    const dCost = dayTotalCost(day.day);
                    const firstTime = day.blocks[0]?.time ? formatShortClock(day.blocks[0].time) : '';
                    const lastTime = day.blocks.length > 1 && day.blocks[day.blocks.length - 1]?.time ? formatShortClock(day.blocks[day.blocks.length - 1].time) : '';
                    const timeSpan = firstTime && lastTime ? `${firstTime} – ${lastTime}` : firstTime;
                    const periodSlots = dayWx ? buildPeriodSummarySlots(dayWx, lang) : [];
                    const dayWxMeta = [dayWx && typeof dayWx.humidityPct === 'number' ? `${t('wx.humidity')} ${dayWx.humidityPct}%` : '', dayWx && typeof dayWx.windSpeedKmh === 'number' ? `${t('wx.wind')} ${dayWx.windSpeedKmh} km/h` : ''].filter(Boolean);
                    const lunarBadge = formatLunarDayBadge(day.date, lang) || day.lunarLabel || '';
                    const cityBadge = day.city && day.city !== destCity ? day.city : '';
                    return `
                    <article class="tp-day-card has-day-color" data-day-num="${day.day}" data-day-total-vnd="${dCost}" style="--day-color:${dc};">
                        <header class="tp-day-head">
                            <div class="tp-day-head-main">
                                <h3>${escapeHtml(day.title)}</h3>
                                <div class="tp-day-submeta tp-mono">
                                    ${lunarBadge ? `<span class="tp-day-lunar-pill">${escapeHtml(lunarBadge)}</span>` : ''}
                                    ${cityBadge ? `<span class="tp-day-city-pill">${escapeHtml(cityBadge)}</span>` : ''}
                                    <span>${day.blocks.length} ${escapeHtml(t('tl.activitiesUnit'))}${timeSpan ? ` · ${escapeHtml(timeSpan)}` : ''}</span>
                                    ${dayWx ? `
                                        <details class="tp-day-wx-details">
                                            <summary class="tp-day-wx-trigger tp-day-wx-inline" title="${escapeHtml(t('wx.dayDetailHint'))}">
                                                ${renderSafeWeatherIcon(dayWx.icon)}
                                                <span>${dayWx.minC}–${dayWx.maxC}°C</span>
                                                <span aria-hidden="true">·</span>
                                                <span>${dayWx.rainProb}%</span>
                                                <span class="tp-day-wx-caret" aria-hidden="true">▾</span>
                                            </summary>
                                            <div class="tp-day-wx-periods" role="region" aria-label="${escapeHtml(day.title)}">
                                                <div class="tp-day-wx-cond-line">${escapeHtml(dayWx.condition)}${dayWxMeta.length > 0 ? ` · ${escapeHtml(dayWxMeta.join(' · '))}` : ''}</div>
                                                <div class="tp-day-wx-slot-grid">
                                                    ${periodSlots.map(slot => `
                                                        <div class="tp-day-wx-slot">
                                                            <span class="tp-day-wx-slot-lbl">${escapeHtml(slot.label)}</span>
                                                            <span class="tp-day-wx-slot-temp">${renderSafeWeatherIcon(slot.icon)} <strong>${slot.tempC}°C</strong></span>
                                                            <span class="tp-day-wx-slot-rain">${escapeHtml(t('wx.rainShort'))} ${slot.rainProb}%</span>
                                                        </div>
                                                    `).join('')}
                                                </div>
                                            </div>
                                        </details>
                                    ` : ''}
                                </div>
                            </div>
                            ${dCost > 0 ? `
                                <div class="tp-day-head-cost">
                                    <strong class="tp-day-cost-val tp-mono" data-day-header-vnd="${dCost}">${escapeHtml(formatVnd(dCost))}</strong>
                                    <span class="tp-day-cost-lbl">${escapeHtml(t('tl.estimatedLabel'))}</span>
                                </div>` : ''}
                        </header>
                        <ol class="tp-vtimeline">
                            ${day.blocks.map((b, blockIdx) => {
                                const linkedPlace = (b.placeId ? placeById.get(b.placeId) : undefined)
                                    || placeByName.get(normalizeEntityNameKey(b.place));
                                const focusId = getTimelineBlockFocusId(plan, day, b, blockIdx);
                                const isMapOnlyRoutine = isTimelineTransitOrRoutineBlock(b, linkedPlace);
                                const durationLabel = formatDurationLabel(b.durationMin || linkedPlace?.durationMin || 0);
                                const bufferLabel = typeof b.bufferMin === 'number' && b.bufferMin > 0 ? `+${b.bufferMin} ${t('tl.bufferUnit')}` : '';
                                const startClock = formatShortClock(b.startTime || b.time);
                                const endClock = b.endTime ? formatShortClock(b.endTime) : '';
                                const timeLabel = endClock ? `${escapeHtml(startClock)}<span class="tp-vtl-end-time">${escapeHtml(endClock)}</span>` : escapeHtml(startClock);
                                const stopImage = resolveItemDisplayImage(b, plan, cacheLookup);
                                const stopTopic = normalizeMediaTopic(linkedPlace?.category || b.category || 'play');
                                const fallbackThumb = `<img class="tp-vtl-thumb is-fallback is-loaded is-instant" src="${escapeHtml(getTopicPlaceholderDataUri(stopTopic))}" alt="${escapeHtml(b.place)}" width="56" height="56" data-no-progressive-img="1" data-topic-placeholder="${escapeHtml(stopTopic)}">`;
                                const isFirstThumb = Boolean(stopImage && !hasRenderedFirstThumb);
                                if (isFirstThumb) hasRenderedFirstThumb = true;
                                const thumbHtml = stopImage
                                    ? `<span class="tp-vtl-thumb-frame tp-img-skeleton">${renderTripSkeletonPlayer({ aspect: '1/1', variant: 'thumb', isHidden: false })}${renderSafeImage({
                                        src: stopImage, alt: b.place, className: 'tp-vtl-thumb', width: 56, height: 56,
                                        loading: 'eager', fetchPriority: isFirstThumb ? 'high' : undefined,
                                        emptyHtml: fallbackThumb, topic: linkedPlace?.category || b.category || 'play', placeName: b.place
                                    })}</span>`
                                    : `<span class="tp-vtl-thumb-frame is-fallback">${fallbackThumb}</span>`;
                                const rawSourceLink = b.sourceLink || linkedPlace?.sourceLink || '';
                                const stopSourceLink = /^https?:\/\/.+/i.test(rawSourceLink.trim()) ? rawSourceLink.trim() : '';
                                const openHoursRaw = b.openHours || linkedPlace?.openHours;
                                const schedHoursStatus = openHoursRaw ? checkOpeningStatus(openHoursRaw, destTz, b.startTime || b.time, lang) : null;
                                const hoursWarnBadge = schedHoursStatus?.code === 'closed' && schedHoursStatus.warningBadge ? schedHoursStatus.warningBadge : '';
                                const hrWx = findHourlyWeather(dayWx, b.startTime || b.time);
                                const wxAlert = getOutdoorActivityWeatherAlert({ place: b.place, category: b.category || linkedPlace?.category }, hrWx, dayWx, lang);
                                const costEntry = daySchedule.blocks[blockIdx];
                                const stopCostHtml = renderStopCostHtml(costEntry, b.costNote);
                                const transitCostHtml = costEntry.transitCostVnd > 0
                                    ? `<span class="tp-vtl-transit-cost tp-mono" data-block-cost-vnd="${costEntry.transitCostVnd}">${escapeHtml(t('tl.localTransitLabel'))}: ${escapeHtml(formatVnd(costEntry.transitCostVnd))}</span>`
                                    : '';
                                const metaParts = [durationLabel ? `<span class="tp-vtl-dur-row">${escapeHtml(durationLabel)}</span>` : '', bufferLabel ? `<span class="tp-vtl-dur-row tp-vtl-buffer">${escapeHtml(bufferLabel)}</span>` : '', stopCostHtml, transitCostHtml].filter(Boolean);
                                const isSameLinkedName = Boolean(
                                    linkedPlace && normalizeEntityNameKey(b.place) === normalizeEntityNameKey(linkedPlace.name)
                                );
                                const blockPlaceInput = {
                                    name: b.place, localName: b.localName || linkedPlace?.localName,
                                    address: b.address || linkedPlace?.address,
                                    addressEn: b.addressEn || linkedPlace?.addressEn, addressVi: b.addressVi || linkedPlace?.addressVi,
                                    addressLocal: b.addressLocal || linkedPlace?.addressLocal, area: b.area || linkedPlace?.area,
                                    destination: b.city || linkedPlace?.city || destCity, lat: b.lat ?? linkedPlace?.lat, lng: b.lng ?? linkedPlace?.lng,
                                    googlePlaceId: b.googlePlaceId || linkedPlace?.googlePlaceId,
                                    bilingual: isSameLinkedName ? linkedPlace?.bilingual : undefined
                                };
                                const displayPlaceName = getDisplayPlaceName(blockPlaceInput, lang);
                                const addrText = getDisplayAddress(blockPlaceInput, lang);
                                const isFocused = Boolean(focusedPlaceId && focusId && focusId === focusedPlaceId);

                                const bodyTriggerAttrs = isMapOnlyRoutine
                                    ? 'class="tp-vtl-body-flex is-routine-block" data-tl-routine-block="1"'
                                    : `class="tp-vtl-body-flex tp-vtl-detail-trigger" data-open-detail-tl-day="${day.day}" data-open-detail-tl-idx="${blockIdx}"`;

                                return `
                                <li class="tp-vtl-item is-readonly${isFocused ? ' is-selected is-map-focused' : ''}" data-item-id="tl-d${day.day}-b${blockIdx}"${focusId ? ` data-tl-place-id="${escapeHtml(focusId)}"` : ''} data-tl-time="${escapeHtml(b.time)}" data-tl-name="${escapeHtml(displayPlaceName)}">
                                    <time class="tp-vtl-time-col tp-mono">${timeLabel}</time>
                                    <div class="tp-vtl-axis" aria-hidden="true">
                                        <span class="tp-vtl-dot"></span>
                                        <span class="tp-vtl-line"></span>
                                    </div>
                                    <div class="tp-vtl-content">
                                        <div ${bodyTriggerAttrs}>
                                            <div class="tp-vtl-body-main">
                                                <div class="tp-vtl-head-row">
                                                    <strong class="tp-slot-title-static">${escapeHtml(displayPlaceName)}</strong>
                                                </div>
                                                ${metaParts.length > 0 ? `<div class="tp-vtl-meta-row">${metaParts.join('<span class="tp-dot-sep" aria-hidden="true">·</span>')}</div>` : ''}
                                                ${hoursWarnBadge ? `<div class="tp-vtl-hours-warn" role="note">⚠ ${escapeHtml(hoursWarnBadge)}</div>` : ''}
                                                ${wxAlert ? `<div class="tp-vtl-wx-alert is-${wxAlert.level}" role="note">${wxAlert.level === 'rain' ? '☂' : '❄'} ${escapeHtml(wxAlert.text)}</div>` : ''}
                                                <div class="tp-vtl-foot-row">
                                                    <div class="tp-vtl-addr-wrap">
                                                        <span class="tp-vtl-addr-inline" title="${escapeHtml(addrText)}">${PIN_ICON_SVG}<span>${escapeHtml(addrText)}</span></span>
                                                    </div>
                                                </div>
                                            </div>
                                            ${thumbHtml}
                                        </div>
                                        <div class="tp-vtl-actions-row">
                                            ${renderTripPlaceActions({
                                                place: blockPlaceInput,
                                                variant: 'card',
                                                locateAction: focusId ? { attrName: 'data-tl-focus-id', value: focusId } : undefined,
                                                extraButtonsHtml: stopSourceLink
                                                    ? [`<a class="tp-source-link-btn" href="${escapeHtml(stopSourceLink)}" target="_blank" rel="noopener noreferrer">↗ ${escapeHtml(t('tl.sourceLinkBtn'))}</a>`]
                                                    : []
                                            })}
                                        </div>
                                    </div>
                                </li>`;
                            }).join('')}
                                        ${daySchedule.unmatchedTransitCostVnd > 0 ? `<li class="tp-vtl-item is-readonly is-transit-summary"><time class="tp-vtl-time-col tp-mono">—</time><div class="tp-vtl-axis" aria-hidden="true"><span class="tp-vtl-dot"></span></div><div class="tp-vtl-content"><div class="tp-vtl-head-row"><strong class="tp-slot-title-static">${escapeHtml(t('tl.localTransitDayTitle'))}</strong></div><div class="tp-vtl-meta-row"><span class="tp-vtl-transit-cost tp-mono" data-block-cost-vnd="${daySchedule.unmatchedTransitCostVnd}">${escapeHtml(t('tl.localTransitLabel'))}: ${escapeHtml(formatVnd(daySchedule.unmatchedTransitCostVnd))}</span></div></div></li>` : ''}
                        </ol>
                    </article>`;
                }).join('')}
                </div>
                <div class="tp-inline-detail-host" hidden></div>
            </div>

            <aside class="tp-timeline-map-col tp-tl-map-flush" aria-label="${escapeHtml(t('res.routeMapTitle'))}">
                ${mobMapTopbarHtml}
                ${renderSplitMapOverlayChrome({ surface: 'days', closeLabel: t('map.closeMap'), collapseLabel: t('map.collapseList'), expandLabel: t('map.expandList'), isListCollapsed: isSplitCollapsed, hideCollapseBtn: true, hideCloseBtn: true, areaPills, areaAriaLabel: t('map.areaPillsAria'), allAreasLabel: t('map.allAreas') })}
                <map-panel visible="true"><tp-trip-map id="el-timeline-map"></tp-trip-map></map-panel>
            </aside>
        </div>
    </div>`;
}
