'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const origLocalStorage = global.localStorage;
const origNavigator = global.navigator;
const origFetch = global.fetch;

let advisory;
let wxApi;

function createMemoryStorage() {
    const store = new Map();
    return {
        getItem: k => (store.has(k) ? store.get(k) : null),
        setItem: (k, v) => { store.set(k, String(v)); },
        removeItem: k => { store.delete(k); },
        clear: () => { store.clear(); },
        _store: store
    };
}

function makeReq(overrides = {}) {
    return {
        origin: 'TP. Hồ Chí Minh',
        destination: 'Thượng Hải',
        departDate: '2026-12-28',
        returnDate: '2026-12-30',
        days: 3,
        adults: 2,
        children: 0,
        flightCabin: 'Economy',
        flightTime: 'any',
        directOnly: false,
        flightNotes: '',
        hotelStars: '4★',
        hotelArea: '',
        hotelAmenities: '',
        hotelBudget: '',
        tripStyle: 'balanced',
        extraNotes: '',
        lang: 'vi',
        ...overrides
    };
}

test.before(async () => {
    advisory = await loadTsModule(path.join(ROOT, 'src/features/itinerary/domain/weather-advisory.helper.ts'));
    wxApi = await loadTsModule(path.join(ROOT, 'src/features/itinerary/infrastructure/weather.api.ts'));
});

test.afterEach(() => {
    Object.defineProperty(global, 'localStorage', { value: origLocalStorage, configurable: true, writable: true });
    Object.defineProperty(global, 'navigator', { value: origNavigator, configurable: true, writable: true });
    global.fetch = origFetch;
});

