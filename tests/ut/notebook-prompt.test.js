'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '..', '..');
let nb;

test.before(async () => {
    nb = await loadTsModule(path.join(ROOT, 'src/features/notebook-bridge/domain/notebook-prompt.helper.ts'));
});

test('buildResearchPrompt includes trip context, dual-source rules & real API URLs', () => {
    const promptAll = nb.buildResearchPrompt({
        origin: 'TP. Hồ Chí Minh',
        destination: 'Đà Nẵng',
        departDate: '2027-02-06',
        returnDate: '2027-02-10',
        days: 5,
        adults: 2,
        children: 1,
        scope: 'all',
        lang: 'vi'
    });
    assert.match(promptAll, /TP\. Hồ Chí Minh → Đà Nẵng/);
    assert.match(promptAll, /2027-02-06 → 2027-02-10/);
    assert.match(promptAll, /3 \(2 người lớn, 1 trẻ em\)/);
    assert.match(promptAll, /https:\/\/overpass-api\.de\/api\/interpreter/);
    assert.match(promptAll, /https:\/\/overpass\.private\.coffee\/api\/interpreter/);
    assert.match(promptAll, /https:\/\/nominatim\.openstreetmap\.org\/search\?format=jsonv2&addressdetails=1&extratags=1&q=/);
    assert.match(promptAll, /https:\/\/commons\.wikimedia\.org\/w\/api\.php\?action=query&format=json&generator=search/);
    assert.match(promptAll, /https:\/\/en\.wikipedia\.org\/api\/rest_v1\/page\/summary\//);
    assert.match(promptAll, /quốc tế/i);
    assert.match(promptAll, /bản địa/i);

    for (const scope of ['all', 'flights', 'hotels', 'foods', 'activities']) {
        const sample = nb.buildSampleJsonSchema(scope);
        const parsed = JSON.parse(sample);
        assert.ok(parsed && typeof parsed === 'object');
        const p2 = nb.buildBilingualJsonPrompt({
            origin: 'HCMC',
            destination: 'Da Nang',
            departDate: '2027-02-06',
            returnDate: '2027-02-10',
            days: 5,
            adults: 2,
            children: 0,
            scope,
            lang: 'en'
        });
        assert.match(p2, /```json/);
        assert.match(p2, /verifiedSource/);
    }
});

test('NotebookLM prompts support food_play scope, detail levels, WebP rules & full v2 schema tokens', () => {
    const p1FoodPlay = nb.buildResearchPrompt({
        origin: 'HCMC', destination: 'Da Nang', departDate: '2027-02-06', returnDate: '2027-02-10',
        days: 5, adults: 2, children: 0, scope: 'food_play', detailLevel: 'budget', lang: 'vi'
    });
    assert.match(p1FoodPlay, /\.webp/);
    assert.match(p1FoodPlay, /\.avif/);
    assert.match(p1FoodPlay, /640px/);
    assert.match(p1FoodPlay, /Budget|TIẾT KIỆM/i);

    const p2Lite = nb.buildBilingualJsonPrompt({
        origin: 'HCMC', destination: 'Da Nang', departDate: '2027-02-06', returnDate: '2027-02-10',
        days: 5, adults: 2, children: 0, scope: 'food_play', detailLevel: 'lite', lang: 'en'
    });
    assert.match(p2Lite, /LITE mode/i);
    assert.match(p2Lite, /iiurlwidth=640/);

    const sampleFoodPlay = JSON.parse(nb.buildSampleJsonSchema('food_play'));
    assert.ok(Array.isArray(sampleFoodPlay.foods) && Array.isArray(sampleFoodPlay.activities));
    assert.equal(sampleFoodPlay.flights, undefined);

    const ctx = {
        origin: 'TP. Hồ Chí Minh', destination: 'Đà Nẵng', departDate: '2027-02-06', returnDate: '2027-02-10',
        days: 5, adults: 2, children: 0, scope: 'all', detailLevel: 'full', lang: 'vi'
    };
    const p1 = nb.buildResearchPrompt(ctx);
    const p2 = nb.buildBilingualJsonPrompt(ctx);
    for (const token of [
        'subCategory', 'amenities', 'transportHint', 'rating', 'durationMin',
        'recommendedPeriod', 'dinner', 'signature', 'signatureItems', 'imageUrls',
        'trainCode', 'trainType', 'maxSpeedKmh', 'operator', 'departureStation',
        'arrivalStation', 'stationCode', 'stationLat', 'stationLng', 'timeSlot',
        'seatClass', 'seatOptions', 'isCombinedLeg', 'combinedTransferNote', 'verifiedSource'
    ]) {
        assert.match(p1, new RegExp(token), `Prompt 1 missing ${token}`);
        assert.match(p2, new RegExp(token), `Prompt 2 missing ${token}`);
    }
    assert.match(p2, /<=\s*200/);
    assert.match(p2, /imageUrls\[0\]/);

    const sampleAll = JSON.parse(nb.buildSampleJsonSchema('all'));
    for (const key of ['flights', 'trains', 'hotels', 'foods', 'activities', 'itineraryDays', 'sources']) {
        assert.ok(Array.isArray(sampleAll[key]) && sampleAll[key].length > 0, `Sample missing ${key}`);
    }
    assert.equal(sampleAll.trains[0].departureStation.stationCode, 'SGN');
    assert.equal(sampleAll.trains[0].arrivalStation.stationCode, 'DAD');
    assert.equal(sampleAll.trains[0].seatOptions.length, 4);
});
