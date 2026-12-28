import type { PlaceCategory } from '../../core';
import { CJK_GENERIC_SEGMENTS, DEST_VI_TO_EN_MAP, ENTITY_STOP_WORDS, MAJOR_WORLD_CITIES, NON_PLACE_WIKIDATA_DESC_RE, VIETNAM_DEST_RE } from './place-image-relevance.data';
export { NON_PLACE_WIKIDATA_DESC_RE };

export interface PlaceImageEntityProfile {
    name: string;
    destination?: string;
    category?: PlaceCategory | 'restaurant' | 'cafe' | 'street_food';
    lat?: number;
    lng?: number;
    address?: string;
    englishName?: string;
    nativeName?: string;
    highlight?: string;
    signatureItems?: string[];
    osmTags?: Record<string, string>;
}

export const MAX_GEO_FENCE_METERS = 1200;
export const MAX_GEOSEARCH_STREET_METERS = 300;
export const MAX_WIKI_ARTICLE_GEO_METERS = 800;

const HAS_NATIVE_SCRIPT_RE = /[\u3040-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\uAC00-\uD7AF\u0E00-\u0E7F]/;
const NATIVE_SCRIPT_RUN_RE = /[\u3040-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\uAC00-\uD7AF\u0E00-\u0E7F][\u3040-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\uAC00-\uD7AF\u0E00-\u0E7FA-Za-z0-9·\s-]{0,40}/g;
const VIETNAMESE_DIACRITICS_RE = /[àáảãạăắằẳẵặâấầẩẫậèéẻẽẹêếềểễệìíỉĩịòóỏõọôốồổỗộơớờởỡợùúủũụưứừửữựỳýỷỹỵđĐ]/;
const VI_GENERIC_TRANSLATED_RE = /^\s*(khách sạn|nhà hàng|quán|tiệm|bảo tàng|công viên|chùa|đền|tháp|cầu|bãi biển|danh thắng)\b/i;

export function normalizeImageText(text: string): string {
    return String(text || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[đĐ]/g, 'd')
        .toLowerCase();
}

export function hasValidCoords(lat?: number, lng?: number): boolean {
    return typeof lat === 'number' && typeof lng === 'number'
        && Number.isFinite(lat) && Number.isFinite(lng)
        && (Math.abs(lat) > 0.001 || Math.abs(lng) > 0.001);
}

export function haversineDistanceMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a = Math.sin(dLat / 2) ** 2
        + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    return Math.round(6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a))));
}

export function extractCanonicalMediaFilenameKey(url: string): string {
    const clean = String(url || '').trim().split('?')[0].split('#')[0];
    if (!clean) return '';
    let decoded = clean;
    try { decoded = decodeURIComponent(clean); } catch { /* keep raw */ }
    const thumbMatch = decoded.match(/\/thumb\/[^/]+\/[^/]+\/([^/]+)\/\d+px-[^/]+$/i);
    const rawFile = thumbMatch ? thumbMatch[1] : (decoded.split('/').pop() || decoded);
    const stripped = rawFile.replace(/^\d+px-/i, '').replace(/[\s_]+/g, '_').trim().toLowerCase();
    return stripped || clean.toLowerCase();
}

export function hasVietnameseDiacritics(text: string): boolean {
    return VIETNAMESE_DIACRITICS_RE.test(String(text || ''));
}

export function extractNativeScriptName(place: Pick<PlaceImageEntityProfile, 'name' | 'nativeName' | 'osmTags'>): string {
    const tags = place.osmTags || {};
    for (const cand of [place.nativeName, tags['name:zh'], tags['name:zh-Hans'], tags['name:ja'], tags['name:ko'], tags['name:local']]) {
        const s = String(cand || '').trim();
        if (s && HAS_NATIVE_SCRIPT_RE.test(s)) return s;
    }
    const raw = String(place.name || '');
    for (const paren of raw.matchAll(/\(([^)]+)\)/g)) {
        const inner = paren[1].trim();
        if (HAS_NATIVE_SCRIPT_RE.test(inner)) return inner;
    }
    const direct = raw.match(NATIVE_SCRIPT_RUN_RE);
    return direct ? direct[0].trim() : '';
}

