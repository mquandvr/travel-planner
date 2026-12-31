'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const loadTs = rel => require('../helpers/ts-resolve-hook.cjs').loadTsModule(path.join(ROOT, rel));

const SMALL_BOUNDS = { south: 31.22, west: 121.46, north: 31.25, east: 121.50 };
const WIDE_BOUNDS = { south: 30.0, west: 120.0, north: 32.0, east: 122.0 };

function makeJsonRes(body, ok = true, status = 200) {
    return { ok, status, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body) };
}

test('address-enrichment.helper enriches missing place & hotel street addresses and guards early returns', async () => {
    const addrMod = await loadTs('src/features/itinerary/ui/controllers/address-enrichment.helper.ts');
    const origFetch = global.fetch;
    global.fetch = async () => makeJsonRes({
        display_name: '123 Nanjing East Road, Huangpu, Shanghai, China',
        address: { house_number: '123', road: 'Nanjing East Road', suburb: 'Huangpu', city: 'Shanghai', country: 'China' }
    });
    try {
        let persisted = null;
        let rendered = 0;
        let recomputed = 0;
        const hotels = [
            { id: 'h1', name: 'Bund Inn', area: 'Shanghai', address: 'Shanghai', lat: 31.233, lng: 121.475 },
            { id: 'h-full', name: 'Full Hotel', area: 'Huangpu', address: '88 Nanjing Rd, Huangpu, Shanghai', lat: 31.233, lng: 121.475 }
        ];
        const places = [
            { id: 'pl-ht-h1', name: 'Bund Inn', category: 'hotel', area: 'Shanghai', address: 'Shanghai', lat: 31.233, lng: 121.475, priceVnd: 0, priceNote: '', highlight: '', transportHint: '', durationMin: 30, recommendedPeriod: 'morning', selected: true, day: 1 },
            { id: 'pl-f1', name: 'Soup Spot', category: 'food', area: 'Shanghai', address: 'Shanghai', lat: 31.234, lng: 121.476, priceVnd: 0, priceNote: '', highlight: '', transportHint: '', durationMin: 60, recommendedPeriod: 'lunch', selected: true, day: 1 }
        ];
        const view = {
            _plan: {
                id: 'p-addr',
                request: { destination: 'Shanghai' },
                hotels,
                places,
                itinerary: [{ day: 1, date: '2027-01-03', title: 'D1', blocks: [{ time: '10:00', place: 'Bund Inn', placeId: 'pl-ht-h1' }, { time: '12:00', place: 'Soup Spot', placeId: 'pl-f1' }] }]
            },
            _hotelCache: { getAllCached: () => hotels, syncFromPlanHotels() {} },
            getPlaces() { return this._plan.places; },
            persistPlan(p) { persisted = p; this._plan = p; },
            recomputeRoutes() { recomputed++; },
            renderView() { rendered++; }
        };

        await addrMod.enrichPlaceAddressForView(view, '');
        await addrMod.enrichPlaceAddressForView(view, 'missing');
        await addrMod.enrichPlaceAddressForView(view, 'pl-ht-h1');
        assert.ok(persisted.places[0].address.includes('123'));
        assert.ok(rendered >= 1 && recomputed >= 1);

        await addrMod.enrichPlaceAddressForView(view, 'pl-f1');
        assert.ok(persisted.places[1].address.includes('123'));

        await addrMod.enrichHotelAddressForView(view, '');
        await addrMod.enrichHotelAddressForView(view, 'h-full');
        view._plan.hotels[0].address = 'Shanghai';
        await addrMod.enrichHotelAddressForView(view, 'h1');
        assert.ok(persisted.hotels[0].address.includes('123'));
    } finally {
        global.fetch = origFetch;
    }
});

