'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const loadTs = rel => require('../helpers/ts-resolve-hook.cjs').loadTsModule(path.join(ROOT, rel));

const SMALL_BOUNDS = { south: 31.22, west: 121.46, north: 31.25, east: 121.50 };

function makeJsonRes(body, ok = true, status = 200) {
    return { ok, status, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body) };
}

test('async-data.controller covers newlyAdded===0 for hotels/places, unavailable, play category & silent refreshWeather', async () => {
    const asyncCtrl = await loadTs('src/features/itinerary/ui/controllers/async-data.controller.ts');
    const origFetch = global.fetch;
    const origDoc = global.document;
    const origNav = global.navigator;
    global.document = { getElementById: () => null };
    try {
        const existingHotel = { id: 'ht-dup', name: 'Existing Hotel', area: 'Bund', lat: 31.233, lng: 121.475, estimatedNightlyVnd: 1500000, totalEstimatedVnd: 4500000, selected: true };
        const existingPlace = { id: 'pl-dup', name: 'Existing Play', category: 'play', area: 'Bund', lat: 31.234, lng: 121.476, priceVnd: 0, priceNote: '', highlight: '', transportHint: '', durationMin: 60, recommendedPeriod: 'afternoon', selected: false, day: 1 };
        const cache = new Map([[existingHotel.id, existingHotel]]);
        const ctx = {
            _plan: {
                id: 'p-cov',
                request: { origin: 'TP. Hồ Chí Minh', destination: 'Shanghai', departDate: '2027-01-03', returnDate: '2027-01-05', days: 3, hotelRooms: 1 },
                hotels: [existingHotel],
                places: [existingPlace],
                itinerary: []
            },
            _areaSearchSeq: 0, _areaSearchCtrl: null, _hotelDestKey: 'shanghai',
            _hotelMapView: null, _tripMapView: null, _hotelPage: 1, _isWeatherLoading: false,
            _hotelCache: {
                setActiveBounds() {}, isRegionCached: () => false,
                getAllCached: () => [...cache.values()],
                getHotelsInActiveBounds: () => [...cache.values()],
                upsertHotels(list) { for (const h of list) cache.set(h.id, h); },
                syncFromPlanHotels() {}
            },
            resolveDestinationCoords: () => ({ key: 'shanghai', city: 'Shanghai', lat: 31.23, lng: 121.47 }),
            querySelector: () => ({ getViewportState: () => ({ lat: 31.23, lng: 121.47, zoom: 13, isAreaDirty: false }), setAreaSearching() {} }),
            getPlaces() { return this._plan.places; },
            persistPlan(p) { this._plan = p; },
            renderView() {}
        };

        // 1. Hotel newlyAdded === 0 (all returned hotels already in prevById)
        global.fetch = async () => makeJsonRes({
            elements: [{ type: 'node', id: 1, lat: 31.233, lon: 121.475, tags: { name: 'Existing Hotel', tourism: 'hotel' } }]
        });
        await asyncCtrl.AsyncDataMethods.prototype.searchHotelsInMapBounds.call(ctx, SMALL_BOUNDS);

        // 2. Place newlyAdded === 0 (play) & fresh play items
        global.fetch = async () => makeJsonRes({
            elements: [{ type: 'node', id: 2, lat: 31.234, lon: 121.476, tags: { name: 'Existing Play', tourism: 'attraction' } }]
        });
        await asyncCtrl.AsyncDataMethods.prototype.searchPlacesInMapBounds.call(ctx, SMALL_BOUNDS, 'play');

        global.fetch = async url => {
            if (String(url).includes('overpass')) {
                return makeJsonRes({
                    elements: [
                        { type: 'node', id: 300, lat: 31.238, lon: 121.481, tags: { name: 'Fresh Play Spot', tourism: 'museum' } }
                    ]
                });
            }
            return makeJsonRes({ query: { pages: {} } });
        };
        await asyncCtrl.AsyncDataMethods.prototype.searchPlacesInMapBounds.call(ctx, SMALL_BOUNDS, 'play');
        assert.ok(ctx._plan.places.some(p => p.name.includes('Fresh Play Spot')));

        // 3. refreshWeather with shouldNotify: false & error
        Object.defineProperty(global, 'navigator', { value: { onLine: true }, configurable: true, writable: true });
        global.fetch = async () => { throw new Error('boom'); };
        await asyncCtrl.AsyncDataMethods.prototype.refreshWeather.call(ctx, false);

        // 4. refreshWeather offline with shouldNotify: false
        Object.defineProperty(global, 'navigator', { value: { onLine: false }, configurable: true, writable: true });
        await asyncCtrl.AsyncDataMethods.prototype.refreshWeather.call(ctx, false);
    } finally {
        global.fetch = origFetch;
        if (origDoc === undefined) delete global.document;
        else global.document = origDoc;
        if (origNav === undefined) delete global.navigator;
        else Object.defineProperty(global, 'navigator', { value: origNav, configurable: true, writable: true });
    }
});

