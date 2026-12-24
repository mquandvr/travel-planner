import {
    SAFE_URL_RE, asObject, cleanText, makeFallbackId,
    parseOptionalCoord, toBilingualList, toBilingualText, toPositiveNumber
} from './notebook-json-coerce.helper';
import type {
    NotebookFlightRecord, NotebookSeatOption, NotebookStationDetail, NotebookTimeSlot
} from './notebook-schema.types';

const VALID_TIME_SLOTS = new Set<NotebookTimeSlot>(['morning', 'afternoon', 'evening', 'night']);

function parseStationField(
    rawStation: unknown,
    fallbackLat: unknown,
    fallbackLng: unknown
): { label?: string; detail?: NotebookStationDetail; lat?: number; lng?: number } {
    const isNullIsland = (lat?: number, lng?: number) =>
        lat !== undefined && lng !== undefined && Math.abs(lat) <= 0.001 && Math.abs(lng) <= 0.001;
    const obj = asObject(rawStation);
    if (obj) {
        const name = toBilingualText(obj.name);
        let stationLat = parseOptionalCoord(obj.stationLat ?? obj.lat ?? fallbackLat, -90, 90);
        let stationLng = parseOptionalCoord(obj.stationLng ?? obj.lng ?? obj.lon ?? fallbackLng, -180, 180);
        if (isNullIsland(stationLat, stationLng)) { stationLat = undefined; stationLng = undefined; }
        const address = obj.address ? toBilingualText(obj.address) : undefined;
        const stationCode = cleanText(obj.stationCode ?? obj.code) || undefined;
        const label = name.vi || name.en || stationCode || undefined;
        return {
            label,
            detail: { stationCode, name: name.vi || name.en ? name : undefined, address, stationLat, stationLng },
            lat: stationLat,
            lng: stationLng
        };
    }
    const label = cleanText(rawStation) || undefined;
    let lat = parseOptionalCoord(fallbackLat, -90, 90);
    let lng = parseOptionalCoord(fallbackLng, -180, 180);
    if (isNullIsland(lat, lng)) { lat = undefined; lng = undefined; }
    return {
        label,
        detail: label || lat !== undefined || lng !== undefined ? { name: label ? { vi: label, en: label } : undefined, stationLat: lat, stationLng: lng } : undefined,
        lat,
        lng
    };
}

function parseSeatOptions(rawOptions: unknown): NotebookSeatOption[] | undefined {
    if (!Array.isArray(rawOptions)) return undefined;
    const out: NotebookSeatOption[] = [];
    for (const item of rawOptions) {
        const obj = asObject(item);
        if (!obj) continue;
        const seatClass = cleanText(obj.seatClass ?? obj.class);
        if (!seatClass) continue;
        out.push({
            seatClass,
            label: obj.label ? toBilingualText(obj.label) : undefined,
            estimatedPriceVnd: toPositiveNumber(obj.estimatedPriceVnd ?? obj.priceVnd, 0)
        });
    }
    return out.length > 0 ? out : undefined;
}

