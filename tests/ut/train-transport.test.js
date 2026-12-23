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
    new Function('exports', 'require', 'module', out.outputFiles[0].text)(mod.exports, require, mod);
    return mod.exports;
}

test('rail connectivity detects VN North-South, intl HSR corridors, and island multimodal fallback', () => {
    const rail = loadTs('src/features/transport/domain/rail-network.data.ts');

    const vnConn = rail.checkRailRouteConnectivity('TP. Hồ Chí Minh', 'Đà Nẵng', 'vi');
    assert.equal(vnConn.hasDirectRail, true);
    assert.equal(vnConn.corridor, 'vn-north-south');
    assert.equal(vnConn.originStation.stationVi, 'Ga Sài Gòn');
    assert.equal(vnConn.destStation.stationVi, 'Ga Đà Nẵng');

    const jpConn = rail.checkRailRouteConnectivity('Tokyo', 'Osaka', 'en');
    assert.equal(jpConn.hasDirectRail, true);
    assert.equal(jpConn.hasHighSpeed, true);
    assert.equal(jpConn.corridor, 'jp-shinkansen');

    const pqcConn = rail.checkRailRouteConnectivity('TP. Hồ Chí Minh', 'Phú Quốc', 'vi');
    assert.equal(pqcConn.hasDirectRail, false);
    assert.match(pqcConn.fallbackCombinedPlan, /phà cao tốc|Ga Sài Gòn/i);
});

test('filterAndSortTrains filters regular vs high-speed, seat class, time window, and sorts fastest/cheapest', () => {
    const strategy = loadTs('src/features/transport/domain/train-transport.strategy.ts');
    const helper = loadTs('src/features/transport/ui/trains.helper.ts');

    const res = strategy.searchTrains({
        origin: 'TP. Hồ Chí Minh',
        destination: 'Đà Nẵng',
        departDate: '2027-02-06',
        returnDate: '2027-02-11',
        adults: 2,
        children: 0,
        lang: 'vi'
    });
    assert.ok(res.outbound.length >= 6);
    assert.ok(res.returnLeg.length >= 6);

    const hsrOnly = helper.filterAndSortTrains(res.outbound, {
        sort: 'best', trainType: 'high-speed', seatClass: 'all', timeWindow: 'all'
    });
    assert.ok(hsrOnly.length >= 2);
    assert.ok(hsrOnly.every(tr => tr.trainType === 'high-speed' && tr.maxSpeedKmh >= 300));

    const regularVip = helper.filterAndSortTrains(res.outbound, {
        sort: 'cheapest', trainType: 'regular', seatClass: 'berth_4_vip', timeWindow: 'night'
    });
    assert.ok(regularVip.length >= 2);
    assert.ok(regularVip.every(tr => tr.trainType === 'regular' && tr.seatClass === 'berth_4_vip'));
    for (let i = 1; i < regularVip.length; i++) {
        assert.ok(regularVip[i].estimatedPriceVnd >= regularVip[i - 1].estimatedPriceVnd);
    }

    const fastest = helper.filterAndSortTrains(res.outbound, {
        sort: 'fastest', trainType: 'all', seatClass: 'all', timeWindow: 'all'
    });
    assert.equal(fastest[0].trainType, 'high-speed');
    assert.ok(helper.parseDurationMinutes(fastest[0].duration) <= helper.parseDurationMinutes(fastest[fastest.length - 1].duration));
});

