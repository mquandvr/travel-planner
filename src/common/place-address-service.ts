import {
    currentLang, formatHotelFallbackAddress, formatLocalizedLocationText, formatLocalizedPlaceName,
    formatPlaceTitle, hasNonLatinScript, inferDestinationCountry, sanitizeAddressText,
    type BilingualMap, type LangCode
} from '../core';
import { copyToClipboard, type CommonNotifier } from './data/clipboard.helper';
import { formatGoogleMapsHotelUrl, type HotelStayContext } from './formatters/deep-links.helper';
import { CHINA_DEST_RE, VI_GEO_REPLACEMENTS, VI_SEGMENT_RULES } from './place-address.data';

export interface PlaceAddressInput {
    name?: string;
    nameEn?: string;
    localName?: string;
    address?: string;
    addressEn?: string;
    addressVi?: string;
    addressLocal?: string;
    area?: string;
    district?: string;
    destination?: string;
    country?: string;
    lat?: number;
    lng?: number;
    placeId?: string;
    googlePlaceId?: string;
    hotelStay?: HotelStayContext;
    bilingual?: {
        name?: BilingualMap<string>;
        address?: BilingualMap<string>;
        area?: BilingualMap<string>;
    };
}

export interface PlaceMapLinks {
    primary: 'amap' | 'google';
    googleMapsUrl: string;
    amapUrl: string;
    appleMapsUrl: string;
    geoUri: string;
}

const COORD_DOT_SUFFIX_RE = /\s*·\s*-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?\s*$/;
const PAREN_ALIAS_RE = /^([A-Za-z0-9][^()]{2,}?)\s*\(([^()]*)\)\s*$/;
const VI_DIACRITIC_RE = /[àáảãạăắằẳẵặâấầẩẫậèéẻẽẹêếềểễệìíỉĩịòóỏõọôốồổỗộơớờởỡợùúủũụưứừửữựỳýỷỹỵđ]/i;

const hasCoords = (lat?: number, lng?: number): boolean =>
    typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0);

const stripDiacriticsPreserveCase = (text: string): string =>
    text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');

const normAscii = (text: string): string =>
    stripDiacriticsPreserveCase(String(text || '')).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

function translateSegmentToEn(segment: string): string {
    const trimmed = segment.trim();
    const houseLead = /^(\d+[A-Za-z/-]*)\s+(.+)$/.exec(trimmed);
    let out = houseLead
        ? `${houseLead[1]} ${formatLocalizedLocationText(houseLead[2], 'en')}`
        : formatLocalizedLocationText(trimmed, 'en');
    for (const [re, rep] of VI_GEO_REPLACEMENTS) out = out.replace(re, rep);
    out = out.replace(/(\d)\s*[–—]\s*(\d)/g, '$1-$2').trim();
    for (const [re, rep] of VI_SEGMENT_RULES) {
        if (re.test(out)) {
            out = out.replace(re, rep);
            break;
        }
    }
    const noMarks = stripDiacriticsPreserveCase(out);
    return formatPlaceTitle(noMarks).replace(/\s*-\s*/g, '-').replace(/\s+/g, ' ').trim();
}

export function toCanonicalEnglishText(raw: string | undefined | null): string {
    const cleaned = String(raw || '').replace(COORD_DOT_SUFFIX_RE, '').trim();
    if (!cleaned) return '';
    const parts = cleaned.split(',').map(seg => translateSegmentToEn(seg)).filter(Boolean);
    const deduped: string[] = [];
    const seen: string[] = [];
    for (const part of parts) {
        const key = normAscii(part);
        if (!key || seen.some(prev => prev === key || prev.includes(key))) continue;
        seen.push(key);
        deduped.push(part);
    }
    return deduped.join(', ');
}

function stripNonEnglishParenAlias(title: string): string {
    const match = PAREN_ALIAS_RE.exec(title.trim());
    if (!match) return title.trim();
    const lead = match[1].trim();
    const inner = match[2].trim();
    if (hasNonLatinScript(inner) || VI_DIACRITIC_RE.test(inner)) return lead;
    return title.trim();
}

export function getEnglishPlaceName(place: PlaceAddressInput): string {
    const explicitEn = String(place.nameEn || '').trim();
    if (explicitEn) return formatPlaceTitle(stripDiacriticsPreserveCase(explicitEn));

    const biEn = String(place.bilingual?.name?.en || '').trim();
    const cleanedBiEn = biEn ? stripNonEnglishParenAlias(biEn) : '';
    if (cleanedBiEn && !hasNonLatinScript(cleanedBiEn)) {
        return formatPlaceTitle(stripDiacriticsPreserveCase(cleanedBiEn));
    }

    const localized = formatLocalizedPlaceName(place.name, 'en', place.bilingual?.name);
    if (!localized) return '';
    const stripped = stripNonEnglishParenAlias(localized);
    return toCanonicalEnglishText(stripped);
}

