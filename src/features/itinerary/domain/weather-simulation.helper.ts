import type { CityWeatherReport, DailyWeatherSummary, LangCode, TripWeatherData } from '../../../core';

import { WEATHER_PATTERNS_EN, WEATHER_PATTERNS_VI } from './weather-simulation.data';

function hashSeed(input: string): number {
    let h = 2166136261;
    for (let i = 0; i < input.length; i++) {
        h ^= input.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return Math.abs(h);
}

function enumerateIsoDates(startIso: string, endIso: string, maxDays = 14): string[] {
    const out: string[] = [];
    const s = new Date(`${startIso}T00:00:00Z`);
    const e = new Date(`${endIso}T00:00:00Z`);
    if (Number.isNaN(s.getTime())) return out;
    const total = Number.isNaN(e.getTime())
        ? 4
        : Math.max(1, Math.min(maxDays, Math.round((e.getTime() - s.getTime()) / 86400000) + 1));
    for (let i = 0; i < total; i++) {
        out.push(new Date(s.getTime() + i * 86400000).toISOString().slice(0, 10));
    }
    return out;
}

function buildCitySimulatedWeather(
    city: string,
    dates: string[],
    lat: number,
    lang: LangCode
): CityWeatherReport {
    const isEn = lang === 'en';
    const rawMonth = Number((dates[0] || '').split('-')[1]) || 6;
    const isSouthern = Number.isFinite(lat) && lat < 0;
    const seasonMonth = isSouthern ? ((rawMonth + 5) % 12) + 1 : rawMonth;
    const absLat = Math.abs(lat || 16);
    const isTropical = absLat < 22;
    const isSubarctic = absLat >= 45;
    const isWinter = seasonMonth <= 2 || seasonMonth >= 11;
    const isSpringAutumn = (seasonMonth >= 3 && seasonMonth <= 5) || (seasonMonth >= 9 && seasonMonth <= 10);
    const cityNorm = String(city || '').toLowerCase();
    const isEastChinaColdWinter = isWinter && /(shanghai|thượng hải|thuong hai|suzhou|tô châu|to chau|hangzhou|hàng châu|hang chau|nanjing|nam kinh|wuxi|vô tích)/.test(cityNorm);
    const isNorthEastAsiaFreeze = isWinter && /(beijing|bắc kinh|tianjin|thiên tân|xi'an|tây an|seoul|gangneung|sapporo|hokkaido)/.test(cityNorm);

    const baseMin = isTropical
        ? (isWinter ? 21 : 25)
        : isNorthEastAsiaFreeze
            ? -6
            : isEastChinaColdWinter
                ? 1
                : isSubarctic && isWinter
                    ? -5
                    : (isWinter ? 5 : isSpringAutumn ? 15 : 23);

    const baseMax = isTropical
        ? (isWinter ? 28 : 33)
        : isNorthEastAsiaFreeze
            ? 3
            : isEastChinaColdWinter
                ? 10
                : isSubarctic && isWinter
                    ? 2
                    : (isWinter ? 13 : isSpringAutumn ? 23 : 31);

    const baseRain = isTropical && seasonMonth >= 9 && seasonMonth <= 11 ? 42 : isWinter && !isTropical ? 26 : 22;

    const allPatterns = isEn ? WEATHER_PATTERNS_EN : WEATHER_PATTERNS_VI;
    const avgTemp = (baseMin + baseMax) / 2;
    const patterns = allPatterns.filter(p => {
        if (isTropical && (p.id === 'sleet' || p.id === 'light-snow' || p.id === 'heavy-snow' || p.id === 'freezing-wind')) {
            return false;
        }
        const isPassMin = p.minBaseTemp === undefined || avgTemp >= p.minBaseTemp;
        const isPassMax = p.maxBaseTemp === undefined || avgTemp <= p.maxBaseTemp;
        return isPassMin && isPassMax;
    });

    const days: DailyWeatherSummary[] = dates.map((date, idx) => {
        const seed = hashSeed(`${city.toLowerCase()}|${date}|${idx}`);
        const patIndex = Math.abs((seed ^ (idx * 2654435761)) + idx * 3) % patterns.length;
        const pat = patterns[patIndex];

        const wave = ((seed >> 3) % 3) - 1;
        const minC = Math.round(baseMin + pat.tempDelta + wave);
        const maxC = Math.max(minC + 4, Math.round(baseMax + pat.tempDelta + (wave === -1 ? 0 : wave)));
        const rainProb = Math.max(5, Math.min(85, baseRain + pat.rainDelta + ((seed >> 5) % 11) - 5));
        const windSpeedKmh = Math.max(6, Math.min(28, 10 + (seed % 14) + (pat.rainDelta > 10 ? 4 : 0)));
        const humidityPct = Math.max(42, Math.min(92, (isTropical ? 68 : 56) + Math.round(pat.rainDelta * 0.4) + ((seed >> 2) % 9) - 4));

        return {
            date,
            minC,
            maxC,
            rainProb,
            windSpeedKmh,
            humidityPct,
            condition: pat.condition,
            icon: pat.icon,
            source: 'seasonal',
            hourly: [8, 10, 12, 15, 18, 20].map(h => {
                const factor = h === 15 ? 0.96 : h === 12 ? 0.88 : h === 18 ? 0.62 : h === 10 ? 0.56 : 0.28;
                return {
                    hour: `${String(h).padStart(2, '0')}:00`,
                    tempC: Math.round(minC + (maxC - minC) * factor),
                    rainProb: Math.max(5, Math.min(90, rainProb + (h >= 15 && h <= 18 ? 6 : -4))),
                    condition: pat.condition,
                    icon: pat.icon
                };
            })
        };
    });

    const first = days[0];
    const avgMinC = Math.round(days.reduce((s, d) => s + d.minC, 0) / Math.max(1, days.length));
    const avgMaxC = Math.round(days.reduce((s, d) => s + d.maxC, 0) / Math.max(1, days.length));
    const rainyCount = days.filter(d => d.rainProb >= 35).length;

    return {
        city,
        currentTempC: first ? Math.round((first.minC + first.maxC) / 2) : Math.round((baseMin + baseMax) / 2),
        currentCondition: first?.condition || patterns[0].condition,
        currentIcon: first?.icon || 'partlyCloudy',
        currentHumidityPct: first?.humidityPct ?? 65,
        currentWindKmh: first?.windSpeedKmh ?? 12,
        historicalNote: isEn
            ? `Seasonal pattern for month ${rawMonth}: ${avgMinC}–${avgMaxC}°C with natural day-to-day shifts.`
            : `Khí hậu tháng ${rawMonth} đặc trưng: ${avgMinC}–${avgMaxC}°C, thay đổi tự nhiên theo từng ngày.`,
        avgMinC,
        avgMaxC,
        rainyDaysHint: rainyCount > 0
            ? (isEn ? `~${rainyCount} day(s) with possible light showers` : `Khoảng ${rainyCount} ngày có thể mưa rào nhẹ`)
            : (isEn ? 'Mostly dry & clear' : 'Đa số khô ráo, ít mưa'),
        days
    };
}

export interface WeatherSimulationParams {
    origin: string;
    destination: string;
    departDate: string;
    returnDate: string;
    destLat: number;
    originLat: number;
    lang: LangCode;
}

export function generateSimulatedTripWeather(params: WeatherSimulationParams): TripWeatherData {
    const { origin, destination, departDate, returnDate, destLat, originLat, lang } = params;
    const dates = enumerateIsoDates(departDate, returnDate, 14);
    return {
        updatedAt: new Date().toISOString(),
        mode: 'seasonal',
        origin: buildCitySimulatedWeather(origin, dates, originLat, lang),
        destination: buildCitySimulatedWeather(destination, dates, destLat, lang)
    };
}

function hasFlatWeather(days: DailyWeatherSummary[] | undefined): boolean {
    if (!Array.isArray(days) || days.length < 2) return false;
    const first = days[0];
    const hasAllSameTempsAndRain = days.every(d =>
        d.minC === first.minC
        && d.maxC === first.maxC
        && d.rainProb === first.rainProb
    );
    const hasAllSameConditionAndRain = days.every(d =>
        d.rainProb === first.rainProb
        && d.condition === first.condition
        && d.icon === first.icon
    );
    return hasAllSameTempsAndRain || hasAllSameConditionAndRain;
}

function varyFlatCityReport(report: CityWeatherReport, dates: string[], lang: LangCode): CityWeatherReport {
    const isEn = lang === 'en';
    const allPatterns = isEn ? WEATHER_PATTERNS_EN : WEATHER_PATTERNS_VI;
    const baseMin = Number.isFinite(report.avgMinC) ? report.avgMinC : (report.days[0]?.minC ?? 10);
    const baseMax = Number.isFinite(report.avgMaxC) ? report.avgMaxC : (report.days[0]?.maxC ?? 18);
    const baseRain = report.days[0]?.rainProb ?? 20;

    const avgTemp = (baseMin + baseMax) / 2;
    const patterns = allPatterns.filter(p => {
        const isPassMin = p.minBaseTemp === undefined || avgTemp >= p.minBaseTemp;
        const isPassMax = p.maxBaseTemp === undefined || avgTemp <= p.maxBaseTemp;
        return isPassMin && isPassMax;
    });

    const variedDays: DailyWeatherSummary[] = dates.map((date, idx) => {
        const seed = hashSeed(`${report.city.toLowerCase()}|${date}|${idx}`);
        const patIndex = Math.abs((seed ^ (idx * 2654435761)) + idx * 3) % patterns.length;
        const pat = patterns[patIndex];

        const minShift = ((idx % 3) - 1) + (pat.tempDelta > 0 ? 1 : pat.tempDelta < -1 ? -1 : 0);
        const maxShift = (((seed >> 2) % 4) - 1) + pat.tempDelta;
        const minC = Math.round(baseMin + minShift);
        const maxC = Math.max(minC + 4, Math.round(baseMax + maxShift));
        const rainProb = Math.max(5, Math.min(85, Math.round(baseRain + pat.rainDelta + ((idx * 7 + (seed % 9)) % 15) - 7)));

        return {
            date,
            minC,
            maxC,
            rainProb,
            windSpeedKmh: report.days[idx]?.windSpeedKmh ?? Math.max(6, Math.min(28, 10 + (seed % 14))),
            humidityPct: report.days[idx]?.humidityPct ?? Math.max(45, Math.min(90, 62 + Math.round(pat.rainDelta * 0.4))),
            condition: pat.condition,
            icon: pat.icon,
            source: report.days[idx]?.source || 'seasonal',
            hourly: [8, 10, 12, 15, 18, 20].map(h => {
                const factor = h === 15 ? 0.96 : h === 12 ? 0.88 : h === 18 ? 0.62 : h === 10 ? 0.56 : 0.28;
                return {
                    hour: `${String(h).padStart(2, '0')}:00`,
                    tempC: Math.round(minC + (maxC - minC) * factor),
                    rainProb: Math.max(5, Math.min(90, rainProb + (h >= 15 && h <= 18 ? 6 : -4))),
                    condition: pat.condition,
                    icon: pat.icon
                };
            })
        };
    });

    const first = variedDays[0];
    return {
        ...report,
        currentTempC: first ? Math.round((first.minC + first.maxC) / 2) : report.currentTempC,
        currentCondition: first?.condition || report.currentCondition,
        currentIcon: first?.icon || report.currentIcon,
        days: variedDays
    };
}

export function ensureVariedTripWeather(
    weather: TripWeatherData | undefined,
    params: WeatherSimulationParams
): { weather: TripWeatherData; hasChanged: boolean } {
    const { departDate, returnDate, lang } = params;
    const dates = enumerateIsoDates(departDate, returnDate, 14);
    if (!weather || !weather.destination || !Array.isArray(weather.destination.days) || weather.destination.days.length < dates.length) {
        return {
            weather: generateSimulatedTripWeather(params),
            hasChanged: true
        };
    }
    const isDestinationFlat = hasFlatWeather(weather.destination.days);
    const isOriginFlat = hasFlatWeather(weather.origin?.days);
    if (!isDestinationFlat && !isOriginFlat) {
        return { weather, hasChanged: false };
    }
    return {
        weather: {
            ...weather,
            destination: isDestinationFlat ? varyFlatCityReport(weather.destination, dates, lang) : weather.destination,
            origin: isOriginFlat && weather.origin ? varyFlatCityReport(weather.origin, dates, lang) : weather.origin
        },
        hasChanged: true
    };
}