test('buildDetailedBudgetBreakdown computes mixed round-trip (outbound flight + return train)', () => {
    const factory = loadTs('src/features/itinerary/domain/plan.factory.ts');
    const validator = loadTs('src/features/trip-form/domain/trip-form.validator.ts');
    const budgetMod = loadTs('src/features/itinerary/domain/budget-detail.helper.ts');

    const req = {
        ...validator.createDefaultTripRequest('vi'),
        origin: 'TP. Hồ Chí Minh',
        destination: 'Đà Nẵng',
        adults: 2,
        children: 0
    };
    const plan = factory.createServerlessTripPlan(req, 'vi');
    assert.ok(plan.trains.length > 0 && plan.returnTrains.length > 0);

    // Select outbound flight + return train
    plan.flights[0].selected = true;
    plan.returnTrains[0].selected = true;
    const expectedSum = plan.flights[0].estimatedPriceVnd + plan.returnTrains[0].estimatedPriceVnd;

    const report = budgetMod.buildDetailedBudgetBreakdown(plan, [], 'group', 'vi');
    const mainTransportSec = report.sections.find(s => s.id === 'flights');
    assert.ok(mainTransportSec);
    assert.equal(mainTransportSec.subtotalVnd, expectedSum);
    assert.equal(report.totalVnd, expectedSum);
    assert.match(mainTransportSec.lines[0].label, /✈️/);
    assert.match(mainTransportSec.lines[1].label, /🚆/);
});

test('NotebookLM validator and prompts support bilingual regular & high-speed trains JSON', () => {
    const valMod = loadTs('src/features/notebook-bridge/domain/notebook-json.validator.ts');
    const promptMod = loadTs('src/features/notebook-bridge/domain/notebook-prompt.helper.ts');

    const sampleJson = JSON.stringify({
        trains: [
            {
                id: 'nb-tr-1',
                mode: 'train',
                leg: 'outbound',
                trainType: 'high-speed',
                trainCode: 'G12',
                airline: 'China Railway High-Speed',
                departureStation: 'Ga Thượng Hải Hồng Kiều',
                arrivalStation: 'Ga Bắc Kinh Nam',
                stationLat: 39.8651,
                stationLng: 116.3789,
                seatClass: 'business_hsr',
                maxSpeedKmh: 350,
                departureTime: '08:00',
                arrivalTime: '12:28',
                duration: '4g 28p',
                estimatedPriceVnd: 3250000,
                verifiedSource: 'Trip.com & 12306'
            },
            {
                id: 'nb-tr-2',
                mode: 'train',
                leg: 'return',
                trainType: 'regular',
                trainCode: 'SE4',
                airline: 'Đường sắt Việt Nam (VNR)',
                departureStation: 'Ga Đà Nẵng',
                arrivalStation: 'Ga Sài Gòn',
                stationLat: 10.7826,
                stationLng: 106.6774,
                seatClass: 'berth_4_vip',
                maxSpeedKmh: 90,
                departureTime: '21:15',
                arrivalTime: '13:45',
                duration: '16g 30p',
                estimatedPriceVnd: 1180000
            }
        ]
    });

    const report = valMod.validateAndSanitizeNotebookJson(sampleJson, 'flights');
    assert.equal(report.isValid, true);
    assert.equal(report.counts.trains, 1);
    assert.equal(report.counts.returnTrains, 1);
    assert.equal(report.bundle.trains[0].mode, 'train');
    assert.equal(report.bundle.trains[0].trainType, 'high-speed');
    assert.equal(report.bundle.trains[0].maxSpeedKmh, 350);
    assert.equal(report.bundle.trains[0].stationLat, 39.8651);
    assert.equal(report.bundle.returnTrains[0].trainCode, 'SE4');

    const ctx = {
        origin: 'TP. Hồ Chí Minh',
        destination: 'Đà Nẵng',
        departDate: '2027-02-06',
        returnDate: '2027-02-11',
        days: 6,
        adults: 2,
        children: 0,
        scope: 'flights',
        detailLevel: 'full',
        lang: 'vi'
    };
    const p1 = promptMod.buildResearchPrompt(ctx);
    const p2 = promptMod.buildBilingualJsonPrompt(ctx);
    assert.match(p1, /Tàu thường|Tàu cao tốc/);
    assert.match(p1, /trainCode/);
    assert.match(p2, /"trains"/);
    assert.match(p2, /maxSpeedKmh/);
});