export function getEnglishFullAddress(place: PlaceAddressInput): string {
    const destEn = toCanonicalEnglishText(place.destination || '');
    const explicitCountry = toCanonicalEnglishText(place.country || '');
    const explicitEn = String(place.addressEn || place.bilingual?.address?.en || '').trim();
    const rawAddr = String(place.address || place.addressLocal || place.addressVi || '').trim();
    const baseRaw = explicitEn
        || (rawAddr ? sanitizeAddressText(rawAddr, place.destination) : '')
        || formatHotelFallbackAddress({
            area: place.area,
            district: place.district,
            destination: place.destination,
            country: explicitCountry || inferDestinationCountry(place.destination, 'en'),
            lang: 'en'
        });

    const parts: string[] = [];
    const pushUnique = (candidate: string) => {
        const clean = candidate.trim();
        const key = normAscii(clean);
        if (!key) return;
        if (parts.some(existing => {
            const eKey = normAscii(existing);
            return eKey === key || eKey.includes(key);
        })) return;
        parts.push(clean);
    };

    const translatedBase = toCanonicalEnglishText(baseRaw);
    const countryEn = explicitCountry || inferDestinationCountry(place.destination || translatedBase, 'en');
    for (const seg of translatedBase.split(',')) pushUnique(seg);
    if (place.district) pushUnique(toCanonicalEnglishText(place.district));
    if (destEn) pushUnique(destEn);
    if (countryEn) pushUnique(countryEn);

    return parts.join(', ');
}

export function getDisplayPlaceName(place: PlaceAddressInput, lang: LangCode = currentLang()): string {
    if (lang === 'en') return getEnglishPlaceName(place);
    return formatLocalizedPlaceName(place.name, lang, place.bilingual?.name);
}

export function getDisplayAddress(place: PlaceAddressInput, lang: LangCode = currentLang()): string {
    if (lang === 'en') return getEnglishFullAddress(place);
    const preferredVi = String(place.addressVi || place.addressLocal || place.bilingual?.address?.vi || place.address || '').trim();
    if (preferredVi) {
        return formatLocalizedLocationText(sanitizeAddressText(preferredVi, place.destination), lang, place.bilingual?.address);
    }
    return formatLocalizedLocationText(
        formatHotelFallbackAddress({
            area: place.area, district: place.district,
            destination: place.destination, lat: place.lat, lng: place.lng, lang
        }),
        lang
    );
}

export function getCopyableEnglishAddress(place: PlaceAddressInput): string {
    const nameEn = getEnglishPlaceName(place);
    const addrEn = getEnglishFullAddress(place);
    if (!nameEn) return addrEn;
    if (!addrEn) return nameEn;
    const normName = normAscii(nameEn);
    const normAddr = normAscii(addrEn);
    if (normAddr === normName || normAddr.startsWith(`${normName} `)) return addrEn;
    return `${nameEn}, ${addrEn}`;
}

export function isChinaDestination(destination?: string, address?: string): boolean {
    const haystack = normAscii(`${destination || ''} ${address || ''}`);
    return Boolean(haystack) && CHINA_DEST_RE.test(haystack);
}

function normalizePlaceArg(
    placeOrName: PlaceAddressInput | string, address?: string, lat?: number, lng?: number, destination?: string, placeId?: string
): PlaceAddressInput {
    return typeof placeOrName === 'string' ? { name: placeOrName, address, lat, lng, destination, placeId } : placeOrName;
}

export function buildGoogleMapsUrl(
    placeOrName: PlaceAddressInput | string, address?: string, lat?: number, lng?: number, destination?: string, placeId?: string
): string {
    const place = normalizePlaceArg(placeOrName, address, lat, lng, destination, placeId);
    const queryText = getCopyableEnglishAddress(place);
    const query = queryText || (hasCoords(place.lat, place.lng) ? `${place.lat},${place.lng}` : 'Travel');
    const pid = String(place.googlePlaceId || place.placeId || '').trim();
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}${pid ? `&query_place_id=${encodeURIComponent(pid)}` : ''}`;
}

export function buildAmapUrl(name: string, address?: string, lat?: number, lng?: number): string {
    const cleanName = String(name || '').trim();
    const cleanAddr = String(address || '').trim();
    if (hasCoords(lat, lng)) {
        return `https://uri.amap.com/marker?position=${lng},${lat}&name=${encodeURIComponent(cleanName || cleanAddr || 'Destination')}&callnative=1`;
    }
    return `https://ditu.amap.com/search?query=${encodeURIComponent([cleanName, cleanAddr].filter(Boolean).join(' ') || 'China')}`;
}

