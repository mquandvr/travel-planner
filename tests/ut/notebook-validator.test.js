'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '..', '..');
let validator;
let guards;
let promptMod;

test.before(async () => {
    validator = await loadTsModule(path.join(ROOT, 'src/features/notebook-bridge/domain/notebook-json.validator.ts'));
    guards = await loadTsModule(path.join(ROOT, 'src/features/notebook-bridge/domain/notebook-import-guards.helper.ts'));
    promptMod = await loadTsModule(path.join(ROOT, 'src/features/notebook-bridge/domain/notebook-prompt.helper.ts'));
});

test('validateAndSanitizeNotebookJson extracts fenced JSON, deduplicates imageUrls, and handles empty/null/broken inputs', () => {
    // Empty / null / non-JSON edge cases
    assert.equal(validator.validateAndSanitizeNotebookJson('', 'all').isValid, false);
    assert.equal(validator.validateAndSanitizeNotebookJson(null, 'all').isValid, false);
    assert.equal(validator.validateAndSanitizeNotebookJson(undefined, 'all').isValid, false);
    assert.equal(validator.validateAndSanitizeNotebookJson('{not valid json', 'all').isValid, false);
    assert.equal(validator.validateAndSanitizeNotebookJson('{}', 'all').isValid, false);

    const fenced = [
        'Here is your verified output:',
        '```json',
        JSON.stringify({
            flights: [
                { airline: 'Vietnam Airlines', flightNumber: 'VN118', departureTime: '08:15', route: 'SGN → DAD', estimatedPriceVnd: 1550000, verifiedSource: 'VN' },
                { airline: '', departureTime: '09:00' }
            ],
            hotels: [
                { name: { vi: 'Sala Beach', en: 'Sala Beach Hotel' }, lat: 16.06, lng: 108.24, imageUrl: 'https://upload.wikimedia.org/test.jpg', estimatedNightlyVnd: 1850000, verifiedSource: 'Booking' },
                { name: { vi: 'Bad Image', en: 'Bad Image Hotel' }, lat: 999, lng: 108.2, imageUrl: 'javascript:alert(1)' }
            ],
            foods: [{ name: { vi: 'Mì Quảng Bà Mua', en: 'Mi Quang Ba Mua' }, subCategory: 'specialty', lat: 16.069, lng: 108.221, priceVnd: 65000, openingHours: '06:30-21:30', verifiedSource: 'Michelin' }],
            activities: [{ name: { vi: 'Bảo tàng Chăm', en: 'Cham Museum' }, subCategory: 'culture', lat: 16.060, lng: 108.223, priceVnd: 60000, verifiedSource: 'Wiki' }]
        }),
        '```'
    ].join('\n');

    const extracted = validator.extractJsonText(fenced);
    assert.equal(extracted.hasStrippedFence, true);
    const report = validator.validateAndSanitizeNotebookJson(fenced, 'all');
    assert.equal(report.isValid, true);
    assert.equal(report.counts.flights, 1);
    assert.equal(report.counts.hotels, 2);
    assert.equal(report.counts.foods, 1);
    assert.equal(report.counts.activities, 1);
    assert.equal(report.counts.skippedCount, 1);
    assert.equal(report.bundle.hotels[1].hasValidCoords, false);
    assert.equal(report.bundle.hotels[1].hasValidImage, false);

    // Bare array for single scope
    const bareArr = JSON.stringify([{ name: { vi: 'Cà phê Muối', en: 'Salt Coffee' }, subCategory: 'cafe', lat: 16.06, lng: 108.22, priceVnd: 35000 }]);
    const foodReport = validator.validateAndSanitizeNotebookJson(bareArr, 'foods');
    assert.equal(foodReport.isValid, true);
    assert.equal(foodReport.counts.foods, 1);

    // imageUrls deduplication + unsafe URL drop + numeric string coercion
    const imgReport = validator.validateAndSanitizeNotebookJson(JSON.stringify({
        hotels: [{
            name: { vi: 'KS Đa Ảnh', en: 'Multi Photo Hotel' },
            lat: 16.06, lng: 108.24, estimatedNightlyVnd: '1,250,000đ',
            imageUrls: ['https://upload.wikimedia.org/photo-1.jpg', 'https://upload.wikimedia.org/photo-1.jpg', 'javascript:alert(1)', 'https://upload.wikimedia.org/photo-2.jpg'],
            imageUrl: 'https://upload.wikimedia.org/photo-2.jpg'
        }],
        foods: [
            { name: { vi: 'Quán Đơn Ảnh', en: 'Single Photo Spot' }, lat: 'not-a-number', lng: 108.22, priceVnd: '85,000', imageUrl: 'https://upload.wikimedia.org/single.jpg' },
            { name: '', priceVnd: 50000 }
        ]
    }), 'all');
    assert.equal(imgReport.isValid, true);
    assert.deepEqual(imgReport.bundle.hotels[0].imageUrls, ['https://upload.wikimedia.org/photo-1.jpg', 'https://upload.wikimedia.org/photo-2.jpg']);
    assert.equal(imgReport.bundle.hotels[0].estimatedNightlyVnd, 1250000);
    assert.equal(imgReport.bundle.foods[0].hasValidCoords, false);
    assert.equal(imgReport.bundle.foods[0].priceVnd, 85000);
    assert.equal(imgReport.counts.skippedCount, 1);
});

