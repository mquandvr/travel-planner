import { currentLang, escapeHtml, t } from '../../../core';
import type { FlightOption, TripPlan } from '../../../core';
import { formatVnd } from '../domain/itinerary-export';

export type FlightSortMode = 'best' | 'cheapest';
export type FlightStopsFilter = 'all' | 'direct' | '1stop';
export type FlightTimeFilter = 'all' | 'early' | 'morning' | 'afternoon' | 'evening';
export type PriceDisplayMode = 'group' | 'perPerson';
export type FlightLegTab = 'outbound' | 'return';

export interface FlightFilterState {
    sort: FlightSortMode;
    stops: FlightStopsFilter;
    airline?: string;
    airlines?: string[];
    timeWindow: FlightTimeFilter;
    cabin?: string;
    checkedBag?: boolean;
    flightNotes?: string;
}

const FLIGHTS_PER_PAGE = 8;

const IATA_CITY_MAP: Record<string, { iata: string; trip: string }> = {
    'ho chi minh': { iata: 'SGN', trip: 'sgn' }, 'sai gon': { iata: 'SGN', trip: 'sgn' }, sgn: { iata: 'SGN', trip: 'sgn' },
    'ha noi': { iata: 'HAN', trip: 'han' }, hanoi: { iata: 'HAN', trip: 'han' }, han: { iata: 'HAN', trip: 'han' },
    'da nang': { iata: 'DAD', trip: 'dad' }, dad: { iata: 'DAD', trip: 'dad' },
    'phu quoc': { iata: 'PQC', trip: 'pqc' }, 'nha trang': { iata: 'CXR', trip: 'cxr' }, 'da lat': { iata: 'DLI', trip: 'dli' },
    hue: { iata: 'HUI', trip: 'hui' },
    shanghai: { iata: 'PVG', trip: 'sha' }, 'thuong hai': { iata: 'PVG', trip: 'sha' }, pvg: { iata: 'PVG', trip: 'sha' }, sha: { iata: 'SHA', trip: 'sha' },
    beijing: { iata: 'PEK', trip: 'bjs' }, 'bac kinh': { iata: 'PEK', trip: 'bjs' },
    guangzhou: { iata: 'CAN', trip: 'can' }, shenzhen: { iata: 'SZX', trip: 'szx' }, chengdu: { iata: 'TFU', trip: 'ctu' },
    'hong kong': { iata: 'HKG', trip: 'hkg' }, taipei: { iata: 'TPE', trip: 'tpe' }, 'dai bac': { iata: 'TPE', trip: 'tpe' },
    tokyo: { iata: 'NRT', trip: 'tyo' }, 'nhat ban': { iata: 'NRT', trip: 'tyo' }, osaka: { iata: 'KIX', trip: 'osa' },
    seoul: { iata: 'ICN', trip: 'sel' }, 'han quoc': { iata: 'ICN', trip: 'sel' },
    bangkok: { iata: 'BKK', trip: 'bkk' }, 'thai lan': { iata: 'BKK', trip: 'bkk' },
    singapore: { iata: 'SIN', trip: 'sin' }, 'kuala lumpur': { iata: 'KUL', trip: 'kul' },
    bali: { iata: 'DPS', trip: 'dps' }, sydney: { iata: 'SYD', trip: 'syd' }, paris: { iata: 'CDG', trip: 'par' }, london: { iata: 'LHR', trip: 'lon' }
};

