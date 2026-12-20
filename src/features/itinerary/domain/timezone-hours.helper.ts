import type { LangCode } from '../../../core/types/models';

import { VN_TZ, getDestinationTimeZone } from './timezone-city.data';

export { getDestinationTimeZone };

export type OpeningStatusCode = 'open' | 'closing_soon' | 'closed' | 'open_24h' | 'unknown';

export interface TimeShift {
    startMin: number;
    endMin: number;
    overnight: boolean;
    raw: string;
}

export interface OpeningStatusResult {
    code: OpeningStatusCode;
    isOpen: boolean;
    isLateNight: boolean;
    label: string;
    shortHours: string;
    warningBadge?: string;
    nextOpenTime?: string;
    minutesRemaining?: number;
    checkedTime: string;
    timeZone: string;
}

export interface LocalClockInfo {
    hour: number;
    minute: number;
    formatted: string;
    gmtLabel: string;
    offsetMinutes: number;
    diffFromVnMinutes: number;
    diffNote: string;
}

export function getTimeZoneOffsetMinutes(timeZone: string, refDate: Date = new Date()): number {
    try {
        const dtf = new Intl.DateTimeFormat('en-US', {
            timeZone,
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: false
        });
        const parts = dtf.formatToParts(refDate);
        const get = (type: string) => Number(parts.find(p => p.type === type)?.value || 0);
        const hour = get('hour') === 24 ? 0 : get('hour');
        const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), hour, get('minute'), get('second'));
        return Math.round((asUtc - refDate.getTime()) / 60000);
    } catch {
        return 420; // GMT+7 fallback
    }
}

export function formatGmtOffset(offsetMinutes: number): string {
    const sign = offsetMinutes >= 0 ? '+' : '-';
    const abs = Math.abs(offsetMinutes);
    const h = Math.floor(abs / 60);
    const m = abs % 60;
    return m === 0 ? `GMT${sign}${h}` : `GMT${sign}${h}:${String(m).padStart(2, '0')}`;
}

export function getLocalClockInfo(timeZone: string, lang: LangCode = 'vi', refDate: Date = new Date()): LocalClockInfo {
    let hour = 0;
    let minute = 0;
    try {
        const dtf = new Intl.DateTimeFormat('en-GB', {
            timeZone,
            hour: '2-digit',
            minute: '2-digit',
            hour12: false
        });
        const parts = dtf.formatToParts(refDate);
        const hRaw = Number(parts.find(p => p.type === 'hour')?.value || 0);
        hour = hRaw === 24 ? 0 : hRaw;
        minute = Number(parts.find(p => p.type === 'minute')?.value || 0);
    } catch {
        hour = refDate.getHours();
        minute = refDate.getMinutes();
    }

    const offsetMinutes = getTimeZoneOffsetMinutes(timeZone, refDate);
    const vnOffset = getTimeZoneOffsetMinutes(VN_TZ, refDate);
    const diff = offsetMinutes - vnOffset;
    const absDiffH = Math.abs(diff) / 60;
    const diffLabel = Number.isInteger(absDiffH) ? `${absDiffH}` : absDiffH.toFixed(1);

    let diffNote = '';
    if (diff > 0) {
        diffNote = lang === 'en' ? `${diffLabel}h ahead of VN` : `Nhanh hơn VN ${diffLabel} tiếng`;
    } else if (diff < 0) {
        diffNote = lang === 'en' ? `${diffLabel}h behind VN` : `Chậm hơn VN ${diffLabel} tiếng`;
    } else {
        diffNote = lang === 'en' ? 'Same as VN time' : 'Cùng giờ VN';
    }

    return {
        hour,
        minute,
        formatted: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
        gmtLabel: formatGmtOffset(offsetMinutes),
        offsetMinutes,
        diffFromVnMinutes: diff,
        diffNote
    };
}

export function formatLocalClockNote(cityName: string, lang: LangCode = 'vi', refDate: Date = new Date()): string {
    const tz = getDestinationTimeZone(cityName);
    const info = getLocalClockInfo(tz, lang, refDate);
    const prefix = lang === 'en' ? `Local time in ${cityName}` : `Giờ địa phương ${cityName}`;
    const diffPart = info.diffFromVnMinutes !== 0 ? ` · ${info.diffNote}` : '';
    return `🕒 ${prefix}: ${info.formatted} (${info.gmtLabel}${diffPart})`;
}

function parseTimeToMin(str: string): number | null {
    const m = String(str || '').trim().match(/^(\d{1,2}):(\d{2})$/);
    if (!m) return null;
    const h = Number(m[1]);
    const min = Number(m[2]);
    if (h < 0 || h > 24 || min < 0 || min > 59) return null;
    if (h === 24 && min === 0) return 1440;
    return h * 60 + min;
}

