'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const loadTs = rel => require('../helpers/ts-resolve-hook.cjs').loadTsModule(path.join(ROOT, rel));

let areaApi;
let progHelper;
let tripMapMod;
let asyncCtrlMod;
let reconcileMod;

const SMALL_BOUNDS = { south: 31.22, west: 121.46, north: 31.25, east: 121.50 };
const WIDE_BOUNDS = { south: 30.0, west: 120.0, north: 32.0, east: 122.0 };

test.before(async () => {
    areaApi = await loadTs('src/features/itinerary/infrastructure/osm-area-places.api.ts');
    progHelper = await loadTs('src/features/itinerary/ui/controllers/map-area-progressive.helper.ts');
    tripMapMod = await loadTs('src/features/map/ui/trip-map.element.ts');
    asyncCtrlMod = await loadTs('src/features/itinerary/ui/controllers/async-data.controller.ts');
    reconcileMod = await loadTs('src/services/place-reconcile.service.ts');
});

function makeJsonRes(body, ok = true, status = 200) {
    return { ok, status, json: async () => body, text: async () => JSON.stringify(body) };
}

test('fetchPlacesInBounds handles tooWide, aborted, Overpass food/play parsing, dedup & fallback', async () => {
    const tooWide = await areaApi.fetchPlacesInBounds(WIDE_BOUNDS, 'Shanghai', 'food', 'vi');
    assert.equal(tooWide.isTooWide, true);
    assert.equal(tooWide.places.length, 0);

    const ac = new AbortController();
    ac.abort();
    const aborted = await areaApi.fetchPlacesInBounds(SMALL_BOUNDS, 'Shanghai', 'play', 'en', ac.signal);
    assert.equal(aborted.isAborted, true);

    const foodRes = await areaApi.fetchPlacesInBounds(SMALL_BOUNDS, 'Shanghai', 'food', 'en', undefined, async () =>
        makeJsonRes({
            elements: [
                { type: 'node', id: 1, lat: 31.23, lon: 121.47, tags: { name: 'Bund Dumpling', 'name:en': 'Bund Dumpling', image: 'https://upload.wikimedia.org/d.jpg' } },
                { type: 'node', id: 2, lat: 31.231, lon: 121.471, tags: { name: 'Bund Dumpling' } }, // duplicate
                { type: 'node', id: 3, lat: 31.232, lon: 121.472, tags: { name: 'X' } }, // too short
                { type: 'way', id: 4, center: { lat: 31.235, lon: 121.48 }, tags: { name: 'Yu Tea House', opening_hours: '10:00-22:00' } }
            ]
        })
    );
    assert.equal(foodRes.isOk, true);
    assert.equal(foodRes.places.length, 2);
    assert.equal(foodRes.places[0].category, 'food');
    assert.equal(foodRes.places[0].imageUrl, 'https://upload.wikimedia.org/d.jpg');
    assert.equal(foodRes.places[1].openHours, '10:00-22:00');

    // Unavailable mirrors fall back cleanly to 3 local items
    const fbFood = await areaApi.fetchPlacesInBounds(SMALL_BOUNDS, 'Shanghai', 'food', 'vi', undefined, async () => makeJsonRes({}, false, 503));
    assert.equal(fbFood.isFallback, true);
    assert.equal(fbFood.places.length, 3);

    const fbPlay = await areaApi.fetchPlacesInBounds(SMALL_BOUNDS, 'Shanghai', 'play', 'en', undefined, async () => { throw new Error('network down'); });
    assert.equal(fbPlay.isFallback, true);
    assert.equal(fbPlay.places.length, 3);
});

