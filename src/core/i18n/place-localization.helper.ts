import type { BilingualMap, LocalizedText } from '../types/bilingual.models';
import type { LangCode } from '../types/models';
import {
    CJK_SUFFIX_RULES,
    EXACT_PLACE_TRANSLATIONS,
    HANZI_READING_MAP,
    VI_EN_AREA_PAIRS
} from './place-localization.data';
import { formatPlaceTitle } from './place-title.helper';

const NON_LATIN_SCRIPT_RE = /[\u3040-\u30FF\u3400-\u9FFF\uAC00-\uD7AF\u0E00-\u0E7F]/;
const PAREN_NATIVE_RE = /^(.+?)\s*\(([^()]*[\u3040-\u30FF\u3400-\u9FFF\uAC00-\uD7AF\u0E00-\u0E7F][^()]*)\)\s*$/;
const CJK_TRAILING_HOUSE_RE = /^(.+?[路街道巷弄胡同])(\d+[A-Za-z/-]*)(?:号|號)?$/;
const CJK_LEADING_HOUSE_RE = /^(\d+[A-Za-z/-]*)(?:号|號)?\s*(.+)$/;

export function hasNonLatinScript(text: string | undefined | null): boolean {
    return NON_LATIN_SCRIPT_RE.test(String(text || ''));
}

