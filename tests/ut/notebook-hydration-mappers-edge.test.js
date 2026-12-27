'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const origFetch = global.fetch;
const origNav = global.navigator;
const origLs = global.localStorage;

let mappers;
let hydration;

test.before(async () => {
    mappers = await loadTsModule(path.join(ROOT, 'src/features/notebook-bridge/infrastructure/notebook-record-mappers.helper.ts'));
    hydration = await loadTsModule(path.join(ROOT, 'src/features/notebook-bridge/infrastructure/notebook-hydration.service.ts'));
});

test.afterEach(() => {
    global.fetch = origFetch;
    global.localStorage = origLs;
    if (origNav === undefined) delete global.navigator;
    else Object.defineProperty(global, 'navigator', { value: origNav, configurable: true, writable: true });
});

test('notebook-record-mappers covers flight/train, hotel, place, bilingual region records, and citations in VI & EN', () => {
    const jitter = mappers.deterministicJitter({ lat: 16.06, lng: 108.22 }, 'seed');
    assert.ok(Number.isFinite(jitter.lat) && Number.isFinite(jitter.lng));

    const trVi = mappers.toFlightOption({
        id: 't1', mode: 'train', leg: 'outbound', airline: 'VNR', trainCode: 'SE1',
        route: 'HN -> DN', departureTime: '06:00', arrivalTime: '20:00', duration: '14h',
        stops: { vi: '', en: '' }, cabin: { vi: '', en: '' }, estimatedPriceVnd: 900000,
        amenities: { vi: ['WiFi'], en: ['WiFi'] }, badge: { vi: 'Nhanh', en: 'Fast' }, reason: { vi: 'Rẻ', en: 'Cheap' }
    }, 'vi');
    assert.equal(trVi.stops, 'Chạy thẳng');
    assert.equal(trVi.bookingUrl, 'https://dsvn.vn/');
    const trEn = mappers.toFlightOption({
        id: 't2', mode: 'train', leg: 'return', airline: 'VNR', seatClass: 'berth_4_vip',
        route: 'DN -> HN', departureTime: '06:00', arrivalTime: '20:00', duration: '14h',
        stops: { vi: '', en: '' }, cabin: { vi: '', en: '' }, estimatedPriceVnd: 1200000, bookingUrl: 'https://book.test'
    }, 'en');
    assert.equal(trEn.stops, 'Direct rail');
    assert.equal(trEn.cabin, 'berth_4_vip');
    const flEn = mappers.toFlightOption({
        id: 'f1', mode: 'flight', leg: 'outbound', airline: 'VN', flightNumber: 'VN123',
        route: 'HAN -> DAD', departureTime: '08:00', arrivalTime: '09:20', duration: '1h20m',
        stops: { vi: '', en: '' }, cabin: { vi: '', en: '' }, estimatedPriceVnd: 1500000
    }, 'en');
    assert.equal(flEn.stops, 'Nonstop');
    assert.ok(flEn.bookingUrl.includes('google.com/travel/flights'));
    const flVi = mappers.toFlightOption({
        id: 'f2', mode: 'flight', leg: 'outbound', airline: 'VN', flightNumber: 'VN123',
        route: 'HAN -> DAD', departureTime: '08:00', arrivalTime: '09:20', duration: '1h20m',
        stops: { vi: '', en: '' }, cabin: { vi: '', en: '' }, estimatedPriceVnd: 1500000
    }, 'vi');
    assert.equal(flVi.stops, 'Bay thẳng');

    const htEn = mappers.toHotelOption({
        id: 'h1', name: { vi: 'KS Biển', en: 'Sea Hotel' }, area: { vi: 'Sơn Trà', en: 'Son Tra' },
        address: { vi: '1 Võ Nguyên Giáp', en: '1 Vo Nguyen Giap' }, description: { vi: 'Đẹp', en: 'Nice' },
        amenities: { vi: ['Hồ bơi'], en: ['Pool'] }, stars: '5★', rating: 9.2, estimatedNightlyVnd: 2000000,
        propertyType: 'hotel', hasFreeCancellation: true, hasBreakfastIncluded: true, hasPool: true, isNearBeach: true, hasBidet: true,
        verifiedSource: 'Booking'
    }, 'en', 2, 1);
    assert.equal(htEn.badge, 'Verified');
    assert.equal(htEn.totalEstimatedVnd, 4000000);
    const htVi = mappers.toHotelOption({ ...htEn, name: { vi: 'KS Biển', en: 'Sea Hotel' }, area: { vi: 'A', en: 'A' }, address: { vi: 'B', en: 'B' }, description: { vi: 'C', en: 'C' }, amenities: { vi: [], en: [] }, rating: 8.5, bookingUrl: 'https://ht.test', verifiedSource: undefined }, 'vi', 1, 1);
    assert.equal(htVi.badge, '');
    const htViVer = mappers.toHotelOption({ ...htEn, name: { vi: 'KS Biển', en: 'Sea Hotel' }, area: { vi: 'A', en: 'A' }, address: { vi: 'B', en: 'B' }, description: { vi: 'C', en: 'C' }, amenities: { vi: [], en: [] }, rating: 8.5, verifiedSource: 'Trip' }, 'vi', 1, 1);
    assert.equal(htViVer.badge, 'Đã xác thực');

    const plFood = mappers.toTripPlace({
        id: 'p1', category: 'food', name: { vi: 'Phở', en: 'Pho' }, area: { vi: 'A', en: 'A' }, address: { vi: 'B', en: 'B' },
        description: { vi: 'Ngon', en: 'Good' }, signatureItems: { vi: ['Phở'], en: ['Pho'] }, transportHint: { vi: '', en: '' },
        priceVnd: 0, openingHours: '07:00-22:00', durationMin: 60, recommendedPeriod: 'dinner', hasValidCoords: false, hasValidImage: false
    }, 'en');
    assert.equal(plFood.priceNote, 'Free');
    assert.equal(plFood.recommendedPeriod, 'evening');
    const plVi = mappers.toTripPlace({
        id: 'p2', category: 'play', name: { vi: 'Chùa', en: 'Temple' }, area: { vi: 'A', en: 'A' }, address: { vi: 'B', en: 'B' },
        description: { vi: 'Đẹp', en: 'Nice' }, signatureItems: { vi: [], en: [] }, transportHint: { vi: '', en: '' },
        priceVnd: 50000, openingHours: '08:00-17:00', durationMin: 90, recommendedPeriod: 'morning', lat: 16.06, lng: 108.22, hasValidCoords: true, hasValidImage: false
    }, 'vi');
    assert.equal(plVi.transportHint, 'Đi bộ / Taxi');

    const reg = mappers.buildBilingualRegionRecords(
        [{ id: 'h1', name: { vi: 'H', en: 'H' }, area: { vi: 'A', en: 'A' }, address: { vi: 'B', en: 'B' }, description: { vi: 'D', en: 'D' }, amenities: { vi: [], en: [] }, stars: '4★', rating: 8.5, estimatedNightlyVnd: 1e6, propertyType: 'hotel', hasFreeCancellation: false, hasBreakfastIncluded: false, hasPool: false, isNearBeach: false, hasBidet: false, hasValidCoords: false, hasValidImage: false }],
        [
            { id: 'f1', category: 'food', name: { vi: 'F', en: 'F' }, area: { vi: 'A', en: 'A' }, address: { vi: 'B', en: 'B' }, description: { vi: 'D', en: 'D' }, signatureItems: { vi: [], en: [] }, transportHint: { vi: '', en: '' }, priceVnd: 0, openingHours: '', durationMin: 60, recommendedPeriod: 'dinner', hasValidCoords: false, hasValidImage: false },
            { id: 'a1', category: 'play', name: { vi: 'P', en: 'P' }, area: { vi: 'A', en: 'A' }, address: { vi: 'B', en: 'B' }, description: { vi: 'D', en: 'D' }, signatureItems: { vi: [], en: [] }, transportHint: { vi: '', en: '' }, priceVnd: 0, openingHours: '', durationMin: 90, recommendedPeriod: 'dinner', hasValidCoords: false, hasValidImage: false }
        ],
        'da-nang', '2026-01-01T00:00:00Z', { lat: 16.06, lng: 108.22 }
    );
    assert.equal(reg.hotelRecords.length, 1);
    assert.equal(reg.diningRecords[0].recommendedPeriod, 'evening');
    assert.equal(reg.actRecords[0].recommendedPeriod, 'evening');

    const cites = mappers.mergeNotebookCitations(undefined, { flights: [], returnFlights: [], hotels: [], foods: [], activities: [], sources: [{ title: 'Wiki', url: 'https://wiki.org', source: 'NB' }] }, [], []);
    assert.equal(cites.length, 1);
});