export function sanitizeTransportRecord(
    rawVal: unknown,
    idx: number,
    defaultLeg: 'outbound' | 'return',
    defaultMode: 'flight' | 'train' = 'flight'
): NotebookFlightRecord | null {
    const raw = asObject(rawVal);
    if (!raw) return null;
    const rawMode = cleanText(raw.mode).toLowerCase();
    const trainCode = cleanText(raw.trainCode);
    const rawTrainType = cleanText(raw.trainType).toLowerCase();
    const depStation = parseStationField(raw.departureStation, raw.departureStationLat, raw.departureStationLng);
    const arrStation = parseStationField(raw.arrivalStation, raw.stationLat ?? raw.lat, raw.stationLng ?? raw.lng ?? raw.lon);

    const isTrain = rawMode === 'train'
        || defaultMode === 'train'
        || Boolean(trainCode)
        || rawTrainType === 'high-speed'
        || rawTrainType === 'regular'
        || Boolean(depStation.label || arrStation.label);
    const mode: 'flight' | 'train' = isTrain ? 'train' : 'flight';
    const operator = raw.operator ? toBilingualText(raw.operator) : undefined;
    const airline = cleanText(raw.airline) || operator?.vi || operator?.en || (isTrain ? 'VNR' : '');
    const departureTime = cleanText(raw.departureTime);
    const flightNumber = cleanText(raw.flightNumber) || trainCode;
    if (!airline || (!departureTime && !flightNumber)) return null;

    const leg = raw.leg === 'return' ? 'return' : (raw.leg === 'outbound' ? 'outbound' : defaultLeg);
    const bookingRaw = cleanText(raw.bookingUrl);
    const trainType = isTrain
        ? (rawTrainType === 'high-speed' || rawTrainType === 'hsr' ? 'high-speed' : 'regular')
        : undefined;
    const maxSpeedRaw = toPositiveNumber(raw.maxSpeedKmh, 0);
    const maxSpeedKmh = maxSpeedRaw > 0 ? Math.min(600, maxSpeedRaw) : undefined;
    const durationMinRaw = toPositiveNumber(raw.durationMin, 0);
    const durationMin = durationMinRaw > 0 ? durationMinRaw : undefined;
    const rawTimeSlot = cleanText(raw.timeSlot).toLowerCase();
    const timeSlot = VALID_TIME_SLOTS.has(rawTimeSlot as NotebookTimeSlot) ? (rawTimeSlot as NotebookTimeSlot) : undefined;
    const seatClass = cleanText(raw.seatClass) || undefined;
    const seatOptions = parseSeatOptions(raw.seatOptions);
    const amenitiesParsed = raw.amenities ? toBilingualList(raw.amenities) : undefined;
    const amenities = amenitiesParsed && (amenitiesParsed.vi?.length || amenitiesParsed.en?.length) ? amenitiesParsed : undefined;
    const defaultRoute = depStation.label && arrStation.label ? `${depStation.label} → ${arrStation.label}` : '';
    const prefix = isTrain ? `nb-tr-${leg === 'return' ? 'ret' : 'out'}` : `nb-fl-${leg === 'return' ? 'ret' : 'out'}`;
    const isCombinedLeg = typeof raw.isCombinedLeg === 'boolean' ? raw.isCombinedLeg : undefined;
    const combinedTransferNote = raw.combinedTransferNote ? toBilingualText(raw.combinedTransferNote) : undefined;

    return {
        id: cleanText(raw.id) || makeFallbackId(prefix, `${airline}-${flightNumber || departureTime}`, idx),
        mode,
        leg,
        airline,
        flightNumber: flightNumber || undefined,
        aircraft: cleanText(raw.aircraft) || undefined,
        trainType,
        trainCode: isTrain ? (trainCode || flightNumber || undefined) : undefined,
        operator,
        departureStation: depStation.label,
        arrivalStation: arrStation.label,
        departureStationDetail: depStation.detail,
        arrivalStationDetail: arrStation.detail,
        departureStationLat: depStation.lat,
        departureStationLng: depStation.lng,
        stationLat: arrStation.lat,
        stationLng: arrStation.lng,
        seatClass,
        seatOptions,
        maxSpeedKmh,
        durationMin,
        timeSlot,
        isCombinedLeg,
        combinedTransferNote,
        amenities,
        route: cleanText(raw.route) || defaultRoute,
        departureTime: departureTime || '08:00',
        arrivalTime: cleanText(raw.arrivalTime) || '',
        duration: cleanText(raw.duration) || '',
        stops: toBilingualText(raw.stops, isTrain ? 'Chạy thẳng' : 'Bay thẳng'),
        cabin: toBilingualText(raw.cabin ?? seatClass, isTrain ? 'soft_seat' : 'Economy'),
        estimatedPriceVnd: toPositiveNumber(raw.estimatedPriceVnd ?? raw.priceVnd, 0),
        badge: raw.badge ? toBilingualText(raw.badge) : undefined,
        reason: raw.reason ? toBilingualText(raw.reason) : undefined,
        bookingUrl: bookingRaw && SAFE_URL_RE.test(bookingRaw) ? bookingRaw : undefined,
        verifiedSource: cleanText(raw.verifiedSource) || undefined
    };
}
