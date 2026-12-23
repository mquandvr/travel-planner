import { formatFullAddress, formatVnd } from '../../../../common';
import { currentLang, escapeHtml, t } from '../../../../core';
import type { HotelOption, OptimizedDayRoute, TripPlan } from '../../../../core';
import { renderHotelsSection, type HotelFilterState } from '../../../hotel';
import { buildCopyAddressText, renderDirectionsGroup } from '../../../map';
import {
    DEFAULT_TRAIN_FILTER,
    formatTransportShortLabel,
    getSelectedLegTransport,
    renderFlightsSection,
    type FlightFilterState,
    type FlightLegTab,
    type PriceDisplayMode,
    type TrainFilterState,
    type TransportModeId
} from '../../../transport';
import { buildDetailedBudgetBreakdown, formatCompactVnd } from '../../domain/budget-detail.helper';
import { findDayWeather } from '../../infrastructure/weather.api';
import { renderSafeWeatherIcon } from './itinerary-weather.renderer';
import { dayColorFor } from './itinerary-map-tab.renderer';

const PIN_ICON_SVG = `<svg class="tp-vtl-pin-ico" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>`;

function formatShortClock(rawTime: string): string {
    const trimmed = String(rawTime || '').trim();
    return trimmed.replace(/^0(\d:\d\d)/, '$1');
}

function formatDurationLabel(durationMin: number): string {
    if (!durationMin || durationMin <= 0) return '';
    const hours = Math.floor(durationMin / 60);
    const mins = durationMin % 60;
    if (hours === 0) return `${mins} ${t('tl.durationUnit')}`;
    if (mins === 0) return `${hours} ${t('tl.hourUnit')}`;
    return `${hours} ${t('tl.hourUnit')} ${mins} ${t('tl.durationUnit')}`;
}

export {
    renderChecklistCard, renderBudgetChecklistRail, renderBudgetBreakdownCard,
    renderBudgetTab, renderSourcesTab, type BudgetPanelSide
} from './itinerary-sections.renderer';

export type TimelineMobilePane = 'schedule' | 'map';
export type StaySubTab = 'flights' | 'hotels';

export interface StayTabViewOptions {
    subTab: StaySubTab;
    flightFilter: FlightFilterState;
    trainFilter?: TrainFilterState;
    activeTransportMode?: TransportModeId;
    focusedTrainId?: string | null;
    expandedFlightId: string | null;
    flightPage: number;
    isFlightsLoading: boolean;
    hotelFilter: HotelFilterState;
    activePhotoByHotel: Record<string, number>;
    hotelPage: number;
    isHotelsLoading: boolean;
    focusedHotelId: string | null;
    shouldShowHotelMap: boolean;
    priceMode: PriceDisplayMode;
    activeFlightLeg: FlightLegTab;
    regionHotels?: HotelOption[];
    outOfBoundsSelected?: HotelOption[];
}

const DEFAULT_HOTEL_FILTER: HotelFilterState = { star: 'all', propType: 'all', quick: 'all', sort: 'recommended' };
const DEFAULT_FLIGHT_FILTER: FlightFilterState = { sort: 'best', stops: 'all', airline: 'all', timeWindow: 'all' };

export function renderMissingPrereqNote(plan: TripPlan, tab: 'hotels' | 'map' | 'days'): string {
    const hasOut = Boolean(getSelectedLegTransport(plan, 'outbound'));
    const hasRetList = (Array.isArray(plan.returnFlights) && plan.returnFlights.length > 0)
        || (Array.isArray(plan.returnTrains) && plan.returnTrains.length > 0);
    const hasRet = !hasRetList || Boolean(getSelectedLegTransport(plan, 'return'));
    const isMissingFlight = !hasOut || !hasRet;
    const isMissingHotel = !(plan.hotels || []).some(h => h.selected);

    if (tab === 'hotels') {
        if (!isMissingFlight) return '';
        return `
        <div class="tp-step-note-banner" role="status">
            <span>ℹ️ ${escapeHtml(t('note.missingFlight'))}</span>
            <button type="button" class="btn btn-sm tp-note-jump-btn" data-next-tab="flights">${escapeHtml(t('note.goStep1'))}</button>
        </div>`;
    }
    if (!isMissingFlight && !isMissingHotel) return '';
    const msgKey = isMissingFlight && isMissingHotel ? 'note.missingBoth' : (isMissingFlight ? 'note.missingFlight' : 'note.missingHotel');
    return `
    <div class="tp-step-note-banner" role="status">
        <span>ℹ️ ${escapeHtml(t(msgKey))}</span>
        <div class="tp-note-actions">
            ${isMissingFlight ? `<button type="button" class="btn btn-sm tp-note-jump-btn" data-next-tab="flights">${escapeHtml(t('note.goStep1'))}</button>` : ''}
            ${isMissingHotel ? `<button type="button" class="btn btn-sm tp-note-jump-btn" data-next-tab="hotels">${escapeHtml(t('note.goStep2'))}</button>` : ''}
        </div>
    </div>`;
}

