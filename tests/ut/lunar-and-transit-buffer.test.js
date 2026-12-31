'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');

let lunarMod;
let transitMod;

test.before(async () => {
    lunarMod = await loadTsModule(path.join(ROOT, 'src/features/itinerary/domain/lunar-calendar.helper.ts'));
    transitMod = await loadTsModule(path.join(ROOT, 'src/features/itinerary/domain/transit-buffer.helper.ts'));
});

function makeTransitPlan(overrides = {}) {
    return {
        id: 'trip-tr-1',
        mode: 'demo',
        createdAt: '2026-12-31T00:00:00Z',
        request: { origin: 'SGN', destination: 'Thượng Hải', departDate: '2027-02-07', returnDate: '2027-02-13', days: 7, adults: 2, children: 0, lang: 'vi' },
        headline: 'Shanghai',
        summary: '',
        flights: overrides.flights ?? [],
        returnFlights: overrides.returnFlights ?? [],
        trains: overrides.trains ?? [],
        returnTrains: overrides.returnTrains ?? [],
        interCityLegs: overrides.interCityLegs ?? [],
        hotels: [],
        places: [],
        itinerary: [],
        budget: { currency: 'VND', totalVnd: 0, perPersonVnd: 0, items: [] },
        checklist: [],
        sources: [],
        notebookSummary: ''
    };
}

test('lunar-calendar.helper covers Tet 2027, 29/30 Eve, leap month, Golden Weeks, invalid dates & peak advisories', () => {
    const mung2 = lunarMod.solarToLunar('2027-02-07');
    assert.equal(mung2.labelVi, 'Mùng 2 Tết');
    assert.equal(mung2.labelEn, 'Lunar Day 2 (Tet)');
    assert.equal(mung2.isTetPeak, true);
    assert.equal(mung2.holidayTag, 'tet');

    const mung8 = lunarMod.solarToLunar('2027-02-13');
    assert.equal(mung8.labelVi, 'Mùng 8 Tết');
    assert.equal(mung8.labelEn, 'Lunar Day 8 (Tet)');

    const eve29 = lunarMod.solarToLunar('2027-02-05');
    assert.equal(eve29.labelVi, '29 Tết');
    assert.equal(eve29.labelEn, 'Lunar New Year Eve');
    assert.equal(eve29.isTetPeak, true);

    const eve30 = lunarMod.solarToLunar('2030-02-02');
    assert.equal(eve30.labelVi, 'Giao thừa (30 Tết)');
    assert.equal(eve30.labelEn, 'Lunar New Year Eve');

    const leap = lunarMod.solarToLunar('2025-07-26');
    assert.equal(leap.isLeapMonth, true);
    assert.ok(leap.labelVi.includes('nhuận'));
    assert.ok(leap.labelEn.includes('(Leap)'));

    const reg = lunarMod.solarToLunar('2027-03-20');
    assert.equal(reg.isTetPeak, false);
    assert.equal(reg.holidayTag, undefined);
    assert.ok(reg.labelVi.endsWith('ÂL'));
    assert.equal(lunarMod.solarToLunar('2027-05-01').holidayTag, 'golden_week_may');
    assert.equal(lunarMod.solarToLunar('2027-10-01').holidayTag, 'golden_week_oct');

    assert.equal(lunarMod.solarToLunar('bad-date'), null);
    assert.equal(lunarMod.solarToLunar('2023-01-15'), null);
    assert.equal(lunarMod.solarToLunar('2035-06-01'), null);
    assert.equal(lunarMod.formatLunarDayBadge('2027-02-07', 'vi'), 'Mùng 2 Tết');
    assert.equal(lunarMod.formatLunarDayBadge('2027-02-07', 'en'), 'Lunar Day 2 (Tet)');
    assert.equal(lunarMod.formatLunarDayBadge('invalid', 'vi'), '');

    assert.equal(lunarMod.detectHolidayPeakAdvisory('bad', 'bad', 'Shanghai', 'vi').isPeak, false);
    assert.equal(lunarMod.detectHolidayPeakAdvisory('2027-03-10', '2027-03-08', 'Shanghai', 'vi').isPeak, false);

    const tetCnVi = lunarMod.detectHolidayPeakAdvisory('2027-02-07', '2027-02-13', 'Thượng Hải', 'vi');
    assert.equal(tetCnVi.tag, 'tet');
    assert.equal(tetCnVi.badgeVi, 'Cao điểm Tết Nguyên Đán');
    assert.ok(tetCnVi.tipsVi[0].includes('15 ngày'));

    const tetCnEn = lunarMod.detectHolidayPeakAdvisory('2027-02-07', '2027-02-13', 'Shanghai', 'en');
    assert.equal(tetCnEn.badgeVi, 'Lunar New Year Peak');
    assert.ok(tetCnEn.tipsEn[0].includes('China HSR'));

    const tetNonCn = lunarMod.detectHolidayPeakAdvisory('2027-02-07', '2027-02-09', '', 'vi');
    assert.equal(tetNonCn.tag, 'tet');
    assert.ok(!tetNonCn.tipsVi[0].includes('tàu cao tốc'));

    const gwMay = lunarMod.detectHolidayPeakAdvisory('2027-05-01', '2027-05-03', 'Shanghai', 'vi');
    assert.equal(gwMay.tag, 'golden_week_may');
    assert.equal(gwMay.badgeEn, 'Labor Day Golden Week');

    const gwOct = lunarMod.detectHolidayPeakAdvisory('2027-10-02', '2027-10-05', 'Shanghai', 'en');
    assert.equal(gwOct.tag, 'golden_week_oct');
    assert.equal(gwOct.badgeEn, 'October Golden Week');
});

