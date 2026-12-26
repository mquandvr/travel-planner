import { FAIL_FAST_TIMEOUT_MS, fetchWithFailFastTimeout, isOfflineOrDataSaverMode } from '../../../core';
import type {
    CityWeatherReport,
    DailyWeatherSummary,
    HourlyWeatherPoint,
    LangCode,
    TripRequest,
    TripWeatherData
} from '../../../core';
import { decodeWmoWeather, isTripBeyondForecastHorizon } from '../domain/weather-advisory.helper';
import { generateSimulatedTripWeather } from '../domain/weather-simulation.helper';
import { findCityEntry } from '../../trip-form/domain/city-catalog';

export const WEATHER_CACHE_PREFIX = 'trip-planner:weather:';
const LIVE_CACHE_TTL_MS = 30 * 60 * 1000;
const SEASONAL_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

interface CachedWeatherEnvelope {
    ts: number;
    data: TripWeatherData;
}

interface OpenMeteoResponse {
    current?: {
        temperature_2m?: number;
        weather_code?: number;
        relative_humidity_2m?: number;
        wind_speed_10m?: number;
    };
    daily?: {
        time?: string[];
        weather_code?: number[];
        temperature_2m_max?: number[];
        temperature_2m_min?: number[];
        precipitation_probability_max?: number[];
        wind_speed_10m_max?: number[];
    };
    hourly?: {
        time?: string[];
        temperature_2m?: number[];
        precipitation_probability?: number[];
        weather_code?: number[];
    };
}

export interface FetchTripWeatherOptions {
    isForceRefresh?: boolean;
    nowMs?: number;
    fetchFn?: (url: string, init?: RequestInit) => Promise<Response>;
}

export function buildWeatherCacheKey(req: TripRequest, lang: LangCode): string {
    const clean = (v: string | undefined) => String(v || '').trim().toLowerCase();
    return `${WEATHER_CACHE_PREFIX}${clean(req.origin)}|${clean(req.destination)}|${clean(req.departDate)}|${clean(req.returnDate)}|${lang}`;
}

export function readCachedTripWeather(key: string, nowMs: number = Date.now()): TripWeatherData | null {
    try {
        if (typeof localStorage === 'undefined') return null;
        const raw = localStorage.getItem(key);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as CachedWeatherEnvelope;
        if (!parsed?.data?.destination?.days) return null;
        const ttl = parsed.data.mode === 'live' ? LIVE_CACHE_TTL_MS : SEASONAL_CACHE_TTL_MS;
        return nowMs - parsed.ts < ttl ? parsed.data : null;
    } catch {
        return null;
    }
}

export function writeCachedTripWeather(key: string, data: TripWeatherData, nowMs: number = Date.now()): void {
    try {
        if (typeof localStorage === 'undefined') return;
        localStorage.setItem(key, JSON.stringify({ ts: nowMs, data }));
    } catch {
        // Ignore storage quota / privacy mode errors.
    }
}

export function buildOpenMeteoForecastUrl(lat: number, lng: number): string {
    const params = new URLSearchParams({
        latitude: lat.toFixed(4),
        longitude: lng.toFixed(4),
        daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max',
        current: 'temperature_2m,weather_code,relative_humidity_2m',
        hourly: 'temperature_2m,precipitation_probability,weather_code',
        forecast_days: '16',
        timezone: 'auto'
    });
    return `https://api.open-meteo.com/v1/forecast?${params.toString()}`;
}

function mergeOpenMeteoIntoCityReport(
    fallback: CityWeatherReport,
    payload: OpenMeteoResponse | null,
    lang: LangCode
): { report: CityWeatherReport; hasLiveDay: boolean } {
    if (!payload) return { report: fallback, hasLiveDay: false };
    const report: CityWeatherReport = { ...fallback };
    if (payload.current && Number.isFinite(payload.current.temperature_2m)) {
        const cur = decodeWmoWeather(payload.current.weather_code, lang);
        report.currentTempC = Math.round(payload.current.temperature_2m!);
        report.currentCondition = cur.condition;
        report.currentIcon = cur.icon;
        if (Number.isFinite(payload.current.relative_humidity_2m)) {
            report.currentHumidityPct = Math.round(payload.current.relative_humidity_2m!);
        }
    }

    const dailyMap = new Map<string, DailyWeatherSummary>();
    const d = payload.daily;
    if (d && Array.isArray(d.time)) {
        for (let i = 0; i < d.time.length; i++) {
            const date = d.time[i];
            const wmoCode = d.weather_code?.[i];
            const decoded = decodeWmoWeather(wmoCode, lang);
            dailyMap.set(date, {
                date,
                minC: Math.round(d.temperature_2m_min?.[i] ?? report.avgMinC),
                maxC: Math.round(d.temperature_2m_max?.[i] ?? report.avgMaxC),
                rainProb: Math.round(d.precipitation_probability_max?.[i] ?? 20),
                windSpeedKmh: Number.isFinite(d.wind_speed_10m_max?.[i]) ? Math.round(d.wind_speed_10m_max![i]) : undefined,
                humidityPct: report.currentHumidityPct,
                wmoCode,
                condition: decoded.condition,
                icon: decoded.icon,
                source: 'live',
                hourly: []
            });
        }
    }

    const h = payload.hourly;
    if (h && Array.isArray(h.time)) {
        for (let i = 0; i < h.time.length; i++) {
            const stamp = String(h.time[i] || '');
            const entry = dailyMap.get(stamp.slice(0, 10));
            if (!entry) continue;
            const decoded = decodeWmoWeather(h.weather_code?.[i], lang);
            entry.hourly!.push({
                hour: stamp.slice(11, 16),
                tempC: Math.round(h.temperature_2m?.[i] ?? entry.maxC),
                rainProb: Math.round(h.precipitation_probability?.[i] ?? entry.rainProb),
                condition: decoded.condition,
                icon: decoded.icon
            });
        }
    }

    let hasLiveDay = false;
    report.days = fallback.days.map(baseDay => {
        const live = dailyMap.get(baseDay.date);
        if (!live) return baseDay;
        hasLiveDay = true;
        return {
            ...live,
            hourly: live.hourly && live.hourly.length > 0 ? live.hourly : baseDay.hourly
        };
    });
    if (hasLiveDay && report.days.length > 0) {
        report.avgMinC = Math.round(report.days.reduce((s, item) => s + item.minC, 0) / report.days.length);
        report.avgMaxC = Math.round(report.days.reduce((s, item) => s + item.maxC, 0) / report.days.length);
        if (report.days[0].windSpeedKmh !== undefined) report.currentWindKmh = report.days[0].windSpeedKmh;
    }
    return { report, hasLiveDay };
}

