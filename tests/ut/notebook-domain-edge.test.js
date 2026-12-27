'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
let guards;
let coerce;
let validator;
let mergeHelper;
let promptHelper;
let transportSan;

test.before(async () => {
    guards = await loadTsModule(path.join(ROOT, 'src/features/notebook-bridge/domain/notebook-import-guards.helper.ts'));
    coerce = await loadTsModule(path.join(ROOT, 'src/features/notebook-bridge/domain/notebook-json-coerce.helper.ts'));
    validator = await loadTsModule(path.join(ROOT, 'src/features/notebook-bridge/domain/notebook-json.validator.ts'));
    mergeHelper = await loadTsModule(path.join(ROOT, 'src/features/notebook-bridge/domain/notebook-merge.helper.ts'));
    promptHelper = await loadTsModule(path.join(ROOT, 'src/features/notebook-bridge/domain/notebook-prompt.helper.ts'));
    transportSan = await loadTsModule(path.join(ROOT, 'src/features/notebook-bridge/domain/notebook-transport.sanitizer.ts'));
});

test('notebook-import-guards, notebook-prompt, and notebook-json-coerce cover 100% edge branches', () => {
    assert.equal(guards.validateImportFileMeta({ name: '', size: 10 }).isValid, false);
    assert.equal(guards.validateImportFileMeta({ name: 'a.json', size: 10, type: 'application/json; charset=utf-8' }).isValid, true);
    assert.equal(guards.hasBinaryContent(''), false);
    assert.equal(guards.hasBinaryContent('\x01\x02\x03\x04\x05abc'), true);
    assert.equal(guards.hasBinaryContent('a\tb\nc\rd'), false);

    // Prompt helper: EN + budget + non-auto scope ('hotels') + default detailLevel
    const pEn = promptHelper.buildResearchPrompt({ origin: 'HN', destination: 'DN', departDate: '2026-06-01', returnDate: '2026-06-03', days: 3, adults: 2, children: 0, scope: 'hotels', lang: 'en' });
    assert.ok(pEn.includes('FULL mode'));
    const pBudget = promptHelper.buildBilingualJsonPrompt({ origin: 'HN', destination: 'DN', departDate: '2026-06-01', returnDate: '2026-06-03', days: 3, adults: 2, children: 0, scope: 'hotels', detailLevel: 'budget', lang: 'en' });
    assert.ok(pBudget.includes('tiết kiệm'));

    // Coerce helpers: cleanText number/NaN, toBilingualList string/array/obj, toPositiveNumber invalid, parseOptionalCoord, parseImages string, makeFallbackId empty slug
    assert.equal(coerce.cleanText(42), '42');
    assert.equal(coerce.cleanText(Number.NaN), '');
    assert.deepEqual(coerce.toBilingualList('a, b; c | d'), { vi: ['a', 'b', 'c', 'd'], en: ['a', 'b', 'c', 'd'] });
    assert.deepEqual(coerce.toBilingualList({ vi: [], en: ['x'] }), { vi: ['x'], en: ['x'] });
    assert.deepEqual(coerce.toBilingualList({ vi: ['v'], en: [] }), { vi: ['v'], en: ['v'] });
    assert.equal(coerce.toPositiveNumber('not-a-num', 7), 7);
    assert.equal(coerce.toPositiveNumber({}, 9), 9);
    assert.equal(coerce.parseOptionalCoord('', -90, 90), undefined);
    assert.equal(coerce.parseOptionalCoord('999', -90, 90), undefined);
    assert.equal(coerce.parseImages({ imageUrls: 'https://img.test/a.jpg', images: ['https://img.test/a.jpg', 'https://x/thumb/example/a.jpg'] }).imageUrl, 'https://img.test/a.jpg');
    assert.equal(coerce.makeFallbackId('p', '!!!', 0), 'p-item-1');

    // sanitizeItineraryDays + sanitizeItineraryDaysWithWarnings: non-array, non-object day, bad stop, station/airport/food/play/unknown cats, bad start/end/sourceLink, legacy blocks
    assert.deepEqual(coerce.sanitizeItineraryDays(null), []);
    const res = coerce.sanitizeItineraryDaysWithWarnings([
        null,
        {
            day: 1, title: 'Day 1',
            stops: [
                null,
                { name: '' },
                {
                    name: { vi: 'Bún bò', en: 'Bun Bo' }, category: 'dining', subCategory: 'specialty',
                    period: 'bad', startTime: '99:99', endTime: 'bad', durationMin: 60, bufferMin: 10,
                    sourceLink: 'javascript:alert(1)', signature: { vi: 'Bún', en: 'Noodle' },
                    amenities: ['WiFi'], rating: 4.8, lat: 16.06, lng: 108.22
                },
                { name: 'Ga', category: 'station', subCategory: 'invalid', period: 'morning', startTime: '08:00', endTime: '09:00', sourceLink: 'https://ok.test' },
                { name: 'Museum', category: 'weird', subCategory: 'culture', signatureItems: ['Art'], amenities: [] }
            ]
        },
        {
            dayNumber: 2,
            blocks: [
                null,
                { place: '' },
                { place: 'Old Block', category: 'hotel', time: '09:00', endTime: '10:00', durationMin: 45, bufferMin: 5, transportHint: 'Taxi', travelNote: 'Note', estimatedCostVnd: 100000, detail: 'Detail', verifiedSource: 'Wiki', dataOrigin: 'legacy' },
                { name: 'Min Block', category: 'other' }
            ]
        }
    ]);
    assert.equal(res.days.length, 2);
    assert.ok(res.warnings.length >= 3);
    assert.equal(coerce.sanitizeItineraryDays([{ day: 1 }]).length, 1);
});