export function buildAppleMapsUrl(name: string, address?: string, lat?: number, lng?: number): string {
    const query = getCopyableEnglishAddress({ name, address }) || 'Travel';
    return `https://maps.apple.com/?q=${encodeURIComponent(query)}${hasCoords(lat, lng) ? `&ll=${lat},${lng}` : ''}`;
}

export function buildGeoUri(name: string, lat?: number, lng?: number): string {
    const label = encodeURIComponent(String(name || 'Destination').trim());
    return hasCoords(lat, lng) ? `geo:${lat},${lng}?q=${lat},${lng}(${label})` : `geo:0,0?q=${label}`;
}

export function buildGoogleMapsHotelUrl(place: PlaceAddressInput, stay?: HotelStayContext | null): string {
    const fallbackUrl = buildGoogleMapsUrl(place);
    return formatGoogleMapsHotelUrl(getCopyableEnglishAddress(place), place.lat, place.lng, fallbackUrl, stay ?? place.hotelStay);
}

export function getLocalPlaceName(place: PlaceAddressInput): string {
    const explicit = String(place.localName || '').trim();
    if (explicit) return explicit;
    const rawName = String(place.name || '').trim();
    const match = PAREN_ALIAS_RE.exec(rawName);
    if (match && hasNonLatinScript(match[2].trim())) return match[2].trim();
    return hasNonLatinScript(rawName) ? rawName : '';
}

export function getCopyableLocalAddress(place: PlaceAddressInput): string {
    const localName = getLocalPlaceName(place);
    const localAddr = String(place.addressLocal || '').trim();
    if (!localName || !localAddr) return localName || localAddr;
    return localAddr.includes(localName) ? localAddr : `${localName} ${localAddr}`;
}

export function buildPlaceMapLinks(place: PlaceAddressInput, stay?: HotelStayContext | null): PlaceMapLinks {
    const nameEn = getEnglishPlaceName(place);
    const addrEn = getEnglishFullAddress(place);
    const localName = getLocalPlaceName(place);
    const localAddr = String(place.addressLocal || '').trim();
    const isCn = isChinaDestination(place.destination, addrEn || place.address || localAddr);
    const effectiveStay = stay ?? place.hotelStay;
    return {
        primary: isCn ? 'amap' : 'google',
        googleMapsUrl: effectiveStay ? buildGoogleMapsHotelUrl(place, effectiveStay) : buildGoogleMapsUrl(place),
        amapUrl: buildAmapUrl(isCn ? (localName || nameEn || place.name || '') : (nameEn || place.name || ''), isCn ? (localAddr || addrEn || place.address) : (addrEn || place.address), place.lat, place.lng),
        appleMapsUrl: buildAppleMapsUrl(nameEn, addrEn, place.lat, place.lng),
        geoUri: buildGeoUri(nameEn || addrEn || place.destination || 'Destination', place.lat, place.lng)
    };
}

export function buildCopyAddressToastMessage(copiedText: string, lang: LangCode = currentLang()): string {
    return `${lang === 'en' ? 'Copied English address' : 'Đã sao chép địa chỉ tiếng Anh'}: ${copiedText}`;
}

export function buildCopyLocalAddressToastMessage(copiedText: string, lang: LangCode = currentLang()): string {
    return `${lang === 'en' ? 'Copied native address (Amap / DiDi)' : 'Đã sao chép tên & địa chỉ bản địa (Amap / DiDi)'}: ${copiedText}`;
}

export async function copyPlaceEnglishAddress(place: PlaceAddressInput, onNotify?: CommonNotifier): Promise<{ isCopied: boolean; text: string }> {
    const text = getCopyableEnglishAddress(place);
    if (!text) return { isCopied: false, text: '' };
    const isCopied = await copyToClipboard(text, { successMsg: buildCopyAddressToastMessage(text), shouldFallbackToTextToast: true, onNotify });
    return { isCopied, text };
}

export async function copyPlaceLocalAddress(place: PlaceAddressInput, onNotify?: CommonNotifier): Promise<{ isCopied: boolean; text: string }> {
    const text = getCopyableLocalAddress(place);
    if (!text) return { isCopied: false, text: '' };
    const isCopied = await copyToClipboard(text, { successMsg: buildCopyLocalAddressToastMessage(text), shouldFallbackToTextToast: true, onNotify });
    return { isCopied, text };
}
