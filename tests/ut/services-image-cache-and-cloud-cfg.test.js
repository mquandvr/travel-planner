'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const origLs = global.localStorage;
const origIdb = global.indexedDB;
const origCaches = global.caches;
const origCreateUrl = URL.createObjectURL;

let imgCache;
let cloudCfg;

test.before(async () => {
    imgCache = await loadTsModule(path.join(ROOT, 'src/services/place-image-cache.helper.ts'));
    cloudCfg = await loadTsModule(path.join(ROOT, 'src/services/cloud-db-config.helper.ts'));
});

test.afterEach(() => {
    imgCache.clearPlaceImageCache();
    global.localStorage = origLs;
    global.indexedDB = origIdb;
    global.caches = origCaches;
    URL.createObjectURL = origCreateUrl;
});

test('place-image-cache.helper covers mem/LS/IDB URL cache, offline blob store, Cache API, and precachePlaceImageBlobs', async () => {
    const lsMap = new Map();
    global.localStorage = {
        getItem: k => lsMap.get(k) ?? null,
        setItem: (k, v) => lsMap.set(k, v),
        removeItem: k => lsMap.delete(k)
    };
    const urlStore = new Map();
    const blobStore = new Map();
    const cachePut = new Map();
    const created = [];

    const mkStore = map => ({
        put: rec => map.set(rec.key || rec.url, rec),
        get: key => { const req = { result: map.get(key) }; queueMicrotask(() => req.onsuccess?.()); return req; }
    });
    global.indexedDB = {
        open: () => {
            const db = {
                objectStoreNames: { contains: () => false },
                createObjectStore: n => created.push(n),
                close() {},
                transaction: () => {
                    const tx = { objectStore: n => mkStore(n === 'blobs' ? blobStore : urlStore) };
                    queueMicrotask(() => tx.oncomplete?.());
                    return tx;
                }
            };
            const req = { result: db };
            queueMicrotask(() => { req.onupgradeneeded?.(); req.onsuccess?.(); });
            return req;
        }
    };
    global.caches = { open: async () => ({ put: async (u, r) => cachePut.set(u, r) }) };
    URL.createObjectURL = () => 'blob:http://localhost/img-1';

    const now = Date.now();
    imgCache.writePlaceImageCache('k1', { ts: now, url: 'https://img.test/1.jpg', urls: ['https://img.test/1.jpg'], source: 'osm-tag' });
    await new Promise(r => setTimeout(r, 15));
    assert.ok(created.includes('urls') && created.includes('blobs'));
    assert.equal(imgCache.readPlaceImageCacheSync('k1', now).url, 'https://img.test/1.jpg');

    // Clear memory & LS -> readPlaceImageCache falls back to IndexedDB
    imgCache.clearPlaceImageCache();
    const fromIdb = await imgCache.readPlaceImageCache('k1', now);
    assert.equal(fromIdb.url, 'https://img.test/1.jpg');

    // Read from LS when memory cleared
    imgCache.clearPlaceImageCache();
    lsMap.set(`tp_place_image_cache_v${imgCache.CACHE_VERSION}`, JSON.stringify({ k2: { ts: now, url: 'https://img.test/2.jpg', source: 'osm-tag' } }));
    assert.equal(imgCache.readPlaceImageCacheSync('k2', now).url, 'https://img.test/2.jpg');

    // saveImageBlobOffline & getCachedImageBlobUrl (empty, blob:, IDB hit, mem hit, miss)
    assert.equal(await imgCache.getCachedImageBlobUrl(''), null);
    assert.equal(await imgCache.getCachedImageBlobUrl('blob:http://localhost/x'), 'blob:http://localhost/x');
    await imgCache.saveImageBlobOffline('https://img.test/1.jpg', new Blob(['abc'], { type: 'image/jpeg' }));
    assert.equal(cachePut.has('https://img.test/1.jpg'), true);
    assert.equal(await imgCache.getCachedImageBlobUrl('https://img.test/1.jpg'), 'blob:http://localhost/img-1');
    assert.equal(await imgCache.getCachedImageBlobUrl('https://img.test/1.jpg'), 'blob:http://localhost/img-1');
    assert.equal(await imgCache.getCachedImageBlobUrl('https://img.test/missing.jpg'), null);

    // precachePlaceImageBlobs: empty/invalid, ok, !ok, empty blob, throwing fetch, maxImages cap
    assert.deepEqual(await imgCache.precachePlaceImageBlobs(['ftp://bad', '']), { savedCount: 0, savedBytes: 0 });
    const res = await imgCache.precachePlaceImageBlobs(
        ['https://img.test/a.jpg', 'https://img.test/a.jpg', 'https://img.test/404.jpg', 'https://img.test/empty.jpg', 'https://img.test/throw.jpg'],
        {
            maxImages: 4,
            fetchFn: async u => {
                if (u.includes('404')) return { ok: false, status: 404 };
                if (u.includes('empty')) return { ok: true, blob: async () => new Blob([]) };
                if (u.includes('throw')) throw new Error('net');
                return { ok: true, blob: async () => new Blob(['12345'], { type: 'image/jpeg' }) };
            }
        }
    );
    assert.equal(res.savedCount, 1);
    assert.equal(res.savedBytes, 5);

    // Missing IDB & throwing Cache API degrade cleanly
    global.indexedDB = undefined;
    global.caches = { open: async () => { throw new Error('quota'); } };
    await imgCache.saveImageBlobOffline('https://img.test/x.jpg', new Blob(['a']));
    assert.equal(await imgCache.readPlaceImageCache('missing', now), null);
    assert.equal(await imgCache.getCachedImageBlobUrl('https://img.test/missing2.jpg'), null);
});

