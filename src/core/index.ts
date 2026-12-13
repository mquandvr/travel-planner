export * from './types/models';
export * from './ui/custom-element';
export * from './i18n';
export * from './plugins/theme.registry';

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
