import type { CityStayLeg, InterCityTransitLeg, LangCode } from '../../../core';
import { findCityEntry, normalizeCityText } from './city-catalog';
import { REGIONAL_SIDE_CITY_HUBS, type GatewayRailHub, type NearbySideCityOption } from './nearby-cities.data';

export type { GatewayRailHub, NearbySideCityOption };

export function resolveGatewayHubForDestination(destination: string): GatewayRailHub | null {
    const entry = findCityEntry(destination);
    if (!entry) return null;
    const direct = REGIONAL_SIDE_CITY_HUBS[entry.iata];
    if (direct) return direct;
    if (entry.nearestAirportIata && REGIONAL_SIDE_CITY_HUBS[entry.nearestAirportIata]) {
        return REGIONAL_SIDE_CITY_HUBS[entry.nearestAirportIata];
    }
    return null;
}

export function getNearbySideCitiesForDestination(destination: string): NearbySideCityOption[] {
    const hub = resolveGatewayHubForDestination(destination);
    if (!hub) return [];
    const destEntry = findCityEntry(destination);
    const destNorm = normalizeCityText(destination);
    return hub.sideCities.filter(sc =>
        sc.cityCode !== destEntry?.iata
        && normalizeCityText(sc.nameVi) !== destNorm
        && normalizeCityText(sc.nameEn) !== destNorm
    );
}

export function matchSelectedSideCities(
    destination: string,
    selectedSideCities: string[] | undefined
): NearbySideCityOption[] {
    if (!Array.isArray(selectedSideCities) || selectedSideCities.length === 0) return [];
    const available = getNearbySideCitiesForDestination(destination);
    if (available.length === 0) return [];
    const wantedKeys = new Set(selectedSideCities.map(normalizeCityText).filter(Boolean));
    return available.filter(opt =>
        wantedKeys.has(normalizeCityText(opt.cityCode))
        || wantedKeys.has(normalizeCityText(opt.nameVi))
        || wantedKeys.has(normalizeCityText(opt.nameEn))
    );
}

export function formatRailDurationCompact(minutes: number, lang: LangCode): string {
    const safe = Math.max(10, Math.round(minutes));
    const h = Math.floor(safe / 60);
    const m = safe % 60;
    if (h === 0) return lang === 'en' ? `${m}m` : `${m}p`;
    if (m === 0) return lang === 'en' ? `${h}h` : `${h}g`;
    return lang === 'en' ? `${h}h${m}m` : `${h}g${m}p`;
}

export function buildCityStayLegs(
    destination: string,
    selectedSideCities: string[] | undefined,
    totalDays: number,
    lang: LangCode
): CityStayLeg[] {
    const nights = Math.max(1, totalDays - 1);
    const matched = matchSelectedSideCities(destination, selectedSideCities);
    if (matched.length === 0) {
        const destEntry = findCityEntry(destination);
        return [{
            city: destEntry ? (lang === 'en' ? destEntry.en : destEntry.vi) : destination,
            cityCode: destEntry?.iata,
            nights,
            transitMode: 'flight'
        }];
    }

    const legs: CityStayLeg[] = [];
    let remaining = nights;
    for (const sc of matched) {
        if (remaining <= 1) break;
        const take = Math.min(sc.recommendedNights, Math.max(1, remaining - 1));
        legs.push({
            city: lang === 'en' ? sc.nameEn : sc.nameVi,
            cityCode: sc.cityCode,
            nights: take,
            transitMode: sc.transitMode
        });
        remaining -= take;
    }

    const destEntry = findCityEntry(destination)!;
    const gatewayName = lang === 'en' ? destEntry.en : destEntry.vi;
    legs.push({
        city: gatewayName,
        cityCode: destEntry.iata,
        nights: Math.max(1, remaining),
        transitMode: matched[matched.length - 1].transitMode
    });
    return legs;
}

