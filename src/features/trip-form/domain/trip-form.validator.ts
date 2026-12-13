import type { LangCode, TripRequest } from '../../../core';

export interface TripValidationResult {
    valid: boolean;
    errors: string[];
}

export function formatIsoDate(date: Date): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

export function formatDisplayDate(isoDate: string): string {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoDate || '').trim());
    if (!m) return String(isoDate || '').trim();
    return `${m[3]}/${m[2]}/${m[1]}`;
}

export function parseDisplayDate(input: string): string {
    const trimmed = String(input || '').trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
        const dt = new Date(`${trimmed}T00:00:00`);
        return Number.isNaN(dt.getTime()) || formatIsoDate(dt) !== trimmed ? '' : trimmed;
    }
    const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(trimmed);
    if (!m) return '';
    const d = Number(m[1]);
    const mo = Number(m[2]);
    const y = Number(m[3]);
    if (mo < 1 || mo > 12 || d < 1 || d > 31 || y < 2000 || y > 2100) return '';
    const dt = new Date(y, mo - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return '';
    return formatIsoDate(dt);
}

export function addDaysToIso(isoDate: string, daysOffset: number): string {
    const parsed = new Date(`${isoDate}T00:00:00`);
    if (Number.isNaN(parsed.getTime())) return isoDate;
    parsed.setDate(parsed.getDate() + daysOffset);
    return formatIsoDate(parsed);
}

export function calcDaysBetween(departDate: string, returnDate: string): number {
    const start = new Date(`${departDate}T00:00:00`);
    const end = new Date(`${returnDate}T00:00:00`);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 1;
    const diff = Math.round((end.getTime() - start.getTime()) / 86400000);
    return diff >= 0 ? diff + 1 : 0;
}

export function createDefaultTripRequest(lang: LangCode = 'vi'): TripRequest {
    const today = new Date();
    const depart = new Date(today.getTime() + 14 * 86400000);
    const departDate = formatIsoDate(depart);
    const days = 4;
    const returnDate = addDaysToIso(departDate, days - 1);

    return {
        origin: lang === 'en' ? 'Ho Chi Minh City' : 'TP. Hồ Chí Minh',
        destination: lang === 'en' ? 'Da Nang' : 'Đà Nẵng',
        departDate,
        returnDate,
        days,
        adults: 2,
        children: 0,
        flightCabin: lang === 'en' ? 'Economy' : 'Phổ thông',
        flightTime: 'morning',
        directOnly: false,
        flightNotes: '',
        hotelStars: '4★',
        hotelPropertyType: 'any',
        hotelPropertyTypes: [],
        hotelMinRating: '8.5',
        hotelBedType: 'any',
        hotelRooms: 1,
        hotelPerks: ['bidet', 'breakfast', 'free_cancel'],
        hotelArea: '',
        hotelAmenities: '',
        hotelBudget: '',
        tripStyle: 'balanced',
        extraNotes: '',
        notebookNotes: '',
        lang
    };
}

export function validateTripRequest(req: TripRequest): TripValidationResult {
    const errors: string[] = [];
    if (!req.origin.trim()) errors.push('form.errOrigin');
    if (!req.destination.trim()) errors.push('form.errDestination');
    const days = calcDaysBetween(req.departDate, req.returnDate);
    if (!req.departDate || !req.returnDate || days < 1) {
        errors.push('form.errDates');
    }
    return { valid: errors.length === 0, errors };
}

export function buildNotebookLmPrompt(req: TripRequest): string {
    const isVi = req.lang !== 'en';
    const route = `${req.origin} -> ${req.destination}`;
    const dates = `${req.departDate} -> ${req.returnDate} (${req.days} ngày)`;
    const guests = `${req.adults} người lớn, ${req.children} trẻ em`;
    const hotelPref = `${req.hotelStars || '4★'}, khu ${req.hotelArea || 'trung tâm'}, ngân sách ${req.hotelBudget || 'linh hoạt'}`;

    if (!isVi) {
        return [
            `Synthesize a travel dossier in English for ${route}, ${req.departDate} to ${req.returnDate} (${req.days} days, ${req.adults} adults, ${req.children} children).`,
            `Skip flights (handled by Flight API). Cross-check Traveloka, Agoda, Booking.com, Trip.com, Klook, Google Maps/Amap.`,
            `Include: 10-12 ${req.hotelStars || '4★'} hotels (${req.hotelArea || 'central'}, MUST include estimatedNightlyVnd, stars 3★/4★/5★, rating/10, address, bidet note), 20+ local food spots & 20+ attractions (exact address for Google Maps/Amap, openHours, priceVnd, 2-3 signatureItems, day 1..${req.days}), packing, local notes (payment/eSIM/plugs), and Vietnam Embassy/emergency numbers.`,
            `End with ONE compact \`\`\`json\`\`\` block:`,
            '```json',
            `{"hotels":[{"name":"","area":"","address":"","stars":"4★","propertyType":"hotel","rating":"9.4/10","estimatedNightlyVnd":0,"bidetNote":"","reason":""}],"food":[{"name":"","area":"","address":"","openHours":"","priceVnd":0,"priceNote":"","signatureItems":[""],"highlight":"","transportHint":"","day":1}],"attractions":[{"name":"","area":"","address":"","openHours":"","priceVnd":0,"priceNote":"","signatureItems":[""],"highlight":"","transportHint":"","day":1}],"packing":[""],"localNotes":[""],"embassy":{"name":"","address":"","phone":"","hotline":""}}`,
            '```'
        ].join('\n');
    }

    return [
        `Tổng hợp hồ sơ du lịch 100% TIẾNG VIỆT cho ${route}, ${dates}, ${guests} (${hotelPref}).`,
        `Không cần lấy vé máy bay (app tự lấy từ API). Đối chiếu nhiều nguồn (Traveloka, Agoda, Booking.com, Trip.com, Klook, Google Maps/Amap):`,
        `1. 10-12 khách sạn/căn hộ (BẮT BUỘC ghi estimatedNightlyVnd, hạng sao 3★/4★/5★, điểm/10, khu vực, địa chỉ, vòi xịt).`,
        `2. 20+ quán ăn bản địa & 20+ điểm vui chơi (địa chỉ chính xác tìm Google Maps/Amap, giờ mở cửa, giá VND, 2-3 món/điểm signature, ngày 1..${req.days}).`,
        `3. Trang phục theo thời tiết, lưu ý địa phương (Alipay/WeChat/thẻ, eSIM/VPN, ổ cắm) & ĐSQ/Lãnh sự quán VN + số khẩn cấp.`,
        `Cuối bài BẮT BUỘC kèm duy nhất 1 khối \`\`\`json\`\`\` cho Agent đọc:`,
        '```json',
        `{"hotels":[{"name":"","area":"","address":"","stars":"4★","propertyType":"hotel","rating":"9.4/10","estimatedNightlyVnd":0,"bidetNote":"","reason":""}],"food":[{"name":"","area":"","address":"","openHours":"","priceVnd":0,"priceNote":"","signatureItems":[""],"highlight":"","transportHint":"","day":1}],"attractions":[{"name":"","area":"","address":"","openHours":"","priceVnd":0,"priceNote":"","signatureItems":[""],"highlight":"","transportHint":"","day":1}],"packing":[""],"localNotes":[""],"embassy":{"name":"","address":"","phone":"","hotline":""}}`,
        '```'
    ].join('\n');
}
