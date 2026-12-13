import type { LangCode } from '../../../core';

export interface CityEntry {
    iata: string;
    vi: string;
    en: string;
    countryVi: string;
    countryEn: string;
    group: 'domestic' | 'intl';
    aliases: string[];
}

export const CITY_CATALOG: CityEntry[] = [
    { iata: 'SGN', vi: 'TP. Hồ Chí Minh', en: 'Ho Chi Minh City', countryVi: 'Việt Nam', countryEn: 'Vietnam', group: 'domestic', aliases: ['sai gon', 'hcm', 'tphcm', 'saigon', 'tan son nhat'] },
    { iata: 'HAN', vi: 'Hà Nội', en: 'Hanoi', countryVi: 'Việt Nam', countryEn: 'Vietnam', group: 'domestic', aliases: ['ha noi', 'hanoi', 'noi bai'] },
    { iata: 'DAD', vi: 'Đà Nẵng', en: 'Da Nang', countryVi: 'Việt Nam', countryEn: 'Vietnam', group: 'domestic', aliases: ['da nang', 'danang'] },
    { iata: 'PQC', vi: 'Phú Quốc', en: 'Phu Quoc', countryVi: 'Việt Nam', countryEn: 'Vietnam', group: 'domestic', aliases: ['phu quoc'] },
    { iata: 'CXR', vi: 'Nha Trang', en: 'Nha Trang', countryVi: 'Việt Nam', countryEn: 'Vietnam', group: 'domestic', aliases: ['nha trang', 'cam ranh'] },
    { iata: 'DLI', vi: 'Đà Lạt', en: 'Da Lat', countryVi: 'Việt Nam', countryEn: 'Vietnam', group: 'domestic', aliases: ['da lat', 'dalat', 'lien khuong'] },
    { iata: 'HUI', vi: 'Huế', en: 'Hue', countryVi: 'Việt Nam', countryEn: 'Vietnam', group: 'domestic', aliases: ['hue', 'phu bai'] },
    { iata: 'UIH', vi: 'Quy Nhơn', en: 'Quy Nhon', countryVi: 'Việt Nam', countryEn: 'Vietnam', group: 'domestic', aliases: ['quy nhon', 'phu cat'] },
    { iata: 'VCA', vi: 'Cần Thơ', en: 'Can Tho', countryVi: 'Việt Nam', countryEn: 'Vietnam', group: 'domestic', aliases: ['can tho'] },
    { iata: 'HPH', vi: 'Hải Phòng', en: 'Hai Phong', countryVi: 'Việt Nam', countryEn: 'Vietnam', group: 'domestic', aliases: ['hai phong', 'cat bi'] },

    { iata: 'PVG', vi: 'Thượng Hải', en: 'Shanghai', countryVi: 'Trung Quốc', countryEn: 'China', group: 'intl', aliases: ['thuong hai', 'shanghai', 'sha', 'pudong'] },
    { iata: 'PEK', vi: 'Bắc Kinh', en: 'Beijing', countryVi: 'Trung Quốc', countryEn: 'China', group: 'intl', aliases: ['bac kinh', 'beijing', 'pkx'] },
    { iata: 'CAN', vi: 'Quảng Châu', en: 'Guangzhou', countryVi: 'Trung Quốc', countryEn: 'China', group: 'intl', aliases: ['quang chau', 'guangzhou'] },
    { iata: 'TFU', vi: 'Thành Đô', en: 'Chengdu', countryVi: 'Trung Quốc', countryEn: 'China', group: 'intl', aliases: ['thanh do', 'chengdu'] },
    { iata: 'HKG', vi: 'Hồng Kông', en: 'Hong Kong', countryVi: 'Trung Quốc', countryEn: 'Hong Kong', group: 'intl', aliases: ['hong kong', 'hongkong'] },
    { iata: 'TPE', vi: 'Đài Bắc', en: 'Taipei', countryVi: 'Đài Loan', countryEn: 'Taiwan', group: 'intl', aliases: ['dai bac', 'dai loan', 'taipei', 'taiwan'] },
    { iata: 'NRT', vi: 'Tokyo', en: 'Tokyo', countryVi: 'Nhật Bản', countryEn: 'Japan', group: 'intl', aliases: ['tokyo', 'nhat ban', 'japan', 'narita', 'hnd', 'haneda'] },
    { iata: 'KIX', vi: 'Osaka', en: 'Osaka', countryVi: 'Nhật Bản', countryEn: 'Japan', group: 'intl', aliases: ['osaka', 'kansai', 'kyoto'] },
    { iata: 'ICN', vi: 'Seoul', en: 'Seoul', countryVi: 'Hàn Quốc', countryEn: 'South Korea', group: 'intl', aliases: ['seoul', 'han quoc', 'korea', 'incheon'] },
    { iata: 'PUS', vi: 'Busan', en: 'Busan', countryVi: 'Hàn Quốc', countryEn: 'South Korea', group: 'intl', aliases: ['busan'] },
    { iata: 'BKK', vi: 'Bangkok', en: 'Bangkok', countryVi: 'Thái Lan', countryEn: 'Thailand', group: 'intl', aliases: ['bangkok', 'thai lan', 'thailand', 'dmk'] },
    { iata: 'HKT', vi: 'Phuket', en: 'Phuket', countryVi: 'Thái Lan', countryEn: 'Thailand', group: 'intl', aliases: ['phuket'] },
    { iata: 'CNX', vi: 'Chiang Mai', en: 'Chiang Mai', countryVi: 'Thái Lan', countryEn: 'Thailand', group: 'intl', aliases: ['chiang mai'] },
    { iata: 'SIN', vi: 'Singapore', en: 'Singapore', countryVi: 'Singapore', countryEn: 'Singapore', group: 'intl', aliases: ['singapore', 'changi'] },
    { iata: 'KUL', vi: 'Kuala Lumpur', en: 'Kuala Lumpur', countryVi: 'Malaysia', countryEn: 'Malaysia', group: 'intl', aliases: ['kuala lumpur', 'malaysia'] },
    { iata: 'DPS', vi: 'Bali', en: 'Bali', countryVi: 'Indonesia', countryEn: 'Indonesia', group: 'intl', aliases: ['bali', 'denpasar', 'indonesia'] },
    { iata: 'SYD', vi: 'Sydney', en: 'Sydney', countryVi: 'Úc', countryEn: 'Australia', group: 'intl', aliases: ['sydney', 'uc', 'australia'] },
    { iata: 'CDG', vi: 'Paris', en: 'Paris', countryVi: 'Pháp', countryEn: 'France', group: 'intl', aliases: ['paris', 'phap', 'france'] }
];

