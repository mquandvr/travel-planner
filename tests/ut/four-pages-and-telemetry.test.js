'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const vm = require('node:vm');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const cv = require('../../scripts/cache-version');

let telemetry;
let searchQuery;
let guideHint;
let cloudBudget;
let cloudPayload;
let appRouterMod;

const origWindow = globalThis.window;
const origDocument = globalThis.document;
const origFetch = globalThis.fetch;
const origConsoleInfo = console.info;
const origConsoleWarn = console.warn;
const origConsoleError = console.error;
const origLocalStorage = globalThis.localStorage;
const origPerformance = globalThis.performance;

test.before(async () => {
    telemetry = await loadTsModule(path.join(ROOT, 'src/services/test-telemetry.service.ts'));
    searchQuery = await loadTsModule(path.join(ROOT, 'src/features/trip-history/domain/search-query.helper.ts'));
    guideHint = await loadTsModule(path.join(ROOT, 'src/app/guide-hint.ts'));
    cloudBudget = await loadTsModule(path.join(ROOT, 'src/services/cloud-payload-budget.helper.ts'));
    cloudPayload = await loadTsModule(path.join(ROOT, 'src/services/cloud-payload.helper.ts'));
    appRouterMod = await loadTsModule(path.join(ROOT, 'src/app/pages/app-router.element.ts'));
});

test.afterEach(() => {
    telemetry?.resetTestTelemetry();
    guideHint?.resetGuideLoaderForTests();
    globalThis.window = origWindow;
    globalThis.document = origDocument;
    globalThis.fetch = origFetch;
    console.info = origConsoleInfo;
    console.warn = origConsoleWarn;
    console.error = origConsoleError;
    Object.defineProperty(globalThis, 'localStorage', { value: origLocalStorage, configurable: true, writable: true });
    Object.defineProperty(globalThis, 'performance', { value: origPerformance, configurable: true, writable: true });
});

test('search-query.helper rejects raw SVG data URIs, blob URIs, and control chars', () => {
    assert.equal(searchQuery.isRawDataUriQuery(null), false);
    assert.equal(searchQuery.isRawDataUriQuery(''), false);
    assert.equal(searchQuery.isRawDataUriQuery('   '), false);
    assert.equal(searchQuery.isRawDataUriQuery('Đà Nẵng'), false);
    assert.equal(searchQuery.isRawDataUriQuery('data:image/svg+xml;charset=utf-8,%3Csvg%3E'), true);
    assert.equal(searchQuery.isRawDataUriQuery('blob:http://localhost:3730/abc'), true);
    assert.equal(searchQuery.isRawDataUriQuery('<svg viewBox="0 0 10 10"></svg>'), true);
    assert.equal(searchQuery.isRawDataUriQuery('prefix %3csvg%20width'), true);
    assert.equal(searchQuery.sanitizeTripSearchQuery(undefined), '');
    assert.equal(searchQuery.sanitizeTripSearchQuery('data:image/svg+xml;charset=utf-8,abc'), '');
    assert.equal(searchQuery.sanitizeTripSearchQuery('Thượng\u0000 Hải'), 'Thượng Hải');
    assert.equal(searchQuery.sanitizeTripSearchQuery('a'.repeat(180)).length, 120);
});

