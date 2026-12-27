const { describe, it, before, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const load = rel => loadTsModule(path.join(ROOT, rel));

let cloudCfg;
let cloudDb;
let mapIndex;
let tileCache;
let tileBounds;
let overzoom;
let offlineUi;
let tripMapMod;
let osmDest;
let imgSync;
let dbSvc;
let tripEdit;
let itinDays;
let reconcile;
let biStore;
let offStorage;
let offPkg;
let uxSvc;
let visaEn;
let filterCollapse;
let imgCache;

const origUrl = globalThis.URL;
const origDoc = globalThis.document;
const origWin = globalThis.window;
const origNav = globalThis.navigator;
const origFetch = globalThis.fetch;
const origStorage = globalThis.localStorage;
const origIdb = globalThis.indexedDB;
const origBc = globalThis.BroadcastChannel;
const origRaf = globalThis.requestAnimationFrame;
const origCreateBitmap = globalThis.createImageBitmap;

before(async () => {
    globalThis.__TP_CLOUD_SYNC_KEY__ = 'test-sync-secret';
    cloudCfg = await load('src/services/cloud-db-config.helper.ts');
    cloudDb = await load('src/services/cloud-db.service.ts');
    mapIndex = await load('src/features/map/index.ts');
    tileCache = await load('src/features/map/infrastructure/map-tile-cache.service.ts');
    tileBounds = await load('src/features/map/domain/map-tile-bounds.helper.ts');
    overzoom = await load('src/features/map/infrastructure/map-tile-overzoom.helper.ts');
    offlineUi = await load('src/features/map/ui/map-offline-ui.helper.ts');
    tripMapMod = await load('src/features/map/ui/trip-map.element.ts');
    osmDest = await load('src/features/itinerary/infrastructure/osm-destination.service.ts');
    imgSync = await load('src/features/itinerary/ui/controllers/place-image-sync.controller.ts');
    dbSvc = await load('src/services/db.service.ts');
    tripEdit = await load('src/features/itinerary/ui/controllers/trip-edit.controller.ts');
    itinDays = await load('src/features/itinerary/ui/renderers/itinerary-days.renderer.ts');
    reconcile = await load('src/services/place-reconcile.service.ts');
    biStore = await load('src/services/bilingual-store.service.ts');
    offStorage = await load('src/services/offline-package-storage.helper.ts');
    offPkg = await load('src/services/offline-package.service.ts');
    uxSvc = await load('src/services/ux.service.ts');
    visaEn = await load('src/features/itinerary/domain/visa-en.helper.ts');
    filterCollapse = await load('src/features/itinerary/ui/bindings/filter-collapse.helper.ts');
    imgCache = await load('src/services/place-image-cache.helper.ts');
});

afterEach(async () => {
    await tileCache.clearMapTileCache();
    overzoom.clearOverzoomTileCache();
    imgCache.clearPlaceImageCache();
    offPkg.clearOfflinePackageMemoryCache();
    globalThis.URL = origUrl;
    globalThis.document = origDoc;
    globalThis.window = origWin;
    if (origNav === undefined) delete globalThis.navigator;
    else Object.defineProperty(globalThis, 'navigator', { value: origNav, configurable: true, writable: true });
    globalThis.fetch = origFetch;
    globalThis.localStorage = origStorage;
    globalThis.indexedDB = origIdb;
    globalThis.BroadcastChannel = origBc;
    globalThis.requestAnimationFrame = origRaf;
    globalThis.createImageBitmap = origCreateBitmap;
});

function makeMockIdb(seedMap = new Map(), throwOnTx = false) {
    return {
        open() {
            const req = {};
            queueMicrotask(() => {
                req.result = {
                    objectStoreNames: { contains: () => true },
                    createObjectStore: () => {},
                    close: () => {},
                    transaction(storeName) {
                        if (throwOnTx) throw new Error('tx boom');
                        if (!seedMap.has(storeName)) seedMap.set(storeName, new Map());
                        const st = seedMap.get(storeName);
                        const tx = {
                            objectStore: () => ({
                                put: v => st.set(v.key || v.id || v.url || v.tripId, v),
                                get: k => { const r = {}; queueMicrotask(() => { r.result = st.get(k); r.onsuccess?.(); }); return r; },
                                getAll: () => { const r = {}; queueMicrotask(() => { r.result = [...st.values()]; r.onsuccess?.(); }); return r; },
                                delete: k => st.delete(k),
                                clear: () => st.clear()
                            })
                        };
                        queueMicrotask(() => tx.oncomplete?.());
                        return tx;
                    }
                };
                req.onsuccess?.();
            });
            return req;
        }
    };
}

describe('final 51-line sweep across map, itinerary, and services', () => {
    it('covers map/index catch, map-offline-ui applyOverzoom, map-tile-cache IDB hit, overzoom drawImage catch & trip-map offline zoom clamp', async () => {
        globalThis.fetch = async () => ({ ok: false, status: 404 });
        await assert.rejects(() => mapIndex.loadMapTileCache(async () => { throw new Error('chunk fail'); }), /chunk fail/);

        // Pre-seed parent tile z=11 in cache + mock canvas for applyOverzoom
        const pt = tileBounds.latLngToTileXY(16.05, 108.22, 11);
        const child = tileBounds.latLngToTileXY(16.05, 108.22, 12);
        await tileCache.fetchAndCacheTile(11, pt.x, pt.y, { lang: 'vi', fetchFn: async () => ({ ok: true, blob: async () => new Blob(['parent']) }) });

        globalThis.URL = { createObjectURL: () => 'blob:overzoom-1', revokeObjectURL() {} };
        globalThis.createImageBitmap = async () => ({ width: 256, height: 256, close() {} });
        let throwDraw = false;
        globalThis.document = {
            createElement: () => ({
                width: 256, height: 256,
                getContext: () => ({ drawImage() { if (throwDraw) throw new Error('draw fail'); } }),
                toBlob: cb => cb(new Blob(['cropped']))
            })
        };
        const tileEl = { dataset: { tileZ: '12', tileX: String(child.x), tileY: String(child.y) }, hidden: true, src: '', getAttribute: () => null, addEventListener() {} };
        await offlineUi.hydrateMapTileImages({ querySelectorAll: () => [tileEl] }, true, () => true, 'vi');
        assert.equal(tileEl.src, 'blob:overzoom-1');
        assert.equal(tileEl.dataset.tileOverzoom, '1');

        // Overzoom drawImage catch (DA 122)
        throwDraw = true;
        assert.equal(await overzoom.renderOverzoomTileUrl('13/9/9', new Blob(['b']), { parentZ: 12, parentX: 4, parentY: 4, parentKey: '12/4/4', deltaZ: 1, cropX: 0, cropY: 0, cropSize: 0.5 }), null);
        throwDraw = false;

        // trip-map.base refreshCachedAreaStatus clamps zoom in offline mode
        Object.defineProperty(globalThis, 'navigator', { value: { onLine: false }, configurable: true, writable: true });
        const tm = Object.create(tripMapMod.TripMapElement.prototype);
        tm._data = { places: [{ id: 'p1', lat: 16.05, lng: 108.22 }], routes: [], activeDay: null, selectedPlaceId: null };
        tm._destLat = 16.05; tm._destLng = 108.22; tm._centerLat = 16.05; tm._centerLng = 108.22;
        tm._zoom = 7;
        tm._offlineState = offlineUi.createInitialOfflineUiState();
        tm.renderView = () => {};
        tm.refreshCachedAreaStatus(true);
        await new Promise(r => setTimeout(r, 25));
        assert.equal(tm._zoom, 11);

        // map-tile-cache.service getCachedTileBlob reading from IndexedDB store (DA 67-69)
        const idbTiles = new Map([['tiles', new Map([['vi/12/1/2', { key: 'vi/12/1/2', blob: new Blob(['stored']) }]])]]);
        globalThis.indexedDB = makeMockIdb(idbTiles);
        const storedBlob = await tileCache.getCachedTileBlob(12, 1, 2, 'vi');
        assert.equal(storedBlob.size, 6);
    });

    it('covers cloud-db-config sync key, cloud-db warn bytes, db.service BroadcastChannel catches, bilingual-store, offline-package & image-cache edges', async () => {
        const hdrs = cloudCfg.buildCloudHeaders('https://proxy.example.dev/trips', { Accept: 'application/json' });
        assert.equal(hdrs['X-Sync-Key'], 'test-sync-secret');

        // cloud-db payload-trimmed-warning (> 120KB)
        globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({ ok: true }), text: async () => '{}' });
        cloudDb.resetCloudSyncDiffCache();
        const bigTrips = Array.from({ length: 64 }, (_, i) => ({
            id: `big-${i}`,
            headline: `Trip ${i} to Da Nang with lots of detail for payload size testing`,
            request: { origin: 'Ho Chi Minh City', destination: 'Da Nang', departDate: '2026-06-01', returnDate: '2026-06-05', days: 5, adults: 2, children: 0 },
            hotels: Array.from({ length: 3 }, (_, h) => ({ id: `h-${i}-${h}`, name: `Grand Beach Resort ${i}-${h}`, address: `123 Vo Nguyen Giap St, Son Tra, Da Nang ${i}-${h}`, lat: 16.05, lng: 108.24, selected: h === 0 })),
            places: Array.from({ length: 12 }, (_, j) => ({ id: `p-${i}-${j}`, name: `Place ${i}-${j} Landmark`, address: `Addr ${i}-${j} Hai Chau District, Da Nang City`, category: 'play', lat: 16.05, lng: 108.22, selected: true })),
            itinerary: [], flights: []
        }));
        await cloudDb.pushTripsToCloud(bigTrips);

        // db.service BroadcastChannel constructor catch & close catch
        globalThis.BroadcastChannel = class { constructor() { throw new Error('no bc'); } };
        assert.doesNotThrow(() => dbSvc.broadcastSync({ type: 'trips-updated' }));
        globalThis.BroadcastChannel = class {
            postMessage() {}
            addEventListener() {}
            removeEventListener() {}
            close() { throw new Error('close boom'); }
        };
        const unsub = dbSvc.subscribeSync(() => {});
        unsub();

        // place-reconcile haversineMeters NaN & dining collection
        assert.equal(reconcile.haversineMeters(Number.NaN, 108, 16, 108), Number.POSITIVE_INFINITY);
        const rec = await reconcile.reconcileAndUpsertPlaces('dining', 'Đà Nẵng', [{ id: 'd1', name: 'Quán Phở', area: 'Center', address: '12 Le Loi', lat: 16.05, lng: 108.22, category: 'food' }]);
        assert.ok(rec.mergedCount >= 1 || rec.records.length >= 1);

        // bilingual-store tx throw catch during clear
        globalThis.indexedDB = makeMockIdb(new Map(), true);
        await biStore.clearAllBilingualRegions();

        // offline-package-storage computeTripTileKeys normal loop completion & offline-package uncached return remoteUrl
        const tks = offStorage.computeTripTileKeys({ id: 't1', request: { destination: 'Đà Nẵng', days: 1 }, hotels: [{ lat: 16.05, lng: 108.22 }], places: [], itinerary: [] }, 500);
        assert.ok(tks.length > 0);
        globalThis.URL = { createObjectURL: () => 'blob:u', revokeObjectURL() {} };
        globalThis.indexedDB = undefined;
        const hyd = await offPkg.hydratePlanFromOfflinePackage({ id: 'missing-pkg', request: { destination: 'Đà Nẵng', days: 1 }, hotels: [{ id: 'h1', imageUrl: 'https://uncached.test/x.jpg' }], places: [], itinerary: [] });
        assert.equal(hyd.hotels[0].imageUrl, 'https://uncached.test/x.jpg');

        // place-image-cache readPlaceImageCache returning null from IDB when missing
        globalThis.indexedDB = makeMockIdb(new Map([['urls', new Map()]]));
        assert.equal(await imgCache.readPlaceImageCache('non-existent-key', Date.now()), null);
    });

    it('covers osm-destination cache/catch, place-image-sync catches, trip-edit date errors, itinerary-days duration/thumb, visa-en, filter-collapse & ux nav catch', async () => {
        // osm-destination localStorage cache hit (DA 80-81) + fetch catch (DA 154-155)
        const lsMap = new Map();
        globalThis.localStorage = {
            getItem: k => lsMap.has(k) ? lsMap.get(k) : null,
            setItem: (k, v) => lsMap.set(k, String(v)),
            removeItem: k => lsMap.delete(k)
        };
        const bag = { cachedtown: { ts: Date.now(), value: { lat: 16.05, lng: 108.22, displayName: 'CachedTown' } } };
        lsMap.set('tp_osm_nominatim_cache_v1', JSON.stringify(bag));
        const cachedDest = await osmDest.geocodeDestinationWithNominatim('CachedTown', { lang: 'en' });
        assert.equal(cachedDest.isCached, true);

        Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true, writable: true });
        let now = 50_000;
        const failedDest = await osmDest.geocodeDestinationWithNominatim('BoomTown', { lang: 'en', nowFn: () => { now += 2000; return now; }, fetchFn: async () => { throw new Error('net'); } });
        assert.equal(failedDest, null);

        // place-image-sync catches (DA 142-143, 174-175)
        const throwView = {
            _plan: { id: 'p1', request: { destination: 'Đà Nẵng', days: 1 }, hotels: [{ id: 'h1', name: 'Hotel', lat: 16.05, lng: 108.22, imageUrl: '', images: [] }], places: [{ id: 'pl1', name: 'Cầu Rồng', category: 'play', lat: 16.06, lng: 108.22, imageUrl: '', images: [] }], itinerary: [] },
            _activeTab: 'play',
            _imageSyncToken: 1,
            renderView() { throw new Error('render boom'); },
            saveCurrentPlan() {},
            getPlaces() { return this._plan.places; },
            dispatchEvent() {}
        };
        globalThis.fetch = async () => ({ ok: true, json: async () => ({ query: { pages: { '1': { title: 'Dragon Bridge Da Nang', imageinfo: [{ url: 'https://upload.wikimedia.org/wikipedia/commons/1/11/Dragon_Bridge_Da_Nang.jpg' }] } } } }) });
        await imgSync.enrichMissingPlanImages(throwView, throwView._plan);
        await imgSync.enrichSinglePlaceImage(throwView, throwView._plan.places[0]);

        // trip-edit empty depDisp & retDisp (DA 37-38, 40)
        globalThis.document = { getElementById: () => null };
        const mkIn = v => ({ value: v, closest: () => null, nextElementSibling: null, ownerDocument: { createElement: () => ({ className: '', setAttribute() {}, textContent: '' }) }, insertAdjacentElement() {}, setAttribute() {}, removeAttribute() {}, focus() {}, scrollIntoView() {}, classList: { add() {}, remove() {} } });
        assert.equal(tripEdit.TripEditMethods.prototype.applyInlineTripEdit.call({
            _plan: { request: { origin: 'A', destination: 'B', departDate: '2026-05-01', returnDate: '2026-05-03', days: 3, adults: 1, children: 0 } },
            querySelector: s => s === '#tp-inline-trip-form' ? { querySelectorAll: () => [] } : mkIn(s.includes('origin') || s.includes('dest') ? 'X' : (s.includes('adults') ? '2' : ''))
        }), false);

        // itinerary-days hours+mins duration (DA 35) & stopImage thumb (DA 217-218)
        const daysHtml = itinDays.renderDaysTab({
            request: { destination: 'Đà Nẵng', days: 1, departDate: '2026-05-01' },
            places: [{ id: 'p1', name: 'Bà Nà', category: 'play', imageUrl: 'https://img.test/bana.jpg' }],
            itinerary: [{
                day: 1, date: '2026-05-01', title: 'Day 1',
                blocks: [
                    { time: '09:00', place: 'Bà Nà', category: 'play', imageUrl: 'https://img.test/bana.jpg', travelFromPrevMin: 90, travelFromPrevKm: 25, travelMode: 'car' }
                ]
            }]
        }, 1, [{ day: 1, stops: [], legs: [], totalDistanceKm: 25, totalDurationMin: 90 }]);
        assert.match(daysHtml, /tp-vtl-thumb/);

        // visa-en pure English detail (DA 136)
        assert.match(visaEn.formatBlockActivityEn({ time: '19:00', place: 'Han River', dishOrActivity: 'Panoramic river cruise', category: 'play' }, false, false), /Panoramic river cruise/);

        // filter-collapse without requestAnimationFrame (DA 29)
        globalThis.requestAnimationFrame = undefined;
        let scrolled = 0;
        filterCollapse.focusResultsRegion({ querySelector: () => ({ hasAttribute: () => false, setAttribute() {}, scrollIntoView() { scrolled++; }, focus() {} }) });
        assert.equal(scrolled, 1);

        // ux.service navigation navigate event catch (DA 146-147)
        let navHandler = null;
        globalThis.window = {
            navigation: { addEventListener(_ev, fn) { navHandler = fn; }, removeEventListener() {} },
            addEventListener() {}, removeEventListener() {}, scrollY: 0, scrollTo() {}
        };
        const detach = uxSvc.initNavigationSync(() => {});
        assert.doesNotThrow(() => navHandler({ get destination() { throw new Error('boom'); } }));
        detach();
    });
});