function transliterateHanziStem(stem: string, lang: LangCode): string {
    const cleanStem = stem.replace(/[号號]$/g, '').trim();
    const exact = EXACT_PLACE_TRANSLATIONS[cleanStem];
    if (exact) return lang === 'en' ? exact.en : exact.vi;

    const parts: string[] = [];
    let mappedCount = 0;
    let totalCjk = 0;
    let asciiBuf = '';
    const flushAscii = () => {
        const trimmed = asciiBuf.trim();
        if (trimmed) parts.push(trimmed);
        asciiBuf = '';
    };
    for (const ch of cleanStem) {
        const entry = HANZI_READING_MAP[ch];
        if (entry) {
            flushAscii();
            parts.push(lang === 'en' ? entry[0] : entry[1]);
            mappedCount++;
            totalCjk++;
        } else if (NON_LATIN_SCRIPT_RE.test(ch)) {
            flushAscii();
            totalCjk++;
        } else if (/[A-Za-z0-9&'-]/.test(ch)) {
            asciiBuf += ch;
        } else {
            flushAscii();
        }
    }
    flushAscii();
    if (mappedCount === 0 || mappedCount < totalCjk) return '';
    return parts.join(' ').replace(/\s+/g, ' ').trim();
}

export function transliterateCjkSegment(raw: string, lang: LangCode): string | null {
    const clean = String(raw || '').trim();
    if (!clean || !hasNonLatinScript(clean)) return null;

    const exact = EXACT_PLACE_TRANSLATIONS[clean];
    if (exact) return lang === 'en' ? exact.en : exact.vi;

    const trailingHouse = CJK_TRAILING_HOUSE_RE.exec(clean);
    if (trailingHouse) {
        const streetTr = transliterateCjkSegment(trailingHouse[1].trim(), lang);
        if (streetTr) return `${trailingHouse[2]} ${streetTr}`.replace(/\s+/g, ' ').trim();
    }

    const leadingHouse = CJK_LEADING_HOUSE_RE.exec(clean);
    if (leadingHouse && hasNonLatinScript(leadingHouse[2])) {
        const restTr = transliterateCjkSegment(leadingHouse[2].trim(), lang);
        if (restTr) return `${leadingHouse[1]} ${restTr}`.replace(/\s+/g, ' ').trim();
    }

    for (const rule of CJK_SUFFIX_RULES) {
        if (!clean.endsWith(rule.suffix)) continue;
        const stem = clean.slice(0, clean.length - rule.suffix.length).trim();
        const translatedStem = stem ? transliterateHanziStem(stem, lang) : '';
        if (translatedStem) {
            return lang === 'en'
                ? `${translatedStem}${rule.enSuffix}`.replace(/\s+/g, ' ').trim()
                : `${rule.viPrefix}${translatedStem}`.replace(/\s+/g, ' ').trim();
        }
        if (!stem) {
            return (lang === 'en' ? rule.enSuffix : rule.viPrefix).trim();
        }
    }

    const fallback = transliterateHanziStem(clean, lang);
    return fallback || null;
}

function readBilingualField(value: LocalizedText | undefined | null, lang: LangCode): string {
    if (!value) return '';
    if (typeof value === 'string') return value.trim();
    return String(value[lang] || '').trim();
}

export function formatLocalizedPlaceName(
    rawName: string | undefined | null,
    lang: LangCode,
    bilingualName?: LocalizedText | null
): string {
    const raw = String(rawName || '').trim();
    const biVi = readBilingualField(bilingualName, 'vi');
    const biEn = readBilingualField(bilingualName, 'en');

    if (lang === 'en') {
        if (biEn && !hasNonLatinScript(biEn)) return formatPlaceTitle(biEn);
        const parenMatch = PAREN_NATIVE_RE.exec(raw);
        if (parenMatch) {
            const latinLead = parenMatch[1].trim();
            const nativeInner = parenMatch[2].trim();
            const exactFromNative = EXACT_PLACE_TRANSLATIONS[nativeInner]?.en;
            if (exactFromNative) return formatPlaceTitle(exactFromNative);
            return formatPlaceTitle(latinLead);
        }
        if (hasNonLatinScript(raw)) {
            const tr = transliterateCjkSegment(raw, 'en');
            if (tr) return formatPlaceTitle(tr);
        }
        return formatPlaceTitle(raw);
    }

    // VI mode: prefer readable Vietnamese / transliterated title, append native in parentheses when source is non-Latin
    if (biVi) {
        if (!hasNonLatinScript(biVi)) {
            if (raw && hasNonLatinScript(raw) && !PAREN_NATIVE_RE.test(raw) && !biVi.includes(raw)) {
                return `${formatPlaceTitle(biVi)} (${raw})`;
            }
            return formatPlaceTitle(biVi);
        }
        const biParen = PAREN_NATIVE_RE.exec(biVi);
        if (biParen && !hasNonLatinScript(biParen[1])) {
            return `${formatPlaceTitle(biParen[1].trim())} (${biParen[2].trim()})`;
        }
    }

    const parenMatch = PAREN_NATIVE_RE.exec(raw);
    if (parenMatch) {
        const latinLead = parenMatch[1].trim();
        const nativeInner = parenMatch[2].trim();
        const exactVi = EXACT_PLACE_TRANSLATIONS[nativeInner]?.vi;
        if (exactVi && !latinLead.toLowerCase().includes(exactVi.toLowerCase())) {
            return `${formatPlaceTitle(exactVi)} (${nativeInner})`;
        }
        return `${formatPlaceTitle(latinLead)} (${nativeInner})`;
    }

    if (hasNonLatinScript(raw)) {
        const exactVi = EXACT_PLACE_TRANSLATIONS[raw]?.vi;
        if (exactVi) return `${formatPlaceTitle(exactVi)} (${raw})`;
        if (biEn && !hasNonLatinScript(biEn)) return `${formatPlaceTitle(biEn)} (${raw})`;
        const trVi = transliterateCjkSegment(raw, 'vi');
        if (trVi) return `${formatPlaceTitle(trVi)} (${raw})`;
    }

    return formatPlaceTitle(raw);
}

export function formatLocalizedLocationText(
    rawText: string | undefined | null,
    lang: LangCode,
    bilingualText?: LocalizedText | null
): string {
    const biVal = readBilingualField(bilingualText, lang);
    const base = biVal && !hasNonLatinScript(biVal) ? biVal : String(rawText || '').trim();
    if (!base) return '';

    const segments = base.split(',').map(seg => seg.trim()).filter(Boolean);
    const localized = segments.map(seg => {
        if (hasNonLatinScript(seg)) {
            const tr = transliterateCjkSegment(seg, lang);
            if (tr) return tr;
        }
        for (const pair of VI_EN_AREA_PAIRS) {
            const src = lang === 'en' ? pair.vi : pair.en;
            const dst = lang === 'en' ? pair.en : pair.vi;
            if (seg.toLowerCase() === src.toLowerCase()) return dst;
        }
        return seg;
    });
    return localized.join(', ');
}

export function extractLocalizedOsmName(
    tags: Record<string, string> | undefined,
    lang: LangCode
): { name: string; bilingual: BilingualMap<string> } {
    const t = tags || {};
    const nativeName = String(t.name || '').trim();
    const rawVi = String(t['name:vi'] || t['alt_name:vi'] || '').trim();
    const rawEn = String(
        t['name:en'] || t['int_name'] || t['name:zh-Latn-pinyin'] || t['name:pinyin'] || t['alt_name:en'] || ''
    ).trim();

    const enName = rawEn ? formatPlaceTitle(rawEn) : formatLocalizedPlaceName(nativeName, 'en');
    const viCandidate = rawVi || (nativeName && hasNonLatinScript(nativeName)
        ? formatLocalizedPlaceName(nativeName, 'vi', rawEn ? { en: rawEn } : null)
        : formatPlaceTitle(nativeName || rawEn));
    const viName = rawVi && hasNonLatinScript(nativeName) && !rawVi.includes(nativeName)
        ? `${formatPlaceTitle(rawVi)} (${nativeName})`
        : formatPlaceTitle(viCandidate);

    const bilingual: BilingualMap<string> = { vi: viName || enName, en: enName || viName };
    return { name: (lang === 'en' ? bilingual.en : bilingual.vi) || '', bilingual };
}
