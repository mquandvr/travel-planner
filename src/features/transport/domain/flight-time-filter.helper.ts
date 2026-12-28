import type { FlightOption } from '../../../core';

export type FlightSortMode = 'best' | 'cheapest';
export type FlightStopsFilter = 'all' | 'direct' | '1stop';
export type FlightTimeFilter = 'all' | 'early' | 'morning' | 'afternoon' | 'evening';
export type FlightTimeSlotKey = Exclude<FlightTimeFilter, 'all'>;

export interface FlightFilterState {
    sort: FlightSortMode;
    stops: FlightStopsFilter;
    airline?: string;
    airlines?: string[];
    timeWindow: FlightTimeFilter;
    cabin?: string;
    hasCheckedBag?: boolean;
    flightNotes?: string;
}

export interface FlightTimeCounts {
    all: number;
    early: number;
    morning: number;
    afternoon: number;
    evening: number;
}

const VALID_TIME_SLOTS = new Set<FlightTimeSlotKey>(['early', 'morning', 'afternoon', 'evening']);

export function normalizeFlightTimeFilter(raw?: string | null): FlightTimeFilter {
    const clean = String(raw || '').trim().toLowerCase();
    return VALID_TIME_SLOTS.has(clean as FlightTimeSlotKey)
        ? (clean as FlightTimeSlotKey)
        : 'all';
}

export function classifyFlightStops(stops: string): 'direct' | '1stop' {
    return /direct|thẳng/i.test(String(stops || '')) ? 'direct' : '1stop';
}

export function classifyFlightTimeWindow(hhmm: string): FlightTimeSlotKey {
    const match = /^(\d{1,2})/.exec(String(hhmm || '').trim());
    const hour = match ? Number(match[1]) : 12;
    if (hour >= 0 && hour < 6) return 'early';
    if (hour >= 6 && hour < 11) return 'morning';
    if (hour >= 11 && hour < 18) return 'afternoon';
    return 'evening';
}

export function hasFlightCheckedBaggage(baggage: string): boolean {
    const text = String(baggage || '').toLowerCase();
    return /20\s*kg|23\s*kg|25\s*kg|30\s*kg|32\s*kg|ký gửi|checked|1 kiện|2 kiện|1 piece|2 pieces/.test(text);
}

export function filterFlightsIgnoringTimeWindow(
    flights: FlightOption[],
    state: FlightFilterState
): FlightOption[] {
    const selectedAirlines = Array.isArray(state.airlines) && state.airlines.length > 0
        ? state.airlines
        : (state.airline && state.airline !== 'all' ? [state.airline] : []);
    const cabinFilter = String(state.cabin || '').trim().toLowerCase();
    return (flights || []).filter(flight => {
        if (state.stops !== 'all' && classifyFlightStops(flight.stops) !== state.stops) return false;
        if (selectedAirlines.length > 0 && !selectedAirlines.includes(flight.airline)) return false;
        if (cabinFilter && cabinFilter !== 'all' && String(flight.cabin || '').trim().toLowerCase() !== cabinFilter) return false;
        if (state.hasCheckedBag && !hasFlightCheckedBaggage(`${flight.badge || ''} ${flight.reason || ''}`)) return false;
        return true;
    });
}

export function countFlightsByTimeWindow(
    flights: FlightOption[],
    state: FlightFilterState
): FlightTimeCounts {
    const base = filterFlightsIgnoringTimeWindow(flights, state);
    const counts: FlightTimeCounts = {
        all: base.length,
        early: 0,
        morning: 0,
        afternoon: 0,
        evening: 0
    };
    for (const flight of base) {
        counts[classifyFlightTimeWindow(flight.departureTime)] += 1;
    }
    return counts;
}

export function filterAndSortFlights(
    flights: FlightOption[],
    state: FlightFilterState
): FlightOption[] {
    const timeWindow = normalizeFlightTimeFilter(state.timeWindow);
    const base = filterFlightsIgnoringTimeWindow(flights, state);
    const list = timeWindow === 'all'
        ? base
        : base.filter(flight => classifyFlightTimeWindow(flight.departureTime) === timeWindow);
    if (state.sort === 'cheapest') {
        return [...list].sort((a, b) => (a.estimatedPriceVnd || 0) - (b.estimatedPriceVnd || 0));
    }
    return list;
}
