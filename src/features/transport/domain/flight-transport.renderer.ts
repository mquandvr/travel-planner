import { renderVerifiedBadge } from '../../../common';
import { escapeHtml, t } from '../../../core';
import type { FlightOption } from '../../../core';
import { formatVnd } from '../../itinerary/domain/itinerary-export';
import type { TransportLeg, TransportRenderContext } from './transport-registry';

export const AIRLINE_IATA: Array<[RegExp, string]> = [
    [/vietnam airlines/i, 'VN'], [/vietjet/i, 'VJ'], [/bamboo/i, 'QH'], [/vietravel/i, 'VU'],
    [/pacific airlines/i, 'BL'], [/china eastern/i, 'MU'], [/spring airlines/i, '9C'],
    [/juneyao/i, 'HO'], [/air china/i, 'CA'], [/china southern/i, 'CZ'],
    [/cathay/i, 'CX'], [/eva air/i, 'BR'], [/china airlines/i, 'CI'],
    [/singapore airlines/i, 'SQ'], [/xiamen/i, 'MF'], [/shenzhen/i, 'ZH'],
    [/hong kong airlines/i, 'HX'], [/thai airways/i, 'TG']
];

export type RawFlightSpec = [string, string, string, string, string, string, string, number, boolean];

export const INTL_SPECS: RawFlightSpec[] = [
    ['China Eastern Airlines', 'MU', 'MU 282', 'Airbus A320neo', '01:15', '06:25', '4h 10m', 3850000, true],
    ['Spring Airlines', '9C', '9C 7552', 'Airbus A320', '02:30', '07:30', '4h 00m', 2590000, true],
    ['VietJet Air', 'VJ', 'VJ 3908', 'Airbus A321neo', '04:10', '09:10', '4h 00m', 2790000, true],
    ['Cathay Pacific', 'CX', 'CX 764', 'Airbus A330', '05:20', '11:55', '5h 35m', 4650000, false],
    ['Vietnam Airlines', 'VN', 'VN 520', 'Boeing 787', '06:40', '11:25', '3h 45m', 4520000, true],
    ['China Southern Airlines', 'CZ', 'CZ 3068', 'Airbus A321neo', '07:30', '13:15', '4h 45m', 3420000, false],
    ['Vietnam Airlines', 'VN', 'VN 522', 'Boeing 787', '08:40', '13:15', '3h 35m', 4680000, true],
    ['Juneyao Air', 'HO', 'HO 1326', 'Airbus A321neo', '09:35', '14:40', '4h 05m', 3590000, true],
    ['Air China', 'CA', 'CA 902', 'Airbus A330', '10:25', '15:30', '4h 05m', 4180000, true],
    ['China Eastern Airlines', 'MU', 'MU 284', 'Airbus A321', '11:20', '16:15', '3h 55m', 4020000, true],
    ['EVA Air', 'BR', 'BR 392', 'Boeing 787', '12:50', '19:40', '5h 50m', 4420000, false],
    ['Juneyao Air', 'HO', 'HO 1328', 'Airbus A321neo', '13:15', '18:20', '4h 05m', 3690000, true],
    ['VietJet Air', 'VJ', 'VJ 3900', 'Airbus A321', '14:15', '19:15', '4h 00m', 3180000, true],
    ['Singapore Airlines', 'SQ', 'SQ 178', 'Boeing 787', '15:55', '23:50', '6h 55m', 5350000, false],
    ['Vietnam Airlines', 'VN', 'VN 524', 'Airbus A350', '16:50', '21:35', '3h 45m', 4920000, true],
    ['China Southern Airlines', 'CZ', 'CZ 3070', 'Airbus A321neo', '17:35', '23:25', '4h 50m', 3350000, false],
    ['Air China', 'CA', 'CA 904', 'Airbus A330', '18:30', '23:35', '4h 05m', 4280000, true],
    ['Cathay Pacific', 'CX', 'CX 766', 'Airbus A330', '19:45', '02:20', '5h 35m', 4850000, false],
    ['VietJet Air', 'VJ', 'VJ 3902', 'Airbus A321neo', '21:25', '02:25', '4h 00m', 2980000, true],
    ['Spring Airlines', '9C', '9C 7558', 'Airbus A320', '23:05', '04:05', '4h 00m', 2690000, true],
    ['XiamenAir', 'MF', 'MF 862', 'Boeing 737 MAX', '10:05', '15:25', '5h 20m', 3480000, false],
    ['China Airlines', 'CI', 'CI 782', 'Airbus A350', '12:15', '18:45', '6h 30m', 4310000, false]
];

