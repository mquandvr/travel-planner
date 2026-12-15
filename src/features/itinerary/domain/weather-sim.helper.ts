import type { CityWeatherReport, DailyWeatherSummary, LangCode, TripWeatherData } from '../../../core';

interface WeatherPattern {
    id: string;
    condition: string;
    icon: string;
    tempDelta: number;
    rainDelta: number;
    minBaseTemp?: number; // Nhiệt độ nền tối thiểu để kiểu thời tiết này xuất hiện
    maxBaseTemp?: number; // Nhiệt độ nền tối đa để kiểu thời tiết này xuất hiện
}

const WEATHER_ICONS = {
    sun: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="5" fill="#FBBF24" stroke="#F59E0B" stroke-width="1.5"/><path d="M12 2v2.5M12 19.5V22M4.93 4.93l1.77 1.77M17.3 17.3l1.77 1.77M2 12h2.5M19.5 12H22M4.93 19.07l1.77-1.77M17.3 6.7l1.77-1.77" stroke="#F59E0B" stroke-width="2" stroke-linecap="round"/></svg>`,
    sunHot: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="5.5" fill="#F97316" stroke="#EA580C" stroke-width="1.5"/><path d="M12 1.5v2.5M12 20v2.5M4.58 4.58l1.77 1.77M17.65 17.65l1.77 1.77M1.5 12H4M20 12h2.5M4.58 19.42l1.77-1.77M17.65 6.35l1.77-1.77" stroke="#EA580C" stroke-width="2" stroke-linecap="round"/></svg>`,
    partlyCloudy: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><circle cx="15" cy="9" r="4" fill="#FBBF24"/><path d="M15 2.5v1.5M21.5 9H20M19.6 4.4l-1.1 1.1M10.4 4.4l1.1 1.1" stroke="#F59E0B" stroke-width="1.8" stroke-linecap="round"/><path d="M17.5 20H8a5 5 0 0 1-.5-9.97A6.002 6.002 0 0 1 19 12a4 4 0 0 1-1.5 8Z" fill="#E2E8F0" stroke="#94A3B8" stroke-width="1.5" stroke-linejoin="round"/></svg>`,
    cloud: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M17.5 19H7.5a5.5 5.5 0 0 1-.4-10.98A6.5 6.5 0 0 1 19.5 10.5a4.25 4.25 0 0 1-2 8.5Z" fill="#CBD5E1" stroke="#94A3B8" stroke-width="1.5" stroke-linejoin="round"/></svg>`,
    overcast: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M19 15h-8a4 4 0 0 1-.3-7.99A5 5 0 0 1 20.2 8.5a3.25 3.25 0 0 1-1.2 6.5Z" fill="#94A3B8"/><path d="M16.5 20H7a5 5 0 0 1-.4-9.98A6 6 0 0 1 18 12.2a3.9 3.9 0 0 1-1.5 7.8Z" fill="#CBD5E1" stroke="#64748B" stroke-width="1.5" stroke-linejoin="round"/></svg>`,
    drizzle: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M17.5 16H7.5a5 5 0 0 1-.4-9.98A6 6 0 0 1 18.8 8.2a3.9 3.9 0 0 1-1.3 7.8Z" fill="#CBD5E1" stroke="#94A3B8" stroke-width="1.5"/><path d="M8.5 18.5v1.5M12 19.5V21M15.5 18.5v1.5" stroke="#38BDF8" stroke-width="2" stroke-linecap="round"/></svg>`,
    rain: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M17.5 15.5H7.5a5 5 0 0 1-.4-9.98A6 6 0 0 1 18.8 7.7a3.9 3.9 0 0 1-1.3 7.8Z" fill="#94A3B8" stroke="#64748B" stroke-width="1.5"/><path d="M8.5 18l-1 3.5M12.5 18l-1 3.5M16.5 18l-1 3.5" stroke="#0EA5E9" stroke-width="2" stroke-linecap="round"/></svg>`,
    heavyRain: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M17.5 15H7.5a5 5 0 0 1-.4-9.98A6 6 0 0 1 18.8 7.2a3.9 3.9 0 0 1-1.3 7.8Z" fill="#64748B" stroke="#475569" stroke-width="1.5"/><path d="M8 17.5l-1.5 4.5M12 17.5l-1.5 4.5M16 17.5l-1.5 4.5" stroke="#0284C7" stroke-width="2.2" stroke-linecap="round"/></svg>`,
    sunShower: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><circle cx="15.5" cy="8.5" r="3.8" fill="#FBBF24"/><path d="M17 17H8a4.5 4.5 0 0 1-.4-8.98A5.5 5.5 0 0 1 18 10a3.5 3.5 0 0 1-1 7Z" fill="#E2E8F0" stroke="#94A3B8" stroke-width="1.5"/><path d="M9.5 19.5l-.8 2.5M13.5 19.5l-.8 2.5" stroke="#0EA5E9" stroke-width="2" stroke-linecap="round"/></svg>`,
    storm: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M17.5 15.5H7.5a5 5 0 0 1-.4-9.98A6 6 0 0 1 18.8 7.7a3.9 3.9 0 0 1-1.3 7.8Z" fill="#64748B" stroke="#475569" stroke-width="1.5"/><path d="M13 13l-2.5 4.5h3L11.5 22" stroke="#FBBF24" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    wind: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M17.7 7.7a2.5 2.5 0 1 1 1.8 4.3H2" stroke="#38BDF8" stroke-width="2" stroke-linecap="round"/><path d="M9.6 4.6A2 2 0 1 1 11 8H2" stroke="#7DD3FC" stroke-width="2" stroke-linecap="round"/><path d="M12.6 19.4A2 2 0 1 0 14 16H2" stroke="#0EA5E9" stroke-width="2" stroke-linecap="round"/></svg>`,
    fog: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M17.5 14.5H7.5a4.5 4.5 0 0 1-.4-8.98A5.5 5.5 0 0 1 18 7.5a3.5 3.5 0 0 1-.5 7Z" fill="#CBD5E1"/><path d="M5 17.5h14M7 20.5h10" stroke="#94A3B8" stroke-width="2" stroke-linecap="round"/></svg>`,
    haze: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M8 12a4 4 0 0 1 8 0" fill="#FBBF24"/><path d="M12 4v2M5.6 6.6l1.4 1.4M18.4 6.6l-1.4 1.4" stroke="#F59E0B" stroke-width="2" stroke-linecap="round"/><path d="M3 15h18M5 18.5h14M8 21.5h8" stroke="#D97706" stroke-width="1.8" stroke-linecap="round"/></svg>`,
    cold: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M14 14.76V4a2 2 0 0 0-4 0v10.76a4 4 0 1 0 4 0Z" fill="#E0F2FE" stroke="#0284C7" stroke-width="1.6"/><circle cx="12" cy="17.5" r="2" fill="#0284C7"/><path d="M12 10v6" stroke="#0284C7" stroke-width="2" stroke-linecap="round"/></svg>`,
    sleet: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M17.5 15H7.5a5 5 0 0 1-.4-9.98A6 6 0 0 1 18.8 7.2a3.9 3.9 0 0 1-1.3 7.8Z" fill="#94A3B8" stroke="#64748B" stroke-width="1.5"/><path d="M8.5 17.5l-.8 3M15.5 17.5l-.8 3" stroke="#0EA5E9" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="19" r="1.3" fill="#7DD3FC"/></svg>`,
    snow: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M12 2v20M2 12h20M4.93 4.93l14.14 14.14M19.07 4.93L4.93 19.07" stroke="#38BDF8" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="12" r="2.5" fill="#E0F2FE" stroke="#0284C7" stroke-width="1.5"/></svg>`,
    heavySnow: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M17.5 15H7.5a5 5 0 0 1-.4-9.98A6 6 0 0 1 18.8 7.2a3.9 3.9 0 0 1-1.3 7.8Z" fill="#CBD5E1" stroke="#94A3B8" stroke-width="1.5"/><circle cx="8.5" cy="18" r="1.3" fill="#38BDF8"/><circle cx="12" cy="20" r="1.3" fill="#38BDF8"/><circle cx="15.5" cy="18" r="1.3" fill="#38BDF8"/><circle cx="10" cy="21.5" r="1" fill="#7DD3FC"/><circle cx="14" cy="21.5" r="1" fill="#7DD3FC"/></svg>`,
    humid: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M12 3s6 6.4 6 11a6 6 0 0 1-12 0c0-4.6 6-11 6-11Z" fill="#38BDF8" stroke="#0284C7" stroke-width="1.5"/><path d="M9.5 15.5a3 3 0 0 0 2.5 2" stroke="#E0F2FE" stroke-width="1.8" stroke-linecap="round"/></svg>`
};

