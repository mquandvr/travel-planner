import {
    buildGoogleFlightsUrl,
    extractAirlineIataCode,
    type GoogleFlightsLegInput
} from '../../../common';
import { currentLang } from '../../../core';
import type { FlightOption, TripPlan } from '../../../core';
import { findCityEntry } from '../../trip-form/domain/city-catalog';
import {
    classifyFlightStops,
    classifyFlightTimeWindow,
    filterAndSortFlights,
    hasFlightCheckedBaggage,
    type FlightFilterState,
    type FlightSortMode,
    type FlightStopsFilter,
    type FlightTimeFilter
} from '../domain/flight-time-filter.helper';
import { airlineMonogram } from '../domain/flight-transport.strategy';

export { filterAndSortFlights };
export type { FlightFilterState, FlightSortMode, FlightStopsFilter, FlightTimeFilter };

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

export const classifyStops = classifyFlightStops;
export const classifyTimeWindow = classifyFlightTimeWindow;
export const hasCheckedBaggage = hasFlightCheckedBaggage;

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
