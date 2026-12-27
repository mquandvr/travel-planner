const { describe, it, before, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const load = rel => loadTsModule(path.join(ROOT, rel));

let fb;
let rev;

before(async () => {
    // Exercise build-time global overrides in this isolated worker
    globalThis.__TP_CLOUD_PROXY_URL__ = 'https://custom-proxy.example.dev';
    globalThis.__TP_FIREBASE_CONFIG_PROD__ = JSON.stringify({
        projectId: 'prod-override',
        databaseUrl: 'https://prod-db.example.dev',
        apiKey: 'prod-key'
    });
    globalThis.__TP_FIREBASE_CONFIG_TEST__ = JSON.stringify({
        projectId: 'test-override',
        databaseUrl: 'https://test-db.example.dev',
        apiKey: 'test-key'
    });
    fb = await load('src/services/firebase-env.ts');
    rev = await load('src/features/itinerary/infrastructure/osm-reverse-geocode.service.ts');
});

const origStorage = globalThis.localStorage;
const origNavigator = globalThis.navigator;
const origFetch = globalThis.fetch;
const origFirebase = globalThis.firebase;
const origIndexedDB = globalThis.indexedDB;
const origConsoleError = console.error;

function makeMemoryStorage(throwOnGet = false, throwOnSet = false, throwOnRemove = false) {
    const map = new Map();
    return {
        getItem(k) {
            if (throwOnGet) throw new Error('get failed');
            return map.has(k) ? map.get(k) : null;
        },
        setItem(k, v) {
            if (throwOnSet) throw new Error('quota');
            map.set(k, String(v));
        },
        removeItem(k) {
            if (throwOnRemove) throw new Error('remove failed');
            map.delete(k);
        },
        _map: map
    };
}

describe('firebase-env.ts build overrides & persistence adapters', () => {
    afterEach(() => {
        fb.resetFirebaseInitForTests();
        globalThis.firebase = origFirebase;
        globalThis.indexedDB = origIndexedDB;
        console.error = origConsoleError;
    });

    it('resolves prod/test overrides and detects env across hostnames', () => {
        assert.equal(fb.firebaseConfigProd.projectId, 'prod-override');
        assert.equal(fb.firebaseConfigTest.projectId, 'test-override');
        assert.equal(fb.detectAppEnv({ hostname: fb.PRODUCTION_HOSTNAME, search: '?env=test' }), 'production');
        assert.equal(fb.detectAppEnv({ hostname: 'localhost', search: '?env=test' }), 'test');
        assert.equal(fb.detectAppEnv({ hostname: 'preview.dev', search: '' }), 'test');
        assert.equal(fb.getCollectionName('trips', { hostname: fb.PRODUCTION_HOSTNAME, search: '' }), 'trips');
        assert.equal(fb.getCollectionName('trips', { hostname: 'localhost', search: '' }), 'test_trips');
        assert.equal(fb.hasDedicatedTestFirebaseConfig({ projectId: 'p', databaseUrl: 'https://x' }, { projectId: 'a', databaseUrl: 'https://b', apiKey: 'k' }), false);
        assert.equal(fb.hasDedicatedTestFirebaseConfig({ projectId: 'p', databaseUrl: 'https://x', apiKey: 'k2' }, { projectId: 'a', databaseUrl: 'https://b', apiKey: 'k' }), true);
    });

    it('uses global compat adapter with existing apps and enablePersistence', async () => {
        let persistenceOpts = null;
        globalThis.firebase = {
            apps: [{ id: 'existing-app' }],
            initializeApp: () => ({ id: 'new-app' }),
            firestore: () => ({
                enablePersistence: async opts => { persistenceOpts = opts; }
            })
        };
        const st1 = await fb.initFirebaseApp({ hostname: 'localhost', search: '' });
        assert.equal(st1.persistenceMode, 'enablePersistence');
        assert.equal(st1.isPersistenceReady, true);
        assert.deepEqual(persistenceOpts, { synchronizeTabs: true });
        // Cached promise return
        const st2 = await fb.ensureFirebaseInitialized({ hostname: 'localhost', search: '' });
        assert.equal(st2, st1);

        fb.resetFirebaseInitForTests();
        let initedCfg = null;
        globalThis.firebase = {
            apps: [],
            initializeApp: cfg => { initedCfg = cfg; return { id: 'created' }; },
            firestore: () => undefined
        };
        const st3 = await fb.initFirebaseApp({ hostname: fb.PRODUCTION_HOSTNAME, search: '' });
        assert.equal(initedCfg.projectId, 'prod-override');
        assert.equal(st3.persistenceMode, 'none');
        assert.equal(st3.isPersistenceReady, false);
    });

    it('handles persistentLocalCache with/without tabManager, indexeddb fallback, and errors', async () => {
        let passedCache = null;
        const st1 = await fb.initFirebaseApp({ hostname: 'localhost', search: '' }, {
            initializeApp: () => ({}),
            persistentMultipleTabManager: () => ({ multi: true }),
            persistentLocalCache: opts => ({ kind: 'cache', opts }),
            initializeFirestore: (_app, settings) => { passedCache = settings.localCache; }
        });
        assert.equal(st1.persistenceMode, 'persistentLocalCache');
        assert.deepEqual(passedCache, { kind: 'cache', opts: { tabManager: { multi: true } } });

        fb.resetFirebaseInitForTests();
        const st2 = await fb.initFirebaseApp({ hostname: 'localhost', search: '' }, {
            initializeApp: () => ({}),
            persistentLocalCache: opts => ({ kind: 'single', opts }),
            initializeFirestore: (_app, settings) => { passedCache = settings.localCache; }
        });
        assert.equal(st2.persistenceMode, 'persistentLocalCache');
        assert.deepEqual(passedCache, { kind: 'single', opts: undefined });

        fb.resetFirebaseInitForTests();
        globalThis.firebase = undefined;
        globalThis.indexedDB = { open: () => ({}) };
        const st3 = await fb.initFirebaseApp({ hostname: 'localhost', search: '' });
        assert.equal(st3.persistenceMode, 'indexeddb-fallback');
        assert.equal(st3.isPersistenceReady, true);

        fb.resetFirebaseInitForTests();
        const logged = [];
        console.error = (...args) => logged.push(args);
        const st4 = await fb.initFirebaseApp({ hostname: 'localhost', search: '' }, {
            initializeApp: () => { throw Object.assign(new Error('tab-conflict'), { code: 'failed-precondition' }); }
        });
        assert.equal(st4.persistenceMode, 'none');
        assert.equal(st4.persistenceError, 'tab-conflict');
        assert.equal(logged.length, 1);

        fb.resetFirebaseInitForTests();
        const st5 = await fb.initFirebaseApp({ hostname: 'localhost', search: '' }, {
            initializeApp: () => { throw ''; }
        });
        assert.equal(st5.persistenceError, 'persistence_error');
    });
});

describe('osm-reverse-geocode.service.ts full cache, network & error matrix', () => {
    afterEach(() => {
        rev.clearReverseGeocodeCache();
        globalThis.localStorage = origStorage;
        if (origNavigator === undefined) delete globalThis.navigator;
        else Object.defineProperty(globalThis, 'navigator', { value: origNavigator, configurable: true, writable: true });
        globalThis.fetch = origFetch;
    });

    it('returns null on invalid coords, offline mode, aborted signal, non-ok, empty data, and fetch throws', async () => {
        assert.equal(await rev.reverseGeocodeCoordinate(Number.NaN, 108.2), null);
        assert.equal(await rev.reverseGeocodeCoordinate(16.0, Number.POSITIVE_INFINITY), null);

        globalThis.localStorage = undefined;
        Object.defineProperty(globalThis, 'navigator', { value: { onLine: false }, configurable: true, writable: true });
        assert.equal(await rev.reverseGeocodeCoordinate(16.05, 108.21), null);

        Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true, writable: true });
        const ac = new AbortController();
        ac.abort();
        let now = 10_000;
        const tick = () => { now += 2000; return now; };
        assert.equal(await rev.reverseGeocodeCoordinate(16.05, 108.21, { signal: ac.signal, nowFn: tick }), null);

        // non-ok response
        assert.equal(await rev.reverseGeocodeCoordinate(16.05, 108.21, {
            nowFn: tick,
            fetchFn: async () => ({ ok: false, json: async () => ({}) })
        }), null);

        // empty response data and empty formatted address
        assert.equal(await rev.reverseGeocodeCoordinate(16.05, 108.21, {
            nowFn: tick,
            fetchFn: async () => ({ ok: true, json: async () => ({}) })
        }), null);
        assert.equal(await rev.reverseGeocodeCoordinate(16.05, 108.21, {
            nowFn: tick,
            fetchFn: async () => ({ ok: true, json: async () => ({ display_name: '   ' }) })
        }), null);

        // fetch throws
        assert.equal(await rev.reverseGeocodeCoordinate(16.05, 108.21, {
            nowFn: tick,
            fetchFn: async () => { throw new Error('network'); }
        }), null);
    });

    it('deduplicates in-flight requests, caches to localStorage, evicts > 200 entries, and tolerates storage errors', async () => {
        Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true, writable: true });
        const store = makeMemoryStorage();
        globalThis.localStorage = store;

        // Pre-seed 201 entries (including two with ts: 0 to hit both comparator sides)
        const bag = {};
        for (let i = 0; i < 201; i++) {
            bag[`seed_${i}`] = { ts: i < 2 ? 0 : 1000 + i, value: { address: `Addr ${i}`, area: 'Area' } };
        }
        store.setItem('tp_osm_reverse_cache_v1', JSON.stringify(bag));

        let fetchCount = 0;
        let now = 50_000;
        const tick = () => { now += 2000; return now; };
        const mockFetch = async () => {
            fetchCount++;
            return {
                ok: true,
                json: async () => ({
                    display_name: '12 Bach Dang, Hai Chau, Da Nang',
                    address: { house_number: '12', road: 'Bach Dang', suburb: 'Hai Chau', city: 'Da Nang' }
                })
            };
        };

        const [r1, r2] = await Promise.all([
            rev.reverseGeocodeCoordinate(16.0678, 108.2208, { lang: 'en', destination: 'Da Nang', fetchFn: mockFetch, nowFn: tick }),
            rev.reverseGeocodeCoordinate(16.0678, 108.2208, { lang: 'en', destination: 'Da Nang', fetchFn: mockFetch, nowFn: tick })
        ]);
        assert.equal(fetchCount, 1);
        assert.equal(r1.isCached, false);
        assert.equal(r2.address, r1.address);
        const persisted = JSON.parse(store.getItem('tp_osm_reverse_cache_v1'));
        assert.equal(Object.keys(persisted).length, 200);
        assert.equal('seed_0' in persisted, false);

        // Memory cache hit
        const memHit = await rev.reverseGeocodeCoordinate(16.0678, 108.2208, { lang: 'en', nowFn: () => now });
        assert.equal(memHit.isCached, true);

        // Clear memory only via reload-like localStorage hit (keep storage populated)
        const savedRaw = store.getItem('tp_osm_reverse_cache_v1');
        rev.clearReverseGeocodeCache();
        store.setItem('tp_osm_reverse_cache_v1', savedRaw);
        const lsHit = await rev.reverseGeocodeCoordinate(16.0678, 108.2208, { lang: 'en', nowFn: () => now });
        assert.equal(lsHit.isCached, true);

        // Expired localStorage entry -> miss & uses global fetch fallback
        globalThis.fetch = async () => ({
            ok: true,
            json: async () => ({
                display_name: '34 Tran Phu, Da Nang',
                address: { road: 'Tran Phu', city: 'Da Nang' }
            })
        });
        const expired = await rev.reverseGeocodeCoordinate(16.0678, 108.2208, {
            lang: 'en',
            nowFn: () => now + 40 * 24 * 60 * 60 * 1000
        });
        assert.equal(expired.isCached, false);
        assert.match(expired.address, /Tran Phu/);

        // Storage errors on read/write/remove are swallowed
        rev.clearReverseGeocodeCache();
        globalThis.localStorage = makeMemoryStorage(true, true, true);
        const resErr = await rev.reverseGeocodeCoordinate(16.12, 108.25, {
            nowFn: tick,
            fetchFn: mockFetch
        });
        assert.equal(resErr.isCached, false);
        assert.doesNotThrow(() => rev.clearReverseGeocodeCache());

        // Empty localStorage read/write + undefined localStorage write
        globalThis.localStorage = makeMemoryStorage();
        const resEmptyLs = await rev.reverseGeocodeCoordinate(16.13, 108.26, {
            nowFn: tick,
            fetchFn: mockFetch
        });
        assert.equal(resEmptyLs.isCached, false);
        globalThis.localStorage = undefined;
        const resNoLs = await rev.reverseGeocodeCoordinate(16.14, 108.27, {
            nowFn: tick,
            fetchFn: mockFetch
        });
        assert.equal(resNoLs.isCached, false);
    });
});
