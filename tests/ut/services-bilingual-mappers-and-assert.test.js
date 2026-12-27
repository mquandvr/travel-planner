'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const origWin = global.window;

let biMappers;
let biAssert;
let biCatalog;

test.before(async () => {
    biMappers = await loadTsModule(path.join(ROOT, 'src/services/bilingual-record-mappers.helper.ts'));
    biAssert = await loadTsModule(path.join(ROOT, 'src/services/bilingual-assert.ts'));
    biCatalog = await loadTsModule(path.join(ROOT, 'src/services/bilingual-catalog.service.ts'));
});

test.afterEach(() => {
    global.window = origWin;
});

test('bilingual-record-mappers covers hotel, dining, attraction, inline flight, mergeLocalizedPlace, and fallback bilingual', () => {
    const hotelRec = {
        id: 'h1', destinationKey: 'da-nang', updatedAt: '2026-01-01',
        name: { vi: 'Khách sạn Sala', en: 'Sala Hotel' }, area: { vi: 'Sơn Trà', en: 'Son Tra' },
        address: { vi: '36 Lâm Hoành', en: '36 Lam Hoanh St' }, description: { vi: 'Đẹp', en: 'Nice' },
        amenities: { vi: ['Hồ bơi', 'WiFi'], en: ['Pool', 'WiFi'] }, stars: '4★', rating: 9.1,
        estimatedNightlyVnd: 1500000, imageUrl: 'https://img.test/h.jpg', images: ['https://img.test/h.jpg'],
        lat: 16.06, lng: 108.24, freeCancellation: true, breakfastIncluded: true, hasPool: true, nearBeach: true, hasBidet: true,
        propertyType: 'hotel', verifiedSource: 'NB'
    };
    const reviews = [{ id: 'r1', destinationKey: 'da-nang', category: 'hotels', targetId: 'h1', author: 'An', rating: 9.5, date: '2026-01-01', comment: { vi: 'Tốt', en: 'Great' }, updatedAt: '2026-01-01' }];
    const hVi = biMappers.mapHotelRecordToOption(hotelRec, 'vi', 0, reviews);
    assert.equal(hVi.badge, 'Nổi bật');
    assert.equal(hVi.reviews[0].travelerType, 'Du khách');
    const hEn = biMappers.mapHotelRecordToOption({ ...hotelRec, name: { vi: 'Sala', en: '' } }, 'en', 2, reviews);
    assert.equal(hEn.badge, 'Featured');
    assert.equal(hEn.reviews[0].travelerType, 'Traveler');

    const dineRec = {
        id: 'd1', destinationKey: 'da-nang', updatedAt: '2026-01-01',
        name: { vi: 'Mì Quảng', en: 'Mi Quang' }, area: { vi: 'Hải Châu', en: 'Hai Chau' },
        address: { vi: '19 TBT', en: '19 TBT St' }, description: { vi: 'Ngon', en: 'Yum' },
        specialty: { vi: 'Mì Quảng', en: 'Mi Quang' }, tags: { vi: ['Đặc sản'], en: ['Local'] },
        priceVnd: 0, openHours: '07:00-21:00', lat: 16.06, lng: 108.22, recommendedPeriod: 'lunch'
    };
    assert.equal(biMappers.mapDiningRecordToPlace(dineRec, 'en').priceNote, 'Free');
    assert.equal(biMappers.mapDiningRecordToPlace({ ...dineRec, priceVnd: 50000, transportHint: { vi: 'Đi bộ', en: 'Walk' } }, 'vi').transportHint, 'Đi bộ');

    const actRec = {
        id: 'a1', destinationKey: 'da-nang', updatedAt: '2026-01-01',
        name: { vi: 'Cầu Rồng', en: 'Dragon Bridge' }, area: { vi: 'Hải Châu', en: 'Hai Chau' },
        address: { vi: 'Nguyễn Văn Linh', en: 'Nguyen Van Linh' }, description: { vi: 'Đẹp', en: 'Iconic' },
        tags: { vi: ['Check-in'], en: ['Landmark'] }, priceVnd: 0, openHours: '24/7', durationMin: 60,
        lat: 16.06, lng: 108.23, recommendedPeriod: 'evening'
    };
    assert.equal(biMappers.mapAttractionRecordToPlace(actRec, 'en').transportHint, 'Taxi / Motorbike');
    assert.equal(biMappers.mapAttractionRecordToPlace({ ...actRec, priceVnd: 100000, transportHint: { vi: 'Grab', en: 'Grab' } }, 'vi').priceNote, `${(100000).toLocaleString('vi-VN')}đ`);

    const fl = { id: 'f1', airline: 'VN', badge: 'A', reason: 'B', stops: 'C', cabin: 'D', bilingual: { badge: { vi: 'V1', en: 'E1' }, reason: { vi: 'V2', en: 'E2' }, stops: { vi: 'V3', en: 'E3' }, cabin: { vi: 'V4', en: 'E4' } } };
    assert.equal(biMappers.applyInlineFlightLang(fl, 'en').badge, 'E1');
    assert.equal(biMappers.applyInlineFlightLang({ id: 'f2', airline: 'VN', badge: 'A' }, 'en').badge, 'A');

    const merged = biMappers.mergeLocalizedPlace({ id: 'p1', name: 'Old', selected: true, day: 2, days: [2] }, biMappers.mapDiningRecordToPlace(dineRec, 'en'));
    assert.equal(merged.selected, true);
    assert.deepEqual(merged.days, [2]);
    assert.ok(biMappers.buildFallbackBilingual({ name: 'Phở Bò', area: 'Hà Nội', address: '12 Hàng Trống' }).name.en.length > 0);
});

