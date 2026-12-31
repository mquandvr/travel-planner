import { formatVnd } from '../../../common';
import { escapeHtml, t } from '../../../core';
import type { TripPlan } from '../../../core';
import {
    countFlightsByTimeWindow,
    filterAndSortFlights,
    normalizeFlightTimeFilter
} from '../domain/flight-time-filter.helper';
import { ensureDefaultTransportsRegistered } from '../domain/flight-transport.strategy';
import { TransportRegistry, type TransportModeId } from '../domain/transport-registry';
import {
    buildLiveGoogleFlightsUrl, buildLiveTripComUrl, classifyStops, formatLegDate, resolveCodes,
    type FlightFilterState
} from './flights.helper';
import { renderTrainsPanel, renderTransportModeBar } from './train-section.renderer';
import { renderInterCityLegsSection } from './intercity-legs.renderer';
import {
    DEFAULT_TRAIN_FILTER,
    getSelectedLegTransport,
    type TrainFilterState
} from './trains.helper';
import { renderFlightFilterToolbar, renderFlightLegTabs } from './flights-toolbar.renderer';

export { filterAndSortFlights } from './flights.helper';
export type {
    FlightFilterState, FlightSortMode, FlightStopsFilter, FlightTimeFilter
} from './flights.helper';

export type PriceDisplayMode = 'group' | 'perPerson';
export type FlightLegTab = 'outbound' | 'return';

const FLIGHTS_PER_PAGE = 8;

export interface FlightsSectionOptions {
    expandedFlightId?: string | null;
    flightPage?: number;
    isFlightsLoading?: boolean;
    priceMode?: PriceDisplayMode;
    activeLeg?: FlightLegTab;
    activeTransportMode?: TransportModeId;
    trainFilter?: TrainFilterState;
    focusedTrainId?: string | null;
}