test('async-data.controller covers cache hit, tooWide, unavailable, empty & refreshWeather branches', async () => {
    const asyncCtrl = await loadTs('src/features/itinerary/ui/controllers/async-data.controller.ts');
    const origDoc = global.document;
    const origNav = global.navigator;
    const origFetch = global.fetch;
    global.document = { getElementById: () => null };
    try {
        const makeCtx = overrides => ({
            _plan: {
                id: 'p-async-2',
                request: { origin: 'TP. Hồ Chí Minh', destination: 'Shanghai', departDate: '2027-01-03', returnDate: '2027-01-05', days: 3, hotelRooms: 1 },
                hotels: [], places: [], itinerary: []
            },
            _areaSearchSeq: 0, _areaSearchCtrl: null, _hotelDestKey: 'shanghai',
            _hotelMapView: null, _tripMapView: null, _hotelPage: 1, _isWeatherLoading: false,
            _hotelCache: {
                setActiveBounds() {}, isRegionCached: () => false,
                getAllCached: () => [], getHotelsInActiveBounds: () => [],
                upsertHotels() {}, syncFromPlanHotels() {}
            },
            resolveDestinationCoords: () => ({ key: 'shanghai', city: 'Shanghai', lat: 31.23, lng: 121.47 }),
            querySelector: () => ({ getViewportState: () => ({ lat: 31.23, lng: 121.47, zoom: 13, isAreaDirty: false }), setAreaSearching() {} }),
            getPlaces() { return this._plan.places; },
            persistPlan(p) { this._plan = p; },
            renderView() {},
            ...overrides
        });

        // Cache hit branch
        const cacheCtx = makeCtx({ _hotelCache: { setActiveBounds() {}, isRegionCached: () => true, getAllCached: () => [], getHotelsInActiveBounds: () => [], upsertHotels() {}, syncFromPlanHotels() {} } });
        await asyncCtrl.AsyncDataMethods.prototype.searchHotelsInMapBounds.call(cacheCtx, SMALL_BOUNDS);

        // tooWide branches
        await asyncCtrl.AsyncDataMethods.prototype.searchHotelsInMapBounds.call(makeCtx(), WIDE_BOUNDS);
        await asyncCtrl.AsyncDataMethods.prototype.searchPlacesInMapBounds.call(makeCtx(), WIDE_BOUNDS, 'play');

        // Empty overpass responses
        global.fetch = async () => makeJsonRes({ elements: [] });
        await asyncCtrl.AsyncDataMethods.prototype.searchPlacesInMapBounds.call(makeCtx(), SMALL_BOUNDS, 'play');

        // refreshWeather: offline, online success, online error
        Object.defineProperty(global, 'navigator', { value: { onLine: false }, configurable: true, writable: true });
        await asyncCtrl.AsyncDataMethods.prototype.refreshWeather.call(makeCtx(), true);
        Object.defineProperty(global, 'navigator', { value: { onLine: true }, configurable: true, writable: true });
        global.fetch = async () => makeJsonRes({ daily: { time: ['2027-01-03'], temperature_2m_max: [20], temperature_2m_min: [10], precipitation_probability_max: [20], weathercode: [1] } });
        await asyncCtrl.AsyncDataMethods.prototype.refreshWeather.call(makeCtx(), true);
        global.fetch = async () => { throw new Error('offline'); };
        await asyncCtrl.AsyncDataMethods.prototype.refreshWeather.call(makeCtx(), true);
    } finally {
        global.fetch = origFetch;
        if (origDoc === undefined) delete global.document;
        else global.document = origDoc;
        if (origNav === undefined) delete global.navigator;
        else Object.defineProperty(global, 'navigator', { value: origNav, configurable: true, writable: true });
    }
});

