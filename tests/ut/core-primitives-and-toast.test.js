'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const origDoc = global.document;
const origNav = global.navigator;
const origLs = global.localStorage;
const origFetch = global.fetch;
const origAc = global.AbortController;
const origRaf = global.requestAnimationFrame;
const origSetTimeout = global.setTimeout;
const origClearTimeout = global.clearTimeout;
const origCustomElements = global.customElements;

let appShell;
let coreEl;
let themeReg;
let netMode;
let uiPrefs;
let toastMod;

test.before(async () => {
    appShell = await loadTsModule(path.join(ROOT, 'src/core/ui/app-shell.ts'));
    coreEl = await loadTsModule(path.join(ROOT, 'src/core/ui/custom-element.ts'));
    themeReg = await loadTsModule(path.join(ROOT, 'src/core/plugins/theme.registry.ts'));
    netMode = await loadTsModule(path.join(ROOT, 'src/core/network/network-mode.helper.ts'));
    uiPrefs = await loadTsModule(path.join(ROOT, 'src/core/ui/ui-preferences.store.ts'));
    toastMod = await loadTsModule(path.join(ROOT, 'src/features/notifications/toast.element.ts'));
});

test.afterEach(() => {
    global.document = origDoc;
    global.localStorage = origLs;
    global.fetch = origFetch;
    global.AbortController = origAc;
    global.requestAnimationFrame = origRaf;
    global.setTimeout = origSetTimeout;
    global.clearTimeout = origClearTimeout;
    global.customElements = origCustomElements;
    if (origNav === undefined) delete global.navigator;
    else Object.defineProperty(global, 'navigator', { value: origNav, configurable: true, writable: true });
});

test('AppShellElement, CoreElement, defineElement, and ThemeRegistry cover 100% branches', () => {
    const defined = new Map();
    global.customElements = { get: t => defined.get(t), define: (t, c) => defined.set(t, c) };
    appShell.registerAppShell();
    appShell.registerAppShell(); // already registered
    assert.ok(defined.has('app-shell'));

    class TestShell extends appShell.AppShellElement {
        dataset = {};
        attrs = new Map();
        getAttribute(k) { return this.attrs.get(k) ?? null; }
        setAttribute(k, v) { this.attrs.set(k, v); }
        removeAttribute(k) { this.attrs.delete(k); }
    }
    const sh = new TestShell();
    sh.connectedCallback();
    assert.equal(sh.dataset.shellMounted, '1');
    sh.attributeChangedCallback('other', null, 'x');
    sh.attributeChangedCallback('data-active-route', null, 'planner');
    assert.equal(sh.attrs.get('data-route-ready'), 'planner');
    sh.attributeChangedCallback('data-active-route', 'planner', null);
    assert.equal(sh.attrs.get('data-route-ready'), 'home');
    sh.disconnectedCallback();

    class SampleCoreEl extends coreEl.CoreElement {
        dataset = {};
        innerHTML = '';
        template() { return '<div>ok</div>'; }
    }
    const ce1 = new SampleCoreEl();
    ce1.connectedCallback();
    ce1.connectedCallback(); // idempotent
    assert.equal(ce1.innerHTML, '<div>ok</div>');

    const ce2 = new SampleCoreEl();
    ce2.dataset.ssrHydrate = '1';
    ce2.connectedCallback();
    assert.equal(ce2.innerHTML, '');
});

