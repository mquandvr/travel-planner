'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
let validator;
let catalog;
let picker;

test.before(async () => {
    validator = await loadTsModule(path.join(ROOT, 'src/features/trip-form/domain/trip-form.validator.ts'));
    catalog = await loadTsModule(path.join(ROOT, 'src/features/trip-form/domain/city-catalog.ts'));
    picker = await loadTsModule(path.join(ROOT, 'src/features/trip-form/ui/date-range-picker.ts'));
});

test('calcDaysBetween & addDaysToIso stay symmetric and handle invalid dates safely', () => {
    assert.equal(validator.calcDaysBetween('2026-06-10', '2026-06-13'), 4);
    assert.equal(validator.calcDaysBetween('2026-06-10', '2026-06-10'), 1);
    assert.equal(validator.calcDaysBetween('2026-06-10', '2026-06-09'), 0);
    assert.equal(validator.calcDaysBetween('bad', '2026-06-13'), 1);
    assert.equal(validator.addDaysToIso('2026-06-10', 3), '2026-06-13');
    assert.equal(validator.addDaysToIso('invalid', 3), 'invalid');
});

test('validateTripRequest catches missing fields, inverted dates, and whitespace-only values', () => {
    const base = validator.createDefaultTripRequest('vi');
    assert.equal(base.origin, '');
    assert.equal(base.destination, '');
    assert.equal(validator.validateTripRequest(base).isValid, false);

    const validReq = { ...base, origin: 'TP. Hồ Chí Minh', destination: 'Đà Nẵng' };
    assert.equal(validator.validateTripRequest(validReq).isValid, true);

    const bad = { ...base, origin: '', destination: '   ', returnDate: '2020-01-01' };
    const res = validator.validateTripRequest(bad);
    assert.equal(res.isValid, false);
    assert.deepEqual(res.errors, ['form.errOrigin', 'form.errDestination', 'form.errDates']);
    assert.equal(validator.validateTripRequest({ ...validReq, departDate: 'bad' }).isValid, false);
    assert.equal(validator.validateTripRequest({ ...validReq, returnDate: 'bad' }).isValid, false);
});

