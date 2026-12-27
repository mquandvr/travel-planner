'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const origIdb = global.indexedDB;
const origLs = global.localStorage;
const origBc = global.BroadcastChannel;
const origNav = global.navigator;
const origCaches = global.caches;

let biStore;
let dbSvc;
let offStorage;

test.before(async () => {
    biStore = await loadTsModule(path.join(ROOT, 'src/services/bilingual-store.service.ts'));
    dbSvc = await loadTsModule(path.join(ROOT, 'src/services/db.service.ts'));
    offStorage = await loadTsModule(path.join(ROOT, 'src/services/offline-package-storage.helper.ts'));
});

test.afterEach(() => {
    offStorage.clearOfflinePackageStorage();
    global.indexedDB = origIdb;
    global.localStorage = origLs;
    global.BroadcastChannel = origBc;
    global.caches = origCaches;
    if (origNav === undefined) delete global.navigator;
    else Object.defineProperty(global, 'navigator', { value: origNav, configurable: true, writable: true });
});

function installMockIdb(stores) {
    global.indexedDB = {
        open: () => {
            const db = {
                objectStoreNames: { contains: () => false },
                createObjectStore: n => {
                    if (!stores.has(n)) stores.set(n, new Map());
                    return { createIndex() {} };
                },
                close() {},
                transaction: name => {
                    const map = stores.get(name) || new Map();
                    stores.set(name, map);
                    const tx = {
                        objectStore: () => ({
                            put: rec => map.set(rec.id || rec.tripId, rec),
                            get: k => { const r = { result: map.get(k) }; queueMicrotask(() => r.onsuccess?.()); return r; },
                            getAll: () => { const r = { result: [...map.values()] }; queueMicrotask(() => r.onsuccess?.()); return r; },
                            index: () => ({ getAll: dk => { const r = { result: [...map.values()].filter(v => v.destinationKey === dk) }; queueMicrotask(() => r.onsuccess?.()); return r; } }),
                            delete: k => map.delete(k),
                            clear: () => map.clear()
                        })
                    };
                    queueMicrotask(() => tx.oncomplete?.());
                    return tx;
                }
            };
            const req = { result: db };
            queueMicrotask(() => { req.onupgradeneeded?.(); req.onsuccess?.(); });
            return req;
        }
    };
}

test('bilingual-store.service covers IDB read/upsert/clear, localStorage fallback, and error guards', async () => {
    const lsMap = new Map();
    global.localStorage = {
        get length() { return lsMap.size; },
        key: i => [...lsMap.keys()][i] ?? null,
        getItem: k => lsMap.get(k) ?? null,
        setItem: (k, v) => lsMap.set(k, v),
        removeItem: k => lsMap.delete(k)
    };
    const stores = new Map();
    installMockIdb(stores);

    assert.equal(biStore.toDestinationKey('!!!'), 'da-nang');
    const upserted = await biStore.upsertCollectionRegion('hotels', 'da-nang', [
        { id: 'h1', destinationKey: 'da-nang', updatedAt: '' },
        { id: '', destinationKey: 'da-nang', updatedAt: '' }
    ]);
    assert.equal(upserted.length, 1);
    const readBack = await biStore.readCollectionRegion('hotels', 'da-nang');
    assert.equal(readBack.length, 1);
    await biStore.clearAllBilingualRegions();
    assert.equal(lsMap.size, 0);

    // Throwing localStorage & unavailable IDB degrade cleanly
    global.indexedDB = undefined;
    global.localStorage = { get length() { throw new Error('err'); }, getItem() { return 'not-array'; }, setItem() {} };
    assert.deepEqual(await biStore.readCollectionRegion('hotels', 'da-nang'), []);
    await biStore.clearAllBilingualRegions();
});

