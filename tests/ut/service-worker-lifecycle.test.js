'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..', '..');
const SW_PATH = path.join(ROOT, 'src', 'sw.js');
const cv = require('../../scripts/cache-version');

function createFakeCacheStore() {
    const stores = new Map();
    const ensure = name => {
        if (!stores.has(name)) stores.set(name, new Map());
        return stores.get(name);
    };
    const keyOf = req => (typeof req === 'string' ? req : req.url);
    const caches = {
        async open(name) {
            const map = ensure(name);
            return {
                async put(req, res) { map.set(keyOf(req), res); },
                async match(req, opts = {}) {
                    const target = keyOf(req);
                    if (map.has(target)) return map.get(target);
                    if (opts.ignoreSearch) {
                        const base = target.split('?')[0];
                        for (const [k, v] of map.entries()) if (k.split('?')[0] === base) return v;
                    }
                    return undefined;
                },
                async keys() { return [...map.keys()]; }
            };
        },
        async keys() { return [...stores.keys()]; },
        async delete(name) { return stores.delete(name); },
        async match(req, opts = {}) {
            for (const name of stores.keys()) {
                const hit = await (await caches.open(name)).match(req, opts);
                if (hit) return hit;
            }
            return undefined;
        }
    };
    return { stores, caches };
}

function makeFakeResponse(body, { status = 200, type = 'basic', contentType = 'text/plain' } = {}) {
    return {
        body, status, ok: status >= 200 && status < 300, type,
        headers: { get: k => (k.toLowerCase() === 'content-type' ? contentType : null) },
        clone() { return makeFakeResponse(body, { status, type, contentType }); }
    };
}

function loadSwSandbox(version, fetchImpl, initialCaches = {}) {
    const swSrc = fs.readFileSync(SW_PATH, 'utf8');
    const rendered = cv.renderServiceWorker(swSrc, version, false);
    const { stores, caches } = createFakeCacheStore();
    for (const [name, entries] of Object.entries(initialCaches)) {
        const m = new Map();
        for (const [k, v] of Object.entries(entries)) m.set(k, v);
        stores.set(name, m);
    }

    const listeners = new Map();
    let skipWaitingCount = 0;
    let claimCount = 0;

    const context = {
        self: {
            location: { origin: 'https://example.com' },
            addEventListener: (type, fn) => listeners.set(type, fn),
            skipWaiting: () => { skipWaitingCount++; return Promise.resolve(); },
            clients: { claim: () => { claimCount++; return Promise.resolve(); } }
        },
        caches, URL,
        Response: function FakeResponse(body, init = {}) { return makeFakeResponse(body, { status: init.status || 200 }); },
        AbortController, setTimeout, clearTimeout,
        fetch: fetchImpl
    };
    vm.runInNewContext(rendered, context, { filename: 'sw.js' });

    return {
        stores, caches, listeners,
        get skipWaitingCount() { return skipWaitingCount; },
        get claimCount() { return claimCount; }
    };
}

test('SW install precaches CORE_ASSETS with no-store, skips non-OK, and calls skipWaiting', async () => {
    const fetchOpts = [];
    const sw = loadSwSandbox('prod-aaaaaaaaaa', async (url, opts) => {
        fetchOpts.push({ url, opts });
        if (url === './manifest.webmanifest') return makeFakeResponse('missing', { status: 404 });
        return makeFakeResponse(`body:${url}`, { status: 200 });
    });

    let waitPromise;
    sw.listeners.get('install')({ waitUntil: p => { waitPromise = p; } });
    await waitPromise;

    assert.equal(sw.skipWaitingCount, 1);
    assert.ok(fetchOpts.length >= 6);
    assert.ok(fetchOpts.every(f => f.opts && f.opts.cache === 'no-store'));

    const cache = sw.stores.get('tp-offline-v2-prod-aaaaaaaaaa');
    assert.ok(cache && cache.has('./index.html'));
    assert.ok(!cache.has('./manifest.webmanifest'));
    assert.ok(!cache.has('./ui-preferences-boot.js'));
});

