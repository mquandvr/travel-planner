import { formatFullAddress, formatVnd } from '../../../../common';
import { currentLang, escapeHtml, formatDateDdMmYyyy, t } from '../../../../core';
import type { HotelOption, OptimizedDayRoute, TripPlan } from '../../../../core';
import { renderHotelsSection, type HotelFilterState } from '../../../hotel';
import { buildCopyAddressText, renderDirectionsGroup } from '../../../map';
import { renderFlightsSection, type FlightFilterState, type FlightLegTab, type PriceDisplayMode } from '../../../transport';
import { buildDetailedBudgetBreakdown, formatCompactVnd } from '../../domain/budget-detail.helper';
import { checkOpeningStatus, getDestinationTimeZone } from '../../domain/timezone-hours.helper';
import { getPlaceImages } from '../../domain/place-media.helper';
import { findDayWeather, findHourlyWeather } from '../../infrastructure/weather.api';
import { renderSafeWeatherIcon } from './itinerary-weather.renderer';
import { dayColorFor } from './itinerary-map-tab.renderer';

export {
    renderChecklistCard, renderBudgetChecklistRail, renderBudgetBreakdownCard,
    renderBudgetTab, renderSourcesTab, type BudgetPanelSide
} from './itinerary-sections.renderer';

export type TimelineMobilePane = 'schedule' | 'map';
export type StaySubTab = 'flights' | 'hotels';

export interface StayTabViewOptions {
    subTab: StaySubTab;
    flightFilter: FlightFilterState;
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
    const hasOut = (plan.flights || []).some(f => f.selected);
    const hasRetList = Array.isArray(plan.returnFlights) && plan.returnFlights.length > 0;
    const hasRet = !hasRetList || (plan.returnFlights || []).some(f => f.selected);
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
    const chosenOut = plan.flights.find(f => f.selected) || null;
    const chosenRet = (plan.returnFlights || []).find(f => f.selected) || null;
    const pickedParts: string[] = [];
    if (chosenOut) pickedParts.push(`${t('flight.departingLeg')}: ${chosenOut.airline} (${chosenOut.departureTime})`);
    if (chosenRet) pickedParts.push(`${t('flight.returnLeg')}: ${chosenRet.airline} (${chosenRet.departureTime})`);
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
                activeLeg: opts.activeFlightLeg || 'outbound'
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
            <button type="button" class="btn btn-accent btn-sm" data-next-tab="map">
                ${escapeHtml(t('stay.btnNextMap'))}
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
    const destTz = getDestinationTimeZone(destCity);
    const budgetReport = buildDetailedBudgetBreakdown(plan, routes, priceMode, lang);
    const placeById = new Map((plan.places || []).map(p => [p.id, p]));
    const placeByName = new Map((plan.places || []).map(p => [p.name.trim().toLowerCase(), p]));
    const visibleDays = activeDay === 0 ? plan.itinerary : plan.itinerary.filter(d => d.day === activeDay);

    const dayTotalCost = (dayNum: number, fallback?: number) => {
        const computed = budgetReport.dayTotals[dayNum] || 0;
        return computed > 0 ? computed : (fallback || 0);
    };
    const grandActivitiesTotal = plan.itinerary.reduce((s, d) => s + dayTotalCost(d.day, d.estimatedDayCostVnd), 0);

