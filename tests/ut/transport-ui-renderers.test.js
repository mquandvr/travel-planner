'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
let i18nMod;
let flHelper;
let flToolbar;
let flRenderer;
let trSection;
let trHelper;

test.before(async () => {
    i18nMod = await loadTsModule(path.join(ROOT, 'src/core/i18n/index.ts'));
    flHelper = await loadTsModule(path.join(ROOT, 'src/features/transport/ui/flights.helper.ts'));
    flToolbar = await loadTsModule(path.join(ROOT, 'src/features/transport/ui/flights-toolbar.renderer.ts'));
    flRenderer = await loadTsModule(path.join(ROOT, 'src/features/transport/ui/flights.renderer.ts'));
    trSection = await loadTsModule(path.join(ROOT, 'src/features/transport/ui/train-section.renderer.ts'));
    trHelper = await loadTsModule(path.join(ROOT, 'src/features/transport/ui/trains.helper.ts'));
});

test.afterEach(() => {
    i18nMod.setLanguage('vi');
});

function makeFlight(id, extra = {}) {
    return {
        id, leg: 'outbound', airline: 'Vietnam Airlines', airlineCode: 'VN', flightNumber: 'VN101',
        route: 'HAN -> DAD', departureTime: '08:00', arrivalTime: '09:30', duration: '1h 30m',
        stops: 'Bay thẳng', cabin: 'Economy', estimatedPriceVnd: 1500000, badge: '', reason: '23kg checked', selected: false, ...extra
    };
}

function makeTrain(id, extra = {}) {
    return {
        id, mode: 'train', leg: 'outbound', airline: 'VNR', trainCode: 'SE1', trainType: 'regular',
        departureStation: 'Ga Hà Nội', arrivalStation: 'Ga Đà Nẵng', departureStationLat: 21.0243, departureStationLng: 105.8412,
        stationLat: 16.0715, stationLng: 108.2121, departureTime: '08:00', arrivalTime: '22:00', duration: '14g 0p',
        route: 'HN -> DN', stops: 'Chạy thẳng', cabin: 'soft_seat', seatClass: 'soft_seat', estimatedPriceVnd: 900000, selected: false, ...extra
    };
}

