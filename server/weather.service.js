'use strict';

const WEATHER_CACHE = new Map();
const CACHE_TTL_MS = 15 * 60 * 1000;

const KNOWN_CITIES = {
    'da nang': { lat: 16.0544, lng: 108.2022 },
    'ho chi minh': { lat: 10.8231, lng: 106.6297 },
    'sai gon': { lat: 10.8231, lng: 106.6297 },
    'ha noi': { lat: 21.0285, lng: 105.8542 },
    'hanoi': { lat: 21.0285, lng: 105.8542 },
    'phu quoc': { lat: 10.2899, lng: 103.9840 },
    'da lat': { lat: 11.9404, lng: 108.4583 },
    'nha trang': { lat: 12.2388, lng: 109.1967 },
    'hue': { lat: 16.4637, lng: 107.5909 },
    'hoi an': { lat: 15.8801, lng: 108.3380 },
    'sapa': { lat: 22.3364, lng: 103.8438 },
    'tokyo': { lat: 35.6762, lng: 139.6503 },
    'osaka': { lat: 34.6937, lng: 135.5023 },
    'seoul': { lat: 37.5665, lng: 126.9780 },
    'bangkok': { lat: 13.7563, lng: 100.5018 },
    'singapore': { lat: 1.3521, lng: 103.8198 },
    'taipei': { lat: 25.0330, lng: 121.5654 },
    'shanghai': { lat: 31.2304, lng: 121.4737 },
    'thuong hai': { lat: 31.2304, lng: 121.4737 }
};

function norm(str) {
    return String(str || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').trim();
}

function wmoToLabel(code, isEn) {
    const c = Number(code);
    if (c === 0) return { condition: isEn ? 'Clear sky' : 'Trời quang', icon: '☀' };
    if (c <= 3) return { condition: isEn ? 'Partly cloudy' : 'Ít mây / Nắng nhẹ', icon: '⛅' };
    if (c <= 48) return { condition: isEn ? 'Fog / Mist' : 'Sương mù nhẹ', icon: '🌫' };
    if (c <= 67) return { condition: isEn ? 'Rain / Showers' : 'Mưa rào nhẹ', icon: '🌧' };
    if (c <= 77) return { condition: isEn ? 'Snow' : 'Tuyết rơi', icon: '❄' };
    if (c <= 82) return { condition: isEn ? 'Passing showers' : 'Mưa rào từng đợt', icon: '🌦' };
    return { condition: isEn ? 'Thunderstorm' : 'Dông bão', icon: '⛈' };
}

async function fetchJson(url, timeoutMs = 4500) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const res = await fetch(url, { signal: controller.signal });
        if (!res.ok) return null;
        return await res.json();
    } catch {
        return null;
    } finally {
        clearTimeout(timer);
    }
}