    return `
    <div class="tp-tab-stack tp-tl-readonly-wrap">
        <div class="tp-day-pills tp-tl-day-strip" role="group" aria-label="${escapeHtml(t('res.tabDays'))}">
            <button type="button" class="tp-pill${activeDay === 0 ? ' is-active' : ''}" data-day-filter="0">
                ${escapeHtml(t('tl.totalShort'))}${grandActivitiesTotal > 0 ? ` - ${escapeHtml(formatCompactVnd(grandActivitiesTotal, lang))}` : ''}
            </button>
            ${plan.itinerary.map(d => {
                const dc = dayColorFor(d.day);
                const dCost = dayTotalCost(d.day, d.estimatedDayCostVnd);
                return `
                <button type="button" class="tp-pill has-day-color${activeDay === d.day ? ' is-active' : ''}" data-day-filter="${d.day}" style="--day-color:${dc};">
                    ${escapeHtml(t('res.dayPrefix'))} ${d.day}${dCost > 0 ? ` - ${escapeHtml(formatCompactVnd(dCost, lang))}` : ''}
                </button>`;
            }).join('')}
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
                    return `
                    <article class="tp-day-card has-day-color" style="--day-color:${dc};">
                        <header class="tp-day-head">
                            <span class="tp-day-num tp-mono">${escapeHtml(t('res.dayPrefix'))} ${day.day}</span>
                            <div class="tp-day-head-main">
                                <h3>${escapeHtml(day.title)}</h3>
                                <div class="tp-day-submeta">
                                    <span class="tp-muted tp-mono">${escapeHtml(formatDateDdMmYyyy(day.date))}</span>
                                    ${dayWx ? `<span class="tp-day-wx tp-mono">${renderSafeWeatherIcon(dayWx.icon)} <span>${dayWx.minC}–${dayWx.maxC}°C · ${dayWx.rainProb}% ${escapeHtml(t('wx.rainShort'))}</span></span>` : ''}
                                    ${typeof day.totalDistanceKm === 'number' && day.totalDistanceKm > 0
                                        ? `<span class="tp-day-stat tp-mono">${escapeHtml(t('res.dayDistance'))}: ${day.totalDistanceKm} km</span>` : ''}
                                    ${dCost > 0
                                        ? `<span class="tp-day-stat tp-mono">${escapeHtml(t('res.dayEstCost'))}: ${escapeHtml(formatVnd(dCost))}</span>` : ''}
                                </div>
                            </div>
                        </header>
                        <ol class="tp-vtimeline">
                            ${day.blocks.map((b, blockIdx) => {
                                const hrWx = findHourlyWeather(dayWx, b.time);
                                const linkedPlace = (b.placeId ? placeById.get(b.placeId) : undefined)
                                    || placeByName.get(b.place.trim().toLowerCase());
                                const focusId = linkedPlace?.id || b.placeId
                                    || (typeof b.lat === 'number' && typeof b.lng === 'number' && Number.isFinite(b.lat) && Number.isFinite(b.lng)
                                        ? `tl-blk-${day.day}-${blockIdx}`
                                        : '');
                                const openHours = b.openHours || linkedPlace?.openHours;
                                const openCheck = checkOpeningStatus(openHours, destTz, b.time, lang);
                                const durationMin = linkedPlace?.durationMin || 0;
                                const cleanCost = typeof b.estimatedCostVnd === 'number' && b.estimatedCostVnd > 0
                                    ? formatVnd(b.estimatedCostVnd)
                                    : (b.costNote && !/chưa có giá|chưa nêu|tùy món/i.test(b.costNote) ? b.costNote : '');
                                const addrText = formatFullAddress({
                                    address: b.address || linkedPlace?.address,
                                    area: linkedPlace?.area,
                                    name: b.place,
                                    destination: destCity
                                });
                                const copyText = buildCopyAddressText(b.place, addrText);
                                const isFocused = Boolean(focusedPlaceId && focusId && focusId === focusedPlaceId);
                                const thumbUrl = getPlaceImages({
                                    imageUrl: linkedPlace?.imageUrl || b.imageUrl,
                                    images: linkedPlace?.images || b.images
                                })[0] || '';

                                return `
                                <li class="tp-vtl-item is-readonly${isFocused ? ' is-map-focused' : ''}"${focusId ? ` data-tl-place-id="${escapeHtml(focusId)}"` : ''} data-tl-time="${escapeHtml(b.time)}" data-tl-name="${escapeHtml(b.place)}">
                                    <div class="tp-vtl-axis" aria-hidden="true">
                                        <span class="tp-vtl-dot"></span>
                                        <span class="tp-vtl-line"></span>
                                    </div>
                                    <div class="tp-vtl-content">
                                        <div class="tp-vtl-body-row">
                                            ${thumbUrl ? (focusId
                                                ? `<button type="button" class="tp-vtl-thumb-btn" data-tl-focus-id="${escapeHtml(focusId)}" aria-label="${escapeHtml(b.place)}"><img class="tp-vtl-thumb" src="${escapeHtml(thumbUrl)}" alt="${escapeHtml(b.place)}" width="64" height="64" loading="lazy" decoding="async"></button>`
                                                : `<img class="tp-vtl-thumb" src="${escapeHtml(thumbUrl)}" alt="${escapeHtml(b.place)}" width="64" height="64" loading="lazy" decoding="async">`) : ''}
                                            <div class="tp-vtl-body-main">
                                                <div class="tp-vtl-top">
                                                    <span class="tp-vtl-time tp-mono">${escapeHtml(b.time)}</span>
                                                    ${durationMin > 0 ? `<span class="tp-vtl-dur tp-mono">· ${durationMin} ${escapeHtml(t('tl.durationUnit'))}</span>` : ''}
                                                    ${b.category ? `<span class="tp-cat-pill is-${b.category}">${escapeHtml(t(`map.cat.${b.category}`))}</span>` : ''}
                                                    ${hrWx ? `<span class="tp-slot-wx tp-mono" title="${escapeHtml(hrWx.condition)}">${renderSafeWeatherIcon(hrWx.icon)} <span>${hrWx.tempC}°C</span></span>` : ''}
                                                </div>
                                                ${openCheck.code === 'closed' && openCheck.warningBadge ? `<div class="tp-vtl-warn" role="alert">${escapeHtml(openCheck.warningBadge)}</div>` : ''}
                                                <div class="tp-vtl-title-row">
                                                    ${focusId
                                                        ? `<button type="button" class="tp-slot-focus-title" data-tl-focus-id="${escapeHtml(focusId)}">${escapeHtml(b.place)}</button>`
                                                        : `<strong>${escapeHtml(b.place)}</strong>`}
                                                    ${cleanCost ? `<span class="tp-vtl-cost tp-mono">${escapeHtml(cleanCost)}</span>` : ''}
                                                </div>
                                                ${(b.dishOrActivity || b.detail) ? `<p class="tp-slot-desc">${escapeHtml(b.dishOrActivity || b.detail)}</p>` : ''}
                                            </div>
                                        </div>
                                        <div class="tp-vtl-addr-row">
                                            <div class="tp-vtl-addr-group">
                                                <span class="tp-vtl-addr" title="${escapeHtml(addrText)}">📍 ${escapeHtml(addrText)}</span>
                                            </div>
                                            ${renderDirectionsGroup({ name: b.place, address: addrText, lat: b.lat, lng: b.lng, destination: destCity, copyText })}
                                        </div>
                                    </div>
                                </li>`;
                            }).join('')}
                        </ol>
                    </article>`;
                }).join('')}
            </div>

            <aside class="tp-timeline-map-col tp-tl-map-flush" aria-label="${escapeHtml(t('res.routeMapTitle'))}">
                <tp-trip-map id="el-timeline-map"></tp-trip-map>
            </aside>
        </div>
    </div>`;
}