export function isForeignDestination(place: Pick<PlaceImageEntityProfile, 'name' | 'destination' | 'lat' | 'lng' | 'nativeName' | 'osmTags'>): boolean {
    if (hasValidCoords(place.lat, place.lng)) {
        const isInVietnamBox = place.lat! >= 8.1 && place.lat! <= 23.5 && place.lng! >= 102.1 && place.lng! <= 109.6;
        if (!isInVietnamBox) return true;
    }
    const dest = normalizeImageText(place.destination || '');
    if (dest && !VIETNAM_DEST_RE.test(dest)) return true;
    return extractNativeScriptName(place).length >= 2 && !VIETNAM_DEST_RE.test(dest);
}

export function extractEnglishQueryName(place: Pick<PlaceImageEntityProfile, 'name' | 'destination' | 'lat' | 'lng' | 'englishName' | 'nativeName' | 'osmTags'>): string {
    const tags = place.osmTags || {};
    const explicit = String(place.englishName || tags['name:en'] || '').trim();
    if (explicit.length >= 3 && !hasVietnameseDiacritics(explicit)) return explicit;
    const raw = String(place.name || '');
    const outside = raw.replace(/\([^)]*\)/g, ' ').replace(NATIVE_SCRIPT_RUN_RE, ' ').replace(/\s+/g, ' ').trim();
    const isForeign = isForeignDestination(place);
    if (outside.length >= 3 && (!isForeign || (!hasVietnameseDiacritics(outside) && !VI_GENERIC_TRANSLATED_RE.test(outside)))) {
        return outside;
    }
    for (const paren of raw.matchAll(/\(([^)]+)\)/g)) {
        const inner = paren[1].trim();
        if (inner.length >= 3 && !HAS_NATIVE_SCRIPT_RE.test(inner) && (!isForeign || !hasVietnameseDiacritics(inner))) {
            return inner;
        }
    }
    return isForeign ? '' : outside;
}

export function normalizeEnglishDestination(destination = ''): string {
    const raw = String(destination || '').trim();
    if (!raw) return '';
    const norm = normalizeImageText(raw);
    for (const [re, enName] of DEST_VI_TO_EN_MAP) {
        if (re.test(norm)) return enName;
    }
    return hasVietnameseDiacritics(raw) ? norm : raw;
}

export function hasWrongCityContradiction(haystackSpaced: string, place: Pick<PlaceImageEntityProfile, 'name' | 'destination' | 'englishName' | 'address'>): boolean {
    const destEn = normalizeImageText(normalizeEnglishDestination(place.destination || ''));
    if (!destEn) return false;
    const normPlace = normalizeImageText(`${place.name} ${place.englishName || ''} ${place.address || ''} ${place.destination || ''} ${destEn}`).replace(/[^a-z0-9]+/g, ' ').trim();
    const placeBag = ` ${normPlace} `;
    const placeCompact = normPlace.replace(/\s+/g, '');
    for (const city of MAJOR_WORLD_CITIES) {
        if (placeBag.includes(` ${city} `) || placeCompact.includes(city.replace(/\s+/g, ''))) continue;
        if (haystackSpaced.includes(` ${city} `)) return true;
    }
    return false;
}

export function extractNativeEntityTokens(place: Pick<PlaceImageEntityProfile, 'name' | 'nativeName' | 'osmTags'>): string[] {
    const native = extractNativeScriptName(place);
    if (!native) return [];
    const tokens = new Set<string>();
    const compact = native.replace(/\s+/g, '');
    if (compact.length >= 2) tokens.add(compact);
    let stripped = compact;
    for (const seg of CJK_GENERIC_SEGMENTS) {
        stripped = stripped.split(seg).join(' ');
    }
    for (const part of stripped.split(/[^A-Za-z0-9\u3040-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\uAC00-\uD7AF\u0E00-\u0E7F]+/)) {
        const clean = part.trim();
        if (clean.length >= 2 && !ENTITY_STOP_WORDS.has(clean.toLowerCase())) tokens.add(clean);
    }
    return [...tokens];
}
