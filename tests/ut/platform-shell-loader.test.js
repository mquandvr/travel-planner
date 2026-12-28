'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const loadTs = rel => require('../helpers/ts-resolve-hook.cjs').loadTsModule(path.join(ROOT, rel));

let loaderMod;
let desktopMod;
let tabletMod;
let mobileMod;

test.before(async () => {
    loaderMod = await loadTs('src/app/platform/platform-shell.loader.ts');
    desktopMod = await loadTs('src/app/platform/ui-desktop/desktop.shell.ts');
    tabletMod = await loadTs('src/app/platform/ui-tablet/tablet.shell.ts');
    mobileMod = await loadTs('src/app/platform/ui-mobile/mobile.shell.ts');
});

test.afterEach(() => {
    loaderMod.resetPlatformLoaderState();
});

function createFakeDoc(opts = {}) {
    const links = [];
    const styleVars = new Map();
    const budgetBtns = [
        {
            attrs: new Map(),
            setAttribute(k, v) { this.attrs.set(k, v); },
            querySelector(sel) {
                if (sel.includes('budget-label')) return { textContent: 'Ngân sách' };
                if (sel.includes('budget-amount')) return { textContent: '12.000.000 ₫' };
                return null;
            }
        }
    ];
    return {
        links,
        styleVars,
        budgetBtns,
        documentElement: {
            dataset: {},
            style: {
                setProperty: (k, v) => styleVars.set(k, v),
                removeProperty: k => styleVars.delete(k)
            }
        },
        head: {
            appendChild(el) {
                links.push(el);
                if (opts.failCss && typeof el.onerror === 'function') el.onerror();
                else if (typeof el.onload === 'function') el.onload();
                return el;
            }
        },
        createElement(tag) {
            return { tagName: tag.toUpperCase(), id: '', rel: '', href: '', dataset: {}, disabled: false, onload: null, onerror: null };
        },
        querySelector(sel) {
            if (sel.includes('index.min.css')) return { getAttribute: () => (opts.noQuery ? './index.min.css' : './index.min.css?v=prod-1') };
            return null;
        },
        querySelectorAll(sel) {
            if (sel.includes('data-platform-css')) return links;
            if (sel.includes('btn-toggle-budget-rail')) return budgetBtns;
            return [];
        }
    };
}

test('platform-shell.loader dynamically loads, caches shells, toggles CSS links, and emits swap events only on change', async () => {
    assert.equal(loaderMod.getLoadedPlatformShell(), null);
    assert.equal(loaderMod.getLoadedPlatformShell('desktop'), null);
    assert.equal(loaderMod.getPlatformStylesheetHref('desktop'), './app/platform/ui-desktop/desktop-shell.css');
    assert.equal(loaderMod.getPlatformStylesheetHref('tablet', false), './app/platform/ui-tablet/tablet-shell.css');
    assert.equal(loaderMod.getPlatformStylesheetHref('mobile', true, '?v=1'), './platform-mobile.min.css?v=1');

    const doc = createFakeDoc();
    const events = [];
    const win = {
        innerWidth: 1440, innerHeight: 900,
        navigator: { userAgent: 'Windows NT', maxTouchPoints: 0 },
        dispatchEvent: ev => events.push(ev.detail)
    };

    const rt = loaderMod.startPlatformRuntime(doc, win);
    assert.equal(rt.platform, 'desktop');
    const desktopShell = await rt.ready;
    assert.equal(desktopShell.platform, 'desktop');
    assert.equal(doc.documentElement.dataset.platform, 'desktop');
    assert.equal(doc.links.length, 1);
    assert.equal(events.length, 0, 'Initial boot must not emit redundant platform-changed event');

    const tabletShell = await loaderMod.activateUiPlatform('tablet', doc, win);
    assert.equal(tabletShell.platform, 'tablet');
    assert.equal(doc.documentElement.dataset.platformPriceMode, 'minimal');
    assert.equal(doc.budgetBtns[0].attrs.get('aria-label'), 'Ngân sách: 12.000.000 ₫');
    assert.equal(doc.links.length, 2);
    assert.equal(doc.links[0].disabled, true);
    assert.equal(doc.links[1].disabled, false);

    const mobileShell = await loaderMod.activateUiPlatform('mobile', doc, win);
    assert.equal(mobileShell.platform, 'mobile');
    assert.equal(doc.links.length, 3);

    const cachedDesktop = await loaderMod.activateUiPlatform('desktop', doc, win);
    assert.equal(cachedDesktop, desktopShell);
    assert.equal(doc.links.length, 3);
    assert.equal(doc.links[0].disabled, false);
    assert.equal(doc.links[1].disabled, true);
    assert.equal(doc.links[2].disabled, true);
    assert.equal(loaderMod.getLoadedPlatformShell('tablet'), tabletShell);
    assert.equal(loaderMod.getLoadedPlatformShell(), desktopShell);
    assert.equal(events.length, 3);
    rt.dispose();
});

test('platform-shell.loader handles in-flight dedup, stale sequence race, css error, and shell surface contracts', async () => {
    assert.equal(desktopMod.describeDesktopSurfaceContract().shouldRenderLeftSidebar, true);
    assert.equal(tabletMod.describeTabletSurfaceContract().shouldRenderLeftSidebar, false);
    assert.equal(tabletMod.describeTabletSurfaceContract().shouldRenderCompactTotalBudgetPill, true);
    assert.equal(mobileMod.describeMobileSurfaceContract().usesFullscreenMapSheet, true);
    assert.equal(mobileMod.evaluateMobileChromeBudget(320, 812).isWithinBudget, true);
    assert.equal(mobileMod.evaluateMobileChromeBudget(360, 812).isWithinBudget, false);
    assert.equal(mobileMod.evaluateMobileChromeBudget(0, 0).maxAllowedPx, 341);

    desktopMod.applyDesktopChrome({});
    desktopMod.teardownDesktopChrome({});
    tabletMod.applyTabletChrome({});
    tabletMod.teardownTabletChrome({});
    tabletMod.syncTabletBudgetPillAria({ querySelectorAll: () => [{ setAttribute: () => undefined, querySelector: () => null }] });
    mobileMod.applyMobileChrome({});
    mobileMod.teardownMobileChrome({});

    await loaderMod.ensurePlatformStylesheet('desktop', null);
    const errDoc = createFakeDoc({ failCss: true, noQuery: true });
    await loaderMod.ensurePlatformStylesheet('mobile', errDoc);
    assert.equal(errDoc.links.length, 1);

    const [p1, p2] = await Promise.all([
        loaderMod.loadPlatformShellChunk('tablet'),
        loaderMod.loadPlatformShellChunk('tablet')
    ]);
    assert.equal(p1, p2);

    const seqDoc = createFakeDoc();
    let resizeCb = null;
    const seqWin = {
        innerWidth: 1440, innerHeight: 900,
        navigator: { userAgent: 'Windows NT', maxTouchPoints: 0 },
        addEventListener: (_t, fn) => { resizeCb = fn; },
        removeEventListener: () => undefined,
        setTimeout: fn => { fn(); return 1; },
        clearTimeout: () => undefined
    };
    const rt2 = loaderMod.startPlatformRuntime(seqDoc, seqWin);
    await rt2.ready;
    seqWin.innerWidth = 900;
    resizeCb?.();
    await Promise.all([
        loaderMod.activateUiPlatform('desktop', seqDoc, seqWin),
        loaderMod.activateUiPlatform('mobile', null, null)
    ]);
    rt2.dispose();
});
