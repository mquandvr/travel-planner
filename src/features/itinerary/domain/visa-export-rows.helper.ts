import { getEnglishFullAddress } from '../../../common';
import { sanitizeAddressText, sanitizeAreaText, stripDiacritics } from '../../../core';
import type { FlightOption, HotelOption, ItineraryDay, TripPlan } from '../../../core';
import {
    CITY_EN_MAP,
    formatAddressEn,
    formatFlightCabinStopsEn,
    replaceVietnameseCities
} from './visa-en.helper';

export type VisaLangMode = 'en' | 'bilingual';

export interface VisaFlightRow {
    legLabel: string;
    airline: string;
    flightNumber: string;
    route: string;
    date: string;
    schedule: string;
    cabinStops: string;
}

export function formatConsularDate(isoDate: string): string {
    const raw = String(isoDate || '').trim();
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
    if (!m) return raw || '—';
    return `${m[3]}/${m[2]}/${m[1]}`;
}

export function formatConsularCity(rawCity: string, langMode: VisaLangMode): string {
    const clean = String(rawCity || '').trim();
    if (!clean) return '—';
    const key = stripDiacritics(clean).replace(/\s+/g, ' ');
    const en = CITY_EN_MAP[key];
    if (!en) return clean;
    if (langMode === 'en' || stripDiacritics(en) === key) return en;
    return `${en} (${clean})`;
}

export function inferDayTransportation(
    day: ItineraryDay,
    isFirstDay: boolean,
    isLastDay: boolean,
    hasFlights: boolean
): string {
    const modes: string[] = [];
    const add = (label: string) => {
        if (!modes.includes(label)) modes.push(label);
    };

    if (hasFlights && (isFirstDay || isLastDay)) add('Flight');

    const text = day.blocks
        .map(b => `${b.transport || ''} ${b.place || ''} ${b.dishOrActivity || ''} ${b.detail || ''}`)
        .join(' ')
        .toLowerCase();

    if (/\b(flight|airport|sân bay|bay|hàng không|maglev)\b/i.test(text)) add('Flight');
    if (/\b(train|high[- ]?speed|rail|tàu hỏa|tàu cao tốc|shinkansen|ktx|ga tàu)\b/i.test(text)) add('Train');
    if (/\b(metro|subway|mrt|bts|tàu điện|điện ngầm|line \d+|maglev)\b/i.test(text)) add('Metro');
    if (/\b(taxi|grab|didi|uber|cab|xe ôm|ô tô|car|shuttle|transfer|đưa đón)\b/i.test(text)) add('Taxi');
    if (/\b(bus|xe buýt|coach|tram)\b/i.test(text)) add('Bus');
    if (/\b(walk|walking|đi bộ|dạo bộ|on foot)\b/i.test(text)) add('Walk');

    if (modes.length === 0) return 'Metro / Taxi / Walk';
    return modes.join(' / ');
}

export function pickSelected<T extends { selected?: boolean }>(items: T[] | undefined): T[] {
    const list = Array.isArray(items) ? items : [];
    const selected = list.filter(i => i.selected);
    return selected.length > 0 ? selected : (list.length > 0 ? [list[0]] : []);
}

export function formatFlightRow(
    f: FlightOption,
    leg: 'outbound' | 'return',
    dateIso: string,
    langMode: VisaLangMode
): VisaFlightRow {
    const isEn = langMode === 'en';
    const legLabel = leg === 'outbound'
        ? (isEn ? 'Outbound' : 'Outbound / Chiều đi')
        : (isEn ? 'Return' : 'Return / Chiều về');
    const schedule = `${f.departureTime || '—'} – ${f.arrivalTime || '—'}${f.duration ? ` (${f.duration})` : ''}`;
    const rawRoute = f.route || [f.originAirport, f.destinationAirport].filter(Boolean).join(' → ') || '—';
    return {
        legLabel,
        airline: f.airline || '—',
        flightNumber: f.flightNumber || f.airlineCode || '—',
        route: isEn ? replaceVietnameseCities(rawRoute) : rawRoute,
        date: formatConsularDate(dateIso),
        schedule,
        cabinStops: isEn
            ? formatFlightCabinStopsEn(f.cabin, f.stops)
            : ([f.cabin, f.stops].filter(Boolean).join(' · ') || 'Economy')
    };
}

export function formatHotelAddress(h: HotelOption, langMode: VisaLangMode, destination = ''): string {
    if (langMode === 'en') {
        const canonicalEn = getEnglishFullAddress({
            address: h.address,
            addressEn: h.addressEn,
            addressVi: h.addressVi,
            addressLocal: h.addressLocal,
            area: h.area,
            destination,
            bilingual: h.bilingual
        });
        return formatAddressEn(canonicalEn || '—');
    }
    const addr = sanitizeAddressText(h.address, destination);
    const area = sanitizeAreaText(h.area, destination);
    return addr && area && !addr.toLowerCase().includes(area.toLowerCase()) ? `${addr} (${area})` : (addr || area || '—');
}

export function buildVisaFileSlug(plan: TripPlan): string {
    const dest = stripDiacritics(plan.request.destination || 'trip')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'trip';
    const date = (plan.request.departDate || 'itinerary').replace(/[^0-9-]/g, '');
    return `visa-itinerary-${dest}-${date}`;
}

function formatFileDate(isoDate: string): string {
    const raw = String(isoDate || '').trim();
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
    return m ? `${m[3]}-${m[2]}-${m[1]}` : raw.replace(/[^0-9-]/g, '');
}

export function buildVisaDocumentTitle(plan: TripPlan): string {
    const enCity = formatConsularCity(plan.request.destination || 'Trip', 'en');
    const cleanDest = enCity
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/Đ/g, 'D')
        .replace(/[^A-Za-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '') || 'Trip';
    const start = formatFileDate(plan.request.departDate);
    const end = formatFileDate(plan.request.returnDate);
    const parts = ['Travel_Itinerary', cleanDest];
    if (start) parts.push(start);
    if (end && end !== start) parts.push(end);
    return parts.join('_');
}