const WEATHER_PATTERNS_VI: WeatherPattern[] = [
    // 1. Nhóm Nắng & Quang mây (Mọi vùng khí hậu)
    { id: 'clear', condition: 'Nắng nhẹ, trời trong', icon: WEATHER_ICONS.sun, tempDelta: 1, rainDelta: -15 },
    { id: 'warm-sunny', condition: 'Nắng ấm, quang mây', icon: WEATHER_ICONS.sunHot, tempDelta: 2, rainDelta: -18, minBaseTemp: 15 },
    { id: 'hot-sunny', condition: 'Nắng gắt, tia UV cao', icon: WEATHER_ICONS.sunHot, tempDelta: 4, rainDelta: -25, minBaseTemp: 26 },
    { id: 'dry-heat', condition: 'Nắng hanh, không khí khô', icon: WEATHER_ICONS.haze, tempDelta: 3, rainDelta: -20, minBaseTemp: 24 },

    // 2. Nhóm Mây & Dễ chịu (Mọi vùng khí hậu)
    { id: 'partly-cloudy', condition: 'Ít mây, mát mẻ dễ chịu', icon: WEATHER_ICONS.partlyCloudy, tempDelta: 0, rainDelta: -8 },
    { id: 'cloudy-mild', condition: 'Nhiều mây, nắng gián đoạn', icon: WEATHER_ICONS.cloud, tempDelta: -1, rainDelta: 5 },
    { id: 'overcast', condition: 'Trời âm u, mây dày đặc', icon: WEATHER_ICONS.overcast, tempDelta: -2, rainDelta: 15 },

    // 3. Nhóm Nhiệt đới & Gió mùa (Đông Nam Á, Nam Á, Đảo)
    { id: 'humid-warm', condition: 'Nắng oi, độ ẩm cao', icon: WEATHER_ICONS.humid, tempDelta: 2, rainDelta: 10, minBaseTemp: 25 },
    { id: 'sun-shower', condition: 'Mưa rào bất chợt rồi tạnh', icon: WEATHER_ICONS.sunShower, tempDelta: -1, rainDelta: 30, minBaseTemp: 20 },
    { id: 'tropical-storm', condition: 'Mưa rào & giông buổi chiều', icon: WEATHER_ICONS.storm, tempDelta: -3, rainDelta: 50, minBaseTemp: 22 },
    { id: 'heavy-rain', condition: 'Mưa lớn diện rộng', icon: WEATHER_ICONS.heavyRain, tempDelta: -3, rainDelta: 60, minBaseTemp: 12 },

    // 4. Nhóm Mưa vừa & Gió (Ôn đới, Châu Âu, Đông Á)
    { id: 'light-rain', condition: 'Có mưa rào nhẹ', icon: WEATHER_ICONS.rain, tempDelta: -2, rainDelta: 35, minBaseTemp: 4 },
    { id: 'drizzle', condition: 'Mưa phùn rải rác', icon: WEATHER_ICONS.drizzle, tempDelta: -2, rainDelta: 25, minBaseTemp: 2, maxBaseTemp: 24 },
    { id: 'breezy', condition: 'Trời quang, gió mùa thổi mạnh', icon: WEATHER_ICONS.wind, tempDelta: -2, rainDelta: -10 },
    { id: 'morning-fog', condition: 'Sương mù nhẹ buổi sáng', icon: WEATHER_ICONS.fog, tempDelta: -1, rainDelta: 5, maxBaseTemp: 22 },

    // 5. Nhóm Lạnh & Hàn đới (Mùa đông Đông Á, Châu Âu, Bắc Mỹ, Vùng núi cao)
    { id: 'crisp-cold', condition: 'Trời se lạnh, hanh khô', icon: WEATHER_ICONS.cold, tempDelta: -3, rainDelta: -12, maxBaseTemp: 16 },
    { id: 'freezing-wind', condition: 'Rét buốt, gió lạnh', icon: WEATHER_ICONS.wind, tempDelta: -5, rainDelta: -5, maxBaseTemp: 8 },
    { id: 'sleet', condition: 'Mưa tuyết lẫn lộn, đường trơn', icon: WEATHER_ICONS.sleet, tempDelta: -4, rainDelta: 35, minBaseTemp: -3, maxBaseTemp: 5 },
    { id: 'light-snow', condition: 'Trời rét, có tuyết rơi nhẹ', icon: WEATHER_ICONS.snow, tempDelta: -5, rainDelta: 25, maxBaseTemp: 3 },
    { id: 'heavy-snow', condition: 'Tuyết rơi dày, nhiệt độ âm', icon: WEATHER_ICONS.heavySnow, tempDelta: -7, rainDelta: 40, maxBaseTemp: 0 }
];

