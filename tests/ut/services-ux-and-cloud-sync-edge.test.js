'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const origWin = global.window;
const origDoc = global.document;
const origNav = global.navigator;
const origLs = global.localStorage;
const origFetch = global.fetch;

let uxSvc;
let cloudDb;
let themeReg;

test.before(async () => {
    uxSvc = await loadTsModule(path.join(ROOT, 'src/services/ux.service.ts'));
    cloudDb = await loadTsModule(path.join(ROOT, 'src/services/cloud-db.service.ts'));
    themeReg = await loadTsModule(path.join(ROOT, 'src/core/plugins/theme.registry.ts'));
});

test.afterEach(() => {
    cloudDb.resetCloudSyncDiffCache();
    global.window = origWin;
    global.document = origDoc;
    global.localStorage = origLs;
    global.fetch = origFetch;
    if (origNav === undefined) delete global.navigator;
    else Object.defineProperty(global, 'navigator', { value: origNav, configurable: true, writable: true });
});

test('ux.service covers ViewTransition branches, hapticTap, wakeLock errors, intent state, hashchange nav, and theme listing', async () => {
    // 1. runViewTransition: Chromium with finished promise, without finished, throwing startViewTransition, WebKit skip
    Object.defineProperty(global, 'navigator', { value: { userAgent: 'Chrome/125', vibrate: () => true }, configurable: true, writable: true });
    global.window = { matchMedia: () => ({ matches: false }) };
    let ran = 0;
    let resolveFin;
    global.document = {
        startViewTransition: cb => {
            cb();
            return {
                finished: new Promise(r => { resolveFin = r; }),
                ready: Promise.reject(new Error('r')),
                updateCallbackDone: Promise.reject(new Error('u'))
            };
        }
    };
    uxSvc.runViewTransition(() => { ran++; });
    uxSvc.runViewTransition(() => { ran++; }); // re-entrant while _isInViewTransition -> direct updateDom
    resolveFin();
    await new Promise(r => setTimeout(r, 15));
    assert.equal(ran, 2);

    global.document = { startViewTransition: cb => { cb(); return {}; } };
    uxSvc.runViewTransition(() => { ran++; });
    global.document = { startViewTransition: () => { throw new Error('vt fail'); } };
    uxSvc.runViewTransition(() => { ran++; });
    assert.equal(ran, 4);

    // hapticTap working & throwing
    uxSvc.hapticTap([10, 20]);
    Object.defineProperty(global, 'navigator', { value: { vibrate: () => { throw new Error('v'); } }, configurable: true, writable: true });
    uxSvc.hapticTap();

    // WakeLock: unsupported, request throws, release throws, release event resets lock
    assert.equal(await uxSvc.toggleWakeLock(), false);
    Object.defineProperty(global, 'navigator', { value: { wakeLock: { request: async () => { throw new Error('denied'); } } }, configurable: true, writable: true });
    assert.equal(await uxSvc.toggleWakeLock(), false);
    let onRel = null;
    const sentinel = { released: false, addEventListener: (_t, fn) => { onRel = fn; }, release: async () => { throw new Error('rel'); } };
    Object.defineProperty(global, 'navigator', { value: { wakeLock: { request: async () => sentinel } }, configurable: true, writable: true });
    assert.equal(await uxSvc.toggleWakeLock(), true);
    assert.equal(uxSvc.isWakeLockActive(), true);
    assert.equal(await uxSvc.toggleWakeLock(), false); // release threw, still resets lock
    await uxSvc.toggleWakeLock();
    onRel?.();
    assert.equal(uxSvc.isWakeLockActive(), false);

    // Intent state save/load
    const lsMap = new Map();
    global.localStorage = { getItem: k => lsMap.get(k) ?? null, setItem: (k, v) => lsMap.set(k, v) };
    const saved = uxSvc.saveIntentState({ lastPage: 'timeline', lastStep: 'result', lastTripId: 't1', lastDestination: 'Da Nang', lastRoute: '#timeline' });
    assert.equal(saved.lastTripId, 't1');
    const saved2 = uxSvc.saveIntentState({});
    assert.equal(saved2.lastPage, 'timeline');

    // initNavigationSync without window & hashchange fallback & pushRouteHash pushState throw fallback
    global.window = undefined;
    uxSvc.initNavigationSync(() => {})();
    uxSvc.pushRouteHash('#home');
    const routes = [];
    const handlers = new Map();
    global.window = {
        location: { hash: '#home', origin: 'https://app.test', href: 'https://app.test/#home' },
        history: { pushState: () => { throw new Error('sec'); } },
        addEventListener: (t, fn) => handlers.set(t, fn),
        removeEventListener: t => handlers.delete(t)
    };
    const detach = uxSvc.initNavigationSync(h => routes.push(h));
    global.window.location.hash = '#planner';
    handlers.get('hashchange')?.();
    assert.deepEqual(routes, ['#planner']);
    uxSvc.pushRouteHash('timeline');
    assert.equal(global.window.location.hash, '#timeline');
    uxSvc.pushRouteHash('#timeline'); // same hash -> no-op
    detach();

    themeReg.ThemeRegistry.register({ id: 't-ux', name: { vi: 'Mặc định', en: '' }, css: './a.css' });
    assert.ok(uxSvc.listRegisteredThemes('en').some(x => x.id === 't-ux'));
});