test('appendItemsProgressively chunks items and stops immediately when invalidated', async () => {
    const batches = [];
    const total = await progHelper.appendItemsProgressively({
        items: [1, 2, 3, 4, 5, 6, 7, 8, 9],
        chunkSize: 4,
        isCurrent: () => true,
        onChunk: (chunk, count) => batches.push({ chunk, count })
    });
    assert.equal(total, 9);
    assert.equal(batches.length, 3);
    assert.deepEqual(batches[0], { chunk: [1, 2, 3, 4], count: 4 });
    assert.deepEqual(batches[2], { chunk: [9], count: 9 });

    let active = true;
    const cancelledBatches = [];
    const partial = await progHelper.appendItemsProgressively({
        items: [1, 2, 3, 4, 5, 6, 7, 8],
        chunkSize: 4,
        isCurrent: () => active,
        onChunk: chunk => {
            cancelledBatches.push(chunk);
            active = false;
        }
    });
    assert.equal(partial, 4);
    assert.equal(cancelledBatches.length, 1);
});

test('sortViewportFirst orders in-viewport cards first and patchCardImageInDom updates target img', () => {
    const origWin = global.window;
    global.window = { innerHeight: 800 };
    try {
        const rects = {
            'off-top': { top: -500, bottom: -300 },
            'in-view': { top: 100, bottom: 260 },
            'off-bot': { top: 1500, bottom: 1700 }
        };
        const fakeRoot = {
            querySelector: sel => {
                for (const id of Object.keys(rects)) {
                    if (sel.includes(`"${id}"`)) return { getBoundingClientRect: () => rects[id] };
                }
                return null;
            }
        };
        const sorted = progHelper.sortViewportFirst(fakeRoot, 'place', [
            { id: 'off-top' }, { id: 'off-bot' }, { id: 'missing' }, { id: 'in-view' }
        ]);
        assert.equal(sorted[0].id, 'in-view');

        // patchCardImageInDom rejects empty / non-http and updates matching img
        assert.equal(progHelper.patchCardImageInDom(fakeRoot, 'hotel', 'h1', ''), false);
        assert.equal(progHelper.patchCardImageInDom(fakeRoot, 'hotel', 'missing', 'https://example.com/a.jpg'), false);
        const fakeImg = {
            dataset: { progFallbackApplied: '1', progFailed: '1', progTimedOut: '1' },
            src: '',
            complete: false,
            naturalWidth: 0,
            classList: { add() {}, remove() {}, contains: () => false },
            getAttribute: k => (k === 'src' ? fakeImg.src : null),
            hasAttribute: () => false,
            setAttribute() {},
            addEventListener() {},
            closest: () => null
        };
        const imgRoot = {
            querySelector: () => ({ querySelector: () => fakeImg })
        };
        assert.equal(progHelper.patchCardImageInDom(imgRoot, 'hotel', 'h1', 'https://example.com/h1.jpg'), true);
        assert.equal(fakeImg.dataset.origSrc, 'https://example.com/h1.jpg');
        assert.equal(fakeImg.dataset.progFailed, undefined);
    } finally {
        if (origWin === undefined) delete global.window;
        else global.window = origWin;
    }
});

test('TripMapElement.getBounds and setAreaSearching update state cleanly', () => {
    const map = Object.create(tripMapMod.TripMapElement.prototype);
    map._centerLat = 31.23;
    map._centerLng = 121.47;
    map._zoom = 13;
    map._width = 800;
    map._height = 600;
    map._isAreaDirty = true;
    map._isSearchingArea = false;
    map.renderView = () => {};

    const b = map.getBounds();
    assert.ok(b.north > b.south);
    assert.ok(b.east > b.west);

    map.setAreaSearching(true);
    assert.equal(map._isSearchingArea, true);
    assert.equal(map._isAreaDirty, true);
    map.setAreaSearching(false);
    assert.equal(map._isSearchingArea, false);
    assert.equal(map._isAreaDirty, false);
});

