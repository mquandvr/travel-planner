import type { LangCode } from '../../../core';

export interface LunarDateInfo {
    lunarYear: number;
    lunarMonth: number;
    lunarDay: number;
    isLeapMonth: boolean;
    labelVi: string;
    labelEn: string;
    isTetPeak: boolean;
    holidayTag?: 'tet' | 'golden_week_may' | 'golden_week_oct';
}

export interface HolidayPeakAdvisory {
    isPeak: boolean;
    tag: 'tet' | 'golden_week_may' | 'golden_week_oct' | null;
    badgeVi: string;
    badgeEn: string;
    tipsVi: string[];
    tipsEn: string[];
}

interface LunarYearSeed {
    year: number;
    tetIso: string;
    leapMonth: number;
    monthDays: number[];
}

// Accurate East Asian Lunar New Year & month lengths (2024–2032)
const LUNAR_YEAR_SEEDS: readonly LunarYearSeed[] = [
    { year: 2024, tetIso: '2024-02-10', leapMonth: 0, monthDays: [29, 30, 29, 29, 30, 29, 30, 30, 29, 30, 30, 29] },
    { year: 2025, tetIso: '2025-01-29', leapMonth: 6, monthDays: [30, 29, 30, 29, 29, 30, 29, 30, 29, 30, 30, 30, 29] },
    { year: 2026, tetIso: '2026-02-17', leapMonth: 0, monthDays: [30, 29, 30, 29, 29, 30, 29, 29, 30, 30, 30, 29] },
    { year: 2027, tetIso: '2027-02-06', leapMonth: 0, monthDays: [30, 30, 29, 30, 29, 29, 30, 29, 29, 30, 30, 29] },
    { year: 2028, tetIso: '2028-01-26', leapMonth: 5, monthDays: [30, 30, 29, 30, 29, 30, 29, 30, 29, 29, 30, 30, 29] },
    { year: 2029, tetIso: '2029-02-13', leapMonth: 0, monthDays: [30, 29, 30, 30, 29, 30, 29, 30, 29, 30, 29, 30] },
    { year: 2030, tetIso: '2030-02-03', leapMonth: 0, monthDays: [29, 30, 29, 30, 29, 30, 30, 29, 30, 29, 30, 29] },
    { year: 2031, tetIso: '2031-01-23', leapMonth: 3, monthDays: [30, 29, 30, 29, 30, 29, 30, 30, 29, 30, 29, 30, 29] },
    { year: 2032, tetIso: '2032-02-11', leapMonth: 0, monthDays: [30, 29, 29, 30, 29, 29, 30, 30, 29, 30, 30, 29] }
];

function parseUtcDayMs(isoDate: string): number {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoDate || '').trim());
    if (!m) return NaN;
    return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

export function solarToLunar(isoDate: string): LunarDateInfo | null {
    const targetMs = parseUtcDayMs(isoDate);
    if (!Number.isFinite(targetMs)) return null;

    let chosen: LunarYearSeed | null = null;
    for (const seed of LUNAR_YEAR_SEEDS) {
        const startMs = parseUtcDayMs(seed.tetIso);
        if (targetMs >= startMs) chosen = seed;
    }
    if (!chosen) return null;

    let offsetDays = Math.floor((targetMs - parseUtcDayMs(chosen.tetIso)) / 86400000);
    let lunarMonth = 1;
    let isLeapMonth = false;
    let isFound = false;

    for (let idx = 0; idx < chosen.monthDays.length; idx++) {
        const len = chosen.monthDays[idx];
        const isCurrentLeap = chosen.leapMonth > 0 && idx === chosen.leapMonth;
        if (offsetDays < len) {
            isLeapMonth = isCurrentLeap;
            isFound = true;
            break;
        }
        offsetDays -= len;
        if (!isCurrentLeap) lunarMonth += 1;
    }
    if (!isFound) return null;

    const lunarDay = offsetDays + 1;
    const isEve = lunarMonth === 12 && lunarDay >= 29;
    const isTetPeak = (lunarMonth === 1 && lunarDay <= 10) || isEve;

    const solarMonth = Number(isoDate.slice(5, 7));
    const solarDay = Number(isoDate.slice(8, 10));
    const holidayTag: LunarDateInfo['holidayTag'] = isTetPeak
        ? 'tet'
        : (solarMonth === 5 && solarDay >= 1 && solarDay <= 5)
            ? 'golden_week_may'
            : (solarMonth === 10 && solarDay >= 1 && solarDay <= 7)
                ? 'golden_week_oct'
                : undefined;

    let labelVi: string;
    let labelEn: string;
    if (lunarMonth === 1 && lunarDay <= 10) {
        labelVi = `Mùng ${lunarDay} Tết`;
        labelEn = `Lunar Day ${lunarDay} (Tet)`;
    } else if (isEve) {
        labelVi = lunarDay === 30 ? 'Giao thừa (30 Tết)' : '29 Tết';
        labelEn = 'Lunar New Year Eve';
    } else {
        const leapVi = isLeapMonth ? ' nhuận' : '';
        const leapEn = isLeapMonth ? ' (Leap)' : '';
        labelVi = `${lunarDay}/${lunarMonth}${leapVi} ÂL`;
        labelEn = `Lunar ${lunarMonth}/${lunarDay}${leapEn}`;
    }

    return {
        lunarYear: chosen.year,
        lunarMonth,
        lunarDay,
        isLeapMonth,
        labelVi,
        labelEn,
        isTetPeak,
        ...(holidayTag ? { holidayTag } : {})
    };
}

