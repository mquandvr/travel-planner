'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const load = rel => loadTsModule(path.join(ROOT, rel));

const GLOBAL_KEYS = [
    'document', 'window', 'navigator', 'ResizeObserver', 'Element', 'CustomEvent', 'fetch',
    'location', 'URL', 'requestAnimationFrame', 'HTMLInputElement', 'HTMLTextAreaElement',
    'HTMLOptionElement', 'HTMLButtonElement', 'HTMLSelectElement', 'HTMLImageElement'
];
const origGlobals = Object.fromEntries(GLOBAL_KEYS.map(k => [k, globalThis[k]]));

let tripMapMod, tileLayerMod, tileCacheMod, domMorphMod, splitDrawerMod, i18nMod;

test.before(async () => {
    [tripMapMod, tileLayerMod, tileCacheMod, domMorphMod, splitDrawerMod, i18nMod] = await Promise.all([
        load('src/features/map/ui/trip-map.element.ts'),
        load('src/features/map/ui/map-tile-layer.helper.ts'),
        load('src/features/map/infrastructure/map-tile-cache.service.ts'),
        load('src/common/ui/dom-morph.helper.ts'),
        load('src/features/itinerary/ui/bindings/bind-split-drawer.helper.ts'),
        load('src/core/i18n/index.ts')
    ]);
});

test.afterEach(async () => {
    await tileCacheMod.clearMapTileCache();
    for (const k of GLOBAL_KEYS) {
        if (k === 'navigator') {
            if (origGlobals[k] === undefined) delete globalThis.navigator;
            else Object.defineProperty(globalThis, 'navigator', { value: origGlobals[k], configurable: true, writable: true });
        } else if (origGlobals[k] === undefined) delete globalThis[k];
        else globalThis[k] = origGlobals[k];
    }
    i18nMod.setLanguage('vi');
});

function mkCtrl(id = '', extra = {}) {
    const ls = new Map();
    return {
        id, dataset: { ...(extra.dataset || {}) }, style: {}, hidden: false,
        addEventListener(t, fn, opts) {
            if (!ls.has(t)) ls.set(t, new Set());
            ls.get(t).add(fn);
            if (opts?.signal) opts.signal.addEventListener('abort', () => ls.get(t)?.delete(fn), { once: true });
        },
        fire(t, ev = {}) { for (const fn of Array.from(ls.get(t) || [])) fn({ stopPropagation() {}, preventDefault() {}, ...ev }); },
        closest: sel => extra.closest?.(sel) ?? null,
        getBoundingClientRect: () => extra.rect || { width: 700, height: 520 },
        setPointerCapture() {}, releasePointerCapture() {},
        classList: { add() {}, remove() {}, toggle() {}, contains: () => false }
    };
}

function mkDomNode(tag, attrs = {}, children = []) {
    const map = new Map(Object.entries(attrs));
    const node = {
        nodeType: 1, tagName: tag.toUpperCase(), parentNode: null, childNodes: [], textContent: '', complete: true, naturalWidth: 256, dataset: {},
        get firstChild() { return this.childNodes[0] || null; },
        get nextSibling() { const i = this.parentNode?.childNodes.indexOf(this) ?? -1; return i >= 0 ? (this.parentNode.childNodes[i + 1] || null) : null; },
        get attributes() { return Array.from(map.entries()).map(([name, value]) => ({ name, value })); },
        get classList() {
            const toks = () => (map.get('class') || '').trim().split(/\s+/).filter(Boolean);
            return { [Symbol.iterator]: () => toks()[Symbol.iterator](), contains: c => toks().includes(c), add: (...cs) => map.set('class', Array.from(new Set([...toks(), ...cs])).join(' ')) };
        },
        hasAttribute: k => map.has(k), getAttribute: k => (map.has(k) ? map.get(k) : null),
        setAttribute: (k, v) => map.set(k, String(v)), removeAttribute: k => map.delete(k),
        appendChild(c) { return this.insertBefore(c, null); },
        insertBefore(c, ref) {
            if (c.parentNode) c.parentNode.removeChild(c);
            c.parentNode = this;
            const i = ref ? this.childNodes.indexOf(ref) : -1;
            if (i >= 0) this.childNodes.splice(i, 0, c); else this.childNodes.push(c);
            return c;
        },
        removeChild(c) { const i = this.childNodes.indexOf(c); if (i >= 0) this.childNodes.splice(i, 1); c.parentNode = null; return c; },
        cloneNode(deep) { const cp = mkDomNode(tag, Object.fromEntries(map.entries())); cp.textContent = this.textContent; if (deep) for (const c of this.childNodes) cp.appendChild(c.cloneNode(true)); return cp; }
    };
    for (const c of children) node.appendChild(c);
    return node;
}

