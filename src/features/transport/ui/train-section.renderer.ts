import { formatVnd, renderCloseButton, renderFilterChipGroup, renderFilterSummaryBar } from '../../../common';
import { currentLang, escapeHtml, t } from '../../../core';
import type { FlightOption, TripPlan } from '../../../core';
import { ensureDefaultTransportsRegistered } from '../domain/flight-transport.strategy';
import { checkRailRouteConnectivity } from '../domain/rail-network.data';
import { renderTrainCard } from '../domain/train-transport.renderer';
import { TransportRegistry, type TransportModeId } from '../domain/transport-registry';
import { formatLegDate } from './flights.helper';
import {
    classifyTrainTimeWindow,
    filterAndSortTrains,
    type TrainFilterState
} from './trains.helper';

export function renderTransportModeBar(activeMode: TransportModeId): string {
    ensureDefaultTransportsRegistered();
    const modes = TransportRegistry.list();
    return `
    <div class="tp-transport-modes" role="tablist" aria-label="${escapeHtml(t('transport.modeAria'))}">
        ${modes.map(m => {
            const isActive = m.available && m.id === activeMode;
            return `
            <button type="button" role="tab"
                class="tp-transport-mode-btn${isActive ? ' is-active' : ''}${!m.available ? ' is-disabled' : ''}"
                aria-selected="${isActive ? 'true' : 'false'}"
                ${!m.available ? 'aria-disabled="true"' : ''}
                data-transport-mode="${escapeHtml(m.id)}">
                <span aria-hidden="true">${escapeHtml(m.icon)}</span>
                <span>${escapeHtml(t(m.labelKey))}</span>
                ${!m.available && m.badgeKey ? `<small class="tp-coming-badge">${escapeHtml(t('transport.comingSoonShort'))}</small>` : ''}
            </button>`;
        }).join('')}
    </div>`;
}

export interface TrainsPanelOptions {
    plan: TripPlan;
    trains: FlightOption[];
    state: TrainFilterState;
    activeLeg: 'outbound' | 'return';
    hasReturnLeg: boolean;
    expandedId: string | null;
    focusedTrainId: string | null;
    isLoading: boolean;
    priceMode: 'group' | 'perPerson';
}

