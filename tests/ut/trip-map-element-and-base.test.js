'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const origDoc = global.document;
const origWin = global.window;
const origNav = global.navigator;
const origRo = global.ResizeObserver;
const origElement = global.Element;
const origCustomEvent = global.CustomEvent;
const origFetch = global.fetch;

let tripMapMod;

test.before(async () => {
    tripMapMod = await loadTsModule(path.join(ROOT, 'src/features/map/ui/trip-map.element.ts'));
});

test.afterEach(() => {
    global.document = origDoc;
    global.window = origWin;
    global.ResizeObserver = origRo;
    global.Element = origElement;
    global.CustomEvent = origCustomEvent;
    global.fetch = origFetch;
    if (origNav === undefined) delete global.navigator;
    else Object.defineProperty(global, 'navigator', { value: origNav, configurable: true, writable: true });
});

function mkCtrl(id = '', extra = {}) {
    const listeners = new Map();
    return {
        id, dataset: { ...(extra.dataset || {}) }, style: {}, hidden: false,
        addEventListener: (t, fn) => { const arr = listeners.get(t) || []; arr.push(fn); listeners.set(t, arr); },
        fire: (t, ev = {}) => (listeners.get(t) || []).forEach(fn => fn({ stopPropagation() {}, preventDefault() {}, ...ev })),
        closest: sel => extra.closest?.(sel) ?? null,
        getBoundingClientRect: () => ({ width: 700, height: 520 }),
        setPointerCapture() {},
        releasePointerCapture() {},
        classList: { add() {}, remove() {}, toggle() {}, contains: () => false }
    };
}

