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
const origCustomEvent = global.CustomEvent;
const origFetch = global.fetch;
const origElement = global.Element;

let popupMod;
let vpMod;
let hmapElMod;
let i18nMod;

test.before(async () => {
    popupMod = await loadTsModule(path.join(ROOT, 'src/features/hotel/ui/hotel-map-popup.renderer.ts'));
    vpMod = await loadTsModule(path.join(ROOT, 'src/features/hotel/ui/hotel-map-viewport.helper.ts'));
    hmapElMod = await loadTsModule(path.join(ROOT, 'src/features/hotel/ui/hotel-map.element.ts'));
    i18nMod = await loadTsModule(path.join(ROOT, 'src/core/i18n/index.ts'));
});

test.afterEach(() => {
    global.document = origDoc;
    global.window = origWin;
    global.ResizeObserver = origRo;
    global.CustomEvent = origCustomEvent;
    global.fetch = origFetch;
    global.Element = origElement;
    if (origNav === undefined) delete global.navigator;
    else Object.defineProperty(global, 'navigator', { value: origNav, configurable: true, writable: true });
    i18nMod.setLanguage('vi');
});

function mkHotel(id, extra = {}) {
    return {
        id, name: `Hotel ${id}`, stars: '4★', area: 'Sơn Trà', address: '36 Lam Hoanh St, Da Nang',
        rating: '9.0/10', estimatedNightlyVnd: 1500000, totalEstimatedVnd: 3000000,
        highlights: ['Pool'], amenities: ['Pool', 'WiFi'], reason: 'Great location',
        bookingUrl: 'https://trip.com/h', imageUrl: 'https://img.test/h.jpg', images: ['https://img.test/h.jpg', 'https://img.test/h2.jpg'],
        lat: 16.06, lng: 108.24, selected: false, ...extra
    };
}

function mkCtrl(id = '', extra = {}) {
    const listeners = new Map();
    return {
        id, dataset: { ...(extra.dataset || {}) }, style: {}, hidden: false,
        addEventListener: (t, fn) => { const arr = listeners.get(t) || []; arr.push(fn); listeners.set(t, arr); },
        fire: (t, ev = {}) => (listeners.get(t) || []).forEach(fn => fn({ stopPropagation() {}, preventDefault() {}, ...ev })),
        closest: sel => extra.closest?.(sel) ?? null,
        getBoundingClientRect: () => ({ width: 640, height: 500 }),
        setPointerCapture() {},
        releasePointerCapture() {},
        classList: { add() {}, remove() {}, toggle() {}, contains: () => false }
    };
}

test('hotel-map-viewport.helper and hotel-map-popup.renderer cover pins, popups, bounds, and precache points', () => {
    assert.ok(vpMod.formatShortPrice(0).length > 0);
    assert.equal(vpMod.collectHotelPrecachePoints([], 16.06, 108.24, 0, 0).length, 1);
    assert.equal(vpMod.collectHotelPrecachePoints([], null, null, 16.06, 108.24).length, 1);
    assert.equal(vpMod.collectHotelPrecachePoints([mkHotel('h1')], null, null, 0, 0).length, 1);
    assert.equal(vpMod.resolveHotelZoomLimits(true, { cachedRange: { minZoom: 11, maxZoom: 14 } }).min, 11);
    assert.equal(vpMod.resolveHotelZoomLimits(false, { cachedRange: null }).min, 9);
    const bounds = vpMod.computeHotelMapBounds(16.06, 108.24, 13, 600, 500);
    assert.ok(bounds.north > bounds.south && bounds.east > bounds.west);
    assert.ok(vpMod.computeHotelMapFitView([mkHotel('h1')], 600, 500, 16.06, 108.24));
    assert.ok(vpMod.computeHotelMapFitView([mkHotel('h1')], 600, 500, null, null));

    const pinsHtml = popupMod.renderHotelMapPins({
        hotels: [mkHotel('h1', { selected: true }), mkHotel('h2', { estimatedNightlyVnd: 0 })],
        focusedId: 'h1', priceDivisor: 1, zoom: 13, centerWorld: { x: 1000, y: 1000 }, halfW: 300, halfH: 250, lang: 'vi'
    });
    assert.ok(pinsHtml.includes('is-selected') && pinsHtml.includes('is-focused') && pinsHtml.includes('Giá ↗'));
    i18nMod.setLanguage('en');
    assert.ok(popupMod.renderHotelMapPins({
        hotels: [mkHotel('h2', { estimatedNightlyVnd: 0 })],
        focusedId: null, priceDivisor: 1, zoom: 13, centerWorld: { x: 1000, y: 1000 }, halfW: 300, halfH: 250, lang: 'en'
    }).includes('tp-hmap-pin-btn'));

    const popOnline = popupMod.renderHotelMapPopup(mkHotel('h1', { selected: true, verifiedSource: 'NB' }), {
        isOfflineMode: false, destinationCity: 'Da Nang', priceDivisor: 2, lang: 'en'
    });
    assert.ok(popOnline.includes('tp-hmap-popup') && popOnline.includes('tp-hmap-live-link'));
    const popOffline = popupMod.renderHotelMapPopup(mkHotel('h2', { stars: '', rating: '—', address: '', area: '', reason: '', amenities: [], highlights: [], estimatedNightlyVnd: 0, bookingUrl: '', images: ['blob:http://localhost/1'] }), {
        isOfflineMode: true, destinationCity: '', priceDivisor: 1, lang: 'vi'
    });
    assert.ok(popOffline.includes('tp-hmap-popup') && !popOffline.includes('tp-hmap-live-link'));
});

