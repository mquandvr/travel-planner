import type { LangCode } from '../../../core';
import { buildDomesticCityCatalog } from './city-domestic.data';
import { buildIntlCityCatalog } from './city-intl.data';

export type CityRegion = 'domestic' | 'east-asia' | 'southeast-asia' | 'global';

export interface CityEntry {
    iata: string;
    altIatas: string[];
    vi: string;
    en: string;
    countryVi: string;
    countryEn: string;
    airportVi: string;
    airportEn: string;
    group: 'domestic' | 'intl';
    region: CityRegion;
    lat: number;
    lng: number;
    aliases: string[];
    hasAirport: boolean;
    nearestAirportIata?: string;
}

export interface CityDropdownResult {
    items: CityEntry[];
    totalMatches: number;
    hasMore: boolean;
}

export interface TransportModeSuggestion {
    primaryMode: 'flight' | 'train' | 'road';
    hasDirectAirport: boolean;
    nearestOriginIata: string;
    nearestDestIata: string;
    noteVi: string;
    noteEn: string;
}

export const CITY_REGION_ORDER: readonly CityRegion[] = [
    'domestic',
    'east-asia',
    'southeast-asia',
    'global'
];

export const DEFAULT_DROPDOWN_LIMIT = 36;

export const CITY_CATALOG: CityEntry[] = [
    ...buildDomesticCityCatalog(),
    ...buildIntlCityCatalog()
];

interface IndexedCity {
    entry: CityEntry;
    order: number;
    codes: string[];
    viNorm: string;
    enNorm: string;
    countryViNorm: string;
    countryEnNorm: string;
    airportViNorm: string;
    airportEnNorm: string;
    aliasesNorm: string[];
    combinedNorm: string;
}

export function normalizeCityText(str: string): string {
    return String(str || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/\s+/g, ' ')
        .trim();
}

const CITY_INDEX: readonly IndexedCity[] = CITY_CATALOG.map((entry, order) => {
    const codes = entry.hasAirport
        ? [entry.iata, ...entry.altIatas].map(c => c.toLowerCase())
        : [];
    const viNorm = normalizeCityText(entry.vi);
    const enNorm = normalizeCityText(entry.en);
    const countryViNorm = normalizeCityText(entry.countryVi);
    const countryEnNorm = normalizeCityText(entry.countryEn);
    const airportViNorm = normalizeCityText(entry.airportVi);
    const airportEnNorm = normalizeCityText(entry.airportEn);
    const aliasesNorm = entry.aliases.map(normalizeCityText);
    const combinedNorm = [
        ...codes,
        viNorm,
        enNorm,
        countryViNorm,
        countryEnNorm,
        airportViNorm,
        airportEnNorm,
        ...aliasesNorm
    ].filter(Boolean).join(' ');
    return {
        entry,
        order,
        codes,
        viNorm,
        enNorm,
        countryViNorm,
        countryEnNorm,
        airportViNorm,
        airportEnNorm,
        aliasesNorm,
        combinedNorm
    };
});

export function getCityLabel(entry: CityEntry, lang: LangCode): string {
    return lang === 'en' ? entry.en : entry.vi;
}

export function getCityCountry(entry: CityEntry, lang: LangCode): string {
    return lang === 'en' ? entry.countryEn : entry.countryVi;
}

export function getCityAirport(entry: CityEntry, lang: LangCode): string {
    return lang === 'en' ? entry.airportEn : entry.airportVi;
}

export function formatCityCodeBadge(entry: CityEntry): string {
    if (!entry.hasAirport) return `~${entry.iata}`;
    return entry.altIatas.length > 0 ? `${entry.iata}/${entry.altIatas[0]}` : entry.iata;
}

function scoreCityMatch(item: IndexedCity, q: string, tokens: string[]): number {
    if (item.codes.includes(q)) return item.codes[0] === q ? 1000 : 960;
    if (item.viNorm === q || item.enNorm === q) return 920;
    if (item.aliasesNorm.includes(q)) return 860;
    if (item.codes.some(code => code.startsWith(q))) return 820;
    if (item.viNorm.startsWith(q) || item.enNorm.startsWith(q)) return 760;
    if (item.airportViNorm.includes(q) || item.airportEnNorm.includes(q)) return 680;
    if (item.viNorm.includes(q) || item.enNorm.includes(q) || item.aliasesNorm.some(a => a.includes(q))) return 620;
    if (item.countryViNorm.includes(q) || item.countryEnNorm.includes(q)) return 520;
    if (tokens.length > 1 && tokens.every(tok => item.combinedNorm.includes(tok))) return 460;
    return 0;
}