async function resolveCityCoords(cityName) {
    const key = norm(cityName);
    for (const [k, coords] of Object.entries(KNOWN_CITIES)) {
        if (key.includes(k)) return coords;
    }
    const geo = await fetchJson(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cityName)}&count=1&language=en&format=json`, 3500);
    const first = geo?.results?.[0];
    if (first && Number.isFinite(first.latitude) && Number.isFinite(first.longitude)) {
        return { lat: first.latitude, lng: first.longitude };
    }
    return { lat: 16.0544, lng: 108.2022 };
}

function enumerateDates(startIso, endIso, maxDays = 10) {
    const out = [];
    const s = new Date(`${startIso}T00:00:00Z`);
    const e = new Date(`${endIso}T00:00:00Z`);
    if (Number.isNaN(s.getTime())) return out;
    const total = Number.isNaN(e.getTime()) ? 3 : Math.max(1, Math.min(maxDays, Math.round((e - s) / 86400000) + 1));
    for (let i = 0; i < total; i++) {
        const d = new Date(s.getTime() + i * 86400000);
        out.push(d.toISOString().slice(0, 10));
    }
    return out;
}

function buildSeasonalFallback(city, dates, coords, isEn) {
    const month = Number((dates[0] || '').split('-')[1]) || 6;
    const absLat = Math.abs(coords.lat);
    const isTropical = absLat < 22;
    const isWinter = month <= 2 || month >= 11;
    const baseMin = isTropical ? (isWinter ? 21 : 25) : (isWinter ? 6 : 21);
    const baseMax = isTropical ? (isWinter ? 27 : 33) : (isWinter ? 14 : 29);
    const rainProb = isTropical && (month >= 9 && month <= 11) ? 45 : 20;
    const info = rainProb >= 40
        ? { condition: isEn ? 'Warm with passing showers' : 'Mát, có thể mưa rào nhẹ', icon: '🌦' }
        : { condition: isEn ? 'Mostly sunny & mild' : 'Nắng nhẹ, thoáng mát', icon: '⛅' };

    const days = dates.map((date, i) => ({
        date,
        minC: baseMin + (i % 2),
        maxC: baseMax + (i % 2),
        rainProb,
        condition: info.condition,
        icon: info.icon,
        source: 'seasonal',
        hourly: [8, 10, 12, 15, 18, 20].map(h => ({
            hour: `${String(h).padStart(2, '0')}:00`,
            tempC: Math.round(baseMin + (baseMax - baseMin) * (h >= 12 && h <= 15 ? 0.92 : h === 10 || h === 18 ? 0.6 : 0.3)),
            rainProb,
            condition: info.condition,
            icon: info.icon
        }))
    }));

    return {
        city,
        currentTempC: Math.round((baseMin + baseMax) / 2),
        currentCondition: info.condition,
        currentIcon: info.icon,
        historicalNote: isEn
            ? `Typical seasonal pattern (month ${month}): ${baseMin}–${baseMax}°C, ~${rainProb}% chance of light rain.`
            : `Khí hậu thường gặp tháng ${month} qua nhiều năm: ${baseMin}–${baseMax}°C, xác suất mưa khoảng ${rainProb}%.`,
        avgMinC: baseMin,
        avgMaxC: baseMax,
        rainyDaysHint: rainProb >= 40
            ? (isEn ? 'Usually 1–2 brief rainy days' : 'Thường có 1–2 ngày mưa rào nhẹ')
            : (isEn ? 'Mostly dry & clear' : 'Đa số khô ráo, ít mưa'),
        days
    };
}

async function fetchHistoricalMultiYear(coords, dates, isEn) {
    if (dates.length === 0) return null;
    const nowYear = new Date().getUTCFullYear();
    const mmddStart = dates[0].slice(5);
    const mmddEnd = dates[dates.length - 1].slice(5);
    if (mmddEnd < mmddStart) return null;

    const years = [nowYear - 1, nowYear - 2, nowYear - 3];
    const results = await Promise.all(years.map(y =>
        fetchJson(`https://archive-api.open-meteo.com/v1/archive?latitude=${coords.lat}&longitude=${coords.lng}&start_date=${y}-${mmddStart}&end_date=${y}-${mmddEnd}&daily=temperature_2m_max,temperature_2m_min,precipitation_sum&timezone=auto`, 5500)
    ));

    const mins = [];
    const maxs = [];
    let rainyCount = 0;
    let totalDays = 0;

    for (const r of results) {
        const d = r?.daily;
        if (!d || !Array.isArray(d.temperature_2m_max)) continue;
        for (let i = 0; i < d.temperature_2m_max.length; i++) {
            if (Number.isFinite(d.temperature_2m_min?.[i])) mins.push(d.temperature_2m_min[i]);
            if (Number.isFinite(d.temperature_2m_max?.[i])) maxs.push(d.temperature_2m_max[i]);
            if (Number.isFinite(d.precipitation_sum?.[i])) {
                totalDays++;
                if (d.precipitation_sum[i] >= 2.0) rainyCount++;
            }
        }
    }

    if (mins.length === 0 || maxs.length === 0) return null;
    const avgMinC = Math.round(mins.reduce((a, b) => a + b, 0) / mins.length);
    const avgMaxC = Math.round(maxs.reduce((a, b) => a + b, 0) / maxs.length);
    const rainRatio = totalDays > 0 ? Math.round((rainyCount / totalDays) * 100) : 20;

    return {
        avgMinC,
        avgMaxC,
        rainRatio,
        rainyDaysHint: rainRatio >= 45
            ? (isEn ? `Rainy ~${rainRatio}% of days in past 3 years` : `Khoảng ${rainRatio}% số ngày có mưa trong 3 năm gần nhất`)
            : (isEn ? `Mostly dry (~${rainRatio}% rainy days in past 3 years)` : `Khá khô ráo (chỉ ~${rainRatio}% ngày có mưa trong 3 năm qua)`),
        historicalNote: isEn
            ? `3-year historical average (${mmddStart} → ${mmddEnd}): ${avgMinC}–${avgMaxC}°C · ${rainRatio}% chance of rain.`
            : `Tổng hợp 3 năm gần nhất (${mmddStart} → ${mmddEnd}): trung bình ${avgMinC}–${avgMaxC}°C · xác suất có mưa ~${rainRatio}%.`
    };
}