test('cloud-db.service covers pullTripsFromCloud, abort/network/HTTP errors, and direct RTDB chunk errors', async () => {
    const lsMap = new Map();
    global.localStorage = { getItem: k => lsMap.get(k) ?? null, setItem: (k, v) => lsMap.set(k, v) };
    const cfg = { databaseUrl: 'https://proxy.workers.dev/test_trips', isDisabled: false };
    const rtdbCfg = { databaseUrl: 'https://demo.firebaseio.com/test_trips.json', isDisabled: false };
    const trip = { id: 't1', headline: 'DN', request: { destination: 'Da Nang', origin: 'HN', departDate: '2026-06-01', returnDate: '2026-06-03', days: 3, adults: 2, children: 0 }, itinerary: [] };

    // Offline guard
    Object.defineProperty(global, 'navigator', { value: { onLine: false }, configurable: true, writable: true });
    assert.equal(await cloudDb.pushTripsToCloud([trip], {}, cfg), false);
    assert.equal(await cloudDb.pullTripsFromCloud(cfg), null);
    Object.defineProperty(global, 'navigator', { value: { onLine: true }, configurable: true, writable: true });

    // Disabled config guard
    assert.equal(await cloudDb.pullTripsFromCloud({ databaseUrl: '', isDisabled: true }), null);

    // Pull: success (with data & null data), HTTP 500, network AbortError & generic error
    global.fetch = async () => ({ ok: true, status: 200, json: async () => ({ trips: [trip], tombstones: { dead: '2026-01-01' } }) });
    const pulled = await cloudDb.pullTripsFromCloud(cfg);
    assert.equal(pulled.trips.length, 1);
    assert.equal(cloudDb.getCloudSyncStatus(), 'ok');

    global.fetch = async () => ({ ok: true, status: 200, json: async () => null });
    assert.deepEqual(await cloudDb.pullTripsFromCloud(cfg), { trips: [], tombstones: {} });

    global.fetch = async () => ({ ok: false, status: 500, statusText: 'Err', text: async () => 'fail' });
    assert.equal(await cloudDb.pullTripsFromCloud(cfg), null);
    assert.equal(cloudDb.getCloudSyncStatus(), 'error');

    global.fetch = async () => { const e = new Error('aborted'); e.name = 'AbortError'; throw e; };
    assert.equal(await cloudDb.pullTripsFromCloud(cfg), null);
    global.fetch = async () => { throw new Error('ECONNRESET'); };
    assert.equal(await cloudDb.pullTripsFromCloud(cfg), null);

    // Push: proxy HTTP 500, network error, direct RTDB PUT error, direct RTDB PATCH network error
    global.fetch = async () => ({ ok: false, status: 500, statusText: 'Err', text: async () => 'boom' });
    assert.equal(await cloudDb.pushTripsToCloud([trip], {}, cfg, { isForce: true }), false);
    global.fetch = async () => { throw new Error('net down'); };
    assert.equal(await cloudDb.pushTripsToCloud(() => ({ trips: [trip], tombstones: {} }), {}, cfg, { isForce: true }), false);

    global.fetch = async () => ({ ok: false, status: 500, statusText: 'Err', text: async () => 'rtdb err' });
    assert.equal(await cloudDb.pushTripsToCloud([trip], { old: '2026-01-01' }, rtdbCfg, { isForce: true }), false);
    global.fetch = async (_u, init) => {
        if (init?.method === 'PATCH') throw new Error('patch fail');
        return { ok: true, status: 200, text: async () => '{}' };
    };
    assert.equal(await cloudDb.pushTripsToCloud([trip], { old: '2026-01-01' }, rtdbCfg, { isForce: true }), false);
});