export function renderFlightsStep(plan: TripPlan, opts: Partial<StayTabViewOptions> = {}): string {
    const chosenOut = getSelectedLegTransport(plan, 'outbound');
    const chosenRet = getSelectedLegTransport(plan, 'return');
    const pickedParts: string[] = [];
    if (chosenOut) pickedParts.push(`${t('flight.departingLeg')}: ${formatTransportShortLabel(chosenOut)}`);
    if (chosenRet) pickedParts.push(`${t('flight.returnLeg')}: ${formatTransportShortLabel(chosenRet)}`);
    return `
    <div class="tp-tab-stack">
        ${renderFlightsSection(
            plan,
            opts.flightFilter || DEFAULT_FLIGHT_FILTER,
            {
                expandedFlightId: opts.expandedFlightId ?? null,
                flightPage: opts.flightPage || 1,
                isFlightsLoading: Boolean(opts.isFlightsLoading),
                priceMode: opts.priceMode || 'group',
                activeLeg: opts.activeFlightLeg || 'outbound',
                activeTransportMode: opts.activeTransportMode || 'flight',
                trainFilter: opts.trainFilter || DEFAULT_TRAIN_FILTER,
                focusedTrainId: opts.focusedTrainId ?? null
            }
        )}
        <div class="tp-step-footer-cta">
            <span class="tp-muted tp-stay-picked">
                ${pickedParts.length > 0 ? escapeHtml(pickedParts.join(' · ')) : escapeHtml(t('flight.unselected'))}
            </span>
            <button type="button" class="btn btn-accent btn-sm" data-next-tab="hotels">
                ${escapeHtml(t('stay.btnNextHotels'))}
            </button>
        </div>
    </div>`;
}

export function renderHotelsStep(plan: TripPlan, opts: Partial<StayTabViewOptions> = {}): string {
    const chosenHotels = plan.hotels.filter(h => h.selected);
    const pickedText = chosenHotels.length > 0
        ? chosenHotels.map(h => h.name).join(', ')
        : t('flight.unselected');
    return `
    <div class="tp-tab-stack">
        ${renderMissingPrereqNote(plan, 'hotels')}
        ${renderHotelsSection(
            plan,
            opts.hotelFilter || DEFAULT_HOTEL_FILTER,
            {
                activePhotoByHotel: opts.activePhotoByHotel || {},
                hotelPage: opts.hotelPage || 1,
                isHotelsLoading: Boolean(opts.isHotelsLoading),
                focusedHotelId: opts.focusedHotelId ?? null,
                shouldShowHotelMap: opts.shouldShowHotelMap !== false,
                priceMode: opts.priceMode || 'group',
                regionHotels: opts.regionHotels,
                outOfBoundsSelected: opts.outOfBoundsSelected || []
            }
        )}
        <div class="tp-step-footer-cta">
            <span class="tp-muted tp-stay-picked">${escapeHtml(pickedText)}</span>
            <button type="button" class="btn btn-accent btn-sm" data-next-tab="food">
                ${escapeHtml(t('stay.btnNextFood'))}
            </button>
        </div>
    </div>`;
}

