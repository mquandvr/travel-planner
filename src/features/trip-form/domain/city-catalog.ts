import type { LangCode } from '../../../core';

export interface CityEntry {
    iata: string;
    vi: string;
    en: string;
    countryVi: string;
    countryEn: string;
    group: 'domestic' | 'intl';
    lat: number;
    lng: number;
    aliases: string[];
}

export const CITY_CATALOG: CityEntry[] = [
    { iata: 'SGN', vi: 'TP. Hồ Chí Minh', en: 'Ho Chi Minh City', countryVi: 'Việt Nam', countryEn: 'Vietnam', group: 'domestic', lat: 10.7769, lng: 106.7009, aliases: ['sai gon', 'hcm', 'tphcm', 'saigon', 'tan son nhat'] },
    { iata: 'HAN', vi: 'Hà Nội', en: 'Hanoi', countryVi: 'Việt Nam', countryEn: 'Vietnam', group: 'domestic', lat: 21.0285, lng: 105.8542, aliases: ['ha noi', 'hanoi', 'noi bai'] },
    { iata: 'DAD', vi: 'Đà Nẵng', en: 'Da Nang', countryVi: 'Việt Nam', countryEn: 'Vietnam', group: 'domestic', lat: 16.0544, lng: 108.2222, aliases: ['da nang', 'danang'] },
    { iata: 'PQC', vi: 'Phú Quốc', en: 'Phu Quoc', countryVi: 'Việt Nam', countryEn: 'Vietnam', group: 'domestic', lat: 10.227, lng: 103.9672, aliases: ['phu quoc'] },
    { iata: 'CXR', vi: 'Nha Trang', en: 'Nha Trang', countryVi: 'Việt Nam', countryEn: 'Vietnam', group: 'domestic', lat: 12.2388, lng: 109.1967, aliases: ['nha trang', 'cam ranh'] },
    { iata: 'DLI', vi: 'Đà Lạt', en: 'Da Lat', countryVi: 'Việt Nam', countryEn: 'Vietnam', group: 'domestic', lat: 11.9404, lng: 108.4583, aliases: ['da lat', 'dalat', 'lien khuong'] },
    { iata: 'HUI', vi: 'Huế', en: 'Hue', countryVi: 'Việt Nam', countryEn: 'Vietnam', group: 'domestic', lat: 16.4637, lng: 107.5909, aliases: ['hue', 'phu bai'] },
    { iata: 'UIH', vi: 'Quy Nhơn', en: 'Quy Nhon', countryVi: 'Việt Nam', countryEn: 'Vietnam', group: 'domestic', lat: 13.782, lng: 109.2197, aliases: ['quy nhon', 'phu cat'] },
    { iata: 'VCA', vi: 'Cần Thơ', en: 'Can Tho', countryVi: 'Việt Nam', countryEn: 'Vietnam', group: 'domestic', lat: 10.0452, lng: 105.7469, aliases: ['can tho'] },
    { iata: 'HPH', vi: 'Hải Phòng', en: 'Hai Phong', countryVi: 'Việt Nam', countryEn: 'Vietnam', group: 'domestic', lat: 20.8449, lng: 106.6881, aliases: ['hai phong', 'cat bi'] },

    { iata: 'PVG', vi: 'Thượng Hải', en: 'Shanghai', countryVi: 'Trung Quốc', countryEn: 'China', group: 'intl', lat: 31.2304, lng: 121.4737, aliases: ['thuong hai', 'shanghai', 'sha', 'pudong'] },
    { iata: 'PEK', vi: 'Bắc Kinh', en: 'Beijing', countryVi: 'Trung Quốc', countryEn: 'China', group: 'intl', lat: 39.9042, lng: 116.4074, aliases: ['bac kinh', 'beijing', 'pkx'] },
    { iata: 'CAN', vi: 'Quảng Châu', en: 'Guangzhou', countryVi: 'Trung Quốc', countryEn: 'China', group: 'intl', lat: 23.1291, lng: 113.2644, aliases: ['quang chau', 'guangzhou'] },
    { iata: 'TFU', vi: 'Thành Đô', en: 'Chengdu', countryVi: 'Trung Quốc', countryEn: 'China', group: 'intl', lat: 30.5728, lng: 104.0668, aliases: ['thanh do', 'chengdu'] },
    { iata: 'HKG', vi: 'Hồng Kông', en: 'Hong Kong', countryVi: 'Trung Quốc', countryEn: 'Hong Kong', group: 'intl', lat: 22.3193, lng: 114.1694, aliases: ['hong kong', 'hongkong'] },
    { iata: 'TPE', vi: 'Đài Bắc', en: 'Taipei', countryVi: 'Đài Loan', countryEn: 'Taiwan', group: 'intl', lat: 25.033, lng: 121.5654, aliases: ['dai bac', 'dai loan', 'taipei', 'taiwan'] },
    { iata: 'NRT', vi: 'Tokyo', en: 'Tokyo', countryVi: 'Nhật Bản', countryEn: 'Japan', group: 'intl', lat: 35.6762, lng: 139.6503, aliases: ['tokyo', 'nhat ban', 'japan', 'narita', 'hnd', 'haneda'] },
    { iata: 'KIX', vi: 'Osaka', en: 'Osaka', countryVi: 'Nhật Bản', countryEn: 'Japan', group: 'intl', lat: 34.6937, lng: 135.5023, aliases: ['osaka', 'kansai'] },
    { iata: 'ICN', vi: 'Seoul', en: 'Seoul', countryVi: 'Hàn Quốc', countryEn: 'South Korea', group: 'intl', lat: 37.5665, lng: 126.978, aliases: ['seoul', 'han quoc', 'korea', 'incheon'] },
    { iata: 'PUS', vi: 'Busan', en: 'Busan', countryVi: 'Hàn Quốc', countryEn: 'South Korea', group: 'intl', lat: 35.1796, lng: 129.0756, aliases: ['busan'] },
    { iata: 'BKK', vi: 'Bangkok', en: 'Bangkok', countryVi: 'Thái Lan', countryEn: 'Thailand', group: 'intl', lat: 13.7563, lng: 100.5018, aliases: ['bangkok', 'thai lan', 'thailand', 'dmk'] },
    { iata: 'HKT', vi: 'Phuket', en: 'Phuket', countryVi: 'Thái Lan', countryEn: 'Thailand', group: 'intl', lat: 7.8804, lng: 98.3923, aliases: ['phuket'] },
    { iata: 'CNX', vi: 'Chiang Mai', en: 'Chiang Mai', countryVi: 'Thái Lan', countryEn: 'Thailand', group: 'intl', lat: 18.7883, lng: 98.9853, aliases: ['chiang mai'] },
    { iata: 'SIN', vi: 'Singapore', en: 'Singapore', countryVi: 'Singapore', countryEn: 'Singapore', group: 'intl', lat: 1.3521, lng: 103.8198, aliases: ['singapore', 'changi'] },
    { iata: 'KUL', vi: 'Kuala Lumpur', en: 'Kuala Lumpur', countryVi: 'Malaysia', countryEn: 'Malaysia', group: 'intl', lat: 3.139, lng: 101.6869, aliases: ['kuala lumpur', 'malaysia'] },
    { iata: 'DPS', vi: 'Bali', en: 'Bali', countryVi: 'Indonesia', countryEn: 'Indonesia', group: 'intl', lat: -8.4095, lng: 115.1889, aliases: ['bali', 'denpasar', 'indonesia'] },
    { iata: 'SYD', vi: 'Sydney', en: 'Sydney', countryVi: 'Úc', countryEn: 'Australia', group: 'intl', lat: -33.8688, lng: 151.2093, aliases: ['sydney', 'uc', 'australia'] },
    { iata: 'CDG', vi: 'Paris', en: 'Paris', countryVi: 'Pháp', countryEn: 'France', group: 'intl', lat: 48.8566, lng: 2.3522, aliases: ['paris', 'phap', 'france'] }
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