export const DOMESTIC_SPECS: RawFlightSpec[] = [
    ['VietJet Air', 'VJ', 'VJ 612', 'Airbus A320', '00:45', '02:15', '1h 30m', 920000, true],
    ['Vietnam Airlines', 'VN', 'VN 104', 'Airbus A321', '04:55', '06:25', '1h 30m', 1290000, true],
    ['Pacific Airlines', 'BL', 'BL 6012', 'Airbus A320', '05:30', '07:00', '1h 30m', 980000, true],
    ['VietJet Air', 'VJ', 'VJ 620', 'Airbus A320', '06:05', '07:35', '1h 30m', 1030000, true],
    ['Vietnam Airlines', 'VN', 'VN 112', 'Boeing 787', '07:00', '08:30', '1h 30m', 1620000, true],
    ['Vietnam Airlines', 'VN', 'VN 118', 'Airbus A321', '08:15', '09:45', '1h 30m', 1530000, true],
    ['Bamboo Airways', 'QH', 'QH 156', 'Airbus A321', '09:20', '10:50', '1h 30m', 1310000, true],
    ['Vietravel Airlines', 'VU', 'VU 604', 'Airbus A321', '10:15', '11:45', '1h 30m', 1120000, true],
    ['VietJet Air', 'VJ', 'VJ 642', 'Airbus A321', '11:10', '12:40', '1h 30m', 1120000, true],
    ['Pacific Airlines', 'BL', 'BL 6024', 'Airbus A320', '12:25', '13:55', '1h 30m', 1140000, true],
    ['Bamboo Airways', 'QH', 'QH 152', 'Airbus A320neo', '13:30', '15:00', '1h 30m', 1270000, true],
    ['Vietnam Airlines', 'VN', 'VN 126', 'Airbus A321', '14:40', '16:10', '1h 30m', 1480000, true],
    ['Vietravel Airlines', 'VU', 'VU 608', 'Airbus A321', '15:45', '17:15', '1h 30m', 1190000, true],
    ['Vietnam Airlines', 'VN', 'VN 128', 'Airbus A350', '16:30', '19:45', '3h 15m', 1680000, false],
    ['VietJet Air', 'VJ', 'VJ 648', 'Airbus A321neo', '17:45', '19:15', '1h 30m', 1090000, true],
    ['Bamboo Airways', 'QH', 'QH 164', 'Airbus A320neo', '18:20', '21:30', '3h 10m', 1350000, false],
    ['Vietnam Airlines', 'VN', 'VN 134', 'Airbus A321', '19:45', '21:15', '1h 30m', 1390000, true],
    ['Bamboo Airways', 'QH', 'QH 168', 'Airbus A320neo', '20:30', '22:00', '1h 30m', 1240000, true],
    ['VietJet Air', 'VJ', 'VJ 656', 'Airbus A321', '21:55', '23:25', '1h 30m', 1010000, true],
    ['Pacific Airlines', 'BL', 'BL 6040', 'Airbus A320', '23:10', '00:40', '1h 30m', 960000, true],
    ['VietJet Air', 'VJ', 'VJ 630', 'Airbus A320', '07:40', '10:55', '3h 15m', 1180000, false],
    ['Vietravel Airlines', 'VU', 'VU 616', 'Airbus A321', '19:05', '20:35', '1h 30m', 1150000, true]
];

export const RETURN_TIMES: Array<[string, string]> = [
    ['06:15', '09:55'], ['08:05', '11:55'], ['09:30', '13:20'], ['11:40', '15:30'],
    ['12:10', '16:05'], ['14:25', '18:10'], ['15:20', '19:10'], ['16:40', '20:30'],
    ['17:50', '21:45'], ['18:55', '22:45'], ['20:15', '00:05'], ['22:15', '02:10']
];

export function airlineMonogram(airline: string): string {
    const raw = String(airline || 'FL').trim();
    for (const [rx, code] of AIRLINE_IATA) {
        if (rx.test(raw)) return code;
    }
    const words = raw.split(/\s+/);
    if (words.length >= 2) return `${words[0][0]}${words[1][0]}`.toUpperCase();
    return words[0].slice(0, 2).toUpperCase();
}

