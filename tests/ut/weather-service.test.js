'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const esbuild = require('esbuild');
const wxService = require('../../server/weather.service');

function loadTs(relPath) {
    const abs = path.join(__dirname, '..', '..', relPath);
    const out = esbuild.buildSync({
        entryPoints: [abs],
        bundle: true,
        write: false,
        format: 'cjs',
        platform: 'node'
    });
    const mod = { exports: {} };
    const fn = new Function('exports', 'require', 'module', out.outputFiles[0].text);
    fn(mod.exports, require, mod);
    return mod.exports;
}

const wxApi = loadTs('src/features/itinerary/infrastructure/weather.api.ts');
const wxRenderer = loadTs('src/features/itinerary/ui/renderers/itinerary-weather.renderer.ts');
const wxSimData = loadTs('src/features/itinerary/domain/weather-simulation.data.ts');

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
});