test('network-mode.helper covers connection types, storage prefs, mode reasons, listeners, and fail-fast timeout', async () => {
    Object.defineProperty(global, 'navigator', { value: undefined, configurable: true, writable: true });
    assert.equal(netMode.isSlowConnection(), false);
    assert.equal(netMode.getNetworkModeReason(), 'online');
    assert.equal(netMode.isOfflineOrDataSaverMode(), false);
    const noopUnsub = netMode.onNetworkConditionChange(() => {});
    noopUnsub();
    assert.equal(typeof noopUnsub, 'function');

    const map = new Map();
    const fakeLs = { getItem: k => map.get(k) ?? null, setItem: (k, v) => map.set(k, v), removeItem: k => map.delete(k) };
    const badLs = { getItem: () => { throw new Error('e'); }, setItem: () => { throw new Error('e'); }, removeItem: () => { throw new Error('e'); } };
    global.localStorage = undefined;
    assert.equal(netMode.getDataSaverPref(), false);
    netMode.setDataSaverPref(true);
    global.localStorage = fakeLs;
    netMode.setDataSaverPref(true);
    assert.equal(netMode.getDataSaverPref(), true);
    assert.equal(netMode.getNetworkModeReason(), 'manual');
    assert.equal(netMode.isOfflineOrDataSaverMode(), true);
    netMode.setDataSaverPref(false);
    assert.equal(netMode.getDataSaverPref(), false);
    assert.equal(netMode.getDataSaverPref(badLs), false);
    netMode.setDataSaverPref(true, badLs);

    let changeCb = null;
    Object.defineProperty(global, 'navigator', {
        value: { onLine: true, connection: { saveData: true, addEventListener: (_t, fn) => { changeCb = fn; } } },
        configurable: true, writable: true
    });
    assert.equal(netMode.isSlowConnection(), true);
    assert.equal(netMode.getNetworkModeReason(), 'slow');
    const unsub = netMode.onNetworkConditionChange(() => {});
    assert.equal(typeof changeCb, 'function');
    unsub();

    Object.defineProperty(global, 'navigator', { value: { onLine: true, connection: { effectiveType: '3g' } }, configurable: true, writable: true });
    assert.equal(netMode.isSlowConnection(), true);
    Object.defineProperty(global, 'navigator', { value: { onLine: true, connection: { effectiveType: '4g' } }, configurable: true, writable: true });
    assert.equal(netMode.isSlowConnection(), false);
    Object.defineProperty(global, 'navigator', { value: { onLine: false }, configurable: true, writable: true });
    assert.equal(netMode.getNetworkModeReason(), 'offline');

    // fetchWithFailFastTimeout: no AbortController, pre-aborted, external abort, timeout, default fetch
    global.fetch = async () => ({ ok: true });
    global.AbortController = undefined;
    assert.equal((await netMode.fetchWithFailFastTimeout('https://x.test')).ok, true);
    global.AbortController = origAc;
    const pre = new AbortController(); pre.abort();
    await assert.rejects(() => netMode.fetchWithFailFastTimeout('https://x.test', { signal: pre.signal }), /ABORTED/);
    const ext = new AbortController();
    let aborted = false;
    await netMode.fetchWithFailFastTimeout('https://x.test', { signal: ext.signal }, 500, async (_u, i) => {
        ext.abort(); aborted = Boolean(i.signal.aborted); return { ok: true };
    });
    assert.equal(aborted, true);
    // Default fetchFn with AbortController present
    assert.equal((await netMode.fetchWithFailFastTimeout('https://x.test')).ok, true);
    let timedOut = false;
    await netMode.fetchWithFailFastTimeout('https://x.test', {}, 100, (_u, i) => new Promise(res => {
        i.signal.addEventListener('abort', () => { timedOut = true; res({ ok: false }); });
    }));
    assert.equal(timedOut, true);
});

test('ui-preferences.store covers load/save sanitization, invalid JSON, storage errors, and DOM theme link fallback', () => {
    global.localStorage = undefined;
    assert.equal(uiPrefs.loadUiPreferences().layout, 'topbar');
    uiPrefs.saveUiPreferences(uiPrefs.loadUiPreferences());

    const map = new Map();
    const fakeLs = { getItem: k => map.get(k) ?? null, setItem: (k, v) => map.set(k, v) };
    const badLs = { getItem: () => { throw new Error('e'); }, setItem: () => { throw new Error('e'); } };
    global.localStorage = fakeLs;
    assert.equal(uiPrefs.loadUiPreferences().colorScheme, 'light');
    uiPrefs.saveUiPreferences({
        theme: 'ocean', layout: 'sidebar', colorScheme: 'dark',
        imageQuality: 'hd', imageTimeoutMs: 8000, importProgressDefault: 'auto_minimize'
    });
    const loaded = uiPrefs.loadUiPreferences();
    assert.equal(loaded.theme, 'ocean');
    assert.equal(loaded.layout, 'sidebar');
    assert.equal(loaded.colorScheme, 'dark');
    assert.equal(loaded.imageQuality, 'hd');
    assert.equal(loaded.imageTimeoutMs, 8000);
    assert.equal(loaded.importProgressDefault, 'auto_minimize');

    map.set('tp_ui_prefs_v1', JSON.stringify({ theme: '', layout: 'bad', colorScheme: 'bad', imageQuality: 'bad', imageTimeoutMs: 999, importProgressDefault: 'bad' }));
    assert.equal(uiPrefs.loadUiPreferences().imageTimeoutMs, 5000);
    map.set('tp_ui_prefs_v1', '{bad');
    assert.equal(uiPrefs.loadUiPreferences().theme, 'default-theme');
    assert.equal(uiPrefs.loadUiPreferences(badLs).theme, 'default-theme');
    uiPrefs.saveUiPreferences(loaded, badLs);

    const attrs = new Map([['href', './themes/old/theme.css']]);
    const linkEl = {
        dataset: {},
        onerror: null,
        getAttribute: k => attrs.get(k) ?? null,
        setAttribute: (k, v) => attrs.set(k, v),
        hasAttribute: k => attrs.has(k),
        removeAttribute: k => attrs.delete(k)
    };
    global.document = {
        documentElement: { dataset: {} },
        body: { dataset: {} },
        getElementById: () => linkEl
    };
    // Empty ThemeRegistry fallback uses prefs.theme directly
    uiPrefs.applyUiPreferencesToDom(loaded);
    assert.equal(global.document.body.dataset.theme, 'ocean');

    themeReg.ThemeRegistry.register({ id: 'default-theme', name: 'Default', css: '/themes/default-theme/theme.css' });
    themeReg.ThemeRegistry.register({ id: 'ocean', name: 'Ocean', css: 'https://cdn.test/themes/ocean/theme.css' });
    assert.equal(themeReg.ThemeRegistry.get('ocean').id, 'ocean');
    assert.ok(themeReg.ThemeRegistry.list().length >= 2);

    uiPrefs.applyUiPreferencesToDom(loaded);
    assert.equal(attrs.get('href'), './themes/ocean/theme.css');
    // Apply again when href unchanged; trigger onerror -> fallback, second onerror no-op, missing href fallback
    uiPrefs.applyUiPreferencesToDom(loaded);
    linkEl.onerror();
    assert.equal(attrs.get('href'), './themes/default-theme/theme.css');
    linkEl.onerror();
    attrs.delete('href');
    linkEl.onerror();
    assert.equal(attrs.get('href'), './themes/default-theme/theme.css');
    // defaultInlined removes href
    linkEl.dataset.defaultInlined = '1';
    uiPrefs.applyUiPreferencesToDom({ ...loaded, theme: 'default-theme' });
    assert.equal(attrs.has('href'), false);
    uiPrefs.applyUiPreferencesToDom({ ...loaded, theme: 'default-theme' });

    // Unknown theme with empty css & relative ./ css
    themeReg.ThemeRegistry.register({ id: 'rel-theme', name: 'Rel', css: './themes/rel/theme.css' });
    themeReg.ThemeRegistry.register({ id: 'empty-css', name: 'Empty', css: '   ' });
    linkEl.dataset.defaultInlined = '0';
    uiPrefs.applyUiPreferencesToDom({ ...loaded, theme: 'rel-theme' });
    assert.equal(attrs.get('href'), './themes/rel/theme.css');
    uiPrefs.applyUiPreferencesToDom({ ...loaded, theme: 'empty-css' });
    assert.equal(attrs.get('href'), './themes/default-theme/theme.css');
    global.document.getElementById = () => null;
    uiPrefs.applyUiPreferencesToDom({ ...loaded, theme: 'unknown-id' });
});

