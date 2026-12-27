import { buildGoogleFlightsUrl } from '../../../common';
import { t } from '../../../core';
import type { FlightOption, LangCode } from '../../../core';
import { findCityEntry } from '../../trip-form/domain/city-catalog';
import { RETURN_TIMES, INTL_SPECS, DOMESTIC_SPECS, renderFlightCard } from './flight-transport.renderer';
import { trainTransportStrategy } from './train-transport.strategy';
import {
    TransportRegistry,
    type TransportFilterConfig,
    type TransportLeg,
    type TransportSearchCriteria,
    type TransportSearchResult,
    type TransportSelection,
    type TransportStrategy
} from './transport-registry';

export { airlineMonogram } from './flight-transport.renderer';
export { trainTransportStrategy } from './train-transport.strategy';

function resolveCitySeed(cityName: string, fallbackIata: string): { iata: string; isIntl: boolean } {
    const hit = findCityEntry(cityName);
    return hit ? { iata: hit.iata, isIntl: hit.group === 'intl' } : { iata: fallbackIata, isIntl: false };
}

function computeDatePriceFactor(isoDate: string): number {
    const dt = new Date(`${isoDate}T00:00:00Z`);
    if (Number.isNaN(dt.getTime())) return 1;
    const dow = dt.getUTCDay();
    const month = dt.getUTCMonth() + 1;
    const day = dt.getUTCDate();
    const wk = (dow === 5 || dow === 6 || dow === 0) ? 1.13 : (dow === 2 || dow === 3 ? 0.93 : 1.0);
    const peak = (month === 1 || month === 2 || month === 6 || month === 7 || month === 12) ? 1.12 : 0.98;
    return Math.round(wk * peak * (0.96 + ((day * 7 + month * 3) % 11) * 0.012) * 100) / 100;
}

function buildGoogleFlightsDeepLink(
    origIata: string,
    destIata: string,
    dep: string,
    ret: string,
    airlineCode: string,
    isDirect: boolean,
    guests: number,
    cabin: string,
    lang: LangCode
): string {
    const legs = ret
        ? [
            { originIata: origIata, destinationIata: destIata, date: dep, maxStops: isDirect ? 0 : undefined, airlines: [airlineCode] },
            { originIata: destIata, destinationIata: origIata, date: ret }
        ]
        : [{ originIata: origIata, destinationIata: destIata, date: dep, maxStops: isDirect ? 0 : undefined, airlines: [airlineCode] }];
    return buildGoogleFlightsUrl({ legs, guests, cabin, tripType: ret ? 1 : 2, currency: 'VND', lang });
}

function getCabinMultiplier(cabin?: string): { label: string; mult: number } {
    const raw = String(cabin || '').trim();
    if (/business|thương/i.test(raw)) return { label: 'Business', mult: 2.15 };
    if (/premium/i.test(raw)) return { label: 'Premium Economy', mult: 1.4 };
    return { label: 'Economy', mult: 1 };
}

function searchFlights(criteria: TransportSearchCriteria): TransportSearchResult<FlightOption> {
    const isEn = criteria.lang === 'en';
    const orig = criteria.origin || (isEn ? 'Ho Chi Minh City' : 'TP. Hồ Chí Minh');
    const dest = criteria.destination || (isEn ? 'Da Nang' : 'Đà Nẵng');
    const origSeed = resolveCitySeed(orig, 'SGN');
    const destSeed = resolveCitySeed(dest, 'DAD');
    const isIntl = origSeed.isIntl || destSeed.isIntl;
    const guests = Math.max(1, (criteria.adults || 2) + (criteria.children || 0));
    const { label: defaultCabin, mult: cabinMult } = getCabinMultiplier(criteria.cabin);
    const directLabel = isEn ? 'Direct' : 'Bay thẳng';
    const stopLabel = isEn ? '1 stop' : '1 điểm dừng';
    const depFactor = computeDatePriceFactor(criteria.departDate);
    const retFactor = computeDatePriceFactor(criteria.returnDate || criteria.departDate);
    const baseSpecs = isIntl ? INTL_SPECS : DOMESTIC_SPECS;
    const specs = criteria.directOnly ? baseSpecs.filter(s => s[8]) : baseSpecs;

    const mapLeg = (leg: TransportLeg): FlightOption[] => specs.map((s, i) => {
        const isRet = leg === 'return';
        const hasChecked = !/vietjet|spring|airasia|pacific/i.test(s[0]);
        const cabin = criteria.cabin ? defaultCabin : (i % 6 === 5 ? 'Business' : (i % 5 === 4 ? 'Premium Economy' : 'Economy'));
        const itemMult = criteria.cabin ? cabinMult : getCabinMultiplier(cabin).mult;
        const factor = isRet ? 0.94 * retFactor : depFactor;
        const numVal = Number(s[2].split(' ')[1]) + (isRet ? 1 : 0);
        const times = isRet ? RETURN_TIMES[i % RETURN_TIMES.length] : [s[4], s[5]];
        const oLabel = isRet ? `${dest} (${destSeed.iata})` : `${orig} (${origSeed.iata})`;
        const dLabel = isRet ? `${orig} (${origSeed.iata})` : `${dest} (${destSeed.iata})`;
        return {
            id: `fl-${isRet ? 'ret' : 'out'}-${i + 1}`,
            leg,
            airline: s[0],
            airlineCode: s[1],
            flightNumber: `${s[1]} ${numVal}`,
            aircraft: s[3],
            originAirport: oLabel,
            destinationAirport: dLabel,
            route: `${oLabel} → ${dLabel}`,
            departureTime: times[0],
            arrivalTime: times[1],
            duration: s[6],
            stops: s[8] ? directLabel : stopLabel,
            cabin,
            estimatedPriceVnd: Math.round((s[7] * itemMult * factor) / 10000) * 10000 * guests,
            badge: i === 0 ? (isEn ? 'Best Balance' : 'Cân bằng nhất') : (i === 1 ? (isEn ? 'Best Value' : 'Giá tốt') : ''),
            reason: hasChecked
                ? (isEn ? `${isRet ? 'Return leg · ' : ''}Includes 23kg checked bag · Google Flights & Trip.com.` : `${isRet ? 'Chiều về · ' : ''}Gồm 23kg ký gửi · liên kết Google Flights & Trip.com.`)
                : (isEn ? `${isRet ? 'Return leg · ' : ''}7kg carry-on included · Google Flights & Trip.com.` : `${isRet ? 'Chiều về · ' : ''}Gồm 7kg xách tay · liên kết Google Flights & Trip.com.`),
            bookingUrl: buildGoogleFlightsDeepLink(
                isRet ? destSeed.iata : origSeed.iata,
                isRet ? origSeed.iata : destSeed.iata,
                isRet ? (criteria.returnDate || criteria.departDate) : criteria.departDate,
                isRet ? '' : criteria.returnDate,
                s[1],
                s[8],
                guests,
                cabin,
                criteria.lang
            ),
            selected: false
        };
    });

    return { outbound: mapLeg('outbound'), returnLeg: mapLeg('return') };
}