const WEATHER_PATTERNS_EN: WeatherPattern[] = [
    // 1. Sunny & Clear
    { id: 'clear', condition: 'Clear & bright skies', icon: WEATHER_ICONS.sun, tempDelta: 1, rainDelta: -15 },
    { id: 'warm-sunny', condition: 'Warm & sunny', icon: WEATHER_ICONS.sunHot, tempDelta: 2, rainDelta: -18, minBaseTemp: 15 },
    { id: 'hot-sunny', condition: 'Hot & intense sun (High UV)', icon: WEATHER_ICONS.sunHot, tempDelta: 4, rainDelta: -25, minBaseTemp: 26 },
    { id: 'dry-heat', condition: 'Dry heat & hazy sun', icon: WEATHER_ICONS.haze, tempDelta: 3, rainDelta: -20, minBaseTemp: 24 },

    // 2. Cloudy & Mild
    { id: 'partly-cloudy', condition: 'Partly cloudy & pleasant', icon: WEATHER_ICONS.partlyCloudy, tempDelta: 0, rainDelta: -8 },
    { id: 'cloudy-mild', condition: 'Cloudy with sunny breaks', icon: WEATHER_ICONS.cloud, tempDelta: -1, rainDelta: 5 },
    { id: 'overcast', condition: 'Overcast & gloomy skies', icon: WEATHER_ICONS.overcast, tempDelta: -2, rainDelta: 15 },

    // 3. Tropical & Monsoon
    { id: 'humid-warm', condition: 'Warm & high humidity', icon: WEATHER_ICONS.humid, tempDelta: 2, rainDelta: 10, minBaseTemp: 25 },
    { id: 'sun-shower', condition: 'Brief passing sunshowers', icon: WEATHER_ICONS.sunShower, tempDelta: -1, rainDelta: 30, minBaseTemp: 20 },
    { id: 'tropical-storm', condition: 'Afternoon showers & thunder', icon: WEATHER_ICONS.storm, tempDelta: -3, rainDelta: 50, minBaseTemp: 22 },

	{ id: 'heavy-rain', condition: 'Widespread heavy rain', icon: WEATHER_ICONS.heavyRain, tempDelta: -3, rainDelta: 60, minBaseTemp: 12 },
	// 4. Rain & Wind
	{ id: 'light-rain', condition: 'Passing light showers', icon: WEATHER_ICONS.rain, tempDelta: -2, rainDelta: 35, minBaseTemp: 4 },
	{ id: 'drizzle', condition: 'Scattered light drizzle', icon: WEATHER_ICONS.drizzle, tempDelta: -2, rainDelta: 25, minBaseTemp: 2, maxBaseTemp: 24 },
	{ id: 'breezy', condition: 'Crisp & breezy winds', icon: WEATHER_ICONS.wind, tempDelta: -2, rainDelta: -10 },
	{ id: 'morning-fog', condition: 'Morning mist / light fog', icon: WEATHER_ICONS.fog, tempDelta: -1, rainDelta: 5, maxBaseTemp: 22 },
	// 5. Cold & Sub-zero
	{ id: 'crisp-cold', condition: 'Chilly & dry air', icon: WEATHER_ICONS.cold, tempDelta: -3, rainDelta: -12, maxBaseTemp: 16 },
	{ id: 'freezing-wind', condition: 'Freezing with cold wind', icon: WEATHER_ICONS.wind, tempDelta: -5, rainDelta: -5, maxBaseTemp: 8 },
	{ id: 'sleet', condition: 'Wintry mix / sleet', icon: WEATHER_ICONS.sleet, tempDelta: -4, rainDelta: 35, minBaseTemp: -3, maxBaseTemp: 5 },
	{ id: 'light-snow', condition: 'Cold with light snowfall', icon: WEATHER_ICONS.snow, tempDelta: -5, rainDelta: 25, maxBaseTemp: 3 },
	{ id: 'heavy-snow', condition: 'Heavy snow & sub-zero', icon: WEATHER_ICONS.heavySnow, tempDelta: -7, rainDelta: 40, maxBaseTemp: 0 }
];

