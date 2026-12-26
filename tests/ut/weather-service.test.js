'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const wxService = require('../../server/weather.service');

function loadTs(relPath) {
    return require('../helpers/ts-resolve-hook.cjs').loadTsModule(path.resolve(__dirname, '../..', relPath));
}

let wxApi;
let wxRenderer;
let wxSimData;
test.before(async () => {
    wxApi = await loadTs('src/features/itinerary/infrastructure/weather.api.ts');
    wxRenderer = await loadTs('src/features/itinerary/ui/renderers/itinerary-weather.renderer.ts');
    wxSimData = await loadTs('src/features/itinerary/domain/weather-simulation.data.ts');
});

test('weather.service enumerates dates, maps WMO codes, and builds seasonal hourly fallback', () => {
    const dates = wxService.enumerateDates('2026-12-22', '2026-12-25');
    assert.deepEqual(dates, ['2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25']);

    assert.equal(wxService.wmoToLabel(0, false).icon, '☀');
    assert.equal(wxService.wmoToLabel(61, true).icon, '🌧');

    const fallback = wxService.buildSeasonalFallback('Đà Nẵng', dates, { lat: 16.05, lng: 108.2 }, false);
    assert.equal(fallback.days.length, 4);
    assert.ok(fallback.historicalNote.length > 10);
    assert.ok(fallback.days[0].hourly.length >= 6);
});

test('findDayWeather and findHourlyWeather match closest hour slot dynamically', () => {
    const wx = {
        updatedAt: '2026-12-08T00:00:00Z',
        mode: 'live',
        origin: { city: 'HCM', historicalNote: '', avgMinC: 24, avgMaxC: 32, rainyDaysHint: '', days: [] },
        destination: {
            city: 'Đà Nẵng', historicalNote: '', avgMinC: 20, avgMaxC: 26, rainyDaysHint: '',
            days: [{
                date: '2026-12-22', minC: 20, maxC: 26, rainProb: 30, condition: 'Nắng nhẹ', icon: '⛅', source: 'live',
                hourly: [
                    { hour: '08:00', tempC: 22, rainProb: 10, condition: 'Sáng mát', icon: '☀' },
                    { hour: '14:00', tempC: 26, rainProb: 35, condition: 'Nắng ấm', icon: '⛅' },
                    { hour: '19:00', tempC: 23, rainProb: 45, condition: 'Mưa nhẹ', icon: '🌧' }
                ]
            }]
        }
    };

    const day = wxApi.findDayWeather(wx, '2026-12-22');
    assert.ok(day);
    assert.equal(wxApi.findHourlyWeather(day, '08:30').tempC, 22);
    assert.equal(wxApi.findHourlyWeather(day, '15:00').tempC, 26);
    assert.equal(wxApi.findHourlyWeather(day, '20:15').tempC, 23);
});

