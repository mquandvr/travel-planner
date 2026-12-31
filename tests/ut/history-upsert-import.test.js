'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const TET_JSON_PATH = path.join(ROOT, 'data/shanghai-suzhou-hangzhou-tet-2027.trip.json');

let transferMod;
let storeMod;

let origLocalStorage;
let origIndexedDB;

test.before(async () => {
    transferMod = await loadTsModule(path.join(ROOT, 'src/features/trip-history/domain/data-transfer.ts'));
    storeMod = await loadTsModule(path.join(ROOT, 'src/features/trip-history/infrastructure/history.store.ts'));
});

test.beforeEach(() => {
    origLocalStorage = globalThis.localStorage;
    origIndexedDB = globalThis.indexedDB;
    globalThis.indexedDB = undefined;
    storeMod.resetMemoryTripsCache();
});

test.afterEach(() => {
    storeMod.resetMemoryTripsCache();
    globalThis.localStorage = origLocalStorage;
    globalThis.indexedDB = origIndexedDB;
});

function makeTrip(id, overrides = {}) {
    return {
        id,
        mode: 'manual',
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z',
        headline: `Trip ${id}`,
        summary: 'Summary',
        request: { origin: 'HCMC', destination: 'Shanghai', departDate: '2027-02-07', returnDate: '2027-02-13', days: 7, adults: 2, children: 0 },
        flights: [],
        hotels: [],
        places: [],
        itinerary: [{ day: 1, date: '2027-02-07', title: 'Day 1', blocks: [] }],
        budget: { currency: 'VND', totalVnd: 0, perPersonVnd: 0, items: [] },
        checklist: [],
        sources: [],
        ...overrides
    };
}

function makeMemoryStorage({ throwOnSet = false } = {}) {
    const data = new Map();
    return {
        _data: data,
        getItem(key) {
            return data.has(key) ? data.get(key) : null;
        },
        setItem(key, value) {
            if (throwOnSet) {
                const err = new Error('QuotaExceededError: storage full');
                err.name = 'QuotaExceededError';
                throw err;
            }
            data.set(key, String(value));
        },
        removeItem(key) {
            data.delete(key);
        }
    };
}

test('parseImportedTrips directly parses data/shanghai-suzhou-hangzhou-tet-2027.trip.json with all 7 days and booked costs', () => {
    const rawJson = fs.readFileSync(TET_JSON_PATH, 'utf8');
    const res = transferMod.parseImportedTrips(rawJson);
    assert.equal(res.isOk, true);
    assert.equal(res.trips.length, 1);
    assert.equal(res.skippedCount, 0);

    const trip = res.trips[0];
    assert.equal(trip.id, 'trip-sh-sz-hz-tet-2027');
    assert.equal(trip.itinerary.length, 7);
    assert.equal(trip.hotels.length, 3);
    assert.equal(trip.bookedCosts.length, 5);
    assert.equal(trip.hotels.find(h => h.id === 'ht-sh-wanhe').estimatedNightlyVnd, 0);
});

test('deduplicateTripsById removes duplicate IDs, keeps newest timestamp, skips empty IDs & sorts descending', () => {
    const older = makeTrip('t-dup', { headline: 'Old', updatedAt: '2026-12-01T00:00:00.000Z' });
    const newer = makeTrip('t-dup', { headline: 'New', updatedAt: '2026-12-10T00:00:00.000Z' });
    const noStamp = makeTrip('t-zero', { createdAt: '', updatedAt: '' });
    const createdOnly = makeTrip('t-created', { createdAt: '2026-12-05T00:00:00.000Z', updatedAt: '' });

    const deduped = transferMod.deduplicateTripsById([older, null, { id: '' }, newer, older, noStamp, createdOnly]);
    assert.deepEqual(deduped.map(t => t.id), ['t-dup', 't-created', 't-zero']);
    assert.equal(deduped[0].headline, 'New');
});

