import type {
    BookedCostCurrency,
    BookedCostItem,
    BookedCostStatus,
    ChecklistItem,
    PackingItem,
    TripExchangeRates,
    TripPlace
} from '../../../core';
import { resolveSpreadsheetPlaceCoords } from './spreadsheet-coords.helper';

type BookedCoverCategory = NonNullable<BookedCostItem['coversCategories']>[number];

export function parseVndAmountFromText(raw: string): number {
    const s = String(raw || '').trim();
    if (!s || /miễn phí|mien phi|free|chưa gồm|chua gom|đã gồm|da gom/i.test(s)) return 0;
    const nums: number[] = [];
    const re = /([\d.,]+)\s*(tr|triệu|trieu|k|nghìn|nghin)?/gi;
    let m: RegExpExecArray | null;
    while ((m = re.exec(s)) !== null) {
        const token = m[1];
        const unit = (m[2] || '').toLowerCase();
        if (!/\d/.test(token)) continue;
        let val = 0;
        if (unit === 'tr' || unit === 'triệu' || unit === 'trieu') {
            val = Number(token.replace(',', '.')) * 1_000_000;
        } else if (unit === 'k' || unit === 'nghìn' || unit === 'nghin') {
            val = Number(token.replace(',', '.')) * 1_000;
        } else {
            const digitsOnly = token.replace(/[.,](?=\d{3}(?:\D|$))/g, '').replace(',', '.');
            val = Number(digitsOnly);
        }
        if (Number.isFinite(val) && val >= 1000) nums.push(val);
    }
    if (nums.length === 0) return 0;
    const avg = nums.reduce((a, b) => a + b, 0) / nums.length;
    return Math.round(avg);
}

function detectBookedStatus(raw: string): BookedCostStatus {
    const s = raw.toLowerCase();
    if (/đã thanh toán|da thanh toan|paid|xuất hóa đơn|xuat hoa don/.test(s)) return 'paid';
    if (/chờ|cho|yêu cầu|yeu cau|pending|requested/.test(s)) return 'pending';
    return 'booked';
}

function detectBookedCategories(label: string): BookedCoverCategory[] {
    const s = label.toLowerCase();
    const cats: BookedCoverCategory[] = [];
    if (/máy bay|may bay|flight|vé bay|ve bay/.test(s)) cats.push('flight');
    if (/khách sạn|khach san|ks\b|hotel|đêm|dem/.test(s)) cats.push('hotel');
    if (/tàu|tau|hsr|train|rail/.test(s)) cats.push('train');
    if (/bảo hiểm|bao hiem|insurance|xcover|pvi/.test(s)) cats.push('insurance');
    if (/vé tham quan|disney|ticket/.test(s)) cats.push('ticket');
    return cats;
}

export interface ParsedBudgetSheetResult {
    exchangeRates: TripExchangeRates;
    bookedCosts: BookedCostItem[];
    unbookedHotelTotalVnd: number;
    unbookedHotelNote: string;
}

