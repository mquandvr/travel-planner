'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const loadTs = (relPath) => loadTsModule(path.join(ROOT, relPath));

test('cloud-payload-budget covers fallback byte length without TextEncoder and formatBytesKb', async () => {
    const budget = await loadTs('src/services/cloud-payload-budget.helper.ts');
    const origTextEncoder = globalThis.TextEncoder;
    try {
        globalThis.TextEncoder = undefined;
        assert.equal(budget.getUtf8ByteLength('abc'), 6);
    } finally {
        globalThis.TextEncoder = origTextEncoder;
    }
    assert.equal(budget.formatBytesKb(1024), '1.0 KB');
    assert.equal(budget.formatBytesKb(2560), '2.5 KB');
});

test('bilingual-dynamic.generator uses fallback coordinates when destination is unknown', async () => {
    const gen = await loadTs('src/services/bilingual-dynamic.generator.ts');
    const hotels = gen.buildDynamicHotels(
        'Unknown Fantasy Town',
        'unknown-fantasy-town',
        [],
        null,
        '2026-12-26T00:00:00.000Z'
    );
    assert.ok(hotels.length >= gen.MIN_ITEMS_PER_REGION);
    assert.ok(typeof hotels[0].lat === 'number' && typeof hotels[0].lng === 'number');
});

test('TransportRegistry.getDefault returns registered default strategy', async () => {
    const { TransportRegistry } = await loadTs('src/features/transport/index.ts');
    const def = TransportRegistry.getDefault();
    assert.ok(def);
    assert.equal(def.id, 'flight');
});

test('trip-form.validator covers ISO/display parsing, invalid dates, English prompt, and default request', async () => {
    const v = await loadTs('src/features/trip-form/domain/trip-form.validator.ts');

    assert.equal(v.parseDisplayDate('2026-08-15'), '2026-08-15');
    assert.equal(v.parseDisplayDate('2026-02-30'), '');
    assert.equal(v.parseDisplayDate('15/08/2026'), '2026-08-15');
    assert.equal(v.parseDisplayDate('31/02/2026'), '');
    assert.equal(v.parseDisplayDate('15/13/2026'), '');
    assert.equal(v.parseDisplayDate('bad-date'), '');

    assert.equal(v.addDaysToIso('not-a-date', 3), 'not-a-date');
    assert.equal(v.addDaysToIso('2026-08-01', 2), '2026-08-03');
    assert.equal(v.calcDaysBetween('bad', '2026-08-03'), 1);
    assert.equal(v.calcDaysBetween('2026-08-05', '2026-08-01'), 0);

    const reqEn = v.createDefaultTripRequest('en');
    reqEn.origin = 'HCMC';
    reqEn.destination = 'Tokyo';
    assert.equal(reqEn.lang, 'en');
    assert.equal(v.validateTripRequest(reqEn).isValid, true);
    const promptEn = v.buildNotebookLmPrompt(reqEn);
    assert.ok(promptEn.includes('Synthesize a travel dossier in English'));
    assert.ok(promptEn.includes('```json'));

    const reqVi = v.createDefaultTripRequest('vi');
    reqVi.origin = 'TP.HCM';
    reqVi.destination = 'Đà Nẵng';
    const promptVi = v.buildNotebookLmPrompt(reqVi);
    assert.ok(promptVi.includes('100% TIẾNG VIỆT'));
});

test('city-catalog covers labels, countries, empty/country/alias searches, and resolveValidCity', async () => {
    const cc = await loadTs('src/features/trip-form/domain/city-catalog.ts');
    const all = cc.searchCities('');
    assert.ok(all.length > 0);
    assert.equal(cc.getCityLabel(all[0], 'en'), all[0].en);
    assert.equal(cc.getCityLabel(all[0], 'vi'), all[0].vi);
    assert.equal(cc.getCityCountry(all[0], 'en'), all[0].countryEn);
    assert.equal(cc.getCityCountry(all[0], 'vi'), all[0].countryVi);

    assert.ok(cc.searchCities('SGN').length >= 1);
    assert.ok(cc.searchCities('Japan').length >= 1);
    assert.ok(cc.searchCities('Nhật Bản').length >= 1);
    assert.equal(cc.findCityEntry(''), null);
    assert.ok(cc.findCityEntry('Tokyo'));
    assert.equal(cc.resolveValidCity('Tokyo', 'Default', 'en'), 'Tokyo');
    assert.equal(cc.resolveValidCity('Mystery Place', 'Default', 'vi'), 'Mystery Place');
    assert.equal(cc.resolveValidCity('!', 'Fallback City', 'vi'), 'Fallback City');
});