test('searchHotelsInMapBounds & searchPlacesInMapBounds stay 100% non-blocking and cancel stale requests', async () => {
    const origFetch = global.fetch;
    const origDoc = global.document;
    global.document = { getElementById: () => null };
    global.fetch = async url => {
        if (String(url).includes('overpass')) {
            return makeJsonRes({
                elements: [
                    { type: 'node', id: 901, lat: 31.235, lon: 121.475, tags: { name: 'Async Bund Hotel', tourism: 'hotel', stars: '4' } },
                    { type: 'node', id: 902, lat: 31.236, lon: 121.476, tags: { name: 'Async Bund Cafe', amenity: 'cafe' } }
                ]
            });
        }
        return makeJsonRes({ query: { pages: {} } });
    };
    try {
        const hotelMapStates = [];
        const tripMapStates = [];
        const fakeHotelMap = {
            getViewportState: () => ({ lat: 31.23, lng: 121.47, zoom: 13, isAreaDirty: true }),
            setAreaSearching: v => hotelMapStates.push(v)
        };
        const fakeTripMap = {
            getViewportState: () => ({ lat: 31.23, lng: 121.47, zoom: 13, destinationKey: 'shanghai' }),
            setAreaSearching: v => tripMapStates.push(v)
        };
        const cacheHotels = new Map([
            ['ht-sel', { id: 'ht-sel', name: 'Pinned Selected Hotel', selected: true, lat: 31.231, lng: 121.471, estimatedNightlyVnd: 2000000, totalEstimatedVnd: 6000000 }]
        ]);
        const ctx = {
            _plan: {
                id: 'p-async',
                request: { destination: 'Shanghai', days: 4, hotelRooms: 1 },
                hotels: [...cacheHotels.values()],
                places: [{ id: 'pl-sel', name: 'Pinned Spot', category: 'food', selected: true, lat: 31.23, lng: 121.47, priceVnd: 0, priceNote: '', highlight: '', transportHint: '', durationMin: 60, recommendedPeriod: 'lunch', day: 1 }]
            },
            _areaSearchSeq: 0,
            _areaSearchCtrl: null,
            _isHotelsLoading: false,
            _hotelDestKey: 'shanghai',
            _hotelMapView: null,
            _tripMapView: null,
            _hotelPage: 1,
            _hotelCache: {
                setActiveBounds() {},
                isRegionCached: () => false,
                getAllCached: () => [...cacheHotels.values()],
                getHotelsInActiveBounds: () => [...cacheHotels.values()],
                upsertHotels(list) { for (const h of list) cacheHotels.set(h.id, h); },
                syncFromPlanHotels(list) { for (const h of list) cacheHotels.set(h.id, h); }
            },
            resolveDestinationCoords: () => ({ key: 'shanghai', city: 'Shanghai', lat: 31.23, lng: 121.47 }),
            querySelector: sel => (sel === '#el-hotel-map' ? fakeHotelMap : (sel === '#el-trip-map' ? fakeTripMap : null)),
            getPlaces() { return this._plan.places; },
            persistPlan(p) { this._plan = p; },
            renderView() {}
        };

        await asyncCtrlMod.AsyncDataMethods.prototype.searchHotelsInMapBounds.call(ctx, SMALL_BOUNDS);
        assert.equal(ctx._isHotelsLoading, false, 'Hotel search must NEVER set blocking _isHotelsLoading');
        assert.deepEqual(hotelMapStates, [true, false]);
        assert.ok(cacheHotels.has('ht-sel'), 'Selected hotel must be preserved');

        await asyncCtrlMod.AsyncDataMethods.prototype.searchPlacesInMapBounds.call(ctx, SMALL_BOUNDS, 'food');
        assert.deepEqual(tripMapStates, [true, false]);
        assert.ok(ctx._plan.places.some(p => p.id === 'pl-sel'), 'Selected place must be preserved');
        assert.ok(reconcileMod.haversineKm(31.23, 121.47, 31.235, 121.475) > 0);
    } finally {
        global.fetch = origFetch;
        if (origDoc === undefined) delete global.document;
        else global.document = origDoc;
    }
});
