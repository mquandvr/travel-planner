const RAW_DATA_URI_RE = /(?:^|\s)(?:data:(?:image|text|application)\/|blob:|<svg[\s>]|%3csvg)/i;

export function isRawDataUriQuery(raw: unknown): boolean {
    if (typeof raw !== 'string') return false;
    const trimmed = raw.trim();
    if (!trimmed) return false;
    return RAW_DATA_URI_RE.test(trimmed);
}

export function sanitizeTripSearchQuery(raw: unknown): string {
    if (typeof raw !== 'string') return '';
    if (isRawDataUriQuery(raw)) return '';
    let out = '';
    for (let i = 0; i < raw.length && out.length < 120; i++) {
        const code = raw.charCodeAt(i);
        if (code >= 32 && code !== 127) {
            out += raw[i];
        }
    }
    return out;
}
