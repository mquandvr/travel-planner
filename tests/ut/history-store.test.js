'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const origLs = globalThis.localStorage;
const origWin = globalThis.window;
const origFetch = globalThis.fetch;
const origWarn = console.warn;

let store;
let markup;
let i18n;
let cloudDb;
test.before(async () => {
    store = await loadTsModule(path.join(ROOT, 'src/features/trip-history/infrastructure/history.store.ts'));
    markup = await loadTsModule(path.join(ROOT, 'src/features/trip-history/ui/history-page.markup.helper.ts'));
    i18n = await loadTsModule(path.join(ROOT, 'src/core/i18n/index.ts'));
    cloudDb = await loadTsModule(path.join(ROOT, 'src/services/cloud-db.service.ts'));
});

test.afterEach(() => {
    cloudDb?.resetCloudSyncDiffCache();
    globalThis.localStorage = origLs;
    globalThis.window = origWin;
    globalThis.fetch = origFetch;
    console.warn = origWarn;
    i18n.setLanguage('vi');
});

function createMemoryStorage() {
    const map = new Map();
    return {
        getItem: k => (map.has(k) ? map.get(k) : null),
        setItem: (k, v) => { map.set(k, String(v)); },
        removeItem: k => { map.delete(k); },
        clear: () => { map.clear(); },
        key: i => Array.from(map.keys())[i] ?? null,
        get length() { return map.size; }
    };
}

function makePlan(id, dest) {
    return {
        id,
        mode: 'demo',
        createdAt: '2026-12-08T10:00:00.000Z',
        headline: `4-Day ${dest}`,
        summary: 'Test',
        request: {
            origin: 'TP.HCM',
            destination: dest,
            departDate: '2026-12-20',
            returnDate: '2026-12-23',
            days: 4,
            adults: 2,
            children: 0
        },
        flights: [],
        hotels: [],
        itinerary: [],
        budget: { currency: 'VND', totalVnd: 10000000, perPersonVnd: 5000000, items: [] },
        checklist: [],
        sources: [],
        notebookSummary: ''
    };
}

test('history store saves, upserts, filters, and deletes plans cleanly', () => {
    const storage = createMemoryStorage();
    assert.deepEqual(store.loadSavedTrips(storage), []);

    store.saveTripPlan(makePlan('t-1', 'Đà Nẵng'), storage);
    store.saveTripPlan(makePlan('t-2', 'Tokyo'), storage);
    let trips = store.loadSavedTrips(storage);
    assert.equal(trips.length, 2);
    assert.equal(trips[0].id, 't-2');

    // Upsert moves updated item to top without duplicating
    store.saveTripPlan({ ...makePlan('t-1', 'Đà Nẵng'), headline: 'Updated Đà Nẵng' }, storage);
    trips = store.loadSavedTrips(storage);
    assert.equal(trips.length, 2);
    assert.equal(trips[0].headline, 'Updated Đà Nẵng');

    // Filter by destination
    assert.equal(store.filterSavedTrips(trips, 'tokyo').length, 1);
    assert.equal(store.filterSavedTrips(trips, 'đà nẵng').length, 1);
    assert.equal(store.filterSavedTrips(trips, '').length, 2);

    // Delete
    store.deleteTripPlan('t-1', storage);
    trips = store.loadSavedTrips(storage);
    assert.equal(trips.length, 1);
    assert.equal(trips[0].id, 't-2');
});

test('findDuplicateTrip detects same origin, destination, and departDate across different ids', () => {
    const existing = [
        makePlan('t-existing', 'Đà Nẵng'),
        makePlan('t-tokyo', 'Tokyo')
    ];

    const duplicate = makePlan('t-new', '  đà nẵng ');
    const found = store.findDuplicateTrip(duplicate, existing);
    assert.ok(found);
    assert.equal(found.id, 't-existing');

    const sameId = makePlan('t-existing', 'Đà Nẵng');
    assert.equal(store.findDuplicateTrip(sameId, existing), null);

    const differentDate = {
        ...makePlan('t-other-date', 'Đà Nẵng'),
        request: { ...makePlan('t-other-date', 'Đà Nẵng').request, departDate: '2026-12-25' }
    };
    assert.equal(store.findDuplicateTrip(differentDate, existing), null);
});

