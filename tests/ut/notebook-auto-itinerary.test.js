'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '..', '..');
let promptMod;
let validator;
let hydration;

test.before(async () => {
    promptMod = await loadTsModule(path.join(ROOT, 'src/features/notebook-bridge/domain/notebook-prompt.helper.ts'));
    validator = await loadTsModule(path.join(ROOT, 'src/features/notebook-bridge/domain/notebook-json.validator.ts'));
    hydration = await loadTsModule(path.join(ROOT, 'src/features/notebook-bridge/infrastructure/notebook-hydration.service.ts'));
});

test('auto_itinerary 3-tier prompts include all 3 tiers and required scheduling metadata', () => {
    for (const scope of ['auto_itinerary', 'all', 'food_play']) {
        const ctx = {
            origin: 'TP. Hồ Chí Minh', destination: 'Thượng Hải',
            departDate: '2027-02-06', returnDate: '2027-02-11',
            days: 6, adults: 2, children: 0, scope, detailLevel: 'full', lang: 'vi'
        };
        const p1 = promptMod.buildResearchPrompt(ctx);
        assert.match(p1, /Tầng 1/);
        assert.match(p1, /Tầng 2/);
        assert.match(p1, /Tầng 3/);
        assert.match(p1, /bufferMin/);
        assert.match(p1, /sourceLink/);
        assert.match(p1, /640px/);

        const p2 = promptMod.buildBilingualJsonPrompt(ctx);
        for (const key of ['startTime', 'endTime', 'durationMin', 'bufferMin', 'sourceLink', 'notebook-auto-planned']) {
            assert.match(p2, new RegExp(key));
        }
    }

    const sampleAuto = JSON.parse(promptMod.buildSampleJsonSchema('auto_itinerary'));
    assert.ok(sampleAuto.meta && Array.isArray(sampleAuto.itineraryDays) && sampleAuto.itineraryDays[0].stops.length === 2);
});