function hashSeed(input: string): number {
    let h = 2166136261;
    for (let i = 0; i < input.length; i++) {
        h ^= input.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return Math.abs(h);
}

function enumerateIsoDates(startIso: string, endIso: string, maxDays = 12): string[] {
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
    const month = Number((dates[0] || '').split('-')[1]) || 6;
    const absLat = Math.abs(lat || 16);
    const isTropical = absLat < 22;
    const isSubarctic = absLat >= 45;
    const isWinter = month <= 2 || month >= 11;
    const isSpringAutumn = (month >= 3 && month <= 5) || (month >= 9 && month <= 10);

    const baseMin = isTropical
        ? (isWinter ? 21 : 25)
        : isSubarctic && isWinter
            ? -5
            : (isWinter ? 5 : isSpringAutumn ? 15 : 23);

    const baseMax = isTropical
        ? (isWinter ? 28 : 33)
        : isSubarctic && isWinter
            ? 2
            : (isWinter ? 13 : isSpringAutumn ? 23 : 31);

    const baseRain = isTropical && month >= 9 && month <= 11 ? 42 : isWinter && !isTropical ? 26 : 22;

    const allPatterns = isEn ? WEATHER_PATTERNS_EN : WEATHER_PATTERNS_VI;
    const avgTemp = (baseMin + baseMax) / 2;
    const suitablePatterns = allPatterns.filter(p => {
        if (isTropical && (p.id === 'sleet' || p.id === 'light-snow' || p.id === 'heavy-snow' || p.id === 'freezing-wind')) {
            return false;
        }
        const passMin = p.minBaseTemp === undefined || avgTemp >= p.minBaseTemp;
        const passMax = p.maxBaseTemp === undefined || avgTemp <= p.maxBaseTemp;
        return passMin && passMax;
    });
    const patterns = suitablePatterns.length > 0 ? suitablePatterns : allPatterns.slice(0, 6);

    const days: DailyWeatherSummary[] = dates.map((date, idx) => {
        const seed = hashSeed(`${city.toLowerCase()}|${date}|${idx}`);
        const patIndex = Math.abs((seed ^ (idx * 2654435761)) + idx * 3) % patterns.length;
        const pat = patterns[patIndex];

        const wave = ((seed >> 3) % 3) - 1;
        const minC = Math.round(baseMin + pat.tempDelta + wave);
        const maxC = Math.max(minC + 4, Math.round(baseMax + pat.tempDelta + (wave === -1 ? 0 : wave)));
        const rainProb = Math.max(5, Math.min(85, baseRain + pat.rainDelta + ((seed >> 5) % 11) - 5));

        return {
            date,
            minC,
            maxC,
            rainProb,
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
        currentIcon: first?.icon || '⛅',
        historicalNote: isEn
            ? `Seasonal pattern for month ${month}: ${avgMinC}–${avgMaxC}°C with natural day-to-day shifts.`
            : `Khí hậu tháng ${month} đặc trưng: ${avgMinC}–${avgMaxC}°C, thay đổi tự nhiên theo từng ngày.`,
        avgMinC,
        avgMaxC,
        rainyDaysHint: rainyCount > 0
            ? (isEn ? `~${rainyCount} day(s) with possible light showers` : `Khoảng ${rainyCount} ngày có thể mưa rào nhẹ`)
            : (isEn ? 'Mostly dry & clear' : 'Đa số khô ráo, ít mưa'),
        days
    };
}

export function generateSimulatedTripWeather(
    origin: string,
    destination: string,
    departDate: string,
    returnDate: string,
    destLat: number,
    originLat: number,
    lang: LangCode
): TripWeatherData {
    const dates = enumerateIsoDates(departDate, returnDate, 12);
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
    const allSameTempsAndRain = days.every(d =>
        d.minC === first.minC
        && d.maxC === first.maxC
        && d.rainProb === first.rainProb
    );
    const allSameConditionAndRain = days.every(d =>
        d.rainProb === first.rainProb
        && d.condition === first.condition
        && d.icon === first.icon
    );
    return allSameTempsAndRain || allSameConditionAndRain;
}

function varyFlatCityReport(report: CityWeatherReport, dates: string[], lang: LangCode): CityWeatherReport {
    const isEn = lang === 'en';
    const allPatterns = isEn ? WEATHER_PATTERNS_EN : WEATHER_PATTERNS_VI;
    const baseMin = Number.isFinite(report.avgMinC) ? report.avgMinC : (report.days[0]?.minC ?? 10);
    const baseMax = Number.isFinite(report.avgMaxC) ? report.avgMaxC : (report.days[0]?.maxC ?? 18);
    const baseRain = report.days[0]?.rainProb ?? 20;

    const avgTemp = (baseMin + baseMax) / 2;
    const suitablePatterns = allPatterns.filter(p => {
        const passMin = p.minBaseTemp === undefined || avgTemp >= p.minBaseTemp;
        const passMax = p.maxBaseTemp === undefined || avgTemp <= p.maxBaseTemp;
        return passMin && passMax;
    });
    const patterns = suitablePatterns.length > 0 ? suitablePatterns : allPatterns.slice(0, 6);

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
    origin: string,
    destination: string,
    departDate: string,
    returnDate: string,
    destLat: number,
    originLat: number,
    lang: LangCode
): { weather: TripWeatherData; changed: boolean } {
    const dates = enumerateIsoDates(departDate, returnDate, 10);
    if (!weather || !weather.destination || !Array.isArray(weather.destination.days) || weather.destination.days.length < dates.length) {
        return {
            weather: generateSimulatedTripWeather(origin, destination, departDate, returnDate, destLat, originLat, lang),
            changed: true
        };
    }
    const destFlat = hasFlatWeather(weather.destination.days);
    const origFlat = hasFlatWeather(weather.origin?.days);
    if (!destFlat && !origFlat) {
        return { weather, changed: false };
    }
    return {
        weather: {
            ...weather,
            destination: destFlat ? varyFlatCityReport(weather.destination, dates, lang) : weather.destination,
            origin: origFlat && weather.origin ? varyFlatCityReport(weather.origin, dates, lang) : weather.origin
        },
        changed: true
    };
}
