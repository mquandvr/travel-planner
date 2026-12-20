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

const mod = loadTs('src/features/hotel/domain/hotel-bounds-cache.helper.ts');

const REGION_A = { south: 31.20, west: 121.45, north: 31.25, east: 121.50 };
const REGION_B = { south: 31.26, west: 121.52, north: 31.30, east: 121.58 };

test('boundsContains & isBoundsCoveredBySearched check exact lat/lng and padded coverage', () => {
    assert.equal(mod.boundsContains(REGION_A, 31.23, 121.47), true);
    assert.equal(mod.boundsContains(REGION_A, 31.28, 121.47), false);
    assert.equal(mod.boundsContains(REGION_A, undefined, 121.47), false);

    assert.equal(mod.isBoundsCoveredBySearched(REGION_A, [REGION_A]), true);
    assert.equal(mod.isBoundsCoveredBySearched(REGION_B, [REGION_A]), false);
    assert.equal(
        mod.isBoundsCoveredBySearched(
            { south: 31.205, west: 121.455, north: 31.245, east: 121.495 },
            [REGION_A]
        ),
        true
    );
});

test('HotelBoundsCache separates master cache from activeSearchBounds and surfaces out-of-bounds selection', () => {
    const cache = new mod.HotelBoundsCache();
    const hA1 = { id: 'ht-a1', name: 'Bund Hotel', lat: 31.23, lng: 121.48, selected: true };
    const hA2 = { id: 'ht-a2', name: 'Nanjing Road Inn', lat: 31.235, lng: 121.47, selected: false };
    const hB1 = { id: 'ht-b1', name: 'Pudong North Hotel', lat: 31.28, lng: 121.55, selected: false };

    cache.resetForDestination('thuong-hai', [hA1, hA2]);
    cache.setActiveBounds(REGION_A);
    cache.upsertHotels([hA1, hA2], REGION_A);

    assert.equal(cache.getAllCached().length, 2);
    assert.equal(cache.getHotelsInActiveBounds().length, 2);
    assert.equal(cache.getSelectedOutsideActiveBounds().length, 0);

    // Move to Region B and fetch/upsert new hotel (no duplicate in master cache)
    cache.setActiveBounds(REGION_B);
    cache.upsertHotels([hB1], REGION_B);

    assert.equal(cache.getAllCached().length, 3);
    assert.deepEqual(cache.getHotelsInActiveBounds().map(h => h.id), ['ht-b1']);
    assert.deepEqual(cache.getSelectedOutsideActiveBounds().map(h => h.id), ['ht-a1']);

    // Panning back to Region A hits cache without calling API
    assert.equal(cache.isRegionCached(REGION_A), true);
    assert.equal(cache.isRegionCached({ south: 31.40, west: 121.70, north: 31.45, east: 121.75 }), false);
    cache.setActiveBounds(REGION_A);
    assert.deepEqual(cache.getHotelsInActiveBounds().map(h => h.id).sort(), ['ht-a1', 'ht-a2']);
    assert.equal(cache.getSelectedOutsideActiveBounds().length, 0);
});
