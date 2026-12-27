import type { LangCode } from '../types/models';
import { hasStreetAddress, sanitizeAddressText, sanitizeAreaText } from './address.helper';
import { stripDiacritics } from './bilingual.helper';

const PROTECTED_BRANDS = ['InterContinental', 'McDonald', 'MacBook', 'iPhone', 'iPad', 'YouTube', 'TikTok', 'eSIM', 'WiFi'];

const COUNTRY_RULES: Array<[RegExp, string, string]> = [
    [/\b(shanghai|thuong hai|beijing|bac kinh|guangzhou|quang chau|shenzhen|tham quyen|chengdu|thanh do|chongqing|trung khanh|hangzhou|hang chau|xi'?an|tay an|suzhou|to chau|nanjing|nam kinh|kunming|con minh|lijiang|le giang|zhangjiajie|truong gia gioi|guilin|que lam|sanya|tam a|xiamen|ha mon|harbin|cap nhi tan)\b/i, 'Trung Quốc', 'China'],
    [/\b(ha noi|hanoi|ho chi minh|sai gon|hcmc|tphcm|da nang|danang|phu quoc|nha trang|da lat|dalat|hue|hoi an|ha long|sa pa|sapa|ninh binh|can tho|hai phong|vung tau|quy nhon|mui ne|phan thiet|con dao|ha giang|moc chau|buon ma thuot|pleiku|tuy hoa|vinh|dong hoi|thanh hoa)\b/i, 'Việt Nam', 'Vietnam'],
    [/\b(tokyo|osaka|kyoto|sapporo|fukuoka|nagoya|okinawa|naha|yokohama|hiroshima)\b/i, 'Nhật Bản', 'Japan'],
    [/\b(seoul|busan|jeju|incheon|daegu|gyeongju)\b/i, 'Hàn Quốc', 'South Korea'],
    [/\b(bangkok|phuket|chiang mai|pattaya|krabi|koh samui)\b/i, 'Thái Lan', 'Thailand'],
    [/\b(singapore)\b/i, 'Singapore', 'Singapore'],
    [/\b(kuala lumpur|penang|langkawi|malacca|kota kinabalu)\b/i, 'Malaysia', 'Malaysia'],
    [/\b(bali|denpasar|jakarta|yogyakarta)\b/i, 'Indonesia', 'Indonesia'],
    [/\b(taipei|dai bac|kaohsiung|cao hung|taichung|dai trung)\b/i, 'Đài Loan', 'Taiwan'],
    [/\b(hong kong|hongkong|macau|ma cao)\b/i, 'Hồng Kông', 'Hong Kong'],
    [/\b(paris|lyon|nice)\b/i, 'Pháp', 'France'],
    [/\b(london|edinburgh|manchester)\b/i, 'Vương quốc Anh', 'United Kingdom'],
    [/\b(sydney|melbourne|brisbane|perth)\b/i, 'Úc', 'Australia'],
    [/\b(new york|los angeles|san francisco|las vegas|chicago|seattle)\b/i, 'Mỹ', 'United States'],
    [/\b(frankfurt|munich|berlin)\b/i, 'Đức', 'Germany'],
    [/\b(dubai|abu dhabi)\b/i, 'UAE', 'United Arab Emirates'],
    [/\b(doha)\b/i, 'Qatar', 'Qatar'],
    [/\b(istanbul)\b/i, 'Thổ Nhĩ Kỳ', 'Turkey'],
    [/\b(phnom penh|siem reap)\b/i, 'Campuchia', 'Cambodia'],
    [/\b(vientiane|vieng chan|luang prabang)\b/i, 'Lào', 'Laos'],
    [/\b(manila|cebu)\b/i, 'Philippines', 'Philippines']
];

export function formatPlaceTitle(rawTitle: string | undefined | null): string {
    const trimmed = String(rawTitle || '').replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
    if (!trimmed) return '';
    const tokens: string[] = [];
    let masked = trimmed;
    for (const brand of PROTECTED_BRANDS) {
        const re = new RegExp(brand, 'g');
        if (re.test(masked)) {
            const key = `\uE000${tokens.length}\uE001`;
            tokens.push(brand);
            masked = masked.replace(re, key);
        }
    }
    const spaced = masked
        .replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2')
        .replace(/(\p{Lu}{2,})(\p{Lu}\p{Ll})/gu, '$1 $2')
        .replace(/(\p{Ll})(\uE000)/gu, '$1 $2')
        .replace(/(\uE001)(\p{Lu})/gu, '$1 $2')
        .replace(/\s+/g, ' ')
        .trim();
    let restored = spaced;
    tokens.forEach((brand, idx) => {
        restored = restored.replaceAll(`\uE000${idx}\uE001`, brand);
    });
    return restored;
}

export function inferDestinationCountry(destination: string | undefined, lang: LangCode = 'vi'): string {
    const norm = stripDiacritics(String(destination || '').trim()).toLowerCase();
    if (!norm) return '';
    for (const [re, viName, enName] of COUNTRY_RULES) {
        if (re.test(norm)) return lang === 'en' ? enName : viName;
    }
    return '';
}

export interface HotelAddressFallbackInput {
    address?: string;
    area?: string;
    district?: string;
    destination?: string;
    country?: string;
    lat?: number;
    lng?: number;
    lang?: LangCode;
}

function appendUniquePart(parts: string[], candidate: string): void {
    const clean = candidate.trim();
    const norm = stripDiacritics(clean).toLowerCase();
    if (parts.some(p => {
        const pNorm = stripDiacritics(p).toLowerCase();
        return pNorm === norm || pNorm.includes(norm) || (norm.length > 4 && norm.includes(pNorm));
    })) return;
    parts.push(clean);
}

export function formatHotelFallbackAddress(input: HotelAddressFallbackInput): string {
    const lang = input.lang ?? 'vi';
    const dest = String(input.destination || '').trim();
    const country = String(input.country || '').trim() || inferDestinationCountry(dest, lang);
    const cleanAddr = sanitizeAddressText(input.address, dest);
    const cleanArea = sanitizeAreaText(input.area, dest);
    const cleanDistrict = sanitizeAreaText(input.district, dest);

    if (cleanAddr && hasStreetAddress(cleanAddr, dest)) {
        const parts = [cleanAddr];
        if (dest) appendUniquePart(parts, dest);
        return parts.join(', ');
    }

    const hasSpecificDistrict = Boolean(cleanDistrict && cleanDistrict.toLowerCase() !== dest.toLowerCase());
    const hasSpecificArea = Boolean(cleanArea && cleanArea.toLowerCase() !== dest.toLowerCase());
    const parts: string[] = [];
    if (hasSpecificDistrict) appendUniquePart(parts, cleanDistrict);
    if (hasSpecificArea) appendUniquePart(parts, cleanArea);
    if (cleanAddr && cleanAddr.toLowerCase() !== dest.toLowerCase()) appendUniquePart(parts, cleanAddr);
    if (dest) appendUniquePart(parts, dest);
    if (country) appendUniquePart(parts, country);

    const hasValidCoords = typeof input.lat === 'number' && typeof input.lng === 'number'
        && Number.isFinite(input.lat) && Number.isFinite(input.lng) && (input.lat !== 0 || input.lng !== 0);

    if (parts.length <= 1) {
        const centralLabel = lang === 'en' ? 'Central District' : 'Khu vực trung tâm';
        if (dest) {
            parts.unshift(centralLabel);
        } else if (hasValidCoords) {
            return `${input.lat!.toFixed(4)}, ${input.lng!.toFixed(4)}`;
        }
    }

    const base = parts.join(', ');
    if (base && hasValidCoords && !hasSpecificDistrict && !hasSpecificArea) {
        return `${base} · ${input.lat!.toFixed(4)}, ${input.lng!.toFixed(4)}`;
    }
    return base;
}
