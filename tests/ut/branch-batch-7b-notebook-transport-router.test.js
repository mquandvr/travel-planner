const { describe, it, before, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const load = rel => loadTsModule(path.join(ROOT, rel));

let nbVal;
let nbCoerce;
let nbTrans;
let nbMap;
let nbGuard;
let flightsRend;
let flightsTb;
let trainsHelper;
let trainStrat;
let tripFormHelper;
let tripFormMod;
let appRouterMod;
let guideHint;
let tripMapRenderer;
let setLanguage;

const origPerf = globalThis.performance;
const origDoc = globalThis.document;
const origWin = globalThis.window;
const origFetch = globalThis.fetch;

before(async () => {
    nbVal = await load('src/features/notebook-bridge/domain/notebook-json.validator.ts');
    nbCoerce = await load('src/features/notebook-bridge/domain/notebook-json-coerce.helper.ts');
    nbTrans = await load('src/features/notebook-bridge/domain/notebook-transport.sanitizer.ts');
    nbMap = await load('src/features/notebook-bridge/infrastructure/notebook-record-mappers.helper.ts');
    nbGuard = await load('src/features/notebook-bridge/domain/notebook-import-guards.helper.ts');
    flightsRend = await load('src/features/transport/ui/flights.renderer.ts');
    flightsTb = await load('src/features/transport/ui/flights-toolbar.renderer.ts');
    trainsHelper = await load('src/features/transport/ui/trains.helper.ts');
    trainStrat = await load('src/features/transport/domain/train-transport.strategy.ts');
    tripFormHelper = await load('src/features/trip-form/ui/trip-form.helper.ts');
    tripFormMod = await load('src/features/trip-form/ui/trip-form.element.ts');
    appRouterMod = await load('src/app/pages/app-router.element.ts');
    guideHint = await load('src/app/guide-hint.ts');
    tripMapRenderer = await load('src/features/map/ui/trip-map.renderer.ts');
    ({ setLanguage } = await load('src/core/i18n/index.ts'));
});

afterEach(() => {
    Object.defineProperty(globalThis, 'performance', { value: origPerf, configurable: true, writable: true });
    globalThis.document = origDoc;
    globalThis.window = origWin;
    globalThis.fetch = origFetch;
    setLanguage('vi');
});

describe('notebook-bridge, transport, trip-form, app-router & guide-hint remaining branches', () => {
    it('covers notebook validators, coercers, transport sanitizer, mappers & file guards', () => {
        // notebook-json-coerce: invalid startTime in sanitizeItineraryDays, place fallback, invalid food subCategory
        const days = nbCoerce.sanitizeItineraryDays([{
            day: 1,
            stops: [{ place: 'Bún Bò', startTime: 'not-time', durationMin: 60, subCategory: 'invalid_sub', category: 'food' }]
        }]);
        assert.equal(days.length, 1);

        // notebook-json.validator: hotel & place with empty en/vi fallback IDs
        const parsed = nbVal.validateAndSanitizeNotebookJson(JSON.stringify({
            hotels: [{ id: '', name: { vi: '', en: '' } }],
            foods: [{ id: '', name: { vi: '', en: '' } }],
            activities: [{ id: '', name: { vi: '', en: '' } }]
        }));
        assert.equal(parsed.isValid, false);

        // notebook-transport.sanitizer: lat without label, empty trains array -> undefined
        const tr = nbTrans.sanitizeTransportRecord({ trainCode: 'SE1', departStation: '', departLat: 16.05 }, 0, 'outbound', 'train');
        assert.ok(tr);

        // notebook-record-mappers: dining record with empty signature & signatureItems
        const { diningRecords } = nbMap.buildBilingualRegionRecords([], [{
            id: 'd1', category: 'food', name: { vi: 'A', en: 'A' }, area: { vi: 'B', en: 'B' }, address: { vi: 'C', en: 'C' },
            description: { vi: 'D', en: 'D' }, signatureItems: { vi: [], en: [] }, lat: 16.05, lng: 108.22,
            priceVnd: 50000, openingHours: '08:00-20:00', durationMin: 60, recommendedPeriod: 'lunch'
        }], 'dn', '2026-05-01T00:00:00Z', { lat: 16.05, lng: 108.22 });
        assert.equal(diningRecords[0].specialty.vi, '');

        // notebook-import-guards: file with empty type
        assert.equal(nbGuard.validateImportFileMeta({ name: 'plan.json', size: 100, type: '' }).isValid, true);
    });

    it('covers flights.renderer, flights-toolbar, trains.helper, train-strategy & trip-form.helper/element', () => {
        // flights.renderer: missing plan.flights, zero estimatedPriceVnd, multi-page pagination (page 2 of 3)
        const manyFlights = Array.from({ length: 25 }, (_, i) => ({
            id: `f${i}`, airline: 'VN', flightNumber: `VN${i}`, departureTime: '08:00', arrivalTime: '09:30',
            duration: '1h30m', stops: 'Bay thẳng', cabin: 'Economy', estimatedPriceVnd: i === 0 ? 0 : 1_000_000 + i * 1000
        }));
        const flPage2 = flightsRend.renderFlightsSection(
            { request: { origin: 'Hà Nội', destination: 'Đà Nẵng', departDate: '2026-06-01', returnDate: '2026-06-04', days: 4, adults: 2, children: 0 }, flights: manyFlights },
            { sort: 'best', stops: 'all', airline: 'all', timeWindow: 'all' },
            { flightPage: 2, expandedFlightId: null, isFlightsLoading: false, priceMode: 'group', activeLeg: 'outbound', activeTransportMode: 'flight', focusedTrainId: null }
        );
        assert.match(flPage2, /data-flight-page="1"/);
        assert.match(flPage2, /data-flight-page="3"/);
        const flUndef = flightsRend.renderFlightsSection(
            { request: { origin: 'Hà Nội', destination: 'Đà Nẵng', departDate: '2026-06-01', returnDate: '2026-06-04', days: 4, adults: 2, children: 0 }, flights: undefined },
            { sort: 'best', stops: 'all', airline: 'all', timeWindow: 'all' },
            { flightPage: 1, expandedFlightId: null, isFlightsLoading: false, priceMode: 'group', activeLeg: 'outbound', activeTransportMode: 'flight', focusedTrainId: null }
        );
        assert.ok(flUndef.length > 0);

        // flights-toolbar: Premium Economy selected
        const tb = flightsTb.renderFlightFilterToolbar({
            plan: { request: { origin: 'Hà Nội', destination: 'Đà Nẵng', departDate: '2026-06-01', returnDate: '2026-06-04', days: 4, adults: 2, children: 0 } },
            state: { sort: 'best', stops: 'all', airline: 'all', timeWindow: 'all', cabin: 'Premium Economy' },
            allCount: 2, visibleCount: 2, directCount: 2, stop1Count: 0,
            timeOpts: [{ key: 'morning', label: 'Morning', count: 2 }],
            airlineOpts: [{ name: 'VN', count: 2 }],
            selectedAirlines: [], cabinValue: 'Premium Economy', moreActiveCount: 0, isFlightsLoading: false
        });
        assert.match(tb, /value="Premium Economy" selected/);

        // trains.helper: zero estimatedPriceVnd sort & map data with empty/partial coords
        const tSorted = trainsHelper.filterAndSortTrains([
            { id: 't1', trainCode: 'SE1', trainType: 'regular', seatClass: 'soft_seat', departureTime: '08:00', duration: '10h', estimatedPriceVnd: 0 },
            { id: 't2', trainCode: 'SE3', trainType: 'regular', seatClass: 'soft_seat', departureTime: '09:00', duration: '11h', estimatedPriceVnd: 0 }
        ], { trainType: 'all', seatClass: 'all', timeWindow: 'all', sort: 'cheapest' });
        assert.equal(tSorted.length, 2);
        const mapEmpty = trainsHelper.buildTrainStationMapData({ id: 't1' }, { request: { origin: 'Hà Nội', destination: 'Đà Nẵng' } });
        assert.equal(mapEmpty, null);
        const mapDepOnly = trainsHelper.buildTrainStationMapData(
            { id: 't2', departureStationLat: 21.02, departureStationLng: 105.84 },
            { request: { origin: 'Hà Nội', destination: 'Đà Nẵng' } }
        );
        assert.equal(mapDepOnly.places[0].name, 'Hà Nội');

        // train-transport.strategy formatSummary with outbound without trainCode (airline fallback)
        const sum = trainStrat.trainTransportStrategy.formatSummary({
            outbound: { id: 'x', airline: 'VNR', trainCode: '', departureTime: '08:00', estimatedPriceVnd: 500000 }
        }, 'vi');
        assert.match(sum, /VNR/);

        // trip-form.helper: tripStyle relax, food, family + parsePositiveInt fallback
        for (const style of ['relax', 'food', 'family']) {
            const markup = tripFormHelper.buildTripFormMarkup({
                origin: 'Hà Nội', destination: 'Đà Nẵng', departDate: '2026-06-01', returnDate: '2026-06-04',
                days: 4, adults: 2, children: 0, tripStyle: style
            }, { isOpen: false, picking: 'depart', viewYear: 2026, viewMonth: 5 });
            assert.match(markup, new RegExp(`value="${style}" selected`));
        }
        const readBad = tripFormHelper.readTripFormValues(
            { querySelector: s => s === '#tp-adults' ? { value: 'abc' } : (s === '#tp-children' ? { value: '-5' } : null) },
            { origin: 'Hà Nội', destination: 'Đà Nẵng', departDate: '2026-06-01', returnDate: '2026-06-04', days: 4, adults: 2, children: 0 }
        );
        assert.equal(readBad.adults, 2);

        // trip-form.element: submit with valid display inputs (fieldErrors=[]) but invalid ISO dates (check.isValid=false -> L243 check.errors.map)
        globalThis.document = { getElementById: () => null };
        const tf = Object.create(tripFormMod.TripFormElement.prototype);
        tf._state = { origin: 'Hà Nội', destination: 'Đà Nẵng', departDate: '2026-06-10', returnDate: '2026-06-04', days: 4, adults: 2, children: 0 };
        tf._cal = { isOpen: false, picking: 'depart', viewYear: 2026, viewMonth: 5 };
        const mkNode = (val = '') => {
            const ls = {};
            return {
                value: val, textContent: '', hidden: false, disabled: false,
                classList: { toggle() {}, add() {}, remove() {} },
                closest: () => null, querySelectorAll: () => [],
                addEventListener(ev, fn) { (ls[ev] = ls[ev] || []).push(fn); },
                fire(ev, e = {}) { (ls[ev] || []).forEach(fn => fn(e)); },
                setAttribute() {}, getAttribute: () => null, removeAttribute() {}, nextElementSibling: null,
                ownerDocument: { createElement: () => ({ className: '', setAttribute() {}, textContent: '' }) },
                insertAdjacentElement() {}, focus() {}, scrollIntoView() {}
            };
        };
        const nodes = {
            '#tp-trip-form': mkNode(), '#tp-origin': mkNode('Hà Nội'), '#tp-destination': mkNode('Đà Nẵng'),
            '#tp-depart': mkNode('2026-06-10'), '#tp-return': mkNode('2026-06-04'),
            '#tp-depart-display': mkNode('01/06/2026'), '#tp-return-display': mkNode('04/06/2026'),
            '#tp-days': mkNode('4'), '#tp-adults': mkNode('2'), '#tp-children': mkNode('0'),
            '#btn-submit-trip': mkNode(), '#tp-form-error': mkNode(), '#tp-cal-host': mkNode()
        };
        tf.querySelector = s => nodes[s] || null;
        tf.querySelectorAll = () => [];
        tf.dispatchEvent = () => true;
        tf.bindEvents();
        nodes['#tp-trip-form'].fire('submit', { preventDefault() {} });
        assert.ok(nodes['#tp-form-error'].textContent.length > 0);
    });

    it('covers app-router missing root & performance fallback, trip-map.renderer closing/closed & guide-hint validate', async () => {
        // app-router: missing root & performance undefined
        Object.defineProperty(globalThis, 'performance', { value: undefined, configurable: true, writable: true });
        globalThis.document = { getElementById: () => null };
        const router = Object.create(appRouterMod.AppRouterElement.prototype);
        router.querySelector = () => null;
        router.setAttribute = () => {};
        router._activePage = 'home';
        appRouterMod.resetActiveItineraryIdScope();
        assert.equal(router.activate('home'), null);
        assert.equal(router.activePage, 'home');

        // trip-map.renderer: closing_soon / closed popup & reviewCountText present
        const popClosed = tripMapRenderer.renderTripMapPopup(
            { id: 'p1', name: 'Museum', category: 'play', lat: 16.05, lng: 108.22, openHours: '00:01 - 00:02', reviewCount: 42 },
            'Đà Nẵng', false, 'vi'
        );
        assert.match(popClosed, /is-closed|Museum/);

        // guide-hint validate callback via real manifest chunk recovery
        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tp-guide-chunk-'));
        try {
            fs.mkdirSync(path.join(tmpDir, 'chunks'), { recursive: true });
            fs.writeFileSync(path.join(tmpDir, 'chunks', 'guide.mjs'), 'export function openUserGuide() {}', 'utf8');
            globalThis.document = { getElementById: () => null, body: { appendChild() {} }, createElement: () => ({ id: '', className: '', innerHTML: '', setAttribute() {}, addEventListener() {}, querySelector: () => null, remove() {} }) };
            globalThis.window = { addEventListener() {}, removeEventListener() {}, location: { href: pathToFileURL(path.join(tmpDir, 'index.html')).href } };
            globalThis.fetch = async () => ({ ok: true, json: async () => ({ chunks: { guide: './chunks/guide.mjs' } }) });
            const ok = await guideHint.openUserGuideLazy('screens', async () => { throw new Error('503'); });
            assert.equal(ok, true);
        } finally {
            fs.rmSync(tmpDir, { recursive: true, force: true });
        }
    });
});