test('test-telemetry.service activates in TEST ENV, logs structured events, captures errors/warnings, and disables in Production', () => {
    const infoLogs = [];
    const listeners = new Map();
    console.info = (...args) => infoLogs.push(args);
    console.warn = () => {};
    console.error = () => {};

    globalThis.window = {
        location: { hostname: 'mquandvr.github.io', search: '' },
        addEventListener: (type, fn) => listeners.set(type, fn),
        removeEventListener: (type) => listeners.delete(type)
    };

    assert.equal(telemetry.isTelemetryEnabled({ hostname: 'mquandvr.github.io', search: '' }), false);
    assert.equal(telemetry.initTestTelemetry({ hostname: 'mquandvr.github.io', search: '' }), false);
    telemetry.logPageEnter('home', 'home', 1, { hostname: 'mquandvr.github.io', search: '' });
    telemetry.logTabSwitch('workspace', 'hotels', 1, { hostname: 'mquandvr.github.io', search: '' });
    telemetry.logNetChunk('guide', 'ok', 1, {}, { hostname: 'mquandvr.github.io', search: '' });
    telemetry.logNetApi('cloud', 200, 1, { hostname: 'mquandvr.github.io', search: '' });
    telemetry.logPerfPatch('list', 1, {}, { hostname: 'mquandvr.github.io', search: '' });
    assert.equal(telemetry.getTelemetrySnapshot().entries.length, 0);

    const testLoc = { hostname: '127.0.0.1', search: '?env=test' };
    globalThis.window.location = testLoc;
    assert.equal(telemetry.initTestTelemetry(testLoc), true);
    assert.equal(telemetry.initTestTelemetry(testLoc), true);

    telemetry.logPageEnter('planner', 'home', 2.345, testLoc);
    telemetry.logTabSwitch('workspace', 'food', Number.NaN, testLoc);
    telemetry.logNetChunk('guide', 'recovered', 12.1, { retry: 1 }, testLoc);
    telemetry.logNetApi('/api/health', 200, 8.5, testLoc);
    telemetry.logPerfPatch('page-trips:list', 1.2, { count: 3 }, testLoc);

    console.warn('test warn', 42);
    console.error('test error', new Error('boom'));
    listeners.get('error')?.({ message: 'Script failure', filename: 'app.js', lineno: 10 });
    listeners.get('error')?.({ error: new Error('Err object') });
    listeners.get('error')?.({});
    listeners.get('unhandledrejection')?.({ reason: new Error('Promise failed') });
    listeners.get('unhandledrejection')?.({ reason: '' });

    // Exercise circular ring cap (>200 entries)
    for (let i = 0; i < 205; i++) {
        console.warn(`w-${i}`);
        console.error(`e-${i}`);
    }

    const snap = telemetry.getTelemetrySnapshot();
    assert.equal(snap.isEnabled, true);
    assert.equal(snap.entries.length, 200);
    assert.equal(snap.warnings.length, 200);
    assert.equal(snap.errors.length, 200);
    assert.ok(infoLogs.some(args => args[0] === '[TEST-TELEMETRY]' && args[1] === 'page:enter'));
    assert.ok(globalThis.window.tpTestTelemetry?.isEnabled);

    telemetry.resetTestTelemetry();
    assert.equal(telemetry.getTelemetrySnapshot().isEnabled, false);
    assert.equal(globalThis.window.tpTestTelemetry, undefined);
});

test('guide-hint.ts recovers cleanly on chunk 503 via fallback dialog without throwing uncaught TypeError', async () => {
    const appended = [];
    const listeners = new Map();
    const removed = [];
    const makeFakeEl = (tag) => ({
        tagName: tag.toUpperCase(), id: '', className: '', innerHTML: '', attrs: new Map(), listeners: new Map(),
        setAttribute(k, v) { this.attrs.set(k, v); },
        addEventListener(type, fn) { this.listeners.set(type, fn); },
        querySelector(sel) {
            if (sel === '#tp-guide-card') return { focus() {} };
            if (sel === '#btn-guide-hint-later' || sel === '#btn-guide-hint-start') return { addEventListener: (t, fn) => this.listeners.set(`${sel}:${t}`, fn) };
            return null;
        },
        remove() { removed.push(this.id || this.tagName); }
    });

    const byId = new Map();
    globalThis.document = {
        getElementById: id => byId.get(id) || null,
        createElement: tag => makeFakeEl(tag),
        body: { appendChild: node => { appended.push(node); if (node.id) byId.set(node.id, node); } }
    };
    globalThis.window = {
        location: { href: 'http://127.0.0.1:3730/#home', hostname: '127.0.0.1', search: '' },
        addEventListener: (t, fn) => listeners.set(t, fn),
        removeEventListener: t => listeners.delete(t)
    };
    Object.defineProperty(globalThis, 'localStorage', {
        value: { _m: new Map(), getItem(k) { return this._m.get(k) ?? null; }, setItem(k, v) { this._m.set(k, String(v)); } },
        configurable: true, writable: true
    });

    // Successful dynamic load path
    let openedTab = '';
    let refreshedLang = 0;
    const isOk = await guideHint.openUserGuideLazy('tour', async () => ({
        openUserGuide: tab => { openedTab = tab; },
        refreshGuideLanguage: () => { refreshedLang++; }
    }));
    assert.equal(isOk, true);
    assert.equal(openedTab, 'tour');
    guideHint.refreshGuideUiLanguage();
    assert.equal(refreshedLang, 1);

    // 503 dynamic import failure -> manifest 503 -> inline fallback dialog opens cleanly
    guideHint.resetGuideLoaderForTests();
    globalThis.fetch = async () => ({ ok: false, status: 503 });
    const recoveredOk = await guideHint.openUserGuideLazy('screens', async () => {
        throw new TypeError('Failed to fetch dynamically imported module: /chunks/guide-MOGMEZDO.js');
    });
    assert.equal(recoveredOk, false);
    assert.ok(byId.has('tp-guide-root'));
    assert.equal(byId.get('tp-guide-root').attrs.get('data-guide-fallback'), '1');

    // Escape closes fallback dialog
    listeners.get('keydown')?.({ key: 'Escape' });
    assert.ok(removed.includes('tp-guide-root'));
});