test('buildNotebookLmPrompt stays under NotebookLM chat limit in VI and EN', () => {
    const reqEn = {
        ...validator.createDefaultTripRequest('en'),
        origin: 'Hanoi',
        destination: 'Tokyo',
        departDate: '2026-10-01',
        returnDate: '2026-10-05',
        days: 5
    };
    const promptEn = validator.buildNotebookLmPrompt(reqEn);
    assert.ok(promptEn.length <= 1500, `Prompt too long: ${promptEn.length}`);
    assert.match(promptEn, /Flight API/);
    assert.match(promptEn, /Traveloka/);
    assert.match(promptEn, /Agoda/);
    assert.match(promptEn, /Trip\.com/);
    assert.match(promptEn, /```json/);
    assert.match(promptEn, /Hanoi -> Tokyo/);
    assert.match(promptEn, /5 days/);

    const promptVi = validator.buildNotebookLmPrompt({ ...reqEn, lang: 'vi', hotelStars: '5★', hotelArea: 'Shinjuku', hotelBudget: '3tr' });
    assert.ok(promptVi.length <= 1500, `Vietnamese prompt too long: ${promptVi.length}`);
    assert.match(promptVi, /TIẾNG VIỆT/);
    assert.match(promptVi, /5★/);

    const promptEnCustom = validator.buildNotebookLmPrompt({ ...reqEn, hotelStars: '5★', hotelArea: 'Ginza' });
    assert.match(promptEnCustom, /5★/);
    assert.match(promptEnCustom, /Ginza/);
    assert.equal(validator.createDefaultTripRequest().lang, 'vi');
    assert.equal(validator.formatDisplayDate(''), '');
    assert.equal(validator.parseDisplayDate('10/13/2026'), '');
    assert.equal(validator.parseDisplayDate('10/06/1999'), '');
    assert.equal(validator.calcDaysBetween('2026-06-10', 'bad'), 1);
});

test('formatDisplayDate & parseDisplayDate handle dd/MM/yyyy, ISO, null, and leap-year invalid dates', () => {
    assert.equal(validator.formatDisplayDate('2026-06-15'), '15/06/2026');
    assert.equal(validator.formatDisplayDate('2026-12-08'), '08/12/2026');
    assert.equal(validator.formatDisplayDate('bad'), 'bad');
    assert.equal(validator.parseDisplayDate('15/06/2026'), '2026-06-15');
    assert.equal(validator.parseDisplayDate('5/6/2026'), '2026-06-05');
    assert.equal(validator.parseDisplayDate('2026-06-15'), '2026-06-15');
    assert.equal(validator.parseDisplayDate('31/02/2026'), '');
    assert.equal(validator.parseDisplayDate('2026-02-30'), '');
    assert.equal(validator.parseDisplayDate('invalid'), '');
    assert.equal(validator.parseDisplayDate(''), '');
});

test('date-range-picker builds 42-cell month grid and quick presets', () => {
    const cells = picker.buildMonthCells(2026, 5, '2026-06-10', '2026-06-13', '2026-06-01');
    assert.equal(cells.length, 42);
    assert.equal(cells.find(c => c.iso === '2026-06-10').isStart, true);
    assert.equal(cells.find(c => c.iso === '2026-06-11').isInRange, true);
    assert.equal(cells.find(c => c.iso === '2026-06-13').isEnd, true);

    const p4 = picker.applyCalendarPreset('4n', '2026-06-10');
    assert.equal(p4.departDate, '2026-06-10');
    assert.equal(p4.returnDate, '2026-06-14');

    const html = picker.renderCalendarPopover(
        { isOpen: true, picking: 'depart', viewYear: 2026, viewMonth: 5 },
        '2026-06-10',
        '2026-06-13'
    );
    assert.ok(html.includes('id="btn-cal-close"'));
    assert.ok(html.includes('data-cal-date="2026-06-10"'));
});

test('city-catalog searches accented, unaccented, IATA, country, and suggests multimodal/rail/road transport when hasAirport is false', () => {
    // Accented, unaccented, IATA, country, and empty/null edge cases
    assert.equal(catalog.searchCities('').length, catalog.CITY_CATALOG.length);
    assert.equal(catalog.searchCities(null).length, catalog.CITY_CATALOG.length);
    assert.equal(catalog.searchCities('sgn')[0].iata, 'SGN');
    assert.equal(catalog.searchCities('PVG')[0].vi, 'Thượng Hải');
    assert.equal(catalog.searchCities('Thượng Hải')[0].iata, 'PVG');
    assert.equal(catalog.searchCities('thuong hai')[0].iata, 'PVG');
    assert.equal(catalog.searchCities('da nang')[0].iata, 'DAD');
    assert.equal(catalog.searchCities('Đà Nẵng')[0].iata, 'DAD');
    assert.ok(catalog.searchCities('nhat ban').some(c => c.iata === 'NRT'));
    assert.ok(catalog.searchCities('Japan').some(c => c.iata === 'NRT'));
    assert.equal(catalog.searchCities('nonexistent-xyz').length, 0);

    // Canonicalization & null/empty fallback
    assert.equal(catalog.resolveValidCity('shanghai', 'Đà Nẵng', 'vi'), 'Thượng Hải');
    assert.equal(catalog.resolveValidCity('shanghai', 'Da Nang', 'en'), 'Shanghai');
    assert.equal(catalog.resolveValidCity('', 'Đà Nẵng', 'vi'), 'Đà Nẵng');
    assert.equal(catalog.resolveValidCity(undefined, 'Đà Nẵng', 'vi'), 'Đà Nẵng');
    assert.equal(catalog.resolveValidCity('!', 'Đà Nẵng', 'vi'), 'Đà Nẵng');
    assert.equal(catalog.resolveValidCity('Phố Cổ', 'Đà Nẵng', 'vi'), 'Phố Cổ');
    assert.equal(catalog.findCityEntry(''), null);
    assert.equal(catalog.findCityEntry(undefined), null);

    // hasAirport: false destinations (Sa Pa, Hạ Long, Ninh Bình, Hội An, Vũng Tàu)
    const sapa = catalog.findCityEntry('sa pa');
    assert.ok(sapa);
    assert.equal(sapa.hasAirport, false);
    assert.equal(sapa.nearestAirportIata, 'HAN');

    const vungTau = catalog.findCityEntry('Vũng Tàu');
    assert.ok(vungTau);
    assert.equal(vungTau.hasAirport, false);
    assert.equal(vungTau.nearestAirportIata, 'SGN');

    const directAir = catalog.suggestTransportForRoute('TP. Hồ Chí Minh', 'Đà Nẵng');
    assert.equal(directAir.hasDirectAirport, true);
    assert.equal(directAir.primaryMode, 'flight');
    assert.equal(directAir.nearestOriginIata, 'SGN');
    assert.equal(directAir.nearestDestIata, 'DAD');

    const toSapa = catalog.suggestTransportForRoute('Hà Nội', 'sa pa');
    assert.equal(toSapa.hasDirectAirport, false);
    assert.equal(toSapa.primaryMode, 'train');
    assert.equal(toSapa.nearestDestIata, 'HAN');
    assert.match(toSapa.noteVi, /HAN/);
    assert.match(toSapa.noteEn, /HAN/);

    const toVungTau = catalog.suggestTransportForRoute('TP. Hồ Chí Minh', 'vung tau');
    assert.equal(toVungTau.hasDirectAirport, false);
    assert.equal(toVungTau.primaryMode, 'road');
    assert.equal(toVungTau.nearestDestIata, 'SGN');

    const fromHoiAn = catalog.suggestTransportForRoute('hoi an', 'Hà Nội');
    assert.equal(fromHoiAn.hasDirectAirport, false);
    assert.equal(fromHoiAn.primaryMode, 'train');
    assert.equal(fromHoiAn.nearestOriginIata, 'DAD');
});

test('buildDemoHotels ranks hotels matching Trip.com preferences & room count', () => {
    const { buildDemoHotels } = require('../../server/demo-hotels');
    const hotels = buildDemoHotels({
        destination: 'Đà Nẵng',
        departDate: '2026-06-10',
        returnDate: '2026-06-13',
        hotelStars: '5★',
        hotelPropertyType: 'resort',
        hotelMinRating: '9.0',
        hotelRooms: 2,
        hotelPerks: ['bidet', 'pool', 'near_beach'],
        lang: 'vi'
    }, 3, 1);

    assert.equal(hotels.length >= 10, true);
    assert.equal(hotels[0].selected, true);
    assert.equal(hotels[0].stars, '5★');
    assert.equal(hotels[0].totalEstimatedVnd, hotels[0].estimatedNightlyVnd * 3 * 2);
});

test('createDefaultTripRequest has empty origin/destination, no notebookNotes and neutral empty default filters', () => {
    const req = validator.createDefaultTripRequest('vi');
    assert.equal(req.origin, '');
    assert.equal(req.destination, '');
    assert.equal('notebookNotes' in req, false);
    assert.equal(req.flightCabin, '');
    assert.equal(req.flightTime, '');
    assert.equal(req.directOnly, false);
    assert.equal(req.hotelStars, '');
    assert.equal(req.hotelPropertyType, '');
    assert.equal(req.hotelMinRating, '');
    assert.equal(req.hotelBedType, '');
    assert.deepEqual(req.hotelPerks, []);
});