test('decodeWmoWeather, isTripBeyondForecastHorizon, packing advice, periods & outdoor alerts cover 100% branches', () => {
    const codes = [undefined, -1, 0, 2, 3, 45, 53, 61, 66, 73, 81, 85, 95];
    for (const lang of ['vi', 'en']) {
        for (const c of codes) {
            const res = advisory.decodeWmoWeather(c, lang);
            assert.ok(res.condition.length > 2 && res.icon.length > 1);
        }
    }

    const baseNow = Date.parse('2026-12-26T00:00:00Z');
    assert.equal(advisory.isTripBeyondForecastHorizon('2026-12-28', baseNow), false);
    assert.equal(advisory.isTripBeyondForecastHorizon('2027-02-06', baseNow), true);
    assert.equal(advisory.isTripBeyondForecastHorizon('2026-12-20', baseNow), true);
    assert.equal(advisory.isTripBeyondForecastHorizon('invalid-date', baseNow), true);
    assert.equal(advisory.isTripBeyondForecastHorizon('', baseNow), true);
    assert.equal(typeof advisory.isTripBeyondForecastHorizon('2027-12-30'), 'boolean');

    // Packing advice: empty, cold+rain+wind+swing, cool, warm, mild, fallback avg without days
    assert.deepEqual(advisory.buildWeatherPackingAdvice(undefined, 'vi'), []);
    const coldTipsVi = advisory.buildWeatherPackingAdvice({
        city: 'Shanghai', historicalNote: '', avgMinC: 4, avgMaxC: 14, rainyDaysHint: '',
        days: [{ date: '2027-02-06', minC: 4, maxC: 14, rainProb: 60, windSpeedKmh: 26, condition: 'Mưa', icon: 'rain', source: 'seasonal' }]
    }, 'vi');
    assert.equal(coldTipsVi.length, 3);
    assert.ok(coldTipsVi.some(s => s.includes('áo khoác')));
    assert.ok(coldTipsVi.some(s => s.includes('ô')));

    const coldTipsEn = advisory.buildWeatherPackingAdvice({
        city: 'Shanghai', historicalNote: '', avgMinC: 4, avgMaxC: 14, rainyDaysHint: '',
        days: [{ date: '2027-02-06', minC: 4, maxC: 14, rainProb: 60, windSpeedKmh: 26, condition: 'Rain', icon: 'rain', source: 'seasonal' }]
    }, 'en');
    assert.equal(coldTipsEn.length, 3);

    const coolSwingEn = advisory.buildWeatherPackingAdvice({
        city: 'Da Lat', historicalNote: '', avgMinC: 14, avgMaxC: 24, rainyDaysHint: '',
        days: [{ date: '2026-12-28', minC: 14, maxC: 24, rainProb: 15, condition: 'Clear', icon: 'sun', source: 'live' }]
    }, 'en');
    assert.ok(coolSwingEn.some(s => s.includes('jacket')) && coolSwingEn.some(s => s.includes('layers')));

    const coolSwingVi = advisory.buildWeatherPackingAdvice({
        city: 'Đà Lạt', historicalNote: '', avgMinC: 14, avgMaxC: 24, rainyDaysHint: '',
        days: [{ date: '2026-12-28', minC: 14, maxC: 24, rainProb: 15, condition: 'Nắng', icon: 'sun', source: 'live' }]
    }, 'vi');
    assert.ok(coolSwingVi.some(s => s.includes('áo khoác mỏng')) && coolSwingVi.some(s => s.includes('nhiều lớp')));

    const warmVi = advisory.buildWeatherPackingAdvice({ city: 'HCM', historicalNote: '', avgMinC: 25, avgMaxC: 34, rainyDaysHint: '', days: null }, 'vi');
    assert.ok(warmVi[0].includes('Nắng ấm'));
    const warmEn = advisory.buildWeatherPackingAdvice({ city: 'HCM', historicalNote: '', avgMinC: 25, avgMaxC: 34, rainyDaysHint: '', days: [] }, 'en');
    assert.ok(warmEn[0].includes('Warm & sunny'));

    const mildVi = advisory.buildWeatherPackingAdvice({
        city: 'Đà Nẵng', historicalNote: '', avgMinC: 21, avgMaxC: 27, rainyDaysHint: '',
        days: [{ date: '2026-12-28', minC: 21, maxC: 27, rainProb: 10, windSpeedKmh: 24, condition: 'Mát', icon: 'sun', source: 'live' }]
    }, 'vi');
    assert.ok(mildVi[0].includes('dễ chịu') && mildVi[1].includes('Gió'));
    const mildEn = advisory.buildWeatherPackingAdvice({
        city: 'Da Nang', historicalNote: '', avgMinC: 21, avgMaxC: 27, rainyDaysHint: '',
        days: [{ date: '2026-12-28', minC: 21, maxC: 27, rainProb: 10, condition: 'Mild', icon: 'sun', source: 'live' }]
    }, 'en');
    assert.ok(mildEn[0].includes('Mild'));

    // Period slots with hourly (incl bad hour string) and without hourly
    const slotsWithHourly = advisory.buildPeriodSummarySlots({
        date: '2026-12-28', minC: 8, maxC: 16, rainProb: 30, condition: 'Cloudy', icon: 'cloud', source: 'live',
        hourly: [
            { hour: '', tempC: 9, rainProb: 20, condition: 'Cloudy', icon: 'cloud' },
            { hour: 'bad', tempC: 9, rainProb: 20, condition: 'Cloudy', icon: 'cloud' },
            { hour: '09:00', tempC: 10, rainProb: 25, condition: 'Morning', icon: 'partlyCloudy' },
            { hour: '15:00', tempC: 16, rainProb: 35, condition: 'Afternoon', icon: 'sun' },
            { hour: '19:00', tempC: 11, rainProb: 40, condition: 'Evening', icon: 'rain' }
        ]
    }, 'vi');
    assert.equal(slotsWithHourly.length, 3);
    assert.equal(slotsWithHourly[0].tempC, 10);
    assert.equal(slotsWithHourly[1].tempC, 16);
    assert.equal(slotsWithHourly[2].tempC, 11);

    const slotsFallback = advisory.buildPeriodSummarySlots({
        date: '2026-12-28', minC: 8, maxC: 18, rainProb: 30, condition: 'Cloudy', icon: 'cloud', source: 'seasonal'
    }, 'en');
    assert.equal(slotsFallback.length, 3);
    assert.equal(slotsFallback[0].label, 'Morning');

    // Outdoor activity alerts: rain, cold, indoor excluded, null wx, dayWx fallback
    assert.equal(advisory.getOutdoorActivityWeatherAlert({ place: 'The Bund', category: 'play' }, null, null, 'vi'), null);
    assert.equal(advisory.getOutdoorActivityWeatherAlert({ place: 'Shanghai Museum', category: 'play' }, { hour: '10:00', tempC: 5, rainProb: 80, condition: 'Rain', icon: 'rain' }, null, 'en'), null);
    assert.equal(advisory.getOutdoorActivityWeatherAlert({ place: 'Din Tai Fung', category: 'food' }, { hour: '12:00', tempC: 5, rainProb: 80, condition: 'Rain', icon: 'rain' }, null, 'en'), null);
    assert.equal(advisory.getOutdoorActivityWeatherAlert({ place: 'The Bund', category: 'play' }, { hour: '15:00', tempC: 18, rainProb: 20, condition: 'Clear', icon: 'sun' }, null, 'en'), null);

    const rainVi = advisory.getOutdoorActivityWeatherAlert({ place: 'Bến Thượng Hải', category: 'play' }, { hour: '15:00', tempC: 14, rainProb: 65, condition: 'Rain', icon: 'rain' }, null, 'vi');
    assert.equal(rainVi.level, 'rain');
    assert.ok(rainVi.text.includes('65%'));
    const rainEn = advisory.getOutdoorActivityWeatherAlert({ place: 'The Bund' }, null, { date: '2026-12-28', minC: 14, maxC: 20, rainProb: 55, condition: 'Rain', icon: 'rain', source: 'live' }, 'en');
    assert.equal(rainEn.level, 'rain');

    const coldVi = advisory.getOutdoorActivityWeatherAlert({ place: 'Phố cổ Dự Viên' }, { hour: '19:00', tempC: 7, rainProb: 15, condition: 'Cold', icon: 'cold' }, null, 'vi');
    assert.equal(coldVi.level, 'cold');
    assert.ok(coldVi.text.includes('7°C'));
    const coldEn = advisory.getOutdoorActivityWeatherAlert({ place: '' }, null, { date: '2026-12-28', minC: 6, maxC: 12, rainProb: 15, condition: 'Cold', icon: 'cold', source: 'seasonal' }, 'en');
    assert.equal(coldEn, null);
    const coldBundEn = advisory.getOutdoorActivityWeatherAlert({ place: 'The Bund', category: 'play' }, null, { date: '2026-12-28', minC: 6, maxC: 12, rainProb: 15, condition: 'Cold', icon: 'cold', source: 'seasonal' }, 'en');
    assert.equal(coldBundEn.level, 'cold');
});

