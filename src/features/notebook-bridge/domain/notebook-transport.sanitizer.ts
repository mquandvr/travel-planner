import type { BilingualMap } from '../../../core';
import type { NotebookFlightRecord } from './notebook-schema.types';

const SAFE_URL_RE = /^https?:\/\/[^\s"'<>]+$/i;
type RawObject = Record<string, unknown>;

function asObj(val: unknown): RawObject | null {
    return val && typeof val === 'object' && !Array.isArray(val) ? (val as RawObject) : null;
}

function cleanText(val: unknown): string {
    return typeof val === 'string' ? val.trim() : (typeof val === 'number' && Number.isFinite(val) ? String(val) : '');
}

function toBilingualText(val: unknown, fallback = ''): BilingualMap<string> {
    const obj = asObj(val);
    if (obj) {
        const vi = cleanText(obj.vi) || cleanText(obj.en) || fallback;
        const en = cleanText(obj.en) || cleanText(obj.vi) || fallback;
        return { vi, en };
    }
    const text = cleanText(val) || fallback;
    return { vi: text, en: text };
}

function toBilingualList(val: unknown): BilingualMap<string[]> | undefined {
    if (!val) return undefined;
    const toStrings = (arr: unknown): string[] => Array.isArray(arr) ? arr.map(cleanText).filter(Boolean) : [];
    const obj = asObj(val);
    if (obj) {
        const vi = toStrings(obj.vi);
        const en = toStrings(obj.en);
        return { vi: vi.length ? vi : en, en: en.length ? en : vi };
    }
    const list = toStrings(val);
    return list.length > 0 ? { vi: list, en: list } : undefined;
}

function toPositiveNumber(val: unknown, fallback = 0): number {
    if (typeof val === 'number' && Number.isFinite(val)) return Math.max(0, Math.round(val));
    if (typeof val === 'string') {
        const parsed = Number(val.replace(/[^\d.-]/g, ''));
        if (Number.isFinite(parsed)) return Math.max(0, Math.round(parsed));
    }
    return fallback;
}

function parseOptionalCoord(val: unknown, min: number, max: number): number | undefined {
    if (val === undefined || val === null || val === '') return undefined;
    const n = Number(val);
    return Number.isFinite(n) && n >= min && n <= max ? n : undefined;
}

function makeFallbackId(prefix: string, seed: string, idx: number): string {
    const slug = seed.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 28) || 'item';
    return `${prefix}-${slug}-${idx + 1}`;
}

export function sanitizeTransportRecord(
    rawVal: unknown,
    idx: number,
    defaultLeg: 'outbound' | 'return',
    defaultMode: 'flight' | 'train' = 'flight'
): NotebookFlightRecord | null {
    const raw = asObj(rawVal);
    if (!raw) return null;
    const rawMode = cleanText(raw.mode).toLowerCase();
    const trainCode = cleanText(raw.trainCode);
    const rawTrainType = cleanText(raw.trainType).toLowerCase();
    const departureStation = cleanText(raw.departureStation);
    const arrivalStation = cleanText(raw.arrivalStation);
    const isTrain = rawMode === 'train'
        || defaultMode === 'train'
        || Boolean(trainCode)
        || rawTrainType === 'high-speed'
        || rawTrainType === 'regular'
        || Boolean(departureStation || arrivalStation);
    const mode: 'flight' | 'train' = isTrain ? 'train' : 'flight';
    const airline = cleanText(raw.airline ?? raw.operator) || (isTrain ? 'VNR' : '');
    const departureTime = cleanText(raw.departureTime);
    const flightNumber = cleanText(raw.flightNumber) || trainCode;
    if (!airline || (!departureTime && !flightNumber)) return null;

    const leg = raw.leg === 'return' ? 'return' : (raw.leg === 'outbound' ? 'outbound' : defaultLeg);
    const bookingRaw = cleanText(raw.bookingUrl);
    const trainType = isTrain
        ? (rawTrainType === 'high-speed' || rawTrainType === 'hsr' ? 'high-speed' : 'regular')
        : undefined;
    const stationLat = parseOptionalCoord(raw.stationLat ?? raw.lat, -90, 90);
    const stationLng = parseOptionalCoord(raw.stationLng ?? raw.lng ?? raw.lon, -180, 180);
    const departureStationLat = parseOptionalCoord(raw.departureStationLat, -90, 90);
    const departureStationLng = parseOptionalCoord(raw.departureStationLng, -180, 180);
    const maxSpeedRaw = toPositiveNumber(raw.maxSpeedKmh, 0);
    const maxSpeedKmh = maxSpeedRaw > 0 ? Math.min(600, maxSpeedRaw) : undefined;
    const seatClass = cleanText(raw.seatClass) || undefined;
    const defaultRoute = departureStation && arrivalStation ? `${departureStation} → ${arrivalStation}` : '';
    const prefix = isTrain ? `nb-tr-${leg === 'return' ? 'ret' : 'out'}` : `nb-fl-${leg === 'return' ? 'ret' : 'out'}`;

    return {
        id: cleanText(raw.id) || makeFallbackId(prefix, `${airline}-${flightNumber || departureTime}`, idx),
        mode,
        leg,
        airline,
        flightNumber: flightNumber || undefined,
        aircraft: cleanText(raw.aircraft) || undefined,
        trainType,
        trainCode: isTrain ? (trainCode || flightNumber || undefined) : undefined,
        departureStation: departureStation || undefined,
        arrivalStation: arrivalStation || undefined,
        departureStationLat,
        departureStationLng,
        stationLat,
        stationLng,
        seatClass,
        maxSpeedKmh,
        amenities: toBilingualList(raw.amenities),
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
