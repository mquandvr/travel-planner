import type { LangCode } from '../types/models';
import { stripDiacritics } from './bilingual.helper';

export interface FormattedOsmAddress {
    address: string;
    area: string;
    hasStreet: boolean;
}

const SYNTHETIC_ZONE_RE = /^(?:khu(?:\s*vực)?|zone|area)\s*\d+\b/i;
const SYNTHETIC_DISTRICT_RE = /^district\s*[1-9]\b/i;
const SYNTHETIC_STREET_RE = /\b(?:duong du lich|pho am thuc|dai lo tham quan|dai lo trung tam|duong ven canh dep|travel ave|culinary st|heritage blvd|central boulevard|scenic waterfront rd|central avenue|riverside blvd|heritage street|panorama road|skyline tower|east boulevard|park lane|metro road|financial street|bayview road)\b/i;
const COORD_SUFFIX_RE = /\s*\(-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?\)\s*$/g;
const NO_HOUSENUM_NOTE_RE = /\s*\(nguồn không ghi số nhà\)\s*/gi;
const STREET_KEYWORD_RE = /(?:\b(?:duong|pho|ngo|hem|dai\s*lo|quoc\s*lo|tinh\s*lo|kdt|khu\s*do\s*thi|rd|road|st|street|ave|avenue|blvd|boulevard|ln|lane|dr|drive|way|plaza|square|alley|promenade|quay|dori|chome|lu|jie|ro|gil|soi|thanon|jalan|rue|via|calle|strasse)\b|[路街道通り丁目로길])/i;
const HOUSE_NUM_STREET_RE = /(?:^|[\s,])(?:số\s*)?\d+[a-z]?(?:[/-]\d+[a-z]?)?\s+[A-Za-zÀ-ỹ\u3000-\u9FFF\uAC00-\uD7AF\u0E00-\u0E7F]{2,}/i;
const NON_LATIN_RE = /[^\u0020-\u024F\u1E00-\u1EFF\s\d.,/()-]/;

