import type { LangCode } from '../../core';

export type GoogleFlightsCabinCode = 1 | 2 | 3 | 4;
export type GoogleFlightsTripType = 1 | 2;

export interface GoogleFlightsLegInput {
    originIata: string;
    destinationIata: string;
    date?: string;
    maxStops?: number;
    airlines?: string[];
}

export interface GoogleFlightsUrlInput {
    legs: GoogleFlightsLegInput[];
    guests?: number;
    cabin?: string | GoogleFlightsCabinCode;
    tripType?: GoogleFlightsTripType;
    currency?: string;
    lang?: LangCode;
}

export interface AirlineIataInput {
    airlineCode?: string;
    flightNumber?: string;
    airline?: string;
}

export interface HotelStayContext {
    checkInDate?: string;
    checkOutDate?: string;
    nights?: number;
    guests?: number;
}

export interface ResolvedHotelStay {
    checkInDate: string;
    nights: number;
    guests: number;
}

export interface StayRequestLike {
    departDate?: string;
    returnDate?: string;
    adults?: number;
    children?: number;
}

const BASE64URL_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const UINT64_MAX_VARINT: readonly number[] = [0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x01];
const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const IATA_AIRPORT_RE = /^[A-Z]{3}$/;
const IATA_AIRLINE_RE = /^(?=[A-Z0-9]*[A-Z])[A-Z0-9]{2}$/;
const FLIGHT_NUM_PREFIX_RE = /^(?=[A-Z0-9]*[A-Z])([A-Z0-9]{2})\s*\d+/;
const MS_PER_DAY = 86_400_000;
const UTF8_ENCODER = new TextEncoder();

const AIRLINE_NAME_TO_IATA: ReadonlyArray<readonly [RegExp, string]> = [
    [/vietnam\s*airlines/i, 'VN'], [/vietjet/i, 'VJ'], [/bamboo/i, 'QH'], [/vietravel/i, 'VU'],
    [/pacific\s*airlines/i, 'BL'], [/china\s*eastern/i, 'MU'], [/spring\s*airlines/i, '9C'],
    [/juneyao/i, 'HO'], [/air\s*china/i, 'CA'], [/china\s*southern/i, 'CZ'],
    [/cathay/i, 'CX'], [/eva\s*air/i, 'BR'], [/china\s*airlines/i, 'CI'],
    [/singapore\s*airlines/i, 'SQ'], [/xiamen/i, 'MF'], [/shenzhen\s*airlines/i, 'ZH'],
    [/hong\s*kong\s*airlines/i, 'HX'], [/thai\s*airways/i, 'TG'], [/all\s*nippon|\bana\b/i, 'NH'],
    [/japan\s*airlines|\bjal\b/i, 'JL'], [/korean\s*air/i, 'KE'], [/asiana/i, 'OZ'],
    [/airasia/i, 'AK'], [/scoot/i, 'TR'], [/malaysia\s*airlines/i, 'MH'], [/qantas/i, 'QF']
];

const cleanStr = (v?: string): string => (v ?? '').trim();

function pushVarint(out: number[], value: number): void {
    let v = Math.max(0, Math.floor(value));
    while (v >= 0x80) {
        out.push((v & 0x7f) | 0x80);
        v = Math.floor(v / 128);
    }
    out.push(v);
}

function pushTag(out: number[], fieldNumber: number, wireType: 0 | 2): void {
    pushVarint(out, (fieldNumber << 3) | wireType);
}

function pushVarintField(out: number[], fieldNumber: number, value: number): void {
    pushTag(out, fieldNumber, 0);
    pushVarint(out, value);
}

function pushBytesField(out: number[], fieldNumber: number, payload: readonly number[]): void {
    pushTag(out, fieldNumber, 2);
    pushVarint(out, payload.length);
    for (let i = 0; i < payload.length; i++) out.push(payload[i]);
}

function pushStringField(out: number[], fieldNumber: number, text: string): void {
    const encoded = UTF8_ENCODER.encode(text);
    pushTag(out, fieldNumber, 2);
    pushVarint(out, encoded.length);
    for (let i = 0; i < encoded.length; i++) out.push(encoded[i]);
}