test('trip-map #btn-tmap-search-area click handler dispatches tp:trip-map-search-bounds and guards busy state', async () => {
    const tripMapMod = await loadTs('src/features/map/ui/trip-map.element.ts');
    const map = Object.create(tripMapMod.TripMapElement.prototype);
    map._zoom = 13; map._width = 600; map._height = 500;
    map._centerLat = 31.23; map._centerLng = 121.47;
    map._isAreaDirty = true; map._isSearchingArea = false;
    map._data = { places: [], routes: [], activeDay: 0, areaSearchCategory: 'food' };

    const listeners = new Map();
    const dispatched = [];
    const areaBtn = {
        addEventListener(type, fn) { listeners.set(type, fn); }
    };
    map.querySelector = sel => (String(sel).includes('btn-tmap-search-area') ? areaBtn : null);
    map.querySelectorAll = () => [];
    map.dispatchEvent = ev => { dispatched.push(ev); return true; };

    const ac = new AbortController();
    map.bindEvents(ac.signal);
    const clickFn = listeners.get('click');
    assert.equal(typeof clickFn, 'function');

    // Active click dispatches event and clears dirty flag
    clickFn({ stopPropagation() {} });
    assert.equal(dispatched.length, 1);
    assert.equal(dispatched[0].type, 'tp:trip-map-search-bounds');
    assert.equal(dispatched[0].detail.category, 'food');

    // Busy & not dirty returns early without dispatching
    map._isSearchingArea = true;
    map._isAreaDirty = false;
    clickFn({ stopPropagation() {} });
    assert.equal(dispatched.length, 1);
});

test('TripPlaceDetailDrawerElement handles tile error when bento/grid missing & osm-area-places edge elements', async () => {
    const areaApi = await loadTs('src/features/itinerary/infrastructure/osm-area-places.api.ts');
    const manyElements = Array.from({ length: 34 }, (_, i) => (
        i === 0
            ? { type: 'node', id: 1, tags: { name: 'No Coords Spot' } }
            : { type: 'node', id: i + 10, lat: 31.23 + i * 0.0002, lon: 121.47, tags: { name: `Spot ${i}` } }
    ));
    const capped = await areaApi.fetchPlacesInBounds(SMALL_BOUNDS, 'Shanghai', 'play', 'vi', undefined, async () =>
        makeJsonRes({ elements: manyElements })
    );
    assert.equal(capped.places.length, 30);

    const nonArray = await areaApi.fetchPlacesInBounds(SMALL_BOUNDS, 'Shanghai', 'play', 'vi', undefined, async () =>
        makeJsonRes({ elements: null })
    );
    assert.equal(nonArray.places.length, 0);

    // Drawer tile error guard when closest('.tp-drawer-bento') / grid is null
    const orig = { HTMLElement: globalThis.HTMLElement, Node: globalThis.Node, Element: globalThis.Element };
    class MinEl {
        constructor() { this.removed = false; this.fn = null; }
        closest() { return null; }
        remove() { this.removed = true; }
        addEventListener(_t, fn) { this.fn = fn; }
    }
    globalThis.Node = MinEl; globalThis.Element = MinEl; globalThis.HTMLElement = MinEl;
    try {
        const drawerMod = await loadTs('src/common/ui/trip-place-detail-drawer.ts');
        const host = new drawerMod.TripPlaceDetailDrawerElement();
        const orphanImg = new MinEl();
        host.getDialog = () => null;
        host.querySelectorAll = () => [orphanImg];
        host.listen = (target, _t, fn) => { target.fn = fn; };
        host.onMount();
        orphanImg.fn({});
    } finally {
        Object.assign(globalThis, orig);
    }
});