function normToken(value: string): string {
    return stripDiacritics(String(value || ''))
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function dedupeParts(parts: Array<string | undefined>): string[] {
    const out: string[] = [];
    const seen: string[] = [];
    for (const raw of parts) {
        const clean = String(raw || '').trim();
        if (!clean) continue;
        const norm = normToken(clean);
        if (!norm) {
            if (!out.some(p => p.toLowerCase() === clean.toLowerCase())) out.push(clean);
            continue;
        }
        if (seen.some(s => s === norm || s.includes(norm) || (norm.length > 4 && norm.includes(s)))) continue;
        seen.push(norm);
        out.push(clean);
    }
    return out;
}

export function isSyntheticZoneLabel(raw: string | undefined, destination = ''): boolean {
    const text = String(raw || '').trim();
    if (!text) return false;
    const ascii = normToken(text);
    if (SYNTHETIC_ZONE_RE.test(text) || SYNTHETIC_ZONE_RE.test(ascii)) return true;
    if (SYNTHETIC_STREET_RE.test(ascii)) return true;
    if (SYNTHETIC_DISTRICT_RE.test(text)) {
        const destNorm = normToken(`${text} ${destination}`);
        const isHcmc = /\b(ho chi minh|sai gon|hcmc|tphcm)\b/.test(destNorm);
        if (!isHcmc) return true;
    }
    return false;
}

export function sanitizeAreaText(raw: string | undefined, destination = ''): string {
    const clean = String(raw || '').replace(COORD_SUFFIX_RE, '').trim();
    const dest = String(destination || '').trim();
    if (!clean || isSyntheticZoneLabel(clean, dest)) return dest;
    return clean;
}

export function sanitizeAddressText(raw: string | undefined, destination = ''): string {
    const dest = String(destination || '').trim();
    const cleaned = String(raw || '')
        .replace(NO_HOUSENUM_NOTE_RE, ' ')
        .replace(COORD_SUFFIX_RE, '')
        .replace(/\s+/g, ' ')
        .trim();
    if (!cleaned) return dest;
    if (SYNTHETIC_STREET_RE.test(normToken(cleaned))) return dest;

    const segments = cleaned
        .split(',')
        .map(s => s.trim())
        .filter(Boolean)
        .filter(seg => !isSyntheticZoneLabel(seg, dest));

    if (segments.length === 0) return dest;
    return dedupeParts(segments).join(', ') || dest;
}

export function hasStreetAddress(address: string | undefined, destination = ''): boolean {
    const clean = sanitizeAddressText(address, destination);
    if (!clean) return false;
    const destNorm = normToken(destination);
    const addrNorm = normToken(clean);
    if (destNorm && addrNorm === destNorm) return false;
    if (HOUSE_NUM_STREET_RE.test(clean)) return true;
    if (STREET_KEYWORD_RE.test(addrNorm) || STREET_KEYWORD_RE.test(clean)) return true;
    const parts = clean.split(',').map(s => s.trim()).filter(Boolean);
    return parts.length >= 3;
}

export function formatOverpassAddress(
    tags: Record<string, string> | undefined,
    destination: string,
    lang: LangCode = 'vi'
): FormattedOsmAddress {
    const t = tags || {};
    const dest = String(destination || '').trim();
    const house = String(t['addr:housenumber'] || '').trim();
    const streetLocal = String(t['addr:street'] || '').trim();
    const streetEn = String(t['addr:street:en'] || '').trim();
    const streetVi = String(t['addr:street:vi'] || '').trim();
    const full = String(t['addr:full'] || '').trim();

    const primaryStreet = lang === 'en'
        ? (streetEn || streetLocal || streetVi)
        : (streetVi || streetLocal || streetEn);
    let streetDisplay = primaryStreet;
    if (streetLocal && primaryStreet && streetLocal.toLowerCase() !== primaryStreet.toLowerCase()) {
        if (NON_LATIN_RE.test(streetLocal) || !primaryStreet.toLowerCase().includes(streetLocal.toLowerCase())) {
            streetDisplay = `${primaryStreet} (${streetLocal})`;
        }
    }

    const streetLine = [house, streetDisplay].filter(Boolean).join(' ').trim();
    const ward = String(t['addr:quarter'] || t['addr:neighbourhood'] || t['addr:suburb'] || '').trim();
    const district = String(t['addr:district'] || t['addr:city_district'] || '').trim();
    const city = String(t['addr:city'] || t['addr:town'] || t['addr:province'] || '').trim();

    let parts: string[];
    if (streetLine) {
        parts = dedupeParts([streetLine, ward, district, city || dest]);
    } else if (full) {
        parts = dedupeParts([full, city || dest]);
    } else {
        parts = dedupeParts([ward, district, city || dest]);
    }

    const address = sanitizeAddressText(parts.join(', '), dest);
    const area = sanitizeAreaText(ward || district || city || dest, dest);
    const hasStreet = Boolean(streetLine) || hasStreetAddress(address, dest);
    return { address, area, hasStreet };
}

export function formatNominatimReverseAddress(
    addr: Record<string, string> | undefined,
    displayName: string | undefined,
    destination: string
): FormattedOsmAddress {
    const a = addr || {};
    const dest = String(destination || '').trim();
    const house = String(a.house_number || '').trim();
    const road = String(a.road || a.pedestrian || a.footway || a.residential || a.cycleway || a.path || '').trim();
    const ward = String(a.quarter || a.neighbourhood || a.suburb || a.village || a.hamlet || '').trim();
    const district = String(a.city_district || a.district || a.borough || a.county || '').trim();
    const city = String(a.city || a.town || a.municipality || a.state || '').trim();

    const streetLine = [house, road].filter(Boolean).join(' ').trim();
    let parts: string[];
    if (streetLine) {
        parts = dedupeParts([streetLine, ward, district, city || dest]);
    } else if (ward || district) {
        parts = dedupeParts([ward, district, city || dest]);
    } else {
        const fallbackSegs = String(displayName || '')
            .split(',')
            .map(s => s.trim())
            .filter(Boolean)
            .slice(0, 4);
        parts = dedupeParts([...fallbackSegs, dest]);
    }

    const address = sanitizeAddressText(parts.join(', '), dest);
    const area = sanitizeAreaText(ward || district || city || dest, dest);
    const hasStreet = Boolean(streetLine) || hasStreetAddress(address, dest);
    return { address, area, hasStreet };
}