test('TripMapElement and TripMapBase cover lifecycle, routes, pins, zoom/style/fit, pan, popup, gallery, and offline schematic', async () => {
    const docListeners = new Map();
    global.document = {
        getElementById: () => null,
        addEventListener: (t, fn) => docListeners.set(t, fn),
        removeEventListener: t => docListeners.delete(t)
    };
    global.window = {
        addEventListener() {}, removeEventListener() {}, dispatchEvent() { return true; },
        setTimeout: fn => { fn(); return 1; }, clearTimeout() {}
    };
    global.ResizeObserver = class { constructor(cb) { this.cb = cb; } observe() {} disconnect() {} };
    global.Element = class {};
    global.CustomEvent = class { constructor(type, init) { this.type = type; this.detail = init?.detail; } };
    global.fetch = async () => ({ ok: false, status: 503 });

    const stageEl = mkCtrl('stage');
    const btnIn = mkCtrl('btn-map-zoom-in');
    const btnOut = mkCtrl('btn-map-zoom-out');
    const btnFit = mkCtrl('btn-map-fit');
    const btnStyle = mkCtrl('btn-map-style');
    const btnClose = mkCtrl('btn-map-close-popup');
    const btnDl = mkCtrl('btn-map-offline-dl');
    const btnClear = mkCtrl('btn-map-offline-clear');
    const btnCancel = mkCtrl('btn-map-offline-cancel');
    const popupEl = mkCtrl('popup');
    const galleryEl = mkCtrl('gallery');
    const pinBtn = mkCtrl('pin-p1', { dataset: { pinId: 'p1' } });
    const canonNode = { id: 'btn-map-zoom-in', dataset: { canonicalId: 'btn-map-zoom-in' } };
    const dispatched = [];

    class TestTripMap extends tripMapMod.TripMapElement {
        dataset = {};
        innerHTML = '';
        firstChild = null;
        hiddenPane = null;
        hiddenPage = null;
        closest(sel) {
            if (sel.includes('.tp-keep-alive-pane')) return this.hiddenPane;
            if (sel.includes('page-itinerary')) return this.hiddenPage;
            return null;
        }
        dispatchEvent(ev) { dispatched.push(ev); return true; }
        querySelector(sel) {
            if (sel === '.tp-map-stage') return stageEl;
            if (sel.includes('btn-map-zoom-in')) return btnIn;
            if (sel.includes('btn-map-zoom-out')) return btnOut;
            if (sel.includes('btn-map-fit')) return btnFit;
            if (sel.includes('btn-map-style')) return btnStyle;
            if (sel === '#btn-map-close-popup') return btnClose;
            if (sel.includes('btn-map-offline-dl')) return btnDl;
            if (sel.includes('btn-map-offline-clear')) return btnClear;
            if (sel.includes('btn-map-offline-cancel')) return btnCancel;
            if (sel === '.tp-map-popup') return popupEl;
            if (sel === 'trip-media-gallery') return galleryEl;
            return null;
        }
        querySelectorAll(sel) {
            if (sel === '[data-pin-id]') return [pinBtn];
            if (sel === '[data-canonical-id]') return [canonNode];
            if (sel === '[id]') return [canonNode];
            if (sel.includes('.tp-map-tiles')) return [stageEl];
            return [];
        }
    }

    const p1 = { id: 'p1', name: 'Hotel A', category: 'hotel', area: 'Sơn Trà', address: '1 Beach Rd', lat: 16.06, lng: 108.24, priceVnd: 0, priceNote: '', highlight: 'Nice', selected: true, day: 1, days: [1] };
    const p2 = { id: 'p2', name: 'Pho B', category: 'food', area: 'Hải Châu', address: '2 Center St', lat: 16.07, lng: 108.22, priceVnd: 50000, priceNote: '50k', highlight: 'Yum', selected: true, day: 1, days: [1] };
    const pPreview = { id: 'p3', name: 'Preview', category: 'play', area: 'Ngũ Hành Sơn', address: '3 Hill Rd', lat: 16.01, lng: 108.26, priceVnd: 0, priceNote: 'Free', highlight: 'View', selected: false, day: 0, days: [] };
    const route1 = { day: 1, stops: [p1, p2], legs: [], totalDistanceKm: 2, totalDurationMin: 10 };

    const map = new TestTripMap();
    map.connectedCallback();

    // setMapData: destination change, activeDay=0 (all days) + preview focused place, activeDay=1, preservedView, out-of-range recenter
    map.setMapData({
        tripId: 't1', places: [p1, p2, pPreview], routes: [route1], activeDay: 0,
        focusedPlaceId: 'p3', destinationKey: 'dn', destinationCity: 'Da Nang', destLat: 16.06, destLng: 108.22
    }, true);
    assert.ok(map.innerHTML.includes('polyline') && map.innerHTML.includes('is-preview'));

    map.setMapData({
        tripId: 't1', places: [p1, p2], routes: [route1], activeDay: 1,
        focusedPlaceId: 'p1', destinationKey: 'dn', destinationCity: 'Da Nang', destLat: 16.06, destLng: 108.22
    }, false);
    map.setView(21.02, 105.84, 12); // >100km away on same day context: visible points keep multi-city view; empty visible points recenters
    map.setMapData({
        tripId: 't1', places: [p1, p2], routes: [route1], activeDay: 1,
        focusedPlaceId: 'p1', destinationKey: 'dn', destinationCity: 'Da Nang', destLat: 16.06, destLng: 108.22
    }, false);
    assert.ok(map.getViewportState().lat > 20);
    map.setMapData({
        tripId: 't1', places: [], routes: [], activeDay: 1,
        focusedPlaceId: null, destinationKey: 'dn', destinationCity: 'Da Nang', destLat: 16.06, destLng: 108.22
    }, false);
    assert.ok(map.getViewportState().lat < 17);

    map.setMapData({
        tripId: 't1', places: [p1, p2], routes: [route1], activeDay: 1,
        focusedPlaceId: 'p2', destinationKey: 'dn', destinationCity: 'Da Nang', destLat: 16.06, destLng: 108.22
    }, false, { lat: 16.065, lng: 108.23, zoom: 14 });
    assert.equal(map.getViewportState().zoom, 14);

    // Controls: zoom in/out/fit/style, pin select, gallery index, popup close & Escape, doc pointerdown
    btnIn.fire('click');
    btnOut.fire('click');
    btnFit.fire('click');
    btnStyle.fire('click');
    btnStyle.fire('click');
    galleryEl.fire('tp:gallery-index', { detail: 1 });
    pinBtn.fire('pointerdown');
    pinBtn.fire('click');
    assert.ok(dispatched.some(e => e.type === 'tp:place-focus'));
    map.focusPlace('p2');
    map.focusPlace('missing');
    popupEl.fire('click', { target: null });
    popupEl.fire('keydown', { key: 'Escape' });
    map.focusPlace('p1');
    btnClose.fire('click');
    map.focusPlace('p1');
    docListeners.get('pointerdown')?.({ target: { closest: () => null } });

    // Pan drag & tap without move
    map.focusPlace('p1');
    stageEl.fire('pointerdown', { button: 0, pointerId: 1, clientX: 100, clientY: 100, target: { closest: () => null } });
    stageEl.fire('pointermove', { pointerId: 1, clientX: 130, clientY: 120 });
    stageEl.fire('pointerup', { pointerId: 1, clientX: 130, clientY: 120, target: { closest: () => null } });
    stageEl.fire('pointerdown', { button: 0, pointerId: 2, clientX: 100, clientY: 100, target: { closest: () => null } });
    stageEl.fire('pointerup', { pointerId: 2, clientX: 100, clientY: 100, target: { closest: () => null } });

    // Offline buttons, hidden pane/page ID scoping, offline vector fallback
    btnDl.fire('click');
    btnCancel.fire('click');
    btnClear.fire('click');
    await new Promise(r => setTimeout(r, 20));

    map.hiddenPane = { dataset: { keepAliveTab: 'map' } };
    map.hiddenPage = { tagName: 'PAGE-PLANNER' };
    Object.defineProperty(global, 'navigator', { value: { onLine: false }, configurable: true, writable: true });
    map._offlineState.isCacheChecked = true;
    map._offlineState.cachedRange = null;
    map._width = 500;
    map.invalidateSize();
    assert.ok(map.innerHTML.includes('is-vector-fallback'));
    map.setView(Number.NaN, Number.NaN);
    tripMapMod.registerTripMapElement();
    map.disconnectedCallback();
});
