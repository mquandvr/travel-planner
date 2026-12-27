const { describe, it, before, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const load = rel => loadTsModule(path.join(ROOT, rel));

let visaRows;
let visaExport;
let weatherSim;
let historyStore;
let biDyn;
let cloudDb;

const origStorage = globalThis.localStorage;
const origFetch = globalThis.fetch;
const origPerf = globalThis.performance;
const origWarn = console.warn;

before(async () => {
    visaRows = await load('src/features/itinerary/domain/visa-export-rows.helper.ts');
    visaExport = await load('src/features/itinerary/domain/visa-export.helper.ts');
    weatherSim = await load('src/features/itinerary/domain/weather-simulation.helper.ts');
    historyStore = await load('src/features/trip-history/infrastructure/history.store.ts');
    biDyn = await load('src/services/bilingual-dynamic.generator.ts');
    cloudDb = await load('src/services/cloud-db.service.ts');
});

afterEach(() => {
    cloudDb.resetCloudSyncDiffCache();
    globalThis.localStorage = origStorage;
    globalThis.fetch = origFetch;
    Object.defineProperty(globalThis, 'performance', { value: origPerf, configurable: true, writable: true });
    console.warn = origWarn;
});

describe('visa-export-rows.helper.ts & visa-export.helper.ts full branch coverage', () => {
    it('covers date/city/transport/filename fallbacks and sparse visa itinerary fields', () => {
        assert.equal(visaRows.formatConsularDate(''), '—');
        assert.equal(visaRows.formatConsularDate('invalid'), 'invalid');
        assert.equal(visaRows.formatConsularCity('', 'en'), '—');
        assert.equal(visaRows.pickSelected(undefined).length, 0);
        assert.match(visaRows.formatHotelAddress({ address: '10 Main St', area: 'Old Quarter' }, 'bilingual', 'Hanoi'), /Old Quarter/);
        assert.equal(visaRows.formatHotelAddress({ address: '', area: '' }, 'en', ''), '—');

        // Transport inference: train, bus, walk
        const tr = visaRows.inferDayTransportation({
            day: 1, date: '2026-06-01', title: 'D1',
            blocks: [
                { transport: 'Shinkansen train', place: 'Station', dishOrActivity: 'Board', detail: '' },
                { transport: 'City bus', place: 'Stop', dishOrActivity: '', detail: 'Walk on foot' }
            ]
        }, false, false, false);
        assert.match(tr, /Train/);
        assert.match(tr, /Bus/);
        assert.match(tr, /Walk/);

        // Filename sanitizers with empty/symbol-only destination & non-ISO departDate
        assert.match(visaRows.buildVisaFileSlug({ request: { destination: '!!!', departDate: 'TBD' } }), /^visa-itinerary-trip/);
        assert.match(visaRows.buildVisaDocumentTitle({ request: { destination: '---', departDate: '2026/06' } }), /Travel_Itinerary_Trip/);

        // visa-export with sparse request, 0 adults, children=1, empty hotel name, empty blocks day, bilingual mode
        const doc1 = visaExport.buildVisaItineraryDoc({
            id: 'v-sparse',
            request: { origin: 'Hanoi', destination: 'Tokyo', departDate: '2026-06-01', returnDate: '2026-06-02', days: 0, adults: 0, children: 1 },
            flights: [], returnFlights: [],
            hotels: [{ id: 'h1', name: '', address: '', selected: true }],
            places: [],
            itinerary: [
                { day: 0, date: '2026-06-01', title: '', blocks: [{ time: '', place: '', dishOrActivity: '' }] },
                { day: 0, date: '2026-06-02', title: 'Free Day', blocks: [] },
                { day: 0, date: '2026-06-03', title: '', blocks: [] }
            ]
        }, 'en');
        assert.equal(doc1.hotels[0].name, '—');
        assert.match(doc1.travelersLabel, /1 Adult, 1 Child/);
        assert.equal(doc1.itineraryDays[1].activities[0], 'City sightseeing & leisure');

        const docBi = visaExport.buildVisaItineraryDoc({
            id: 'v-bi',
            request: { origin: 'Hanoi', destination: 'Tokyo', departDate: '2026-06-01', returnDate: '2026-06-02', days: 2, adults: 2, children: 1 },
            flights: [], returnFlights: [], hotels: [], places: [], itinerary: undefined
        }, 'bilingual');
        assert.match(docBi.travelersLabel, /2 Adults, 1 Children/);
    });
});

describe('weather-simulation.helper.ts edge branches', () => {
    it('covers flat-report detection, missing avgMin/avgMax/days, origin variation & zero lat', () => {
        const sim0 = weatherSim.generateSimulatedTripWeather({ destination: 'Equator', origin: 'Hanoi', destLat: 0, originLat: 21, departDate: '2026-05-01', returnDate: '2026-05-03', lang: 'en' });
        assert.equal(sim0.destination.days.length, 3);

        const flatDays = [
            { date: '2026-05-01', minC: 20, maxC: 26, rainProb: 30, condition: 'Cloudy', icon: '☁️', source: 'seasonal' },
            { date: '2026-05-02', minC: 20, maxC: 26, rainProb: 30, condition: 'Cloudy', icon: '☁️', source: 'seasonal' },
            { date: '2026-05-03', minC: 20, maxC: 26, rainProb: 30, condition: 'Cloudy', icon: '☁️', source: 'seasonal' }
        ];
        const varied = weatherSim.ensureVariedTripWeather({
            destination: { city: 'Test', avgMinC: Number.NaN, avgMaxC: Number.NaN, currentTempC: 23, currentCondition: 'Cloudy', currentIcon: '☁️', days: flatDays },
            origin: { city: 'Orig', avgMinC: -15, avgMaxC: -5, currentTempC: -10, currentCondition: 'Cold', currentIcon: '❄️', days: flatDays.map(d => ({ ...d, minC: -15, maxC: -5, source: undefined })) }
        }, { destination: 'Test', origin: 'Orig', destLat: 16, originLat: 60, departDate: '2026-05-01', returnDate: '2026-05-03', lang: 'en' });
        assert.equal(varied.hasChanged, true);
        assert.equal(varied.weather.destination.days.length, 3);
        assert.equal(varied.weather.origin.days.length, 3);

        // Single-day report is not flat (< 2 days)
        const single = weatherSim.ensureVariedTripWeather({
            destination: { city: 'Solo', avgMinC: 20, avgMaxC: 26, currentTempC: 23, currentCondition: 'Sun', currentIcon: '☀️', days: [flatDays[0]] }
        }, { destination: 'Solo', origin: 'Hanoi', destLat: 16, originLat: 21, departDate: '2026-05-01', returnDate: '2026-05-01', lang: 'vi' });
        assert.equal(single.hasChanged, false);
        assert.equal(single.weather.destination.days.length, 1);
    });
});

describe('history.store.ts default storage branches, bilingual-dynamic & cloud-db >512KB RTDB', () => {
    it('covers history.store with both undefined and defined global localStorage', () => {
        globalThis.localStorage = undefined;
        assert.deepEqual(historyStore.loadDeletedTombstones(), {});
        assert.deepEqual(historyStore.saveDeletedTombstones({}), {});
        assert.deepEqual(historyStore.mergeDeletedTombstones(undefined), {});
        assert.deepEqual(historyStore.loadSavedTrips(), []);
        const p = { id: 'h1', request: { origin: 'A', destination: 'B', departDate: '', returnDate: '', days: 1, adults: 1, children: 0 } };
        assert.equal(historyStore.saveTripPlan(p).length, 1);
        assert.equal(historyStore.saveAllTrips([p]).length, 1);
        assert.equal(historyStore.deleteTripPlan('h1').length, 0);

        const mem = new Map();
        globalThis.localStorage = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k) };
        historyStore.saveTripPlan(p);
        historyStore.saveTripPlan({ ...p, id: 'h2' });
        assert.equal(historyStore.loadSavedTrips().length, 2);
        historyStore.deleteTripPlan('h1');
        historyStore.deleteTripPlan('h2');
        assert.equal(historyStore.loadSavedTrips().length, 0);
        const freshIso = new Date().toISOString();
        historyStore.mergeDeletedTombstones({ recentDel: freshIso });
        assert.equal(historyStore.loadDeletedTombstones().recentDel, freshIso);
    });

    it('covers bilingual-dynamic baseCoords hotel/place fallbacks and cloud-db direct RTDB >512KB payload warn', async () => {
        const nowIso = '2026-05-01T00:00:00.000Z';
        // Unknown city with hotel coords
        const h1 = biDyn.buildDynamicHotels('UnknownVillage1', 'uv1', [], { request: { destination: '' }, hotels: [{ lat: 15.1, lng: 108.1 }], places: [] }, nowIso);
        assert.ok(Math.abs(h1[0].lat - 15.1) < 0.05);
        // Unknown city with place coords
        const h2 = biDyn.buildDynamicHotels('UnknownVillage2', 'uv2', [], { request: { destination: '' }, hotels: [], places: [{ lat: 14.2, lng: 109.2 }] }, nowIso);
        assert.ok(Math.abs(h2[0].lat - 14.2) < 0.05);
        // Reviews with empty name.vi/en fallback
        const revs = biDyn.buildDynamicReviews({
            destination: 'UV', destinationKey: 'uv', existing: [], nowIso,
            hotels: [{ id: 'rh1', name: { vi: '', en: '' } }],
            dining: [{ id: 'rd1', name: { vi: '', en: '' } }],
            attractions: [{ id: 'ra1', name: { vi: '', en: '' } }]
        });
        assert.ok(revs.length >= 3);

        // Direct Firebase RTDB push with >512KB single trip hits CLOUD_PAYLOAD_WARN_BYTES (DA 98-99) + metaRes !ok + text().catch
        const origInfo = console.info;
        console.warn = () => {};
        console.info = () => {};
        Object.defineProperty(globalThis, 'performance', { value: undefined, configurable: true, writable: true });
        let sawBig = false;
        globalThis.fetch = async (url, init) => {
            if (init?.method === 'PUT' && String(init.body || '').length > 512 * 1024) sawBig = true;
            if (init?.method === 'PATCH') return { ok: false, status: 500, statusText: 'Err', text: async () => '' };
            return { ok: true, status: 200, text: async () => '{}' };
        };
        const hugeRtdbTrip = {
            id: `rtdb-${'z'.repeat(530_000)}`,
            request: { origin: 'A', destination: 'B', departDate: '2026-06-01', returnDate: '2026-06-02', days: 2, adults: 1, children: 0 },
            hotels: [], places: [], itinerary: [], flights: []
        };
        try {
            const okRtdb = await cloudDb.pushTripsToCloud([hugeRtdbTrip], { dead1: '2026-01-01T00:00:00.000Z' }, { databaseUrl: 'https://demo-app.firebaseio.com', enabled: true });
            assert.equal(sawBig, true);
            assert.equal(okRtdb, false);
        } finally {
            console.info = origInfo;
        }

        // Direct RTDB trip PUT fails with text() throwing
        cloudDb.resetCloudSyncDiffCache();
        globalThis.fetch = async () => ({ ok: false, status: 500, statusText: 'Fail', text: async () => { throw new Error('body err'); } });
        assert.equal(await cloudDb.pushTripsToCloud([{ id: 't1', request: { destination: 'A', days: 1 }, hotels: [], places: [], itinerary: [], flights: [] }], {}, { databaseUrl: 'https://demo-app.firebaseio.com', enabled: true }), false);
    });
});