test('notebook-transport.sanitizer & notebook-json.validator cover stations, seats, scopes, caps, and errors', () => {
    assert.equal(transportSan.sanitizeTransportRecord(null, 0, 'outbound'), null);
    assert.equal(transportSan.sanitizeTransportRecord({ airline: 'VN' }, 0, 'outbound'), null);
    const trObj = transportSan.sanitizeTransportRecord({
        mode: 'train', leg: 'return', trainType: 'hsr', trainCode: 'G12',
        operator: { vi: 'CRH', en: 'CRH' }, maxSpeedKmh: 350, durationMin: 180, timeSlot: 'morning',
        isCombinedLeg: true, combinedTransferNote: 'Shuttle',
        departureStation: { stationCode: 'SHA', name: { vi: 'Ga Thượng Hải', en: 'Shanghai' }, address: 'Addr', lat: 0, lng: 0 },
        arrivalStation: 'Beijing South', stationLat: 0, stationLng: 0,
        seatClass: 'business_hsr',
        seatOptions: [null, { class: '' }, { seatClass: 'business_hsr', label: 'VIP', priceVnd: 500000 }],
        amenities: ['WiFi'], badge: 'Fast', reason: 'Direct', bookingUrl: 'https://12306.cn', verifiedSource: 'CR'
    }, 0, 'outbound');
    assert.equal(trObj.leg, 'return');
    assert.equal(trObj.departureStationLat, undefined);
    assert.equal(trObj.seatOptions.length, 1);
    const trMin = transportSan.sanitizeTransportRecord({
        mode: 'train', departureStation: { code: 'HN', lat: 21.02, lng: 105.84 }, arrivalStation: { lat: 16.07, lng: 108.21 },
        departureTime: '06:00', seatOptions: [{ seatClass: 'soft_seat' }], amenities: []
    }, 1, 'outbound', 'train');
    assert.equal(trMin.airline, 'VNR');
    assert.equal(trMin.departureStation, 'HN');
    const flOut = transportSan.sanitizeTransportRecord({ leg: 'outbound', airline: 'VN', departureTime: '08:00' }, 0, 'return', 'flight');
    assert.equal(flOut.leg, 'outbound');

    // extractJsonText: bare array, text before/after object, unparseable plain text
    assert.equal(validator.extractJsonText('prefix [1,2] suffix').hasStrippedFence, true);
    assert.equal(validator.extractJsonText('plain text').hasStrippedFence, false);
    assert.equal(validator.validateAndSanitizeNotebookJson('x'.repeat(2_000_001)).isValid, false);
    assert.equal(validator.validateAndSanitizeNotebookJson('\x01\x02\x03\x04\x05x').isValid, false);
    assert.equal(validator.validateAndSanitizeNotebookJson('123').isValid, false);
    assert.equal(validator.validateAndSanitizeNotebookJson('{}').isValid, false);

    // Array roots across all scopes (flights, hotels, foods, activities, all) + skipped items + caps
    assert.equal(validator.validateAndSanitizeNotebookJson(JSON.stringify([{ airline: 'VN', departureTime: '08:00' }, null]), 'flights').counts.flights, 1);
    assert.equal(validator.validateAndSanitizeNotebookJson(JSON.stringify([{ name: 'Hotel A', rating: 9.2, bookingUrl: 'https://b.test', freeCancellation: true }, { name: '' }, null]), 'hotels').counts.hotels, 1);
    assert.equal(validator.validateAndSanitizeNotebookJson(JSON.stringify([{ name: 'Pho', category: 'food', subCategory: 'cafe', signature: 'Pho', amenities: ['AC'], rating: 4.5 }, null]), 'foods').counts.foods, 1);
    assert.equal(validator.validateAndSanitizeNotebookJson(JSON.stringify([{ name: 'Park', category: 'attraction', subCategory: 'culture', highlights: ['View'] }, null]), 'activities').counts.activities, 1);
    assert.equal(validator.validateAndSanitizeNotebookJson(JSON.stringify([{ name: 'Eat', category: 'dining' }, { name: 'See' }, null]), 'all').counts.totalValid, 2);

    // Object root with transports, returnFlights, returnTrains, places, sources, and caps (>50 flights/hotels, >200 places)
    const manyFlights = Array.from({ length: 52 }, (_, i) => ({ airline: 'VN', flightNumber: `VN${i}`, departureTime: '08:00' }));
    const manyHotels = Array.from({ length: 52 }, (_, i) => ({ name: `Hotel ${i}` }));
    const manyPlaces = Array.from({ length: 202 }, (_, i) => ({ name: `Place ${i}`, category: i % 2 === 0 ? 'food' : 'play' }));
    const bigRes = validator.validateAndSanitizeNotebookJson(JSON.stringify({
        flights: manyFlights, returnFlights: [{ airline: 'VJ', departureTime: '18:00' }],
        transports: [{ mode: 'train', trainCode: 'SE1', departureTime: '07:00' }],
        returnTrains: [{ trainCode: 'SE2', departureTime: '19:00' }],
        hotels: manyHotels, places: manyPlaces,
        sources: [null, { title: '' }, { title: 'Guide', url: 'https://g.test' }, { title: 'NoUrl', url: 'bad' }]
    }));
    assert.equal(bigRes.isValid, true);
    assert.ok(bigRes.warnings.some(w => w.includes('Transport limit')));
    assert.ok(bigRes.warnings.some(w => w.includes('Hotel limit')));
    assert.ok(bigRes.warnings.some(w => w.includes('Place limit')));
});

