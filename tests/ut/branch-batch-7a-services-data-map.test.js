const { describe, it, before, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const load = rel => loadTsModule(path.join(ROOT, rel));

let fbUndef;
let biMappers;
let dbSvc;
let biStore;
let biCatalog;
let biAssert;
let imgCache;
let reconcileSvc;
let reconcileMerge;
let xlsxWriter;
let dataTransfer;
let smartTiles;
let tileBounds;
let tileIdb;
let tripMapRenderer;

const origStorage = globalThis.localStorage;
const origIdb = globalThis.indexedDB;
const origUrl = globalThis.URL;
const origCaches = globalThis.caches;
const origStatic = globalThis.__TP_STATIC_MODE__;

before(async () => {
    // Load any tiny module first so ensureDomGlobals() runs once, then delete build globals so firebase-env hits `: {}`
    await load('src/core/i18n/index.ts');
    delete globalThis.__TP_FIREBASE_CONFIG_PROD__;
    delete globalThis.__TP_FIREBASE_CONFIG_TEST__;
    fbUndef = await load('src/services/firebase-env.ts');

    biMappers = await load('src/services/bilingual-record-mappers.helper.ts');
    dbSvc = await load('src/services/db.service.ts');
    biStore = await load('src/services/bilingual-store.service.ts');
    biCatalog = await load('src/services/bilingual-catalog.service.ts');
    biAssert = await load('src/services/bilingual-assert.ts');
    imgCache = await load('src/services/place-image-cache.helper.ts');
    reconcileSvc = await load('src/services/place-reconcile.service.ts');
    reconcileMerge = await load('src/services/place-reconcile.merge.helper.ts');
    xlsxWriter = await load('src/features/itinerary/domain/xlsx-writer.ts');
    dataTransfer = await load('src/features/trip-history/domain/data-transfer.ts');
    smartTiles = await load('src/features/map/domain/map-smart-tiles.helper.ts');
    tileBounds = await load('src/features/map/domain/map-tile-bounds.helper.ts');
    tileIdb = await load('src/features/map/infrastructure/map-tile-indexeddb.store.ts');
    tripMapRenderer = await load('src/features/map/ui/trip-map.renderer.ts');
});

afterEach(() => {
    biCatalog.clearBilingualCatalogCache();
    globalThis.localStorage = origStorage;
    globalThis.indexedDB = origIdb;
    globalThis.URL = origUrl;
    globalThis.caches = origCaches;
    globalThis.__TP_STATIC_MODE__ = origStatic;
});

describe('services & data helpers remaining 1-6 branch sweeps', () => {
    it('covers firebase-env undefined build globals, bilingual-record-mappers, bilingual-store, bilingual-catalog & bilingual-assert', async () => {
        assert.equal(fbUndef.firebaseConfigProd.projectId, 'du-hi-prod');

        // bilingual-record-mappers: empty en name fallback, EN/VI transportHint defaults, free priceNote, mergeLocalizedPlace images
        const mappedHotel = biMappers.mapHotelRecordToOption({
            id: 'h1', name: { vi: '', en: '' }, area: { vi: 'A', en: 'A' }, address: { vi: 'B', en: 'B' },
            description: { vi: 'D', en: 'D' }, amenities: { vi: [], en: [] }, stars: '4', rating: 8.5, estimatedNightlyVnd: 1_000_000
        }, 'en', 2, []);
        assert.ok(mappedHotel.id === 'h1');
        const dineEn = biMappers.mapDiningRecordToPlace({
            id: 'd1', name: { vi: 'A', en: 'A' }, area: { vi: 'B', en: 'B' }, address: { vi: 'C', en: 'C' },
            description: { vi: 'D', en: 'D' }, specialty: { vi: 'S', en: 'S' }, tags: { vi: [], en: [] },
            priceVnd: 0, transportHint: { vi: 'Đi bộ', en: 'Walk' }
        }, 'en');
        assert.equal(dineEn.transportHint, 'Walk');
        const dineVi = biMappers.mapDiningRecordToPlace({
            id: 'd2', name: { vi: 'A', en: 'A' }, area: { vi: 'B', en: 'B' }, address: { vi: 'C', en: 'C' },
            description: { vi: 'D', en: 'D' }, specialty: { vi: 'S', en: 'S' }, tags: { vi: [], en: [] },
            priceVnd: 0
        }, 'vi');
        assert.equal(dineVi.transportHint, 'Đi bộ / Taxi');
        const attrEn = biMappers.mapAttractionRecordToPlace({
            id: 'a1', name: { vi: 'A', en: 'A' }, area: { vi: 'B', en: 'B' }, address: { vi: 'C', en: 'C' },
            description: { vi: 'D', en: 'D' }, tags: { vi: [], en: [] }, priceVnd: 0, transportHint: { vi: 'Xe', en: 'Car' }
        }, 'en');
        assert.equal(attrEn.priceNote, 'Free');
        assert.equal(attrEn.transportHint, 'Car');
        const attrVi = biMappers.mapAttractionRecordToPlace({
            id: 'a2', name: { vi: 'A', en: 'A' }, area: { vi: 'B', en: 'B' }, address: { vi: 'C', en: 'C' },
            description: { vi: 'D', en: 'D' }, tags: { vi: [], en: [] }, priceVnd: 50000
        }, 'vi');
        assert.equal(attrVi.transportHint, 'Taxi / Xe máy');
        assert.deepEqual(biMappers.mergeLocalizedPlace({ id: 'p1', images: ['https://keep.jpg'] }, { id: 'p1', images: ['https://m.jpg'] }).images, ['https://keep.jpg']);

        // bilingual-store: empty destination default, non-array LS JSON, non-array IDB rows
        assert.equal(biStore.toDestinationKey(''), 'da-nang');
        const ls = new Map([['tp_bilingual_v1_test_hotels_dn', '{"not":"array"}']]);
        globalThis.localStorage = { getItem: k => ls.get(k) ?? null, setItem: (k, v) => ls.set(k, String(v)), removeItem: k => ls.delete(k) };
        globalThis.indexedDB = {
            open() {
                const req = {};
                queueMicrotask(() => {
                    req.result = {
                        objectStoreNames: { contains: () => true }, createObjectStore: () => {}, close: () => {},
                        transaction: () => ({
                            objectStore: () => ({
                                index: () => ({ getAll: () => { const r = {}; queueMicrotask(() => { r.result = null; r.onsuccess?.(); }); return r; } }),
                                getAll: () => { const r = {}; queueMicrotask(() => { r.result = null; r.onsuccess?.(); }); return r; }
                            })
                        })
                    };
                    req.onsuccess?.();
                });
                return req;
            }
        };
        assert.deepEqual(await biStore.readCollectionRegion('hotels', 'dn'), []);

        // bilingual-catalog localizePlanFromCatalog: days=0, combo hotel 0 VND preserved + positive totalEstimatedVnd preserved
        const cat = await biCatalog.syncDynamicBilingualCatalog('Đà Nẵng');
        cat.hotels[0].estimatedNightlyVnd = 0;
        const loc = biCatalog.localizePlanFromCatalog({
            id: 'p1', request: { destination: 'Đà Nẵng', days: 0 }, flights: [],
            hotels: [
                { id: cat.hotels[0].id, name: 'H', images: ['https://img.test/h.jpg'], totalEstimatedVnd: 999 },
                { id: cat.hotels[1].id, name: 'H2', estimatedNightlyVnd: 500000, totalEstimatedVnd: 999 }
            ],
            places: [], itinerary: []
        }, 'en', cat);
        assert.equal(loc.hotels[0].totalEstimatedVnd, 0);
        assert.equal(loc.hotels[0].images[0], 'https://img.test/h.jpg');
        assert.equal(loc.hotels[1].totalEstimatedVnd, 999);

        // bilingual-assert default destination when active key cleared + hotel without updatedAt
        biCatalog.clearBilingualCatalogCache();
        const origInfo = console.info;
        console.info = () => {};
        try {
            const res = await biAssert.assertDynamicBilingualCatalog(undefined, { ...cat, hotels: [{ ...cat.hotels[0], updatedAt: undefined }, ...cat.hotels.slice(1)] });
            assert.equal(res.destinationKey, 'da-nang');
        } finally {
            console.info = origInfo;
        }
    });

    it('covers db.service, place-image-cache, place-reconcile, xlsx-writer, data-transfer & map helpers', async () => {
        // db.service: non-array legacy LS, no indexedDB fallback, non-array IDB rows, createdAt sort fallback
        const ls = new Map([['tp_saved_trips_v1', '{"bad":1}']]);
        globalThis.localStorage = { getItem: k => ls.get(k) ?? null, setItem: (k, v) => ls.set(k, String(v)), removeItem: k => ls.delete(k) };
        globalThis.indexedDB = undefined;
        assert.deepEqual(await dbSvc.loadTripsFromDb(), []);

        let idbReturn = 'not-array';
        globalThis.indexedDB = {
            open() {
                const req = {};
                queueMicrotask(() => {
                    req.result = {
                        objectStoreNames: { contains: () => true }, createObjectStore: () => {},
                        transaction: () => ({
                            objectStore: () => ({
                                getAll: () => { const r = {}; queueMicrotask(() => { r.result = idbReturn; r.onsuccess?.(); }); return r; }
                            })
                        })
                    };
                    req.onsuccess?.();
                });
                return req;
            }
        };
        assert.deepEqual(await dbSvc.loadTripsFromDb(), []);
        idbReturn = [
            { id: '1', createdAt: '2026-01-01T00:00:00Z' },
            { id: '2', createdAt: '2026-02-01T00:00:00Z' }
        ];
        const loaded = await dbSvc.loadTripsFromDb();
        assert.equal(loaded[0].id, '2');

        // place-image-cache: blob without type in Cache API + missing URL.createObjectURL
        let putCalled = 0;
        globalThis.caches = { open: async () => ({ put: async () => { putCalled++; } }) };
        globalThis.indexedDB = undefined;
        await imgCache.saveImageBlobOffline('https://img.test/notype.jpg', new Blob(['x']));
        assert.equal(putCalled, 1);
        globalThis.URL = undefined;
        assert.equal(await imgCache.getCachedImageBlobUrl('https://img.test/notype.jpg'), null);

        // place-reconcile: proximity match < 40m, missing name/lat skip, attraction collection, empty candidate/cur address
        const prox = reconcileSvc.findMatchingRecord(
            [{ id: 'r1', name: { vi: 'Completely Different', en: '' }, lat: 16.0500, lng: 108.2200 }],
            { name: 'Nearby Place', lat: 16.0501, lng: 108.2200 }
        );
        assert.equal(prox.id, 'r1');
        const recAttr = await reconcileSvc.reconcileAndUpsertPlaces('attractions', 'Đà Nẵng', [
            { name: '', lat: 16, lng: 108 },
            { name: 'Museum', lat: 16.06, lng: 108.22, area: 'Center', address: '1 Main' }
        ]);
        assert.ok(recAttr.records.length >= 1);
        const mEmpty = reconcileMerge.mergeHotelRecord({ id: 'h', name: { vi: 'H', en: 'H' }, area: { vi: '', en: '' }, address: { vi: '', en: '' }, lat: 16, lng: 108, stars: '4★', rating: 8.5 }, { name: 'H', area: '', address: '', lat: 16, lng: 108 }, 'Đà Nẵng', 'danang', '2026-05-01T00:00:00Z', 0);
        assert.ok(mEmpty);

        // xlsx-writer: invalid sheet name fallback, NaN numeric cell, empty formula
        const xlsx = xlsxWriter.buildXlsxWorkbook([{
            name: '???',
            rows: [[{ type: 'number', value: Number.NaN }, { type: 'formula', formula: 'SUM(A1:A1)', value: 0 }]]
        }]);
        assert.equal(xlsx[0], 0x50);

        // data-transfer: null rawJson & invalid delIso
        assert.equal(dataTransfer.parseImportedTrips(null).isOk, false);
        const mergedTrips = dataTransfer.mergeTrips(
            [{ id: 't1', updatedAt: '2026-01-01T00:00:00Z' }],
            [],
            { t1: 'invalid-date' }
        );
        assert.equal(Array.isArray(mergedTrips), true);
        assert.equal(mergedTrips.length, 1);

        // map helpers: smart-tiles NaN x, tile-bounds 0-byte entry, tile-idb blob w/o type & empty key, static mode
        assert.equal(smartTiles.findNearestParentLookupInIndex(new Map(), 12, Number.NaN, 1, 2), null);
        assert.equal(tileBounds.computeCachedZoomRangeForBounds(new Map([['12/1/1', 0]]), { minLat: 16, maxLat: 16.1, minLng: 108.1, maxLng: 108.3 }), null);
        globalThis.caches = { open: async () => ({ put: async () => {} }) };
        await tileIdb.writeTileBlobToStores({ key: '12/1/1', z: 12, x: 1, y: 1, blob: new Blob(['b']), size: 1, updatedAt: Date.now() });
        const rows = [{ key: '', size: 0 }, { key: '12/1/1', size: 0, blob: { size: 0 } }];
        globalThis.indexedDB = {
            open() {
                const req = {};
                queueMicrotask(() => {
                    req.result = {
                        objectStoreNames: { contains: () => true }, createObjectStore: () => {},
                        transaction: () => ({
                            objectStore: () => ({
                                openCursor: () => {
                                    const r = {};
                                    let idx = 0;
                                    const emit = () => {
                                        if (idx < rows.length) {
                                            r.result = { value: rows[idx++], continue: () => queueMicrotask(emit) };
                                        } else {
                                            r.result = null;
                                        }
                                        r.onsuccess?.({ target: r });
                                    };
                                    queueMicrotask(emit);
                                    return r;
                                }
                            })
                        })
                    };
                    req.onsuccess?.();
                });
                return req;
            }
        };
        const idxMap = new Map();
        await tileIdb.loadTileIndexFromIndexedDb(idxMap);
        assert.equal(idxMap.get('12/1/1'), 0);

        globalThis.__TP_STATIC_MODE__ = true;
        assert.equal(tripMapRenderer.isLowBandwidthOrOffline(), true);
    });
});