export function renderTrainsPanel(opts: TrainsPanelOptions): string {
    const { plan, trains, state, activeLeg, hasReturnLeg, expandedId, focusedTrainId, isLoading, priceMode } = opts;
    const lang = currentLang();
    const conn = checkRailRouteConnectivity(plan.request.origin, plan.request.destination, lang);
    const guests = Math.max(1, (plan.request.adults || 1) + (plan.request.children || 0));
    const displayPrice = (vnd: number) => (priceMode === 'perPerson' ? Math.round(vnd / guests) : vnd);

    if (!conn.hasDirectRail && trains.length === 0) {
        return `
        <div class="tp-train-empty-corridor" role="status">
            <div class="tp-train-empty-head">
                <span class="tp-train-empty-ico" aria-hidden="true">🚆</span>
                <div>
                    <h3>${escapeHtml(conn.fallbackTitle)}</h3>
                    <p class="tp-muted">${escapeHtml(conn.fallbackDetail)}</p>
                </div>
            </div>
            <div class="tp-train-multimodal-box">
                <strong>${escapeHtml(t('train.multimodalTitle'))}</strong>
                <p>${escapeHtml(conn.fallbackCombinedPlan)}</p>
            </div>
            <div class="tp-train-empty-actions">
                <button type="button" class="btn btn-accent btn-sm" data-transport-mode="flight">
                    ✈️ ${escapeHtml(t('train.switchToFlight'))}
                </button>
            </div>
        </div>`;
    }

    const visible = filterAndSortTrains(trains, state);
    const hsrCount = trains.filter(tr => tr.trainType === 'high-speed').length;
    const regularCount = trains.length - hsrCount;
    const positivePrices = trains.map(tr => displayPrice(Number(tr.estimatedPriceVnd || 0))).filter(v => v > 0);
    const cheapestPrice = positivePrices.length > 0 ? Math.min(...positivePrices) : 0;
    const fastestTrain = visible.length > 0
        ? [...visible].sort((a, b) => a.duration.localeCompare(b.duration))[0]
        : null;

    const timeOpts = [
        { key: 'morning' as const, label: t('train.timeMorning'), count: trains.filter(tr => classifyTrainTimeWindow(tr.departureTime) === 'morning').length },
        { key: 'afternoon' as const, label: t('train.timeAfternoon'), count: trains.filter(tr => classifyTrainTimeWindow(tr.departureTime) === 'afternoon').length },
        { key: 'night' as const, label: t('train.timeNight'), count: trains.filter(tr => classifyTrainTimeWindow(tr.departureTime) === 'night').length }
    ];

    const legDateLabel = formatLegDate(activeLeg === 'return' ? plan.request.returnDate : plan.request.departDate);
    const origStationLabel = activeLeg === 'return'
        ? (lang === 'en' ? conn.destStation?.stationEn : conn.destStation?.stationVi) || plan.request.destination
        : (lang === 'en' ? conn.originStation?.stationEn : conn.originStation?.stationVi) || plan.request.origin;
    const destStationLabel = activeLeg === 'return'
        ? (lang === 'en' ? conn.originStation?.stationEn : conn.originStation?.stationVi) || plan.request.origin
        : (lang === 'en' ? conn.destStation?.stationEn : conn.destStation?.stationVi) || plan.request.destination;
    const legUnitKey = hasReturnLeg
        ? (activeLeg === 'return'
            ? (priceMode === 'perPerson' ? 'flight.returnLegUnitPax' : 'flight.returnLegUnit')
            : (priceMode === 'perPerson' ? 'flight.oneWayLegPax' : 'flight.oneWayLeg'))
        : (priceMode === 'perPerson' ? 'price.roundTripPax' : 'flight.roundTrip');
    const focusedTrain = focusedTrainId ? trains.find(tr => tr.id === focusedTrainId) || null : null;
    const trainSummaryParts: string[] = [];
    if (state.trainType !== 'all') trainSummaryParts.push(t(state.trainType === 'high-speed' ? 'train.filterHighSpeed' : 'train.filterRegular'));
    if (state.seatClass !== 'all') trainSummaryParts.push(t('train.seatAria'));
    if (state.timeWindow !== 'all') trainSummaryParts.push(timeOpts.find(o => o.key === state.timeWindow)?.label || state.timeWindow);
    const trainSummaryText = `${trainSummaryParts.length > 0 ? trainSummaryParts.join(' · ') : t('filter.summaryAll')} (${visible.length}/${trains.length})`;

    return `
    <div class="tp-step-search-bar tp-flight-search-bar tp-train-search-bar">
        ${renderFilterSummaryBar({
            tabKey: 'flights',
            summaryText: trainSummaryText,
            activeCount: trainSummaryParts.length,
            expandLabel: t('filter.expandBtn')
        })}
        <div class="tp-flight-filter-row">
            <div class="tp-filter-labeled is-chips">
                ${renderFilterChipGroup({
                    items: [
                        { key: 'all', label: t('train.filterAll'), count: trains.length },
                        { key: 'high-speed', label: `⚡ ${t('train.filterHighSpeed')}`, count: hsrCount },
                        { key: 'regular', label: `🚆 ${t('train.filterRegular')}`, count: regularCount }
                    ],
                    dataAttr: 'data-train-type',
                    activeValue: state.trainType,
                    ariaLabel: t('train.typeAria'),
                    listClass: 'tp-cat-filters',
                    chipClass: 'tp-cat-btn'
                })}
            </div>
            <div class="tp-filter-labeled">
                <select id="tp-train-seat-select" class="tp-gf-select" aria-label="${escapeHtml(t('train.seatAria'))}">
                    <option value="all"${state.seatClass === 'all' ? ' selected' : ''}>${escapeHtml(t('train.seatAll'))}</option>
                    <option value="soft_seat"${state.seatClass === 'soft_seat' ? ' selected' : ''}>${escapeHtml(t('train.seatSoft'))}</option>
                    <option value="berth_6"${state.seatClass === 'berth_6' ? ' selected' : ''}>${escapeHtml(t('train.seatBerth6'))}</option>
                    <option value="berth_4_vip"${state.seatClass === 'berth_4_vip' ? ' selected' : ''}>${escapeHtml(t('train.seatBerth4Vip'))}</option>
                    <option value="business_hsr"${state.seatClass === 'business_hsr' ? ' selected' : ''}>${escapeHtml(t('train.seatBusinessHsr'))}</option>
                </select>
            </div>
            <div class="tp-filter-labeled">
                <select id="tp-train-time-select" class="tp-gf-select" aria-label="${escapeHtml(t('flight.timeAria'))}">
                    <option value="all"${state.timeWindow === 'all' ? ' selected' : ''}>${escapeHtml(t('flight.timeAll'))}</option>
                    ${timeOpts.map(o => `<option value="${o.key}"${state.timeWindow === o.key ? ' selected' : ''}>${escapeHtml(o.label)} (${o.count})</option>`).join('')}
                </select>
            </div>
        </div>
        <div class="tp-step-search-action">
            <span class="tp-search-count tp-mono">${visible.length}/${trains.length} ${escapeHtml(t('train.countLabel'))}</span>
            <button type="button" class="btn btn-accent btn-sm tp-btn-search-primary" id="btn-search-trains"${isLoading ? ' disabled' : ''}>
                ${escapeHtml(isLoading ? t('flight.reloading') : t('flight.btnSearch'))}
            </button>
        </div>
    </div>

    <div class="tp-results-region${isLoading ? ' is-loading-locked' : ''}" aria-busy="${isLoading ? 'true' : 'false'}">
        <div class="tp-gf-sort-tabs tp-train-sort-tabs" role="tablist" aria-label="${escapeHtml(t('flight.sortAria'))}">
            <button type="button" role="tab" class="tp-gf-sort-tab${state.sort === 'best' ? ' is-active' : ''}"
                aria-selected="${state.sort === 'best' ? 'true' : 'false'}" data-train-sort="best">
                <strong>${escapeHtml(t('flight.sortBest'))}</strong>
                <small>${escapeHtml(t('flight.sortBestHint'))}</small>
            </button>
            <button type="button" role="tab" class="tp-gf-sort-tab${state.sort === 'fastest' ? ' is-active' : ''}"
                aria-selected="${state.sort === 'fastest' ? 'true' : 'false'}" data-train-sort="fastest">
                <strong>${escapeHtml(t('train.sortFastest'))}</strong>
                <small class="tp-mono">${fastestTrain ? escapeHtml(fastestTrain.duration) : ''}</small>
            </button>
            <button type="button" role="tab" class="tp-gf-sort-tab${state.sort === 'cheapest' ? ' is-active' : ''}"
                aria-selected="${state.sort === 'cheapest' ? 'true' : 'false'}" data-train-sort="cheapest">
                <strong>${escapeHtml(t('flight.sortCheapest'))}</strong>
                <small class="tp-mono">${cheapestPrice > 0 ? `${escapeHtml(t('flight.fromPrice'))} ${escapeHtml(formatVnd(cheapestPrice))}` : ''}</small>
            </button>
        </div>

        ${focusedTrain ? `
            <div class="tp-train-map-preview" id="tp-train-map-preview">
                <div class="tp-train-map-preview-head">
                    <span>🗺 <strong>${escapeHtml(focusedTrain.trainCode || focusedTrain.airline)}</strong>: ${escapeHtml(focusedTrain.departureStation || origStationLabel)} → ${escapeHtml(focusedTrain.arrivalStation || destStationLabel)}</span>
                    ${renderCloseButton({ id: 'btn-close-train-map', ariaLabel: t('btn.close'), isCompact: true })}
                </div>
                <tp-trip-map id="el-train-route-map"></tp-trip-map>
            </div>
        ` : ''}

        ${visible.length === 0 ? `
            <div class="tp-empty-card">
                <p class="tp-muted">${escapeHtml(t('train.emptyFilter'))}</p>
                <button type="button" class="btn btn-sm" id="btn-train-reset-filter">${escapeHtml(t('hotel.resetFilter'))}</button>
            </div>
        ` : `
            <ul class="tp-gf-list tp-train-list">
                ${visible.map(tr => renderTrainCard(tr, activeLeg, {
                    plan,
                    priceMode,
                    expandedId,
                    isSelected: Boolean(tr.selected),
                    isMapFocused: focusedTrainId === tr.id,
                    displayPriceVnd: displayPrice(tr.estimatedPriceVnd),
                    legDateLabel,
                    legOrigLabel: origStationLabel,
                    legDestLabel: destStationLabel,
                    legUnitKey,
                    googleUrl: tr.bookingUrl || 'https://dsvn.vn/',
                    tripComUrl: tr.bookingUrl || 'https://www.trip.com/trains/'
                })).join('')}
            </ul>
        `}
    </div>`;
}