function resolveCodes(city: string): { iata: string; trip: string } {
    const key = String(city || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').trim();
    if (IATA_CITY_MAP[key]) return IATA_CITY_MAP[key];
    for (const [k, v] of Object.entries(IATA_CITY_MAP)) {
        if (key.includes(k)) return v;
    }
    const alpha = key.replace(/[^a-z]/g, '').slice(0, 3).padEnd(3, 'x');
    return { iata: alpha.toUpperCase(), trip: alpha };
}

function buildLiveTripComUrl(plan: TripPlan, f: FlightOption): string {
    const orig = resolveCodes(plan.request.origin);
    const dest = resolveCodes(plan.request.destination);
    const guests = Math.max(1, (plan.request.adults || 1) + (plan.request.children || 0));
    const isRt = Boolean(plan.request.returnDate);
    const isDirect = classifyStops(f.stops) === 'direct';
    const airlineCode = f.airlineCode || airlineMonogram(f.airline);
    const cabinCode = /business|thương/i.test(f.cabin) ? 'c' : (/premium/i.test(f.cabin) ? 'w' : 'y');
    const params = new URLSearchParams({
        dcity: orig.trip,
        acity: dest.trip,
        ddate: plan.request.departDate || '',
        ...(isRt ? { rdate: plan.request.returnDate } : {}),
        triptype: isRt ? 'rt' : 'ow',
        class: cabinCode,
        lowpricesource: 'searchform',
        quantity: String(guests),
        searchboxarg: 't',
        nonstoponly: isDirect ? 'on' : 'off',
        ...(airlineCode ? { airline: airlineCode } : {}),
        locale: currentLang() === 'en' ? 'en-XX' : 'vi-VN',
        curr: 'VND'
    });
    return `https://www.trip.com/flights/showfarefirst?${params.toString()}`;
}

function buildLiveGoogleFlightsUrl(plan: TripPlan, f: FlightOption): string {
    const orig = resolveCodes(plan.request.origin).iata;
    const dest = resolveCodes(plan.request.destination).iata;
    const parts = [`Flights from ${orig} to ${dest}`];
    if (plan.request.departDate) parts.push(`on ${plan.request.departDate}`);
    if (plan.request.returnDate) parts.push(`through ${plan.request.returnDate}`);
    if (f.airline) parts.push(`on ${f.airline}`);
    if (f.flightNumber) parts.push(f.flightNumber);
    if (classifyStops(f.stops) === 'direct') parts.push('nonstop');
    if (f.cabin && !/economy|phổ thông/i.test(f.cabin)) parts.push(f.cabin);
    return `https://www.google.com/travel/flights?q=${encodeURIComponent(parts.join(' '))}&curr=VND`;
}

function formatLegDate(isoDate: string): string {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoDate || '').trim());
    if (!m) return isoDate || '';
    const dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    if (Number.isNaN(dt.getTime())) return isoDate;
    const locale = currentLang() === 'en' ? 'en-US' : 'vi-VN';
    return new Intl.DateTimeFormat(locale, { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' }).format(dt);
}

const AIRLINE_IATA: Array<[RegExp, string]> = [
    [/vietnam airlines/i, 'VN'], [/vietjet/i, 'VJ'], [/bamboo/i, 'QH'], [/vietravel/i, 'VU'],
    [/pacific airlines/i, 'BL'], [/china eastern/i, 'MU'], [/spring airlines/i, '9C'],
    [/juneyao/i, 'HO'], [/air china/i, 'CA'], [/china southern/i, 'CZ'],
    [/cathay/i, 'CX'], [/eva air/i, 'BR'], [/china airlines/i, 'CI'],
    [/singapore airlines/i, 'SQ'], [/xiamen/i, 'MF'], [/shenzhen/i, 'ZH'],
    [/hong kong airlines/i, 'HX'], [/thai airways/i, 'TG']
];

function parseHour(hhmm: string): number {
    const m = /^(\d{1,2})/.exec(String(hhmm || ''));
    return m ? Number(m[1]) : 12;
}

function classifyStops(stops: string): 'direct' | '1stop' {
    return /direct|thẳng/i.test(String(stops || '')) ? 'direct' : '1stop';
}

function classifyTimeWindow(hhmm: string): 'early' | 'morning' | 'afternoon' | 'evening' {
    const h = parseHour(hhmm);
    if (h >= 0 && h < 6) return 'early';
    if (h >= 6 && h < 11) return 'morning';
    if (h >= 11 && h < 18) return 'afternoon';
    return 'evening';
}

function hasCheckedBaggage(baggage: string): boolean {
    const b = String(baggage || '').toLowerCase();
    return /20\s*kg|23\s*kg|25\s*kg|30\s*kg|32\s*kg|ký gửi|checked|1 kiện|2 kiện|1 piece|2 pieces/.test(b);
}

function airlineMonogram(airline: string): string {
    const raw = String(airline || 'FL').trim();
    for (const [rx, code] of AIRLINE_IATA) {
        if (rx.test(raw)) return code;
    }
    const words = raw.split(/\s+/);
    if (words.length >= 2) return `${words[0][0]}${words[1][0]}`.toUpperCase();
    return words[0].slice(0, 2).toUpperCase();
}

export function filterAndSortFlights(flights: FlightOption[], state: FlightFilterState): FlightOption[] {
    const selectedAirlines = Array.isArray(state.airlines) && state.airlines.length > 0
        ? state.airlines
        : (state.airline && state.airline !== 'all' ? [state.airline] : []);
    const list = (flights || []).filter(f => {
        if (state.stops !== 'all' && classifyStops(f.stops) !== state.stops) return false;
        if (selectedAirlines.length > 0 && !selectedAirlines.includes(f.airline)) return false;
        if (state.timeWindow !== 'all' && classifyTimeWindow(f.departureTime) !== state.timeWindow) return false;
        if (state.checkedBag && !hasCheckedBaggage(`${f.badge || ''} ${f.reason || ''}`)) return false;
        return true;
    });
    if (state.sort === 'cheapest') {
        return [...list].sort((a, b) => (a.estimatedPriceVnd || 0) - (b.estimatedPriceVnd || 0));
    }
    return list;
}

export function renderFlightsSection(
    plan: TripPlan,
    state: FlightFilterState,
    expandedFlightId: string | null = null,
    flightPage = 1,
    flightsLoading = false,
    priceMode: PriceDisplayMode = 'group',
    activeLeg: FlightLegTab = 'outbound'
): string {
    const outboundAll = plan.flights || [];
    const returnAll = Array.isArray(plan.returnFlights) && plan.returnFlights.length > 0 ? plan.returnFlights : [];
    const hasReturnLeg = returnAll.length > 0;
    const effectiveLeg: FlightLegTab = activeLeg === 'return' && hasReturnLeg ? 'return' : 'outbound';
    const all = effectiveLeg === 'return' ? returnAll : outboundAll;
    const chosenOutbound = outboundAll.find(f => f.selected) || outboundAll[0] || null;
    const chosenReturn = returnAll.find(f => f.selected) || returnAll[0] || null;

    const guests = Math.max(1, (plan.request.adults || 1) + (plan.request.children || 0));
    const displayFlightPrice = (vnd: number) => (priceMode === 'perPerson' ? Math.round(vnd / guests) : vnd);
    const visible = filterAndSortFlights(all, state);
    const hasSelected = all.some(f => f.selected);
    const cheapestPrice = all.length > 0
        ? Math.min(...all.map(f => displayFlightPrice(Number(f.estimatedPriceVnd || 0))).filter(v => v > 0))
        : 0;

    const directCount = all.filter(f => classifyStops(f.stops) === 'direct').length;
    const stop1Count = all.filter(f => classifyStops(f.stops) === '1stop').length;
    const stopsOpts = [
        { key: 'direct' as const, label: t('flight.filterDirect'), count: directCount },
        { key: '1stop' as const, label: t('flight.filter1Stop'), count: stop1Count }
    ];
    const showStops = true;

    const timeOpts = [
        { key: 'early' as const, label: t('flight.timeEarly'), count: all.filter(f => classifyTimeWindow(f.departureTime) === 'early').length },
        { key: 'morning' as const, label: t('flight.timeMorning'), count: all.filter(f => classifyTimeWindow(f.departureTime) === 'morning').length },
        { key: 'afternoon' as const, label: t('flight.timeAfternoon'), count: all.filter(f => classifyTimeWindow(f.departureTime) === 'afternoon').length },
        { key: 'evening' as const, label: t('flight.timeEvening'), count: all.filter(f => classifyTimeWindow(f.departureTime) === 'evening').length }
    ];
    const showTimes = true;
    const selectedAirlines = Array.isArray(state.airlines) && state.airlines.length > 0
        ? state.airlines
        : (state.airline && state.airline !== 'all' ? [state.airline] : []);
    const moreActiveCount = (state.checkedBag ? 1 : 0) + (String(state.flightNotes || '').trim() ? 1 : 0);

    const airlineCounts = new Map<string, number>();
    for (const f of all) {
        airlineCounts.set(f.airline, (airlineCounts.get(f.airline) || 0) + 1);
    }
    const airlineOpts = [...airlineCounts.entries()].map(([name, count]) => ({ name, count }));
    const showAirlines = airlineOpts.length >= 1;

    const totalPages = Math.max(1, Math.ceil(visible.length / FLIGHTS_PER_PAGE));
    const safePage = Math.min(Math.max(1, flightPage), totalPages);
    const startIdx = (safePage - 1) * FLIGHTS_PER_PAGE;
    const paged = visible.slice(startIdx, startIdx + FLIGHTS_PER_PAGE);
    const isStatic = (typeof __TP_STATIC_MODE__ !== 'undefined' && __TP_STATIC_MODE__)
        || (typeof location !== 'undefined' && !/^(localhost|127\.0\.0\.1)$/i.test(location.hostname));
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
    const cabinValue = state.cabin || plan.request.flightCabin || 'Economy';

    return `
    <section class="tp-group tp-gflights" aria-label="${escapeHtml(t('res.flightsTitle'))}">
        ${hasReturnLeg ? `
            <div class="tp-gf-leg-tabs" role="tablist" aria-label="${escapeHtml(t('res.flightsTitle'))}">
                <button type="button" role="tab" class="tp-gf-leg-tab${effectiveLeg === 'outbound' ? ' is-active' : ''}"
                    aria-selected="${effectiveLeg === 'outbound' ? 'true' : 'false'}" data-flight-leg="outbound">
                    <div class="tp-gf-leg-tab-top">
                        <strong>${escapeHtml(t('flight.legOutbound'))} · ${escapeHtml(origIata)} → ${escapeHtml(destIata)}</strong>
                        <span class="tp-mono">${escapeHtml(formatLegDate(plan.request.departDate))}</span>
                    </div>
                    ${chosenOutbound ? `<small class="tp-muted">${escapeHtml(chosenOutbound.airline)} (${escapeHtml(chosenOutbound.departureTime)}) · <strong class="tp-mono">${escapeHtml(formatVnd(displayFlightPrice(chosenOutbound.estimatedPriceVnd)))}</strong></small>` : ''}
                </button>
                <button type="button" role="tab" class="tp-gf-leg-tab${effectiveLeg === 'return' ? ' is-active' : ''}"
                    aria-selected="${effectiveLeg === 'return' ? 'true' : 'false'}" data-flight-leg="return">
                    <div class="tp-gf-leg-tab-top">
                        <strong>${escapeHtml(t('flight.legReturn'))} · ${escapeHtml(destIata)} → ${escapeHtml(origIata)}</strong>
                        <span class="tp-mono">${escapeHtml(formatLegDate(plan.request.returnDate))}</span>
                    </div>
                    ${chosenReturn ? `<small class="tp-muted">${escapeHtml(chosenReturn.airline)} (${escapeHtml(chosenReturn.departureTime)}) · <strong class="tp-mono">${escapeHtml(formatVnd(displayFlightPrice(chosenReturn.estimatedPriceVnd)))}</strong></small>` : ''}
                </button>
            </div>
        ` : ''}

        <div class="tp-gf-sort-tabs" role="tablist" aria-label="${escapeHtml(t('flight.sortAria'))}">
            <button type="button" role="tab" class="tp-gf-sort-tab${state.sort === 'best' ? ' is-active' : ''}"
                aria-selected="${state.sort === 'best' ? 'true' : 'false'}" data-flight-sort="best">
                <strong>${escapeHtml(t('flight.sortBest'))}</strong>
                <small>${escapeHtml(t('flight.sortBestHint'))}</small>
            </button>
            <button type="button" role="tab" class="tp-gf-sort-tab${state.sort === 'cheapest' ? ' is-active' : ''}"
                aria-selected="${state.sort === 'cheapest' ? 'true' : 'false'}" data-flight-sort="cheapest">
                <strong>${escapeHtml(t('flight.sortCheapest'))}</strong>
                <small class="tp-mono">${cheapestPrice > 0 ? `${escapeHtml(t('flight.fromPrice'))} ${escapeHtml(formatVnd(cheapestPrice))}` : ''}</small>
            </button>
        </div>

        <div class="tp-gf-toolbar">
            <div class="tp-gf-toolbar-filters">
                ${showStops ? `
                    <div class="tp-cat-filters" role="group" aria-label="${escapeHtml(t('flight.stopsAria'))}">
                        <button type="button" class="tp-cat-btn${state.stops === 'all' ? ' is-active' : ''}" data-flight-stops="all">
                            <span>${escapeHtml(t('flight.filterAllStops'))}</span>
                            <span class="tp-cat-count tp-mono">${all.length}</span>
                        </button>
                        ${stopsOpts.map(o => `
                            <button type="button" class="tp-cat-btn${state.stops === o.key ? ' is-active' : ''}" data-flight-stops="${o.key}">
                                <span>${escapeHtml(o.label)}</span>
                                <span class="tp-cat-count tp-mono">${o.count}</span>
                            </button>
                        `).join('')}
                    </div>
                ` : ''}
                ${showTimes ? `
                    <select id="tp-flight-time-select" class="tp-gf-select" aria-label="${escapeHtml(t('flight.timeAria'))}">
                        <option value="all"${state.timeWindow === 'all' ? ' selected' : ''}>${escapeHtml(t('flight.timeAll'))}</option>
                        ${timeOpts.map(o => `
                            <option value="${o.key}"${state.timeWindow === o.key ? ' selected' : ''}>${escapeHtml(o.label)} (${o.count})</option>
                        `).join('')}
                    </select>
                ` : ''}
                ${showAirlines ? `
                    <details class="tp-filter-pop" id="tp-flight-airline-pop">
                        <summary class="tp-gf-select tp-pop-trigger${selectedAirlines.length > 0 ? ' is-active' : ''}">
                            <span>${escapeHtml(t('flight.airlinesAllBtn'))}${selectedAirlines.length > 0 ? ` (${selectedAirlines.length})` : ''}</span>
                        </summary>
                        <div class="tp-filter-pop-body" role="group" aria-label="${escapeHtml(t('flight.airlineAria'))}">
                            <div class="tp-pop-list">
                                ${airlineOpts.map(a => {
                                    const checked = selectedAirlines.includes(a.name);
                                    return `
                                    <label class="tp-pop-check">
                                        <input type="checkbox" data-flight-airline-chk="${escapeHtml(a.name)}"${checked ? ' checked' : ''}>
                                        <span>${escapeHtml(a.name)} <em class="tp-mono tp-muted">(${a.count})</em></span>
                                    </label>`;
                                }).join('')}
                            </div>
                            ${selectedAirlines.length > 0 ? `<button type="button" class="btn btn-sm tp-pop-clear" id="btn-flight-airlines-clear">${escapeHtml(t('flight.airlinesClear'))}</button>` : ''}
                        </div>
                    </details>
                ` : ''}
                <select id="tp-flight-cabin-select" class="tp-gf-select" aria-label="${escapeHtml(t('form.flightCabin'))}">
                    <option value="Economy"${/economy|phổ thông/i.test(cabinValue) && !/premium/i.test(cabinValue) ? ' selected' : ''}>${escapeHtml(t('form.cabinEconomy'))}</option>
                    <option value="Premium Economy"${/premium/i.test(cabinValue) ? ' selected' : ''}>${escapeHtml(t('form.cabinPremium'))}</option>
                    <option value="Business"${/business|thương/i.test(cabinValue) ? ' selected' : ''}>${escapeHtml(t('form.cabinBusiness'))}</option>
                </select>
                <details class="tp-filter-pop" id="tp-flight-more-pop">
                    <summary class="tp-gf-select tp-pop-trigger${moreActiveCount > 0 ? ' is-active' : ''}">
                        <span>${escapeHtml(t('flight.moreBtn').replace(' ▾', ''))}${moreActiveCount > 0 ? ` (${moreActiveCount})` : ''} ▾</span>
                    </summary>
                    <div class="tp-filter-pop-body tp-pop-wide">
                        <label class="tp-pop-check">
                            <input type="checkbox" id="tp-flight-checked-bag"${state.checkedBag ? ' checked' : ''}>
                            <span>${escapeHtml(t('flight.checkedBagOnly'))}</span>
                        </label>
                        <label class="tp-pop-field">
                            <span>${escapeHtml(t('form.flightNotes'))}</span>
                            <input type="text" id="tp-flight-notes-input"
                                value="${escapeHtml(state.flightNotes ?? plan.request.flightNotes ?? '')}"
                                placeholder="${escapeHtml(t('form.flightNotesPh'))}">
                        </label>
                    </div>
                </details>
            </div>
            ${!isStatic ? `
                <button type="button" class="btn btn-sm" id="btn-reload-flights"${flightsLoading ? ' disabled' : ''}>
                    ${escapeHtml(t(flightsLoading ? 'flight.reloading' : 'flight.btnReload'))}
                </button>
            ` : ''}
        </div>

        ${visible.length === 0 ? `
            <div class="tp-empty-card">
                <p class="tp-muted">${escapeHtml(t('flight.emptyFilter'))}</p>
                <button type="button" class="btn btn-sm" id="btn-flight-reset-filter">${escapeHtml(t('hotel.resetFilter'))}</button>
            </div>
        ` : `
            <ul class="tp-gf-list">
                ${paged.map((f, idx) => {
                    const isSelected = hasSelected ? Boolean(f.selected) : (startIdx + idx) === 0;
                    const isExpanded = expandedFlightId === f.id;
                    return `
                    <li class="tp-gf-row${isSelected ? ' is-selected' : ''}${isExpanded ? ' is-expanded' : ''}">
                        <div class="tp-gf-row-main">
                            <span class="tp-gf-badge-icon tp-mono" aria-hidden="true">${escapeHtml(airlineMonogram(f.airline))}</span>
                            <div class="tp-gf-col-time">
                                <strong class="tp-mono">${escapeHtml(f.departureTime)} – ${escapeHtml(f.arrivalTime)}</strong>
                                <span class="tp-muted">${escapeHtml(f.airline)}</span>
                            </div>
                            <div class="tp-gf-col-dur">
                                <span class="tp-mono">${escapeHtml(f.duration)}</span>
                                <span class="tp-muted">${escapeHtml(f.route)}</span>
                            </div>
                            <div class="tp-gf-col-stops">
                                <span class="tp-gf-stop-chip">${escapeHtml(f.stops)}</span>
                                ${f.badge ? `<small class="tp-muted">${escapeHtml(f.badge)}</small>` : ''}
                            </div>
                            <div class="tp-gf-col-price">
                                <strong class="tp-price tp-mono">${escapeHtml(formatVnd(displayFlightPrice(f.estimatedPriceVnd)))}</strong>
                                <small class="tp-muted">${escapeHtml(t(legUnitKey))}</small>
                            </div>
                            <div class="tp-gf-col-act">
                                <button type="button" class="btn btn-sm${isSelected ? ' btn-accent' : ''}" data-select-flight-id="${escapeHtml(f.id)}" data-select-flight-leg="${effectiveLeg}">
                                    ${escapeHtml(t(isSelected ? 'flight.btnSelected' : 'flight.btnSelect'))}
                                </button>
                                <button type="button" class="btn btn-sm tp-gf-expand-btn" data-expand-flight-id="${escapeHtml(f.id)}"
                                    aria-expanded="${isExpanded ? 'true' : 'false'}"
                                    aria-label="${escapeHtml(t('flight.detailsAria'))}: ${escapeHtml(f.airline)}">
                                    ${isExpanded ? '▴' : '▾'}
                                </button>
                            </div>
                        </div>
                        ${isExpanded ? `
                            <div class="tp-gf-row-detail">
                                <div class="tp-gf-leg-card">
                                    <div class="tp-gf-leg-head">
                                        <strong>${escapeHtml(t(effectiveLeg === 'return' ? 'flight.returnLeg' : 'flight.departingLeg'))}${legDateLabel ? ` · ${escapeHtml(legDateLabel)}` : ''}</strong>
                                    </div>
                                    <div class="tp-gf-leg-timeline">
                                        <div class="tp-gf-leg-stop">
                                            <svg class="tp-gf-leg-ring" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><circle cx="6" cy="6" r="4" fill="none" stroke="currentColor" stroke-width="2"/></svg>
                                            <strong class="tp-mono">${escapeHtml(f.departureTime)}</strong>
                                            <span>${escapeHtml(f.originAirport || legOrigLabel)}</span>
                                        </div>
                                        <div class="tp-gf-leg-dur">
                                            <span class="tp-gf-leg-dots" aria-hidden="true"></span>
                                            <span class="tp-muted">${escapeHtml(t('flight.travelTime'))}: <strong class="tp-mono">${escapeHtml(f.duration)}</strong> · ${escapeHtml(f.stops)}</span>
                                        </div>
                                        <div class="tp-gf-leg-stop">
                                            <svg class="tp-gf-leg-ring" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><circle cx="6" cy="6" r="4" fill="none" stroke="currentColor" stroke-width="2"/></svg>
                                            <strong class="tp-mono">${escapeHtml(f.arrivalTime)}</strong>
                                            <span>${escapeHtml(f.destinationAirport || legDestLabel)}</span>
                                        </div>
                                    </div>
                                    <p class="tp-gf-leg-meta tp-muted">
                                        ${escapeHtml([f.airline, f.cabin, f.aircraft, f.flightNumber].filter(Boolean).join(' · '))}
                                    </p>
                                    ${f.reason ? `<p class="tp-gf-leg-note">${escapeHtml(f.reason)}</p>` : ''}
                                </div>
                                <div class="tp-inline-actions">
                                    <a class="btn btn-sm tp-btn-gmaps" href="${escapeHtml(buildLiveGoogleFlightsUrl(plan, f))}" target="_blank" rel="noopener noreferrer">${escapeHtml(t('res.checkGoogleFlights'))} ↗</a>
                                    <a class="btn btn-sm" href="${escapeHtml(buildLiveTripComUrl(plan, f))}" target="_blank" rel="noopener noreferrer">Trip.com ↗</a>
                                </div>
                            </div>
                        ` : ''}
                    </li>`;
                }).join('')}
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
    </section>`;
}