export function parseBudgetSheetRows(rows: string[][]): ParsedBudgetSheetResult {
    const rates: Record<string, number> = Object.fromEntries([['CNY', 3871.56], ['USD', 25971]]);
    const bookedCosts: BookedCostItem[] = [];
    let unbookedHotelTotalVnd = 0;
    let unbookedHotelNote = '';
    let isInPartA = false;
    let isInPartB = false;

    for (const row of rows) {
        const line = row.join(' ');
        if (/1\s*cny/i.test(line)) {
            const cnyIdx = row.findIndex(c => /1\s*cny/i.test(c));
            const rawVal = row[cnyIdx + 1] || '';
            const num = Number(rawVal.replace(/[^\d.,]/g, '').replace(/,(?=\d{3})/, '').replace(',', '.'));
            if (Number.isFinite(num) && num > 100) rates['CNY'] = num;
        }
        if (/1\s*usd/i.test(line)) {
            const usdIdx = row.findIndex(c => /1\s*usd/i.test(c));
            const rawVal = row[usdIdx + 1] || '';
            const num = Number(rawVal.replace(/[^\d.,]/g, '').replace(/,(?=\d{3})/, '').replace(',', '.'));
            if (Number.isFinite(num) && num > 1000) rates['USD'] = num;
        }
        if (/^a\.\s*(?:chi phí|booked)|phần a|part a|đã đặt\s*\/\s*đã thanh toán/i.test(row[0] || '')) {
            isInPartA = true;
            isInPartB = false;
            continue;
        }
        if (/^b\.\s*chi phí|phần b|part b|dự trù còn lại|estimated remaining/i.test(row[0] || '')) {
            isInPartA = false;
            isInPartB = true;
            continue;
        }
        const label = String(row[0] || '').trim();
        if (!label || /^hạng mục|^item|^tổng\s|^total\s|^tỷ giá|^exchange/i.test(label)) continue;

        if (isInPartA) {
            const statusText = row[1] || '';
            const rawAmt = parseVndAmountFromText(row[2] || row[1] || '');
            if (rawAmt <= 0) continue;
            const note = row[5] || row[4] || '';
            const usdMatch = /us\$\s*([\d.,]+)\s*[×x*]\s*(\d+)/i.exec(note);
            let currency: BookedCostCurrency = 'VND';
            let amount = rawAmt;
            if (usdMatch) {
                const unitUsd = Number(usdMatch[1].replace(',', '.'));
                const mult = Number(usdMatch[2]) || 1;
                if (Number.isFinite(unitUsd) && unitUsd > 0) {
                    currency = 'USD';
                    amount = Math.round(unitUsd * mult * 100) / 100;
                }
            }
            bookedCosts.push({
                id: `bk-imp-${bookedCosts.length + 1}`,
                label,
                status: detectBookedStatus(statusText),
                amount,
                currency,
                sourceNote: row[4] || undefined,
                ticketNote: row[6] || row[5] || undefined,
                coversCategories: detectBookedCategories(label)
            });
        } else if (isInPartB && /khách sạn|khach san|hotel/i.test(label)) {
            const avgVal = parseVndAmountFromText(row[3] || row[2] || row[1] || '');
            if (avgVal > 0) {
                unbookedHotelTotalVnd = avgVal;
                unbookedHotelNote = label;
            }
        }
    }

    return {
        exchangeRates: { base: 'VND', updatedAt: new Date().toISOString(), rates },
        bookedCosts,
        unbookedHotelTotalVnd,
        unbookedHotelNote
    };
}

export function parseChecklistSheetRows(rows: string[][]): ChecklistItem[] {
    const out: ChecklistItem[] = [];
    for (const row of rows) {
        const col0 = String(row[0] || '').trim();
        const col1 = String(row[1] || '').trim();
        const col2 = String(row[2] || '').trim();
        if (!col1 || /^hạng mục|^item|^mốc thời gian|^timeline|checklist|kỳ nghỉ lễ/i.test(col0) || /^hạng mục|^item/i.test(col1)) continue;
        const text = col2 ? `${col1}: ${col2}` : col1;
        const dueMatch = /(?:trước|t-|before)\s*(\d+)/i.exec(col0);
        const dueOffsetDays = dueMatch ? Number(dueMatch[1]) : (/ngay bây giờ|now/i.test(col0) ? 30 : (/tại chỗ|ngày\s*\d/i.test(col0) ? 0 : undefined));
        const priRaw = String(row[3] || '').toLowerCase();
        const priority: ChecklistItem['priority'] = /rất cao|bắt buộc|critical|must/i.test(priRaw)
            ? 'critical'
            : /cao|high|quan trọng/i.test(priRaw) ? 'high' : 'tip';
        const stRaw = String(row[5] || '').toLowerCase();
        const isDone = /xong|done|hoàn tất|đã đặt|completed/i.test(stRaw) && !/chưa|chờ|pending/i.test(stRaw);
        out.push({
            id: `ck-imp-${out.length + 1}`,
            text,
            done: isDone,
            priority,
            ...(dueOffsetDays !== undefined ? { dueOffsetDays } : {}),
            ...(row[4] ? { channel: row[4] } : {}),
            status: isDone ? 'done' : (/chờ|pending/i.test(stRaw) ? 'pending' : 'todo')
        });
    }
    return out;
}

