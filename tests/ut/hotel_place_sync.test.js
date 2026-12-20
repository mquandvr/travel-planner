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

const syncHelper = loadTs('src/features/itinerary/domain/hotel-place-sync.helper.ts');

test('toggling a non-hotel place leaves hotels array untouched', () => {
    const hotels = [{ id: 'h1', name: 'Ocean Hotel', selected: true, estimatedNightlyVnd: 1500000 }];
    const foodPlace = { id: 'p-food-1', name: 'My Quang', category: 'food', selected: true, day: 1 };
    const playPlace = { id: 'p-play-1', name: 'Dragon Bridge', category: 'play', selected: false, day: 1 };

    assert.equal(syncHelper.syncHotelSelectionFromPlaces(hotels, foodPlace, false), hotels);
    assert.equal(syncHelper.syncHotelSelectionFromPlaces(hotels, playPlace, true), hotels);
});

test('toggling a hotel place matching pl-ht-<id> or normalized name updates hotel selected flag', () => {
    const hotels = [
        { id: 'h1', name: 'Ocean Hotel', area: 'My Khe', selected: false, estimatedNightlyVnd: 1500000 },
        { id: 'h2', name: 'River Suites', area: 'Han River', selected: true, estimatedNightlyVnd: 2200000 }
    ];

    const byId = syncHelper.syncHotelSelectionFromPlaces(
        hotels,
        { id: 'pl-ht-h1', name: 'Ocean Hotel Renamed', category: 'hotel', area: 'My Khe' },
        true
    );
    assert.notEqual(byId, hotels);
    assert.equal(byId[0].selected, true);
    assert.equal(byId[1].selected, true);

    const byName = syncHelper.syncHotelSelectionFromPlaces(
        byId,
        { id: 'custom-99', name: '  river suites  ', category: 'hotel', area: 'Han River' },
        false
    );
    assert.equal(byName[0].selected, true);
    assert.equal(byName[1].selected, false);
});

test('selecting a custom hotel place not yet in hotels appends a valid HotelOption', () => {
    const hotels = [
        { id: 'h1', name: 'Ocean Hotel', area: 'My Khe', selected: false, estimatedNightlyVnd: 1500000 }
    ];
    const customPlace = {
        id: 'pl-custom-42',
        name: 'Boutique Hillside Villa',
        category: 'hotel',
        area: 'Son Tra',
        address: '12 Hoang Sa',
        lat: 16.09,
        lng: 108.25,
        priceVnd: 1850000,
        highlight: 'Quiet sea view'
    };

    const next = syncHelper.syncHotelSelectionFromPlaces(hotels, customPlace, true);
    assert.equal(next.length, 2);
    const added = next[1];
    assert.equal(added.selected, true);
    assert.equal(added.name, 'Boutique Hillside Villa');
    assert.equal(added.area, 'Son Tra');
    assert.equal(added.address, '12 Hoang Sa');
    assert.equal(added.lat, 16.09);
    assert.equal(added.lng, 108.25);
    assert.equal(added.estimatedNightlyVnd, 1850000);

    // Deselecting an unknown hotel place should not append anything
    const untouched = syncHelper.syncHotelSelectionFromPlaces(hotels, customPlace, false);
    assert.equal(untouched, hotels);
});
