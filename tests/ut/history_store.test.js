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

const store = loadTs('src/features/trip-history/infrastructure/history.store.ts');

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