test('import guards block oversized (>2MB), non-.json, binary payloads & cap record counts', () => {
    assert.equal(guards.MAX_IMPORT_FILE_BYTES, 2 * 1024 * 1024);
    assert.equal(guards.MAX_IMPORT_JSON_CHARS, 2_000_000);

    assert.equal(guards.validateImportFileMeta({ name: 'trip.json', size: 1024, type: 'application/json' }).isValid, true);
    assert.equal(guards.validateImportFileMeta({ name: 'trip.json', size: guards.MAX_IMPORT_FILE_BYTES + 1, type: 'application/json' }).errorKey, 'nb.errFileTooLarge');
    assert.equal(guards.validateImportFileMeta({ name: 'notes.txt', size: 100, type: 'text/plain' }).errorKey, 'nb.errInvalidFileType');
    assert.equal(guards.validateImportFileMeta({ name: 'photo.json', size: 100, type: 'image/png' }).errorKey, 'nb.errInvalidFileType');
    assert.equal(guards.validateImportFileMeta({ name: 'bin.json', size: 100, type: 'application/octet-stream' }).errorKey, 'nb.errInvalidFileType');
    assert.equal(guards.hasBinaryContent('{"ok":true}'), false);
    assert.equal(guards.hasBinaryContent('{"bad":"\u0000"}'), true);

    const tooBigRes = validator.validateAndSanitizeNotebookJson('a'.repeat(guards.MAX_IMPORT_JSON_CHARS + 10), 'all');
    assert.equal(tooBigRes.isValid, false);
    assert.match(tooBigRes.errors[0], /2,000,000/);

    const binRes = validator.validateAndSanitizeNotebookJson('{"a":"\u0000"}', 'all');
    assert.equal(binRes.isValid, false);
    assert.match(binRes.errors[0], /Binary/i);

    const hugePayload = {
        flights: Array.from({ length: 65 }, (_, i) => ({ airline: 'VN', flightNumber: `VN${i}`, departureTime: '08:00' })),
        hotels: Array.from({ length: 60 }, (_, i) => ({ name: { vi: `Hotel ${i}`, en: `Hotel ${i}` }, lat: 16.06, lng: 108.24 })),
        foods: Array.from({ length: 120 }, (_, i) => ({ name: { vi: `Food ${i}`, en: `Food ${i}` }, lat: 16.06, lng: 108.22 })),
        activities: Array.from({ length: 110 }, (_, i) => ({ name: { vi: `Act ${i}`, en: `Act ${i}` }, lat: 16.07, lng: 108.23 }))
    };
    const capped = validator.validateAndSanitizeNotebookJson(JSON.stringify(hugePayload), 'all');
    assert.equal(capped.isValid, true);
    assert.equal(capped.counts.flights, guards.MAX_IMPORT_FLIGHTS);
    assert.equal(capped.counts.hotels, guards.MAX_IMPORT_HOTELS);
    assert.equal(capped.counts.foods + capped.counts.activities, guards.MAX_IMPORT_PLACES);
    assert.equal(capped.counts.skippedCount, (65 - 50) + (60 - 50) + (230 - 200));
});

