'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const origImage = global.Image;
const origFetch = global.fetch;
const origLs = global.localStorage;
const origNav = global.navigator;

let mediaMod;
let cacheMod;
let imgHelperMod;
let progMod;
let syncCtrl;
let syncHelper;

test.before(async () => {
    mediaMod = await loadTsModule(path.join(ROOT, 'src/features/itinerary/domain/place-media.helper.ts'));
    cacheMod = await loadTsModule(path.join(ROOT, 'src/services/place-image-cache.helper.ts'));
    imgHelperMod = await loadTsModule(path.join(ROOT, 'src/services/place-image.helper.ts'));
    progMod = await loadTsModule(path.join(ROOT, 'src/common/ui/image-progressive-loader.ts'));
    syncCtrl = await loadTsModule(path.join(ROOT, 'src/features/itinerary/ui/controllers/place-image-sync.controller.ts'));
    syncHelper = await loadTsModule(path.join(ROOT, 'src/features/itinerary/ui/controllers/place-image-sync.helper.ts'));
});

test.afterEach(() => {
    global.Image = origImage;
    global.fetch = origFetch;
    if (origLs === undefined) delete global.localStorage;
    else global.localStorage = origLs;
    if (origNav === undefined) delete global.navigator;
    else Object.defineProperty(global, 'navigator', { value: origNav, configurable: true, writable: true });
    cacheMod.clearPlaceImageCache();
    progMod.resetProgressiveImageCache();
});

test('place-media, preloadImageUrls, place-image-cache & place-image.helper cover remaining edge branches', async () => {
    assert.equal(mediaMod.normalizeEntityNameKey(), '');
    assert.equal(mediaMod.resolveItemDisplayImage({ id: 'nameless' }, null), '');
    assert.equal(mediaMod.resolveItemDisplayImage({ id: 'nameless' }, { request: {}, places: [], hotels: [] }), '');

    const created = [];
    global.Image = class FakeImg {
        constructor() { created.push(this); this.src = ''; this.decoding = ''; }
    };
    progMod.preloadImageUrls(['', '   ', 'https://example.com/edge-ok.jpg']);
    assert.equal(created.length, 1);

    // localStorage returning JSON 'null' hits `lsBag || {}` fallback in findCachedPlaceImageUrlSync
    global.localStorage = {
        getItem: () => 'null',
        setItem() {},
        removeItem() {}
    };
    assert.equal(cacheMod.findCachedPlaceImageUrlSync('No Entry', 'Shanghai', Date.now()), '');

    // enrichPlacesWithRealImages with cleanPrimary present while images[] is empty (hits cleanPrimary ? [cleanPrimary] : [])
    global.fetch = async () => ({ ok: true, status: 200, json: async () => ({ query: { pages: {} }, search: [] }) });
    const out = await imgHelperMod.enrichPlacesWithRealImages(
        [
            { id: 'p-prim', name: 'Primary Only', category: 'play', imageUrl: 'https://example.com/prim.jpg', images: [] },
            { id: 'p-none', name: 'Empty Spot', category: 'play', imageUrl: '', images: [] }
        ],
        'Shanghai',
        {},
        { concurrency: 2 },
        2
    );
    assert.deepEqual(out[0].images, ['https://example.com/prim.jpg']);
    assert.deepEqual(out[1].images, []);
});

test('place-image-sync.helper covers undefined arrays and all 5 block photo fallback tiers', () => {
    const emptyApplied = syncHelper.applyResolvedPlacePhotos({ id: 'empty', request: {} }, new Map(), new Map());
    assert.deepEqual(emptyApplied.places, []);
    assert.deepEqual(emptyApplied.hotels, []);
    assert.deepEqual(emptyApplied.itinerary, []);

    assert.deepEqual(syncHelper.collectPlanPreloadImageUrls({ id: 'empty', request: {} }), []);
    assert.deepEqual(syncHelper.buildEnrichImageTasks({ id: 'empty', request: {} }, []), []);

    const plan = {
        id: 'tiers',
        request: { destination: 'Shanghai' },
        places: [{ id: 'pl-1', name: 'Named Spot', category: 'play', imageUrl: 'https://example.com/named-spot.jpg', images: [] }],
        hotels: [{ id: 'ht-1', name: 'Named Hotel', imageUrl: 'https://example.com/named-hotel.jpg', images: [] }],
        itinerary: [{
            day: 1,
            blocks: [
                { placeId: 'ht-1', place: 'Alias Hotel' },
                { place: 'Named Spot' },
                { place: 'Named Hotel' },
                { place: 'Unlinked Block' },
                { place: '' }
            ]
        }]
    };
    const applied = syncHelper.applyResolvedPlacePhotos(
        plan,
        new Map(),
        new Map([['ht-1', ['https://example.com/ht-resolved.jpg']]]),
        new Map([['unlinked block', ['https://example.com/blk-resolved.jpg']]])
    );
    const blocks = applied.itinerary[0].blocks;
    assert.equal(blocks[0].imageUrl, 'https://example.com/ht-resolved.jpg');
    assert.equal(blocks[1].imageUrl, 'https://example.com/named-spot.jpg');
    assert.equal(blocks[2].imageUrl, 'https://example.com/named-hotel.jpg');
    assert.deepEqual(blocks[2].images, ['https://example.com/named-hotel.jpg', 'https://example.com/ht-resolved.jpg']);
    assert.equal(blocks[3].imageUrl, 'https://example.com/blk-resolved.jpg');
    assert.equal(blocks[4].imageUrl, undefined);
});

