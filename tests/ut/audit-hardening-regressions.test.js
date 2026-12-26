'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');

const origUrlCreate = globalThis.URL?.createObjectURL;
const origUrlRevoke = globalThis.URL?.revokeObjectURL;

test.afterEach(() => {
    if (globalThis.URL) {
        globalThis.URL.createObjectURL = origUrlCreate;
        globalThis.URL.revokeObjectURL = origUrlRevoke;
    }
});

test('offline-package restores canonical https URLs from hydrated blob URLs before saving', async () => {
    const offPkg = await loadTsModule(path.join(ROOT, 'src/services/offline-package.service.ts'));
    offPkg.clearOfflinePackageMemoryCache();
    globalThis.URL.createObjectURL = () => 'blob:http://127.0.0.1:3730/fake-offline-1';
    globalThis.URL.revokeObjectURL = () => {};

    const remoteUrl = 'https://upload.wikimedia.org/wikipedia/commons/bund.jpg';
    const plan = {
        id: 'trip-off-blob',
        mode: 'live',
        createdAt: '2026-12-26T00:00:00Z',
        headline: 'Test',
        summary: '',
        request: { origin: 'TP.HCM', destination: 'Thượng Hải', departDate: '2027-02-01', returnDate: '2027-02-04', days: 4, adults: 2, children: 0, flightCabin: '', flightTime: '', directOnly: false, flightNotes: '', hotelStars: '', hotelArea: '', hotelAmenities: '', hotelBudget: '', tripStyle: 'balanced', extraNotes: '', lang: 'vi' },
        flights: [],
        hotels: [{ id: 'h1', name: 'Bund Hotel', stars: '4★', area: 'Bund', rating: '9.0', estimatedNightlyVnd: 2000000, totalEstimatedVnd: 6000000, highlights: [], badge: '', reason: '', bookingUrl: '', imageUrl: remoteUrl, images: [remoteUrl], selected: true }],
        places: [{ id: 'p1', name: 'The Bund', category: 'play', address: 'Bund', area: 'Bund', lat: 31.24, lng: 121.49, priceVnd: 0, priceNote: '', highlight: '', transportHint: '', durationMin: 60, recommendedPeriod: 'morning', selected: true, day: 1, imageUrl: remoteUrl, images: [remoteUrl] }],
        itinerary: [{ day: 1, date: '2027-02-01', title: 'Day 1', blocks: [{ period: 'Morning', time: '09:00', place: 'The Bund', detail: '', tip: '', imageUrl: remoteUrl, images: [remoteUrl] }] }],
        budget: { currency: 'VND', totalVnd: 0, perPersonVnd: 0, items: [] },
        checklist: [],
        sources: [],
        notebookSummary: ''
    };

    await offPkg.saveOfflinePackageRecord({
        tripId: plan.id,
        savedAt: '2026-12-26T00:00:00Z',
        destination: 'Thượng Hải',
        planJson: JSON.stringify(plan),
        routeCoords: [],
        imageBlobs: { [remoteUrl]: new Blob(['img'], { type: 'image/jpeg' }) },
        tileBlobs: {},
        totalBytes: 128
    });

    const hydrated = await offPkg.hydratePlanFromOfflinePackage(plan);
    assert.equal(hydrated.hotels[0].imageUrl, 'blob:http://127.0.0.1:3730/fake-offline-1');
    assert.equal(hydrated.places[0].imageUrl, 'blob:http://127.0.0.1:3730/fake-offline-1');

    const restored = offPkg.restoreCanonicalUrlsFromOfflineBlobs(hydrated);
    assert.equal(restored.hotels[0].imageUrl, remoteUrl);
    assert.equal(restored.hotels[0].images[0], remoteUrl);
    assert.equal(restored.places[0].imageUrl, remoteUrl);
    assert.equal(restored.itinerary[0].blocks[0].imageUrl, remoteUrl);
    offPkg.clearOfflinePackageMemoryCache();
});