test('cloud-db-config.helper covers endpoint normalization, trip extraction, tombstones, and config persistence', () => {
    const lsMap = new Map();
    global.localStorage = { getItem: k => lsMap.get(k) ?? null, setItem: (k, v) => lsMap.set(k, v) };

    assert.equal(cloudCfg.isDirectFirebaseUrl('https://demo.firebaseio.com/trips.json'), true);
    assert.equal(cloudCfg.isDirectFirebaseUrl('https://proxy.workers.dev/trips'), false);
    assert.equal(cloudCfg.encodeSafeTripKey('a.b#c$d[e]/f'), 'a_b_c_d_e__f');
    assert.equal(cloudCfg.normalizeCloudEndpoint('ftp://bad'), '');
    assert.equal(cloudCfg.normalizeCloudEndpoint('https://demo.firebaseio.com', 'test_trips'), 'https://demo.firebaseio.com/test_trips.json');
    assert.equal(cloudCfg.normalizeCloudEndpoint('https://demo.firebaseio.com/test_trips.json?auth=1', 'test_trips'), 'https://demo.firebaseio.com/test_trips.json?auth=1');
    assert.equal(cloudCfg.normalizeCloudEndpoint('https://proxy.dev/test_trips', 'test_trips'), 'https://proxy.dev/test_trips');
    assert.equal(cloudCfg.normalizeCloudTripEndpoint('https://demo.firebaseio.com/test_trips.json', 't1', 'test_trips'), 'https://demo.firebaseio.com/test_trips/trips/t1.json');
    assert.equal(cloudCfg.normalizeCloudTripEndpoint('https://proxy.dev', 't1', 'test_trips'), 'https://proxy.dev/test_trips/t1');
    assert.equal(cloudCfg.normalizeCloudTripEndpoint('https://proxy.dev', '   ', 'test_trips'), '');

    const validTrip = { id: 't1', headline: 'DN', request: { destination: 'Da Nang' }, itinerary: [] };
    assert.equal(cloudCfg.extractTripsList([validTrip, null, { id: '' }]).length, 1);
    assert.equal(cloudCfg.extractTripsList({ trips: [validTrip] }).length, 1);
    assert.equal(cloudCfg.extractTripsList({ trips: { t1: validTrip } }).length, 1);
    assert.equal(cloudCfg.extractTripsList({ t1: validTrip }).length, 1);
    assert.equal(cloudCfg.extractTripsList(null).length, 0);

    assert.deepEqual(cloudCfg.extractTombstones(null), {});
    assert.deepEqual(cloudCfg.extractTombstones({ tombstones: [] }), {});
    assert.deepEqual(cloudCfg.extractTombstones({ tombstones: { t1: '2026-01-01', bad: '', num: 123 } }), { t1: '2026-01-01' });

    const defCfg = cloudCfg.loadCloudDbConfig();
    assert.equal(defCfg.isUsingDefault, true);
    const saved = cloudCfg.saveCloudDbConfig({ databaseUrl: 'https://custom.proxy.dev', lastSyncedAt: '2026-01-01', isDisabled: true });
    assert.equal(saved.isUsingDefault, false);
    assert.equal(cloudCfg.isCloudDbConfigured(saved), false);
    const reset = cloudCfg.saveCloudDbConfig({ databaseUrl: defCfg.databaseUrl, isDisabled: false });
    assert.equal(reset.isUsingDefault, true);
    assert.equal(cloudCfg.isCloudDbConfigured(reset), true);
});