test('upsertImportedTrips performs idempotent upsert, bumps updatedAt, initializes missing budget & handles invalid nowIso', () => {
    const existing = [
        makeTrip('t-1', { headline: 'Old T1', updatedAt: '2026-12-01T00:00:00.000Z' }),
        makeTrip('t-2', { headline: 'Keep T2', updatedAt: '2026-12-02T00:00:00.000Z' })
    ];
    const incomingA = makeTrip('t-1', { headline: 'Updated T1', budget: undefined });
    const incomingB = makeTrip('t-3', { headline: 'Brand New T3' });

    const once = transferMod.upsertImportedTrips(existing, [incomingA, null, { id: '' }, incomingB], '2026-12-31T12:00:00.000Z');
    assert.equal(once.length, 3);
    assert.deepEqual(once.map(t => t.id), ['t-1', 't-3', 't-2']);
    assert.equal(once[0].headline, 'Updated T1');
    assert.deepEqual(once[0].budget, { currency: 'VND', totalVnd: 0, perPersonVnd: 0, items: [] });
    assert.ok(Date.parse(once[0].updatedAt) > Date.parse(once[1].updatedAt));

    // Re-importing the exact same trip id must remain idempotent (still 3 trips, zero duplicates)
    const twice = transferMod.upsertImportedTrips(once, [incomingA], 'not-a-date');
    assert.equal(twice.length, 3);
    assert.equal(twice.filter(t => t.id === 't-1').length, 1);

    // Default nowIso parameter
    const thrice = transferMod.upsertImportedTrips([], [incomingB]);
    assert.equal(thrice.length, 1);
});

test('history.store falls back to RAM cache on QuotaExceededError and resets cleanly via resetMemoryTripsCache', () => {
    const quotaStorage = makeMemoryStorage({ throwOnSet: true });
    globalThis.localStorage = quotaStorage;

    const tetTrip = transferMod.parseImportedTrips(fs.readFileSync(TET_JSON_PATH, 'utf8')).trips[0];
    const saved = storeMod.saveAllTrips([tetTrip, tetTrip], quotaStorage);
    assert.equal(saved.length, 1);
    assert.equal(quotaStorage._data.size, 0, 'QuotaExceededError blocked localStorage persistence');

    // loadSavedTrips with same storage ref serves RAM cache instead of empty localStorage
    const loadedFromRam = storeMod.loadSavedTrips(quotaStorage);
    assert.equal(loadedFromRam.length, 1);
    assert.equal(loadedFromRam[0].id, 'trip-sh-sz-hz-tet-2027');

    // saveTripPlan updates RAM cache even when localStorage throws QuotaExceededError
    const extraTrip = makeTrip('trip-extra');
    const afterSave = storeMod.saveTripPlan(extraTrip, quotaStorage);
    assert.equal(afterSave.length, 2);
    assert.equal(storeMod.loadSavedTrips(quotaStorage).length, 2);

    // deleteTripPlan updates RAM cache even when localStorage throws QuotaExceededError
    const afterDel = storeMod.deleteTripPlan('trip-extra', quotaStorage);
    assert.equal(afterDel.length, 1);
    assert.equal(afterDel[0].id, 'trip-sh-sz-hz-tet-2027');

    // Different storage ref bypasses cached ref, and resetMemoryTripsCache clears RAM cache
    const freshStorage = makeMemoryStorage({ throwOnSet: false });
    assert.deepEqual(storeMod.loadSavedTrips(freshStorage), []);
    storeMod.resetMemoryTripsCache();
    assert.deepEqual(storeMod.loadSavedTrips(quotaStorage), []);

    // Normal storage persists deduplicated trips & survives resetMemoryTripsCache
    storeMod.saveAllTrips([tetTrip, extraTrip, extraTrip], freshStorage);
    storeMod.resetMemoryTripsCache();
    const persisted = storeMod.loadSavedTrips(freshStorage);
    assert.equal(persisted.length, 2);
});