test('bilingual-assert covers null catalog, missing fields across all 4 collections, upsert timestamp check, and async assert helper', async () => {
    const nullRes = biAssert.runDynamicBilingualAssertions(null);
    assert.equal(nullRes.isOk, false);
    assert.equal(nullRes.hasUniqueIds, false);

    const brokenCat = {
        destinationKey: 'da-nang',
        hotels: [{ id: 'h1', name: {}, area: {}, address: {}, description: {}, amenities: {}, updatedAt: '' }, { id: 'h1', name: {}, area: {}, address: {}, description: {}, amenities: {}, updatedAt: '2026-01-01T00:00:00Z' }],
        dining: [{ id: 'd1', name: {}, area: {}, address: {}, description: {}, specialty: {}, tags: {}, updatedAt: '' }],
        attractions: [{ id: 'a1', name: {}, area: {}, address: {}, description: {}, tags: {}, updatedAt: '' }],
        reviews: [{ id: 'r1', comment: {}, category: '', targetId: '', updatedAt: '' }]
    };
    const brokenRes = biAssert.runDynamicBilingualAssertions(brokenCat, new Map([['h1', '2027-01-01T00:00:00Z']]));
    assert.equal(brokenRes.isOk, false);
    assert.equal(brokenRes.isUpsertUpdatedAtValid, false);
    assert.ok(brokenRes.missingBilingual.length >= 4);

    // Async assertDynamicBilingualCatalog PASS path & global attach
    const passRes = await biAssert.assertDynamicBilingualCatalog('Đà Nẵng');
    assert.equal(passRes.isOk, true);
    global.window = undefined;
    biAssert.attachDynamicBilingualAssertGlobal();
    global.window = {};
    biAssert.attachDynamicBilingualAssertGlobal();
    assert.equal(typeof global.window.assertDynamicBilingualCatalog, 'function');

    // localizePlanFromCatalog: places with bilingual metadata (with and without highlight/signatureItems/transportHint)
    const locPlan = biCatalog.localizePlanFromCatalog({
        id: 'p-bi',
        request: { destination: 'Đà Nẵng', days: 2, hotelRooms: 1 },
        flights: [],
        hotels: [],
        places: [
            {
                id: 'p-full-bi', name: 'Quán A', area: 'Hải Châu', address: '1 A', highlight: 'V', signatureItems: ['Món 1'], transportHint: 'Đi bộ',
                bilingual: {
                    name: { vi: 'Quán A', en: 'Shop A' }, area: { vi: 'Hải Châu', en: 'Hai Chau' }, address: { vi: '1 A', en: '1 A St' },
                    highlight: { vi: 'Nổi bật', en: 'Signature' }, signatureItems: { vi: ['Món 1'], en: ['Dish 1'] }, transportHint: { vi: 'Đi bộ', en: 'Walk' }
                }
            },
            {
                id: 'p-min-bi', name: 'Quán B', area: 'Sơn Trà', address: '2 B', highlight: 'KeepH', signatureItems: ['KeepS'], transportHint: 'KeepT',
                bilingual: { name: { vi: 'Quán B', en: 'Shop B' }, area: { vi: 'Sơn Trà', en: 'Son Tra' }, address: { vi: '2 B', en: '2 B St' } }
            }
        ],
        itinerary: []
    }, 'en', null);
    assert.equal(locPlan.places[0].highlight, 'Signature');
    assert.deepEqual(locPlan.places[0].signatureItems, ['Dish 1']);
    assert.equal(locPlan.places[0].transportHint, 'Walk');
    assert.equal(locPlan.places[1].highlight, 'KeepH');
    assert.deepEqual(locPlan.places[1].signatureItems, ['KeepS']);
    assert.equal(locPlan.places[1].transportHint, 'KeepT');
});