export function renderFlightCard(f: FlightOption, leg: TransportLeg, ctx: TransportRenderContext): string {
    const isExpanded = ctx.expandedId === f.id;
    return `
    <li class="tp-gf-row${ctx.isSelected ? ' is-selected' : ''}${isExpanded ? ' is-expanded' : ''}" data-flight-id="${escapeHtml(f.id)}">
        <trip-item-card kind="flight" data-item-id="${escapeHtml(f.id)}" selected="${ctx.isSelected ? 'true' : 'false'}" expanded="${isExpanded ? 'true' : 'false'}">
        <div class="tp-gf-row-main">
            <span class="tp-gf-badge-icon tp-mono" aria-hidden="true">${escapeHtml(airlineMonogram(f.airline))}</span>
            <div class="tp-gf-col-time">
                <strong class="tp-mono">${escapeHtml(f.departureTime)} – ${escapeHtml(f.arrivalTime)}</strong>
                <span class="tp-muted">${escapeHtml(f.airline)}${f.flightNumber ? ` · <span class="tp-mono">${escapeHtml(f.flightNumber)}</span>` : ''}</span>
            </div>
            <div class="tp-gf-col-dur">
                <span class="tp-mono">${escapeHtml(f.duration)}</span>
                <span class="tp-muted">${escapeHtml(f.route)}</span>
            </div>
            <div class="tp-gf-col-stops">
                <span class="tp-gf-stop-chip">${escapeHtml(f.stops)}</span>
                ${f.badge ? `<small class="tp-muted">${escapeHtml(f.badge)}</small>` : ''}
                ${renderVerifiedBadge(f.verifiedSource, t('nb.verifiedBadge'))}
            </div>
            <div class="tp-gf-col-price">
                <strong class="tp-price tp-mono">${escapeHtml(formatVnd(ctx.displayPriceVnd))}</strong>
                <small class="tp-muted">${escapeHtml(t(ctx.legUnitKey))}</small>
            </div>
            <div class="tp-gf-col-act">
                <button type="button" class="btn btn-sm${ctx.isSelected ? ' btn-accent' : ''}" data-select-flight-id="${escapeHtml(f.id)}" data-select-flight-leg="${leg}"
                    aria-label="${escapeHtml(t(ctx.isSelected ? 'flight.btnSelected' : 'flight.btnSelect'))}: ${escapeHtml(f.airline)} (${escapeHtml(f.departureTime)})">
                    ${escapeHtml(t(ctx.isSelected ? 'flight.btnSelected' : 'flight.btnSelect'))}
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
                        <strong>${escapeHtml(t(leg === 'return' ? 'flight.returnLeg' : 'flight.departingLeg'))}${ctx.legDateLabel ? ` · ${escapeHtml(ctx.legDateLabel)}` : ''}</strong>
                    </div>
                    <div class="tp-gf-leg-timeline">
                        <div class="tp-gf-leg-stop">
                            <strong class="tp-mono">${escapeHtml(f.departureTime)}</strong>
                            <span>${escapeHtml(f.originAirport || ctx.legOrigLabel)}</span>
                        </div>
                        <div class="tp-gf-leg-dur">
                            <span class="tp-gf-leg-dots" aria-hidden="true"></span>
                            <span class="tp-muted">${escapeHtml(t('flight.travelTime'))}: <strong class="tp-mono">${escapeHtml(f.duration)}</strong> · ${escapeHtml(f.stops)}</span>
                        </div>
                        <div class="tp-gf-leg-stop">
                            <strong class="tp-mono">${escapeHtml(f.arrivalTime)}</strong>
                            <span>${escapeHtml(f.destinationAirport || ctx.legDestLabel)}</span>
                        </div>
                    </div>
                    <p class="tp-gf-leg-meta tp-muted">${escapeHtml([f.airline, f.cabin, f.aircraft, f.flightNumber].filter(Boolean).join(' · '))}</p>
                    ${f.reason ? `<p class="tp-gf-leg-note">${escapeHtml(f.reason)}</p>` : ''}
                </div>
                <div class="tp-inline-actions">
                    <a class="btn btn-sm tp-btn-gmaps" href="${escapeHtml(ctx.googleUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(t('res.checkGoogleFlights'))} ↗</a>
                    <a class="btn btn-sm" href="${escapeHtml(ctx.tripComUrl)}" target="_blank" rel="noopener noreferrer">Trip.com ↗</a>
                </div>
            </div>
        ` : ''}
        </trip-item-card>
    </li>`;
}
