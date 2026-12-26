import { stripDiacritics } from '../../../core';
import type {
    CityWeatherReport,
    DailyWeatherSummary,
    HourlyWeatherPoint,
    LangCode
} from '../../../core';

export interface DecodedWmoWeather {
    condition: string;
    icon: string;
}

export interface DayPeriodWeatherSlot {
    key: 'morning' | 'afternoon' | 'evening';
    label: string;
    tempC: number;
    rainProb: number;
    condition: string;
    icon: string;
}

export interface ActivityWeatherAlert {
    level: 'rain' | 'cold';
    text: string;
}

const OUTDOOR_RE = /\b(bund|pho co|old town|park|cong vien|bridge|cau|beach|bai bien|garden|vuon|square|quang truong|mountain|nui|river|song|lake|ho|street|cho dem|night market|temple|chua|pagoda|tower|thap|island|dao|bay|vinh|waterfall|thac|walking|di bo|promenade|waterfront|harbor|harbour|cang|zoo|botanical|fort|citadel|thanh co|palace|cung dien|disneyland|theme park|ben thuong hai|ben)\b/i;
const INDOOR_RE = /\b(museum|bao tang|mall|trung tam thuong mai|cinema|rap phim|spa|massage|gallery|trien lam|aquarium|thuy cung|airport|san bay|hotel|khach san)\b/i;

export function decodeWmoWeather(code: number | undefined | null, lang: LangCode): DecodedWmoWeather {
    const isEn = lang === 'en';
    const c = Number(code);
    if (!Number.isFinite(c) || c < 0) {
        return { condition: isEn ? 'Partly cloudy' : 'Nắng nhẹ, ít mây', icon: 'partlyCloudy' };
    }
    if (c === 0) return { condition: isEn ? 'Clear & sunny' : 'Nắng nhẹ, trời quang', icon: 'sun' };
    if (c <= 2) return { condition: isEn ? 'Partly cloudy' : 'Ít mây, nắng nhẹ', icon: 'partlyCloudy' };
    if (c === 3) return { condition: isEn ? 'Overcast' : 'Nhiều mây', icon: 'cloud' };
    if (c <= 48) return { condition: isEn ? 'Fog / Mist' : 'Sương mù', icon: 'fog' };
    if (c <= 57) return { condition: isEn ? 'Light drizzle' : 'Mưa phùn nhẹ', icon: 'drizzle' };
    if (c <= 65) return { condition: isEn ? 'Rain showers' : 'Mưa rào nhẹ', icon: 'rain' };
    if (c <= 67) return { condition: isEn ? 'Freezing rain' : 'Mưa lạnh', icon: 'sleet' };
    if (c <= 77) return { condition: isEn ? 'Snowfall' : 'Tuyết rơi', icon: 'snow' };
    if (c <= 82) return { condition: isEn ? 'Passing showers' : 'Mưa rào từng đợt', icon: 'sunShower' };
    if (c <= 86) return { condition: isEn ? 'Snow showers' : 'Mưa tuyết', icon: 'heavySnow' };
    return { condition: isEn ? 'Thunderstorm' : 'Dông bão', icon: 'storm' };
}

export function isTripBeyondForecastHorizon(
    departDate: string,
    nowMs: number = Date.now(),
    horizonDays = 16
): boolean {
    const parsed = Date.parse(`${String(departDate || '').trim()}T00:00:00Z`);
    if (Number.isNaN(parsed)) return true;
    const todayUtc = Date.UTC(
        new Date(nowMs).getUTCFullYear(),
        new Date(nowMs).getUTCMonth(),
        new Date(nowMs).getUTCDate()
    );
    const diffDays = Math.round((parsed - todayUtc) / 86400000);
    return diffDays > horizonDays || diffDays < -1;
}