async function fetchOpenMeteoJson(
    lat: number,
    lng: number,
    fetchFn?: (url: string, init?: RequestInit) => Promise<Response>
): Promise<OpenMeteoResponse | null> {
    const url = buildOpenMeteoForecastUrl(lat, lng);
    try {
        const res = fetchFn
            ? await fetchFn(url)
            : await fetchWithFailFastTimeout(url, {}, FAIL_FAST_TIMEOUT_MS);
        if (!res.ok) return null;
        return await res.json() as OpenMeteoResponse;
    } catch {
        return null;
    }
}

export async function fetchTripWeatherApi(
    req: TripRequest,
    lang: LangCode,
    opts: FetchTripWeatherOptions = {}
): Promise<TripWeatherData> {
    const nowMs = opts.nowMs ?? Date.now();
    const cacheKey = buildWeatherCacheKey(req, lang);
    if (!opts.isForceRefresh) {
        const cached = readCachedTripWeather(cacheKey, nowMs);
        if (cached) return cached;
    }

    const origEntry = findCityEntry(req.origin || '');
    const destEntry = findCityEntry(req.destination || '');
    const originLat = origEntry?.lat ?? 10.82;
    const originLng = origEntry?.lng ?? 106.63;
    const destLat = destEntry?.lat ?? 16.05;
    const destLng = destEntry?.lng ?? 108.22;

    const seasonal = generateSimulatedTripWeather({
        origin: req.origin || '',
        destination: req.destination || '',
        departDate: req.departDate || '',
        returnDate: req.returnDate || '',
        destLat,
        originLat,
        lang
    });

    if (isOfflineOrDataSaverMode() || isTripBeyondForecastHorizon(req.departDate || '', nowMs, 16)) {
        writeCachedTripWeather(cacheKey, seasonal, nowMs);
        return seasonal;
    }

    const [origJson, destJson] = await Promise.all([
        fetchOpenMeteoJson(originLat, originLng, opts.fetchFn),
        fetchOpenMeteoJson(destLat, destLng, opts.fetchFn)
    ]);

    const origMerged = mergeOpenMeteoIntoCityReport(seasonal.origin, origJson, lang);
    const destMerged = mergeOpenMeteoIntoCityReport(seasonal.destination, destJson, lang);
    const result: TripWeatherData = {
        updatedAt: new Date(nowMs).toISOString(),
        mode: (origMerged.hasLiveDay || destMerged.hasLiveDay) ? 'live' : 'seasonal',
        origin: origMerged.report,
        destination: destMerged.report
    };
    writeCachedTripWeather(cacheKey, result, nowMs);
    return result;
}

export function findDayWeather(weather: TripWeatherData | undefined, date: string): DailyWeatherSummary | null {
    if (!weather?.destination?.days) return null;
    return weather.destination.days.find(d => d.date === date) ?? null;
}

export function findHourlyWeather(
    dayWx: DailyWeatherSummary | null,
    timeStr: string
): HourlyWeatherPoint | null {
    if (!dayWx?.hourly || dayWx.hourly.length === 0) return null;
    const hh = Number(String(timeStr || '09:00').split(':')[0]);
    if (!Number.isFinite(hh)) return dayWx.hourly[0];

    let best = dayWx.hourly[0];
    let bestDiff = Infinity;
    for (const pt of dayWx.hourly) {
        const ptH = Number(String(pt.hour || '00:00').split(':')[0]);
        const diff = Math.abs(ptH - hh);
        if (diff < bestDiff) {
            bestDiff = diff;
            best = pt;
        }
    }
    return best;
}