export function allocateMultiCityDayMap(
    destination: string,
    selectedSideCities: string[] | undefined,
    totalDays: number,
    lang: LangCode
): Record<number, string> {
    const safeDays = Math.max(1, totalDays);
    const destEntry = findCityEntry(destination);
    const gatewayName = destEntry ? (lang === 'en' ? destEntry.en : destEntry.vi) : destination;
    const matched = matchSelectedSideCities(destination, selectedSideCities);
    const dayMap: Record<number, string> = {};
    if (matched.length === 0) {
        for (let d = 1; d <= safeDays; d++) dayMap[d] = gatewayName;
        return dayMap;
    }

    const stayLegs = buildCityStayLegs(destination, selectedSideCities, safeDays, lang);
    let cursorDay = 1;
    let prevCity = gatewayName;
    for (let idx = 0; idx < stayLegs.length; idx++) {
        const leg = stayLegs[idx];
        const isLastLeg = idx === stayLegs.length - 1;
        for (let n = 0; n < leg.nights && cursorDay <= safeDays; n++) {
            dayMap[cursorDay] = n === 0 && prevCity !== leg.city
                ? `${prevCity} → ${leg.city}`
                : leg.city;
            prevCity = leg.city;
            cursorDay += 1;
        }
        if (isLastLeg) {
            while (cursorDay <= safeDays) {
                dayMap[cursorDay] = leg.city;
                cursorDay += 1;
            }
        }
    }
    return dayMap;
}

export function buildInterCityTransitLegs(
    destination: string,
    selectedSideCities: string[] | undefined,
    totalDays: number,
    guests: number,
    lang: LangCode
): InterCityTransitLeg[] {
    const hub = resolveGatewayHubForDestination(destination);
    const matched = matchSelectedSideCities(destination, selectedSideCities);
    if (!hub || matched.length === 0) return [];

    const isEn = lang === 'en';
    const destEntry = findCityEntry(destination)!;
    const gatewayName = isEn ? destEntry.en : destEntry.vi;
    const hubStation = isEn ? hub.stationEn : hub.stationVi;
    const safeGuests = Math.max(1, guests);
    const stayLegs = buildCityStayLegs(destination, selectedSideCities, totalDays, lang);

    const legs: InterCityTransitLeg[] = [];
    let currentDay = 1;
    let prevCity = gatewayName;
    let prevStation = hubStation;

    for (let i = 0; i < matched.length; i++) {
        const sc = matched[i];
        const scName = isEn ? sc.nameEn : sc.nameVi;
        const scStation = isEn ? sc.railStationEn : sc.railStationVi;
        legs.push({
            id: `ic-leg-${i + 1}`,
            day: Math.min(totalDays, currentDay),
            fromCity: prevCity,
            toCity: scName,
            mode: sc.transitMode,
            durationMin: sc.railDurationMin,
            departureHub: prevStation,
            arrivalHub: scStation,
            securityBufferMin: sc.securityBufferMin,
            estimatedPriceVnd: sc.estimatedOneWayVnd * safeGuests,
            status: 'estimated',
            ...(sc.luggageLimitKg ? { luggageLimitKg: sc.luggageLimitKg } : {}),
            ...(sc.luggageSumCm ? { luggageSumCm: sc.luggageSumCm } : {})
        });
        prevCity = scName;
        prevStation = scStation;
        const stayNights = stayLegs[i]?.nights ?? 1;
        currentDay += stayNights;
    }

    const lastSide = matched[matched.length - 1];
    legs.push({
        id: `ic-leg-return`,
        day: Math.min(totalDays, currentDay),
        fromCity: prevCity,
        toCity: gatewayName,
        mode: lastSide.transitMode,
        durationMin: lastSide.railDurationMin,
        departureHub: prevStation,
        arrivalHub: hubStation,
        securityBufferMin: lastSide.securityBufferMin,
        estimatedPriceVnd: lastSide.estimatedOneWayVnd * safeGuests,
        status: 'estimated',
        ...(lastSide.luggageLimitKg ? { luggageLimitKg: lastSide.luggageLimitKg } : {}),
        ...(lastSide.luggageSumCm ? { luggageSumCm: lastSide.luggageSumCm } : {})
    });

    return legs;
}