function formatMinToTime(totalMin: number): string {
    const norm = ((totalMin % 1440) + 1440) % 1440;
    const h = Math.floor(norm / 60);
    const m = norm % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function parseOpeningShifts(openingHours: string | undefined): { is24h: boolean; shifts: TimeShift[] } {
    const raw = String(openingHours || '').trim();
    if (!raw) return { is24h: false, shifts: [] };
    if (/24\s*\/\s*7|24\s*h|24\s*giờ|open\s*24|mở\s*24/i.test(raw)) {
        return { is24h: true, shifts: [] };
    }
    const shifts: TimeShift[] = [];
    const rangeRegex = /(\d{1,2}:\d{2})\s*[-–—~]\s*(\d{1,2}:\d{2})/g;
    let match: RegExpExecArray | null;
    while ((match = rangeRegex.exec(raw)) !== null) {
        const startMin = parseTimeToMin(match[1]);
        const endMin = parseTimeToMin(match[2]);
        if (startMin === null || endMin === null) continue;
        const overnight = endMin <= startMin;
        shifts.push({ startMin, endMin, overnight, raw: `${match[1]}–${match[2]}` });
    }
    return { is24h: false, shifts };
}

export function checkOpeningStatus(
    openingHours: string | undefined,
    targetTimeZone: string,
    scheduledTimeStr?: string,
    lang: LangCode = 'vi',
    refDate: Date = new Date()
): OpeningStatusResult {
    const shortHours = String(openingHours || '').trim();
    const tz = targetTimeZone || VN_TZ;
    const clock = getLocalClockInfo(tz, lang, refDate);

    let checkMin = clock.hour * 60 + clock.minute;
    let checkedTime = clock.formatted;
    if (scheduledTimeStr) {
        const parsed = parseTimeToMin(scheduledTimeStr);
        if (parsed !== null) {
            checkMin = parsed % 1440;
            checkedTime = formatMinToTime(checkMin);
        }
    }

    const { is24h, shifts } = parseOpeningShifts(shortHours);

    if (is24h) {
        return {
            code: 'open_24h',
            isOpen: true,
            isLateNight: true,
            label: lang === 'en' ? 'Open 24/7' : 'Mở cửa 24/7',
            shortHours: shortHours || '24/7',
            checkedTime,
            timeZone: tz
        };
    }

    if (shifts.length === 0) {
        return {
            code: 'unknown',
            isOpen: true,
            isLateNight: false,
            label: lang === 'en' ? 'Check hours' : 'Xem giờ mở cửa',
            shortHours,
            checkedTime,
            timeZone: tz
        };
    }

    const isLateNight = shifts.some(s => s.overnight || s.endMin > 22 * 60);

    for (const s of shifts) {
        const inShift = s.overnight
            ? (checkMin >= s.startMin || checkMin < s.endMin)
            : (checkMin >= s.startMin && checkMin < s.endMin);

        if (inShift) {
            const remaining = s.overnight
                ? (checkMin >= s.startMin ? (1440 - checkMin) + s.endMin : s.endMin - checkMin)
                : s.endMin - checkMin;
            if (remaining <= 45) {
                return {
                    code: 'closing_soon',
                    isOpen: true,
                    isLateNight,
                    label: lang === 'en'
                        ? `Closing soon (${remaining}m)`
                        : `Sắp đóng cửa (${remaining}p)`,
                    shortHours,
                    minutesRemaining: remaining,
                    checkedTime,
                    timeZone: tz
                };
            }
            return {
                code: 'open',
                isOpen: true,
                isLateNight,
                label: lang === 'en' ? 'Open now' : 'Đang mở cửa',
                shortHours,
                minutesRemaining: remaining,
                checkedTime,
                timeZone: tz
            };
        }
    }

    // Find next opening time
    let bestWait = Infinity;
    let nextOpenMin = shifts[0].startMin;
    for (const s of shifts) {
        const wait = s.startMin >= checkMin
            ? s.startMin - checkMin
            : (1440 - checkMin) + s.startMin;
        if (wait < bestWait) {
            bestWait = wait;
            nextOpenMin = s.startMin;
        }
    }
    const nextOpenTime = formatMinToTime(nextOpenMin);
    const hoursLabel = shifts.map(s => s.raw).join(', ');

    return {
        code: 'closed',
        isOpen: false,
        isLateNight,
        label: lang === 'en'
            ? `Closed · Opens ${nextOpenTime}`
            : `Đã đóng cửa · Mở ${nextOpenTime}`,
        shortHours,
        nextOpenTime,
        warningBadge: lang === 'en'
            ? `Outside opening hours (Open ${hoursLabel})`
            : `Ngoài giờ mở cửa (Mở ${hoursLabel})`,
        checkedTime,
        timeZone: tz
    };
}