test('history-page.markup.helper covers compact cover badge, external/inline covers, confirming actions, cloud states, and empty history', async () => {
    assert.equal(markup.formatTripSavedTime('not-a-date'), 'not-a-date');
    assert.ok(markup.formatTripSavedTime('2026-12-28T10:00:00.000Z').length > 4);
    i18n.setLanguage('en');
    assert.ok(markup.formatTripSavedTime('2026-12-28T10:00:00.000Z').length > 4);
    const emptyEn = markup.renderEmptyHistory();
    assert.match(emptyEn, /Ho Chi Minh City → Shanghai/);
    assert.match(emptyEn, /Ho Chi Minh City → Da Nang/);

    i18n.setLanguage('vi');
    const emptyVi = markup.renderEmptyHistory();
    assert.match(emptyVi, /TP\. Hồ Chí Minh → Thượng Hải/);

    // idx=0 inline SVG cover (eager), live mode, normal actions
    const card0 = markup.renderTripHistoryCard(makePlan('t-0', 'Thượng Hải'), 0, false);
    assert.match(card0, /class="tp-hist-cover-wrap"/);
    assert.match(card0, /height="104"/);
    assert.match(card0, /class="tp-hist-cover-badge tp-mono"/);
    assert.match(card0, /loading="eager" fetchpriority="high"/);
    assert.match(card0, /data-no-progressive-img="1"/);
    assert.match(card0, /class="tp-hist-card-body"/);
    assert.doesNotMatch(card0, /tp-hist-cover-mode/);

    // idx=1 external real cover (non-wikimedia https), manual mode, confirming delete state
    const manualTrip = {
        ...makePlan('t-1', 'Tokyo'),
        mode: 'manual',
        updatedAt: '2026-12-28T12:00:00.000Z',
        hotels: [{ imageUrl: 'https://cdn.example.com/hotel-cover.jpg' }]
    };
    const card1 = markup.renderTripHistoryCard(manualTrip, 1, true);
    assert.match(card1, /crossorigin="anonymous" referrerpolicy="no-referrer"/);
    assert.match(card1, /loading="lazy" decoding="async"/);
    assert.doesNotMatch(card1, /data-no-progressive-img="1"/);
    assert.match(card1, /tp-hist-cover-mode/);
    assert.match(card1, /tp-hist-actions is-confirming/);
    assert.match(card1, /data-confirm-yes="t-1"/);

    // idx=1 with wikimedia URL falls back to inline SVG lazy cover
    const wikiTrip = {
        ...makePlan('t-2', 'Đà Nẵng'),
        hotels: [{ imageUrl: 'https://upload.wikimedia.org/sample.jpg' }]
    };
    const card2 = markup.renderTripHistoryCard(wikiTrip, 1, false);
    assert.match(card2, /loading="lazy" decoding="async" data-no-progressive-img="1"/);

    // idx=0 with external real cover (eager without data-no-progressive-img) & missing hotels array
    const ext0 = markup.renderTripHistoryCard(manualTrip, 0, false);
    assert.match(ext0, /loading="eager" fetchpriority="high" decoding="sync" crossorigin="anonymous"/);
    const noHotels = markup.renderTripHistoryCard({ ...makePlan('t-3', 'Huế'), hotels: undefined }, 2, false);
    assert.match(noHotels, /data-item-id="t-3"/);

    // renderCloudCard: configured idle, ok, error, and disabled states
    const mem = createMemoryStorage();
    globalThis.localStorage = mem;
    const cloudClosed = markup.renderCloudCard(false);
    assert.match(cloudClosed, /class="tp-cloud-card"/);
    assert.doesNotMatch(cloudClosed, /<details class="tp-cloud-card" open>/);

    cloudDb.saveCloudDbConfig({ databaseUrl: 'https://custom-db.firebaseio.com' });
    console.warn = () => {};
    globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({ trips: [] }) });
    await cloudDb.pullTripsFromCloud();
    const cloudOk = markup.renderCloudCard(true);
    assert.match(cloudOk, /<details class="tp-cloud-card" open>/);
    assert.match(cloudOk, /tp-cloud-status is-ready/);

    globalThis.fetch = async () => ({ ok: false, status: 500, statusText: 'Err', text: async () => '' });
    await cloudDb.pullTripsFromCloud();
    const cloudErr = markup.renderCloudCard(false);
    assert.match(cloudErr, /tp-cloud-status is-error/);

    cloudDb.saveCloudDbConfig({ databaseUrl: '', isDisabled: true });
    const cloudOff = markup.renderCloudCard(false);
    assert.match(cloudOff, /id="btn-cloud-push" disabled/);
});

test('Home history CSS enforces 1280px container, auto-fill 290px grid, 104px cover, and 3-platform isolation', () => {
    const histCss = fs.readFileSync(path.join(ROOT, 'src/features/trip-history/ui/history-page.css'), 'utf8');
    const deskCss = fs.readFileSync(path.join(ROOT, 'src/app/platform/ui-desktop/desktop-shell.css'), 'utf8');
    const tabCss = fs.readFileSync(path.join(ROOT, 'src/app/platform/ui-tablet/tablet-shell.css'), 'utf8');
    const mobCss = fs.readFileSync(path.join(ROOT, 'src/app/platform/ui-mobile/mobile-shell.css'), 'utf8');

    assert.match(histCss, /max-width:\s*1280px/);
    assert.match(histCss, /repeat\(auto-fill,\s*minmax\(290px,\s*1fr\)\)/);
    assert.match(histCss, /height:\s*104px/);
    assert.match(deskCss, /html\[data-platform="desktop"\]\s+\.tp-hist-grid/);
    assert.match(tabCss, /html\[data-platform="tablet"\]\s+\.tp-hist-grid/);
    assert.match(mobCss, /html\[data-platform="mobile"\]\s+\.tp-hist-grid/);
});
