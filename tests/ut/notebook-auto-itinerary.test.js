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

test('notebook-itinerary covers EN/VI period labels, legacy blocks, existing-place merge, dinner->evening, and baseDate calculation', async () => {
    const nbItin = await loadTsModule(path.join(ROOT, 'src/features/notebook-bridge/domain/notebook-itinerary.helper.ts'));

    // stopToItineraryBlock with EN, free price, unknown period, missing times/notes/images
    const bareStop = nbItin.stopToItineraryBlock({
        id: 'st-1', category: 'play', period: 'custom_slot',
        name: { vi: 'Công viên', en: 'Park' }, area: { vi: '', en: '' }, address: { vi: '', en: '' },
        description: { vi: '', en: '' }, transportHint: { vi: '', en: '' },
        priceVnd: 0, durationMin: 45, lat: 10, lng: 106
    }, 'en');
    assert.equal(bareStop.period, 'custom_slot');
    assert.equal(bareStop.startTime, '08:00');
    assert.equal(bareStop.costNote, 'Free');
    assert.equal(bareStop.endTime, undefined);

    const viFreeStop = nbItin.stopToItineraryBlock({
        id: 'st-2', category: 'food', period: 'dinner',
        name: { vi: 'Phở', en: 'Pho' }, area: { vi: 'Q1', en: 'D1' }, address: { vi: '1 Le Loi', en: '1 Le Loi' },
        description: { vi: '', en: '' }, signature: { vi: 'Phở bò', en: 'Beef Pho' },
        transportHint: { vi: '', en: '' }, travelNote: { vi: 'Đi bộ 5p', en: '5m walk' },
        priceVnd: 0, durationMin: 45, lat: 10, lng: 106
    }, 'vi');
    assert.equal(viFreeStop.period, 'Buổi tối');
    assert.equal(viFreeStop.costNote, 'Miễn phí');
    assert.equal(viFreeStop.detail, 'Phở bò');
    assert.equal(viFreeStop.transport, 'Đi bộ 5p');

    const existing = [
        {
            id: 'p-exist-1', name: 'Existing Spot', category: 'play', address: 'A', area: 'B',
            lat: 10, lng: 106, priceVnd: 0, priceNote: '', highlight: '', transportHint: '',
            durationMin: 60, recommendedPeriod: 'morning', selected: false, day: 2, days: [2],
            images: ['https://example.com/prev.jpg'], imageUrl: 'https://example.com/prev.jpg',
            sourceLink: 'https://prev.test', dataOrigin: 'osm', verifiedSource: 'OSM'
        },
        {
            id: 'p-exist-2', name: 'Match By Name', category: 'food', address: 'A', area: 'B',
            lat: 10, lng: 106, priceVnd: 0, priceNote: '', highlight: '', transportHint: '',
            durationMin: 60, recommendedPeriod: 'lunch', selected: false, day: 1
        }
    ];

    const built = nbItin.buildPlanItineraryFromNotebook([
        {
            dayNumber: 1,
            stops: [
                {
                    id: 'p-exist-1', refItemId: 'unmatched-ref', category: 'play', period: 'morning', startTime: '09:00',
                    name: { vi: 'Existing Spot', en: 'Existing Spot' }, area: { vi: '', en: '' }, address: { vi: '', en: '' },
                    description: { vi: '', en: '' }, transportHint: { vi: '', en: '' }, priceVnd: 0, durationMin: 60,
                    hasValidCoords: true, lat: 10, lng: 106
                },
                {
                    id: 'p-exist-1', category: 'play', period: 'afternoon', startTime: '13:00',
                    name: { vi: 'Existing Spot', en: 'Existing Spot' }, area: { vi: '', en: '' }, address: { vi: '', en: '' },
                    description: { vi: '', en: '' }, transportHint: { vi: '', en: '' }, priceVnd: 0, durationMin: 60,
                    hasValidCoords: true, lat: 10, lng: 106
                },
                {
                    id: 'new-id-2', category: 'food', period: 'dinner', startTime: '19:00',
                    name: { vi: 'Match By Name', en: 'Match By Name' }, area: { vi: '', en: '' }, address: { vi: '', en: '' },
                    description: { vi: '', en: '' }, transportHint: { vi: '', en: '' }, priceVnd: 50000, durationMin: 60,
                    hasValidCoords: false, imageUrl: 'https://example.com/new.jpg', images: ['https://example.com/new.jpg']
                },
                {
                    id: 'new-dinner', category: 'food', period: 'dinner', startTime: '20:00',
                    name: { vi: 'Dinner New', en: 'Dinner New' }, area: { vi: 'Q1', en: 'D1' }, address: { vi: 'Addr', en: 'Addr' },
                    description: { vi: 'Desc', en: 'Desc' }, transportHint: { vi: 'Taxi', en: 'Taxi' },
                    priceVnd: 100000, durationMin: 60, hasValidCoords: true, lat: 10.77, lng: 106.7, openingHours: '18:00-23:00',
                    images: ['https://example.com/d.jpg'], imageUrl: 'https://example.com/d.jpg'
                },
                {
                    id: 'no-coords-stop', category: 'play', period: 'afternoon', startTime: '15:00',
                    name: { vi: 'No Coords', en: 'No Coords' }, area: { vi: '', en: '' }, address: { vi: '', en: '' },
                    description: { vi: '', en: '' }, transportHint: { vi: '', en: '' }, priceVnd: 0, durationMin: 30,
                    hasValidCoords: false
                },
                {
                    id: 'new-no-img', category: 'play', period: 'morning', startTime: '10:00',
                    name: { vi: 'No Img', en: 'No Img' }, area: { vi: 'Q1', en: 'D1' }, address: { vi: 'Addr', en: 'Addr' },
                    description: { vi: 'Desc', en: 'Desc' }, transportHint: { vi: 'Walk', en: 'Walk' },
                    priceVnd: 0, durationMin: 30, hasValidCoords: true, lat: 10.78, lng: 106.71, images: []
                }
            ]
        },
        {
            day: 2,
            blocks: [
                {
                    period: 'morning', startTime: '08:30', endTime: '09:30', place: { vi: 'Legacy Paid', en: 'Legacy Paid' },
                    category: 'play', estimatedCostVnd: 120000, transportHint: { vi: 'Bus', en: 'Bus' },
                    travelNote: { vi: 'Note', en: 'Note' }, detail: { vi: 'Det', en: 'Det' },
                    imageUrls: ['https://example.com/leg.jpg']
                },
                {
                    period: 'afternoon', time: '14:00', place: { vi: 'Legacy Free', en: 'Legacy Free' }, category: 'food',
                    travelNote: { vi: 'Walk', en: 'Walk' }
                },
                {
                    period: 'evening', place: { vi: 'Legacy Bare', en: 'Legacy Bare' }, category: 'play'
                }
            ]
        },
        {}
    ], existing, 'en', '2027-03-01');

    assert.equal(built.itinerary.length, 3);
    assert.equal(built.itinerary[0].date, '2027-03-01');
    assert.equal(built.itinerary[0].title, 'Day 1');
    assert.equal(built.itinerary[1].date, '2027-03-02');
    assert.equal(built.itinerary[1].blocks[0].costNote, '120.000đ');
    assert.equal(built.itinerary[1].blocks[1].startTime, '14:00');
    assert.equal(built.itinerary[1].blocks[1].transport, 'Walk');
    assert.equal(built.itinerary[1].blocks[2].startTime, '08:00');
    assert.equal(built.itinerary[2].blocks.length, 0);
    assert.equal(built.itinerary[2].estimatedDayCostVnd, undefined);
    assert.equal(built.mergedPlaces.find(p => p.id === 'new-dinner').recommendedPeriod, 'evening');

    // Invalid baseDate & VI default title fallback
    const badBase = nbItin.buildPlanItineraryFromNotebook([{}], [], 'vi', 'bad-date');
    assert.equal(badBase.itinerary[0].date, '');
    assert.equal(badBase.itinerary[0].title, 'Ngày 1');
});
