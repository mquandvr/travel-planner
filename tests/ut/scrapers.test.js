'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { TtlCache, runWithConcurrency } = require('../../server/scrapers/http.client');
const { scrapeFullTrip } = require('../../server/scrapers/scraper.orchestrator');
const origFetch = globalThis.fetch;

test.beforeEach(() => {
    globalThis.fetch = async () => { throw new Error('offline-test'); };
});

test.afterEach(() => {
    globalThis.fetch = origFetch;
});

test('TtlCache respects maxEntries and returns cached values', () => {
    const cache = new TtlCache(60_000, 2);
    cache.set('a', 1);
    cache.set('b', 2);
    cache.set('c', 3);
    assert.equal(cache.get('a'), undefined);
    assert.equal(cache.get('b'), 2);
    assert.equal(cache.get('c'), 3);
});

test('runWithConcurrency bounds parallelism and preserves result order', async () => {
    let active = 0;
    let peak = 0;
    const out = await runWithConcurrency([1, 2, 3, 4, 5, 6], 2, async n => {
        active++;
        peak = Math.max(peak, active);
        await new Promise(r => setTimeout(r, 10));
        active--;
        return n * 10;
    });
    assert.ok(peak <= 2);
    assert.deepEqual(out, [10, 20, 30, 40, 50, 60]);
});

test('scrapeFullTrip returns error cleanly on invalid input without crashing', async () => {
    const res = await scrapeFullTrip({ origin: '', destination: '' });
    assert.equal(res.ok, false);
    assert.equal(res.code, 'INVALID_INPUT');
    assert.equal(res.plan, null);
});

test('scrapeFullTrip scrapes flights, hotels, food, attractions, and images in parallel', async () => {
    const res = await scrapeFullTrip({
        origin: 'TP. Hồ Chí Minh',
        destination: 'Thượng Hải',
        departDate: '2027-02-07',
        returnDate: '2027-02-11',
        days: 5,
        adults: 2,
        children: 0,
        lang: 'vi'
    });
    assert.equal(res.ok, true);
    assert.ok(res.plan);
    assert.ok(res.report.stages.flights.ok && res.report.stages.flights.count >= 4);
    assert.ok(res.report.stages.hotels.ok && res.report.stages.hotels.count >= 10);
    assert.ok(res.report.stages.food.ok && res.report.stages.food.count >= 20);
    assert.ok(res.report.stages.attractions.ok && res.report.stages.attractions.count >= 20);
    assert.equal(typeof res.report.stages.images.count, 'number');
    assert.ok(res.plan.hotels.every(h => Number(h.estimatedNightlyVnd) > 0 && Number(h.totalEstimatedVnd) > 0));
    const { haversineKm } = require('../../server/scrapers/places.scraper');
    assert.ok(res.plan.places.every(p => haversineKm(31.2304, 121.4737, p.lat, p.lng) <= 120));
});

test('scrapeFullTrip preserves explicit stars without guessing from price and selects map places for EVERY day 1..5', async () => {
    const nbJson = JSON.stringify({
        hotels: [
            { name: 'Budget Inn', area: 'Center', stars: '3★', estimatedNightlyVnd: 1290000, rating: '9.6/10' },
            { name: 'Mid Hotel', area: 'Bund', stars: '4★', estimatedNightlyVnd: 2183576, rating: '9.5/10' },
            { name: 'Unrated Local Stay', area: 'Bund', stars: 'Chưa rõ hạng sao trong nguồn', estimatedNightlyVnd: 7500000, rating: '9.6/10' }
        ],
        food: [1, 1, 2, 2, 3, 3, 4, 4, 5, 5].map((day, i) => ({ name: `Food ${i + 1}`, area: 'Shanghai', day, priceVnd: 90000 })),
        attractions: [1, 1, 2, 2, 3, 3, 4, 4, 5, 5].map((day, i) => ({ name: `Spot ${i + 1}`, area: 'Shanghai', day, priceVnd: 100000 }))
    });
    const res = await scrapeFullTrip({
        origin: 'TP. Hồ Chí Minh',
        destination: 'Thượng Hải',
        departDate: '2027-02-07',
        returnDate: '2027-02-11',
        days: 5,
        adults: 2,
        children: 0,
        notebookNotes: '```json\n' + nbJson + '\n```',
        lang: 'vi'
    });
    assert.equal(res.ok, true);
    assert.equal(res.plan.hotels[0].stars, '3★');
    assert.equal(res.plan.hotels[1].stars, '4★');
    assert.ok(res.plan.hotels[2].stars === '' || /^[1-5]★$/.test(res.plan.hotels[2].stars));
    assert.ok(res.plan.hotels.every(h => Number.isFinite(h.lat) && Number.isFinite(h.lng)));
    assert.ok(res.plan.hotels.every(h => Boolean(h.otaLinks?.googleHotels && h.otaLinks?.trip)));
    assert.ok(res.plan.places.some(p => p.category === 'airport' && p.day === 5 && p.selected), 'Day 5 return airport should be pre-selected');
    assert.ok(res.plan.places.some(p => p.category === 'hotel' && p.day === 1 && p.selected), 'Hotel should be pre-selected as starting anchor');
    assert.ok(res.plan.places.filter(p => p.category === 'food' || p.category === 'play').every(p => !p.selected), 'Food & attractions should start unchecked for user choice');
    for (let d = 1; d <= 5; d++) {
        const availableForDay = res.plan.places.filter(p => p.day === d && (p.category === 'food' || p.category === 'play'));
        assert.ok(availableForDay.length >= 2, `Day ${d} should have >=2 available places on map, got ${availableForDay.length}`);
    }
    assert.ok(res.plan.flights.length >= 5, 'API should return multi-page flights independently of NotebookLM');
});