test('map-area-progressive.helper nextFrame uses rAF and enrichAreaItemsSequentially updates hotel & place', async () => {
    const prog = await loadTs('src/features/itinerary/ui/controllers/map-area-progressive.helper.ts');
    const origRaf = global.requestAnimationFrame;
    const origFetch = global.fetch;
    global.requestAnimationFrame = fn => setTimeout(() => fn(0), 0);
    global.fetch = async () => makeJsonRes({
        query: {
            pages: {
                1: { title: 'Peace Hotel', coordinates: [{ lat: 31.24, lon: 121.49 }], thumbnail: { source: 'https://upload.wikimedia.org/Peace_Hotel_Shanghai.jpg' } },
                2: { title: 'The Bund', coordinates: [{ lat: 31.24, lon: 121.49 }], thumbnail: { source: 'https://upload.wikimedia.org/The_Bund_Shanghai.jpg' } }
            }
        }
    });
    try {
        let chunks = 0;
        await prog.appendItemsProgressively({ items: [1, 2, 3, 4, 5], chunkSize: 2, isCurrent: () => true, onChunk: () => { chunks++; } });
        assert.equal(chunks, 3);

        const view = {
            _areaSearchSeq: 1,
            _plan: {
                id: 'p-seq',
                hotels: [{ id: 'h-seq', name: 'Peace Hotel', area: 'Bund', lat: 31.24, lng: 121.49, images: [] }],
                places: [{ id: 'pl-seq', name: 'The Bund', category: 'play', area: 'Bund', lat: 31.24, lng: 121.49, priceVnd: 0, priceNote: '', highlight: '', transportHint: '', durationMin: 60, recommendedPeriod: 'evening', selected: true, day: 1, images: [] }]
            },
            _hotelCache: { syncFromPlanHotels() {} },
            persistPlan(u) { this._plan = u; },
            querySelector: () => null
        };
        await prog.enrichAreaItemsSequentially({ view, startPlanId: 'p-seq', seq: 1, kind: 'hotel', items: view._plan.hotels, destination: 'Shanghai', osmTagsById: {} });
        await prog.enrichAreaItemsSequentially({ view, startPlanId: 'p-seq', seq: 1, kind: 'place', items: view._plan.places, destination: 'Shanghai', osmTagsById: {} });
        await prog.enrichAreaItemsSequentially({ view, startPlanId: 'p-seq', seq: 1, kind: 'hotel', items: [], destination: 'Shanghai', osmTagsById: {} });
    } finally {
        global.fetch = origFetch;
        if (origRaf === undefined) delete global.requestAnimationFrame;
        else global.requestAnimationFrame = origRaf;
    }
});

test('trip-map invalidateSize({ fitBounds }) & #btn-tmap-search-area render/click + osm-area-places mid-loop abort', async () => {
    const tripMapMod = await loadTs('src/features/map/ui/trip-map.element.ts');
    const areaApi = await loadTs('src/features/itinerary/infrastructure/osm-area-places.api.ts');

    const ac = new AbortController();
    const abortedMid = await areaApi.fetchPlacesInBounds(SMALL_BOUNDS, 'Shanghai', 'food', 'vi', ac.signal, async () => {
        ac.abort();
        throw new Error('aborted');
    });
    assert.equal(abortedMid.isAborted, true);

    // Abort right after first mirror fails without throwing (covers lines 108-109)
    const ac2 = new AbortController();
    let mirrorHit = 0;
    const abortedMirror = await areaApi.fetchPlacesInBounds(SMALL_BOUNDS, 'Shanghai', 'food', 'vi', ac2.signal, async () => {
        mirrorHit++;
        ac2.abort();
        return makeJsonRes({}, false, 503);
    });
    assert.equal(abortedMirror.isAborted, true);
    assert.equal(mirrorHit, 1);

    const map = Object.create(tripMapMod.TripMapElement.prototype);
    map._zoom = 12; map._width = 600; map._height = 500;
    map._centerLat = 31.23; map._centerLng = 121.47;
    map._destLat = 31.23; map._destLng = 121.47;
    map._isDragging = false; map._isAreaDirty = true; map._isSearchingArea = false;
    map._offlineState = { isCacheChecked: true, cachedRange: { minZoom: 10, maxZoom: 16 }, isDownloading: false };
    map._data = { places: [{ id: 'p1', name: 'A', category: 'food', lat: 31.23, lng: 121.47, selected: true, day: 1, days: [1] }], routes: [], activeDay: 0, areaSearchCategory: 'food' };
    let fitted = 0;
    map.measureViewport = () => {};
    map.computeFitBounds = () => { fitted++; };
    map.renderView = () => {};
    map.invalidateSize({ fitBounds: true });
    assert.equal(fitted, 1);

    const html = map.buildMarkup();
    assert.ok(html.includes('id="btn-tmap-search-area"'));
    map._isAreaDirty = false;
    map._isSearchingArea = true;
    assert.ok(map.buildMarkup().includes('aria-busy="true"'));

    // Also test async-data.controller enrichPlaceAddress / enrichHotelAddress wrappers
    const asyncCtrl = await loadTs('src/features/itinerary/ui/controllers/async-data.controller.ts');
    const stubView = { _plan: null };
    await asyncCtrl.AsyncDataMethods.prototype.enrichPlaceAddress.call(stubView, 'x');
    await asyncCtrl.AsyncDataMethods.prototype.enrichHotelAddress.call(stubView, 'y');
});