test('SW activate deletes old version caches while preserving current and persistent offline stores', async () => {
    const sw = loadSwSandbox('prod-bbbbbbbbbb', async () => makeFakeResponse('ok'), {
        'tp-offline-v1-old': { './index.html': makeFakeResponse('old1') },
        'tp-offline-v2-prod-aaaaaaaaaa': { './index.html': makeFakeResponse('old2') },
        'legacy-app-cache': { './x': makeFakeResponse('legacy') },
        'tp-offline-v2-prod-bbbbbbbbbb': { './index.html': makeFakeResponse('current') },
        'tp-offline-media-v1': { 'https://img.example/a.webp': makeFakeResponse('media') },
        'tp-map-tiles-v1': { '12/1/2': makeFakeResponse('tile') }
    });

    let waitPromise;
    sw.listeners.get('activate')({ waitUntil: p => { waitPromise = p; } });
    await waitPromise;

    assert.equal(sw.claimCount, 1);
    assert.deepEqual([...sw.stores.keys()].sort(), [
        'tp-map-tiles-v1', 'tp-offline-media-v1', 'tp-offline-v2-prod-bbbbbbbbbb'
    ]);
});

test('SW message SKIP_WAITING triggers skipWaiting()', () => {
    const sw = loadSwSandbox('prod-cccccccccc', async () => makeFakeResponse('ok'));
    sw.listeners.get('message')({ data: { type: 'SKIP_WAITING' } });
    assert.equal(sw.skipWaitingCount, 1);
    sw.listeners.get('message')({ data: { type: 'OTHER' } });
    assert.equal(sw.skipWaitingCount, 1);
});

test('SW fetch Network-First caches ok responses, skips 4xx/5xx/HTML-for-JS, bypasses sw.js, and serves current cache offline', async () => {
    let shouldFail = false;
    let nextRes = makeFakeResponse('console.log(2)', { status: 200, contentType: 'application/javascript' });
    const sw = loadSwSandbox('prod-dddddddddd', async () => {
        if (shouldFail) throw new Error('offline');
        return nextRes;
    }, {
        'tp-offline-v2-prod-oldoldold0': {
            'https://example.com/bundle.min.js': makeFakeResponse('stale-old-version', { status: 200 })
        }
    });

    const dispatchFetch = (url, mode = 'cors') => {
        let responded = null;
        sw.listeners.get('fetch')({ request: { method: 'GET', url, mode }, respondWith: p => { responded = p; } });
        return responded;
    };

    assert.equal(dispatchFetch('https://example.com/sw.js'), null);

    const rOk = await dispatchFetch('https://example.com/bundle.min.js?v=prod-dddddddddd');
    assert.equal(rOk.status, 200);
    await new Promise(r => setImmediate(r));
    const currentCache = sw.stores.get('tp-offline-v2-prod-dddddddddd');
    assert.ok(currentCache && currentCache.has('https://example.com/bundle.min.js?v=prod-dddddddddd'));

    nextRes = makeFakeResponse('err', { status: 500, contentType: 'text/plain' });
    const r500 = await dispatchFetch('https://example.com/bad-chunk.js');
    assert.equal(r500.status, 500);
    await new Promise(r => setImmediate(r));
    assert.ok(!currentCache.has('https://example.com/bad-chunk.js'));

    nextRes = makeFakeResponse('<html>404</html>', { status: 200, contentType: 'text/html' });
    await dispatchFetch('https://example.com/missing-chunk.js');
    await new Promise(r => setImmediate(r));
    assert.ok(!currentCache.has('https://example.com/missing-chunk.js'));

    shouldFail = true;
    const rOffline = await dispatchFetch('https://example.com/bundle.min.js?v=new');
    assert.equal(rOffline.body, 'console.log(2)');

    const rMiss = await dispatchFetch('https://example.com/never-cached.js');
    assert.equal(rMiss.status, 503);
});