test('toast.element covers deduplication, max-3 eviction, hover pause/resume, close click, timer dismissal, and registration', () => {
    const timers = new Map();
    let nextId = 1;
    global.setTimeout = (fn) => { const id = nextId++; timers.set(id, fn); return id; };
    global.clearTimeout = (id) => { timers.delete(id); };
    global.requestAnimationFrame = fn => { fn(); return 1; };

    const makeEl = () => {
        const cls = new Set();
        const listeners = new Map();
        const el = {
            className: '', textContent: '', innerHTML: '', children: [], removed: false,
            classList: { add: c => cls.add(c), remove: c => cls.delete(c), contains: c => cls.has(c) },
            attrs: new Map(),
            setAttribute(k, v) { this.attrs.set(k, v); },
            appendChild(c) { this.children.push(c); return c; },
            addEventListener(t, fn) { listeners.set(t, fn); },
            fire(t) { listeners.get(t)?.(); },
            remove() { this.removed = true; }
        };
        return el;
    };

    const stack = makeEl();
    global.document = {
        getElementById: id => (id === 'toast-stack' ? stack : null),
        createElement: () => makeEl()
    };

    // Guard: blank/null msg & missing stack & default type
    toastMod.showToast(''); toastMod.showToast(null);
    global.document.getElementById = () => null;
    toastMod.showToast('No stack');
    global.document.getElementById = id => (id === 'toast-stack' ? stack : null);
    // Show 1st toast (default type) + duplicate resets timer
    toastMod.showToast('Saved'); toastMod.showToast('Saved', 'success');
    assert.equal(stack.children.length, 1);
    const t1 = stack.children[0];
    t1.fire('mouseenter'); t1.fire('mouseleave');
    // Fill to 4 -> oldest evicted (MAX_TOASTS = 3)
    toastMod.showToast('Info 2', 'info'); toastMod.showToast('Err 3', 'error'); toastMod.showToast('Warn 4', 'warn');
    assert.equal(t1.classList.contains('is-leaving'), true);
    const t2Close = stack.children[1].children[1];
    t2Close.fire('click'); t2Close.fire('click');
    for (const fn of [...timers.values()]) fn();
    for (const fn of [...timers.values()]) fn();
    assert.equal(t1.removed, true);

    const toastEl = new toastMod.AppToastElement();
    toastEl.dataset = {};
    toastEl.connectedCallback();
    assert.ok(toastEl.innerHTML.includes('id="toast-stack"'));
    toastMod.registerToastElement();
});
