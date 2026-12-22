export interface WeatherPattern {
    id: string;
    condition: string;
    icon: string;
    tempDelta: number;
    rainDelta: number;
    minBaseTemp?: number; // Minimum base temperature for this pattern to appear
    maxBaseTemp?: number; // Maximum base temperature for this pattern to appear
}

const WEATHER_ICONS = {
    sun: 'sun',
    sunHot: 'sunHot',
    partlyCloudy: 'partlyCloudy',
    cloud: 'cloud',
    overcast: 'overcast',
    drizzle: 'drizzle',
    rain: 'rain',
    heavyRain: 'heavyRain',
    sunShower: 'sunShower',
    storm: 'storm',
    wind: 'wind',
    fog: 'fog',
    haze: 'haze',
    cold: 'cold',
    sleet: 'sleet',
    snow: 'snow',
    heavySnow: 'heavySnow',
    humid: 'humid'
} as const;

export const WEATHER_PATTERNS_VI: WeatherPattern[] = [
    // 1. Sunny & Clear (All climates)
    { id: 'clear', condition: 'Nắng nhẹ, trời trong', icon: WEATHER_ICONS.sun, tempDelta: 1, rainDelta: -15 },
    { id: 'warm-sunny', condition: 'Nắng ấm, quang mây', icon: WEATHER_ICONS.sunHot, tempDelta: 2, rainDelta: -18, minBaseTemp: 15 },
    { id: 'hot-sunny', condition: 'Nắng gắt, tia UV cao', icon: WEATHER_ICONS.sunHot, tempDelta: 4, rainDelta: -25, minBaseTemp: 26 },
    { id: 'dry-heat', condition: 'Nắng hanh, không khí khô', icon: WEATHER_ICONS.haze, tempDelta: 3, rainDelta: -20, minBaseTemp: 24 },

    // 2. Cloudy & Mild (All climates)
    { id: 'partly-cloudy', condition: 'Ít mây, mát mẻ dễ chịu', icon: WEATHER_ICONS.partlyCloudy, tempDelta: 0, rainDelta: -8 },
    { id: 'cloudy-mild', condition: 'Nhiều mây, nắng gián đoạn', icon: WEATHER_ICONS.cloud, tempDelta: -1, rainDelta: 5 },
    { id: 'overcast', condition: 'Trời âm u, mây dày đặc', icon: WEATHER_ICONS.overcast, tempDelta: -2, rainDelta: 15 },

    // 3. Tropical & Monsoon (Southeast Asia, South Asia, Islands)
    { id: 'humid-warm', condition: 'Nắng oi, độ ẩm cao', icon: WEATHER_ICONS.humid, tempDelta: 2, rainDelta: 10, minBaseTemp: 25 },
    { id: 'sun-shower', condition: 'Mưa rào bất chợt rồi tạnh', icon: WEATHER_ICONS.sunShower, tempDelta: -1, rainDelta: 30, minBaseTemp: 20 },
    { id: 'tropical-storm', condition: 'Mưa rào & giông buổi chiều', icon: WEATHER_ICONS.storm, tempDelta: -3, rainDelta: 50, minBaseTemp: 22 },
    { id: 'heavy-rain', condition: 'Mưa lớn diện rộng', icon: WEATHER_ICONS.heavyRain, tempDelta: -3, rainDelta: 60, minBaseTemp: 12 },

    // 4. Rain & Wind (Temperate, Europe, East Asia)
    { id: 'light-rain', condition: 'Có mưa rào nhẹ', icon: WEATHER_ICONS.rain, tempDelta: -2, rainDelta: 35, minBaseTemp: 4 },
    { id: 'drizzle', condition: 'Mưa phùn rải rác', icon: WEATHER_ICONS.drizzle, tempDelta: -2, rainDelta: 25, minBaseTemp: 2, maxBaseTemp: 24 },
    { id: 'breezy', condition: 'Trời quang, gió mùa thổi mạnh', icon: WEATHER_ICONS.wind, tempDelta: -2, rainDelta: -10 },
    { id: 'morning-fog', condition: 'Sương mù nhẹ buổi sáng', icon: WEATHER_ICONS.fog, tempDelta: -1, rainDelta: 5, maxBaseTemp: 22 },

    // 5. Cold & Sub-zero (Winter East Asia, Europe, North America, Highlands)
    { id: 'crisp-cold', condition: 'Trời se lạnh, hanh khô', icon: WEATHER_ICONS.cold, tempDelta: -3, rainDelta: -12, maxBaseTemp: 16 },
    { id: 'freezing-wind', condition: 'Rét buốt, gió lạnh', icon: WEATHER_ICONS.wind, tempDelta: -5, rainDelta: -5, maxBaseTemp: 8 },
    { id: 'sleet', condition: 'Mưa tuyết lẫn lộn, đường trơn', icon: WEATHER_ICONS.sleet, tempDelta: -4, rainDelta: 35, minBaseTemp: -3, maxBaseTemp: 5 },
    { id: 'light-snow', condition: 'Trời rét, có tuyết rơi nhẹ', icon: WEATHER_ICONS.snow, tempDelta: -5, rainDelta: 25, maxBaseTemp: 3 },
    { id: 'heavy-snow', condition: 'Tuyết rơi dày, nhiệt độ âm', icon: WEATHER_ICONS.heavySnow, tempDelta: -7, rainDelta: 40, maxBaseTemp: 0 }
];

export const WEATHER_PATTERNS_EN: WeatherPattern[] = [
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
