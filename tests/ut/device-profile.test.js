'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const loadTs = rel => require('../helpers/ts-resolve-hook.cjs').loadTsModule(path.join(ROOT, rel));

let deviceMod;
let gliderMod;

test.before(async () => {
    deviceMod = await loadTs('src/core/platform/device-profile.ts');
    gliderMod = await loadTs('src/core/ui/glider.helper.ts');
});

function createMockMql(matches, legacyOnly = false) {
    const listeners = new Set();
    const mql = { matches, emit() { for (const fn of listeners) fn(); } };
    if (legacyOnly) {
        mql.addListener = fn => listeners.add(fn);
        mql.removeListener = fn => listeners.delete(fn);
    } else {
        mql.addEventListener = (_t, fn) => listeners.add(fn);
        mql.removeEventListener = (_t, fn) => listeners.delete(fn);
    }
    return { mql, listeners };
}

test('detectUiPlatform honors query override, tablet hardware, phone lock, and desktop/tablet width split', () => {
    assert.equal(deviceMod.detectUiPlatform(null), 'desktop');
    assert.equal(deviceMod.isValidUiPlatform('tablet'), true);
    assert.equal(deviceMod.isValidUiPlatform('tv'), false);
    assert.equal(deviceMod.parsePlatformQueryOverride(''), null);
    assert.equal(deviceMod.parsePlatformQueryOverride('?platform=mobile'), 'mobile');
    assert.equal(deviceMod.parsePlatformQueryOverride('ui=TABLET'), 'tablet');
    assert.equal(deviceMod.parsePlatformQueryOverride('?platform=unknown'), null);

    // Priority 1: Query override wins over UA & width
    assert.equal(deviceMod.detectUiPlatform({
        innerWidth: 1440, innerHeight: 900, location: { search: '?platform=mobile' },
        navigator: { userAgent: 'Mozilla/5.0 (Windows NT 10.0)', maxTouchPoints: 0 }
    }), 'mobile');

    // Priority 2: iPad 744x1133, iPadOS Mac masquerade 1194x834, Android Tablet
    assert.equal(deviceMod.detectUiPlatform({
        innerWidth: 744, innerHeight: 1133,
        navigator: { userAgent: 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)', maxTouchPoints: 5 }
    }), 'tablet');
    assert.equal(deviceMod.detectUiPlatform({
        innerWidth: 1194, innerHeight: 834,
        navigator: { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', maxTouchPoints: 5 }
    }), 'tablet');
    assert.equal(deviceMod.detectUiPlatform({
        innerWidth: 1280, innerHeight: 800,
        navigator: { userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel Tablet)', maxTouchPoints: 5 }
    }), 'tablet');

    // Priority 3: Phone hardware locked to mobile even in landscape 812x375 / 932x430
    assert.equal(deviceMod.detectUiPlatform({
        innerWidth: 812, innerHeight: 375,
        navigator: { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)', maxTouchPoints: 5 }
    }), 'mobile');
    assert.equal(deviceMod.detectUiPlatform({
        innerWidth: 932, innerHeight: 430,
        navigator: { userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8 Mobile)', maxTouchPoints: 5 }
    }), 'mobile');
    assert.equal(deviceMod.detectUiPlatform({
        innerWidth: 743, innerHeight: 900,
        navigator: { userAgent: 'Mozilla/5.0 (Windows NT 10.0)', maxTouchPoints: 0 }
    }), 'mobile');
    assert.equal(deviceMod.detectUiPlatform({
        innerWidth: 800, innerHeight: 500,
        navigator: { userAgent: 'Mozilla/5.0 (X11; Linux)', maxTouchPoints: 5 },
        matchMedia: q => ({ matches: q.includes('coarse') })
    }), 'mobile');
    assert.equal(deviceMod.detectUiPlatform({
        innerWidth: 834, innerHeight: 1194,
        navigator: { userAgent: 'Mozilla/5.0 (Windows NT 10.0)', maxTouchPoints: 0 },
        matchMedia: () => { throw new Error('mql fail'); }
    }), 'tablet');

    // Priority 4: PC/Mac width split + Windows touchscreen laptop >= 1200 with fine pointer -> desktop
    assert.equal(deviceMod.detectUiPlatform({
        innerWidth: 960, innerHeight: 900,
        navigator: { userAgent: 'Mozilla/5.0 (Windows NT 10.0)', maxTouchPoints: 0 }
    }), 'tablet');
    assert.equal(deviceMod.detectUiPlatform({
        innerWidth: 1440, innerHeight: 900,
        navigator: { userAgent: 'Mozilla/5.0 (Windows NT 10.0)', maxTouchPoints: 10 },
        matchMedia: q => ({ matches: q.includes('fine') })
    }), 'desktop');

    assert.equal(deviceMod.getActiveUiPlatform({ documentElement: { dataset: { platform: 'tablet' } } }, null), 'tablet');
    assert.equal(deviceMod.getActiveUiPlatform(null, { innerWidth: 500, innerHeight: 800 }), 'mobile');
    assert.equal(deviceMod.detectUiPlatform({ innerWidth: Number.NaN, innerHeight: Number.NaN, navigator: {} }), 'desktop');
    assert.equal(deviceMod.isPhoneHardware(''), false);
    assert.equal(deviceMod.isTabletHardware(''), false);
    assert.equal(deviceMod.detectUiPlatform(), 'desktop');
    assert.equal(deviceMod.getActiveUiPlatform(), 'desktop');
    assert.equal(deviceMod.shouldWatchPlatformResize(), false);
    deviceMod.watchUiPlatformChanges(() => undefined)();
});

test('watchUiPlatformChanges debounces Desktop live swaps and locks Phone/Tablet/Override', () => {
    assert.equal(deviceMod.shouldWatchPlatformResize(null), false);
    assert.equal(deviceMod.shouldWatchPlatformResize({ location: { search: '?platform=desktop' } }), false);
    assert.equal(deviceMod.shouldWatchPlatformResize({ navigator: { userAgent: 'iPhone', maxTouchPoints: 5 } }), false);
    assert.equal(deviceMod.shouldWatchPlatformResize({ navigator: { userAgent: 'Macintosh', maxTouchPoints: 5 } }), false);
    assert.equal(deviceMod.shouldWatchPlatformResize({ navigator: { userAgent: 'Windows NT', maxTouchPoints: 0 } }), true);
    deviceMod.watchUiPlatformChanges(() => undefined, null)();

    const mqlDesktop = createMockMql(true, false);
    const mqlMobile = createMockMql(false, true);
    const resizeListeners = new Set();
    const timers = new Map();
    let nextTimerId = 1;
    const fakeWin = {
        innerWidth: 1440, innerHeight: 900,
        navigator: { userAgent: 'Mozilla/5.0 (Windows NT 10.0)', maxTouchPoints: 0 },
        matchMedia: q => (q.includes('1200') ? mqlDesktop.mql : mqlMobile.mql),
        addEventListener: (_t, fn) => resizeListeners.add(fn),
        removeEventListener: (_t, fn) => resizeListeners.delete(fn),
        setTimeout: fn => { const id = nextTimerId++; timers.set(id, fn); return id; },
        clearTimeout: id => { timers.delete(id); }
    };

    const changes = [];
    const dispose = deviceMod.watchUiPlatformChanges((next, prev) => changes.push([prev, next]), fakeWin, 120);

    fakeWin.innerWidth = 1320;
    for (const fn of resizeListeners) fn();
    for (const fn of [...timers.values()]) fn();
    timers.clear();
    assert.deepEqual(changes, []);

    fakeWin.innerWidth = 960;
    mqlDesktop.mql.emit();
    fakeWin.innerWidth = 900;
    mqlDesktop.mql.emit();
    assert.equal(timers.size, 1);
    for (const fn of [...timers.values()]) fn();
    timers.clear();

    fakeWin.innerWidth = 500;
    mqlMobile.mql.emit();
    for (const fn of [...timers.values()]) fn();
    timers.clear();

    fakeWin.innerWidth = 1440;
    for (const fn of resizeListeners) fn();
    for (const fn of [...timers.values()]) fn();
    timers.clear();

    assert.deepEqual(changes, [['desktop', 'tablet'], ['tablet', 'mobile'], ['mobile', 'desktop']]);

    fakeWin.innerWidth = 960;
    mqlDesktop.mql.emit();
    dispose();
    assert.equal(timers.size, 0);
    assert.equal(resizeListeners.size, 0);
    assert.equal(mqlDesktop.listeners.size, 0);
    assert.equal(mqlMobile.listeners.size, 0);

    let hasResized = false;
    const minimalWin = {
        innerWidth: 1440, innerHeight: 900,
        navigator: { userAgent: 'Windows NT', maxTouchPoints: 0 },
        matchMedia: () => null,
        addEventListener: (_t, fn) => { minimalWin._onResize = fn; },
        removeEventListener: () => { minimalWin._onResize = null; }
    };
    const disposeMin = deviceMod.watchUiPlatformChanges(() => { hasResized = true; }, minimalWin, 0);
    minimalWin.innerWidth = 900;
    minimalWin._onResize();
    disposeMin();
    assert.equal(hasResized, false);
});

test('syncGliders positions and animates active pill indicators cleanly across motion modes', () => {
    const prevWin = globalThis.window;
    const prevDoc = globalThis.document;
    try {
        delete globalThis.window;
        gliderMod.syncGliders({ querySelectorAll: () => [] });

        let isReduced = false;
        globalThis.window = { matchMedia: () => ({ matches: isReduced }) };
        let createdPills = 0;
        const makePill = () => {
            createdPills++;
            return { className: '', style: {}, offsetWidth: 80, setAttribute() {} };
        };
        globalThis.document = { createElement: () => makePill() };

        let activeBtn = { offsetLeft: 4, offsetTop: 2, offsetWidth: 80, offsetHeight: 30 };
        let existingPill = null;
        const box = {
            classList: { add() {} },
            firstChild: null,
            insertBefore(el) { existingPill = el; return el; },
            querySelector(sel) {
                if (sel.includes('.tp-glider-pill')) return existingPill;
                if (sel === '.is-active') return activeBtn;
                return null;
            }
        };
        const root = { querySelectorAll: sel => (sel.includes('price-mode') ? [box] : []) };

        // First mount: creates pill and snaps immediately
        gliderMod.syncGliders(root);
        assert.equal(createdPills, 1);
        assert.equal(existingPill.style.opacity, '1');
        assert.equal(existingPill.style.width, '80px');

        // Moved active button: animates smoothly when reduced motion is off
        activeBtn = { offsetLeft: 90, offsetTop: 2, offsetWidth: 84, offsetHeight: 30 };
        gliderMod.syncGliders(root);
        assert.equal(existingPill.style.transition, '');
        assert.equal(existingPill.style.transform, 'translate3d(90px, 2px, 0)');

        // Zero-sized button hides pill; missing active button clears rect
        activeBtn = { offsetLeft: 0, offsetTop: 0, offsetWidth: 0, offsetHeight: 0 };
        gliderMod.syncGliders(root);
        assert.equal(existingPill.style.opacity, '0');

        isReduced = true;
        activeBtn = null;
        gliderMod.syncGliders(root);
        assert.equal(existingPill.style.opacity, '0');
    } finally {
        globalThis.window = prevWin;
        globalThis.document = prevDoc;
    }
});
