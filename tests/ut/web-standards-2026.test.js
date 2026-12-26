'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '..', '..');
const origWindow = globalThis.window;
const origDocument = globalThis.document;
const origNavigator = globalThis.navigator;

test.afterEach(() => {
    globalThis.window = origWindow;
    globalThis.document = origDocument;
    Object.defineProperty(globalThis, 'navigator', { value: origNavigator, configurable: true });
});

test('ux.service handles reduced-motion, view-transition fallback, and wake-lock lifecycle safely', async () => {
    const ux = await loadTsModule(path.join(ROOT, 'src/services/ux.service.ts'));
    let ran = false;
    ux.runViewTransition(() => { ran = true; });
    assert.equal(ran, true);
    assert.equal(ux.isWakeLockSupported(), false);
    assert.equal(ux.isWakeLockActive(), false);

    // Mock reduced-motion preference skips startViewTransition
    let vtCalls = 0;
    globalThis.window = { matchMedia: () => ({ matches: true }) };
    globalThis.document = {
        startViewTransition(cb) {
            vtCalls++;
            cb();
            return { finished: Promise.resolve() };
        }
    };
    let reducedRan = false;
    ux.runViewTransition(() => { reducedRan = true; });
    assert.equal(reducedRan, true);
    assert.equal(vtCalls, 0, 'Must skip startViewTransition when prefers-reduced-motion matches');

    // Mock Wake Lock API request + release
    let released = false;
    Object.defineProperty(globalThis, 'navigator', {
        value: {
            wakeLock: {
                request: async () => ({
                    released: false,
                    addEventListener() {},
                    release: async () => { released = true; }
                })
            }
        },
        configurable: true
    });
    assert.equal(ux.isWakeLockSupported(), true);
    const acquired = await ux.toggleWakeLock();
    assert.equal(acquired, true);
    assert.equal(ux.isWakeLockActive(), true);
    const turnedOff = await ux.toggleWakeLock();
    assert.equal(turnedOff, false);
    assert.equal(released, true);
    assert.equal(ux.isWakeLockActive(), false);
});

test('pushRouteHash suppresses re-entrant Navigation API and hashchange callbacks while keeping browser history navigation working', async () => {
    const ux = await loadTsModule(path.join(ROOT, 'src/services/ux.service.ts'));
    const navListeners = [];
    const hashListeners = [];
    const routed = [];

    globalThis.window = {
        location: { origin: 'http://localhost:3730', href: 'http://localhost:3730/#home', hash: '#home' },
        navigation: {
            addEventListener(type, fn) { if (type === 'navigate') navListeners.push(fn); },
            removeEventListener(type, fn) {
                const i = navListeners.indexOf(fn);
                if (i >= 0) navListeners.splice(i, 1);
            }
        },
        history: {
            pushState(_state, _title, url) {
                globalThis.window.location.hash = url;
                globalThis.window.location.href = `http://localhost:3730/${url}`;
                // Chromium synchronously dispatches navigation 'navigate' on pushState
                navListeners.forEach(fn => fn({ destination: { url: globalThis.window.location.href } }));
            }
        },
        addEventListener(type, fn) { if (type === 'hashchange') hashListeners.push(fn); },
        removeEventListener(type, fn) {
            const i = hashListeners.indexOf(fn);
            if (i >= 0) hashListeners.splice(i, 1);
        }
    };

    const detachNav = ux.initNavigationSync(hash => routed.push(hash));
    ux.pushRouteHash('#planner');
    assert.deepEqual(routed, [], 'Programmatic pushRouteHash must NOT re-trigger initNavigationSync');

    // External Back/Forward navigation still triggers onRoute
    navListeners.forEach(fn => fn({ destination: { url: 'http://localhost:3730/#timeline' } }));
    assert.deepEqual(routed, ['#timeline']);
    detachNav();

    // Fallback hashchange path when window.navigation is unavailable
    delete globalThis.window.navigation;
    globalThis.window.history = {
        pushState() { throw new Error('blocked'); }
    };
    let currentHash = '#timeline';
    Object.defineProperty(globalThis.window.location, 'hash', {
        get() { return currentHash; },
        set(val) {
            currentHash = val;
            hashListeners.forEach(fn => fn());
        },
        configurable: true
    });
    const detachHash = ux.initNavigationSync(hash => routed.push(hash));
    ux.pushRouteHash('#tools');
    assert.deepEqual(routed, ['#timeline'], 'Programmatic hash fallback must NOT re-trigger hashchange handler');
    currentHash = '#home';
    hashListeners.forEach(fn => fn());
    assert.deepEqual(routed, ['#timeline', '#home']);
    detachHash();
});