export function normalizeCityText(str: string): string {
    return String(str || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .trim();
}

export function getCityLabel(entry: CityEntry, lang: LangCode): string {
    return lang === 'en' ? entry.en : entry.vi;
}

export function getCityCountry(entry: CityEntry, lang: LangCode): string {
    return lang === 'en' ? entry.countryEn : entry.countryVi;
}

export function searchCities(query: string): CityEntry[] {
    const q = normalizeCityText(query);
    if (!q) return CITY_CATALOG;
    return CITY_CATALOG.filter(c => {
        if (c.iata.toLowerCase().includes(q)) return true;
        if (normalizeCityText(c.vi).includes(q)) return true;
        if (normalizeCityText(c.en).includes(q)) return true;
        if (normalizeCityText(c.countryVi).includes(q)) return true;
        if (normalizeCityText(c.countryEn).includes(q)) return true;
        return c.aliases.some(a => normalizeCityText(a).includes(q));
    });
}

export function findCityEntry(value: string): CityEntry | null {
    const q = normalizeCityText(value);
    if (!q) return null;
    const exact = CITY_CATALOG.find(c =>
        normalizeCityText(c.vi) === q
        || normalizeCityText(c.en) === q
        || c.iata.toLowerCase() === q
        || c.aliases.some(a => normalizeCityText(a) === q)
    );
    if (exact) return exact;
    return CITY_CATALOG.find(c =>
        normalizeCityText(c.vi).includes(q)
        || normalizeCityText(c.en).includes(q)
        || c.aliases.some(a => normalizeCityText(a).includes(q))
    ) || null;
}

export function resolveValidCity(rawValue: string, fallback: string, lang: LangCode): string {
    const hit = findCityEntry(rawValue);
    if (hit) return getCityLabel(hit, lang);
    const trimmed = String(rawValue || '').trim();
    return trimmed.length >= 2 ? trimmed : fallback;
}