test('SW remaps stale chunk hash via CHUNK_MANIFEST instead of returning 503', async () => {
    const swSrc = fs.readFileSync(path.join(ROOT, 'src', 'sw.js'), 'utf8');
    const rendered = cv.renderServiceWorker(swSrc, 'prod-1122334455', true, { guide: './chunks/guide-NEW99999.js' });
    assert.match(rendered, /guide-NEW99999\.js/);

    const stores = new Map();
    const caches = {
        async open(name) {
            if (!stores.has(name)) stores.set(name, new Map());
            const map = stores.get(name);
            return {
                async put(req, res) { map.set(typeof req === 'string' ? req : req.url, res); },
                async match(req) { return map.get(typeof req === 'string' ? req : req.url); },
                async keys() { return [...map.keys()]; }
            };
        },
        async keys() { return [...stores.keys()]; },
        async delete(name) { return stores.delete(name); }
    };
    const makeRes = (body, status = 200, contentType = 'application/javascript') => ({
        body, status, ok: status >= 200 && status < 300, type: 'basic',
        headers: { get: k => (k.toLowerCase() === 'content-type' ? contentType : null) },
        clone() { return makeRes(body, status, contentType); }
    });
    const listeners = new Map();
    const ctx = {
        self: {
            location: { origin: 'https://example.com', href: 'https://example.com/sw.js' },
            addEventListener: (t, fn) => listeners.set(t, fn),
            skipWaiting: () => Promise.resolve(),
            clients: { claim: () => Promise.resolve() }
        },
        caches, URL,
        Response: function FakeRes(body, init = {}) { return makeRes(body, init.status || 200, 'text/plain'); },
        AbortController, setTimeout, clearTimeout,
        fetch: async (req) => {
            const url = typeof req === 'string' ? req : req.url;
            if (url.includes('guide-OLD11111.js')) return makeRes('not found', 404, 'text/plain');
            if (url.includes('guide-NEW99999.js')) return makeRes('export function openUserGuide(){}', 200, 'application/javascript');
            return makeRes('ok', 200);
        }
    };
    vm.runInNewContext(rendered, ctx, { filename: 'sw.js' });

    let responded;
    listeners.get('fetch')({
        request: { method: 'GET', url: 'https://example.com/chunks/guide-OLD11111.js', mode: 'cors' },
        respondWith: p => { responded = p; }
    });
    const res = await responded;
    assert.equal(res.status, 200);
    assert.match(res.body, /openUserGuide/);
});