test('flights.helper and trains.helper cover all classifiers, URL builders, filters, sorters, and map data', () => {
    assert.deepEqual(flHelper.resolveCodes('Thượng Hải'), { iata: 'PVG', trip: 'sha' });
    assert.deepEqual(flHelper.resolveCodes('Đà Nẵng'), { iata: 'DAD', trip: 'dad' });
    assert.deepEqual(flHelper.resolveCodes('ZZ'), { iata: 'ZZX', trip: 'zzx' });
    assert.deepEqual(flHelper.resolveCodes(''), { iata: 'XXX', trip: 'xxx' });

    assert.equal(flHelper.classifyStops('Direct'), 'direct');
    assert.equal(flHelper.classifyStops('1 stop'), '1stop');
    assert.equal(flHelper.classifyStops(''), '1stop');

    assert.equal(flHelper.classifyTimeWindow('03:00'), 'early');
    assert.equal(flHelper.classifyTimeWindow('08:00'), 'morning');
    assert.equal(flHelper.classifyTimeWindow('14:00'), 'afternoon');
    assert.equal(flHelper.classifyTimeWindow('20:00'), 'evening');
    assert.equal(flHelper.classifyTimeWindow(''), 'afternoon');

    assert.equal(flHelper.hasCheckedBaggage('23kg ký gửi'), true);
    assert.equal(flHelper.hasCheckedBaggage('7kg carry-on'), false);
    assert.equal(flHelper.hasCheckedBaggage(''), false);

    const plan = { request: { origin: 'Hà Nội', destination: 'Đà Nẵng', departDate: '2026-06-01', returnDate: '2026-06-05', adults: 2, children: 0 } };
    assert.ok(flHelper.buildLiveTripComUrl(plan, makeFlight('f1', { cabin: 'Business', airlineCode: '' })).includes('class=c'));
    assert.ok(flHelper.buildLiveTripComUrl({ request: { origin: 'Hà Nội', destination: 'Đà Nẵng', departDate: '', returnDate: '', adults: 0, children: 0 } }, makeFlight('f2', { cabin: 'Premium Economy', stops: '1 stop' })).includes('class=w'));
    i18nMod.setLanguage('en');
    assert.ok(flHelper.buildLiveTripComUrl(plan, makeFlight('f3')).includes('locale=en-XX'));
    const gfBiz = flHelper.buildLiveGoogleFlightsUrl(plan, makeFlight('f4', { cabin: 'Business' }));
    assert.ok(gfBiz.startsWith('https://www.google.com/travel/flights?tfs=') && gfBiz.includes('&tfu=EgYIABAAGAA&curr=VND&hl=en'));
    const gfOw = flHelper.buildLiveGoogleFlightsUrl({ request: { origin: 'HAN', destination: 'DAD', departDate: '', returnDate: '' } }, makeFlight('f5', { airline: '', airlineCode: '', flightNumber: '', stops: '1 stop', cabin: 'Economy' }));
    assert.ok(gfOw.startsWith('https://www.google.com/travel/flights?tfs=') && gfOw.includes('&tfu=EgYIABAAGAA&curr=VND'));
    assert.equal(flHelper.formatLegDate(''), '');
    assert.equal(flHelper.formatLegDate('not-iso'), 'not-iso');
    assert.ok(flHelper.formatLegDate('2026-06-01').includes('2026'));
    i18nMod.setLanguage('vi');
    assert.ok(flHelper.formatLegDate('2026-06-01').includes('2026'));

    const fls = [
        makeFlight('a', { estimatedPriceVnd: 2000000, departureTime: '08:00', stops: 'Bay thẳng', cabin: 'Economy', reason: '23kg' }),
        makeFlight('b', { airline: 'VietJet Air', estimatedPriceVnd: 1000000, departureTime: '20:00', stops: '1 stop', cabin: 'Business', reason: '7kg' })
    ];
    assert.equal(flHelper.filterAndSortFlights(fls, { sort: 'cheapest', stops: 'all', timeWindow: 'all' })[0].id, 'b');
    assert.equal(flHelper.filterAndSortFlights(fls, { sort: 'best', stops: 'direct', airline: 'Vietnam Airlines', timeWindow: 'morning', cabin: 'Economy', hasCheckedBag: true }).length, 1);
    assert.equal(flHelper.filterAndSortFlights(fls, { sort: 'best', stops: 'all', airlines: ['VietJet Air'], timeWindow: 'evening', cabin: 'Business', hasCheckedBag: true }).length, 0);
    assert.equal(flHelper.filterAndSortFlights(undefined, { sort: 'best', stops: 'all', timeWindow: 'all' }).length, 0);

    // trains.helper
    assert.equal(trHelper.classifyTrainTimeWindow('08:00'), 'morning');
    assert.equal(trHelper.classifyTrainTimeWindow('14:00'), 'afternoon');
    assert.equal(trHelper.classifyTrainTimeWindow('21:00'), 'night');
    assert.equal(trHelper.classifyTrainTimeWindow(''), 'afternoon');
    assert.equal(trHelper.parseDurationMinutes('2h 30m'), 150);
    assert.equal(trHelper.parseDurationMinutes(''), 9999);
    assert.equal(trHelper.normalizeTrainSeatClass('business_hsr'), 'business_hsr');
    assert.equal(trHelper.normalizeTrainSeatClass('khoang 4'), 'berth_4_vip');
    assert.equal(trHelper.normalizeTrainSeatClass('6-berth'), 'berth_6');
    assert.equal(trHelper.normalizeTrainSeatClass(''), 'soft_seat');

    const trs = [
        makeTrain('t1', { trainType: 'regular', seatClass: 'soft_seat', departureTime: '08:00', duration: '14g', estimatedPriceVnd: 800000 }),
        makeTrain('t2', { trainType: 'high-speed', seatClass: 'business_hsr', departureTime: '14:00', duration: '4g', estimatedPriceVnd: 1800000 })
    ];
    assert.equal(trHelper.filterAndSortTrains(trs, { sort: 'best', trainType: 'all', seatClass: 'all', timeWindow: 'all' })[0].id, 't2');
    assert.equal(trHelper.filterAndSortTrains(trs, { sort: 'fastest', trainType: 'all', seatClass: 'all', timeWindow: 'all' })[0].id, 't2');
    assert.equal(trHelper.filterAndSortTrains(trs, { sort: 'cheapest', trainType: 'all', seatClass: 'all', timeWindow: 'all' })[0].id, 't1');
    assert.equal(trHelper.filterAndSortTrains(trs, { sort: 'best', trainType: 'high-speed', seatClass: 'business_hsr', timeWindow: 'afternoon' }).length, 1);
    assert.equal(trHelper.filterAndSortTrains(trs, { sort: 'best', trainType: 'regular', seatClass: 'berth_6', timeWindow: 'night' }).length, 0);
    assert.equal(trHelper.filterAndSortTrains(undefined, trHelper.DEFAULT_TRAIN_FILTER).length, 0);

    const selPlan = { request: plan.request, flights: [makeFlight('f1', { selected: true })], returnFlights: [], trains: [], returnTrains: [makeTrain('rt1', { selected: true })] };
    assert.equal(trHelper.getSelectedLegTransport(selPlan, 'outbound').id, 'f1');
    assert.equal(trHelper.getSelectedLegTransport(selPlan, 'return').id, 'rt1');
    assert.equal(trHelper.getSelectedLegTransport({ request: plan.request }, 'outbound'), null);
    assert.equal(trHelper.getSelectedLegTransport({ request: plan.request }, 'return'), null);
    assert.ok(trHelper.formatTransportShortLabel(makeTrain('t1')).includes('🚆'));
    assert.ok(trHelper.formatTransportShortLabel(makeTrain('t1', { trainCode: '', flightNumber: '' })).includes('VNR'));
    assert.ok(trHelper.formatTransportShortLabel(makeFlight('f1')).includes('✈️'));

    // ensurePlanTrains: already present, generated, no-rail unchanged
    assert.equal(trHelper.ensurePlanTrains({ request: plan.request, trains: trs }, 'vi').trains.length, 2);
    assert.ok(trHelper.ensurePlanTrains({ request: plan.request, trains: [] }, 'vi').trains.length > 0);
    assert.equal(trHelper.ensurePlanTrains({ request: { ...plan.request, destination: 'Phú Quốc' }, trains: [] }, 'vi').trains.length, 0);

    // buildTrainStationMapData: neither, dep-only, arr-only, both
    assert.equal(trHelper.buildTrainStationMapData(makeTrain('t0', { departureStationLat: undefined, stationLat: undefined }), selPlan), null);
    assert.equal(trHelper.buildTrainStationMapData(makeTrain('t1', { stationLat: undefined, departureStation: '', trainCode: '' }), selPlan).routes.length, 0);
    assert.equal(trHelper.buildTrainStationMapData(makeTrain('t2', { departureStationLat: undefined, arrivalStation: '', trainCode: '' }), selPlan).places.length, 1);
    assert.equal(trHelper.buildTrainStationMapData(makeTrain('t3'), selPlan).routes.length, 1);
});