test('db.service covers BroadcastChannel sync, persistent storage, and IDB load/save/legacy migration', async () => {
    const lsMap = new Map();
    global.localStorage = { getItem: k => lsMap.get(k) ?? null, setItem: (k, v) => lsMap.set(k, v) };

    // BroadcastChannel: missing, throwing, and working subscribe/broadcast
    global.BroadcastChannel = undefined;
    dbSvc.broadcastSync('trips-updated');
    const noopUnsub = dbSvc.subscribeSync(() => {});
    noopUnsub();

    const listeners = [];
    global.BroadcastChannel = class {
        postMessage(data) { listeners.forEach(fn => fn({ data })); }
        addEventListener(_t, fn) { listeners.push(fn); }
        removeEventListener(_t, fn) { const i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); }
        close() {}
        unref() {}
    };
    const seen = [];
    const unsub = dbSvc.subscribeSync(t => seen.push(t));
    dbSvc.broadcastSync('trips-updated');
    dbSvc.broadcastSync('prefs-updated');
    listeners.forEach(fn => fn({ data: { type: 'ignored' } }));
    assert.deepEqual(seen, ['trips-updated', 'prefs-updated']);
    unsub();

    // requestPersistentStorage: unavailable, already persisted, newly persisted, throwing
    Object.defineProperty(global, 'navigator', { value: undefined, configurable: true, writable: true });
    assert.equal(await dbSvc.requestPersistentStorage(), false);
    Object.defineProperty(global, 'navigator', { value: { storage: { persisted: async () => true, persist: async () => false } }, configurable: true, writable: true });
    assert.equal(await dbSvc.requestPersistentStorage(), true);
    Object.defineProperty(global, 'navigator', { value: { storage: { persisted: async () => false, persist: async () => true } }, configurable: true, writable: true });
    assert.equal(await dbSvc.requestPersistentStorage(), true);
    Object.defineProperty(global, 'navigator', { value: { storage: { persisted: async () => { throw new Error('e'); }, persist: async () => false } }, configurable: true, writable: true });
    assert.equal(await dbSvc.requestPersistentStorage(), false);

    // IDB legacy migration & sorted load & save
    const stores = new Map();
    installMockIdb(stores);
    const t1 = { id: 't1', updatedAt: '2026-01-01', createdAt: '2026-01-01' };
    const t2 = { id: 't2', updatedAt: '2026-06-01', createdAt: '2026-01-01' };
    lsMap.set('tp_saved_trips_v1', JSON.stringify([t1, t2]));
    const migrated = await dbSvc.loadTripsFromDb();
    assert.equal(migrated.length, 2);
    const sorted = await dbSvc.loadTripsFromDb();
    assert.equal(sorted[0].id, 't2');
});

test('offline-package-storage.helper covers IDB save/load/delete, Cache API blob fetch, and route/tile extraction', async () => {
    const stores = new Map();
    installMockIdb(stores);
    const cachePut = new Map();
    global.caches = { open: async () => ({ put: async (u, r) => cachePut.set(u, r) }) };

    const rec = { tripId: 'pkg-1', savedAt: '2026-01-01', destination: 'Da Nang', planJson: '{}', routeCoords: [], imageBlobs: {}, tileBlobs: {}, totalBytes: 10 };
    await offStorage.saveOfflinePackageRecord(rec);
    offStorage.clearOfflinePackageStorage();
    const fromIdb = await offStorage.loadTripOfflinePackage('pkg-1');
    assert.equal(fromIdb.tripId, 'pkg-1');
    await offStorage.deleteOfflinePackageRecord('pkg-1');
    assert.equal(await offStorage.loadTripOfflinePackage('pkg-1'), null);

    // fetchBinaryBlob: ok (with Cache API), !ok, throwing fetch, throwing Cache API
    const blob = await offStorage.fetchBinaryBlob('https://img.test/a.jpg', async () => ({ ok: true, blob: async () => new Blob(['xy']) }));
    assert.equal(blob.size, 2);
    assert.equal(cachePut.has('https://img.test/a.jpg'), true);
    assert.equal(await offStorage.fetchBinaryBlob('https://img.test/404.jpg', async () => ({ ok: false })), null);
    assert.equal(await offStorage.fetchBinaryBlob('https://img.test/err.jpg', async () => { throw new Error('net'); }), null);
    global.caches = { open: async () => { throw new Error('quota'); } };
    assert.ok(await offStorage.fetchBinaryBlob('https://img.test/b.jpg', async () => ({ ok: true, blob: async () => new Blob(['z']) })));

    // extractPlanRouteCoords & computeTripTileKeys
    const coords = offStorage.extractPlanRouteCoords({ places: [{ id: 'p1', name: 'A', lat: 16.06, lng: 108.22, days: [1, 1] }, { id: 'p2', name: 'Bad', lat: NaN, lng: NaN }] });
    assert.equal(coords[0].stops.length, 1);
    assert.equal(offStorage.computeTripTileKeys({ places: [], hotels: [] }).length, 0);
    assert.equal(offStorage.computeTripTileKeys({ places: [{ lat: 16.06, lng: 108.22 }], hotels: [{ lat: 16.07, lng: 108.24 }] }, 4).length, 4);
});