async function buildCityWeather(city, dates, isEn) {
    const coords = await resolveCityCoords(city);
    const fallback = buildSeasonalFallback(city, dates, coords, isEn);

    const [forecast, hist] = await Promise.all([
        fetchJson(`https://api.open-meteo.com/v1/forecast?latitude=${coords.lat}&longitude=${coords.lng}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&hourly=temperature_2m,precipitation_probability,weather_code&forecast_days=16&timezone=auto`, 5500),
        fetchHistoricalMultiYear(coords, dates, isEn)
    ]);

    const report = { ...fallback };
    if (hist) {
        report.avgMinC = hist.avgMinC;
        report.avgMaxC = hist.avgMaxC;
        report.rainyDaysHint = hist.rainyDaysHint;
        report.historicalNote = hist.historicalNote;
    }

    if (forecast?.current && Number.isFinite(forecast.current.temperature_2m)) {
        const curMeta = wmoToLabel(forecast.current.weather_code, isEn);
        report.currentTempC = Math.round(forecast.current.temperature_2m);
        report.currentCondition = curMeta.condition;
        report.currentIcon = curMeta.icon;
    }

    const dailyMap = new Map();
    if (forecast?.daily?.time) {
        const d = forecast.daily;
        for (let i = 0; i < d.time.length; i++) {
            const meta = wmoToLabel(d.weather_code?.[i], isEn);
            dailyMap.set(d.time[i], {
                date: d.time[i],
                minC: Math.round(d.temperature_2m_min?.[i] ?? report.avgMinC),
                maxC: Math.round(d.temperature_2m_max?.[i] ?? report.avgMaxC),
                rainProb: Math.round(d.precipitation_probability_max?.[i] ?? 20),
                condition: meta.condition,
                icon: meta.icon,
                source: 'live',
                hourly: []
            });
        }
    }

    if (forecast?.hourly?.time) {
        const h = forecast.hourly;
        for (let i = 0; i < h.time.length; i++) {
            const stamp = String(h.time[i] || '');
            const dayKey = stamp.slice(0, 10);
            const entry = dailyMap.get(dayKey);
            if (!entry) continue;
            const meta = wmoToLabel(h.weather_code?.[i], isEn);
            entry.hourly.push({
                hour: stamp.slice(11, 16),
                tempC: Math.round(h.temperature_2m?.[i] ?? entry.maxC),
                rainProb: Math.round(h.precipitation_probability?.[i] ?? entry.rainProb),
                condition: meta.condition,
                icon: meta.icon
            });
        }
    }

    let hasAnyLive = false;
    report.days = dates.map((date, idx) => {
        const liveDay = dailyMap.get(date);
        if (liveDay) {
            hasAnyLive = true;
            return liveDay;
        }
        if (hist) {
            const meta = hist.rainRatio >= 45
                ? { condition: isEn ? 'Historical: possible showers' : 'Mọi năm: hay có mưa nhẹ', icon: '🌦' }
                : { condition: isEn ? 'Historical: mostly pleasant' : 'Mọi năm: trời nắng ráo', icon: '⛅' };
            return {
                ...fallback.days[idx],
                minC: hist.avgMinC,
                maxC: hist.avgMaxC,
                rainProb: hist.rainRatio,
                condition: meta.condition,
                icon: meta.icon,
                source: 'historical'
            };
        }
        return fallback.days[idx];
    });

    return { report, hasAnyLive, hasHist: Boolean(hist) };
}

async function getTripWeather({ origin, destination, departDate, returnDate, lang }) {
    const isEn = lang === 'en';
    const dates = enumerateDates(departDate, returnDate, 10);
    const cacheKey = `${norm(origin)}|${norm(destination)}|${dates.join(',')}|${lang}`;
    const cached = WEATHER_CACHE.get(cacheKey);
    if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
        return cached.data;
    }

    const [origRes, destRes] = await Promise.all([
        buildCityWeather(origin || 'TP. Hồ Chí Minh', [dates[0], dates[dates.length - 1]].filter(Boolean), isEn),
        buildCityWeather(destination || 'Đà Nẵng', dates, isEn)
    ]);

    const mode = (origRes.hasAnyLive || destRes.hasAnyLive)
        ? 'live'
        : (origRes.hasHist || destRes.hasHist)
            ? 'historical'
            : 'seasonal';

    const data = {
        updatedAt: new Date().toISOString(),
        mode,
        origin: origRes.report,
        destination: destRes.report
    };

    WEATHER_CACHE.set(cacheKey, { ts: Date.now(), data });
    return data;
}

module.exports = { getTripWeather, buildSeasonalFallback, enumerateDates, wmoToLabel };