export function bytesToBase64Url(bytes: Uint8Array): string {
    let out = '';
    const len = bytes.length;
    for (let i = 0; i < len; i += 3) {
        const b0 = bytes[i];
        const hasB1 = i + 1 < len;
        const hasB2 = i + 2 < len;
        const b1 = hasB1 ? bytes[i + 1] : 0;
        const b2 = hasB2 ? bytes[i + 2] : 0;
        const triple = (b0 << 16) | (b1 << 8) | b2;
        out += BASE64URL_ALPHABET[(triple >> 18) & 0x3f];
        out += BASE64URL_ALPHABET[(triple >> 12) & 0x3f];
        if (hasB1) out += BASE64URL_ALPHABET[(triple >> 6) & 0x3f];
        if (hasB2) out += BASE64URL_ALPHABET[triple & 0x3f];
    }
    return out;
}

export function extractAirlineIataCode(input: AirlineIataInput): string {
    const explicit = cleanStr(input.airlineCode).toUpperCase();
    if (IATA_AIRLINE_RE.test(explicit)) return explicit;

    const numMatch = FLIGHT_NUM_PREFIX_RE.exec(cleanStr(input.flightNumber).toUpperCase());
    if (numMatch) return numMatch[1];

    const name = cleanStr(input.airline);
    for (const [re, code] of AIRLINE_NAME_TO_IATA) {
        if (re.test(name)) return code;
    }
    return '';
}

export function resolveGoogleFlightsCabin(cabin?: string | GoogleFlightsCabinCode): GoogleFlightsCabinCode {
    if (cabin === 1 || cabin === 2 || cabin === 3 || cabin === 4) return cabin;
    const text = cleanStr(cabin);
    if (/first|hạng nhất/i.test(text)) return 4;
    if (/business|thương gia|thương/i.test(text)) return 3;
    if (/premium|phổ thông đặc biệt/i.test(text)) return 2;
    return 1;
}

function encodeAirportSubmessage(iata: string): number[] {
    const out: number[] = [];
    pushVarintField(out, 1, 1);
    pushStringField(out, 2, iata);
    return out;
}

function encodeFlightLegSubmessage(leg: GoogleFlightsLegInput): number[] {
    const out: number[] = [];
    const date = cleanStr(leg.date);
    if (parseIsoDateUtcMs(date) !== null) pushStringField(out, 2, date);
    if (typeof leg.maxStops === 'number' && Number.isFinite(leg.maxStops) && leg.maxStops >= 0) {
        pushVarintField(out, 5, Math.floor(leg.maxStops));
    }
    const seenAirlines = new Set<string>();
    for (const rawCode of leg.airlines || []) {
        const code = cleanStr(rawCode).toUpperCase();
        if (IATA_AIRLINE_RE.test(code) && !seenAirlines.has(code)) {
            seenAirlines.add(code);
            pushStringField(out, 6, code);
        }
    }
    const origin = cleanStr(leg.originIata).toUpperCase();
    if (IATA_AIRPORT_RE.test(origin)) pushBytesField(out, 13, encodeAirportSubmessage(origin));
    const dest = cleanStr(leg.destinationIata).toUpperCase();
    if (IATA_AIRPORT_RE.test(dest)) pushBytesField(out, 14, encodeAirportSubmessage(dest));
    return out;
}

export function buildGoogleFlightsTfsToken(input: GoogleFlightsUrlInput): string {
    const out: number[] = [];
    pushVarintField(out, 1, 28);
    pushVarintField(out, 2, 2);

    const legs = input.legs.filter(l => l && (l.originIata || l.destinationIata));
    for (const leg of legs) pushBytesField(out, 3, encodeFlightLegSubmessage(leg));

    const rawGuests = typeof input.guests === 'number' && Number.isFinite(input.guests) ? Math.round(input.guests) : 1;
    const guests = Math.min(9, Math.max(1, rawGuests));
    for (let i = 0; i < guests; i++) pushVarintField(out, 8, 1);

    pushVarintField(out, 9, resolveGoogleFlightsCabin(input.cabin));

    const flag16: number[] = [];
    pushTag(flag16, 1, 0);
    for (const b of UINT64_MAX_VARINT) flag16.push(b);
    pushBytesField(out, 16, flag16);

    pushVarintField(out, 19, input.tripType ?? (legs.length >= 2 ? 1 : 2));
    return bytesToBase64Url(new Uint8Array(out));
}

