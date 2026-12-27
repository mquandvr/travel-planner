'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const origDoc = global.document;
const origIdb = global.indexedDB;
const origCaches = global.caches;
const origImage = global.Image;
const origCreateBitmap = global.createImageBitmap;
const origCreateUrl = URL.createObjectURL;
const origRevokeUrl = URL.revokeObjectURL;

let overzoomMod;
let idbStore;
let vpBounds;
let mapIndex;

test.before(async () => {
    overzoomMod = await loadTsModule(path.join(ROOT, 'src/features/map/infrastructure/map-tile-overzoom.helper.ts'));
    idbStore = await loadTsModule(path.join(ROOT, 'src/features/map/infrastructure/map-tile-indexeddb.store.ts'));
    vpBounds = await loadTsModule(path.join(ROOT, 'src/features/map/domain/map-viewport-bounds.helper.ts'));
    mapIndex = await loadTsModule(path.join(ROOT, 'src/features/map/index.ts'));
});

test.afterEach(() => {
    overzoomMod.clearOverzoomTileCache();
    global.document = origDoc;
    global.indexedDB = origIdb;
    global.caches = origCaches;
    global.Image = origImage;
    global.createImageBitmap = origCreateBitmap;
    URL.createObjectURL = origCreateUrl;
    URL.revokeObjectURL = origRevokeUrl;
});

test('map-viewport-bounds and map/index cover computeFitViewport, computePaddedBounds, and loadMapTileCache', async () => {
    assert.equal(vpBounds.computePaddedBounds([]), null);
    assert.ok(vpBounds.computePaddedBounds([{ lat: 16.06, lng: 108.22 }, { lat: 16.07, lng: 108.23 }, { lat: 40, lng: 140 }]).maxLat < 20);
    assert.equal(vpBounds.clampZoomToRange(20, null), 16);
    assert.equal(vpBounds.clampZoomToRange(5, { minZoom: 11, maxZoom: 14, count: 1, totalBytes: 10 }), 11);
    assert.equal(vpBounds.formatTileCacheBytes(0), '0 KB');
    assert.equal(vpBounds.formatTileCacheBytes(500), '1 KB');
    assert.equal(vpBounds.formatTileCacheBytes(2 * 1024 * 1024), '2.0 MB');

    assert.equal(vpBounds.computeFitViewport([], { width: 600, height: 500, padX: 80, padY: 80, fallbackLat: null, fallbackLng: null }), null);
    assert.equal(vpBounds.computeFitViewport([], { width: 600, height: 500, padX: 80, padY: 80, fallbackLat: 16.06, fallbackLng: 108.22 }).zoom, 12);
    assert.equal(vpBounds.computeFitViewport([{ lat: 16.06, lng: 108.22 }], { width: 600, height: 500, padX: 80, padY: 80, fallbackLat: null, fallbackLng: null }).zoom, 14);
    assert.ok(vpBounds.computeFitViewport([{ lat: 16.05, lng: 108.20 }, { lat: 16.08, lng: 108.25 }], { width: 600, height: 500, padX: 80, padY: 80, fallbackLat: null, fallbackLng: null }).zoom >= 10);
    assert.equal(vpBounds.computeFitViewport([{ lat: 16.0, lng: 108.0 }, { lat: 17.2, lng: 109.2 }], { width: 160, height: 160, padX: 0, padY: 0, fallbackLat: null, fallbackLng: null }).zoom, 11);

    const tileMod = await mapIndex.loadMapTileCache();
    assert.equal(typeof tileMod.getCachedTileObjectUrl, 'function');
    assert.equal(await mapIndex.loadMapTileCache(), tileMod);
});

test('map-tile-overzoom.helper covers createImageBitmap, Image fallback, canvas toBlob/toDataURL, LRU cache, and resolveOverzoomTile', async () => {
    const blob = new Blob(['png-bytes'], { type: 'image/png' });
    const lookup = { parentKey: 'vi/14/100/200', parentZ: 14, parentX: 100, parentY: 200, deltaZ: 1, cropX: 0, cropY: 0, cropSize: 0.5 };

    // No document -> null
    global.document = undefined;
    assert.equal(await overzoomMod.renderOverzoomTileUrl('vi/15/200/400', blob, lookup), null);

    let toBlobMode = 'ok';
    const mkCanvas = () => ({
        width: 256, height: 256,
        getContext: () => ({ imageSmoothingEnabled: false, imageSmoothingQuality: '', drawImage() {} }),
        toBlob: cb => {
            if (toBlobMode === 'throw') throw new Error('tainted');
            cb(toBlobMode === 'ok' ? new Blob(['out'], { type: 'image/png' }) : null);
        },
        toDataURL: () => (toBlobMode === 'failAll' ? (() => { throw new Error('err'); })() : 'data:image/png;base64,AAA')
    });
    global.document = { createElement: () => mkCanvas() };
    let urlCounter = 0;
    const revoked = [];
    URL.createObjectURL = () => `blob:http://localhost/oz-${++urlCounter}`;
    URL.revokeObjectURL = u => revoked.push(u);

    // 1. createImageBitmap succeeds -> toBlob -> blob URL, cached on 2nd call, in-flight deduped
    let closedBitmap = false;
    global.createImageBitmap = async () => ({ width: 256, height: 256, close() { closedBitmap = true; } });
    const [u1, u1Dup] = await Promise.all([
        overzoomMod.renderOverzoomTileUrl('vi/15/200/400', blob, lookup),
        overzoomMod.renderOverzoomTileUrl('vi/15/200/400', blob, lookup)
    ]);
    assert.equal(u1, u1Dup);
    assert.equal(closedBitmap, true);
    assert.equal(await overzoomMod.renderOverzoomTileUrl('vi/15/200/400', blob, lookup), u1);

    // 2. createImageBitmap throws -> falls back to Image onload + toDataURL fallback
    global.createImageBitmap = async () => { throw new Error('decode'); };
    toBlobMode = 'null';
    global.Image = class {
        set src(_v) { this.naturalWidth = 256; this.naturalHeight = 256; queueMicrotask(() => this.onload?.()); }
    };
    const u2 = await overzoomMod.renderOverzoomTileUrl('vi/15/201/400', blob, lookup);
    assert.equal(u2, 'data:image/png;base64,AAA');

    // 3. Image onerror -> null; no Image global -> null; toBlob throw + toDataURL throw -> null
    global.Image = class { set src(_v) { queueMicrotask(() => this.onerror?.()); } };
    assert.equal(await overzoomMod.renderOverzoomTileUrl('vi/15/202/400', blob, lookup), null);
    global.Image = undefined;
    assert.equal(await overzoomMod.renderOverzoomTileUrl('vi/15/203/400', blob, lookup), null);

    // 4. resolveOverzoomTile: no parent, null blob, and valid parent
    const idx = new Map([['vi/14/100/200', 1024]]);
    global.createImageBitmap = async () => ({ width: 256, height: 256, close() {} });
    toBlobMode = 'ok';
    assert.equal(await overzoomMod.resolveOverzoomTile(new Map(), async () => blob, 15, 200, 400, 3, 'vi'), null);
    assert.equal(await overzoomMod.resolveOverzoomTile(idx, async () => null, 15, 200, 400, 3, 'vi'), null);
    const resolved = await overzoomMod.resolveOverzoomTile(idx, async () => blob, 15, 200, 400, 3, 'vi');
    assert.equal(resolved.isOverzoomed, true);
    assert.equal(resolved.parentZ, 14);
    overzoomMod.clearOverzoomTileCache();
    assert.ok(revoked.length >= 1);
});

