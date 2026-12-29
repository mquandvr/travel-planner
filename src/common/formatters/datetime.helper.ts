import { formatDateDdMmYyyy } from '../../core';
import { computeUtcStayNights } from './deep-links.helper';

export { formatDateDdMmYyyy };

export function resolveStayNights(req?: { departDate?: string; returnDate?: string; days?: number } | null): number {
    const fromDates = req ? computeUtcStayNights(req.departDate, req.returnDate) : null;
    if (fromDates !== null) return fromDates;
    return Math.max(1, Math.round(Number(req?.days || 2)) - 1);
}

export function formatHotelStars(raw?: string | number | null): string {
    const str = String(raw ?? '').trim();
    if (!str) return '';
    const digitMatch = /([1-5])\s*(?:★|⭐|stars?|sao|-star)?/i.exec(str);
    if (digitMatch) return `${digitMatch[1]}★`;
    const starRun = (str.match(/[★⭐]/g) || []).length;
    return starRun >= 1 && starRun <= 5 ? `${starRun}★` : '';
}

export function formatDateRangeDdMmYyyy(startIso: string, endIso: string): string {
    const start = formatDateDdMmYyyy(startIso);
    const end = formatDateDdMmYyyy(endIso);
    if (!start) return end;
    if (!end || end === start) return start;
    return `${start} – ${end}`;
}

export function formatGmtOffset(offsetMinutes: number): string {
    const sign = offsetMinutes >= 0 ? '+' : '-';
    const abs = Math.abs(offsetMinutes);
    const h = Math.floor(abs / 60);
    const m = abs % 60;
    return m === 0 ? `GMT${sign}${h}` : `GMT${sign}${h}:${String(m).padStart(2, '0')}`;
}

export function parseTimeToMinutes(str: string): number | null {
    const m = String(str || '').trim().match(/^(\d{1,2}):(\d{2})$/);
    if (!m) return null;
    const h = Number(m[1]);
    const min = Number(m[2]);
    if (h < 0 || h > 24 || min < 0 || min > 59) return null;
    if (h === 24 && min === 0) return 1440;
    return h * 60 + min;
}

export function formatMinutesToHHmm(totalMin: number): string {
    const norm = ((totalMin % 1440) + 1440) % 1440;
    const h = Math.floor(norm / 60);
    const m = norm % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