function mapPackingGroup(raw: string): PackingItem['group'] {
    const s = raw.toLowerCase();
    if (/trang phục|áo|quần|giày|phụ kiện|cloth|wear|shoe/i.test(s)) return 'clothing';
    if (/vệ sinh|chăm sóc da|toilet|skin/i.test(s)) return 'toiletries';
    if (/điện tử|sạc|ổ cắm|electron|power|plug/i.test(s)) return 'electronics';
    if (/giấy tờ|hộ chiếu|thanh toán|doc|passport/i.test(s)) return 'documents';
    return 'essentials';
}

export function parsePackingSheetRows(rows: string[][]): PackingItem[] {
    const out: PackingItem[] = [];
    for (const row of rows) {
        const groupRaw = String(row[0] || '').trim();
        const label = String(row[1] || '').trim();
        if (!label || /^nhóm đồ|^group|^vật dụng|^item|gợi ý trang phục|hạn mức/i.test(groupRaw) || /^vật dụng|^item/i.test(label)) continue;
        const qty = String(row[2] || '').trim() || '1';
        const level = String(row[3] || '').toLowerCase();
        const note = String(row[4] || '').trim();
        const luggageZone: PackingItem['luggageZone'] = /xách tay|carry-?on|cấm ký gửi/i.test(note)
            ? 'carry_on'
            : /ký gửi|checked/i.test(note) ? 'checked' : 'either';
        const essential: PackingItem['essential'] = /bắt buộc|required|must|critical/i.test(level)
            ? 'required'
            : /mẹo|tip/i.test(level) ? 'tip' : 'recommended';
        out.push({
            id: `pk-imp-${out.length + 1}`,
            group: mapPackingGroup(groupRaw),
            label,
            qty,
            essential,
            note: note || undefined,
            luggageZone,
            packed: false
        });
    }
    return out;
}

export function parseDiningSheetRows(rows: string[][], startSeed = 100): TripPlace[] {
    const out: TripPlace[] = [];
    let seed = startSeed;
    for (const row of rows) {
        const area = String(row[0] || '').trim();
        const name = String(row[1] || '').trim();
        if (!name || /^#|^tên quán|^restaurant|^khu vực|^area|gợi ý đặc sản|tự động quy đổi/i.test(area) || /^tên quán|^restaurant/i.test(name)) continue;
        const localName = String(row[2] || '').trim();
        const lines = String(row[3] || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
        const addressLocal = lines.find(l => /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(l)) || '';
        const addressEn = lines.find(l => l !== addressLocal) || lines[0] || '';
        const sigs = String(row[4] || '').split(/[,;]/).map(s => s.trim()).filter(Boolean);
        const openHours = String(row[5] || '').trim();
        const priceVnd = parseVndAmountFromText(row[6] || '');
        const tip = String(row[7] || '').trim();
        const coords = resolveSpreadsheetPlaceCoords(`${name} ${localName}`, area, ++seed, area);
        const cleanName = name.replace(/\r?\n/g, ' ');
        out.push({
            id: `imp-dine-${out.length + 1}`,
            name: cleanName, localName: localName || undefined, city: coords.city, category: 'food',
            address: addressEn || `${cleanName}, ${coords.city}`, addressEn: addressEn || `${cleanName}, ${coords.city}`,
            addressLocal: addressLocal || undefined, area: area.replace(/\r?\n/g, ' '),
            lat: coords.lat, lng: coords.lng, priceVnd, priceNote: row[6] || '',
            highlight: sigs[0] || tip || cleanName, signatureItems: sigs.length > 0 ? sigs : undefined,
            openHours: openHours || undefined, crowdTips: tip || undefined, transportHint: '',
            durationMin: 60, recommendedPeriod: 'lunch', selected: false, day: 1, days: []
        });
    }
    return out;
}