test('TripMap anti-snap-back guard preserves user pan/focus across re-renders, defers while dragging, and resets on day switch or Fit click', async () => {
    const cancelBtn = mkCtrl('btn-map-offline-cancel');
    const barEl = Object.assign(mkDomNode('DIV', { class: 'tp-map-offline-bar' }), { querySelector: sel => (sel.includes('btn-map-offline-cancel') ? cancelBtn : null) });
    globalThis.document = {
        getElementById: () => null, addEventListener() {}, removeEventListener() {},
        createElement: () => ({ content: { firstElementChild: null }, set innerHTML(v) { this.content.firstElementChild = v.includes('tp-map-offline-bar') ? Object.assign(mkDomNode('DIV', { class: 'tp-map-offline-bar' }), { innerHTML: 'ok' }) : null; } })
    };
    globalThis.window = { addEventListener() {}, removeEventListener() {}, dispatchEvent: () => true, setTimeout: fn => { fn(); return 1; }, clearTimeout() {} };
    globalThis.ResizeObserver = class { constructor(cb) { this.cb = cb; } observe() {} disconnect() {} };
    globalThis.Element = class {};
    globalThis.CustomEvent = class { constructor(type, init) { this.type = type; this.detail = init?.detail; } };
    globalThis.fetch = async () => ({ ok: false, status: 503 });

    const stageEl = mkCtrl('stage'), btnFit = mkCtrl('btn-map-fit'), btnSearch = mkCtrl('btn-tmap-search-area'), btnDl = mkCtrl('btn-map-offline-dl'), btnIn = mkCtrl('btn-map-zoom-in'), btnOut = mkCtrl('btn-map-zoom-out');
    const dummyTile = { dataset: { tileZ: 'NaN', tileX: '0', tileY: '0' }, hidden: true, src: '', complete: false, naturalWidth: 0, getAttribute: () => null, addEventListener() {} };
    const dispatched = [];
    let fitCalls = 0, stageRect = { width: 700, height: 520 }, exposeBar = false;
    stageEl.getBoundingClientRect = () => stageRect;

    class GuardTripMap extends tripMapMod.TripMapElement {
        dataset = {}; innerHTML = ''; firstChild = null;
        closest() { return null; }
        dispatchEvent(ev) { dispatched.push(ev); return true; }
        computeFitBounds() { fitCalls++; super.computeFitBounds(); }
        querySelector(sel) {
            if (sel === '.tp-map-stage') return stageEl;
            if (sel === '.tp-map-offline-bar') return exposeBar ? barEl : null;
            if (sel.includes('btn-map-fit')) return btnFit;
            if (sel.includes('btn-map-zoom-in')) return btnIn;
            if (sel.includes('btn-map-zoom-out')) return btnOut;
            if (sel.includes('btn-tmap-search-area')) return btnSearch;
            if (sel.includes('btn-map-offline-dl')) return btnDl;
            return null;
        }
        querySelectorAll(sel) { return sel.includes('.tp-map-tile[data-tile-z]') ? [dummyTile] : (sel.includes('.tp-map-tiles') ? [stageEl] : []); }
    }

    const hz1 = { id: 'hz1', name: 'West Lake', category: 'play', area: 'Hangzhou', lat: 30.25, lng: 120.15, priceVnd: 0, priceNote: '', highlight: '', selected: true, day: 4, days: [4] };
    const sh1 = { id: 'sh1', name: 'The Bund', category: 'play', area: 'Shanghai', lat: 31.24, lng: 121.49, priceVnd: 0, priceNote: '', highlight: '', selected: true, day: 5, days: [5] };
    const day4Data = { tripId: 'tet-2027', places: [hz1], routes: [{ day: 4, stops: [hz1], legs: [], totalDistanceKm: 0, totalDurationMin: 0 }], activeDay: 4, focusedPlaceId: null, destinationKey: 'hangzhou', destinationCity: 'Hangzhou', destLat: 30.25, destLng: 120.15, areaSearchCategory: 'play' };
    const day5Data = { tripId: 'tet-2027', places: [sh1], routes: [{ day: 5, stops: [sh1], legs: [], totalDistanceKm: 0, totalDurationMin: 0 }], activeDay: 5, focusedPlaceId: null, destinationKey: 'shanghai', destinationCity: 'Shanghai', destLat: 31.24, destLng: 121.49 };

    const map = new GuardTripMap();
    map.connectedCallback();
    map.setMapData(day4Data, true);
    assert.equal(map.isUserControlled(), false);
    assert.ok(map.innerHTML.includes(i18nMod.t('map.resetDayBounds')) && !map.innerHTML.includes('is-reset-ready'));

    // Pan Hangzhou -> Jiaxing/Shanghai corridor
    stageEl.fire('pointerdown', { button: 0, pointerId: 1, clientX: 200, clientY: 200, target: { closest: () => null } });
    stageEl.fire('pointermove', { pointerId: 1, clientX: 60, clientY: 280 });
    stageEl.fire('pointerup', { pointerId: 1, clientX: 60, clientY: 280, target: { closest: () => null } });
    const panned = map.getViewportState();
    assert.equal(map.isUserControlled(), true);
    assert.ok(panned.lat >= -85 && panned.lat <= 85 && panned.lng >= -180 && panned.lng <= 180);
    assert.ok(panned.lng > 120.15 && panned.lat > 30.25);
    assert.ok(map.innerHTML.includes('is-reset-ready') && map.innerHTML.includes('btn-tmap-search-area'));

    btnSearch.fire('click');
    assert.ok(dispatched.some(e => e.type === 'tp:trip-map-search-bounds' && e.detail.category === 'play'));
    map.setAreaSearching(true);
    const prevCount = dispatched.length;
    btnSearch.fire('click');
    assert.equal(dispatched.length, prevCount);
    map.setAreaSearching(false);
    btnIn.fire('click'); btnOut.fire('click');

    // Secondary re-renders with SAME context must NOT auto-fit or snap back
    const fitBefore = fitCalls;
    map.setMapData(day4Data, true);
    map.invalidateSize({ pan: false, fitBounds: true });
    stageRect = { width: 760, height: 540 };
    map.invalidateSize({ pan: false });
    map._offlineState.cachedRange = { minZoom: 12, maxZoom: 14, count: 2, totalBytes: 1000 };
    Object.defineProperty(globalThis, 'navigator', { value: { onLine: false }, configurable: true, writable: true });
    map.refreshCachedAreaStatus(true);
    await new Promise(r => setTimeout(r, 20));
    assert.equal(fitCalls, fitBefore);
    assert.equal(map.getViewportState().lat, panned.lat);
    assert.equal(map.getViewportState().lng, panned.lng);
    Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true, writable: true });

    // While dragging, setMapData & refreshCachedAreaStatus defer and flush on pointercancel
    stageEl.fire('pointerdown', { button: 0, pointerId: 3, clientX: 100, clientY: 100, target: { closest: () => null } });
    const seqBefore = map._renderSeq;
    map.setMapData({ ...day4Data, focusedPlaceId: 'hz1' }, false);
    map.refreshCachedAreaStatus(true);
    await new Promise(r => setTimeout(r, 15));
    assert.equal(map._renderSeq, seqBefore);
    assert.equal(map._hasPendingRenderAfterDrag, true);
    stageEl.fire('pointercancel', { pointerId: 3 });
    assert.equal(map._hasPendingRenderAfterDrag, false);
    assert.ok(map._renderSeq > seqBefore);

    // Switching activeDay resets isUserControlled & auto-fits Day 5; Fit / invalidateSize(fitBounds) / focusPlace / panToCoords
    map.setMapData(day5Data, false);
    assert.equal(map.isUserControlled(), false);
    assert.ok(map.getViewportState().lat > 31.0);
    const fitBeforeAuto = fitCalls;
    map.invalidateSize({ pan: false, fitBounds: true });
    assert.equal(fitCalls, fitBeforeAuto + 1);
    map.setMapData(day5Data, true, { lat: 31.30, lng: 121.55, zoom: 14, isUserControlled: true });
    assert.equal(map.isUserControlled(), true);
    btnFit.fire('click');
    assert.equal(map.isUserControlled(), false);
    map.focusPlace('sh1'); assert.equal(map.isUserControlled(), true);
    map.resetViewportControl(); assert.equal(map.isUserControlled(), false);
    map.panToCoords(Number.NaN, Number.NaN); assert.equal(map.isUserControlled(), false);
    map.panToCoords(30.5, 120.7, 14); assert.equal(map.isUserControlled(), true);

    // Precache in-place toolbar patch (cancel bound) + non-dragging fallback + dragging deferral
    map._offlineState.isDownloading = true; btnDl.fire('click');
    map._offlineState.isDownloading = false; exposeBar = true;
    btnDl.fire('click'); cancelBtn.fire('click');
    await new Promise(r => setTimeout(r, 15));
    exposeBar = false; btnDl.fire('click'); map._precacheAbort?.abort();
    await new Promise(r => setTimeout(r, 15));
    map._isDragging = true; btnDl.fire('click'); map._precacheAbort?.abort();
    await new Promise(r => setTimeout(r, 15));
    assert.equal(map._hasPendingRenderAfterDrag, true);
    map._isDragging = false; map.disconnectedCallback();
});