test('HotelMapElement and HotelMapBase cover lifecycle, zoom, pan, pins, popup, hidden pane/page ID scoping, and offline empty state', async () => {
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

    const btnIn = mkCtrl('btn-hmap-in');
    const btnOut = mkCtrl('btn-hmap-out');
    const btnFit = mkCtrl('btn-hmap-fit');
    const btnSearch = mkCtrl('btn-hmap-search-area');
    const btnDl = mkCtrl('btn-map-offline-dl', { dataset: { canonicalId: 'btn-map-offline-dl' } });
    const btnClear = mkCtrl('btn-map-offline-clear');
    const btnCancel = mkCtrl('btn-map-offline-cancel');
    const btnClose = mkCtrl('btn-hmap-close-popup');
    const popupEl = mkCtrl('popup');
    const stageEl = mkCtrl('stage');
    const pinBtn = mkCtrl('pin-h1', { dataset: { hmapPin: 'h1' } });
    const emptyPinBtn = mkCtrl('pin-empty', { dataset: { hmapPin: '' } });
    const canonNode = { id: 'btn-map-offline-dl', dataset: { canonicalId: 'btn-map-offline-dl' } };
    const dispatched = [];

    class TestHotelMap extends hmapElMod.HotelMapElement {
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
            if (sel === '.tp-hmap-stage') return stageEl;
            if (sel === '#btn-hmap-in') return btnIn;
            if (sel === '#btn-hmap-out') return btnOut;
            if (sel === '#btn-hmap-fit') return btnFit;
            if (sel === '#btn-hmap-search-area') return btnSearch;
            if (sel.includes('btn-map-offline-dl')) return btnDl;
            if (sel.includes('btn-map-offline-clear')) return btnClear;
            if (sel.includes('btn-map-offline-cancel')) return btnCancel;
            if (sel === '#btn-hmap-close-popup') return btnClose;
            if (sel === '.tp-hmap-popup') return popupEl;
            return null;
        }
        querySelectorAll(sel) {
            if (sel === '[data-hmap-pin]') return [pinBtn, emptyPinBtn];
            if (sel === '[data-canonical-id]') return [canonNode];
            if (sel === '[id]') return [canonNode];
            if (sel.includes('.tp-map-tiles')) return [stageEl];
            return [];
        }
    }

    const map = new TestHotelMap();
    map.connectedCallback();
    // setHotels with destination change, out-of-range recenter, preservedView, focusHotel, setAreaSearching, getBounds
    const h1 = mkHotel('h1');
    map.setHotels([h1], null, true, 1, { key: 'dn', city: 'Da Nang', lat: 16.06, lng: 108.24 });
    map.setView(21.02, 105.84, 13); // >100km away -> getBounds & same-dest setHotels recenter
    assert.ok(map.getBounds().north > 16);
    map.setHotels([h1], 'h1', false, 2, { key: 'dn', city: 'Da Nang', lat: 16.06, lng: 108.24 }, { lat: 16.07, lng: 108.25, zoom: 14, isAreaDirty: true });
    assert.equal(map.getViewportState().zoom, 14);
    map.setAreaSearching(true);
    btnSearch.fire('click'); // ignored while searching
    map.setAreaSearching(false);
    btnSearch.fire('click'); // emits tp:hotel-map-search-bounds
    assert.ok(dispatched.some(e => e.type === 'tp:hotel-map-search-bounds'));

    // Zoom in/out/fit, pin toggle, popup click/Escape/close, document pointerdown outside
    btnIn.fire('click');
    btnOut.fire('click');
    btnFit.fire('click');
    emptyPinBtn.fire('click');
    pinBtn.fire('pointerdown');
    pinBtn.fire('click');
    map.focusHotel('h1');
    map.focusHotel('missing');
    popupEl.fire('click', { target: null });
    popupEl.fire('keydown', { key: 'Escape' });
    map.focusHotel('h1');
    btnClose.fire('click');
    map.focusHotel('h1');
    docListeners.get('pointerdown')?.({ target: { closest: () => null } });

    // Pan gesture drag & tap without move
    map.focusHotel('h1');
    stageEl.fire('pointerdown', { button: 0, pointerId: 1, clientX: 100, clientY: 100, target: { closest: () => null } });
    stageEl.fire('pointermove', { pointerId: 1, clientX: 120, clientY: 110 });
    stageEl.fire('pointerup', { pointerId: 1, clientX: 120, clientY: 110, target: { closest: () => null } });
    stageEl.fire('pointerdown', { button: 0, pointerId: 2, clientX: 100, clientY: 100, target: { closest: () => null } });
    stageEl.fire('pointerup', { pointerId: 2, clientX: 100, clientY: 100, target: { closest: () => null } });

    // Offline buttons & hidden pane/page ID scoping & offline empty state
    btnDl.fire('click');
    btnCancel.fire('click');
    btnClear.fire('click');
    await new Promise(r => setTimeout(r, 20));
    map.hiddenPane = { dataset: { keepAliveTab: 'hotels' } };
    map.hiddenPage = { tagName: 'PAGE-ITINERARY' };
    Object.defineProperty(global, 'navigator', { value: { onLine: false }, configurable: true, writable: true });
    map._offlineState.isCacheChecked = true;
    map._offlineState.cachedRange = null;
    map.invalidateSize();
    map.setView(Number.NaN, Number.NaN);
    hmapElMod.registerHotelMapElement();
    map.disconnectedCallback();
});
