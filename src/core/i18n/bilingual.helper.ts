import type { LangCode } from '../types/models';
import type { LocalizedList, LocalizedText } from '../types/bilingual.models';

function readNonEmpty(raw: unknown): string {
    return typeof raw === 'string' && raw.trim().length > 0 ? raw.trim() : '';
}

export function tField(
    value: LocalizedText | undefined | null,
    lang: LangCode = 'vi'
): string {
    if (value == null) return '';
    if (typeof value === 'string') return value;
    if (typeof value !== 'object') return String(value);

    const primary = readNonEmpty(value[lang]);
    if (primary) return primary;

    const viFallback = readNonEmpty(value.vi);
    if (viFallback) return viFallback;

    const enFallback = readNonEmpty(value.en);
    if (enFallback) return enFallback;

    return '';
}

export function tFieldList(
    value: LocalizedList | undefined | null,
    lang: LangCode = 'vi'
): string[] {
    if (value == null) return [];
    if (Array.isArray(value)) {
        return value.map(item => tField(item, lang)).filter(Boolean);
    }
    if (typeof value !== 'object') return [];

    const primary = Array.isArray(value[lang])
        ? value[lang].map(item => String(item || '').trim()).filter(Boolean)
        : [];
    if (primary.length > 0) return primary;

    const viList = Array.isArray(value.vi)
        ? value.vi.map(item => String(item || '').trim()).filter(Boolean)
        : [];
    if (viList.length > 0) return viList;

    const enList = Array.isArray(value.en)
        ? value.en.map(item => String(item || '').trim()).filter(Boolean)
        : [];
    return enList;
}

export function stripDiacritics(input: string): string {
    return String(input || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/Đ/g, 'D')
        .toLowerCase()
        .trim();
}

export function collectBilingualSearchText(
    values: Array<LocalizedText | LocalizedList | undefined | null>
): string {
    const parts: string[] = [];
    for (const val of values) {
        if (val == null) continue;
        if (typeof val === 'string') {
            parts.push(val);
        } else if (Array.isArray(val)) {
            for (const item of val) {
                if (typeof item === 'string') {
                    parts.push(item);
                } else if (item && typeof item === 'object') {
                    if (item.vi) parts.push(item.vi);
                    if (item.en) parts.push(item.en);
                }
            }
        } else if (typeof val === 'object') {
            const vi = val.vi;
            const en = val.en;
            if (typeof vi === 'string') parts.push(vi);
            else if (Array.isArray(vi)) parts.push(...vi);
            if (typeof en === 'string') parts.push(en);
            else if (Array.isArray(en)) parts.push(...en);
        }
    }
    return stripDiacritics(parts.join(' '));
}

export function matchesBilingualQuery(
    query: string,
    values: Array<LocalizedText | LocalizedList | undefined | null>
): boolean {
    const normalizedQuery = stripDiacritics(query);
    if (!normalizedQuery) return true;
    const haystack = collectBilingualSearchText(values);
    if (haystack.includes(normalizedQuery)) return true;
    const tokens = normalizedQuery.split(/\s+/).filter(Boolean);
    return tokens.length > 0 && tokens.every(tok => haystack.includes(tok));
}

export function hasBothLanguages(value: LocalizedText | LocalizedList | undefined | null): boolean {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
    const vi = value.vi;
    const en = value.en;
    const hasVi = typeof vi === 'string' ? vi.trim().length > 0 : (Array.isArray(vi) && vi.length > 0);
    const hasEn = typeof en === 'string' ? en.trim().length > 0 : (Array.isArray(en) && en.length > 0);
    return hasVi && hasEn;
}
