'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '..', '..');
const origFetch = globalThis.fetch;
let hydration;
let validator;
let bilingual;
let picker;

test.before(async () => {
    hydration = await loadTsModule(path.join(ROOT, 'src/features/notebook-bridge/infrastructure/notebook-hydration.service.ts'));
    validator = await loadTsModule(path.join(ROOT, 'src/features/notebook-bridge/domain/notebook-json.validator.ts'));
    bilingual = await loadTsModule(path.join(ROOT, 'src/services/bilingual-catalog.service.ts'));
    picker = await loadTsModule(path.join(ROOT, 'src/features/itinerary/ui/renderers/place-category-picker.renderer.ts'));
});

test.beforeEach(() => {
    globalThis.fetch = async () => ({ ok: false, status: 503 });
});

test.afterEach(() => {
    globalThis.fetch = origFetch;
});

function makeBasePlan(id = 'trip-nb-test', places = []) {
    return {
        id, mode: 'demo', createdAt: '2026-12-01T00:00:00Z',
        request: {
            origin: 'HCMC', destination: 'Da Nang', departDate: '2027-02-06', returnDate: '2027-02-08',
            days: 3, adults: 2, children: 0, flightCabin: 'Economy', flightTime: 'any', directOnly: false,
            flightNotes: '', hotelStars: '4', hotelArea: '', hotelAmenities: '', hotelBudget: '', tripStyle: '', extraNotes: '', lang: 'vi'
        },
        headline: 'Test', summary: 'Test',
        flights: [{ id: 'fl-1', airline: 'Vietnam Airlines', flightNumber: 'VN118', route: 'SGN → DAD', departureTime: '08:15', arrivalTime: '09:45', duration: '1h 30m', stops: 'Bay thẳng', cabin: 'Economy', estimatedPriceVnd: 1500000, badge: '', reason: '', bookingUrl: '#', selected: true }],
        hotels: [], places, itinerary: [],
        budget: { currency: 'VND', totalVnd: 0, perPersonVnd: 0, items: [] }, checklist: [], sources: [], notebookSummary: ''
    };
}

test('hydrateNotebookImport skips API when valid, merges & replaces cleanly, preserves bilingual fields', async () => {
    const basePlan = makeBasePlan('trip-nb-test', [
        { id: 'pl-airport', name: 'DAD Airport', category: 'airport', address: 'Da Nang', area: 'Da Nang', lat: 16.05, lng: 108.20, priceVnd: 0, priceNote: '', highlight: '', transportHint: '', durationMin: 30, recommendedPeriod: 'morning', selected: true, day: 1 },
        { id: 'pl-food-old', name: 'Mì Quảng Bà Mua', category: 'food', address: 'Old', area: 'Hai Chau', lat: 16.0694, lng: 108.2212, priceVnd: 60000, priceNote: '60k', highlight: 'Old', transportHint: '', durationMin: 60, recommendedPeriod: 'lunch', selected: true, day: 2, days: [2] }
    ]);

    const payload = validator.validateAndSanitizeNotebookJson(JSON.stringify({
        foods: [
            { id: 'nb-food-1', name: { vi: 'Mì Quảng Bà Mua', en: 'Mi Quang Ba Mua' }, area: { vi: 'Hải Châu', en: 'Hai Chau' }, address: { vi: '19 Trần Bình Trọng', en: '19 Tran Binh Trong St' }, description: { vi: 'Đặc sản lâu đời', en: 'Classic local specialty' }, subCategory: 'specialty', lat: 16.0694, lng: 108.2212, imageUrl: 'https://upload.wikimedia.org/mi-quang.jpg', priceVnd: 65000, verifiedSource: 'Michelin & OSM' },
            { id: 'nb-food-2', name: { vi: 'Cà phê Cộng Bạch Đằng', en: 'Cong Caphe Bach Dang' }, area: { vi: 'Hải Châu', en: 'Hai Chau' }, address: { vi: '98 Bạch Đằng', en: '98 Bach Dang St' }, description: { vi: 'Cà phê cốt dừa', en: 'Coconut coffee' }, subCategory: 'cafe', lat: 16.067, lng: 108.225, imageUrl: 'https://upload.wikimedia.org/cong.jpg', priceVnd: 55000, verifiedSource: 'Google Maps' }
        ],
        activities: [
            { id: 'nb-act-1', name: { vi: 'Bảo tàng Chăm', en: 'Museum of Cham Sculpture' }, area: { vi: 'Hải Châu', en: 'Hai Chau' }, address: { vi: '02 Đường 2/9', en: '02 2 Thang 9 St' }, description: { vi: 'Bảo tàng Chăm Pa', en: 'Cham heritage museum' }, subCategory: 'culture', lat: 16.0605, lng: 108.2233, imageUrl: 'https://upload.wikimedia.org/cham.jpg', priceVnd: 60000, verifiedSource: 'Wikipedia' }
        ]
    }), 'all');

    let apiCalls = 0;
    const merged = await hydration.hydrateNotebookImport(basePlan, payload.bundle, { mode: 'merge', lang: 'vi' }, {
        fallbackCenter: { lat: 16.0544, lng: 108.2222 },
        geocodeFn: async () => { apiCalls++; return { lat: 16.06, lng: 108.22 }; },
        resolveHotelImageFn: async () => { apiCalls++; return ['https://example.com/a.jpg']; }
    });
    assert.equal(apiCalls, 0, 'Must skip geocode/image APIs when coords and imageUrl are already valid');
    assert.equal(merged.summary.skippedApiCount, 3);
    assert.equal(merged.summary.mergedCount, 1);
    assert.equal(merged.summary.addedFoods, 1);
    assert.equal(merged.summary.addedActivities, 1);
    const oldMatched = merged.plan.places.find(p => p.id === 'pl-food-old');
    assert.equal(oldMatched.selected, true);
    assert.deepEqual(oldMatched.days, [2]);
    assert.equal(oldMatched.verifiedSource, 'Michelin & OSM');

    const enPlan = bilingual.localizePlanFromCatalog(merged.plan, 'en', null);
    assert.equal(enPlan.places.find(p => p.id === 'pl-food-old').name, 'Mi Quang Ba Mua');
    assert.equal(enPlan.places.find(p => p.id === 'nb-act-1').name, 'Museum of Cham Sculpture');

    const foodOnly = validator.validateAndSanitizeNotebookJson(JSON.stringify({
        foods: [{ id: 'f-new', name: { vi: 'Bánh xèo Bà Dưỡng', en: 'Ba Duong Pancake' }, lat: 16.058, lng: 108.212, imageUrl: 'https://upload.wikimedia.org/bx.jpg', priceVnd: 70000 }]
    }), 'foods');
    const replaced = await hydration.hydrateNotebookImport(merged.plan, foodOnly.bundle, { mode: 'replace', lang: 'vi' }, {
        fallbackCenter: { lat: 16.0544, lng: 108.2222 }
    });
    assert.ok(replaced.plan.places.some(p => p.category === 'airport'));
    assert.ok(replaced.plan.places.some(p => p.category === 'play'));
    assert.equal(replaced.plan.places.filter(p => p.category === 'food').length, 1);

    assert.equal(picker.classifyFoodSubCategory({ name: 'Cà phê Muối Huế', highlight: '', signatureItems: [] }), 'cafe');
    assert.equal(picker.classifyFoodSubCategory({ name: 'Mì Quảng gia truyền', highlight: 'Đặc sản', signatureItems: [] }), 'specialty');
    assert.equal(picker.classifyPlaySubCategory({ name: 'Bảo tàng Mỹ thuật', highlight: '', signatureItems: [] }), 'culture');
    assert.equal(picker.classifyPlaySubCategory({ name: 'Công viên giải trí', highlight: 'Show', signatureItems: [] }), 'entertainment');
});

