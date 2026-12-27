'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const origBlob = global.Blob;
let payloadHelper;
let entitiesHelper;
let budgetHelper;

test.before(async () => {
    payloadHelper = await loadTsModule(path.join(ROOT, 'src/services/cloud-payload.helper.ts'));
    entitiesHelper = await loadTsModule(path.join(ROOT, 'src/services/cloud-payload-entities.helper.ts'));
    budgetHelper = await loadTsModule(path.join(ROOT, 'src/services/cloud-payload-budget.helper.ts'));
});

test.afterEach(() => {
    global.Blob = origBlob;
});

test('cloud-payload preserves multilingual addresses, googlePlaceId, bilingual maps, and strips heavy values', () => {
    const hugeDataUri = `data:image/png;base64,${'B'.repeat(4200)}`;
    const fullTrip = {
        id: 'trip-full',
        mode: 'live',
        createdAt: '2026-12-20T08:00:00Z',
        updatedAt: '2026-12-20T09:00:00Z',
        headline: 'Full',
        summary: 'Summary',
        notebookSummary: 'Notes',
        request: {
            origin: 'TP.HCM', destination: 'Đà Nẵng', departDate: '2026-12-21', returnDate: '2026-12-23',
            days: 3, adults: 2, children: 1, flightCabin: 'Economy', flightTime: 'morning', directOnly: true,
            flightNotes: hugeDataUri, hotelStars: '4★', hotelArea: 'Mỹ Khê', hotelAmenities: 'Pool',
            hotelBudget: '2M', tripStyle: 'balanced', extraNotes: 'Quiet', lang: 'en',
            hotelPropertyType: 'resort', hotelPropertyTypes: ['resort', 'hotel'],
            hotelMinRating: '8.5', hotelBedType: 'king', hotelRooms: 2, hotelPerks: ['breakfast', 'pool']
        },
        flights: [{
            id: 'f1', airline: 'VN', route: 'SGN->DAD', departureTime: '08:00', arrivalTime: '09:20',
            duration: '1h20m', stops: 'Direct', cabin: 'Economy', estimatedPriceVnd: 1500000,
            badge: 'Best', reason: 'Fast', bookingUrl: 'https://vn.test/f', selected: true,
            leg: 'outbound', airlineCode: 'VN', flightNumber: 'VN123', originAirport: 'SGN', destinationAirport: 'DAD'
        }],
        returnFlights: [{
            id: 'rf1', airline: 'VN', route: 'DAD->SGN', departureTime: '18:00', arrivalTime: '19:20',
            duration: '1h20m', stops: 'Direct', cabin: 'Economy', estimatedPriceVnd: 1500000,
            badge: '', reason: '', bookingUrl: 'https://vn.test/rf', selected: true
        }],
        hotels: [{
            id: 'h1', name: 'Beach Hotel', stars: '4★', area: 'Mỹ Khê', rating: '9.0',
            address: '123 Võ Nguyên Giáp', addressEn: '123 Vo Nguyen Giap St, Da Nang, Vietnam',
            addressVi: '123 Võ Nguyên Giáp, Đà Nẵng', addressLocal: '123 Võ Nguyên Giáp',
            googlePlaceId: 'ChIJ_HOTEL_001', propertyType: 'resort', checkInTime: '14:00', checkOutTime: '12:00',
            freeCancellation: true, breakfastIncluded: false, lat: 16.05123, lng: 108.24567,
            imageUrl: 'https://example.com/h1.jpg', estimatedNightlyVnd: 1200000, totalEstimatedVnd: 2400000,
            highlights: ['Pool'], badge: 'Top', reason: 'Near beach', bookingUrl: 'https://example.com/h1',
            selected: true,
            bilingual: {
                name: { vi: 'Khách sạn Biển', en: 'Beach Hotel' },
                area: { vi: 'Mỹ Khê', en: 'My Khe' },
                address: { vi: '123 Võ Nguyên Giáp', en: '123 Vo Nguyen Giap St' },
                reason: { vi: 'Gần biển', en: 'Near beach' },
                amenities: { vi: ['Hồ bơi', hugeDataUri], en: ['Pool', 'Beachfront'] }
            }
        }],
        places: [{
            id: 'p1', name: 'Cầu Rồng', category: 'play', address: 'Sơn Trà', area: 'Đà Nẵng',
            addressEn: 'Dragon Bridge, Son Tra District, Da Nang, Vietnam',
            addressVi: 'Cầu Rồng, Quận Sơn Trà, Đà Nẵng', addressLocal: 'Cầu Rồng, Sơn Trà',
            googlePlaceId: 'ChIJ_PLACE_001', lat: 16.061, lng: 108.227, priceVnd: 0, priceNote: 'Free',
            highlight: 'Iconic', transportHint: 'Taxi', durationMin: 60, recommendedPeriod: 'evening',
            selected: true, day: 1, days: [1, 2], openHours: '24/7', isCustom: true,
            rating: 4.8, reviewCount: 5400, imageUrl: 'https://example.com/p1.jpg',
            bilingual: {
                name: { vi: 'Cầu Rồng', en: 'Dragon Bridge' },
                area: { vi: 'Sơn Trà', en: 'Son Tra' },
                address: { vi: 'Sơn Trà, Đà Nẵng', en: 'Son Tra, Da Nang' },
                highlight: { vi: hugeDataUri, en: 'Fire bridge' },
                signatureItems: { vi: ['Phun lửa'], en: ['Fire show', hugeDataUri] },
                transportHint: { vi: 'Taxi 10 phút', en: 'Taxi 10 mins' }
            }
        }],
        itinerary: [{
            day: 1, date: '2026-12-21', title: 'Day 1', totalDistanceKm: 12.345, estimatedDayCostVnd: 250000,
            blocks: [{
                period: 'evening', time: '19:00', place: 'Unlinked Spot', category: 'play',
                address: '10 Bach Dang', addressEn: '10 Bach Dang St, Da Nang, Vietnam',
                addressVi: '10 Bạch Đằng', addressLocal: '10 Bạch Đằng', googlePlaceId: 'ChIJ_BLK_1',
                openHours: '08:00-22:00', dishOrActivity: 'Fire show', estimatedCostVnd: 50000,
                costNote: '50k', transport: 'Taxi', distanceKm: 2.345, lat: 16.06123, lng: 108.22789,
                imageUrl: 'https://example.com/blk.jpg', detail: 'Walk', tip: 'Early',
                bilingual: { name: { vi: 'Cầu Rồng', en: 'Dragon Bridge' } }
            }]
        }],
        budget: {
            currency: 'VND', totalVnd: 5000000, perPersonVnd: 2500000,
            items: [{ label: 'Stay', amountVnd: 2400000, subItems: [{ label: 'Night 1', amountVnd: 1200000 }, {}] }, {}]
        },
        checklist: [{ id: 'c1', text: 'Passport', done: true }, {}],
        sources: [{ title: 'OSM', url: 'https://openstreetmap.org', source: 'OSM' }, {}],
        dayRoutePrefs: { 1: { returnToHotel: true } }
    };

    const clean = payloadHelper.sanitizeTripForCloud(fullTrip);
    assert.equal(clean.request.flightNotes, '');
    assert.equal(clean.request.lang, 'en');
    assert.deepEqual(clean.request.hotelPropertyTypes, ['resort', 'hotel']);
    assert.deepEqual(clean.request.hotelPerks, ['breakfast', 'pool']);
    assert.equal(clean.returnFlights.length, 1);
    assert.equal(clean.flights[0].flightNumber, 'VN123');
    assert.equal(clean.hotels[0].addressEn, '123 Vo Nguyen Giap St, Da Nang, Vietnam');
    assert.equal(clean.hotels[0].freeCancellation, true);
    assert.equal(clean.hotels[0].breakfastIncluded, false);
    assert.equal(clean.places[0].reviewCount, 5400);
    assert.equal(clean.places[0].bilingual.highlight.vi, undefined);
    assert.deepEqual(clean.places[0].bilingual.signatureItems.en, ['Fire show']);
    assert.equal(clean.itinerary[0].totalDistanceKm, 12.35);
    assert.equal(clean.itinerary[0].blocks[0].imageUrl, 'https://example.com/blk.jpg');
    assert.equal(clean.budget.items[0].subItems.length, 2);
    assert.deepEqual(clean.dayRoutePrefs, { 1: { returnToHotel: true } });
});