test('validator handles v2 rich trains, Null Island (0,0), placeholder images, and legacy minimal JSON', () => {
    const sampleAll = JSON.parse(promptMod.buildSampleJsonSchema('all'));
    const fullReport = validator.validateAndSanitizeNotebookJson(JSON.stringify(sampleAll), 'all');
    assert.equal(fullReport.isValid, true);
    assert.equal(fullReport.bundle.trains[0].departureStation, 'Ga Sài Gòn');
    assert.equal(fullReport.bundle.trains[0].departureStationDetail.stationCode, 'SGN');
    assert.equal(fullReport.bundle.trains[0].durationMin, 990);
    assert.equal(fullReport.bundle.trains[0].timeSlot, 'night');
    assert.equal(fullReport.bundle.hotels[0].hasValidImage, false);
    assert.equal(fullReport.bundle.foods[0].rating, 4.6);

    const badStationReport = validator.validateAndSanitizeNotebookJson(JSON.stringify({
        trains: [
            {
                mode: 'train', trainCode: 'G100', operator: { vi: 'Đường sắt TQ', en: 'China Railway' },
                departureStation: { stationCode: 'SHA', name: { vi: 'Thượng Hải', en: 'Shanghai' }, stationLat: 199, stationLng: 121.3 },
                arrivalStation: { stationCode: 'BJS', name: { vi: 'Bắc Kinh', en: 'Beijing' }, stationLat: 39.86, stationLng: -250 },
                departureTime: '09:00', isCombinedLeg: true, combinedTransferNote: { vi: 'Chuyển tàu tại Nam Kinh', en: 'Transfer at Nanjing' }
            },
            {
                mode: 'train', trainCode: 'SE9',
                departureStation: { stationCode: 'ZERO', name: { vi: 'Null', en: 'Null' }, stationLat: 0, stationLng: 0 },
                departureTime: '10:00'
            }
        ],
        hotels: [{
            name: 'Placeholder Photo Hotel', lat: 16.06, lng: 108.24,
            imageUrls: ['https://upload.wikimedia.org/wikipedia/commons/thumb/example/640px-hotel.jpg']
        }]
    }), 'all');
    assert.equal(badStationReport.isValid, true);
    assert.equal(badStationReport.bundle.trains[0].departureStationLat, undefined);
    assert.equal(badStationReport.bundle.trains[0].stationLng, undefined);
    assert.equal(badStationReport.bundle.trains[0].isCombinedLeg, true);
    assert.equal(badStationReport.bundle.trains[1].departureStationLat, undefined);
    assert.equal(badStationReport.bundle.hotels[0].hasValidImage, false);
    assert.deepEqual(badStationReport.bundle.hotels[0].imageUrls, []);

    const legacyReport = validator.validateAndSanitizeNotebookJson(JSON.stringify({
        hotels: [{ name: 'Legacy Hotel', lat: 16.06, lng: 108.24 }],
        foods: [{ name: 'Legacy Pho', priceVnd: 50000, lat: 16.07, lng: 108.22, recommendedPeriod: 'dinner' }],
        activities: [{ name: 'Legacy Park', lat: 16.05, lng: 108.21 }]
    }), 'all');
    assert.equal(legacyReport.isValid, true);
    assert.equal(legacyReport.counts.trains, 0);
    assert.equal(legacyReport.bundle.hotels[0].rating, 8.5);
    assert.equal(legacyReport.bundle.foods[0].recommendedPeriod, 'dinner');
});