function getFlightFiltersConfig(items: FlightOption[]): TransportFilterConfig {
    const directCount = items.filter(f => /direct|thẳng/i.test(f.stops || '')).length;
    const stopCount = items.length - directCount;
    const airlineMap = new Map<string, number>();
    for (const f of items) airlineMap.set(f.airline, (airlineMap.get(f.airline) || 0) + 1);
    return {
        sortOptions: [
            { key: 'best', labelKey: 'flight.sortBest', hintKey: 'flight.sortBestHint' },
            { key: 'cheapest', labelKey: 'flight.sortCheapest' }
        ],
        fields: [
            {
                key: 'stops',
                labelKey: 'flight.lblStops',
                kind: 'chips',
                options: [
                    { value: 'all', label: t('flight.filterAllStops'), count: items.length },
                    { value: 'direct', label: t('flight.filterDirect'), count: directCount },
                    { value: '1stop', label: t('flight.filter1Stop'), count: stopCount }
                ]
            },
            {
                key: 'timeWindow',
                labelKey: 'flight.lblTime',
                kind: 'select',
                options: [
                    { value: 'all', label: t('flight.timeAll') },
                    { value: 'early', label: t('flight.timeEarly') },
                    { value: 'morning', label: t('flight.timeMorning') },
                    { value: 'afternoon', label: t('flight.timeAfternoon') },
                    { value: 'evening', label: t('flight.timeEvening') }
                ]
            },
            {
                key: 'airlines',
                labelKey: 'flight.lblAirline',
                kind: 'multi',
                options: [...airlineMap.entries()].map(([name, count]) => ({ value: name, label: name, count }))
            },
            {
                key: 'cabin',
                labelKey: 'flight.lblCabin',
                kind: 'select',
                options: [
                    { value: '', label: t('flight.cabinAll') },
                    { value: 'Economy', label: t('form.cabinEconomy') },
                    { value: 'Premium Economy', label: t('form.cabinPremium') },
                    { value: 'Business', label: t('form.cabinBusiness') }
                ]
            }
        ]
    };
}


function formatFlightSummary(selection: TransportSelection<FlightOption>, lang: LangCode): string {
    const parts: string[] = [];
    if (selection.outbound) parts.push(`${selection.outbound.airline} (${selection.outbound.departureTime})`);
    if (selection.returnLeg) parts.push(`${selection.returnLeg.airline} (${selection.returnLeg.departureTime})`);
    if (parts.length === 0) return lang === 'en' ? 'No flight selected' : 'Chưa chọn chuyến bay';
    return `✈ ${parts.join(' · ')}`;
}

export const flightTransportStrategy: TransportStrategy<FlightOption> = {
    id: 'flight',
    icon: '✈️',
    labelKey: 'transport.flight',
    available: true,
    getFiltersConfig: getFlightFiltersConfig,
    search: searchFlights,
    renderCard: renderFlightCard,
    formatSummary: formatFlightSummary
};

function createComingSoonStrategy(id: 'train' | 'bus', icon: string, labelKey: string): TransportStrategy<FlightOption> {
    return {
        id,
        icon,
        labelKey,
        available: false,
        badgeKey: 'transport.comingSoon',
        getFiltersConfig: () => ({ sortOptions: [], fields: [] }),
        search: () => ({ outbound: [], returnLeg: [] }),
        renderCard: () => '',
        formatSummary: (_sel, lang) => (lang === 'en' ? 'Coming soon' : 'Sắp ra mắt')
    };
}

export const busTransportStrategy = createComingSoonStrategy('bus', '🚌', 'transport.bus');

let _isBootstrapped = false;
export function ensureDefaultTransportsRegistered(): void {
    if (_isBootstrapped) return;
    _isBootstrapped = true;
    TransportRegistry.register(flightTransportStrategy);
    TransportRegistry.register(trainTransportStrategy);
    TransportRegistry.register(busTransportStrategy);
}

ensureDefaultTransportsRegistered();