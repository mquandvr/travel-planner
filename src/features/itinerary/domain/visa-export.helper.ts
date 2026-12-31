import { sanitizeAddressText } from '../../../core';
import type { TripPlan } from '../../../core';
import { formatBlockActivityEn, formatHotelRoomNotesEn } from './visa-en.helper';
import {
    buildVisaFileSlug,
    formatConsularCity,
    formatConsularDate,
    formatFlightRow,
    formatHotelAddress,
    inferDayTransportation,
    pickSelected,
    type VisaFlightRow,
    type VisaLangMode
} from './visa-export-rows.helper';

export {
    buildVisaDocumentTitle,
    buildVisaFileSlug,
    formatConsularCity,
    formatConsularDate,
    inferDayTransportation
} from './visa-export-rows.helper';
export type { VisaFlightRow, VisaLangMode } from './visa-export-rows.helper';

export interface VisaApplicantInfo {
    fullName?: string;
    passportNumber?: string;
    contact?: string;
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
    const itineraryDays: VisaDayRow[] = rawDays.map((day, dayIndex) => {
        const isFirst = dayIndex === 0;
        const isLast = dayIndex === rawDays.length - 1 && rawDays.length > 1;
        const activities = day.blocks.map(blk => {
            if (langMode === 'en') {
                return formatBlockActivityEn({ ...blk, address: sanitizeAddressText(blk.address, plan.request.destination) }, isFirst, isLast);
            }
            const detail = (blk.dishOrActivity || blk.detail || '').trim();
            const hasDistinctDetail = detail && detail.toLowerCase() !== (blk.place || '').trim().toLowerCase();
            const addr = sanitizeAddressText(blk.address, plan.request.destination);
            const parts = [`${blk.time || ''} · ${blk.place || ''}`.trim()];
            if (hasDistinctDetail) parts.push(`— ${detail}`);
            if (addr) parts.push(`(${addr})`);
            return parts.join(' ').replace(/\s+/g, ' ').trim();
        }).filter(Boolean);
        const fallbackActivity = langMode === 'en'
            ? (isFirst ? 'Arrival, hotel check-in & city orientation' : isLast ? 'Hotel check-out & return departure' : 'City sightseeing & leisure')
            : (day.title || 'City sightseeing & leisure');
        const dayCityText = day.city ? formatConsularCity(day.city, langMode) : destination;
        const matchedHotel = pickedHotels.find(h => h.city && day.city && day.city.toLowerCase().includes(h.city.toLowerCase()));
        const dayHotelText = matchedHotel
            ? `${matchedHotel.name} — ${formatHotelAddress(matchedHotel, langMode, matchedHotel.city || plan.request.destination)}`
            : primaryHotelText;
        return {
            dayNumber: day.day || (dayIndex + 1),
            dateLabel: `Day ${day.day || (dayIndex + 1)} · ${formatConsularDate(day.date)}`,
            city: dayCityText,
            activities: activities.length > 0 ? activities : [fallbackActivity],
            transportation: inferDayTransportation(day, isFirst, isLast, hasFlights),
            accommodation: isLast ? (isBi ? `Return Flight / Bay về (${returnDate})` : `Return Flight / Departure (${returnDate})`) : dayHotelText
        };
    });

    const now = new Date();
    const generatedDate = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;
    return {
        langMode,
        title: 'TRAVEL ITINERARY',
        subtitle: isBi ? 'For Visa Application & Immigration Border Entry · Lịch trình Xin Visa & Xuất Nhập Cảnh' : 'For Visa Application & Immigration Border Entry',
        origin, destination, route: `${origin} → ${destination}`, departDate, returnDate, days, nights, travelersLabel,
        purposeLabel: isBi ? 'Tourism & Sightseeing / Du lịch tham quan' : 'Tourism & Sightseeing',
        generatedDate,
        applicant: { fullName: String(applicant.fullName || '').trim(), passportNumber: String(applicant.passportNumber || '').trim(), contact: String(applicant.contact || '').trim() },
        flights, hotels, itineraryDays,
        declaration: isBi
            ? 'I hereby declare that the travel itinerary above is true and accurate to the best of my knowledge. / Tôi xin cam đoan thông tin lịch trình chuyến đi trên là chính xác.'
            : 'I hereby declare that the travel itinerary above is true and accurate to the best of my knowledge.',
        signatureLabel: isBi ? 'Applicant Signature / Chữ ký đương đơn' : 'Applicant Signature',
        dateSignedLabel: isBi ? 'Date / Ngày ký' : 'Date',
        fileSlug: buildVisaFileSlug(plan)
    };
}
