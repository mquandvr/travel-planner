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

const transfer = loadTs('src/features/trip-history/domain/data-transfer.ts');
const manualFactory = loadTs('src/features/itinerary/domain/plan.factory.ts');

test('createManualTripPlan creates offline manual skeleton matching requested days', () => {
    const plan = manualFactory.createManualTripPlan({
        origin: 'TP. Hồ Chí Minh',
        destination: 'Đà Lạt',
        departDate: '2026-12-20',
        returnDate: '2026-12-22',
        days: 3,
        adults: 2,
        children: 0,
        flightCabin: 'Economy',
        flightTime: 'any',
        directOnly: true,
        flightNotes: '',
        hotelStars: '4★',
        hotelArea: '',
        hotelAmenities: '',
        hotelBudget: '',
        tripStyle: 'balanced',
        extraNotes: '',
        notebookNotes: '',
        lang: 'vi'
    }, 'vi');

    assert.equal(plan.mode, 'manual');
    assert.equal(plan.itinerary.length, 3);
    assert.equal(plan.itinerary[0].date, '2026-12-20');
    assert.equal(plan.itinerary[2].date, '2026-12-22');
    assert.deepEqual(plan.places, []);
    assert.deepEqual(plan.hotels, []);
});

test('export & import JSON round-trip preserves trips, handles single trip, rejects invalid JSON, and merges by id', () => {
    const planA = manualFactory.createManualTripPlan({
        origin: 'HN', destination: 'Đà Nẵng', departDate: '2026-12-20', returnDate: '2026-12-21', days: 2, adults: 2, children: 0
    }, 'vi');
    const planB = { ...planA, id: 'trip-b', headline: 'Plan B', updatedAt: '2026-12-25T10:00:00.000Z' };

    const rawBundle = transfer.serializeTripsExport([planA, planB]);
    const parsedBundle = transfer.parseImportedTrips(rawBundle);
    assert.equal(parsedBundle.isOk, true);
    assert.equal(parsedBundle.trips.length, 2);

    const rawSingle = transfer.serializeSingleTripExport(planA);
    const parsedSingle = transfer.parseImportedTrips(rawSingle);
    assert.equal(parsedSingle.isOk, true);
    assert.equal(parsedSingle.trips.length, 1);

    const badJson = transfer.parseImportedTrips('{not-json');
    assert.equal(badJson.isOk, false);
    assert.equal(badJson.errorKey, 'io.errInvalidJson');

    const emptySchema = transfer.parseImportedTrips(JSON.stringify({ version: 1, trips: [{ bad: true }] }));
    assert.equal(emptySchema.isOk, false);
    assert.equal(emptySchema.errorKey, 'io.errNoTrips');

    const updatedA = { ...planA, headline: 'Updated A', updatedAt: '2026-12-26T10:00:00.000Z' };
    const merged = transfer.mergeTrips([planA, planB], [updatedA]);
    assert.equal(merged.length, 2);
    assert.equal(merged[0].id, planA.id);
    assert.equal(merged[0].headline, 'Updated A');

    const staleA = { ...planA, headline: 'Stale Cloud A', updatedAt: '2026-12-20T10:00:00.000Z' };
    const mergedKeepNewer = transfer.mergeTrips([updatedA], [staleA]);
    assert.equal(mergedKeepNewer.length, 1);
    assert.equal(mergedKeepNewer[0].headline, 'Updated A');

    const withTombstone = transfer.mergeTrips([], [updatedA], { [planA.id]: '2026-12-27T00:00:00.000Z' });
    assert.equal(withTombstone.length, 0);
});
