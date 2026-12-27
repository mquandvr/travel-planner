import { formatVnd, renderFilterChipGroup, renderFilterSummaryBar, renderFullscreenPopoverView } from '../../../common';
import { escapeHtml, t } from '../../../core';
import type { FlightOption, TripPlan } from '../../../core';
import { formatLegDate, type FlightFilterState } from './flights.helper';
import { formatTransportShortLabel } from './trains.helper';

export interface FlightLegTabsOpts {
    plan: TripPlan;
    effectiveLeg: 'outbound' | 'return';
    routeHeaderOrig: string;
    routeHeaderDest: string;
    chosenOutbound: FlightOption | null;
    chosenReturn: FlightOption | null;
    displayFlightPrice: (vnd: number) => number;
}

export function renderFlightLegTabs(opts: FlightLegTabsOpts): string {
    const { plan, effectiveLeg, routeHeaderOrig, routeHeaderDest, chosenOutbound, chosenReturn, displayFlightPrice } = opts;
    return `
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
    `;
}

export interface FlightFilterToolbarOpts {
    plan: TripPlan;
    state: FlightFilterState;
    allCount: number;
    visibleCount: number;
    directCount: number;
    stop1Count: number;
    timeOpts: Array<{ key: 'early' | 'morning' | 'afternoon' | 'evening'; label: string; count: number }>;
    airlineOpts: Array<{ name: string; count: number }>;
    selectedAirlines: string[];
    cabinValue: string;
    moreActiveCount: number;
    isFlightsLoading: boolean;
}

export function renderFlightFilterToolbar(opts: FlightFilterToolbarOpts): string {
    const {
        plan, state, allCount, visibleCount, directCount, stop1Count,
        timeOpts, airlineOpts, selectedAirlines, cabinValue, moreActiveCount, isFlightsLoading
    } = opts;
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
    const flightSummaryText = `${flightSummaryParts.length > 0 ? flightSummaryParts.join(' · ') : t('filter.summaryAll')} (${visibleCount}/${allCount})`;

    return `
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
                            { key: 'all', label: t('flight.filterAllStops'), count: allCount },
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
                <span class="tp-search-count tp-mono">${visibleCount}/${allCount} ${escapeHtml(t('flight.countLabel'))}</span>
                <button type="button" class="btn btn-accent btn-sm tp-btn-search-primary" id="btn-search-flights"${isFlightsLoading ? ' disabled' : ''}>
                    ${escapeHtml(isFlightsLoading ? t('flight.reloading') : t('flight.btnSearch'))}
                </button>
            </div>
        </div>
    `;
}
