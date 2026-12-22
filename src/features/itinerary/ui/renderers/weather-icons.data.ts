/**
 * Multicolor Meteocons/OpenWeather-inspired inline SVG weather icon set.
 * Designed for 14px-24px display with clear contrast on both Light and Dark surfaces,
 * using layered flat/duotone fills (no SVG <defs> IDs to prevent DOM ID collisions).
 */

export type WeatherIconKey =
    | 'sun'
    | 'sunHot'
    | 'partlyCloudy'
    | 'cloud'
    | 'overcast'
    | 'drizzle'
    | 'rain'
    | 'heavyRain'
    | 'sunShower'
    | 'storm'
    | 'wind'
    | 'fog'
    | 'haze'
    | 'cold'
    | 'sleet'
    | 'snow'
    | 'heavySnow'
    | 'humid';

const SVG_OPEN = '<svg viewBox="0 0 32 32" width="18" height="18" fill="none" class="tp-wx-svg" aria-hidden="true">';

export const WEATHER_ICON_SVGS: Record<WeatherIconKey, string> = {
    sun: `${SVG_OPEN}<circle cx="16" cy="16" r="7" fill="#FBBF24"/><circle cx="14.5" cy="14.5" r="4.2" fill="#FDE68A"/><circle cx="16" cy="16" r="7" stroke="#F59E0B" stroke-width="1.3"/><path d="M16 3.5v3M16 25.5v3M3.5 16h3M25.5 16h3M7.2 7.2l2.1 2.1M22.7 22.7l2.1 2.1M24.8 7.2l-2.1 2.1M9.3 22.7l-2.1 2.1" stroke="#F59E0B" stroke-width="2.2" stroke-linecap="round"/></svg>`,

    sunHot: `${SVG_OPEN}<circle cx="16" cy="16" r="8.2" fill="#F97316" fill-opacity=".22"/><circle cx="16" cy="16" r="6.6" fill="#F97316"/><circle cx="14.6" cy="14.6" r="3.8" fill="#FDE047"/><path d="M16 2.8v3.2M16 26v3.2M2.8 16H6M26 16h3.2M6.7 6.7l2.3 2.3M23 23l2.3 2.3M25.3 6.7L23 9M9 23l-2.3 2.3" stroke="#EA580C" stroke-width="2.3" stroke-linecap="round"/></svg>`,

    partlyCloudy: `${SVG_OPEN}<circle cx="20.5" cy="11.5" r="5.2" fill="#FBBF24"/><circle cx="19.3" cy="10.3" r="3" fill="#FEF08A"/><path d="M20.5 3.5v2M28.5 11.5h-2M26.2 5.8l-1.4 1.4M14.8 5.8l1.4 1.4" stroke="#F59E0B" stroke-width="1.9" stroke-linecap="round"/><path d="M23 25H9.5a5.5 5.5 0 0 1-.5-10.98A7.2 7.2 0 0 1 22.8 15a5 5 0 0 1 .2 10Z" fill="#E0F2FE" stroke="#94A3B8" stroke-width="1.3" stroke-linejoin="round"/><path d="M9.6 24.4H23a4.4 4.4 0 0 0 .8-8.72 5.2 5.2 0 0 1-5 6.32H8.4a4.8 4.8 0 0 0 1.2 2.4Z" fill="#BAE6FD"/></svg>`,

    cloud: `${SVG_OPEN}<path d="M23.5 24.5H9a6 6 0 0 1-.5-11.98A7.8 7.8 0 0 1 23.6 14a5.25 5.25 0 0 1-.1 10.5Z" fill="#E0F2FE" stroke="#94A3B8" stroke-width="1.4" stroke-linejoin="round"/><path d="M9 23.8h14.5a4.6 4.6 0 0 0 .6-9.15 5.6 5.6 0 0 1-5.4 6.75H7.8a5.4 5.4 0 0 0 1.2 2.4Z" fill="#BAE6FD"/></svg>`,

    overcast: `${SVG_OPEN}<path d="M24.8 18.8H14a4.4 4.4 0 0 1-.3-8.79A5.8 5.8 0 0 1 25 11.4a3.7 3.7 0 0 1-.2 7.4Z" fill="#94A3B8" stroke="#64748B" stroke-width="1.2" stroke-linejoin="round"/><path d="M21.5 25.5H8.5a5.5 5.5 0 0 1-.5-10.98A7 7 0 0 1 21.5 16a4.75 4.75 0 0 1 0 9.5Z" fill="#CBD5E1" stroke="#64748B" stroke-width="1.35" stroke-linejoin="round"/><path d="M8.5 24.8h13a4.1 4.1 0 0 0 .4-8.18 5.2 5.2 0 0 1-4.8 6.18H7.4a4.8 4.8 0 0 0 1.1 2Z" fill="#94A3B8" fill-opacity=".45"/></svg>`,

    drizzle: `${SVG_OPEN}<path d="M23 20.5H9.2a5.2 5.2 0 0 1-.4-10.38A6.8 6.8 0 0 1 22.8 11.6a4.5 4.5 0 0 1 .2 8.9Z" fill="#E0F2FE" stroke="#94A3B8" stroke-width="1.35" stroke-linejoin="round"/><path d="M9.4 19.9H23a3.9 3.9 0 0 0 .5-7.75 4.6 4.6 0 0 1-4.5 5.55H8.4a4.2 4.2 0 0 0 1 2.2Z" fill="#BAE6FD"/><path d="M11 23.8v2.2M16 25v2.2M21 23.8v2.2" stroke="#38BDF8" stroke-width="2.2" stroke-linecap="round"/><circle cx="13.5" cy="27.8" r="1.1" fill="#0EA5E9"/><circle cx="18.5" cy="27.8" r="1.1" fill="#0EA5E9"/></svg>`,

    rain: `${SVG_OPEN}<path d="M23 19.8H9.2a5.2 5.2 0 0 1-.4-10.38A6.8 6.8 0 0 1 22.8 10.9a4.5 4.5 0 0 1 .2 8.9Z" fill="#CBD5E1" stroke="#64748B" stroke-width="1.35" stroke-linejoin="round"/><path d="M9.4 19.2H23a3.9 3.9 0 0 0 .5-7.75 4.6 4.6 0 0 1-4.5 5.55H8.4a4.2 4.2 0 0 0 1 2.2Z" fill="#94A3B8" fill-opacity=".55"/><path d="M11.2 22.5l-1.4 4.8M16.4 22.5l-1.4 4.8M21.6 22.5l-1.4 4.8" stroke="#0EA5E9" stroke-width="2.3" stroke-linecap="round"/><path d="M11.2 22.5l-.6 2M16.4 22.5l-.6 2M21.6 22.5l-.6 2" stroke="#38BDF8" stroke-width="2.3" stroke-linecap="round"/></svg>`,

    heavyRain: `${SVG_OPEN}<path d="M23.2 19H9a5.2 5.2 0 0 1-.4-10.38A6.8 6.8 0 0 1 23 10.1a4.5 4.5 0 0 1 .2 8.9Z" fill="#64748B" stroke="#475569" stroke-width="1.35" stroke-linejoin="round"/><path d="M9.4 18.4H23a3.9 3.9 0 0 0 .5-7.75 4.6 4.6 0 0 1-4.5 5.55H8.4a4.2 4.2 0 0 0 1 2.2Z" fill="#475569" fill-opacity=".65"/><path d="M9.8 21.8l-1.8 6M14.6 21.8l-1.8 6M19.4 21.8l-1.8 6M24.2 21.8l-1.8 6" stroke="#0284C7" stroke-width="2.2" stroke-linecap="round"/><path d="M9.8 21.8l-.7 2.4M19.4 21.8l-.7 2.4" stroke="#38BDF8" stroke-width="2.2" stroke-linecap="round"/></svg>`,

    sunShower: `${SVG_OPEN}<circle cx="21.5" cy="10" r="4.6" fill="#FBBF24"/><circle cx="20.4" cy="9" r="2.6" fill="#FEF08A"/><path d="M21.5 3v1.8M28.5 10h-1.8M26.5 5l-1.2 1.2M16.5 5l1.2 1.2" stroke="#F59E0B" stroke-width="1.8" stroke-linecap="round"/><path d="M22.2 21H9.4a4.8 4.8 0 0 1-.4-9.58A6.2 6.2 0 0 1 22 12.8a4.1 4.1 0 0 1 .2 8.2Z" fill="#E0F2FE" stroke="#94A3B8" stroke-width="1.3" stroke-linejoin="round"/><path d="M12.2 23.5l-1.2 4M17 23.5l-1.2 4M21.8 23.5l-1.2 4" stroke="#0EA5E9" stroke-width="2.2" stroke-linecap="round"/></svg>`,

    storm: `${SVG_OPEN}<path d="M23.2 19.2H9a5.2 5.2 0 0 1-.4-10.38A6.8 6.8 0 0 1 23 10.3a4.5 4.5 0 0 1 .2 8.9Z" fill="#64748B" stroke="#475569" stroke-width="1.35" stroke-linejoin="round"/><path d="M9.4 18.6H23a3.9 3.9 0 0 0 .5-7.75 4.6 4.6 0 0 1-4.5 5.55H8.4a4.2 4.2 0 0 0 1 2.2Z" fill="#334155" fill-opacity=".6"/><path d="M17.2 16.5l-4.2 6.2h3.4l-1.6 6.3 5.6-7.8h-3.4l.2-4.7Z" fill="#FACC15" stroke="#F59E0B" stroke-width="1.1" stroke-linejoin="round"/><path d="M9.8 22.8l-1 3.2M23 22.8l-1 3.2" stroke="#38BDF8" stroke-width="2" stroke-linecap="round"/></svg>`,

    wind: `${SVG_OPEN}<path d="M4 12.5h17.2a3.3 3.3 0 1 0-2.6-5.3" stroke="#0EA5E9" stroke-width="2.4" stroke-linecap="round"/><path d="M4 17.5h20.5a3.5 3.5 0 1 1-2.8 5.6" stroke="#38BDF8" stroke-width="2.4" stroke-linecap="round"/><path d="M6 22.5h9.2a2.5 2.5 0 1 1-2 4" stroke="#7DD3FC" stroke-width="2.2" stroke-linecap="round"/></svg>`,

    fog: `${SVG_OPEN}<path d="M23.2 19H9a5 5 0 0 1-.4-9.98A6.6 6.6 0 0 1 23 10.5a4.3 4.3 0 0 1 .2 8.5Z" fill="#E0F2FE" stroke="#94A3B8" stroke-width="1.3" stroke-linejoin="round"/><path d="M5.5 22.2h21" stroke="#94A3B8" stroke-width="2.2" stroke-linecap="round"/><path d="M8 25.8h16" stroke="#38BDF8" stroke-width="2.2" stroke-linecap="round"/><path d="M11.5 29h9" stroke="#CBD5E1" stroke-width="2" stroke-linecap="round"/></svg>`,

    haze: `${SVG_OPEN}<path d="M10 17.5a6 6 0 0 1 12 0Z" fill="#FBBF24"/><path d="M11.8 17.5a4.2 4.2 0 0 1 8.4 0Z" fill="#FEF08A"/><path d="M16 5.5v3M7.8 9.2l2.1 2.1M24.2 9.2l-2.1 2.1" stroke="#F59E0B" stroke-width="2.1" stroke-linecap="round"/><path d="M4.5 20.5h23" stroke="#F59E0B" stroke-width="2.2" stroke-linecap="round"/><path d="M7 24.2h18" stroke="#FB923C" stroke-width="2.2" stroke-linecap="round"/><path d="M10.5 27.8h11" stroke="#FDBA74" stroke-width="2.1" stroke-linecap="round"/></svg>`,

    cold: `${SVG_OPEN}<path d="M15.5 18.2V7a3 3 0 0 0-6 0v11.2a5.5 5.5 0 1 0 6 0Z" fill="#E0F2FE" stroke="#0284C7" stroke-width="1.6" stroke-linejoin="round"/><circle cx="12.5" cy="23" r="3.2" fill="#0EA5E9"/><path d="M12.5 11.5V22" stroke="#0EA5E9" stroke-width="2.6" stroke-linecap="round"/><path d="M23.5 8v8M19.8 10l7.4 4M27.2 10l-7.4 4" stroke="#38BDF8" stroke-width="1.8" stroke-linecap="round"/></svg>`,

    sleet: `${SVG_OPEN}<path d="M23 19.5H9.2a5.2 5.2 0 0 1-.4-10.38A6.8 6.8 0 0 1 22.8 10.6a4.5 4.5 0 0 1 .2 8.9Z" fill="#CBD5E1" stroke="#64748B" stroke-width="1.35" stroke-linejoin="round"/><path d="M11.2 22.5l-1.2 4.2M21.4 22.5l-1.2 4.2" stroke="#0EA5E9" stroke-width="2.2" stroke-linecap="round"/><circle cx="16" cy="24.2" r="1.9" fill="#E0F2FE" stroke="#38BDF8" stroke-width="1.3"/><circle cx="15.2" cy="28.2" r="1.3" fill="#7DD3FC"/></svg>`,

    snow: `${SVG_OPEN}<path d="M16 4v24M5.6 10l20.8 12M26.4 10L5.6 22" stroke="#38BDF8" stroke-width="2.2" stroke-linecap="round"/><path d="M13.2 6.8L16 9.5l2.8-2.7M13.2 25.2L16 22.5l2.8 2.7M7.2 14l3.5-1-.9-3.6M24.8 18l-3.5 1 .9 3.6M24.8 14l-3.5-1 .9-3.6M7.2 18l3.5 1-.9 3.6" stroke="#0EA5E9" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/><circle cx="16" cy="16" r="3" fill="#E0F2FE" stroke="#0284C7" stroke-width="1.6"/></svg>`,

    heavySnow: `${SVG_OPEN}<path d="M23 19.2H9.2a5.2 5.2 0 0 1-.4-10.38A6.8 6.8 0 0 1 22.8 10.3a4.5 4.5 0 0 1 .2 8.9Z" fill="#E0F2FE" stroke="#94A3B8" stroke-width="1.35" stroke-linejoin="round"/><path d="M9.4 18.6H23a3.9 3.9 0 0 0 .5-7.75 4.6 4.6 0 0 1-4.5 5.55H8.4a4.2 4.2 0 0 0 1 2.2Z" fill="#BAE6FD"/><circle cx="10.5" cy="23.2" r="1.8" fill="#E0F2FE" stroke="#38BDF8" stroke-width="1.2"/><circle cx="16" cy="25.2" r="1.9" fill="#E0F2FE" stroke="#0EA5E9" stroke-width="1.2"/><circle cx="21.5" cy="23.2" r="1.8" fill="#E0F2FE" stroke="#38BDF8" stroke-width="1.2"/><circle cx="12.8" cy="28" r="1.3" fill="#7DD3FC"/><circle cx="19.2" cy="28" r="1.3" fill="#7DD3FC"/></svg>`,

    humid: `${SVG_OPEN}<path d="M16 4.2s8.5 9.2 8.5 15.6a8.5 8.5 0 0 1-17 0C7.5 13.4 16 4.2 16 4.2Z" fill="#0EA5E9" stroke="#0284C7" stroke-width="1.4" stroke-linejoin="round"/><path d="M16 6.8s6 7.4 6 12.6a6 6 0 0 1-10.2 4.2 6.8 6.8 0 0 0 7.7-6.6c0-4-3.5-10.2-3.5-10.2Z" fill="#38BDF8" fill-opacity=".55"/><path d="M12 20.5a4.2 4.2 0 0 0 3.6 3.2" stroke="#E0F2FE" stroke-width="2" stroke-linecap="round"/></svg>`
};

