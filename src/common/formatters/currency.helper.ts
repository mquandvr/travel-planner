import type { LangCode } from '../../core';

export type PriceDisplayMode = 'group' | 'perPerson';

export function formatVnd(amount: number): string {
    const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
    return `${safe.toLocaleString('vi-VN')} ₫`;
}

export function formatCompactVnd(vnd: number, lang: LangCode = 'vi'): string {
    const val = Math.round(Number(vnd) || 0);
    if (val <= 0) return lang === 'en' ? '0 VND' : '0 đ';
    if (val >= 1_000_000) {
        const m = val / 1_000_000;
        const txt = m % 1 === 0 ? m.toFixed(0) : m.toFixed(1);
        return lang === 'en' ? `${txt}M VND` : `${txt.replace('.', ',')}M đ`;
    }
    if (val >= 1_000) {
        const k = Math.round(val / 1_000);
        return lang === 'en' ? `${k}K VND` : `${k}K đ`;
    }
    return lang === 'en' ? `${val} VND` : `${val} đ`;
}

export function formatShortPrice(vnd: number, fallbackLabel = ''): string {
    if (!Number.isFinite(vnd) || vnd <= 0) return fallbackLabel;
    if (vnd >= 1_000_000) return `${(vnd / 1_000_000).toFixed(2).replace(/\.?0+$/, '')}tr ₫`;
    return `${Math.round(vnd / 1_000)}k ₫`;
}

export function scalePriceByMode(amountVnd: number, guests: number, mode: PriceDisplayMode): number {
    const safe = Math.max(0, Number(amountVnd) || 0);
    const divisor = Math.max(1, Number(guests) || 1);
    return mode === 'perPerson' ? Math.round(safe / divisor) : safe;
}