export function renderFlightsSection(
    plan: TripPlan,
    state: FlightFilterState,
    opts: FlightsSectionOptions = {}
): string {
    const expandedFlightId = opts.expandedFlightId ?? null;
    const flightPage = opts.flightPage ?? 1;
    const isFlightsLoading = opts.isFlightsLoading ?? false;
    const priceMode = opts.priceMode ?? 'group';
    const activeLeg = opts.activeLeg ?? 'outbound';
    const activeMode: TransportModeId = opts.activeTransportMode === 'train' ? 'train' : 'flight';
    ensureDefaultTransportsRegistered();
    const strategy = TransportRegistry.get('flight')!;
    const outboundAll = plan.flights || [];
    const returnAll = Array.isArray(plan.returnFlights) && plan.returnFlights.length > 0 ? plan.returnFlights : [];
    const outboundTrains = plan.trains || [];
    const returnTrains = plan.returnTrains || [];
    const hasReturnLeg = returnAll.length > 0 || returnTrains.length > 0 || Boolean(plan.request.returnDate);
    const effectiveLeg: FlightLegTab = activeLeg === 'return' && hasReturnLeg ? 'return' : 'outbound';
    const all = effectiveLeg === 'return' ? returnAll : outboundAll;
    const chosenOutbound = getSelectedLegTransport(plan, 'outbound');
    const chosenReturn = getSelectedLegTransport(plan, 'return');

    const guests = Math.max(1, (plan.request.adults || 1) + (plan.request.children || 0));
    const displayFlightPrice = (vnd: number) => (priceMode === 'perPerson' ? Math.round(vnd / guests) : vnd);
    const normalizedState: FlightFilterState = {
        ...state,
        timeWindow: normalizeFlightTimeFilter(state.timeWindow)
    };
    const visible = filterAndSortFlights(all, normalizedState);
    const positivePrices = all.map(f => displayFlightPrice(Number(f.estimatedPriceVnd || 0))).filter(v => v > 0);
    const cheapestPrice = positivePrices.length > 0 ? Math.min(...positivePrices) : 0;

    const directCount = all.filter(f => classifyStops(f.stops) === 'direct').length;
    const stop1Count = all.filter(f => classifyStops(f.stops) === '1stop').length;
    const timeCounts = countFlightsByTimeWindow(all, normalizedState);
    const timeOpts = [
        { key: 'early' as const, label: t('flight.timeEarly'), count: timeCounts.early },
        { key: 'morning' as const, label: t('flight.timeMorning'), count: timeCounts.morning },
        { key: 'afternoon' as const, label: t('flight.timeAfternoon'), count: timeCounts.afternoon },
        { key: 'evening' as const, label: t('flight.timeEvening'), count: timeCounts.evening }
    ];
    const selectedAirlines = Array.isArray(state.airlines) && state.airlines.length > 0
        ? state.airlines
        : (state.airline && state.airline !== 'all' ? [state.airline] : []);
    const moreActiveCount = (state.hasCheckedBag ? 1 : 0) + (String(state.flightNotes || '').trim() ? 1 : 0);

    const airlineCounts = new Map<string, number>();
    for (const f of all) airlineCounts.set(f.airline, (airlineCounts.get(f.airline) || 0) + 1);
    const airlineOpts = [...airlineCounts.entries()].map(([name, count]) => ({ name, count }));

    const totalPages = Math.max(1, Math.ceil(visible.length / FLIGHTS_PER_PAGE));
    const safePage = Math.min(Math.max(1, flightPage), totalPages);
    const startIdx = (safePage - 1) * FLIGHTS_PER_PAGE;
    const paged = visible.slice(startIdx, startIdx + FLIGHTS_PER_PAGE);
    const origIata = resolveCodes(plan.request.origin).iata;
    const destIata = resolveCodes(plan.request.destination).iata;
    const legDateLabel = formatLegDate(effectiveLeg === 'return' ? plan.request.returnDate : plan.request.departDate);
    const legOrigLabel = effectiveLeg === 'return' ? `${plan.request.destination} (${destIata})` : `${plan.request.origin} (${origIata})`;
    const legDestLabel = effectiveLeg === 'return' ? `${plan.request.origin} (${origIata})` : `${plan.request.destination} (${destIata})`;
    const legUnitKey = hasReturnLeg
        ? (effectiveLeg === 'return'
            ? (priceMode === 'perPerson' ? 'flight.returnLegUnitPax' : 'flight.returnLegUnit')
            : (priceMode === 'perPerson' ? 'flight.oneWayLegPax' : 'flight.oneWayLeg'))
        : (priceMode === 'perPerson' ? 'price.roundTripPax' : 'flight.roundTrip');
    const cabinValue = state.cabin ?? '';
    const isBothSelected = Boolean(chosenOutbound) && (!hasReturnLeg || Boolean(chosenReturn));
    const activeTrains = effectiveLeg === 'return' ? returnTrains : outboundTrains;
    const routeHeaderOrig = activeMode === 'train' ? plan.request.origin : origIata;
    const routeHeaderDest = activeMode === 'train' ? plan.request.destination : destIata;

    return `
    <section class="tp-group tp-gflights" aria-label="${escapeHtml(t('res.flightsTitle'))}">
        ${renderTransportModeBar(activeMode)}
        ${hasReturnLeg ? renderFlightLegTabs({
            plan, effectiveLeg, routeHeaderOrig, routeHeaderDest, chosenOutbound, chosenReturn, displayFlightPrice
        }) : ''}
        ${isBothSelected ? `
            <div class="tp-ready-next-bar" role="status">
                <span>✓ ${escapeHtml(t('flight.readyNextHotels'))}</span>
                <button type="button" class="btn btn-sm btn-accent" data-next-tab="hotels">${escapeHtml(t('stay.btnNextHotels'))}</button>
            </div>
        ` : ''}

        <div class="tp-transport-panel-body is-mode-${activeMode}">
        ${activeMode === 'train' ? renderTrainsPanel({
            plan,
            trains: activeTrains,
            state: opts.trainFilter || DEFAULT_TRAIN_FILTER,
            activeLeg: effectiveLeg,
            hasReturnLeg,
            expandedId: expandedFlightId,
            focusedTrainId: opts.focusedTrainId ?? null,
            isLoading: isFlightsLoading,
            priceMode
        }) : `
        ${renderFlightFilterToolbar({
            plan, state: normalizedState, allCount: all.length, visibleCount: visible.length, directCount, stop1Count,
            timeOpts, airlineOpts, selectedAirlines, cabinValue, moreActiveCount, isFlightsLoading
        })}
        ${isFlightsLoading ? `
            <div class="tp-inline-scraper-wrap">
                <app-scraper-stage mode="compact"
                    title="${escapeHtml(t('load.searching'))}"
                    route-label="${escapeHtml(legOrigLabel)} → ${escapeHtml(legDestLabel)}"
                    channels="flights"
                    cancel-event="tp:cancel-flight-search"></app-scraper-stage>
            </div>` : ''}

        <div class="tp-results-region${isFlightsLoading ? ' is-loading-locked' : ''}" aria-busy="${isFlightsLoading ? 'true' : 'false'}">
            <div class="tp-gf-sort-tabs" role="tablist" aria-label="${escapeHtml(t('flight.sortAria'))}">
                <button type="button" role="tab" class="tp-gf-sort-tab${state.sort === 'best' ? ' is-active' : ''}"
                    aria-selected="${state.sort === 'best' ? 'true' : 'false'}" data-flight-sort="best">
                    <strong>${escapeHtml(t('flight.sortBest'))}</strong>
                    <small>${escapeHtml(t('flight.sortBestHint'))}</small>
                </button>
                <button type="button" role="tab" class="tp-gf-sort-tab${state.sort === 'cheapest' ? ' is-active' : ''}"
                    aria-selected="${state.sort === 'cheapest' ? 'true' : 'false'}" data-flight-sort="cheapest">
                    <strong>${escapeHtml(t('flight.sortCheapest'))}</strong>
                    <small class="tp-mono">${Number.isFinite(cheapestPrice) && cheapestPrice > 0 ? `${escapeHtml(t('flight.fromPrice'))} ${escapeHtml(formatVnd(cheapestPrice))}` : ''}</small>
                </button>
            </div>

            ${visible.length === 0 ? `
                <div class="tp-empty-card">
                    <p class="tp-muted">${escapeHtml(t('flight.emptyFilter'))}</p>
                    <button type="button" class="btn btn-sm" id="btn-flight-reset-filter">${escapeHtml(t('hotel.resetFilter'))}</button>
                </div>
            ` : `
                <ul class="tp-gf-list">
                    ${paged.map(f => strategy.renderCard(f, effectiveLeg, {
                        plan, priceMode, expandedId: expandedFlightId, isSelected: Boolean(f.selected),
                        displayPriceVnd: displayFlightPrice(f.estimatedPriceVnd), legDateLabel, legOrigLabel,
                        legDestLabel, legUnitKey, googleUrl: buildLiveGoogleFlightsUrl(plan, f, effectiveLeg), tripComUrl: buildLiveTripComUrl(plan, f)
                    })).join('')}
                </ul>
                ${totalPages > 1 ? `
                    <nav class="tp-flight-pager" aria-label="${escapeHtml(t('res.flightsTitle'))}">
                        <button type="button" class="btn btn-sm" data-flight-page="${safePage - 1}"${safePage <= 1 ? ' disabled' : ''}>
                            ‹ ${escapeHtml(t('flight.prevPage'))}
                        </button>
                        <span class="tp-muted tp-mono">${escapeHtml(t('flight.pageLabel'))} ${safePage} / ${totalPages}</span>
                        <button type="button" class="btn btn-sm" data-flight-page="${safePage + 1}"${safePage >= totalPages ? ' disabled' : ''}>
                            ${escapeHtml(t('flight.nextPage'))} ›
                        </button>
                    </nav>
                ` : ''}
            `}
        </div>
        `}
        </div>
        ${renderInterCityLegsSection(plan, priceMode)}
    </section>`;
}
