'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const load = rel => loadTsModule(path.join(ROOT, rel));

const GLOBAL_KEYS = ['document', 'window', 'navigator', 'ResizeObserver', 'Element', 'CustomEvent', 'fetch', 'URL', 'caches', 'createImageBitmap'];
const origGlobals = Object.fromEntries(GLOBAL_KEYS.map(k => [k, globalThis[k]]));

let hotelMapMod, tileLayerMod, tileCacheMod;

test.before(async () => {
    [hotelMapMod, tileLayerMod, tileCacheMod] = await Promise.all([
        load('src/features/hotel/ui/hotel-map.element.ts'),
        load('src/features/map/ui/map-tile-layer.helper.ts'),
        load('src/features/map/infrastructure/map-tile-cache.service.ts')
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
        getBoundingClientRect: () => ({ width: 700, height: 520 }),
        setPointerCapture() {}, releasePointerCapture() {},
        classList: { add() {}, remove() {}, toggle() {}, contains: () => false }
    };
}

test('HotelMap dragging deferral, in-place precache toolbar, offline empty state, hidden pane/page scoping, and edge branches', async () => {
    const cancelBtn = mkCtrl('btn-map-offline-cancel');
    const barEl = { firstChild: null, innerHTML: '', classList: { contains: c => c === 'tp-map-offline-bar' }, querySelector: sel => (sel.includes('btn-map-offline-cancel') ? cancelBtn : null) };
    globalThis.document = {
        getElementById: () => null, addEventListener() {}, removeEventListener() {},
        createElement: () => ({ content: { firstElementChild: null }, set innerHTML(v) { this.content.firstElementChild = v.includes('tp-map-offline-bar') ? { classList: { contains: c => c === 'tp-map-offline-bar' }, innerHTML: 'ok' } : null; } })
    };
    globalThis.window = { addEventListener() {}, removeEventListener() {}, dispatchEvent: () => true, setTimeout: fn => { fn(); return 1; }, clearTimeout() {} };
    globalThis.ResizeObserver = class { observe() {} disconnect() {} };
    globalThis.Element = class {};
    globalThis.CustomEvent = class { constructor(type, init) { this.type = type; this.detail = init?.detail; } };
    globalThis.fetch = async () => ({ ok: false, status: 503 });

    const stageEl = mkCtrl('h-stage'), btnDl = mkCtrl('btn-map-offline-dl'), btnClear = mkCtrl('btn-map-offline-clear');
    const pinBtn = mkCtrl('pin-h1', { dataset: { hmapPin: 'h1' } });
    const canonNode = { id: 'btn-hmap-in', dataset: { canonicalId: 'btn-hmap-in' } };
    const alreadyScoped = { id: 'x--bg-timeline', dataset: {} };
    let exposeStage = true, exposeBar = false;

    class GuardHotelMap extends hotelMapMod.HotelMapElement {
        dataset = {}; innerHTML = ''; firstChild = null; hiddenPane = null; hiddenPage = null;
        closest(sel) { return sel.includes('.tp-keep-alive-pane') ? this.hiddenPane : (sel.includes('page-itinerary') ? this.hiddenPage : null); }
        dispatchEvent() { return true; }
        querySelector(sel) {
            if (sel === '.tp-hmap-stage') return exposeStage ? stageEl : null;
            if (sel === '.tp-map-offline-bar') return exposeBar ? barEl : null;
            if (sel.includes('btn-map-offline-dl')) return btnDl;
            if (sel.includes('btn-map-offline-clear')) return btnClear;
            return null;
        }
        querySelectorAll(sel) {
            if (sel.includes('.tp-map-tile[data-tile-z]')) return [{ dataset: { tileZ: 'NaN', tileX: '0', tileY: '0' }, hidden: true, src: '', complete: false, naturalWidth: 0, getAttribute: () => null, addEventListener() {} }];
            if (sel === '[data-hmap-pin]') return [pinBtn];
            if (sel === '[data-canonical-id]') return [canonNode];
            if (sel === '[id]') return [canonNode, alreadyScoped];
            return sel.includes('.tp-map-tiles') ? [stageEl] : [];
        }
    }

    const h1 = { id: 'h1', name: 'Hotel A', stars: '4★', area: 'Center', estimatedNightlyVnd: 1e6, totalEstimatedVnd: 2e6, lat: 16.06, lng: 108.24, selected: true, imageUrl: 'https://img.test/a.jpg' };
    const map = new GuardHotelMap();
    map.connectedCallback();
    // Empty hotels & no destLat keeps _hasFitted=false
    map.setHotels([], null, true, 1);
    assert.equal(map._hasFitted, false);

    // Destination with hotelStay & out-of-range recenter
    map.setHotels([h1], null, true, 1, { key: 'dn', city: 'Da Nang', lat: 16.06, lng: 108.24, hotelStay: { checkIn: '2027-02-01', checkOut: '2027-02-03', adults: 2, children: 0, rooms: 1 } });
    map.setView(21.02, 105.84, 13);
    map.setHotels([h1], null, false, 1, { key: 'dn', city: 'Da Nang', lat: 16.06, lng: 108.24 });
    assert.ok(map.getViewportState().lat < 17);
    map.panToCoords(Number.NaN, 108); map.panToCoords(16.07, 108.25, 14);
    assert.equal(map.getViewportState().zoom, 14);

    // Pin click ignored when _hasDragMoved is true
    map._hasDragMoved = true;
    pinBtn.fire('click');
    assert.equal(map._focusedId, null);

    // Dragging defers refreshCachedAreaStatus & flushes on pointercancel
    stageEl.fire('pointerdown', { button: 0, pointerId: 7, clientX: 50, clientY: 50, target: { closest: () => null } });
    const seqBefore = map._renderSeq;
    map._offlineState.cachedRange = { minZoom: 12, maxZoom: 14, count: 3, totalBytes: 3000 };
    Object.defineProperty(globalThis, 'navigator', { value: { onLine: false }, configurable: true, writable: true });
    map.refreshCachedAreaStatus(true);
    await new Promise(r => setTimeout(r, 15));
    assert.equal(map._renderSeq, seqBefore);
    assert.equal(map._hasPendingRenderAfterDrag, true);
    stageEl.fire('pointercancel', { pointerId: 7 });
    assert.ok(map._renderSeq > seqBefore);

    // Online with cachedRange renders estTiles=0; offline empty without stage hits !stageElement guard
    Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true, writable: true });
    map._offlineState.cachedRange = { minZoom: 12, maxZoom: 14, count: 3, totalBytes: 3000 };
    map.renderView();
    assert.ok(map.innerHTML.includes('btn-map-offline-clear'));

    Object.defineProperty(globalThis, 'navigator', { value: { onLine: false }, configurable: true, writable: true });
    exposeStage = false;
    map.hiddenPane = { dataset: { keepAliveTab: 'hotels' } };
    map.hiddenPage = { tagName: 'PAGE-ITINERARY' };
    map._offlineState.isCacheChecked = true; map._offlineState.cachedRange = null;
    map.renderView();
    assert.ok(map.innerHTML.includes('tp-map-offline-empty'));
    assert.equal(canonNode.id, 'btn-hmap-in-hotels--bg-timeline');

    // Precache in-place cancel callback, clear callback, and dragging deferral
    Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true, writable: true });
    exposeStage = true; exposeBar = true; map.hiddenPane = null; map.hiddenPage = null;
    map.renderView();
    map._offlineState.isDownloading = true; btnDl.fire('click');
    map._offlineState.isDownloading = false;
    btnDl.fire('click');
    cancelBtn.fire('click');
    btnClear.fire('click');
    await new Promise(r => setTimeout(r, 20));
    exposeBar = false;
    btnDl.fire('click'); map._precacheAbort?.abort();
    await new Promise(r => setTimeout(r, 20));
    map._isDragging = true;
    btnDl.fire('click'); map._precacheAbort?.abort();
    await new Promise(r => setTimeout(r, 20));
    assert.equal(map._hasPendingRenderAfterDrag, true);
    map.disconnectedCallback();
});