function buildBalancedDefaultCities(limit: number): CityEntry[] {
    if (limit >= CITY_CATALOG.length) return CITY_CATALOG;
    const regionPools = CITY_REGION_ORDER.map(region => CITY_CATALOG.filter(c => c.region === region));
    const quotas = [
        Math.round(limit * 0.45),
        Math.round(limit * 0.22),
        Math.round(limit * 0.17),
        Math.max(1, limit - Math.round(limit * 0.45) - Math.round(limit * 0.22) - Math.round(limit * 0.17))
    ];
    const picked: CityEntry[] = [];
    regionPools.forEach((pool, idx) => {
        picked.push(...pool.slice(0, quotas[idx]));
    });
    return picked.slice(0, limit);
}

export function searchCities(query: string, limit?: number): CityEntry[] {
    const q = normalizeCityText(query);
    if (!q) return typeof limit === 'number' ? buildBalancedDefaultCities(limit) : CITY_CATALOG;
    const tokens = q.split(' ');
    const scored: { entry: CityEntry; score: number; order: number }[] = [];
    for (const item of CITY_INDEX) {
        const score = scoreCityMatch(item, q, tokens);
        if (score > 0) scored.push({ entry: item.entry, score, order: item.order });
    }
    scored.sort((a, b) => (b.score - a.score) || (a.order - b.order));
    const entries = scored.map(s => s.entry);
    return typeof limit === 'number' ? entries.slice(0, limit) : entries;
}

export function filterCitiesForDropdown(query: string, limit = DEFAULT_DROPDOWN_LIMIT): CityDropdownResult {
    const q = normalizeCityText(query);
    if (!q) {
        const items = buildBalancedDefaultCities(limit);
        return {
            items,
            totalMatches: CITY_CATALOG.length,
            hasMore: items.length < CITY_CATALOG.length
        };
    }
    const matched = searchCities(q);
    return {
        items: matched.slice(0, limit),
        totalMatches: matched.length,
        hasMore: matched.length > limit
    };
}

export function findCityEntry(value: string): CityEntry | null {
    const q = normalizeCityText(value);
    if (!q) return null;
    const exact = CITY_INDEX.find(item =>
        item.viNorm === q
        || item.enNorm === q
        || item.codes.includes(q)
        || item.aliasesNorm.includes(q)
    );
    if (exact) return exact.entry;
    if (q.length < 2) return null;
    const partial = CITY_INDEX.find(item =>
        item.viNorm.includes(q)
        || item.enNorm.includes(q)
        || item.airportViNorm.includes(q)
        || item.airportEnNorm.includes(q)
        || item.aliasesNorm.some(a => a.includes(q))
    );
    return partial ? partial.entry : null;
}

export function resolveValidCity(rawValue: string, fallback: string, lang: LangCode): string {
    const hit = findCityEntry(rawValue);
    if (hit) return getCityLabel(hit, lang);
    const trimmed = String(rawValue || '').trim();
    return trimmed.length >= 2 ? trimmed : fallback;
}

const RAIL_FRIENDLY_NO_AIRPORT_NAMES = new Set([
    'sa pa', 'ninh binh', 'hoi an', 'mui ne (phan thiet)',
    'suzhou', 'kyoto', 'hakone', 'gyeongju', 'gangneung', 'ayutthaya'
]);

export function suggestTransportForRoute(origin: string, destination: string): TransportModeSuggestion {
    const origEntry = findCityEntry(origin);
    const destEntry = findCityEntry(destination);
    const hasOriginAirport = origEntry ? origEntry.hasAirport : true;
    const hasDestAirport = destEntry ? destEntry.hasAirport : true;
    const nearestOriginIata = origEntry?.nearestAirportIata || origEntry?.iata || '';
    const nearestDestIata = destEntry?.nearestAirportIata || destEntry?.iata || '';

    if (hasOriginAirport && hasDestAirport) {
        return {
            primaryMode: 'flight',
            hasDirectAirport: true,
            nearestOriginIata,
            nearestDestIata,
            noteVi: 'Có sân bay trực tiếp, hỗ trợ máy bay hoặc tàu hỏa.',
            noteEn: 'Direct airport available; flights or rail supported.'
        };
    }

    const noAirportEntry = !hasDestAirport ? destEntry! : origEntry!;
    const normName = normalizeCityText(noAirportEntry.en);
    const primaryMode = RAIL_FRIENDLY_NO_AIRPORT_NAMES.has(normName) ? 'train' : 'road';
    const hubCode = noAirportEntry.iata;
    return {
        primaryMode,
        hasDirectAirport: false,
        nearestOriginIata,
        nearestDestIata,
        noteVi: `${noAirportEntry.vi} chưa có sân bay trực tiếp. Gợi ý tàu hỏa/xe khách hoặc bay tới sân bay gần nhất (${hubCode}) rồi trung chuyển.`,
        noteEn: `${noAirportEntry.en} has no direct airport. Suggested: train/coach or fly to nearest airport (${hubCode}) and transfer.`
    };
}
