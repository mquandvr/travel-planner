'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
let i18nMod;
let flRenderer;
let flStrategy;
let trRenderer;
let trStrategy;
let railNet;
let registry;

test.before(async () => {
    i18nMod = await loadTsModule(path.join(ROOT, 'src/core/i18n/index.ts'));
    flRenderer = await loadTsModule(path.join(ROOT, 'src/features/transport/domain/flight-transport.renderer.ts'));
    flStrategy = await loadTsModule(path.join(ROOT, 'src/features/transport/domain/flight-transport.strategy.ts'));
    trRenderer = await loadTsModule(path.join(ROOT, 'src/features/transport/domain/train-transport.renderer.ts'));
    trStrategy = await loadTsModule(path.join(ROOT, 'src/features/transport/domain/train-transport.strategy.ts'));
    railNet = await loadTsModule(path.join(ROOT, 'src/features/transport/domain/rail-network.data.ts'));
    registry = await loadTsModule(path.join(ROOT, 'src/features/transport/domain/transport-registry.ts'));
});

test.afterEach(() => {
    i18nMod.setLanguage('vi');
});

test('flight-transport.renderer & flight-transport.strategy & bus strategy cover 100% branches', () => {
    assert.equal(flRenderer.airlineMonogram('Vietnam Airlines'), 'VN');
    assert.equal(flRenderer.airlineMonogram('Sky Wings'), 'SW');
    assert.equal(flRenderer.airlineMonogram('Solo'), 'SO');
    assert.equal(flRenderer.airlineMonogram(''), 'FL');

    const baseCtx = {
        plan: {}, priceMode: 'group', expandedId: null, isSelected: false, displayPriceVnd: 1500000,
        legDateLabel: '', legOrigLabel: 'HAN', legDestLabel: 'DAD', legUnitKey: 'flight.oneWayLeg',
        googleUrl: 'https://g.test', tripComUrl: 'https://t.test'
    };
    const fBase = {
        id: 'f1', airline: 'Vietnam Airlines', departureTime: '08:00', arrivalTime: '09:30',
        duration: '1h 30m', route: 'HAN -> DAD', stops: 'Bay thẳng', cabin: 'Economy', estimatedPriceVnd: 1500000, selected: false
    };
    const collapsed = flRenderer.renderFlightCard(fBase, 'outbound', baseCtx);
    assert.ok(collapsed.includes('data-flight-id="f1"') && !collapsed.includes('tp-gf-row-detail'));
    const expanded = flRenderer.renderFlightCard(
        { ...fBase, badge: 'Best', verifiedSource: 'NB', originAirport: 'Noi Bai', destinationAirport: 'Da Nang', reason: '23kg', aircraft: 'A321', flightNumber: 'VN1' },
        'return',
        { ...baseCtx, expandedId: 'f1', isSelected: true, legDateLabel: '10/06/2026' }
    );
    assert.ok(expanded.includes('is-selected') && expanded.includes('is-expanded') && expanded.includes('Noi Bai') && expanded.includes('23kg'));
    const expandedMin = flRenderer.renderFlightCard(fBase, 'outbound', { ...baseCtx, expandedId: 'f1' });
    assert.ok(expandedMin.includes('HAN') && !expandedMin.includes('tp-gf-leg-note'));

    // searchFlights: invalid date, weekday/weekend/peak, international, domestic, directOnly, cabins, VI & EN, default origin/dest
    const resIntlEn = flStrategy.flightTransportStrategy.search({
        origin: '', destination: '', departDate: 'bad-date', returnDate: '', adults: 0, children: 0,
        cabin: 'Business', directOnly: true, lang: 'en'
    });
    assert.ok(resIntlEn.outbound.length > 0);
    const resPrem = flStrategy.flightTransportStrategy.search({
        origin: 'UnknownOrigin', destination: 'Tokyo', departDate: '2026-06-05', returnDate: '2026-06-10',
        adults: 2, children: 1, cabin: 'Premium Economy', lang: 'vi'
    });
    assert.ok(resPrem.outbound.every(f => f.cabin === 'Premium Economy'));
    const resTue = flStrategy.flightTransportStrategy.search({
        origin: 'Hà Nội', destination: 'Đà Nẵng', departDate: '2026-04-07', returnDate: '2026-04-09',
        adults: 1, children: 0, lang: 'vi'
    });
    assert.ok(resTue.outbound.length > 10);

    // getFiltersConfig + formatSummary + busTransportStrategy + TransportRegistry
    const cfg = flStrategy.flightTransportStrategy.getFiltersConfig([fBase, { ...fBase, stops: '' }]);
    assert.equal(cfg.fields[0].options[1].count, 1);
    assert.equal(flStrategy.flightTransportStrategy.formatSummary({ outbound: null, returnLeg: null }, 'vi'), 'Chưa chọn chuyến bay');
    assert.equal(flStrategy.flightTransportStrategy.formatSummary({ outbound: null, returnLeg: null }, 'en'), 'No flight selected');
    assert.ok(flStrategy.flightTransportStrategy.formatSummary({ outbound: fBase, returnLeg: fBase }, 'vi').includes('Vietnam Airlines'));

    const bus = flStrategy.busTransportStrategy;
    assert.deepEqual(bus.getFiltersConfig([], {}), { sortOptions: [], fields: [] });
    assert.deepEqual(bus.search({ origin: 'A', destination: 'B', departDate: '', returnDate: '', adults: 1, children: 0, lang: 'vi' }), { outbound: [], returnLeg: [] });
    assert.equal(bus.renderCard(fBase, 'outbound', baseCtx), '');
    assert.equal(bus.formatSummary({ outbound: null, returnLeg: null }, 'vi'), 'Sắp ra mắt');
    assert.equal(bus.formatSummary({ outbound: null, returnLeg: null }, 'en'), 'Coming soon');
    assert.equal(registry.TransportRegistry.getDefault().id, 'flight');
    flStrategy.ensureDefaultTransportsRegistered();
});