test('Zero-flash tile buffer, sync RAM cache, morph tile preservation, toolbar in-place patch, and days area pill reset', async () => {
    assert.equal(tileLayerMod.TILE_KEEP_BUFFER, 2);
    const buffered = tileLayerMod.buildTileLayerMarkup({ x: 10000, y: 10000 }, 13, 256, 256, false, 256, 'vi');
    const unbuffered = tileLayerMod.buildTileLayerMarkup({ x: 10000, y: 10000 }, 13, 256, 256, false, 256, 'vi', 0);
    assert.ok((buffered.match(/<img /g) || []).length > (unbuffered.match(/<img /g) || []).length);
    assert.ok(buffered.includes('draggable="false"') && buffered.includes('decoding="async"') && !buffered.includes(' src=') && buffered.includes('data-tile-src='));

    let urlSeq = 0;
    globalThis.URL = { createObjectURL: () => `blob:sync-${++urlSeq}`, revokeObjectURL() {} };
    assert.equal(tileCacheMod.getCachedTileObjectUrlSync(13, 100, 200, 'vi'), null);
    await tileCacheMod.fetchAndCacheTile(13, 100, 200, { lang: 'vi', fetchFn: async () => ({ ok: true, status: 200, blob: async () => new Blob([new Uint8Array(64)], { type: 'image/png' }) }) });
    const firstSync = tileCacheMod.getCachedTileObjectUrlSync(13, 100, 200, 'vi');
    assert.equal(firstSync, 'blob:sync-1');
    assert.equal(tileCacheMod.getCachedTileObjectUrlSync(13, 100, 200, 'vi'), firstSync);

    const syncImg = { dataset: { tileZ: '13', tileX: '100', tileY: '200' }, hidden: true, src: '', complete: false, naturalWidth: 0, getAttribute: () => null, addEventListener() {} };
    const sameImg = { dataset: { tileZ: '13', tileX: '100', tileY: '200' }, hidden: true, src: firstSync, complete: false, naturalWidth: 0, getAttribute: () => null, addEventListener() {} };
    await tileLayerMod.hydrateMapTileImages({ querySelectorAll: () => [syncImg, sameImg] }, false, () => true, 'vi');
    assert.equal(syncImg.src, firstSync); assert.equal(syncImg.hidden, false); assert.equal(syncImg.dataset.tileCached, '1');
    await tileLayerMod.hydrateMapTileImages({ querySelectorAll: () => [syncImg] }, false, () => false, 'vi');

    for (const k of ['HTMLInputElement', 'HTMLTextAreaElement', 'HTMLOptionElement', 'HTMLButtonElement', 'HTMLSelectElement', 'HTMLImageElement']) globalThis[k] = class {};
    const existingTile = mkDomNode('IMG', { class: 'tp-map-tile', 'data-tile-key': 'vi/13/100/200', 'data-tile-cached': '1', src: firstSync, style: 'left:0px;top:0px;' });
    const hiddenTile = mkDomNode('IMG', { class: 'tp-map-tile', 'data-tile-key': 'vi/13/101/200', src: 'blob:hidden', hidden: '', style: 'left:256px;top:0px;' });
    domMorphMod.morphChildren(mkDomNode('DIV', {}, [existingTile, hiddenTile]), mkDomNode('DIV', {}, [
        mkDomNode('IMG', { class: 'tp-map-tile', 'data-tile-key': 'vi/13/100/200', 'data-tile-src': 'https://t.test/a.png', hidden: '', style: 'left:40px;top:20px;' }),
        mkDomNode('IMG', { class: 'tp-map-tile', 'data-tile-key': 'vi/13/101/200', src: 'https://t.test/b.png', hidden: '', style: 'left:296px;top:20px;' })
    ]));
    assert.equal(existingTile.getAttribute('src'), firstSync);
    assert.equal(existingTile.getAttribute('data-tile-cached'), '1');
    assert.equal(existingTile.hasAttribute('hidden'), false);
    assert.equal(existingTile.getAttribute('style'), 'left:40px;top:20px;');

    const cancelBtn = mkCtrl('btn-map-offline-cancel');
    const bar = Object.assign(mkDomNode('DIV', { class: 'tp-map-offline-bar' }), { querySelector: sel => (sel.includes('btn-map-offline-cancel') ? cancelBtn : null) });
    const rootWithBar = { querySelector: sel => (sel === '.tp-map-offline-bar' ? bar : null) };
    assert.equal(tileLayerMod.updateOfflineToolbarInPlace(rootWithBar, ''), false);
    assert.equal(tileLayerMod.updateOfflineToolbarInPlace({ querySelector: () => null }, '<div class="tp-map-offline-bar"></div>'), false);
    globalThis.document = undefined;
    assert.equal(tileLayerMod.updateOfflineToolbarInPlace(rootWithBar, '<div class="tp-map-offline-bar"></div>'), false);
    let cancelHits = 0;
    globalThis.document = {
        createElement: () => ({
            content: { firstElementChild: null },
            set innerHTML(v) { this.content.firstElementChild = v.includes('tp-map-offline-bar') ? Object.assign(mkDomNode('DIV', { class: 'tp-map-offline-bar' }), { innerHTML: 'patched' }) : mkDomNode('DIV', { class: 'other' }); }
        })
    };
    assert.equal(tileLayerMod.updateOfflineToolbarInPlace(rootWithBar, '<div class="other"></div>'), false);
    assert.equal(tileLayerMod.updateOfflineToolbarInPlace(rootWithBar, '<div class="tp-map-offline-bar"></div>', () => { cancelHits++; }), true);
    assert.equal(tileLayerMod.updateOfflineToolbarInPlace(rootWithBar, '<div class="tp-map-offline-bar"></div>', () => { cancelHits++; }), true);
    cancelBtn.fire('click'); assert.equal(cancelHits, 1);

    let resetCalled = false, invalidated = false;
    const fakePane = { innerHTML: '<p>old</p>' }, fitArgs = [];
    globalThis.requestAnimationFrame = fn => { fn(); return 1; };
    globalThis.document = { querySelectorAll: () => [] };
    const fakeView = {
        _plan: { id: 'p1' }, isConnected: true, _activeAreaBySurface: { days: 'west-lake' }, _activeBoundsBySurface: { days: {} },
        _timelineMapView: { contextKey: 'p1|4|hz|order', lat: 30.3, lng: 120.2, zoom: 13, isUserControlled: true },
        _mountedTabs: new Set(['days']), _dirtyTabs: new Set(), _splitMapOpen: { days: false }, _splitListCollapsed: {}, _mobileMapReturnParent: { isConnected: false },
        captureActiveMapViewports() {}, renderView() {}, invalidateVisibleMaps() { invalidated = true; }, syncMapElement() {},
        querySelector: sel => sel === '#el-timeline-map' ? { resetViewportControl() { resetCalled = true; }, invalidateSize(o) { fitArgs.push(o); } } : (sel === '#tp-mobile-map-sheet-dialog' ? { open: false, querySelector: () => ({ querySelector: () => ({}) }), remove() {} } : null),
        querySelectorAll: sel => (sel === '.tp-keep-alive-pane' ? [fakePane] : [])
    };
    splitDrawerMod.enterSplitMapSurface(fakeView, 'days'); assert.equal(fitArgs.at(-1).fitBounds, false);
    splitDrawerMod.handleAreaPillSelection(fakeView, 'days', 'west-lake');
    assert.equal(fakeView._timelineMapView, null); assert.equal(resetCalled, true);
    splitDrawerMod.closeMobileMapSheet(fakeView);
    splitDrawerMod.closeMobileMapSheet({ querySelector: () => ({ open: false, remove() {} }) });
    splitDrawerMod.closeMobileMapSheet({});
    splitDrawerMod.handlePlatformShellSwap(fakeView);
    assert.equal(fakePane.innerHTML, ''); assert.equal(invalidated, true);
});
