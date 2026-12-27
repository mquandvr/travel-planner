const { describe, it, before, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const load = rel => loadTsModule(path.join(ROOT, rel));

let osmPlaces;
let imgSync;
let planState;
let mapTabSec;
let tileCache;
let mapOfflineUi;
let tripMapEl;
let tripMapRend;
let tripMapBase;
let offSchem;
let smartTiles;
let osmDest;
let osmNorm;
let biCatalog;
let setLanguage;

const origFetch = globalThis.fetch;
const origNav = globalThis.navigator;
const origUrl = globalThis.URL;
const origIdb = globalThis.indexedDB;
const origDoc = globalThis.document;
const origWin = globalThis.window;

before(async () => {
    osmPlaces = await load('src/features/itinerary/infrastructure/osm-places.api.ts');
    imgSync = await load('src/features/itinerary/ui/controllers/place-image-sync.controller.ts');
    planState = await load('src/features/itinerary/ui/controllers/plan-state.helper.ts');
    mapTabSec = await load('src/features/itinerary/ui/renderers/itinerary-map-tab-sections.renderer.ts');
    tileCache = await load('src/features/map/infrastructure/map-tile-cache.service.ts');
    mapOfflineUi = await load('src/features/map/ui/map-offline-ui.helper.ts');
    tripMapEl = await load('src/features/map/ui/trip-map.element.ts');
    tripMapRend = await load('src/features/map/ui/trip-map.renderer.ts');
    tripMapBase = await load('src/features/map/ui/trip-map.base.ts');
    offSchem = await load('src/features/map/ui/offline-schematic.renderer.ts');
    smartTiles = await load('src/features/map/domain/map-smart-tiles.helper.ts');
    osmDest = await load('src/features/itinerary/infrastructure/osm-destination.service.ts');
    osmNorm = await load('src/features/itinerary/infrastructure/osm-destination.normalize.helper.ts');
    biCatalog = await load('src/services/bilingual-catalog.service.ts');
    ({ setLanguage } = await load('src/core/i18n/index.ts'));
});

afterEach(() => {
    globalThis.fetch = origFetch;
    Object.defineProperty(globalThis, 'navigator', { value: origNav, configurable: true, writable: true });
    globalThis.URL = origUrl;
    globalThis.indexedDB = origIdb;
    globalThis.document = origDoc;
    globalThis.window = origWin;
    setLanguage('vi');
});

describe('Batch 8b: OSM, image sync, plan-state & map tile/offline/element branches', () => {
    it('covers osm-places, osm-destination, osm-normalize, place-image-sync & plan-state', async () => {
        // osm-places: aborted hotel fetch (mid-fetch abort), missing el.tags & tourism, nominatim null items & empty lat/lon/address
        const bounds = { north: 16.08, south: 16.03, east: 108.25, west: 108.19 };
        const ac = new AbortController();
        globalThis.fetch = async () => { ac.abort(); throw new Error('aborted'); };
        const abRes = await osmPlaces.fetchHotelsInBounds(bounds, 'Đà Nẵng', 2, 1, 'vi', ac.signal);
        assert.equal(abRes.isAborted, true);
        globalThis.fetch = async () => ({
            ok: true,
            json: async () => ({ elements: [{ id: 1, lat: 16.05, lon: 108.22 }, { id: 2, lat: 16.06, lon: 108.23, tags: { name: 'Unnamed Inn' } }] })
        });
        const hRes = await osmPlaces.fetchHotelsInBounds(bounds, 'Đà Nẵng', 2, 1, 'vi');
        assert.equal(hRes.isOk, true);
        globalThis.fetch = async () => ({ ok: true, json: async () => null });
        const nomNull = await osmPlaces.searchPlacesInCity('cafe', 'Đà Nẵng', 16.05, 108.22, 'en');
        assert.deepEqual(nomNull, []);
        globalThis.fetch = async () => ({ ok: true, json: async () => [{ place_id: 1, lat: '', lon: '' }, { place_id: 2, name: '', display_name: '', lat: '16.05', lon: '108.22' }] });
        const nomEmpty = await osmPlaces.searchPlacesInCity('cafe', 'Đà Nẵng', 16.05, 108.22, 'en');
        assert.equal(nomEmpty.length, 1);

        // osm-destination: empty query, explicit debounceMs, overpass hotels>0 & places=0
        assert.equal(await osmDest.geocodeDestinationWithNominatim('', { fetchFn: async () => ({ ok: true, json: async () => [] }) }), null);
        const debounced = await osmDest.geocodeDestinationWithNominatim('Da Nang', { debounceMs: 0, fetchFn: async () => ({ ok: true, json: async () => [] }) });
        assert.equal(debounced, null);
        const ovHotelsOnly = await osmDest.fetchDestinationPlacesOverpass('HotelsOnlyTestCity', {
            lang: 'en', debounceMs: 0, fallbackCenter: { lat: 16.05, lng: 108.22 },
            fetchFn: async u => String(u).includes('nominatim')
                ? { ok: true, json: async () => [] }
                : { ok: true, json: async () => ({ elements: [{ id: 10, lat: 16.05, lon: 108.22, tags: { tourism: 'hotel', name: 'Only Hotel' } }] }) }
        });
        assert.equal(ovHotelsOnly.hotels.length >= 1, true);
        // osm-normalize: EN without name:en (falls back to tags.name)
        const norm = osmNorm.normalizeOsmDestinationElements([{ id: 11, lat: 16.05, lon: 108.22, tags: { amenity: 'restaurant', name: 'Pho Local' } }], 'Da Nang', 3, 2, 1, 'en');
        assert.equal(norm.places[0].name, 'Pho Local');

        // place-image-sync: missing places/hotels/itinerary/blocks & stale seq abort in workers
        const view = {
            _plan: { id: 'p1', request: { destination: 'Đà Nẵng' }, itinerary: [{ day: 1 }] },
            getPlaces: () => [{ id: 'pl1', name: 'My Khe Beach', category: 'play', lat: 16.05, lng: 108.22 }],
            applyPlanUpdate() {}
        };
        globalThis.fetch = async () => {
            view._plan = { id: 'p2', request: { destination: 'Hà Nội' } }; // invalidate planId mid-flight!
            return { ok: true, json: async () => ({ query: { pages: { '1': { title: 'File:My_Khe_Beach.jpg', imageinfo: [{ thumburl: 'https://upload.wikimedia.org/My_Khe_Beach.jpg' }] } } } }) };
        };
        await imgSync.enrichMissingPlanImages(view, 'play');
        // Second call with missing arrays on plan when photos DO apply
        const view2 = {
            _plan: { id: 'p3', request: { destination: 'Đà Nẵng' }, hotels: [{ id: 'h1', name: 'My Khe Hotel', lat: 16.05, lng: 108.22 }], itinerary: [{ day: 1 }] },
            getPlaces: () => [],
            applyPlanUpdate(next) { this._plan = next; }
        };
        let calls = 0;
        globalThis.fetch = async () => {
            calls++;
            if (calls > 1) view2._plan = { id: 'p4', request: { destination: 'Huế' } };
            return { ok: true, json: async () => ({ query: { pages: { '1': { title: 'File:My_Khe_Hotel.jpg', imageinfo: [{ thumburl: 'https://upload.wikimedia.org/My_Khe_Hotel.jpg' }] } } } }) };
        };
        await imgSync.enrichMissingPlanImages(view2);
        // Apply path with missing plan.places/hotels/itinerary/blocks directly via successful resolution
        const view3 = {
            _plan: { id: 'p5', request: { destination: 'Đà Nẵng' } },
            getPlaces: () => [{ id: 'pl2', name: 'Dragon Bridge', category: 'play', lat: 16.06, lng: 108.22 }],
            applyPlanUpdate(next) { this._plan = next; }
        };
        globalThis.fetch = async () => ({ ok: true, json: async () => ({ query: { pages: { '1': { title: 'File:Dragon_Bridge.jpg', imageinfo: [{ thumburl: 'https://upload.wikimedia.org/Dragon_Bridge.jpg' }] } } } }) });
        await imgSync.enrichMissingPlanImages(view3);

        // plan-state.helper: empty destination, non-array places, non-finite lat, changed=true with missing itinerary/blocks
        assert.equal(planState.sanitizePlanCoordsForCity({ request: { destination: '' } }).request.destination, '');
        const noPlaces = planState.sanitizePlanCoordsForCity({ request: { destination: 'Tokyo' }, places: null });
        assert.equal(noPlaces.places, null);
        const changed = planState.sanitizePlanCoordsForCity({
            request: { destination: 'Tokyo' },
            places: [{ id: 'a', lat: Number.NaN, lng: 108.22 }, { id: 'b', lat: 16.0544, lng: 108.2222 }],
            itinerary: [{ day: 1 }]
        });
        assert.ok(changed.places[1].lat > 30);
        const changedNoItin = planState.sanitizePlanCoordsForCity({
            request: { destination: 'Tokyo' },
            places: [{ id: 'b', lat: 16.0544, lng: 108.2222 }]
        });
        assert.deepEqual(changedNoItin.itinerary, []);
    });

    it('covers map-tile-cache, map-offline-ui, trip-map*, map-smart-tiles & itinerary-map-tab-sections', async () => {
        // map-tile-cache: inspectCachedArea/deleteCachedArea null bounds, getRegionMeta from IDB, concurrent getCachedTileObjectUrl & missing URL
        assert.equal(await tileCache.inspectCachedArea([]), null);
        assert.equal(await tileCache.deleteCachedArea([]), 0);
        const blobVal = new Blob(['png'], { type: 'image/png' });
        globalThis.indexedDB = {
            open() {
                const req = {};
                queueMicrotask(() => {
                    req.result = {
                        objectStoreNames: { contains: () => true }, createObjectStore: () => {},
                        transaction: () => ({
                            objectStore: name => ({
                                get: () => {
                                    const r = {};
                                    setTimeout(() => {
                                        r.result = name === 'regions'
                                            ? { tripId: 'tr-idb', bounds: { minLat: 16, maxLat: 16.1, minLng: 108, maxLng: 108.1 }, minZoom: 12, maxZoom: 14, tileCount: 4, sizeBytes: 100, updatedAt: 1 }
                                            : { key: 'vi/15/100/200', blob: blobVal, size: 3 };
                                        r.onsuccess?.();
                                    }, 5);
                                    return r;
                                },
                                openCursor: () => { const r = {}; queueMicrotask(() => { r.result = null; r.onsuccess?.({ target: r }); }); return r; }
                            })
                        })
                    };
                    req.onsuccess?.();
                });
                return req;
            }
        };
        assert.equal((await tileCache.getRegionMeta('tr-idb')).tripId, 'tr-idb');
        globalThis.URL = { createObjectURL: () => 'blob:tile-1', revokeObjectURL() {} };
        const [u1, u2] = await Promise.all([
            tileCache.getCachedTileObjectUrl(15, 100, 200, 'vi'),
            tileCache.getCachedTileObjectUrl(15, 100, 200, 'vi')
        ]);
        assert.equal(u1, 'blob:tile-1');
        assert.equal(u2, 'blob:tile-1');
        globalThis.URL = undefined;
        assert.equal(await tileCache.getCachedTileObjectUrl(15, 101, 201, 'vi'), null);

        // map-offline-ui: navigator undefined, ty out-of-bounds (zoom 0 tall viewport), !isCurrent() after import, imageUrls throw catch, totalSaved>0 & result.range
        Object.defineProperty(globalThis, 'navigator', { value: undefined, configurable: true, writable: true });
        assert.equal(mapOfflineUi.isBrowserOnline(), true);
        const tilesHtml = mapOfflineUi.buildTileLayerMarkup({ x: 128, y: 128 }, 0, 256, 800, false, 256, 'vi');
        assert.match(tilesHtml, /tp-map-tile/);
        await mapOfflineUi.hydrateMapTileImages({ querySelectorAll: () => [{ dataset: { tileZ: '12', tileX: '1', tileY: '1' } }] }, false, () => false, 'vi');
        const state = { isDownloading: false, isCacheChecked: false, percent: 0, completed: 0, total: 0, savedBytes: 0, cachedRange: null };
        globalThis.fetch = async () => ({ ok: true, blob: async () => new Blob(['tiledata'], { type: 'image/png' }) });
        globalThis.document = { getElementById: () => null };
        const badUrlObj = { toString() { throw new Error('boom'); } };
        await mapOfflineUi.startAreaPrecache(
            [{ lat: 16.05, lng: 108.22 }], state, new AbortController(), () => {}, () => {}, 'tr-off', [badUrlObj], 'vi'
        );
        assert.equal(state.isCacheChecked, true);

        // itinerary-map-tab-sections: attrRec present + dayPref.returnToHotel=true
        const cat = await biCatalog.syncDynamicBilingualCatalog('Đà Nẵng');
        const attrId = cat.attractions[0].id;
        const filtered = mapTabSec.filterMapTabPlaces(
            [{ id: attrId, name: 'Museum', category: 'play', lat: 16.05, lng: 108.22, selected: true, day: 1 }],
            { activeCategory: 'all', hoursFilter: 'all', query: cat.attractions[0].name.en, statusById: new Map() }
        );
        assert.equal(filtered.length, 1);
        const dayOptsHtml = mapTabSec.renderMapDayRouteOptions(1, [{ id: attrId, name: 'Museum', category: 'play' }], { returnToHotel: true });
        assert.match(dayOptsHtml, /checked/);

        // trip-map.element (page-itinerary bgSuffix, bilingual pin, z<=min disabled, empty pinId)
        const mapEl = Object.create(tripMapEl.TripMapElement.prototype);
        const hiddenPage = { hidden: true, tagName: 'PAGE-ITINERARY' };
        let pinClickCb = null;
        const fakePin = { dataset: { pinId: '' }, addEventListener(ev, fn) { if (ev === 'click') pinClickCb = fn; } };
        mapEl.closest = s => s.includes('page-itinerary') ? hiddenPage : null;
        mapEl.querySelectorAll = s => s === '[id]' ? [{ id: 'btn-map-zoom-in', dataset: {} }] : (s === '[data-pin-id]' ? [fakePin] : []);
        mapEl.querySelector = () => null;
        mapEl.dispatchEvent = () => true;
        mapEl.closePopup = () => {};
        mapEl._renderSeq = 0; mapEl._zoom = 2; mapEl._centerLat = 16.05; mapEl._centerLng = 108.22;
        mapEl._width = 400; mapEl._height = 300; mapEl._popupPhotoIdx = 0;
        mapEl._data = {
            destination: 'Đà Nẵng', activeDay: 0, focusedPlaceId: null,
            places: [{ id: 'p1', name: 'A', area: 'B', category: 'play', selected: true, lat: 16.05, lng: 108.22, bilingual: { name: { vi: 'A', en: 'A EN' }, area: { vi: 'B', en: 'B EN' } } }],
            routes: []
        };
        mapEl._offlineState = { isDownloading: false, isCacheChecked: true, cachedRange: { minZoom: 11, maxZoom: 14 }, percent: 0, completed: 0, total: 0, savedBytes: 0 };
        const markup = mapEl.buildMarkup();
        assert.match(markup, /id="btn-map-zoom-out"[^>]*disabled/);
        mapEl.bindEvents(new AbortController().signal);
        mapEl.renderView = () => {};
        if (pinClickCb) pinClickCb({ stopPropagation() {} });
        delete mapEl.renderView;
        mapEl.innerHTML = ''; mapEl.children = []; mapEl.childNodes = [];
        // Call real renderView with hiddenPage to hit L39 bgSuffix = 'timeline'
        globalThis.document = { createElement: () => ({ innerHTML: '', childNodes: [], querySelectorAll: () => [] }), getElementById: () => null };
        mapEl.renderView();
        // trip-map.base center fallback
        const base = Object.create(tripMapEl.TripMapElement.prototype);
        base._data = { places: [], routes: [] }; base._destLat = null; base._destLng = null; base._centerLat = 16.05; base._centerLng = 108.22;
        assert.equal(base.getPrecachePoints().length, 1);
        // offline-schematic activeDay=0
        const sch = offSchem.renderOfflineRouteSchematic({ width: 400, height: 300, places: [{ id: 'p1', name: 'A', category: 'play', lat: 16.05, lng: 108.22 }], routes: [], activeDay: 0, destinationCity: 'Đà Nẵng', focusedPlace: null });
        assert.match(sch, /<svg/);
        // map-smart-tiles seen.has(key): pass overlapping overviewZoom & detailZoom = 12
        const planTiles = smartTiles.enumerateSmartTripTiles([{ lat: 16.05, lng: 108.22 }], { overviewZooms: [12], detailZooms: [12], detailRadiusKm: 1 });
        assert.ok(planTiles.length >= 1);
        // trip-map.renderer closing_soon & reviewCountText
        const now = new Date();
        const curMin = now.getHours() * 60 + now.getMinutes();
        const fmt = m => `${String(Math.floor(((m % 1440) + 1440) % 1440 / 60)).padStart(2, '0')}:${String(((m % 1440) + 1440) % 1440 % 60).padStart(2, '0')}`;
        const closingHours = `${fmt(curMin - 60)} - ${fmt(curMin + 20)}`;
        const popHtml = tripMapRend.renderTripMapPopup({ id: 'p1', name: 'Cafe', category: 'food', lat: 16.05, lng: 108.22, openHours: closingHours, reviewCount: 150, rating: 4.5 }, 'Đà Nẵng', false, 'vi');
        assert.match(popHtml, /Cafe/);
    });
});