test('rail-network.data, train-transport.renderer, and train-transport.strategy cover all corridors, seat classes, and fallback hints', () => {
    // Rail connectivity: VN, CN, JP, KR, TH (no HSR), no-rail hint on dest & origin (VI & EN), generic fallback (VI & EN), unknown city
    assert.equal(railNet.checkRailRouteConnectivity('Hà Nội', 'Đà Nẵng').hasHighSpeed, true);
    assert.equal(railNet.checkRailRouteConnectivity('Bangkok', 'Chiang Mai', 'en').hasHighSpeed, false);
    assert.equal(railNet.checkRailRouteConnectivity('Hà Nội', 'Phú Quốc', 'vi').hasDirectRail, false);
    assert.equal(railNet.checkRailRouteConnectivity('Phú Quốc', 'Hà Nội', 'en').hasDirectRail, false);
    assert.equal(railNet.checkRailRouteConnectivity('Hà Nội', 'Tokyo', 'vi').hasDirectRail, false);
    assert.equal(railNet.checkRailRouteConnectivity('Hà Nội', 'Tokyo', 'en').hasDirectRail, false);
    assert.equal(railNet.checkRailRouteConnectivity('UnknownA', 'UnknownB', 'en').distanceKm, 850);

    // train-transport.strategy: CN, JP, KR, VN, TH (regular-only), no-rail, VI & EN, default lang & adults
    assert.ok(trStrategy.searchTrains({ origin: 'Shanghai', destination: 'Beijing', departDate: '2026-06-01', returnDate: '2026-06-05', adults: 0, children: 0, lang: 'en' }).outbound.length > 0);
    assert.ok(trStrategy.searchTrains({ origin: 'Tokyo', destination: 'Osaka', departDate: '2026-06-01', returnDate: '2026-06-05', adults: 2, children: 0, lang: 'vi' }).outbound.length > 0);
    assert.ok(trStrategy.searchTrains({ origin: 'Seoul', destination: 'Busan', departDate: '2026-06-01', returnDate: '2026-06-05', adults: 2, children: 0, lang: 'en' }).outbound.length > 0);
    assert.ok(trStrategy.searchTrains({ origin: 'Bangkok', destination: 'Chiang Mai', departDate: '2026-06-01', returnDate: '2026-06-05', adults: 2, children: 0 }).outbound.every(t => t.trainType === 'regular'));
    assert.equal(trStrategy.searchTrains({ origin: 'Hà Nội', destination: 'Phú Quốc', departDate: '2026-06-01', returnDate: '2026-06-05', adults: 2, children: 0, lang: 'vi' }).outbound.length, 0);
    const vnTrains = trStrategy.searchTrains({ origin: 'Hà Nội', destination: 'Đà Nẵng', departDate: '2026-06-01', returnDate: '2026-06-05', adults: 2, children: 0, lang: 'vi' });
    assert.ok(trStrategy.trainTransportStrategy.getFiltersConfig(vnTrains.outbound, {}).fields[0].options[1].count > 0);
    assert.equal(trStrategy.trainTransportStrategy.formatSummary({ outbound: null, returnLeg: null }, 'vi'), 'Chưa chọn tàu hỏa');
    assert.equal(trStrategy.trainTransportStrategy.formatSummary({ outbound: null, returnLeg: null }, 'en'), 'No train selected');
    assert.ok(trStrategy.trainTransportStrategy.formatSummary({ outbound: vnTrains.outbound[0], returnLeg: { ...vnTrains.returnLeg[0], trainCode: undefined } }, 'vi').includes('🚆'));

    // train-transport.renderer: all seat classes, buildTrainBookingUrl (explicit, VNR, international), renderTrainCard HSR/regular/expanded/collapsed/VI/EN
    for (const sc of ['soft_seat', 'berth_6', 'berth_4_vip', 'business_hsr', 'custom_seat', undefined]) {
        assert.ok(trRenderer.formatTrainSeatClassLabel(sc).length > 0);
    }
    assert.equal(trRenderer.buildTrainBookingUrl({ bookingUrl: 'https://dsvn.vn/ok' }, '2026-06-01'), 'https://dsvn.vn/ok');
    assert.equal(trRenderer.buildTrainBookingUrl({ airline: 'VNR' }, '2026-06-01'), 'https://dsvn.vn/');
    assert.ok(trRenderer.buildTrainBookingUrl({ airline: 'JR', departureStation: 'Tokyo', arrivalStation: 'Osaka' }, '2026-06-01').includes('trip.com/trains'));
    assert.ok(trRenderer.buildTrainBookingUrl({}, '').includes('trip.com/trains'));

    const ctx = {
        plan: {}, priceMode: 'group', expandedId: null, isSelected: false, displayPriceVnd: 900000,
        legDateLabel: '', legOrigLabel: 'Ga HN', legDestLabel: 'Ga DN', legUnitKey: 'flight.oneWayLeg',
        googleUrl: 'https://g.test', tripComUrl: 'https://t.test'
    };
    const minTrain = { id: 'tr1', airline: 'VNR', departureTime: '06:00', arrivalTime: '20:00', duration: '14h', route: 'HN->DN', stops: 'Direct', cabin: 'soft_seat', estimatedPriceVnd: 900000, selected: false };
    assert.ok(trRenderer.renderTrainCard(minTrain, 'outbound', ctx).includes('is-regular'));
    i18nMod.setLanguage('en');
    const hsrExpanded = trRenderer.renderTrainCard(
        { ...minTrain, id: 'tr2', trainType: 'high-speed', trainCode: 'G12', departureStation: 'SHA', arrivalStation: 'PEK', maxSpeedKmh: 350, amenities: ['WiFi'], reason: 'Fast', verifiedSource: 'CR' },
        'return',
        { ...ctx, expandedId: 'tr2', isSelected: true, isMapFocused: true, legDateLabel: '2026-06-05' }
    );
    assert.ok(hsrExpanded.includes('is-hsr') && hsrExpanded.includes('is-map-focused') && hsrExpanded.includes('Check train tickets'));
    const hsrMinExpanded = trRenderer.renderTrainCard(
        { ...minTrain, id: 'tr3', trainType: 'high-speed' },
        'outbound',
        { ...ctx, expandedId: 'tr3' }
    );
    assert.ok(hsrMinExpanded.includes('300–350 km/h'));
});
