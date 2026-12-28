export * from './types/models';
export * from './types/bilingual.models';
export * from './ui/custom-element';
export * from './ui/base-element';
export * from './ui/app-shell';
export * from './ui/form-validation.helper';
export * from './i18n';
export * from './plugins/theme.registry';
export * from './network/network-mode.helper';
export * from './platform/device-profile';

export function escapeHtml(value: unknown): string {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

export function formatDateDdMmYyyy(isoDate: string): string {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoDate || '').trim());
    if (!m) return String(isoDate || '').trim();
    return `${m[3]}/${m[2]}/${m[1]}`;
}

export function formatVnd(amount: number): string {
    const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
    return `${safe.toLocaleString('vi-VN')} ₫`;
}
