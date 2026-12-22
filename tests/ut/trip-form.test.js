'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const esbuild = require('esbuild');

function loadTs(relPath) {
    const abs = path.join(__dirname, '..', '..', relPath);
    const out = esbuild.buildSync({
        entryPoints: [abs],
        bundle: true,
        write: false,
        format: 'cjs',
        platform: 'node'
    });
    const mod = { exports: {} };
    const fn = new Function('exports', 'require', 'module', out.outputFiles[0].text);
    fn(mod.exports, require, mod);
    return mod.exports;
}

const validator = loadTs('src/features/trip-form/domain/trip-form.validator.ts');

test('calcDaysBetween & addDaysToIso stay symmetric', () => {
    assert.equal(validator.calcDaysBetween('2026-06-10', '2026-06-13'), 4);
    assert.equal(validator.calcDaysBetween('2026-06-10', '2026-06-10'), 1);
    assert.equal(validator.calcDaysBetween('2026-06-10', '2026-06-09'), 0);
    assert.equal(validator.addDaysToIso('2026-06-10', 3), '2026-06-13');
});

test('validateTripRequest catches missing fields and inverted dates', () => {
    const base = validator.createDefaultTripRequest('vi');
    assert.equal(base.origin, '');
    assert.equal(base.destination, '');
    assert.equal(validator.validateTripRequest(base).isValid, false);

    const validReq = { ...base, origin: 'TP. Hồ Chí Minh', destination: 'Đà Nẵng' };
    assert.equal(validator.validateTripRequest(validReq).isValid, true);

    const bad = { ...base, origin: '', destination: ' ', returnDate: '2020-01-01' };
    const res = validator.validateTripRequest(bad);
    assert.equal(res.isValid, false);
    assert.deepEqual(res.errors, ['form.errOrigin', 'form.errDestination', 'form.errDates']);
});

test('buildNotebookLmPrompt stays under NotebookLM chat limit and includes multi-source + JSON block', () => {
    const reqEn = {
        ...validator.createDefaultTripRequest('en'),
        origin: 'Hanoi',
        destination: 'Tokyo',
        departDate: '2026-10-01',
        returnDate: '2026-10-05',
        days: 5
    };
    const promptEn = validator.buildNotebookLmPrompt(reqEn);
    assert.ok(promptEn.length <= 1500, `Prompt too long for NotebookLM chat box: ${promptEn.length}`);
    assert.match(promptEn, /Flight API/);
    assert.match(promptEn, /Traveloka/);
    assert.match(promptEn, /Agoda/);
    assert.match(promptEn, /Trip\.com/);
    assert.match(promptEn, /```json/);
    assert.match(promptEn, /Hanoi -> Tokyo/);
    assert.match(promptEn, /5 days/);

    const promptVi = validator.buildNotebookLmPrompt({ ...reqEn, lang: 'vi' });
    assert.ok(promptVi.length <= 1500, `Vietnamese prompt too long: ${promptVi.length}`);
    assert.match(promptVi, /TIẾNG VIỆT/);
});

test('formatDisplayDate & parseDisplayDate handle dd/MM/yyyy cleanly', () => {
    assert.equal(validator.formatDisplayDate('2026-06-15'), '15/06/2026');
    assert.equal(validator.formatDisplayDate('2026-12-08'), '08/12/2026');
    assert.equal(validator.parseDisplayDate('15/06/2026'), '2026-06-15');
    assert.equal(validator.parseDisplayDate('5/6/2026'), '2026-06-05');
    assert.equal(validator.parseDisplayDate('2026-06-15'), '2026-06-15');
    assert.equal(validator.parseDisplayDate('31/02/2026'), '');
    assert.equal(validator.parseDisplayDate('invalid'), '');
});

test('date-range-picker builds 42-cell month grid and quick presets', () => {
    const picker = loadTs('src/features/trip-form/ui/date-range-picker.ts');
    const cells = picker.buildMonthCells(2026, 5, '2026-06-10', '2026-06-13', '2026-06-01');
    assert.equal(cells.length, 42);
    const startCell = cells.find(c => c.iso === '2026-06-10');
    const midCell = cells.find(c => c.iso === '2026-06-11');
    const endCell = cells.find(c => c.iso === '2026-06-13');
    assert.equal(startCell.isStart, true);
    assert.equal(midCell.isInRange, true);
    assert.equal(endCell.isEnd, true);

    const p4 = picker.applyCalendarPreset('4n', '2026-06-10');
    assert.equal(p4.departDate, '2026-06-10');
    assert.equal(p4.returnDate, '2026-06-14');

    const html = picker.renderCalendarPopover({ isOpen: true, picking: 'depart', viewYear: 2026, viewMonth: 5 }, '2026-06-10', '2026-06-13');
    assert.ok(html.includes('id="btn-cal-close"'));
    assert.ok(html.includes('data-cal-date="2026-06-10"'));
});

test('city-catalog searches accent-insensitively by name, IATA, or country and canonicalizes', () => {
    const catalog = loadTs('src/features/trip-form/domain/city-catalog.ts');
    const sgn = catalog.searchCities('sgn');
    assert.equal(sgn[0].iata, 'SGN');
    const pvg = catalog.searchCities('thuong hai');
    assert.equal(pvg[0].iata, 'PVG');
    const jp = catalog.searchCities('nhat ban');
    assert.ok(jp.some(c => c.iata === 'NRT'));
    assert.equal(catalog.resolveValidCity('shanghai', 'Đà Nẵng', 'vi'), 'Thượng Hải');
    assert.equal(catalog.resolveValidCity('shanghai', 'Da Nang', 'en'), 'Shanghai');
    assert.equal(catalog.resolveValidCity('', 'Đà Nẵng', 'vi'), 'Đà Nẵng');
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