test('hydrateNotebookImport supports fill_missing mode, dinner->evening mapping, granular progress, network fallback, and abort', async () => {
    const basePlan = makeBasePlan('trip-fill', [
        { id: 'pl-1', name: 'Mì Quảng Bà Mua', category: 'food', address: 'Keep Addr', area: 'Hai Chau', lat: 0, lng: 0, priceVnd: 55000, priceNote: '55k', highlight: 'Keep Highlight', transportHint: '', durationMin: 60, recommendedPeriod: 'lunch', selected: true, day: 1, days: [1] }
    ]);

    const bundle = validator.validateAndSanitizeNotebookJson(JSON.stringify({
        foods: [
            { name: { vi: 'Mì Quảng Bà Mua', en: 'Mi Quang Ba Mua' }, lat: 16.0694, lng: 108.2212, imageUrl: 'https://upload.wikimedia.org/mi-quang.webp', priceVnd: 99000 },
            { name: { vi: 'Quán Mới Không Thêm', en: 'Ignored New Spot' }, lat: 16.07, lng: 108.22, imageUrl: 'https://upload.wikimedia.org/new.webp', priceVnd: 40000 }
        ]
    }), 'food_play').bundle;

    const progressEvents = [];
    const filled = await hydration.hydrateNotebookImport(basePlan, bundle, {
        mode: 'fill_missing', lang: 'vi', onProgress: ev => progressEvents.push(ev)
    }, { fallbackCenter: { lat: 16.0544, lng: 108.2222 } });

    assert.equal(filled.plan.places.length, 1);
    assert.equal(filled.plan.places[0].priceVnd, 55000);
    assert.equal(filled.plan.places[0].address, 'Keep Addr');
    assert.equal(filled.plan.places[0].imageUrl, 'https://upload.wikimedia.org/mi-quang.webp');
    assert.equal(filled.plan.places[0].lat, 16.0694);
    assert.equal(progressEvents[progressEvents.length - 1].percent, 100);
    assert.equal(progressEvents[progressEvents.length - 1].groups.foods.total, 2);

    // Pre-aborted signal cancels cleanly
    const ctrl = new AbortController();
    ctrl.abort();
    const abortedRes = await hydration.hydrateNotebookImport(basePlan, bundle, {
        mode: 'merge', lang: 'vi', signal: ctrl.signal, onProgress: ev => progressEvents.push(ev)
    }, { fallbackCenter: { lat: 16.0544, lng: 108.2222 } });
    assert.equal(abortedRes.summary.addedFoods, 0);
    assert.equal(progressEvents[progressEvents.length - 1].stage, 'cancelled');

    // Legacy dinner period maps to evening and tolerates failed geocode/image lookup
    const legacy = validator.validateAndSanitizeNotebookJson(JSON.stringify({
        foods: [{ name: 'Legacy Pho', priceVnd: 50000, recommendedPeriod: 'dinner' }]
    }), 'foods').bundle;
    const resilient = await hydration.hydrateNotebookImport(makeBasePlan('trip-net-err'), legacy, { mode: 'merge', lang: 'vi' }, {
        fallbackCenter: { lat: 16.0544, lng: 108.2222 },
        geocodeFn: async () => { throw new Error('NETWORK_DOWN'); },
        resolvePlaceImageFn: async () => { throw new Error('IMAGE_TIMEOUT'); }
    });
    const added = resilient.plan.places.find(p => p.name === 'Legacy Pho');
    assert.ok(added);
    assert.equal(added.recommendedPeriod, 'evening');
    assert.equal(Number.isFinite(added.lat), true);
});
