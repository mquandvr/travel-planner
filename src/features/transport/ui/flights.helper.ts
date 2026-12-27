import {
    buildGoogleFlightsUrl,
    extractAirlineIataCode,
    type GoogleFlightsLegInput
} from '../../../common';
import { currentLang } from '../../../core';
import type { FlightOption, TripPlan } from '../../../core';
import { findCityEntry } from '../../trip-form/domain/city-catalog';
import { airlineMonogram } from '../domain/flight-transport.strategy';

export type FlightSortMode = 'best' | 'cheapest';
export type FlightStopsFilter = 'all' | 'direct' | '1stop';
export type FlightTimeFilter = 'all' | 'early' | 'morning' | 'afternoon' | 'evening';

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

const TRIP_CITY_OVERRIDES: Record<string, string> = {
    // eslint-disable-next-line @typescript-eslint/naming-convention -- IATA airport codes
    PVG: 'sha', SHA: 'sha', PEK: 'bjs', NRT: 'tyo', ICN: 'sel', KIX: 'osa', TFU: 'ctu', CDG: 'par', LHR: 'lon'
};

export function resolveCodes(city: string): { iata: string; trip: string } {
    const hit = findCityEntry(city);
    if (hit) {
        return { iata: hit.iata, trip: TRIP_CITY_OVERRIDES[hit.iata] || hit.iata.toLowerCase() };
    }
    const alpha = String(city || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/[^a-z]/g, '').slice(0, 3).padEnd(3, 'x');
    return { iata: alpha.toUpperCase(), trip: alpha };
}

export function classifyStops(stops: string): 'direct' | '1stop' {
    return /direct|thẳng/i.test(String(stops || '')) ? 'direct' : '1stop';
}

export function classifyTimeWindow(hhmm: string): 'early' | 'morning' | 'afternoon' | 'evening' {
    const m = /^(\d{1,2})/.exec(String(hhmm || ''));
    const h = m ? Number(m[1]) : 12;
    if (h >= 0 && h < 6) return 'early';
    if (h >= 6 && h < 11) return 'morning';
    if (h >= 11 && h < 18) return 'afternoon';
    return 'evening';
}

export function hasCheckedBaggage(baggage: string): boolean {
    const b = String(baggage || '').toLowerCase();
    return /20\s*kg|23\s*kg|25\s*kg|30\s*kg|32\s*kg|ký gửi|checked|1 kiện|2 kiện|1 piece|2 pieces/.test(b);
}

export function buildLiveTripComUrl(plan: TripPlan, f: FlightOption): string {
    const orig = resolveCodes(plan.request.origin);
    const dest = resolveCodes(plan.request.destination);
    const guests = Math.max(1, (plan.request.adults || 1) + (plan.request.children || 0));
    const isRt = Boolean(plan.request.returnDate);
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
        nonstoponly: classifyStops(f.stops) === 'direct' ? 'on' : 'off',
        ...(airlineCode ? { airline: airlineCode } : {}),
        locale: currentLang() === 'en' ? 'en-XX' : 'vi-VN',
        curr: 'VND'
    });
    return `https://www.trip.com/flights/showfarefirst?${params.toString()}`;
}

export function buildLiveGoogleFlightsUrl(
    plan: TripPlan,
    f: FlightOption,
    activeLeg?: 'outbound' | 'return'
): string {
    const orig = resolveCodes(plan.request.origin).iata;
    const dest = resolveCodes(plan.request.destination).iata;
    const guests = Math.max(1, (plan.request.adults || 1) + (plan.request.children || 0));
    const departDate = String(plan.request.departDate || '').trim();
    const returnDate = String(plan.request.returnDate || '').trim();
    const isReturnCard = (activeLeg ?? f.leg) === 'return';

    const legAirlines = (item?: FlightOption | null): string[] | undefined => {
        if (!item) return undefined;
        const code = extractAirlineIataCode({
            airlineCode: item.airlineCode,
            flightNumber: item.flightNumber,
            airline: item.airline
        });
        return code ? [code] : undefined;
    };
    const legMaxStops = (item?: FlightOption | null): number | undefined =>
        item && classifyStops(item.stops) === 'direct' ? 0 : undefined;

    const legs: GoogleFlightsLegInput[] = [];
    if (returnDate && departDate) {
        const selectedOut = (plan.flights || []).find(item => item.selected) ?? null;
        const selectedRet = (plan.returnFlights || []).find(item => item.selected) ?? null;
        const outFlight = isReturnCard ? selectedOut : f;
        const retFlight = isReturnCard ? f : selectedRet;
        legs.push({
            originIata: orig,
            destinationIata: dest,
            date: departDate,
            maxStops: legMaxStops(outFlight),
            airlines: legAirlines(outFlight)
        });
        legs.push({
            originIata: dest,
            destinationIata: orig,
            date: returnDate,
            maxStops: legMaxStops(retFlight),
            airlines: legAirlines(retFlight)
        });
    } else {
        legs.push({
            originIata: isReturnCard ? dest : orig,
            destinationIata: isReturnCard ? orig : dest,
            date: isReturnCard ? (returnDate || departDate) : departDate,
            maxStops: legMaxStops(f),
            airlines: legAirlines(f)
        });
    }

    return buildGoogleFlightsUrl({
        legs,
        guests,
        cabin: f.cabin || plan.request.flightCabin,
        tripType: legs.length >= 2 ? 1 : 2,
        currency: 'VND',
        lang: currentLang()
    });
}

export function formatLegDate(isoDate: string): string {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoDate || '').trim());
    if (!m) return isoDate || '';
    const dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    const locale = currentLang() === 'en' ? 'en-US' : 'vi-VN';
    return new Intl.DateTimeFormat(locale, { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' }).format(dt);
}

export function filterAndSortFlights(flights: FlightOption[], state: FlightFilterState): FlightOption[] {
    const selectedAirlines = Array.isArray(state.airlines) && state.airlines.length > 0
        ? state.airlines
        : (state.airline && state.airline !== 'all' ? [state.airline] : []);
    const cabinFilter = String(state.cabin || '').trim().toLowerCase();
    const list = (flights || []).filter(f => {
        if (state.stops !== 'all' && classifyStops(f.stops) !== state.stops) return false;
        if (selectedAirlines.length > 0 && !selectedAirlines.includes(f.airline)) return false;
        if (state.timeWindow !== 'all' && classifyTimeWindow(f.departureTime) !== state.timeWindow) return false;
        if (cabinFilter && cabinFilter !== 'all' && String(f.cabin || '').trim().toLowerCase() !== cabinFilter) return false;
        if (state.hasCheckedBag && !hasCheckedBaggage(`${f.badge || ''} ${f.reason || ''}`)) return false;
        return true;
    });
    if (state.sort === 'cheapest') {
        return [...list].sort((a, b) => (a.estimatedPriceVnd || 0) - (b.estimatedPriceVnd || 0));
    }
    return list;
}