test('cloud-payload & entities handle empty/missing fields, non-arrays, empty bilingual maps, and missing global Blob', () => {
    assert.equal(payloadHelper.stripHeavyValuesDeep({ binPayload: new Blob(['x']), ok: 1 }).ok, 1);
    global.Blob = undefined;
    const fakeBlob = { [Symbol.toStringTag]: 'Blob' };
    const fakeFile = { [Symbol.toStringTag]: 'File' };
    const fakeAb = { [Symbol.toStringTag]: 'ArrayBuffer' };
    assert.equal(payloadHelper.stripHeavyValuesDeep({ a: new ArrayBuffer(4), tv: new Uint8Array(2), bl: fakeBlob, f: fakeFile, ab: fakeAb, b: 'ok', c: { keep: undefined } }).b, 'ok');
    assert.deepEqual(payloadHelper.stripHeavyValuesDeep({ k: undefined }), {});

    const minimal = payloadHelper.sanitizeTripForCloud({
        request: { origin: '', destination: '', departDate: '', returnDate: '', days: 0, adults: 0, children: 0 },
        places: null, hotels: null, flights: null, itinerary: null, budget: null, checklist: null, sources: null
    });
    assert.equal(minimal.mode, 'demo');
    assert.equal(minimal.request.days, 1);
    assert.equal(minimal.request.adults, 1);
    assert.deepEqual(minimal.budget.items, []);
    assert.deepEqual(minimal.checklist, []);
    assert.deepEqual(minimal.sources, []);

    const barePlace = entitiesHelper.sanitizePlaceForCloud({
        category: 'food',
        bilingual: { name: {}, area: {}, address: {}, highlight: {}, signatureItems: { vi: [], en: 'bad' }, transportHint: {} }
    });
    assert.equal(barePlace.bilingual, undefined);
    assert.equal(barePlace.recommendedPeriod, 'morning');
    assert.equal(barePlace.durationMin, 60);

    const bareHotel = entitiesHelper.sanitizeHotelForCloud({
        bilingual: { name: {}, area: {}, address: {}, reason: {}, amenities: { vi: 'bad', en: [] } }
    });
    assert.equal(bareHotel.bilingual, undefined);
    assert.deepEqual(bareHotel.highlights, []);

    const bareFlight = entitiesHelper.sanitizeFlightForCloud({});
    assert.equal(bareFlight.id, '');
    assert.equal(bareFlight.bookingUrl, '');

    const bareBlock = entitiesHelper.sanitizeBlockForCloud({}, new Set());
    assert.equal(bareBlock.place, '');

    const bareDays = entitiesHelper.sanitizeItineraryForCloud([{}], new Set());
    assert.equal(bareDays[0].day, 1);
    assert.deepEqual(bareDays[0].blocks, []);

    // Partial bilingual maps (only vi or only en)
    const partialPlace = entitiesHelper.sanitizePlaceForCloud({
        id: 'p2', name: 'P2', category: 'play',
        bilingual: { name: { vi: 'Tên VI' }, signatureItems: { vi: ['Món 1'] } }
    });
    assert.deepEqual(partialPlace.bilingual, { name: { vi: 'Tên VI' }, signatureItems: { vi: ['Món 1'] } });

    const partialHotel = entitiesHelper.sanitizeHotelForCloud({
        id: 'h2', name: 'H2',
        bilingual: { name: { en: 'EN Only' }, amenities: { en: ['WiFi'] } }
    });
    assert.deepEqual(partialHotel.bilingual, { name: { en: 'EN Only' }, amenities: { en: ['WiFi'] } });
    assert.deepEqual(payloadHelper.sanitizeTripForCloud({
        id: 'b-nonarr', request: {}, budget: { items: 'bad' }, places: [], hotels: [], flights: [], itinerary: [], checklist: [], sources: []
    }).budget.items, []);
});

