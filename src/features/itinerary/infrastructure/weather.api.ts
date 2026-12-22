import type { DailyWeatherSummary, HourlyWeatherPoint, LangCode, TripRequest, TripWeatherData } from '../../../core';
import { generateSimulatedTripWeather } from '../domain/weather-simulation.helper';
import { findCityEntry } from '../../trip-form/domain/city-catalog';

function isLocalWeatherHost(): boolean {
    return typeof location !== 'undefined' && /^(localhost|127\.0\.0\.1)$/i.test(location.hostname);
}

export async function fetchTripWeatherApi(req: TripRequest, lang: LangCode): Promise<TripWeatherData> {
    const origEntry = findCityEntry(req.origin || '');
    const destEntry = findCityEntry(req.destination || '');
    const fallback = () => generateSimulatedTripWeather({
        origin: req.origin || '',
        destination: req.destination || '',
        departDate: req.departDate || '',
        returnDate: req.returnDate || '',
        destLat: destEntry?.lat ?? 16.05,
        originLat: origEntry?.lat ?? 10.82,
        lang
    });

    if (!isLocalWeatherHost() || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
        return fallback();
    }

    const params = new URLSearchParams({
        origin: req.origin || '',
        destination: req.destination || '',
        departDate: req.departDate || '',
        returnDate: req.returnDate || '',
        lang
    });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    try {
        const res = await fetch(`/api/weather?${params.toString()}`, { signal: controller.signal });
        if (!res.ok) return fallback();
        const data = await res.json() as { weather?: TripWeatherData };
        return data.weather || fallback();
    } catch {
        return fallback();
    } finally {
        clearTimeout(timer);
    }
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