test('cloud-payload-budget keeps large trip collections strictly under 150 KB with 0 warnings', () => {
    const hugeTrips = Array.from({ length: 18 }, (_, idx) => cloudPayload.sanitizeTripForCloud({
        id: `trip-big-${idx}`, mode: 'live', createdAt: '2026-12-20T00:00:00.000Z',
        headline: `Chuyến đi Thượng Hải ${idx}`, summary: 'S'.repeat(600), notebookSummary: 'N'.repeat(600),
        lqipUrl: 'https://example.com/photo.jpg?w=56', wikimediaRaw: { big: 'X'.repeat(50000) },
        request: {
            origin: 'TP.HCM', destination: 'Thượng Hải', departDate: '2027-02-06', returnDate: '2027-02-10',
            days: 5, adults: 2, children: 0, flightCabin: 'Economy', flightTime: 'morning', directOnly: true,
            flightNotes: '', hotelStars: '4★', hotelArea: 'Bund', hotelAmenities: '', hotelBudget: '',
            tripStyle: 'balanced', extraNotes: '', lang: 'vi'
        },
        flights: [{ id: 'f1', airline: 'VN', route: 'SGN-PVG', departureTime: '08:00', arrivalTime: '12:00', duration: '4h', stops: 'Direct', cabin: 'Eco', estimatedPriceVnd: 4000000, badge: '', reason: 'R'.repeat(300), bookingUrl: '', selected: true }],
        hotels: [{ id: 'h1', name: 'Bund Hotel', stars: '5★', area: 'Bund', rating: '9.2', estimatedNightlyVnd: 3000000, totalEstimatedVnd: 12000000, highlights: ['Pool'], badge: '', reason: 'R'.repeat(300), bookingUrl: '', imageUrl: 'https://upload.wikimedia.org/thumb/a/56px-a.jpg', selected: true }],
        places: Array.from({ length: 25 }, (__, pIdx) => ({
            id: `p-${idx}-${pIdx}`, name: `Place ${pIdx}`, category: 'food', address: '123 Bund Rd', area: 'Bund',
            lat: 31.23, lng: 121.49, priceVnd: 100000, priceNote: '100k', highlight: 'H'.repeat(300),
            transportHint: 'Taxi', durationMin: 60, recommendedPeriod: 'morning', selected: true, day: (pIdx % 5) + 1,
            imageUrl: 'data:image/jpeg;base64,' + 'A'.repeat(2000)
        })),
        itinerary: Array.from({ length: 5 }, (__, dIdx) => ({
            day: dIdx + 1, date: `2027-02-0${dIdx + 6}`, title: `Ngày ${dIdx + 1}`,
            blocks: Array.from({ length: 6 }, (___, bIdx) => ({
                period: 'morning', time: '09:00', place: `Stop ${bIdx}`, placeId: `p-${idx}-${bIdx}`,
                detail: 'D'.repeat(400), tip: 'T'.repeat(300), address: '123 Bund Rd', imageUrl: 'blob:http://localhost/x'
            }))
        })),
        budget: { currency: 'VND', totalVnd: 20000000, perPersonVnd: 10000000, items: [{ label: 'Total', amountVnd: 20000000 }] },
        checklist: [{ id: 'c1', text: 'Passport', done: false }], sources: [{ title: 'OSM', url: 'https://osm.org', source: 'OSM' }]
    }));

    const tombstones = Object.fromEntries(Array.from({ length: 140 }, (_, i) => [`del-${i}`, `2026-12-${String((i % 28) + 1).padStart(2, '0')}T00:00:00Z`]));
    const trimmedTombstones = cloudBudget.trimTombstonesForCloud(tombstones, 100);
    assert.equal(Object.keys(trimmedTombstones).length, 100);

    const fitted = cloudBudget.fitTripsWithinByteBudget(hugeTrips, tombstones);
    assert.ok(fitted.bytes < 150 * 1024, `Cloud payload must be < 150 KB, got ${(fitted.bytes / 1024).toFixed(1)} KB`);
    assert.equal(fitted.body.includes('base64'), false);
    assert.equal(fitted.body.includes('56px-'), false);
    assert.equal(fitted.body.includes('wikimediaRaw'), false);

    const compactSample = cloudBudget.compactTripForTightBudget({
        ...hugeTrips[0],
        returnFlights: [{ id: 'rf1', airline: 'VN', route: 'PVG-SGN', departureTime: '14:00', arrivalTime: '18:00', duration: '4h', stops: 'Direct', cabin: 'Eco', estimatedPriceVnd: 4000000, badge: 'b', reason: 'r', bookingUrl: '' }],
        itinerary: [{ day: 1, date: '2027-02-06', title: 'D1', blocks: [{ period: 'am', time: '09:00', place: 'Bund', detail: 'd', tip: 't', placeId: 'p1', category: 'play', estimatedCostVnd: 100, lat: 31.2, lng: 121.4 }, { period: 'pm', time: '14:00', place: 'NoMeta', detail: '', tip: '' }] }, { day: 2, date: '2027-02-07', title: 'D2', blocks: undefined }]
    });
    assert.equal(compactSample.returnFlights.length, 1);
    const emptyCompacted = cloudBudget.compactTripForTightBudget({
        id: 't-empty', mode: 'demo', createdAt: '', request: hugeTrips[0].request, headline: '', summary: '',
        flights: undefined, hotels: undefined, places: undefined, itinerary: undefined,
        budget: hugeTrips[0].budget, checklist: [], sources: [], notebookSummary: ''
    });
    assert.deepEqual(emptyCompacted.flights, []);
    const compactFitOnly = cloudBudget.fitTripsWithinByteBudget([hugeTrips[0]], {}, 10 * 1024);
    assert.equal(compactFitOnly.droppedCount, 0);
    assert.equal(Object.keys(cloudBudget.trimTombstonesForCloud(undefined)).length, 0);
    assert.ok(appRouterMod && typeof appRouterMod.syncActiveItineraryIds === 'function');
});