test('compactTripForTightBudget compacts trains and returnTrains and preserves addressEn/googlePlaceId on blocks', () => {
    const trainTrip = {
        id: 'train-combo', mode: 'live', createdAt: '2026-12-20T08:00:00Z', updatedAt: '2026-12-20T09:00:00Z',
        headline: 'Train Combo', summary: 'Summary', notebookSummary: 'Notes',
        request: { origin: 'TP.HCM', destination: 'Đà Nẵng', departDate: '2026-12-21', returnDate: '2026-12-23', days: 3, adults: 2, children: 0, lang: 'vi' },
        flights: [], hotels: [], places: [],
        trains: [
            { id: 'tr-1', mode: 'train', trainType: 'regular', trainCode: 'SE2', airline: 'DSVN', route: 'SGN->DAD', departureTime: '06:00', arrivalTime: '22:00', duration: '16h', stops: 'Direct', cabin: 'Soft seat', estimatedPriceVnd: 750000, badge: 'Popular', reason: 'Scenic '.repeat(20), bookingUrl: 'https://dsvn.vn/', selected: true },
            { id: 'tr-2', mode: 'train', trainType: 'regular', trainCode: 'SE4', airline: 'DSVN', route: 'SGN->DAD', departureTime: '19:00', arrivalTime: '11:30', duration: '16h30m', stops: 'Direct', cabin: 'Berth', estimatedPriceVnd: 1100000, badge: 'Night', reason: 'Sleep', bookingUrl: 'https://dsvn.vn/', selected: false }
        ],
        returnTrains: [
            { id: 'rtr-1', mode: 'train', trainType: 'regular', trainCode: 'SE1', airline: 'DSVN', route: 'DAD->SGN', departureTime: '07:00', arrivalTime: '23:00', duration: '16h', stops: 'Direct', cabin: 'Soft seat', estimatedPriceVnd: 750000, badge: 'Best', reason: 'Day '.repeat(20), bookingUrl: 'https://dsvn.vn/', selected: true },
            { id: 'rtr-2', mode: 'train', trainType: 'regular', trainCode: 'SE3', airline: 'DSVN', route: 'DAD->SGN', departureTime: '19:30', arrivalTime: '12:00', duration: '16h30m', stops: 'Direct', cabin: 'Berth', estimatedPriceVnd: 1100000, badge: 'Alt', reason: 'Night', bookingUrl: 'https://dsvn.vn/', selected: false }
        ],
        itinerary: [{
            day: 1, date: '2026-12-21', title: 'Day 1',
            blocks: [{ period: 'morning', time: '08:00', place: 'Ga Đà Nẵng', placeId: 'st-dad', category: 'station', addressEn: '791 Hai Phong St, Da Nang, Vietnam', googlePlaceId: 'ChIJ_STATION_DAD', estimatedCostVnd: 0, lat: 16.072, lng: 108.21, detail: 'Verbose '.repeat(20), tip: 'Arrive early' }]
        }],
        budget: { currency: 'VND', totalVnd: 1500000, perPersonVnd: 750000, items: [] }, checklist: [], sources: []
    };

    const compacted = budgetHelper.compactTripForTightBudget(trainTrip);
    assert.equal(compacted.trains.length, 1);
    assert.equal(compacted.trains[0].reason, '');
    assert.equal(compacted.returnTrains.length, 1);
    assert.equal(compacted.returnTrains[0].badge, '');
    assert.equal(compacted.itinerary[0].blocks[0].addressEn, '791 Hai Phong St, Da Nang, Vietnam');
    assert.equal(compacted.itinerary[0].blocks[0].googlePlaceId, 'ChIJ_STATION_DAD');

    const fitted = budgetHelper.fitTripsWithinByteBudget([trainTrip], {}, budgetHelper.CLOUD_PAYLOAD_TARGET_BYTES);
    assert.ok(fitted.bytes <= budgetHelper.CLOUD_PAYLOAD_TARGET_BYTES);
    assert.equal(fitted.droppedCount, 0);
});