test('notebook-hydration.service covers abort, offline, contradicting image filter, geocode/image errors, and fill_missing', async () => {
    global.fetch = async () => ({ ok: false, status: 500, json: async () => ({}) });
    const plan = {
        id: 'p1', headline: 'DN', createdAt: '', updatedAt: '',
        request: { origin: 'HN', destination: '', departDate: '2026-06-01', returnDate: '2026-06-03', days: 0, adults: 2, children: 0, hotelRooms: 0 },
        flights: undefined, hotels: undefined, places: undefined, itinerary: [], checklist: [], sources: []
    };
    const mkPlace = (id, cat, extra = {}) => ({
        id, category: cat, name: { vi: id, en: id }, area: { vi: 'A', en: 'A' }, address: { vi: 'B', en: 'B' },
        description: { vi: '', en: '' }, signatureItems: { vi: [], en: [] }, transportHint: { vi: '', en: '' },
        priceVnd: 50000, openingHours: '08:00-20:00', durationMin: 60, recommendedPeriod: 'morning',
        hasValidCoords: false, hasValidImage: false, ...extra
    });
    const mkHotel = (id, extra = {}) => ({
        id, name: { vi: id, en: id }, area: { vi: 'A', en: 'A' }, address: { vi: 'B', en: 'B' },
        description: { vi: '', en: '' }, amenities: { vi: [], en: [] }, stars: '4★', rating: 8.8,
        estimatedNightlyVnd: 1000000, propertyType: 'hotel', hasFreeCancellation: true, hasBreakfastIncluded: false,
        hasPool: false, isNearBeach: false, hasBidet: false, hasValidCoords: false, hasValidImage: false, ...extra
    });

    // 1. Pre-aborted signal -> immediate cancelled return
    const ac = new AbortController();
    ac.abort();
    const cancelled = await hydration.hydrateNotebookImport(plan, {
        flights: [], returnFlights: [], hotels: [mkHotel('h1')], foods: [mkPlace('f1', 'food')], activities: [], sources: []
    }, { mode: 'merge', lang: 'vi', signal: ac.signal }, { fallbackCenter: { lat: 16.06, lng: 108.22 } });
    assert.equal(cancelled.summary.addedHotels, 0);

    // 2. Contradicting image gets stripped, geocode throws -> jitter fallback, hotel image resolves, mid-flight abort after geocode
    const ac2 = new AbortController();
    const resMidAbort = await hydration.hydrateNotebookImport(plan, {
        flights: [], returnFlights: [], hotels: [mkHotel('h-ab')], foods: [], activities: [], sources: []
    }, { mode: 'merge', lang: 'vi', signal: ac2.signal }, {
        fallbackCenter: { lat: 16.06, lng: 108.22 },
        geocodeFn: async () => { ac2.abort(); return null; }
    });
    assert.equal(resMidAbort.summary.addedHotels, 0);

    // 3. Full run: pre-hydrated hotel/food/play + contradicting food image + throwing geocode/hotel image + itineraryDays + fill_missing
    const bundle = {
        flights: [{ id: 'f1', mode: 'flight', leg: 'outbound', airline: 'VN', route: 'HN->DN', departureTime: '08:00', arrivalTime: '09:00', duration: '1h', stops: { vi: 'Bay thẳng', en: 'Direct' }, cabin: { vi: 'Eco', en: 'Eco' }, estimatedPriceVnd: 1e6 }],
        returnFlights: [{ id: 'rf1', mode: 'flight', leg: 'return', airline: 'VN', route: 'DN->HN', departureTime: '18:00', arrivalTime: '19:00', duration: '1h', stops: { vi: 'Bay thẳng', en: 'Direct' }, cabin: { vi: 'Eco', en: 'Eco' }, estimatedPriceVnd: 1e6 }],
        trains: [{ id: 'tr1', mode: 'train', leg: 'outbound', airline: 'VNR', route: 'HN->DN', departureTime: '06:00', arrivalTime: '20:00', duration: '14h', stops: { vi: 'Thẳng', en: 'Direct' }, cabin: { vi: 'Soft', en: 'Soft' }, estimatedPriceVnd: 8e5 }],
        returnTrains: [{ id: 'rtr1', mode: 'train', leg: 'return', airline: 'VNR', route: 'DN->HN', departureTime: '06:00', arrivalTime: '20:00', duration: '14h', stops: { vi: 'Thẳng', en: 'Direct' }, cabin: { vi: 'Soft', en: 'Soft' }, estimatedPriceVnd: 8e5 }],
        hotels: [
            mkHotel('h-ok', { lat: 16.06, lng: 108.22, hasValidCoords: true, imageUrl: 'https://img.test/h.jpg', images: ['https://img.test/h.jpg'], hasValidImage: true }),
            mkHotel('h-miss')
        ],
        foods: [
            mkPlace('f-ok', 'food', { lat: 16.06, lng: 108.22, hasValidCoords: true, imageUrl: 'https://img.test/f.jpg', images: ['https://img.test/f.jpg'], hasValidImage: true }),
            mkPlace('f-badimg', 'food', { name: { vi: 'Phở Bò', en: 'Beef Pho' }, lat: 16.06, lng: 108.22, hasValidCoords: true, imageUrl: 'https://img.test/traffic-sign.jpg', images: ['https://img.test/traffic-sign.jpg'], hasValidImage: true })
        ],
        activities: [
            mkPlace('a-ok', 'play', { lat: 16.06, lng: 108.22, hasValidCoords: true, imageUrl: 'https://img.test/a.jpg', images: ['https://img.test/a.jpg'], hasValidImage: true }),
            mkPlace('a-miss', 'play')
        ],
        itineraryDays: [],
        sources: []
    };
    const resFill = await hydration.hydrateNotebookImport(plan, bundle, { mode: 'fill_missing', lang: 'en' }, {
        fallbackCenter: { lat: 16.06, lng: 108.22 },
        geocodeFn: async () => { throw new Error('geo fail'); },
        resolveHotelImageFn: async () => { throw new Error('img fail'); }
    });
    assert.equal(resFill.summary.skippedApiCount, 3);
    // Offline mode skips remote geocode & image calls and handles empty bundle (totalCount = 0)
    Object.defineProperty(global, 'navigator', { value: { onLine: false }, configurable: true, writable: true });
    const resEmpty = await hydration.hydrateNotebookImport(plan, { flights: [], returnFlights: [], hotels: [], foods: [], activities: [], sources: [] }, { mode: 'merge', lang: 'vi' }, { fallbackCenter: { lat: 16.06, lng: 108.22 } });
    assert.equal(resEmpty.summary.addedHotels, 0);
});