test('flights-toolbar.renderer, flights.renderer, and train-section.renderer cover all modes, legs, filters, paging, and empty states', () => {
    const tenFlights = Array.from({ length: 10 }, (_, i) => makeFlight(`f${i}`, {
        selected: i === 0, estimatedPriceVnd: 1000000 + i * 100000,
        departureTime: ['04:00', '08:00', '14:00', '20:00'][i % 4],
        stops: i % 2 === 0 ? 'Bay thẳng' : '1 điểm dừng'
    }));
    const retFlights = [makeFlight('rf1', { leg: 'return', selected: true })];
    const trains = [
        makeTrain('tr1', { selected: true, trainType: 'high-speed', seatClass: 'business_hsr', departureTime: '08:00' }),
        makeTrain('tr2', { trainType: 'regular', seatClass: 'soft_seat', departureTime: '20:00', estimatedPriceVnd: 0 })
    ];
    const plan = {
        id: 'p1', headline: 'HN-DN',
        request: { origin: 'Hà Nội', destination: 'Đà Nẵng', departDate: '2026-06-01', returnDate: '2026-06-05', days: 5, adults: 2, children: 0, flightNotes: 'window' },
        flights: tenFlights, returnFlights: retFlights, trains, returnTrains: trains
    };

    // Flights outbound: paged (page 1 & page 2), loading, perPerson, active filters, both selected
    const h1 = flRenderer.renderFlightsSection(plan, {
        sort: 'cheapest', stops: 'all', timeWindow: 'all', airlines: ['Vietnam Airlines'], cabin: 'Economy', hasCheckedBag: true, flightNotes: 'aisle'
    }, { flightPage: 1, isFlightsLoading: true, priceMode: 'perPerson', activeLeg: 'outbound' });
    assert.ok(h1.includes('tp-ready-next-bar') && h1.includes('app-scraper-stage') && h1.includes('tp-flight-pager') && h1.includes('btn-flight-airlines-clear'));

    const h2 = flRenderer.renderFlightsSection(plan, {
        sort: 'best', stops: '1stop', timeWindow: 'morning', airline: 'NonExistent', cabin: 'Business'
    }, { flightPage: 2, activeLeg: 'return', priceMode: 'group' });
    assert.ok(h2.includes('btn-flight-reset-filter'));

    // One-way (no returnDate, no returnFlights, no returnTrains) + empty flights + perPerson/group
    const owPlan = { id: 'p2', headline: 'OW', request: { origin: 'Hà Nội', destination: 'Đà Nẵng', departDate: '2026-06-01', returnDate: '', days: 1, adults: 0, children: 0 }, flights: [] };
    assert.ok(flRenderer.renderFlightsSection(owPlan, { sort: 'best', stops: 'direct', timeWindow: 'early' }).includes('tp-empty-card'));
    assert.ok(flRenderer.renderFlightsSection(owPlan, { sort: 'best', stops: 'all', timeWindow: 'all' }, { priceMode: 'perPerson' }).includes('tp-gflights'));

    // Train mode: active corridor (VI + EN, outbound + return, focusedTrain map preview, loading, empty filter)
    const trOut = flRenderer.renderFlightsSection(plan, { sort: 'best', stops: 'all', timeWindow: 'all' }, {
        activeTransportMode: 'train', activeLeg: 'outbound', focusedTrainId: 'tr1', isFlightsLoading: true, priceMode: 'perPerson',
        trainFilter: { sort: 'fastest', trainType: 'high-speed', seatClass: 'business_hsr', timeWindow: 'morning' }
    });
    assert.ok(trOut.includes('tp-train-map-preview') && trOut.includes('el-train-route-map'));

    i18nMod.setLanguage('en');
    const trRetEmpty = flRenderer.renderFlightsSection(plan, { sort: 'best', stops: 'all', timeWindow: 'all' }, {
        activeTransportMode: 'train', activeLeg: 'return', priceMode: 'group',
        trainFilter: { sort: 'cheapest', trainType: 'regular', seatClass: 'berth_6', timeWindow: 'night' }
    });
    assert.ok(trRetEmpty.includes('btn-train-reset-filter'));

    // No-rail island corridor (Phú Quốc) with 0 trains
    const pqPlan = { ...plan, request: { ...plan.request, destination: 'Phú Quốc' }, trains: [], returnTrains: [] };
    const pqHtml = flRenderer.renderFlightsSection(pqPlan, { sort: 'best', stops: 'all', timeWindow: 'all' }, { activeTransportMode: 'train' });
    assert.ok(pqHtml.includes('tp-train-empty-corridor') && pqHtml.includes('data-transport-mode="flight"'));

    // Direct renderFlightLegTabs with unselected legs & renderTrainsPanel one-way
    const unselTabs = flToolbar.renderFlightLegTabs({
        plan, effectiveLeg: 'outbound', routeHeaderOrig: 'HAN', routeHeaderDest: 'DAD',
        chosenOutbound: null, chosenReturn: null, displayFlightPrice: v => v
    });
    assert.ok(unselTabs.includes('tp-gf-leg-tabs'));
    const owTrainHtml = trSection.renderTrainsPanel({
        plan: { ...plan, request: { ...plan.request, returnDate: '' } }, trains: [{ ...trains[1], departureStation: '', arrivalStation: '', trainCode: '', bookingUrl: '' }],
        state: { sort: 'best', trainType: 'all', seatClass: 'all', timeWindow: 'all' },
        activeLeg: 'outbound', hasReturnLeg: false, expandedId: null, focusedTrainId: 'tr2', isLoading: false, priceMode: 'group'
    });
    assert.ok(owTrainHtml.includes('tp-train-list'));
});