test('cloud-payload preserves selected trains, returnTrains, train fields, and guide without dropping them', async () => {
    const cloudPayload = await loadTsModule(path.join(ROOT, 'src/services/cloud-payload.helper.ts'));
    const sanitized = cloudPayload.sanitizeTripForCloud({
        id: 'trip-train-1',
        mode: 'live',
        createdAt: '2026-12-26T00:00:00Z',
        headline: 'Hanoi to Hue by Train',
        summary: '',
        request: { origin: 'Hà Nội', destination: 'Huế', departDate: '2027-03-01', returnDate: '2027-03-04', days: 4, adults: 2, children: 0, flightCabin: '', flightTime: '', directOnly: false, flightNotes: '', hotelStars: '', hotelArea: '', hotelAmenities: '', hotelBudget: '', tripStyle: 'balanced', extraNotes: '', lang: 'vi' },
        flights: [],
        trains: [{ id: 'tr-1', mode: 'train', trainType: 'regular', trainCode: 'SE1', departureStation: 'Ga Hà Nội', arrivalStation: 'Ga Huế', seatClass: 'Giường nằm', airline: 'ĐSVN', route: 'HN-HUE', departureTime: '22:10', arrivalTime: '11:30', duration: '13h20', stops: 'Direct', cabin: 'Giường nằm', estimatedPriceVnd: 1800000, badge: '', reason: '', bookingUrl: 'https://dsvn.vn', selected: true }],
        returnTrains: [{ id: 'tr-2', mode: 'train', trainType: 'regular', trainCode: 'SE2', departureStation: 'Ga Huế', arrivalStation: 'Ga Hà Nội', seatClass: 'Giường nằm', airline: 'ĐSVN', route: 'HUE-HN', departureTime: '14:00', arrivalTime: '04:00', duration: '14h', stops: 'Direct', cabin: 'Giường nằm', estimatedPriceVnd: 1800000, badge: '', reason: '', bookingUrl: 'https://dsvn.vn', selected: true }],
        hotels: [],
        places: [],
        itinerary: [],
        budget: { currency: 'VND', totalVnd: 3600000, perPersonVnd: 1800000, items: [] },
        checklist: [],
        sources: [],
        notebookSummary: '',
        guide: { isInternational: false, packing: ['Áo mưa'], localNotes: ['Đi ga sớm 30p'] }
    });
    assert.equal(sanitized.trains?.length, 1);
    assert.equal(sanitized.trains[0].trainCode, 'SE1');
    assert.equal(sanitized.trains[0].mode, 'train');
    assert.equal(sanitized.returnTrains?.length, 1);
    assert.equal(sanitized.returnTrains[0].trainCode, 'SE2');
    assert.deepEqual(sanitized.guide?.packing, ['Áo mưa']);
});

test('data-transfer strips javascript: XSS URLs across hotels, places, blocks, flights, trains, and sources', async () => {
    const dt = await loadTsModule(path.join(ROOT, 'src/features/trip-history/domain/data-transfer.ts'));
    const raw = JSON.stringify({
        trips: [{
            id: 'xss-trip',
            headline: 'XSS Check',
            request: { origin: 'HCMC', destination: 'Da Nang', departDate: '2027-02-06', returnDate: '2027-02-08', days: 3, adults: 2, children: 0 },
            flights: [{ id: 'f1', bookingUrl: 'javascript:alert(1)' }],
            hotels: [{ id: 'h1', name: 'H', bookingUrl: 'javascript:alert(2)', tripComUrl: 'javascript:alert(3)' }],
            places: [{ id: 'p1', name: 'P', sourceLink: 'javascript:alert(4)' }],
            itinerary: [{ day: 1, date: '2027-02-06', title: 'D1', blocks: [{ period: 'AM', time: '09:00', place: 'P', detail: '', tip: '', sourceLink: 'javascript:alert(5)' }] }],
            sources: [{ title: 'Bad', url: 'javascript:alert(6)', source: 'Evil' }, { title: 'Good', url: 'https://example.com', source: 'Ok' }]
        }]
    });
    const parsed = dt.parseImportedTrips(raw);
    assert.equal(parsed.isOk, true);
    const t = parsed.trips[0];
    assert.equal(t.flights[0].bookingUrl, '');
    assert.equal(t.hotels[0].bookingUrl, '');
    assert.equal(t.hotels[0].tripComUrl, undefined);
    assert.equal(t.places[0].sourceLink, undefined);
    assert.equal(t.itinerary[0].blocks[0].sourceLink, undefined);
    assert.equal(t.sources[0].url, '#');
    assert.equal(t.sources[1].url, 'https://example.com');
});