test('auto_itinerary validates itineraryDays[].stops, clamps invalid times/links, hydrates directly, and stays legacy-blocks compatible', async () => {
    const richPayload = {
        meta: { destination: { vi: 'Thượng Hải', en: 'Shanghai' }, startDate: '2027-02-06', days: 1 },
        flights: [], trains: [], hotels: [], foods: [], activities: [],
        itineraryDays: [{
            dayNumber: 1, date: '2027-02-06',
            dayTitle: { vi: 'Ngày 1: Phố cổ & ẩm thực', en: 'Day 1: Old Town & Dining' },
            stops: [
                {
                    id: 'nb-stop-d1-1', refItemId: 'nb-food-sh-1', category: 'food', subCategory: 'specialty',
                    period: 'lunch', startTime: '12:00', endTime: '13:15', durationMin: 75, bufferMin: 15,
                    dataOrigin: 'notebook-auto-planned',
                    name: { vi: 'Jia Jia Tang Bao', en: 'Jia Jia Tang Bao' },
                    area: { vi: 'Quảng trường Nhân Dân', en: "People's Square" },
                    address: { vi: '127 Đường Hoàng Hà', en: '127 Huanghe Rd' },
                    description: { vi: 'Tiểu long bao gạch cua', en: 'Crab roe xiaolongbao' },
                    signature: { vi: 'Tiểu long bao gạch cua', en: 'Crab Roe Xiaolongbao' },
                    signatureItems: { vi: ['Tiểu long bao gạch cua'], en: ['Crab Roe Xiaolongbao'] },
                    transportHint: { vi: 'Metro Line 2', en: 'Metro Line 2' },
                    travelNote: { vi: '15 phút từ khách sạn', en: '15 mins from hotel' },
                    rating: 4.3, priceVnd: 185000, openingHours: '07:30-20:30',
                    lat: 31.2364, lng: 121.4663, sourceLink: 'https://www.openstreetmap.org/',
                    imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/test.jpg/640px-test.jpg.webp',
                    imageUrls: ['https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/test.jpg/640px-test.jpg.webp', 'javascript:alert(1)'],
                    verifiedSource: 'Google Maps'
                },
                {
                    id: 'nb-stop-d1-2', category: 'play', period: 'afternoon',
                    startTime: '99:99', endTime: 'bad', durationMin: 60,
                    name: { vi: 'Vườn Dự Viên', en: 'Yu Garden' },
                    lat: 31.2272, lng: 121.4921, sourceLink: 'javascript:alert(2)', imageUrls: []
                }
            ]
        }]
    };

    const report = validator.validateAndSanitizeNotebookJson(JSON.stringify(richPayload), 'auto_itinerary');
    assert.equal(report.isValid, true);
    assert.equal(report.counts.itineraryDays, 1);
    assert.equal(report.counts.itineraryStops, 2);
    assert.equal(report.bundle.itineraryDays[0].stops[0].startTime, '12:00');
    assert.equal(report.bundle.itineraryDays[0].stops[0].endTime, '13:15');
    assert.equal(report.bundle.itineraryDays[0].stops[0].bufferMin, 15);
    assert.equal(report.bundle.itineraryDays[0].stops[0].sourceLink, 'https://www.openstreetmap.org/');
    assert.deepEqual(report.bundle.itineraryDays[0].stops[0].imageUrls, [
        'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/test.jpg/640px-test.jpg.webp'
    ]);
    assert.equal(report.bundle.itineraryDays[0].stops[1].startTime, '08:00');
    assert.equal(report.bundle.itineraryDays[0].stops[1].endTime, '09:00');
    assert.equal(report.bundle.itineraryDays[0].stops[1].sourceLink, undefined);
    assert.ok(report.warnings.length >= 3);

    const basePlan = {
        id: 'trip-auto-itin', mode: 'demo', createdAt: '2026-12-01T00:00:00Z',
        request: { origin: 'HCMC', destination: 'Shanghai', departDate: '2027-02-06', returnDate: '2027-02-07', days: 1, adults: 2, children: 0, flightCabin: 'Economy', flightTime: 'any', directOnly: false, flightNotes: '', hotelStars: '4', hotelArea: '', hotelAmenities: '', hotelBudget: '', tripStyle: '', extraNotes: '', lang: 'vi' },
        headline: 'Auto', summary: 'Auto', flights: [], hotels: [], places: [], itinerary: [],
        budget: { currency: 'VND', totalVnd: 0, perPersonVnd: 0, items: [] }, checklist: [], sources: [], notebookSummary: ''
    };
    const hydrated = await hydration.hydrateNotebookImport(basePlan, report.bundle, { mode: 'merge', lang: 'vi' }, {
        fallbackCenter: { lat: 31.2304, lng: 121.4737 }
    });
    assert.equal(hydrated.summary.addedItineraryDays, 1);
    assert.equal(hydrated.plan.itinerary.length, 1);
    assert.equal(hydrated.plan.itinerary[0].blocks.length, 2);
    assert.equal(hydrated.plan.itinerary[0].blocks[0].bufferMin, 15);
    assert.equal(hydrated.plan.places.length, 2);
    assert.equal(hydrated.plan.places[0].selected, true);

    // Legacy blocks[] format remains compatible
    const legacyBlocksReport = validator.validateAndSanitizeNotebookJson(JSON.stringify({
        itineraryDays: [{
            day: 1, date: '2027-02-06', title: { vi: 'Ngày cũ', en: 'Legacy Day' },
            blocks: [{ period: 'morning', time: '09:00', place: { vi: 'Chợ Bến Thành', en: 'Ben Thanh Market' }, category: 'play', estimatedCostVnd: 0 }]
        }]
    }), 'all');
    assert.equal(legacyBlocksReport.isValid, true);
    assert.equal(legacyBlocksReport.bundle.itineraryDays[0].blocks[0].startTime, '09:00');
});