test('notebook-merge.helper covers replace, merge, fill_missing, coord match, and media patching', () => {
    const f1 = { id: 'f1', leg: 'outbound', airline: 'VN', flightNumber: 'VN1', departureTime: '08:00', selected: true };
    const f2 = { id: 'f2', airline: 'VN', departureTime: '08:00', flightNumber: 'VN1' };
    const f3 = { id: 'f3', airline: 'VJ', departureTime: '10:00' };
    assert.equal(mergeHelper.mergeFlightsByMode([f1], [], 'merge').added, 0);
    assert.equal(mergeHelper.mergeFlightsByMode([f1], [f3], 'fill_missing').added, 0);
    assert.equal(mergeHelper.mergeFlightsByMode([f1], [f3], 'replace').list.length, 1);
    const fm = mergeHelper.mergeFlightsByMode([f1], [f2, f3], 'merge');
    assert.equal(fm.merged, 1);
    assert.equal(fm.added, 1);
    assert.equal(fm.list[0].selected, true);

    const h1 = { id: 'h1', name: 'Sea Hotel', lat: 0, lng: 0, selected: true };
    const h2 = { id: 'h1', name: 'Sea Hotel', lat: 16.06, lng: 108.22, imageUrl: 'https://img.test/h.jpg', images: ['https://img.test/h.jpg'] };
    const h3 = { id: 'h3', name: 'New Hotel', lat: 16.08, lng: 108.23 };
    assert.equal(mergeHelper.mergeHotelsByMode([h1], [], 'merge').added, 0);
    assert.equal(mergeHelper.mergeHotelsByMode([h1], [h3], 'replace').added, 1);
    const hFill = mergeHelper.mergeHotelsByMode([h1], [h2, h3], 'fill_missing');
    assert.equal(hFill.merged, 1);
    assert.equal(hFill.added, 0);
    // Second fill_missing when already filled -> isChanged=false
    assert.equal(mergeHelper.mergeHotelsByMode(hFill.list, [h2], 'fill_missing').merged, 0);
    const hMerge = mergeHelper.mergeHotelsByMode([h1], [h2, h3], 'merge');
    assert.equal(hMerge.merged, 1);
    assert.equal(hMerge.added, 1);

    // Places matched by coordinate proximity (<60m) and fill_missing + replace + merge
    const p1 = { id: 'p1', name: 'A', lat: 16.0600, lng: 108.2200, selected: true, day: 1, days: [1] };
    const p2 = { id: 'p2', name: 'Different Name', lat: 16.0601, lng: 108.2201, imageUrl: 'https://img.test/p.jpg' };
    const p3 = { id: 'p3', name: 'Far Place', lat: 16.10, lng: 108.25 };
    assert.equal(mergeHelper.mergePlacesByMode([p1], [], 'merge').added, 0);
    assert.equal(mergeHelper.mergePlacesByMode([p1], [p3], 'replace').added, 1);
    assert.equal(mergeHelper.mergePlacesByMode([p1], [p2, p3], 'fill_missing').merged, 1);
    const pm = mergeHelper.mergePlacesByMode([p1], [p2, p3], 'merge');
    assert.equal(pm.merged, 1);
    assert.equal(pm.added, 1);
});