export function formatLunarDayBadge(isoDate: string, lang: LangCode): string {
    const info = solarToLunar(isoDate);
    if (!info) return '';
    return lang === 'en' ? info.labelEn : info.labelVi;
}

function isChinaRoute(destination: string): boolean {
    const norm = String(destination || '').toLowerCase();
    return /(shanghai|thượng hải|thuong hai|suzhou|tô châu|to chau|hangzhou|hàng châu|hang chau|beijing|bắc kinh|guangzhou|quảng châu|shenzhen|thâm quyến|chengdu|thành đô|chongqing|trùng khánh|nanjing|nam kinh|xi'an|tây an|china|trung quốc)/.test(norm);
}

export function detectHolidayPeakAdvisory(
    departDate: string,
    returnDate: string,
    destination: string,
    lang: LangCode
): HolidayPeakAdvisory {
    const startMs = parseUtcDayMs(departDate);
    const endMs = parseUtcDayMs(returnDate);
    const empty: HolidayPeakAdvisory = { isPeak: false, tag: null, badgeVi: '', badgeEn: '', tipsVi: [], tipsEn: [] };
    if (!Number.isFinite(startMs)) return empty;
    const totalDays = Number.isFinite(endMs) && endMs >= startMs
        ? Math.min(21, Math.floor((endMs - startMs) / 86400000) + 1)
        : 1;

    let detectedTag: HolidayPeakAdvisory['tag'] = null;
    for (let i = 0; i < totalDays; i++) {
        const iso = new Date(startMs + i * 86400000).toISOString().slice(0, 10);
        const lunar = solarToLunar(iso);
        if (lunar?.holidayTag) {
            detectedTag = lunar.holidayTag;
            break;
        }
    }
    if (!detectedTag) return empty;

    const isCn = isChinaRoute(destination);
    if (detectedTag === 'tet') {
        const tipsVi = isCn
            ? [
                'Cao điểm Tết Nguyên Đán: chốt sớm khách sạn, vé tàu cao tốc (mở trước 15 ngày) và vé tham quan thực danh bằng hộ chiếu trước 7 ngày.',
                'Né đoàn tour: đi vườn cổ / điểm lớn vào khung chiều (14:30–16:30) hoặc chọn suất pháo hoa thứ 2 lúc 21:15 nếu đi Disneyland.'
            ]
            : [
                'Cao điểm Tết Nguyên Đán: giá vé & phòng tăng cao, nên đặt trước tối thiểu 2–4 tuần.',
                'Ưu tiên đi sớm hoặc lệch khung giờ trưa/chiều muộn để tránh kẹt đoàn tour.'
            ];
        const tipsEn = isCn
            ? [
                'Lunar New Year peak: book hotels early, confirm China HSR tickets (released 15 days prior), and reserve passport-bound attraction slots 7 days ahead.',
                'Beat tour groups: visit heritage gardens mid-afternoon (14:30–16:30) or pick the 2nd 21:15 fireworks show at Disneyland.'
            ]
            : [
                'Lunar New Year peak: book transport and hotels 2–4 weeks ahead.',
                'Visit top sights early morning or late afternoon to skip tour-bus queues.'
            ];
        return {
            isPeak: true,
            tag: 'tet',
            badgeVi: lang === 'en' ? 'Lunar New Year Peak' : 'Cao điểm Tết Nguyên Đán',
            badgeEn: 'Lunar New Year Peak',
            tipsVi,
            tipsEn
        };
    }

    const isMay = detectedTag === 'golden_week_may';
    return {
        isPeak: true,
        tag: detectedTag,
        badgeVi: isMay ? 'Tuần lễ Vàng 1/5' : 'Tuần lễ Vàng Quốc khánh 1/10',
        badgeEn: isMay ? 'Labor Day Golden Week' : 'October Golden Week',
        tipsVi: [
            'Kỳ nghỉ lễ lớn đông khách nội địa: đặt trước vé tàu/vé tham quan thực danh tối thiểu 7–15 ngày.',
            'Tránh khung giờ 10:00–13:00 tại điểm nóng; luôn kiểm tra giờ nhận khách cuối (Last Entry).'
        ],
        tipsEn: [
            'Major Golden Week domestic peak: reserve rail and real-name attraction slots 7–15 days ahead.',
            'Avoid 10:00–13:00 bottlenecks at major sights and double-check Last Entry cutoffs.'
        ]
    };
}