test('image relevance blocks traffic/road signs; domain helpers handle UTC dates, food key, 24h ranges, Southern seasons & invalid dates', async () => {
    const imgRel = await loadTsModule(path.join(ROOT, 'src/common/ui/place-image-relevance.helper.ts'));
    const nbItin = await loadTsModule(path.join(ROOT, 'src/features/notebook-bridge/domain/notebook-itinerary.helper.ts'));
    const nbVal = await loadTsModule(path.join(ROOT, 'src/features/notebook-bridge/domain/notebook-json.validator.ts'));
    const tzHours = await loadTsModule(path.join(ROOT, 'src/features/itinerary/domain/timezone-hours.helper.ts'));
    const wxSim = await loadTsModule(path.join(ROOT, 'src/features/itinerary/domain/weather-simulation.helper.ts'));
    const formVal = await loadTsModule(path.join(ROOT, 'src/features/trip-form/domain/trip-form.validator.ts'));
    const hotelSync = await loadTsModule(path.join(ROOT, 'src/features/itinerary/domain/hotel-place-sync.helper.ts'));

    // Traffic/road sign rejected even if filename contains landmark name
    const signScore = imgRel.scoreImageRelevance(
        { url: 'https://upload.wikimedia.org/wikipedia/commons/The_Bund_road_sign.jpg', title: 'File:The Bund road sign.jpg' },
        { name: 'The Bund', destination: 'Shanghai', category: 'play' }
    );
    assert.equal(signScore.isAccepted, false);

    // NotebookLM itinerary dates do not shift -1 day in UTC+ timezones
    const { itinerary } = nbItin.buildPlanItineraryFromNotebook(
        [{ dayNumber: 1, title: { vi: 'Ngày 1' }, stops: [] }, { dayNumber: 2, title: { vi: 'Ngày 2' }, stops: [] }],
        [],
        'vi',
        '2027-02-06'
    );
    assert.equal(itinerary[0].date, '2027-02-06');
    assert.equal(itinerary[1].date, '2027-02-07');

    // NotebookLM validator accepts singular `food` key emitted by trip-form prompt
    const nbReport = nbVal.validateAndSanitizeNotebookJson(JSON.stringify({
        food: [{ name: 'Phở Thìn', area: 'Hoàn Kiếm', address: '13 Lò Đúc', priceVnd: 75000 }]
    }));
    assert.equal(nbReport.isValid, true);
    assert.equal(nbReport.counts.foods, 1);

    // Opening hours does not treat "10:00 - 24h" as open 24/7
    assert.equal(tzHours.parseOpeningShifts('10:00 - 24h').is24h, false);
    assert.equal(tzHours.parseOpeningShifts('07:00-22:00 (not 24h)').is24h, false);
    assert.equal(tzHours.parseOpeningShifts('Open 24/7').is24h, true);

    // Southern Hemisphere (Sydney, -33.86) in January is warm summer, and 14-day trip keeps all 14 days
    const sydWx = wxSim.generateSimulatedTripWeather({
        origin: 'TP.HCM', destination: 'Sydney', departDate: '2027-01-05', returnDate: '2027-01-18',
        destLat: -33.8688, originLat: 10.8231, lang: 'en'
    });
    assert.equal(sydWx.destination.days.length, 14);
    assert.ok(sydWx.destination.avgMaxC >= 24, `Sydney Jan summer avgMaxC should be >= 24, got ${sydWx.destination.avgMaxC}`);

    // Malformed date strings fail trip validation
    const badReq = { ...formVal.createDefaultTripRequest('vi'), origin: 'Hà Nội', destination: 'Đà Nẵng', departDate: 'not-a-date', returnDate: 'also-bad' };
    assert.equal(formVal.validateTripRequest(badReq).isValid, false);

    // syncHotelSelectionFromPlaces multiplies nightly by nights * rooms
    const synced = hotelSync.syncHotelSelectionFromPlaces(
        [],
        { id: 'pl-1', name: 'New Hotel', category: 'hotel', area: 'Center', address: '1 Main', lat: 16.05, lng: 108.22, priceVnd: 1500000, priceNote: '', highlight: '', transportHint: '', durationMin: 60, recommendedPeriod: 'morning', selected: true, day: 1 },
        true,
        4,
        2
    );
    assert.equal(synced[0].totalEstimatedVnd, 1500000 * 4 * 2);
});