test('transit-buffer.helper covers HSR/flight buffers, day windows, Metro locker tips & smart route legs', () => {
    assert.equal(transitMod.isMetroFirstCity('Thượng Hải'), true);
    assert.equal(transitMod.isMetroFirstCity('Đà Nẵng'), false);
    assert.equal(transitMod.isMetroFirstCity(undefined), false);
    assert.equal(transitMod.parseHhMmToMin('07:15'), 435);
    assert.equal(transitMod.parseHhMmToMin('bad'), -1);

    assert.equal(transitMod.resolveArrivalBufferMin('train', true), 35);
    assert.equal(transitMod.resolveArrivalBufferMin('flight', true), 90);
    assert.equal(transitMod.resolveArrivalBufferMin('flight', false), 60);
    assert.equal(transitMod.resolveDepartureLeadMin('train', true), 60);
    assert.equal(transitMod.resolveDepartureLeadMin('flight', true), 180);
    assert.equal(transitMod.resolveDepartureLeadMin('flight', false), 120);

    const plan = makeTransitPlan({
        flights: [{ id: 'f1', arrivalTime: '11:00', selected: true }],
        returnFlights: [{ id: 'f2', departureTime: '10:00', selected: true }],
        interCityLegs: [{ id: 'ic-1', day: 2, securityBufferMin: 0 }]
    });
    const d0Normal = transitMod.resolveTransitDayWindow(plan, 0, 7, 'hotel', true);
    assert.equal(d0Normal.startMin, 12 * 60 + 30);
    assert.equal(d0Normal.isFlightDriven, true);

    const d0Airport = transitMod.resolveTransitDayWindow(plan, 0, 7, 'airport', true);
    assert.equal(d0Airport.startMin, 11 * 60);

    const d0Station = transitMod.resolveTransitDayWindow(plan, 0, 7, 'station', true);
    assert.equal(d0Station.startMin, 11 * 60);

    const earlyArrPlan = makeTransitPlan({ flights: [{ id: 'f-early', arrivalTime: '05:00', selected: true }] });
    assert.equal(transitMod.resolveTransitDayWindow(earlyArrPlan, 0, 4, 'hotel', false).isFlightDriven, false);

    const trainPlan = makeTransitPlan({
        trains: [{ id: 't1', mode: 'train', arrivalTime: '07:00', selected: true }],
        returnTrains: [{ id: 't2', mode: 'train', departureTime: '23:30', selected: true }]
    });
    const d0Train = transitMod.resolveTransitDayWindow(trainPlan, 0, 4, 'hotel', false);
    assert.equal(d0Train.startMin, 7 * 60 + 35);
    const dLastLate = transitMod.resolveTransitDayWindow(trainPlan, 3, 4, 'hotel', false);
    assert.equal(dLastLate.securityLeadMin, 60);

    const dLastEarly = transitMod.resolveTransitDayWindow(plan, 6, 7, 'hotel', true);
    assert.equal(dLastEarly.securityLeadMin, 180);
    assert.equal(dLastEarly.endMin, 7 * 60);
    assert.equal(dLastEarly.startMin, 6 * 60);

    const dHsr = transitMod.resolveTransitDayWindow(plan, 1, 7, 'play', true);
    assert.equal(dHsr.securityLeadMin, 60);

    assert.ok(transitMod.buildLuggageTransferNote('hsr_boarding', 'Shanghai', 'vi').includes('60'));
    assert.ok(transitMod.buildLuggageTransferNote('hsr_boarding', 'Shanghai', 'en').includes('60 min'));
    assert.ok(transitMod.buildLuggageTransferNote('early_arrival', 'Thượng Hải', 'vi').includes('小铁/丰巢'));
    assert.ok(transitMod.buildLuggageTransferNote('early_arrival', 'Shanghai', 'en').includes('小铁/丰巢'));
    assert.ok(transitMod.buildLuggageTransferNote('early_arrival', 'Đà Nẵng', 'vi').includes('14:00'));
    assert.ok(transitMod.buildLuggageTransferNote('early_arrival', 'Da Nang', 'en').includes('14:00'));
    assert.ok(transitMod.buildLuggageTransferNote('post_checkout', 'Shanghai', 'vi').includes('12:00'));
    assert.ok(transitMod.buildLuggageTransferNote('post_checkout', 'Shanghai', 'en').includes('12:00'));

    const pSh = { id: 'a', city: 'Shanghai' };
    const pSz = { id: 'b', city: 'Suzhou' };
    const pDn = { id: 'c', city: 'Da Nang' };
    const pDn2 = { id: 'd' };
    assert.equal(transitMod.estimateSmartRouteLeg(pSh, pSz, 95, 'Shanghai').mode, 'hsr');
    assert.equal(transitMod.estimateSmartRouteLeg(pSh, pSh, 0.8, 'Shanghai').mode, 'walk');
    assert.equal(transitMod.estimateSmartRouteLeg(pSh, pSh, 4, 'Shanghai').estimatedCostVnd, 19000);
    assert.equal(transitMod.estimateSmartRouteLeg(pSh, pSh, 12, 'Shanghai').estimatedCostVnd, 27000);
    assert.equal(transitMod.estimateSmartRouteLeg(pSh, pSh, 25, 'Shanghai').estimatedCostVnd, 35000);
    assert.equal(transitMod.estimateSmartRouteLeg(pDn, pDn2, 3, 'Da Nang').mode, 'bike');
    assert.equal(transitMod.estimateSmartRouteLeg(pDn, pDn2, 10, 'Da Nang').mode, 'taxi');
    assert.equal(transitMod.estimateSmartRouteLeg(pDn2, pDn2, 2).mode, 'bike');
});