test('hydrateMapTileImages resolves async CacheStorage tiles and overzoom ancestor tiles cleanly', async () => {
    const fakeBlob = new Blob([new Uint8Array(64)], { type: 'image/png' });
    let urlSeq = 0;
    globalThis.URL = { createObjectURL: () => `blob:cache-${++urlSeq}`, revokeObjectURL() {} };
    globalThis.caches = {
        open: async () => ({
            match: async req => (String(req).includes('vi/13/50/60') ? { ok: true, blob: async () => fakeBlob } : undefined),
            put: async () => {},
            delete: async () => true
        })
    };

    // 1. Tile absent from RAM memoryBlobs -> getCachedTileObjectUrlSync returns null -> async getCachedTileObjectUrl hits CacheStorage
    assert.equal(tileCacheMod.getCachedTileObjectUrlSync(13, 50, 60, 'vi'), null);
    const asyncImg = { dataset: { tileZ: '13', tileX: '50', tileY: '60' }, hidden: true, src: '', complete: false, naturalWidth: 0, getAttribute: () => null, addEventListener() {} };
    let current = true;
    await tileLayerMod.hydrateMapTileImages({ querySelectorAll: () => [asyncImg] }, false, () => current, 'vi');
    assert.equal(asyncImg.src, 'blob:cache-1');
    assert.equal(asyncImg.hidden, false);
    assert.equal(asyncImg.dataset.tileCached, '1');

    // Stale renderSeq right after async getCachedTileObjectUrl aborts cleanly
    await tileCacheMod.clearMapTileCache();
    let checks = 0;
    const staleImg = { dataset: { tileZ: '13', tileX: '50', tileY: '60' }, hidden: true, src: '', complete: false, naturalWidth: 0, getAttribute: () => null, addEventListener() {} };
    await tileLayerMod.hydrateMapTileImages({ querySelectorAll: () => [staleImg] }, false, () => (++checks <= 1), 'vi');
    assert.equal(staleImg.src, '');

    // 2. Overzoom hydration: cache parent tile z=12 (25,30), hydrate child z=13 (50,60) offline
    await tileCacheMod.clearMapTileCache();
    globalThis.caches = undefined;
    globalThis.createImageBitmap = async () => ({ width: 256, height: 256, close() {} });
    globalThis.document = {
        createElement: () => ({
            width: 256, height: 256,
            getContext: () => ({ imageSmoothingEnabled: false, imageSmoothingQuality: '', drawImage() {} }),
            toBlob: cb => cb(new Blob(['oz'], { type: 'image/png' }))
        })
    };
    await tileCacheMod.fetchAndCacheTile(12, 25, 30, { lang: 'vi', fetchFn: async () => ({ ok: true, status: 200, blob: async () => fakeBlob }) });
    const ozImg = { dataset: { tileZ: '13', tileX: '50', tileY: '60' }, hidden: true, src: '', complete: false, naturalWidth: 0, getAttribute: () => null, addEventListener() {} };
    await tileLayerMod.hydrateMapTileImages({ querySelectorAll: () => [ozImg] }, true, () => true, 'vi');
    assert.equal(ozImg.hidden, false);
    assert.equal(ozImg.dataset.tileOverzoom, '1');
    assert.equal(ozImg.dataset.tileParentZ, '12');

    // Second hydration where img.src already equals overzoom.url
    const ozSame = { dataset: { tileZ: '13', tileX: '50', tileY: '60' }, hidden: true, src: ozImg.src, complete: false, naturalWidth: 0, getAttribute: () => null, addEventListener() {} };
    await tileLayerMod.hydrateMapTileImages({ querySelectorAll: () => [ozSame] }, true, () => true, 'vi');
    assert.equal(ozSame.dataset.tileOverzoom, '1');
});
