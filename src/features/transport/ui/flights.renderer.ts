import { formatVnd, renderFilterChipGroup, renderFilterSummaryBar, renderFullscreenPopoverView } from '../../../common';
import { escapeHtml, t } from '../../../core';
import type { TripPlan } from '../../../core';
import { ensureDefaultTransportsRegistered } from '../domain/flight-transport.strategy';
import { TransportRegistry, type TransportModeId } from '../domain/transport-registry';
import {
    buildLiveGoogleFlightsUrl, buildLiveTripComUrl, classifyStops, classifyTimeWindow, filterAndSortFlights, formatLegDate, resolveCodes,
    type FlightFilterState
} from './flights.helper';
import { renderTrainsPanel, renderTransportModeBar } from './train-section.renderer';
import {
    DEFAULT_TRAIN_FILTER,
    formatTransportShortLabel,
    getSelectedLegTransport,
    type TrainFilterState
} from './trains.helper';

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
    const visible = filterAndSortFlights(all, state);
    const positivePrices = all.map(f => displayFlightPrice(Number(f.estimatedPriceVnd || 0))).filter(v => v > 0);
    const cheapestPrice = positivePrices.length > 0 ? Math.min(...positivePrices) : 0;

    const directCount = all.filter(f => classifyStops(f.stops) === 'direct').length;
    const stop1Count = all.filter(f => classifyStops(f.stops) === '1stop').length;
    const timeOpts = [
        { key: 'early' as const, label: t('flight.timeEarly'), count: all.filter(f => classifyTimeWindow(f.departureTime) === 'early').length },
        { key: 'morning' as const, label: t('flight.timeMorning'), count: all.filter(f => classifyTimeWindow(f.departureTime) === 'morning').length },
        { key: 'afternoon' as const, label: t('flight.timeAfternoon'), count: all.filter(f => classifyTimeWindow(f.departureTime) === 'afternoon').length },
        { key: 'evening' as const, label: t('flight.timeEvening'), count: all.filter(f => classifyTimeWindow(f.departureTime) === 'evening').length }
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

    const airlinePopHtml = renderFullscreenPopoverView({
        id: 'tp-flight-airline-pop',
        triggerClass: `tp-gf-select tp-pop-trigger${selectedAirlines.length > 0 ? ' is-active' : ''}`,
        triggerAriaLabel: t('flight.lblAirline'),
        triggerHtml: `<span>${escapeHtml(t('flight.airlinesAllBtn'))}${selectedAirlines.length > 0 ? ` (${selectedAirlines.length})` : ''}</span>`,
        title: t('flight.lblAirline'), backLabel: t('btn.back'), doneLabel: t('btn.applyFilter'),
        role: 'group', groupAriaLabel: t('flight.airlineAria'),
        bodyHtml: `<div class="tp-pop-list">${airlineOpts.map(a => `<label class="tp-pop-check"><input type="checkbox" data-flight-airline-chk="${escapeHtml(a.name)}"${selectedAirlines.includes(a.name) ? ' checked' : ''}><span>${escapeHtml(a.name)} <em class="tp-mono tp-muted">(${a.count})</em></span></label>`).join('')}</div>${selectedAirlines.length > 0 ? `<button type="button" class="btn btn-sm tp-pop-clear" id="btn-flight-airlines-clear">${escapeHtml(t('flight.airlinesClear'))}</button>` : ''}`
    });
    const morePopHtml = renderFullscreenPopoverView({
        id: 'tp-flight-more-pop',
        triggerClass: `tp-gf-select tp-pop-trigger${moreActiveCount > 0 ? ' is-active' : ''}`,
        triggerAriaLabel: t('flight.lblMore'),
        triggerHtml: `<span>${escapeHtml(t('flight.moreBtn').replace(' ▾', ''))}${moreActiveCount > 0 ? ` (${moreActiveCount})` : ''} ▾</span>`,
        title: t('flight.lblMore'), backLabel: t('btn.back'), doneLabel: t('btn.applyFilter'), bodyClass: 'tp-pop-wide',
        bodyHtml: `<label class="tp-pop-check"><input type="checkbox" id="tp-flight-checked-bag"${state.hasCheckedBag ? ' checked' : ''}><span>${escapeHtml(t('flight.checkedBagOnly'))}</span></label><label class="tp-pop-field"><span>${escapeHtml(t('form.flightNotes'))}</span><input type="text" id="tp-flight-notes-input" value="${escapeHtml(state.flightNotes ?? plan.request.flightNotes ?? '')}" placeholder="${escapeHtml(t('form.flightNotesPh'))}"></label>`
    });

    const flightSummaryParts: string[] = [];
    if (state.stops !== 'all') flightSummaryParts.push(t(state.stops === 'direct' ? 'flight.filterDirect' : 'flight.filter1Stop'));
    if (state.timeWindow !== 'all') flightSummaryParts.push(timeOpts.find(o => o.key === state.timeWindow)?.label || state.timeWindow);
    if (selectedAirlines.length > 0) flightSummaryParts.push(`${t('flight.lblAirline')} (${selectedAirlines.length})`);
    if (cabinValue) flightSummaryParts.push(cabinValue);
    if (moreActiveCount > 0) flightSummaryParts.push(`${t('filter.badgeBtn')} +${moreActiveCount}`);
    const flightSummaryText = `${flightSummaryParts.length > 0 ? flightSummaryParts.join(' · ') : t('filter.summaryAll')} (${visible.length}/${all.length})`;

    return `
    <section class="tp-group tp-gflights" aria-label="${escapeHtml(t('res.flightsTitle'))}">
        ${renderTransportModeBar(activeMode)}

        ${hasReturnLeg ? `
            <div class="tp-gf-leg-tabs" role="tablist" aria-label="${escapeHtml(t('res.flightsTitle'))}">
                <button type="button" role="tab" class="tp-gf-leg-tab${effectiveLeg === 'outbound' ? ' is-active' : ''}"
                    aria-selected="${effectiveLeg === 'outbound' ? 'true' : 'false'}" data-flight-leg="outbound">
                    <div class="tp-gf-leg-tab-top">
                        <strong>${escapeHtml(t('flight.legOutbound'))} · ${escapeHtml(routeHeaderOrig)} → ${escapeHtml(routeHeaderDest)}</strong>
                        <span class="tp-mono">${escapeHtml(formatLegDate(plan.request.departDate))}</span>
                    </div>
                    <small class="${chosenOutbound ? 'tp-gf-picked-ok' : 'tp-muted'}">
                        ${chosenOutbound
                            ? `${escapeHtml(formatTransportShortLabel(chosenOutbound))} · <strong class="tp-mono">${escapeHtml(formatVnd(displayFlightPrice(chosenOutbound.estimatedPriceVnd)))}</strong>`
                            : escapeHtml(t('flight.unselected'))}
                    </small>
                </button>
                <button type="button" role="tab" class="tp-gf-leg-tab${effectiveLeg === 'return' ? ' is-active' : ''}"
                    aria-selected="${effectiveLeg === 'return' ? 'true' : 'false'}" data-flight-leg="return">
                    <div class="tp-gf-leg-tab-top">
                        <strong>${escapeHtml(t('flight.legReturn'))} · ${escapeHtml(routeHeaderDest)} → ${escapeHtml(routeHeaderOrig)}</strong>
                        <span class="tp-mono">${escapeHtml(formatLegDate(plan.request.returnDate))}</span>
                    </div>
                    <small class="${chosenReturn ? 'tp-gf-picked-ok' : 'tp-muted'}">
                        ${chosenReturn
                            ? `${escapeHtml(formatTransportShortLabel(chosenReturn))} · <strong class="tp-mono">${escapeHtml(formatVnd(displayFlightPrice(chosenReturn.estimatedPriceVnd)))}</strong>`
                            : escapeHtml(t('flight.unselected'))}
                    </small>
                </button>
            </div>
        ` : ''}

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

        <div class="tp-step-search-bar tp-flight-search-bar">
            ${renderFilterSummaryBar({
                tabKey: 'flights',
                summaryText: flightSummaryText,
                activeCount: flightSummaryParts.length,
                expandLabel: t('filter.expandBtn')
            })}
            <div class="tp-flight-filter-row">
                <div class="tp-filter-labeled is-chips">
                    ${renderFilterChipGroup({
                        items: [
                            { key: 'all', label: t('flight.filterAllStops'), count: all.length },
                            { key: 'direct', label: t('flight.filterDirect'), count: directCount },
                            { key: '1stop', label: t('flight.filter1Stop'), count: stop1Count }
                        ],
                        dataAttr: 'data-flight-stops',
                        activeValue: state.stops,
                        ariaLabel: t('flight.stopsAria'),
                        listClass: 'tp-cat-filters',
                        chipClass: 'tp-cat-btn'
                    })}
                </div>
                <div class="tp-filter-labeled">
                    <select id="tp-flight-time-select" class="tp-gf-select" aria-label="${escapeHtml(t('flight.timeAria'))}">
                        <option value="all"${state.timeWindow === 'all' ? ' selected' : ''}>${escapeHtml(t('flight.timeAll'))}</option>
                        ${timeOpts.map(o => `<option value="${o.key}"${state.timeWindow === o.key ? ' selected' : ''}>${escapeHtml(o.label)} (${o.count})</option>`).join('')}
                    </select>
                </div>
                <div class="tp-filter-labeled">${airlinePopHtml}</div>
                <div class="tp-filter-labeled">
                    <select id="tp-flight-cabin-select" class="tp-gf-select" aria-label="${escapeHtml(t('form.flightCabin'))}">
                        <option value=""${!cabinValue ? ' selected' : ''}>${escapeHtml(t('flight.cabinAll'))}</option>
                        <option value="Economy"${/^economy$/i.test(cabinValue) ? ' selected' : ''}>${escapeHtml(t('form.cabinEconomy'))}</option>
                        <option value="Premium Economy"${/premium/i.test(cabinValue) ? ' selected' : ''}>${escapeHtml(t('form.cabinPremium'))}</option>
                        <option value="Business"${/business|thương/i.test(cabinValue) ? ' selected' : ''}>${escapeHtml(t('form.cabinBusiness'))}</option>
                    </select>
                </div>
                <div class="tp-filter-labeled">${morePopHtml}</div>
            </div>
            <div class="tp-step-search-action">
                <span class="tp-search-count tp-mono">${visible.length}/${all.length} ${escapeHtml(t('flight.countLabel'))}</span>
                <button type="button" class="btn btn-accent btn-sm tp-btn-search-primary" id="btn-search-flights"${isFlightsLoading ? ' disabled' : ''}>
                    ${escapeHtml(isFlightsLoading ? t('flight.reloading') : t('flight.btnSearch'))}
                </button>
            </div>
        </div>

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
                        plan,
                        priceMode,
                        expandedId: expandedFlightId,
                        isSelected: Boolean(f.selected),
                        displayPriceVnd: displayFlightPrice(f.estimatedPriceVnd),
                        legDateLabel,
                        legOrigLabel,
                        legDestLabel,
                        legUnitKey,
                        googleUrl: buildLiveGoogleFlightsUrl(plan, f),
                        tripComUrl: buildLiveTripComUrl(plan, f)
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
    </section>`;
}