export function buildGoogleFlightsUrl(input: GoogleFlightsUrlInput): string {
    const tfs = buildGoogleFlightsTfsToken(input);
    const curr = cleanStr(input.currency).toUpperCase() || 'VND';
    const hl = input.lang === 'en' ? 'en' : (input.lang === 'vi' ? 'vi' : '');
    return `https://www.google.com/travel/flights?tfs=${tfs}&tfu=EgYIABAAGAA&curr=${encodeURIComponent(curr)}${hl ? `&hl=${hl}` : ''}`;
}

export function parseIsoDateUtcMs(isoDate?: string): number | null {
    const m = ISO_DATE_RE.exec(cleanStr(isoDate));
    if (!m) return null;
    const year = Number(m[1]);
    const month = Number(m[2]);
    const day = Number(m[3]);
    const utcMs = Date.UTC(year, month - 1, day);
    const check = new Date(utcMs);
    if (check.getUTCFullYear() !== year || check.getUTCMonth() + 1 !== month || check.getUTCDate() !== day) return null;
    return utcMs;
}

export function computeUtcStayNights(checkInDate?: string, checkOutDate?: string): number | null {
    const inMs = parseIsoDateUtcMs(checkInDate);
    const outMs = parseIsoDateUtcMs(checkOutDate);
    if (inMs === null || outMs === null) return null;
    const diff = Math.round((outMs - inMs) / MS_PER_DAY);
    return diff >= 1 ? diff : null;
}

export function resolveHotelStayParams(stay?: HotelStayContext | null): ResolvedHotelStay | null {
    if (!stay) return null;
    const checkIn = cleanStr(stay.checkInDate);
    if (parseIsoDateUtcMs(checkIn) === null) return null;

    let nights: number | null = null;
    if (cleanStr(stay.checkOutDate)) {
        nights = computeUtcStayNights(checkIn, stay.checkOutDate);
    } else if (typeof stay.nights === 'number' && Number.isFinite(stay.nights)) {
        const rounded = Math.round(stay.nights);
        nights = rounded >= 1 ? rounded : null;
    }
    if (nights === null) return null;

    const rawGuests = typeof stay.guests === 'number' && Number.isFinite(stay.guests) ? Math.round(stay.guests) : 0;
    if (rawGuests < 1) return null;
    return { checkInDate: checkIn, nights, guests: rawGuests };
}

export function buildHotelStayContext(req?: StayRequestLike | null): HotelStayContext | undefined {
    if (!req) return undefined;
    const adults = typeof req.adults === 'number' && Number.isFinite(req.adults) ? req.adults : 0;
    const children = typeof req.children === 'number' && Number.isFinite(req.children) ? req.children : 0;
    return {
        checkInDate: cleanStr(req.departDate),
        checkOutDate: cleanStr(req.returnDate),
        guests: Math.max(1, Math.round(adults + children))
    };
}

export function formatGoogleMapsHotelUrl(
    englishQuery: string,
    lat: number | undefined,
    lng: number | undefined,
    fallbackUrl: string,
    stay?: HotelStayContext | null
): string {
    const cleanQuery = cleanStr(englishQuery);
    const resolved = resolveHotelStayParams(stay);
    if (!cleanQuery || !resolved) return fallbackUrl;

    const hasValidCoords = typeof lat === 'number' && typeof lng === 'number'
        && Number.isFinite(lat) && Number.isFinite(lng)
        && (lat !== 0 || lng !== 0);
    const coordSeg = hasValidCoords ? `/@${lat},${lng},16z` : '';
    return `https://www.google.com/maps/search/${encodeURIComponent(cleanQuery)}${coordSeg}/data=!3m1!4b1!4m8!2m7!5m5!5m4!1s${resolved.checkInDate}!2i${resolved.nights}!4m1!1i${resolved.guests}!6e3!5m1!1e4`;
}