test('renderSafeWeatherIcon renders multicolor SVGs for all simulated patterns, emojis, and blocks unsafe SVG', () => {
    for (const pat of wxSimData.WEATHER_PATTERNS_VI) {
        const svg = wxRenderer.renderSafeWeatherIcon(pat.icon);
        assert.ok(svg.startsWith('<svg ') && svg.includes('class="tp-wx-svg"'), `Expected SVG for pattern ${pat.id}`);
        const colors = new Set(svg.match(/#[0-9a-fA-F]{6}/g) || []);
        assert.ok(colors.size >= 2, `Expected multicolor SVG (>=2 hex colors) for pattern ${pat.id}`);
        assert.equal(/\bid=/.test(svg), false, `SVG for ${pat.id} must not use id attributes to avoid DOM collisions`);
    }

    for (const emoji of ['☀', '☀️', '⛅', '🌤', '☁️', '🌫', '🌦', '🌧', '❄', '⛈']) {
        const svg = wxRenderer.renderSafeWeatherIcon(emoji);
        assert.ok(svg.startsWith('<svg ') && svg.includes('class="tp-wx-svg"'), `Expected SVG for emoji ${emoji}`);
    }

    const unsafe = wxRenderer.renderSafeWeatherIcon('<svg onload="alert(1)"><script>x</script></svg>');
    assert.equal(unsafe.includes('onload'), false);
    assert.equal(unsafe.includes('<script'), false);
    assert.ok(unsafe.includes('class="tp-wx-svg"'));
    assert.equal(wxRenderer.renderSafeWeatherIcon('plain-text'), 'plain-text');
    assert.equal(wxRenderer.renderSafeWeatherIcon(null), '');
});

test('renderInlineWeatherBar renders interactive popover with temp chart, humidity/wind, seasonal/live badges & packing tips', () => {
    const basePlan = {
        id: 'wx-plan', mode: 'live', createdAt: '', headline: '', summary: '', notebookSummary: '',
        request: {
            origin: 'TP. Hồ Chí Minh', destination: 'Thượng Hải', departDate: '2026-12-28', returnDate: '2026-12-30',
            days: 3, adults: 2, children: 0, flightCabin: 'Economy', flightTime: 'any', directOnly: false,
            flightNotes: '', hotelStars: '4★', hotelArea: '', hotelAmenities: '', hotelBudget: '',
            tripStyle: 'balanced', extraNotes: '', lang: 'vi'
        },
        flights: [], hotels: [], places: [], itinerary: [],
        budget: { currency: 'VND', totalVnd: 0, perPersonVnd: 0, items: [] }, checklist: [], sources: []
    };
    const emptyHtml = wxRenderer.renderInlineWeatherBar(basePlan, true);
    assert.ok(emptyHtml.includes('tp-wx-inline-host') && emptyHtml.includes('is-loading') && !emptyHtml.includes('tp-wx-popover'));

    const richHtml = wxRenderer.renderInlineWeatherBar({
        ...basePlan,
        weather: {
            updatedAt: '2026-12-26T00:00:00Z', mode: 'live',
            origin: { city: 'Ho Chi Minh City', avgMinC: 24, avgMaxC: 32, currentTempC: 29, currentCondition: 'Clear', currentIcon: 'sun', currentHumidityPct: 68, currentWindKmh: 12, historicalNote: '', rainyDaysHint: '', days: [] },
            destination: {
                city: 'Thượng Hải', avgMinC: 5, avgMaxC: 14, currentIcon: 'cloud', historicalNote: '', rainyDaysHint: 'Dry',
                days: [
                    { date: '2026-12-28', minC: 5, maxC: 14, rainProb: 20, windSpeedKmh: 16, condition: 'Nhiều mây', icon: 'cloud', source: 'live' },
                    { date: '2026-12-29', minC: 4, maxC: 12, rainProb: 60, condition: 'Mưa nhẹ', icon: 'rain', source: 'live' }
                ]
            }
        }
    }, false);
    assert.ok(richHtml.includes('5–14°C') && richHtml.includes('20%') && richHtml.includes('tp-wx-bar-track') && richHtml.includes('tp-wx-packing-box') && richHtml.includes('is-live'));

    const histHtml = wxRenderer.renderInlineWeatherBar({
        ...basePlan,
        weather: {
            updatedAt: '2026-12-26T00:00:00Z', mode: 'historical',
            origin: { city: 'TP. Hồ Chí Minh', avgMinC: 24, avgMaxC: 32, historicalNote: '', rainyDaysHint: '', days: [{ date: '2027-02-06', minC: 24, maxC: 32, rainProb: 10, condition: 'Nắng', icon: 'sun', source: 'seasonal' }] },
            destination: { city: 'Đà Nẵng', avgMinC: 19, avgMaxC: 25, currentTempC: 23, historicalNote: '', rainyDaysHint: '', days: [] }
        }
    });
    assert.ok(histHtml.includes('23°C') && histHtml.includes('is-seasonal') && histHtml.includes('btn-refresh-weather'));

    const noDaysHtml = wxRenderer.renderInlineWeatherBar({
        ...basePlan,
        weather: {
            updatedAt: '2026-12-26T00:00:00Z', mode: 'seasonal',
            origin: { city: '', avgMinC: 20, avgMaxC: 26, historicalNote: '', rainyDaysHint: '', days: [] },
            destination: { city: '', avgMinC: 20, avgMaxC: 26, historicalNote: '', rainyDaysHint: '', days: [] }
        }
    });
    assert.ok(noDaysHtml.includes('tp-wx-popover') && !noDaysHtml.includes('tp-wx-pill-rain'));
});
