import { sanitizeAddressText, sanitizeAreaText, stripDiacritics } from '../../../core';
import type { FlightOption, HotelOption, ItineraryDay, TripPlan } from '../../../core';
import {
    CITY_EN_MAP,
    formatAddressEn,
    formatBlockActivityEn,
    formatFlightCabinStopsEn,
    formatHotelRoomNotesEn,
    replaceVietnameseCities
} from './visa-en.helper';

export type VisaLangMode = 'en' | 'bilingual';

export interface VisaApplicantInfo {
    fullName?: string;
    passportNumber?: string;
    contact?: string;
}

export interface VisaFlightRow {
    legLabel: string;
    airline: string;
    flightNumber: string;
    route: string;
    date: string;
    schedule: string;
    cabinStops: string;
}

export interface VisaHotelRow {
    name: string;
    address: string;
    checkIn: string;
    checkOut: string;
    roomNote: string;
}

export interface VisaDayRow {
    dayNumber: number;
    dateLabel: string;
    city: string;
    activities: string[];
    transportation: string;
    accommodation: string;
}

export interface VisaItineraryDoc {
    langMode: VisaLangMode;
    title: string;
    subtitle: string;
    origin: string;
    destination: string;
    route: string;
    departDate: string;
    returnDate: string;
    days: number;
    nights: number;
    travelersLabel: string;
    purposeLabel: string;
    generatedDate: string;
    applicant: Required<VisaApplicantInfo>;
    flights: VisaFlightRow[];
    hotels: VisaHotelRow[];
    itineraryDays: VisaDayRow[];
    declaration: string;
    signatureLabel: string;
    dateSignedLabel: string;
    fileSlug: string;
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

function pickSelected<T extends { selected?: boolean }>(items: T[] | undefined): T[] {
    const list = Array.isArray(items) ? items : [];
    const selected = list.filter(i => i.selected);
    return selected.length > 0 ? selected : (list.length > 0 ? [list[0]] : []);
}

function formatFlightRow(f: FlightOption, leg: 'outbound' | 'return', dateIso: string, langMode: VisaLangMode): VisaFlightRow {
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

function formatHotelAddress(h: HotelOption, langMode: VisaLangMode, destination = ''): string {
    const addr = sanitizeAddressText(h.address, destination);
    const area = sanitizeAreaText(h.area, destination);
    const combined = addr && area && !addr.toLowerCase().includes(area.toLowerCase()) ? `${addr} (${area})` : (addr || area || '—');
    return langMode === 'en' ? formatAddressEn(combined) : combined;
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

export function buildVisaItineraryDoc(
    plan: TripPlan,
    langMode: VisaLangMode = 'bilingual',
    applicant: VisaApplicantInfo = {}
): VisaItineraryDoc {
    const isBi = langMode === 'bilingual';
    const origin = formatConsularCity(plan.request.origin, langMode);
    const destination = formatConsularCity(plan.request.destination, langMode);
    const days = Math.max(1, plan.request.days || plan.itinerary.length || 1);
    const nights = Math.max(0, days - 1);
    const departDate = formatConsularDate(plan.request.departDate);
    const returnDate = formatConsularDate(plan.request.returnDate);

    const adults = Math.max(1, plan.request.adults || 1);
    const children = Math.max(0, plan.request.children || 0);
    const total = adults + children;
    const travelersLabel = isBi
        ? `${total} (${adults} Adults${children ? `, ${children} Children` : ''} / ${adults} Người lớn${children ? `, ${children} Trẻ em` : ''})`
        : `${total} (${adults} Adult${adults > 1 ? 's' : ''}${children ? `, ${children} Child${children > 1 ? 'ren' : ''}` : ''})`;

    const outbound = pickSelected(plan.flights);
    const inbound = pickSelected(plan.returnFlights);
    const flights: VisaFlightRow[] = [
        ...outbound.map(f => formatFlightRow(f, 'outbound', plan.request.departDate, langMode)),
        ...inbound.map(f => formatFlightRow(f, 'return', plan.request.returnDate, langMode))
    ];
    if (inbound.length === 0 && outbound.length > 0 && plan.request.returnDate) {
        flights.push({
            legLabel: isBi ? 'Return / Chiều về' : 'Return',
            airline: outbound[0].airline || 'TBD',
            flightNumber: 'TBD',
            route: `${destination} → ${origin}`,
            date: returnDate,
            schedule: 'TBD',
            cabinStops: outbound[0].cabin || 'Economy'
        });
    }

    const pickedHotels = pickSelected(plan.hotels);
    const hotels: VisaHotelRow[] = pickedHotels.map(h => {
        const roomNote = langMode === 'en'
            ? formatHotelRoomNotesEn(h.roomType, h.stars, h.checkInTime)
            : ([h.roomType, h.stars, h.checkInTime ? `Check-in ${h.checkInTime}` : ''].filter(Boolean).join(' · ') || 'Standard Room');
        return {
            name: h.name || '—',
            address: formatHotelAddress(h, langMode, plan.request.destination),
            checkIn: departDate,
            checkOut: returnDate,
            roomNote
        };
    });

    const primaryHotelText = hotels.length > 0
        ? `${hotels[0].name} — ${hotels[0].address}`
        : (isBi ? 'Hotel TBD / Khách sạn dự kiến' : 'Hotel TBD');

    const rawDays = Array.isArray(plan.itinerary) ? plan.itinerary : [];
    const hasFlights = flights.length > 0;
    const itineraryDays: VisaDayRow[] = rawDays.map((day, idx) => {
        const isFirst = idx === 0;
        const isLast = idx === rawDays.length - 1 && rawDays.length > 1;
        const activities = day.blocks.map(blk => {
            if (langMode === 'en') {
                return formatBlockActivityEn({ ...blk, address: sanitizeAddressText(blk.address, plan.request.destination) }, isFirst, isLast);
            }
            const detail = (blk.dishOrActivity || blk.detail || '').trim();
            const showDetail = detail && detail.toLowerCase() !== (blk.place || '').trim().toLowerCase();
            const addr = sanitizeAddressText(blk.address, plan.request.destination);
            const parts = [`${blk.time || ''} · ${blk.place || ''}`.trim()];
            if (showDetail) parts.push(`— ${detail}`);
            if (addr) parts.push(`(${addr})`);
            return parts.join(' ').replace(/\s+/g, ' ').trim();
        }).filter(Boolean);

        const fallbackActivity = langMode === 'en'
            ? (isFirst ? 'Arrival, hotel check-in & city orientation' : isLast ? 'Hotel check-out & return departure' : 'City sightseeing & leisure')
            : (day.title || 'City sightseeing & leisure');

        return {
            dayNumber: day.day || (idx + 1),
            dateLabel: `Day ${day.day || (idx + 1)} · ${formatConsularDate(day.date)}`,
            city: destination,
            activities: activities.length > 0 ? activities : [fallbackActivity],
            transportation: inferDayTransportation(day, isFirst, isLast, hasFlights),
            accommodation: isLast
                ? (isBi ? `Return Flight / Bay về (${returnDate})` : `Return Flight / Departure (${returnDate})`)
                : primaryHotelText
        };
    });

    const now = new Date();
    const generatedDate = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;

    return {
        langMode,
        title: 'TRAVEL ITINERARY',
        subtitle: isBi
            ? 'For Visa Application & Immigration Border Entry · Lịch trình Xin Visa & Xuất Nhập Cảnh'
            : 'For Visa Application & Immigration Border Entry',
        origin,
        destination,
        route: `${origin} → ${destination}`,
        departDate,
        returnDate,
        days,
        nights,
        travelersLabel,
        purposeLabel: isBi ? 'Tourism & Sightseeing / Du lịch tham quan' : 'Tourism & Sightseeing',
        generatedDate,
        applicant: {
            fullName: String(applicant.fullName || '').trim(),
            passportNumber: String(applicant.passportNumber || '').trim(),
            contact: String(applicant.contact || '').trim()
        },
        flights,
        hotels,
        itineraryDays,
        declaration: isBi
            ? 'I hereby declare that the travel itinerary above is true and accurate to the best of my knowledge. / Tôi xin cam đoan thông tin lịch trình chuyến đi trên là chính xác.'
            : 'I hereby declare that the travel itinerary above is true and accurate to the best of my knowledge.',
        signatureLabel: isBi ? 'Applicant Signature / Chữ ký đương đơn' : 'Applicant Signature',
        dateSignedLabel: isBi ? 'Date / Ngày ký' : 'Date',
        fileSlug: buildVisaFileSlug(plan)
    };
}