test('syncActiveItineraryIds skips redundant DOM walks when itinerary scope is unchanged and applies updates on scope flip or force', async () => {
    const appRouterMod = await loadTsModule(path.join(ROOT, 'src/app/pages/app-router.element.ts'));
    const makeNode = (id) => ({ id, dataset: {} });
    let plannerQueries = 0;
    let timelineQueries = 0;
    const plannerNodes = [makeNode('tp-tabpanel'), makeNode('tp-tab-flights')];
    const timelineNodes = [makeNode('tp-tabpanel'), makeNode('tp-tab-days')];
    const plannerRoot = { querySelectorAll: () => { plannerQueries++; return plannerNodes; } };
    const timelineRoot = { querySelectorAll: () => { timelineQueries++; return timelineNodes; } };

    globalThis.document = {
        getElementById: (id) => (id === 'el-itinerary' ? plannerRoot : (id === 'el-itinerary-timeline' ? timelineRoot : null))
    };

    appRouterMod.resetActiveItineraryIdScope();
    appRouterMod.syncActiveItineraryIds('home');
    assert.equal(plannerQueries, 1);
    assert.equal(timelineQueries, 1);
    assert.equal(plannerNodes[0].id, 'tp-tabpanel');
    assert.equal(timelineNodes[0].id, 'tp-tabpanel--bg-timeline');

    // Switching home -> tools -> planner stays in planner scope: 0 redundant subtree walks
    appRouterMod.syncActiveItineraryIds('tools');
    appRouterMod.syncActiveItineraryIds('planner');
    assert.equal(plannerQueries, 1);
    assert.equal(timelineQueries, 1);

    // Flipping to timeline re-syncs IDs cleanly
    appRouterMod.syncActiveItineraryIds('timeline');
    assert.equal(plannerQueries, 2);
    assert.equal(timelineQueries, 2);
    assert.equal(plannerNodes[0].id, 'tp-tabpanel--bg-planner');
    assert.equal(timelineNodes[0].id, 'tp-tabpanel');

    // Explicit force re-syncs even within same scope (e.g. after morph)
    appRouterMod.syncActiveItineraryIds('timeline', true);
    assert.equal(plannerQueries, 3);
    assert.equal(timelineQueries, 3);
    appRouterMod.resetActiveItineraryIdScope();
});

test('index.html, sw.js, and sw-register.js use relative ./ paths and self-update contracts for GitHub Pages compatibility', () => {
    const html = fs.readFileSync(path.join(ROOT, 'src', 'index.html'), 'utf8');
    const sw = fs.readFileSync(path.join(ROOT, 'src', 'sw.js'), 'utf8');
    const swReg = fs.readFileSync(path.join(ROOT, 'src', 'sw-register.js'), 'utf8');

    assert.match(html, /href="\.\/assets\/logo\.svg"/);
    assert.match(html, /href="\.\/manifest\.webmanifest"/);
    assert.match(html, /src="\.\/sw-register\.js"/);
    assert.match(html, /<app-offline-banner/);
    assert.match(html, /<app-bottom-nav/);
    assert.match(html, /<app-bottom-sheet/);
    assert.match(html, /<app-intent-panel/);
    assert.match(sw, /'\.\/'/);
    assert.match(sw, /SKIP_WAITING/);
    assert.match(sw, /__TP_CACHE_VERSION__/);
    assert.match(sw, /cache:\s*'no-store'/);
    assert.match(sw, /googleapis\.com/);
    assert.match(sw, /self\.skipWaiting\(\)/);
    assert.match(sw, /self\.clients\.claim\(\)/);
    assert.match(swReg, /updateViaCache:\s*'none'/);
    assert.match(swReg, /registration\.update\(\)/);
    assert.match(swReg, /controllerchange/);
});