test('fetchTripWeatherApi covers Open-Meteo live success, >16 days seasonal cache, offline, HTTP/network failure & cache TTL', async () => {
    const mem = createMemoryStorage();
    Object.defineProperty(global, 'localStorage', { value: mem, configurable: true, writable: true });
    const nowMs = Date.parse('2026-12-26T00:00:00Z');

    // 1. Live Open-Meteo API success (within 16 days)
    const reqNear = makeReq({ departDate: '2026-12-28', returnDate: '2026-12-30' });
    const fetchedUrls = [];
    const liveFetch = async url => {
        fetchedUrls.push(url);
        return {
            ok: true,
            json: async () => ({
                current: { temperature_2m: 11.4, weather_code: 3, relative_humidity_2m: 72 },
                daily: {
                    time: ['2026-12-28', '2026-12-29'],
                    weather_code: [1, 61],
                    temperature_2m_min: [5.2, 4.4],
                    temperature_2m_max: [14.1, 11.8],
                    precipitation_probability_max: [20, 70],
                    wind_speed_10m_max: [18.4, 24.2]
                },
                hourly: {
                    time: ['2026-12-28T09:00', '2026-12-28T15:00', '2026-12-99T12:00'],
                    temperature_2m: [8.5, 13.7, 10],
                    precipitation_probability: [15, 25, 10],
                    weather_code: [1, 2, 0]
                }
            })
        };
    };

    const liveRes = await wxApi.fetchTripWeatherApi(reqNear, 'vi', { nowMs, fetchFn: liveFetch });
    assert.equal(liveRes.mode, 'live');
    assert.equal(fetchedUrls.length, 2);
    assert.ok(fetchedUrls[0].includes('api.open-meteo.com/v1/forecast'));
    assert.ok(fetchedUrls[0].includes('wind_speed_10m_max'));
    assert.ok(fetchedUrls[0].includes('relative_humidity_2m'));
    assert.equal(liveRes.destination.currentTempC, 11);
    assert.equal(liveRes.destination.currentHumidityPct, 72);
    assert.equal(liveRes.destination.currentWindKmh, 18);
    assert.equal(liveRes.destination.days[0].source, 'live');
    assert.equal(liveRes.destination.days[0].hourly.length, 2);
    assert.equal(liveRes.destination.days[1].hourly.length, 6); // falls back to seasonal hourly when day has no live hourly
    assert.equal(liveRes.destination.days[2].source, 'seasonal'); // uncovered trailing day keeps seasonal baseline

    // Cache hit skips network
    const cachedRes = await wxApi.fetchTripWeatherApi(reqNear, 'vi', {
        nowMs: nowMs + 60_000,
        fetchFn: async () => { throw new Error('Should use localStorage cache'); }
    });
    assert.equal(cachedRes.mode, 'live');
    assert.ok([...mem._store.keys()].some(k => k.startsWith('trip-planner:weather:')));

    // Expired cache re-fetches; non-OK and network throw fall back cleanly to seasonal
    const failRes = await wxApi.fetchTripWeatherApi(reqNear, 'vi', {
        nowMs: nowMs + 31 * 60 * 1000,
        fetchFn: async () => ({ ok: false })
    });
    assert.equal(failRes.mode, 'seasonal');

    const throwRes = await wxApi.fetchTripWeatherApi(reqNear, 'en', {
        isForceRefresh: true,
        nowMs,
        fetchFn: async () => { throw new Error('Network down'); }
    });
    assert.equal(throwRes.mode, 'seasonal');

    // 2. Trip > 16 days ahead (2027-02-06) uses Seasonal Climate Baseline without calling Open-Meteo
    let calledFar = false;
    const farReq = makeReq({ departDate: '2027-02-06', returnDate: '2027-02-09' });
    const farRes = await wxApi.fetchTripWeatherApi(farReq, 'vi', {
        nowMs,
        fetchFn: async () => { calledFar = true; return { ok: true, json: async () => ({}) }; }
    });
    assert.equal(calledFar, false, 'Trips > 16 days ahead must skip Open-Meteo and use seasonal baseline');
    assert.equal(farRes.mode, 'seasonal');
    assert.equal(farRes.destination.days.length, 4);
    assert.equal(wxApi.readCachedTripWeather(wxApi.buildWeatherCacheKey(farReq, 'vi'), nowMs + 60_000)?.mode, 'seasonal');

    // 3. Offline mode + blank fields + default opts/nowMs paths + online blank departDate
    Object.defineProperty(global, 'navigator', { value: { onLine: false }, configurable: true, writable: true });
    const blankRes = await wxApi.fetchTripWeatherApi(makeReq({ origin: '', destination: '', departDate: '', returnDate: '' }), 'vi');
    assert.equal(blankRes.mode, 'seasonal');
    wxApi.writeCachedTripWeather(wxApi.buildWeatherCacheKey(farReq, 'vi'), farRes);
    assert.ok(wxApi.readCachedTripWeather(wxApi.buildWeatherCacheKey(farReq, 'vi')));
    Object.defineProperty(global, 'navigator', { value: origNavigator, configurable: true, writable: true });
    const onlineBlankDate = await wxApi.fetchTripWeatherApi(makeReq({ departDate: '' }), 'vi', { isForceRefresh: true, nowMs });
    assert.equal(onlineBlankDate.mode, 'seasonal');

    // Default fetch path + partial Open-Meteo payload (missing optional daily/hourly fields + empty hourly timestamp)
    global.fetch = async () => ({
        ok: true,
        json: async () => ({
            current: { temperature_2m: 20, weather_code: 0 },
            daily: { time: ['2026-12-28'] },
            hourly: { time: ['', '2026-12-28T09:00'] }
        })
    });
    const partialRes = await wxApi.fetchTripWeatherApi(reqNear, 'en', { isForceRefresh: true, nowMs });
    assert.equal(partialRes.mode, 'live');

    // Storage edge cases: corrupt JSON, missing localStorage, throwing setItem
    const key = wxApi.buildWeatherCacheKey(reqNear, 'vi');
    mem.setItem(key, '{bad json');
    assert.equal(wxApi.readCachedTripWeather(key, nowMs), null);
    mem.setItem(key, JSON.stringify({ ts: nowMs, data: {} }));
    assert.equal(wxApi.readCachedTripWeather(key, nowMs), null);
    Object.defineProperty(global, 'localStorage', { value: undefined, configurable: true, writable: true });
    assert.equal(wxApi.readCachedTripWeather(key, nowMs), null);
    wxApi.writeCachedTripWeather(key, farRes, nowMs);
    Object.defineProperty(global, 'localStorage', {
        value: { getItem: () => null, setItem: () => { throw new Error('quota'); } },
        configurable: true,
        writable: true
    });
    wxApi.writeCachedTripWeather(key, farRes, nowMs);

    // findDayWeather & findHourlyWeather null/edge cases
    assert.equal(wxApi.findDayWeather(undefined, '2026-12-28'), null);
    assert.equal(wxApi.findDayWeather(farRes, '1999-01-01'), null);
    assert.equal(wxApi.findHourlyWeather(null, '09:00'), null);
    assert.equal(wxApi.findHourlyWeather({ date: 'x', minC: 1, maxC: 2, rainProb: 0, condition: '', icon: '', source: 'live', hourly: [{ hour: '09:00', tempC: 12, rainProb: 10, condition: '', icon: '' }] }, 'bad')?.tempC, 12);
    assert.equal(wxApi.findHourlyWeather({ date: 'x', minC: 1, maxC: 2, rainProb: 0, condition: '', icon: '', source: 'live', hourly: [{ hour: '', tempC: 12, rainProb: 10, condition: '', icon: '' }] }, '')?.tempC, 12);
});