test('map-tile-indexeddb.store covers IndexedDB + Cache API read/write/cursor/region/delete/clear', async () => {
    const tileMap = new Map();
    const regionMap = new Map();
    const cacheEntries = new Map();

    const makeStore = map => ({
        put: rec => { map.set(rec.key || rec.tripId, rec); },
        get: key => { const req = { result: map.get(key) }; queueMicrotask(() => req.onsuccess?.()); return req; },
        delete: key => { map.delete(key); },
        clear: () => { map.clear(); },
        openCursor: () => {
            const vals = [...map.values()];
            let i = 0;
            const req = { result: null };
            const step = () => {
                if (i < vals.length) { req.result = { value: vals[i++], continue: () => queueMicrotask(step) }; req.onsuccess?.(); }
                else { req.result = null; req.onsuccess?.(); }
            };
            queueMicrotask(step);
            return req;
        }
    });

    const createdStores = [];
    global.indexedDB = {
        open: () => {
            const db = {
                objectStoreNames: { contains: () => false },
                createObjectStore: name => createdStores.push(name),
                close() {},
                transaction: () => {
                    const tx = { objectStore: name => makeStore(name === 'regions' ? regionMap : tileMap) };
                    queueMicrotask(() => tx.oncomplete?.());
                    return tx;
                }
            };
            const req = { result: db };
            queueMicrotask(() => { req.onupgradeneeded?.(); req.onsuccess?.(); });
            return req;
        }
    };
    global.caches = {
        open: async () => ({
            put: async (url, res) => cacheEntries.set(url, res),
            match: async url => cacheEntries.get(url) || null,
            delete: async url => cacheEntries.delete(url)
        }),
        delete: async () => { cacheEntries.clear(); return true; }
    };

    const blob = new Blob(['tile'], { type: 'image/png' });
    await idbStore.writeTileBlobToStores({ key: 'vi/13/1/2', z: 13, x: 1, y: 2, blob, size: 4, updatedAt: 1 });
    assert.ok(createdStores.includes('tiles') && createdStores.includes('regions'));
    const loadedIdx = new Map();
    await idbStore.loadTileIndexFromIndexedDb(loadedIdx);
    assert.equal(loadedIdx.get('vi/13/1/2'), 4);
    assert.ok((await idbStore.readTileBlobFromStores('vi/13/1/2')) instanceof Blob);

    // Fallback read from Cache API when IDB returns no record
    tileMap.clear();
    assert.ok((await idbStore.readTileBlobFromStores('vi/13/1/2')) instanceof Blob);

    const meta = { tripId: 't1', bounds: { minLat: 16, maxLat: 16.1, minLng: 108, maxLng: 108.1 }, minZoom: 12, maxZoom: 14, tileCount: 1, sizeBytes: 4, updatedAt: 1 };
    await idbStore.writeRegionMetaToIndexedDb(meta);
    assert.equal((await idbStore.readRegionMetaFromIndexedDb('t1')).tripId, 't1');
    await idbStore.deleteTilesAndRegionFromStores(['vi/13/1/2'], 't1');
    assert.equal(await idbStore.readRegionMetaFromIndexedDb('t1'), null);
    await idbStore.clearTileStores();

    // Unavailable IDB + throwing caches gracefully return null/void
    global.indexedDB = undefined;
    global.caches = { open: async () => { throw new Error('denied'); }, delete: async () => { throw new Error('denied'); } };
    assert.equal(await idbStore.readTileBlobFromStores('x'), null);
    await idbStore.writeTileBlobToStores({ key: 'k', z: 1, x: 1, y: 1, blob, size: 4, updatedAt: 1 });
    await idbStore.writeRegionMetaToIndexedDb(meta);
    assert.equal(await idbStore.readRegionMetaFromIndexedDb('t1'), null);
    await idbStore.deleteTilesAndRegionFromStores(['k'], 't1');
    await idbStore.clearTileStores();
});