export function buildWeatherPackingAdvice(
    report: CityWeatherReport | undefined,
    lang: LangCode
): string[] {
    const isEn = lang === 'en';
    if (!report) return [];
    const days = Array.isArray(report.days) ? report.days : [];
    const minC = days.length > 0 ? Math.min(...days.map(d => d.minC)) : report.avgMinC;
    const maxC = days.length > 0 ? Math.max(...days.map(d => d.maxC)) : report.avgMaxC;
    const maxRain = days.length > 0 ? Math.max(...days.map(d => d.rainProb)) : 20;
    const maxWind = days.length > 0 ? Math.max(...days.map(d => d.windSpeedKmh ?? 12)) : 12;
    const tips: string[] = [];

    if (minC < 10) {
        tips.push(isEn
            ? `Cold (${minC}–${maxC}°C): pack warm coat, thermal layer & scarf.`
            : `Trời lạnh (${minC}–${maxC}°C): mang áo khoác dày, áo giữ nhiệt & khăn choàng.`);
    } else if (minC < 18) {
        tips.push(isEn
            ? `Cool mornings/evenings (${minC}–${maxC}°C): bring a light jacket or cardigan.`
            : `Sáng/tối se lạnh (${minC}–${maxC}°C): nên mang áo khoác mỏng hoặc cardigan.`);
    } else if (maxC >= 30) {
        tips.push(isEn
            ? `Warm & sunny (up to ${maxC}°C): breathable clothes, hat & sunscreen.`
            : `Nắng ấm (tới ${maxC}°C): đồ thoáng mát, mũ rộng vành & kem chống nắng.`);
    } else {
        tips.push(isEn
            ? `Mild weather (${minC}–${maxC}°C): comfortable walking outfits & sneakers.`
            : `Thời tiết dễ chịu (${minC}–${maxC}°C): trang phục gọn nhẹ & giày đi bộ thoải mái.`);
    }

    if (maxRain >= 40) {
        tips.push(isEn
            ? `Rain chance up to ${maxRain}%: pack compact umbrella or light raincoat.`
            : `Xác suất mưa tới ${maxRain}%: mang ô gấp gọn hoặc áo mưa mỏng.`);
    }
    if (maxWind >= 22) {
        tips.push(isEn
            ? `Breezy winds (~${maxWind} km/h): windbreaker recommended outdoors.`
            : `Gió khá mạnh (~${maxWind} km/h): nên có áo chắn gió khi đi ngoài trời.`);
    }
    if (maxC - minC >= 9) {
        tips.push(isEn
            ? `Wide daily swing (${maxC - minC}°C): dress in easy-to-peel layers.`
            : `Chênh lệch nhiệt ngày/đêm lớn (${maxC - minC}°C): mặc nhiều lớp dễ cởi.`);
    }
    return tips.slice(0, 3);
}

export function buildPeriodSummarySlots(
    dayWx: DailyWeatherSummary,
    lang: LangCode
): DayPeriodWeatherSlot[] {
    const isEn = lang === 'en';
    const hourly = Array.isArray(dayWx.hourly) ? dayWx.hourly : [];
    const pickNearest = (targetHour: number, fallbackFactor: number, rainDelta: number): HourlyWeatherPoint => {
        if (hourly.length > 0) {
            let best = hourly[0];
            let bestDiff = Infinity;
            for (const pt of hourly) {
                const h = Number(String(pt.hour || '00:00').split(':')[0]);
                const diff = Number.isFinite(h) ? Math.abs(h - targetHour) : 99;
                if (diff < bestDiff) {
                    bestDiff = diff;
                    best = pt;
                }
            }
            return best;
        }
        return {
            hour: `${String(targetHour).padStart(2, '0')}:00`,
            tempC: Math.round(dayWx.minC + (dayWx.maxC - dayWx.minC) * fallbackFactor),
            rainProb: Math.max(5, Math.min(95, dayWx.rainProb + rainDelta)),
            condition: dayWx.condition,
            icon: dayWx.icon
        };
    };

    const specs: Array<{ key: 'morning' | 'afternoon' | 'evening'; label: string; hour: number; factor: number; rainDelta: number }> = [
        { key: 'morning', label: isEn ? 'Morning' : 'Sáng', hour: 9, factor: 0.45, rainDelta: -5 },
        { key: 'afternoon', label: isEn ? 'Afternoon' : 'Chiều', hour: 15, factor: 0.95, rainDelta: 5 },
        { key: 'evening', label: isEn ? 'Evening' : 'Tối', hour: 19, factor: 0.35, rainDelta: 0 }
    ];
    return specs.map(spec => {
        const pt = pickNearest(spec.hour, spec.factor, spec.rainDelta);
        return {
            key: spec.key,
            label: spec.label,
            tempC: pt.tempC,
            rainProb: pt.rainProb,
            condition: pt.condition,
            icon: pt.icon
        };
    });
}

export function getOutdoorActivityWeatherAlert(
    block: { place: string; category?: string },
    hrWx: HourlyWeatherPoint | null,
    dayWx: DailyWeatherSummary | null,
    lang: LangCode
): ActivityWeatherAlert | null {
    if (!hrWx && !dayWx) return null;
    const placeNorm = stripDiacritics(String(block.place || ''));
    const isOutdoor = (block.category === 'play' && !INDOOR_RE.test(placeNorm))
        || (OUTDOOR_RE.test(placeNorm) && !INDOOR_RE.test(placeNorm));
    if (!isOutdoor) return null;

    const isEn = lang === 'en';
    const rainProb = hrWx ? hrWx.rainProb : dayWx!.rainProb;
    const tempC = hrWx ? hrWx.tempC : dayWx!.minC;

    if (rainProb >= 50) {
        return {
            level: 'rain',
            text: isEn ? `Rain ${rainProb}% · Bring umbrella` : `Mưa ${rainProb}% · Mang ô`
        };
    }
    if (tempC < 10) {
        return {
            level: 'cold',
            text: isEn ? `Cold ${tempC}°C · Dress warm` : `Lạnh ${tempC}°C · Mặc ấm`
        };
    }
    return null;
}