export function renderDaysTab(
    plan: TripPlan,
    activeDay: number,
    focusedPlaceId: string | null = null,
    opts: {
        routes?: OptimizedDayRoute[];
        priceMode?: PriceDisplayMode;
        mobilePane?: TimelineMobilePane;
    } = {}
): string {
    const lang = currentLang();
    const routes = opts.routes || [];
    const priceMode = opts.priceMode || 'group';
    const mobilePane = opts.mobilePane === 'map' ? 'map' : 'schedule';
    const destCity = plan.request.destination;
    const budgetReport = buildDetailedBudgetBreakdown(plan, routes, priceMode, lang);
    const placeById = new Map((plan.places || []).map(p => [p.id, p]));
    const placeByName = new Map((plan.places || []).map(p => [p.name.trim().toLowerCase(), p]));
    const visibleDays = activeDay === 0 ? plan.itinerary : plan.itinerary.filter(d => d.day === activeDay);

    const dayTotalCost = (dayNum: number, fallback?: number) => {
        const computed = budgetReport.dayTotals[dayNum] || 0;
        return computed > 0 ? computed : (fallback || 0);
    };

    return `
    <div class="tp-tab-stack tp-tl-readonly-wrap">
        <div class="tp-day-pills tp-tl-day-strip" role="group" aria-label="${escapeHtml(t('res.tabDays'))}">
            ${plan.itinerary.map(d => {
                const dc = dayColorFor(d.day);
                const dCost = dayTotalCost(d.day, d.estimatedDayCostVnd);
                const subText = dCost > 0
                    ? formatCompactVnd(dCost, lang)
                    : `${d.blocks.length} ${t('tl.activitiesUnit')}`;
                return `
                <button type="button" class="tp-pill tp-day-card-pill${activeDay === d.day ? ' is-active' : ''}" data-day-filter="${d.day}" style="--day-color:${dc};">
                    <span class="tp-day-pill-title">${escapeHtml(t('res.dayPrefix'))} ${d.day}</span>
                    <span class="tp-day-pill-sub tp-mono">${escapeHtml(subText)}</span>
                </button>`;
            }).join('')}
            <button type="button" class="tp-pill tp-day-card-pill${activeDay === 0 ? ' is-active' : ''}" data-day-filter="0">
                <span class="tp-day-pill-title">${escapeHtml(t('tl.totalShort'))}</span>
                <span class="tp-day-pill-sub tp-mono">${plan.itinerary.length} ${escapeHtml(t('res.metaDays'))}</span>
            </button>
        </div>

        <div class="tp-tl-mobile-switcher" role="tablist" aria-label="${escapeHtml(t('res.tabDays'))}">
            <button type="button" role="tab" class="tp-tl-mob-tab${mobilePane === 'schedule' ? ' is-active' : ''}" aria-selected="${mobilePane === 'schedule' ? 'true' : 'false'}" data-tl-pane="schedule">${escapeHtml(t('tl.viewScheduleTab'))}</button>
            <button type="button" role="tab" class="tp-tl-mob-tab${mobilePane === 'map' ? ' is-active' : ''}" aria-selected="${mobilePane === 'map' ? 'true' : 'false'}" data-tl-pane="map">${escapeHtml(t('tl.viewMapTab'))}</button>
        </div>

        <div class="tp-tl-main-pair is-mob-${mobilePane}">
            <div class="tp-days-list tp-tl-scroll-col">
                ${visibleDays.map(day => {
                    const dayWx = findDayWeather(plan.weather, day.date);
                    const dc = dayColorFor(day.day);
                    const dCost = dayTotalCost(day.day, day.estimatedDayCostVnd);
                    const firstTime = day.blocks[0]?.time ? formatShortClock(day.blocks[0].time) : '';
                    const lastTime = day.blocks.length > 1 && day.blocks[day.blocks.length - 1]?.time
                        ? formatShortClock(day.blocks[day.blocks.length - 1].time)
                        : '';
                    const timeSpan = firstTime && lastTime ? `${firstTime} – ${lastTime}` : firstTime;
                    return `
                    <article class="tp-day-card has-day-color" style="--day-color:${dc};">
                        <header class="tp-day-head">
                            <div class="tp-day-head-main">
                                <h3>${escapeHtml(day.title)}</h3>
                                <div class="tp-day-submeta tp-mono">
                                    <span>${day.blocks.length} ${escapeHtml(t('tl.activitiesUnit'))}${timeSpan ? ` · ${escapeHtml(timeSpan)}` : ''}</span>
                                    ${dayWx ? `<span class="tp-day-wx-inline" title="${escapeHtml(dayWx.condition)}">· ${renderSafeWeatherIcon(dayWx.icon)} <span>${dayWx.minC}–${dayWx.maxC}°C</span></span>` : ''}
                                </div>
                            </div>
                            ${dCost > 0 ? `
                                <div class="tp-day-head-cost">
                                    <strong class="tp-day-cost-val tp-mono">${escapeHtml(formatVnd(dCost))}</strong>
                                    <span class="tp-day-cost-lbl">${escapeHtml(t('tl.estimatedLabel'))}</span>
                                </div>` : ''}
                        </header>
                        <ol class="tp-vtimeline">
                            ${day.blocks.map((b, blockIdx) => {
                                const linkedPlace = (b.placeId ? placeById.get(b.placeId) : undefined)
                                    || placeByName.get(b.place.trim().toLowerCase());
                                const focusId = linkedPlace?.id || b.placeId
                                    || (typeof b.lat === 'number' && typeof b.lng === 'number' && Number.isFinite(b.lat) && Number.isFinite(b.lng)
                                        ? `tl-blk-${day.day}-${blockIdx}`
                                        : '');
                                const durationLabel = formatDurationLabel(linkedPlace?.durationMin || 0);
                                const compactCost = typeof b.estimatedCostVnd === 'number' && b.estimatedCostVnd > 0
                                    ? formatCompactVnd(b.estimatedCostVnd, lang)
                                    : (b.costNote && !/chưa có giá|chưa nêu|tùy món/i.test(b.costNote) ? b.costNote : '');
                                const addrText = formatFullAddress({
                                    address: b.address || linkedPlace?.address,
                                    area: linkedPlace?.area,
                                    name: b.place,
                                    destination: destCity
                                });
                                const copyText = buildCopyAddressText(b.place, addrText);
                                const isFocused = Boolean(focusedPlaceId && focusId && focusId === focusedPlaceId);

                                return `
                                <li class="tp-vtl-item is-readonly${isFocused ? ' is-selected is-map-focused' : ''}"${focusId ? ` data-tl-place-id="${escapeHtml(focusId)}"` : ''} data-tl-time="${escapeHtml(b.time)}" data-tl-name="${escapeHtml(b.place)}">
                                    <time class="tp-vtl-time-col tp-mono">${escapeHtml(formatShortClock(b.time))}</time>
                                    <div class="tp-vtl-axis" aria-hidden="true">
                                        <span class="tp-vtl-dot"></span>
                                        <span class="tp-vtl-line"></span>
                                    </div>
                                    <div class="tp-vtl-content">
                                        <div class="tp-vtl-head-row">
                                            ${focusId
                                                ? `<button type="button" class="tp-slot-focus-title" data-tl-focus-id="${escapeHtml(focusId)}">${escapeHtml(b.place)}</button>`
                                                : `<strong class="tp-slot-title-static">${escapeHtml(b.place)}</strong>`}
                                        </div>
                                        ${(durationLabel || compactCost) ? `
                                            <div class="tp-vtl-meta-row">
                                                ${durationLabel ? `<span class="tp-vtl-dur-row">${escapeHtml(durationLabel)}</span>` : ''}
                                                ${durationLabel && compactCost ? `<span class="tp-dot-sep" aria-hidden="true">·</span>` : ''}
                                                ${compactCost ? `<span class="tp-vtl-cost tp-mono">${escapeHtml(compactCost)}</span>` : ''}
                                            </div>` : ''}
                                        <div class="tp-vtl-foot-row">
                                            <div class="tp-vtl-addr-wrap">
                                                <span class="tp-vtl-addr-inline" title="${escapeHtml(addrText)}">${PIN_ICON_SVG}<span>${escapeHtml(addrText)}</span></span>
                                            </div>
                                        </div>
                                        <div class="tp-vtl-actions-row">
                                            ${renderDirectionsGroup({ name: b.place, address: addrText, lat: b.lat, lng: b.lng, destination: destCity, copyText, variant: 'card' })}
                                        </div>
                                    </div>
                                </li>`;
                            }).join('')}
                        </ol>
                    </article>`;
                }).join('')}
                <div class="tp-tl-bottom-cta">
                    <button type="button" class="btn btn-accent tp-tl-save-cta" data-tl-save-plan="1">${escapeHtml(t('tl.savePlanCta'))}</button>
                </div>
            </div>

            <aside class="tp-timeline-map-col tp-tl-map-flush" aria-label="${escapeHtml(t('res.routeMapTitle'))}">
                <tp-trip-map id="el-timeline-map"></tp-trip-map>
            </aside>
        </div>
    </div>`;
}
