import type { DailyWeatherSummary, HourlyWeatherPoint, LangCode, TripRequest, TripWeatherData } from '../../../core';

export async function fetchTripWeatherApi(req: TripRequest, lang: LangCode): Promise<TripWeatherData> {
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
        if (!res.ok) throw new Error('WEATHER_FAILED');
        const data = await res.json() as { weather: TripWeatherData };
        return data.weather;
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