const KEY_ALIASES: Record<string, WeatherIconKey> = {
    sun: 'sun',
    clear: 'sun',
    sunny: 'sun',
    sunhot: 'sunHot',
    hot: 'sunHot',
    partlycloudy: 'partlyCloudy',
    partly: 'partlyCloudy',
    cloud: 'cloud',
    cloudy: 'cloud',
    overcast: 'overcast',
    drizzle: 'drizzle',
    rain: 'rain',
    heavyrain: 'heavyRain',
    sunshower: 'sunShower',
    storm: 'storm',
    thunderstorm: 'storm',
    wind: 'wind',
    windy: 'wind',
    fog: 'fog',
    mist: 'fog',
    haze: 'haze',
    cold: 'cold',
    sleet: 'sleet',
    snow: 'snow',
    heavysnow: 'heavySnow',
    humid: 'humid'
};

/**
 * Safely resolves any semantic key, weather emoji, or legacy simulated SVG string
 * to a trusted multicolor inline SVG icon. Never returns raw untrusted SVG input.
 */
export function resolveWeatherIconSvg(icon: string): string | null {
    const raw = String(icon || '').trim();
    if (!raw) return '';

    const normalized = raw.toLowerCase().replace(/[^a-z]/g, '');
    if (normalized && normalized in KEY_ALIASES) {
        return WEATHER_ICON_SVGS[KEY_ALIASES[normalized]];
    }

    // Emoji & Unicode weather symbol mappings (live API, seasonal fallback, saved trips)
    if (/⛈|⚡/.test(raw)) return WEATHER_ICON_SVGS.storm;
    if (/🌨/.test(raw)) return WEATHER_ICON_SVGS.heavySnow;
    if (/❄/.test(raw)) return WEATHER_ICON_SVGS.snow;
    if (/🌦/.test(raw)) return WEATHER_ICON_SVGS.sunShower;
    if (/🌧|☂/.test(raw)) return WEATHER_ICON_SVGS.rain;
    if (/🌫/.test(raw)) return WEATHER_ICON_SVGS.fog;
    if (/🌬|💨/.test(raw)) return WEATHER_ICON_SVGS.wind;
    if (/⛅|🌤/.test(raw)) return WEATHER_ICON_SVGS.partlyCloudy;
    if (/☁/.test(raw)) return WEATHER_ICON_SVGS.cloud;
    if (/☀|🌞/.test(raw)) return WEATHER_ICON_SVGS.sun;
    if (/🌡/.test(raw)) return WEATHER_ICON_SVGS.cold;
    if (/💧/.test(raw)) return WEATHER_ICON_SVGS.humid;

    // Legacy saved trips that stored raw <svg> from older weather-simulation.data.ts
    if (/^<svg\b/i.test(raw)) {
        if (/#F97316|#EA580C/i.test(raw)) return WEATHER_ICON_SVGS.sunHot;
        if (/M13 13l-2\.5 4\.5/i.test(raw)) return WEATHER_ICON_SVGS.storm;
        if (/#0284C7.*stroke-width="2\.2"/i.test(raw)) return WEATHER_ICON_SVGS.heavyRain;
        if (/M9\.5 19\.5l-\.8 2\.5/i.test(raw)) return WEATHER_ICON_SVGS.sunShower;
        if (/M8\.5 18l-1 3\.5/i.test(raw)) return WEATHER_ICON_SVGS.rain;
        if (/M8\.5 18\.5v1\.5/i.test(raw)) return WEATHER_ICON_SVGS.drizzle;
        if (/M8\.5 17\.5l-\.8 3/i.test(raw)) return WEATHER_ICON_SVGS.sleet;
        if (/cx="10" cy="21\.5"/i.test(raw)) return WEATHER_ICON_SVGS.heavySnow;
        if (/M12 2v20M2 12h20/i.test(raw)) return WEATHER_ICON_SVGS.snow;
        if (/M17\.7 7\.7a2\.5/i.test(raw)) return WEATHER_ICON_SVGS.wind;
        if (/M5 17\.5h14M7 20\.5h10/i.test(raw)) return WEATHER_ICON_SVGS.fog;
        if (/#D97706/i.test(raw)) return WEATHER_ICON_SVGS.haze;
        if (/M14 14\.76V4/i.test(raw)) return WEATHER_ICON_SVGS.cold;
        if (/M12 3s6 6\.4/i.test(raw)) return WEATHER_ICON_SVGS.humid;
        if (/M19 15h-8/i.test(raw)) return WEATHER_ICON_SVGS.overcast;
        if (/cx="15" cy="9"/i.test(raw)) return WEATHER_ICON_SVGS.partlyCloudy;
        if (/M17\.5 19H7\.5/i.test(raw)) return WEATHER_ICON_SVGS.cloud;
        if (/#FBBF24/i.test(raw)) return WEATHER_ICON_SVGS.sun;
        return WEATHER_ICON_SVGS.partlyCloudy;
    }

    return null;
}