test('place-image-sync.controller covers debounce flush timer, empty dest, missing hotels array, and catch branches', async () => {
    let callIdx = 0;
    global.fetch = async url => {
        callIdx++;
        const isSlow = String(url).toLowerCase().includes('slow');
        if (isSlow) await new Promise(r => setTimeout(r, 150));
        const fname = isSlow ? 'Slow_Spot_Shanghai.jpg' : 'Fast_Spot_Shanghai.jpg';
        return {
            ok: true,
            status: 200,
            json: async () => ({
                query: {
                    pages: {
                        1: {
                            title: `File:${fname}`,
                            imageinfo: [{ thumburl: `https://upload.wikimedia.org/wikipedia/commons/thumb/a/b/${fname}/640px-${fname}`, url: `https://upload.wikimedia.org/wikipedia/commons/a/b/${fname}`, width: 800, height: 600, mime: 'image/jpeg' }]
                        }
                    }
                }
            })
        };
    };

    // Debounce flush timer fires (> 120ms) while second priority item is still in flight
    let renderCount = 0;
    const viewDebounced = {
        _plan: {
            id: 'p-debounce',
            request: { destination: '' },
            places: [
                { id: 'p-fast', name: 'Fast Spot', category: 'play', lat: 31.24, lng: 121.49, selected: true, images: [] },
                { id: 'p-slow', name: 'Slow Spot', category: 'play', lat: 31.25, lng: 121.50, selected: true, images: [] }
            ],
            hotels: [],
            itinerary: [{ day: 1, blocks: [{ placeId: 'p-fast', place: 'Fast Spot' }, { placeId: 'p-slow', place: 'Slow Spot' }] }]
        },
        _hotelCache: { syncFromPlanHotels() {} },
        getPlaces() { return this._plan?.places || []; },
        persistPlan(u) { this._plan = u; },
        renderView() { renderCount++; }
    };
    await syncCtrl.enrichMissingPlanImages(viewDebounced);
    assert.ok(renderCount >= 1 && callIdx >= 1);

    // enrichMissingPlanImages catch block with pending flushTimer cleared
    const viewCatch = {
        _plan: {
            id: 'p-catch',
            request: { destination: '' },
            places: [{ id: 'p-c1', name: 'Catch Spot', category: 'play', lat: 31.24, lng: 121.49, selected: true, images: [] }],
            hotels: [],
            itinerary: [{ day: 1, blocks: [{ placeId: 'p-c1', place: 'Catch Spot' }] }]
        },
        _hotelCache: { syncFromPlanHotels() {} },
        getPlaces() { return this._plan?.places || []; },
        persistPlan() { throw new Error('persist boom'); },
        renderView() {}
    };
    await syncCtrl.enrichMissingPlanImages(viewCatch);

    // enrichSinglePlaceImage with undefined hotels, rich place (>= 3 photos), empty destination, and catch block
    const viewNoHotels = {
        _plan: {
            id: 'p-nh',
            request: { destination: '' },
            places: [{ id: 'p-full', name: 'Full', images: ['https://a.test/1.jpg', 'https://a.test/2.jpg', 'https://a.test/3.jpg'] }]
        },
        _hotelCache: { syncFromPlanHotels() {} },
        getPlaces() { return this._plan?.places || []; },
        persistPlan() {},
        renderView() {}
    };
    await syncCtrl.enrichSinglePlaceImage(viewNoHotels, 'missing-hotel');
    await syncCtrl.enrichSinglePlaceImage(viewNoHotels, 'p-full');

    const viewSingleCatch = {
        _plan: {
            id: 'p-sc',
            request: { destination: '' },
            places: [{ id: 'p-err', name: 'Fast Spot', category: 'play', lat: 31.24, lng: 121.49, images: [] }],
            hotels: []
        },
        _hotelCache: { syncFromPlanHotels() {} },
        getPlaces() { return this._plan?.places || []; },
        persistPlan() { throw new Error('single persist boom'); },
        renderView() {}
    };
    await syncCtrl.enrichSinglePlaceImage(viewSingleCatch, 'p-err');
});
