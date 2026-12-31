'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const loadSrc = rel => loadTsModule(path.join(ROOT, rel));

class StubEl {
    constructor(tag = 'DIV', opts = {}) {
        this.tagName = tag.toUpperCase(); this.isConnected = true; this.parentElement = null;
        this.children = []; this.dataset = { ...(opts.dataset || {}) }; this.attrs = { ...(opts.attrs || {}) };
        this.open = Boolean(opts.open); this._listeners = new Map(); this._qMap = opts.qMap || {};
        this.dispatched = []; this.removed = false; this.innerHTML = ''; this.firstElementChild = null;
        this.classList = {
            set: new Set(opts.classes || []),
            add(c) { this.set.add(c); }, remove(c) { this.set.delete(c); },
            toggle(c, f) { if (f) this.set.add(c); else this.set.delete(c); }, contains(c) { return this.set.has(c); }
        };
    }
    appendChild(child) { child.parentElement = this; this.children.push(child); return child; }
    remove() { this.removed = true; this.isConnected = false; }
    contains(n) { return n === this || this.children.includes(n); }
    closest(sel) { return this._closestMap?.[sel] || null; }
    querySelector(sel) { return this._qMap[sel] || null; }
    querySelectorAll() { return []; }
    getAttribute(k) { return this.attrs[k] ?? null; }
    setAttribute(k, v) { this.attrs[k] = String(v); if (k === 'open') this.open = true; }
    removeAttribute(k) { delete this.attrs[k]; }
    getBoundingClientRect() { return { left: 0, right: 400, top: 0, bottom: 400, width: 400, height: 400 }; }
    addEventListener(type, fn) { this._listeners.set(type, [...(this._listeners.get(type) || []), fn]); }
    removeEventListener(type, fn) { this._listeners.set(type, (this._listeners.get(type) || []).filter(x => x !== fn)); }
    emit(type, ev = {}) { for (const fn of [...(this._listeners.get(type) || [])]) fn(ev); }
    dispatchEvent(ev) { this.dispatched.push(ev); return true; }
    showModal() { this.open = true; }
    close() { this.open = false; this.emit('close', {}); }
}

const orig = {
    HTMLElement: globalThis.HTMLElement, CustomEvent: globalThis.CustomEvent, customElements: globalThis.customElements,
    window: globalThis.window, document: globalThis.document, Node: globalThis.Node, Element: globalThis.Element,
    requestAnimationFrame: globalThis.requestAnimationFrame
};

test.afterEach(async () => {
    const lockMod = await loadSrc('src/common/ui/modal-scroll-lock.helper.ts');
    lockMod.resetModalScrollLock();
    Object.assign(globalThis, orig);
});

test('TripPlaceDetailDrawerElement handles mount, Esc cancel, backdrop click, bento slide, view-map, and unmount', async () => {
    const winListeners = new Map(); const defined = new Map();
    globalThis.Node = StubEl; globalThis.Element = StubEl; globalThis.HTMLElement = StubEl;
    globalThis.CustomEvent = class CustomEvent { constructor(type, init = {}) { this.type = type; this.detail = init.detail; } };
    globalThis.customElements = { get: n => defined.get(n), define: (n, c) => defined.set(n, c) };
    globalThis.window = {
        innerWidth: 1280,
        addEventListener: (t, fn) => winListeners.set(t, [...(winListeners.get(t) || []), fn]),
        removeEventListener: (t, fn) => winListeners.set(t, (winListeners.get(t) || []).filter(x => x !== fn)),
        getComputedStyle: () => ({ overflowX: 'visible', overflowY: 'auto' })
    };

    const drawerMod = await loadSrc('src/common/ui/trip-place-detail-drawer.ts');
    const lockMod = await loadSrc('src/common/ui/modal-scroll-lock.helper.ts');
    drawerMod.registerTripPlaceDetailDrawer();
    assert.ok(defined.has('trip-place-detail-drawer'));

    const dlg = new StubEl('DIALOG');
    let selectedSlide = -1;
    const host = new drawerMod.TripPlaceDetailDrawerElement();
    host.dataset = { drawerSurface: 'hotels' };
    host._qMap = { 'dialog.tp-detail-drawer-dialog': dlg, 'trip-media-gallery': { selectSlide(idx) { selectedSlide = idx; } } };
    host.listen = (target, type, fn) => target.addEventListener(type, fn);

    host.onMount();
    assert.equal(dlg.open, true);
    assert.equal(lockMod.getModalScrollLockCount(), 1);
    const bentoImg = new StubEl('IMG'); const bentoTile = new StubEl('BUTTON');
    const bentoGrid = new StubEl('DIV'); const bentoWrap = new StubEl('DIV');
    const bentoImg2 = new StubEl('IMG'); const bentoTile2 = new StubEl('BUTTON');
    bentoGrid.children = [bentoTile, bentoTile2];
    bentoGrid.querySelectorAll = () => bentoGrid.children;
    bentoTile.remove = () => { bentoGrid.children = bentoGrid.children.filter(x => x !== bentoTile); };
    bentoTile2.remove = () => { bentoGrid.children = bentoGrid.children.filter(x => x !== bentoTile2); };
    bentoImg._closestMap = { '.tp-drawer-bento-tile': bentoTile, '.tp-drawer-bento': bentoWrap, '.tp-drawer-bento-grid': bentoGrid };
    bentoImg2._closestMap = { '.tp-drawer-bento-tile': bentoTile2, '.tp-drawer-bento': bentoWrap, '.tp-drawer-bento-grid': bentoGrid };
    host.querySelectorAll = () => [bentoImg, bentoImg2];
    host.onMount();
    bentoImg.emit('error', {}); assert.equal(bentoWrap.className, 'tp-drawer-bento is-count-2');
    bentoImg2.emit('error', {}); assert.equal(bentoWrap.className, 'tp-drawer-bento is-single is-count-1');
    host.querySelectorAll = () => [];

    const bentoBtn = new StubEl('BUTTON', { dataset: { drawerBentoIdx: '2' } });
    bentoBtn._closestMap = { '[data-drawer-bento-idx]': bentoBtn };
    host.emit('click', { target: bentoBtn, stopPropagation() {} });
    assert.equal(selectedSlide, 2);

    const mapBtn = new StubEl('BUTTON', { dataset: { drawerViewMap: 'ht-1', drawerSurface: 'hotels' } });
    mapBtn._closestMap = { '[data-drawer-view-map]': mapBtn };
    host.emit('click', { target: mapBtn, stopPropagation() {} });
    assert.equal(dlg.open, false);
    assert.deepEqual(host.dispatched.at(-1).detail, { locateId: 'ht-1', surface: 'hotels' });

    host.onMount();
    const closeBtn = new StubEl('BUTTON');
    closeBtn._closestMap = { '#btn-detail-drawer-close': closeBtn };
    host.emit('click', { target: closeBtn, stopPropagation() {} });
    assert.equal(host.dispatched.at(-1).type, 'tp:drawer-close');

    host.onMount();
    let cancelPrevented = false;
    dlg.emit('cancel', { preventDefault() { cancelPrevented = true; } });
    assert.equal(cancelPrevented, true);

    host.onMount();
    dlg.emit('click', { target: dlg });
    assert.equal(dlg.open, false);

    host.emit('click', { target: null });
    host.onMount();
    host.onUnmount();
    assert.equal(lockMod.getModalScrollLockCount(), 0);
    host.onUnmount();
});

test('bind-split-drawer.helper manages desktop split toggle, collapse, area pan, detail drawer, and mobile map sheet', async () => {
    globalThis.Node = StubEl;
    globalThis.Element = StubEl;
    globalThis.window = { innerWidth: 1280, addEventListener() {}, removeEventListener() {}, getComputedStyle: () => ({ overflowX: 'visible', overflowY: 'auto' }) };
    globalThis.requestAnimationFrame = fn => fn();

    const helper = await loadSrc('src/features/itinerary/ui/bindings/bind-split-drawer.helper.ts');
    const calls = { render: 0, syncHotel: 0, syncMap: 0, inv: 0, focusHotel: '', focusPlace: '', pan: null };
    const hotelMap = new StubEl('TP-HOTEL-MAP');
    hotelMap.focusHotel = id => { calls.focusHotel = id; };
    hotelMap.panToCoords = (lat, lng, z) => { calls.pan = [lat, lng, z]; };
    hotelMap.invalidateSize = () => { calls.inv++; };
    const tripMap = new StubEl('TP-TRIP-MAP');
    tripMap.focusPlace = id => { calls.focusPlace = id; };
    tripMap.panToCoords = (lat, lng, z) => { calls.pan = [lat, lng, z]; };
    tripMap.invalidateSize = () => { calls.inv++; };

    const mapParent = new StubEl('ASIDE');
    mapParent.appendChild(tripMap);
    const hotelMapParent = new StubEl('ASIDE');
    hotelMapParent.appendChild(hotelMap);
    const pane = new StubEl('DIV');
    const dlg = new StubEl('DIALOG', { open: true });
    const view = {
        _plan: { request: { destination: 'Shanghai' }, hotels: [], places: [{ area: 'Bund', category: 'food', lat: 31.24, lng: 121.49 }] },
        _hotelCache: { getHotelsInActiveBounds: () => [{ area: 'Huangpu', lat: 31.23, lng: 121.47 }], setActiveBounds: () => {} },
        _shouldShowHotelMap: false, _detailDrawerTarget: null, _mobileMapSheetSurface: null, _mobileMapReturnParent: null, _isMobileMapMode: false,
        _activeBoundsBySurface: { hotels: { north: 32 }, food: null, play: null, map: null, days: null },
        _splitMapOpen: { hotels: false, food: false, play: false, map: true, days: true },
        _splitListCollapsed: { hotels: false, food: false, play: false, map: false, days: false },
        _activeAreaBySurface: { hotels: '', food: '', play: '', map: '', days: '' },
        getPlaces: () => [{ area: 'Bund', category: 'food', lat: 31.24, lng: 121.49 }],
        renderView: () => { calls.render++; },
        syncHotelMapElement: () => { calls.syncHotel++; },
        syncMapElement: () => { calls.syncMap++; },
        invalidateVisibleMaps: () => { calls.inv++; },
        querySelector: sel => {
            if (sel === '#el-hotel-map') return hotelMap;
            if (sel === '#el-trip-map' || sel === '#el-timeline-map') return tripMap;
            if (sel === '#tp-place-detail-drawer') return dlg;
            if (sel.includes('data-keep-alive-tab')) return pane;
            if (sel === '#tp-mobile-map-sheet-dialog') return pane.children.find(c => c.tagName === 'DIALOG') || null;
            return null;
        }
    };

    helper.enterSplitMapSurface(view, 'hotels', 'ht-1');
    assert.equal(view._shouldShowHotelMap, true);
    assert.equal(calls.focusHotel, 'ht-1');
    helper.enterSplitMapSurface(view, 'days', 'pl-1');
    assert.equal(view._splitMapOpen.days, true);
    assert.equal(calls.focusPlace, 'pl-1');
    helper.exitSplitMapSurface(view, 'days');
    assert.equal(view._splitMapOpen.days, false);
    globalThis.window.innerWidth = 834;
    helper.enterSplitMapSurface(view, 'days', 'pl-1');
    assert.equal(view._splitMapOpen.days, true);
    helper.exitSplitMapSurface(view, 'days');
    assert.equal(view._splitMapOpen.days, false);
    globalThis.window.innerWidth = 375;
    helper.enterSplitMapSurface(view, 'days', 'pl-1');
    assert.equal(view._tlMobilePane, 'map');
    helper.exitSplitMapSurface(view, 'days');
    assert.equal(view._tlMobilePane, 'schedule');
    globalThis.window.innerWidth = 1440;
    helper.enterSplitMapSurface(view, 'food', 'pl-2');
    assert.equal(view._focusedPlaceId, 'pl-2');
    helper.toggleSplitListCollapse(view, 'hotels');
    assert.equal(view._splitListCollapsed.hotels, true);
    helper.handleAreaPillSelection(view, 'hotels', 'huangpu', 31.23, 121.47);
    assert.deepEqual(calls.pan, [31.23, 121.47, 14]);
    helper.handleAreaPillSelection(view, 'food', 'bund', 31.24, 121.49);
    helper.handleAreaPillSelection(view, 'food', 'bund'); // toggle off
    assert.equal(view._activeAreaBySurface.food, '');
    helper.exitSplitMapSurface(view, 'hotels');
    assert.equal(view._shouldShowHotelMap, false);

    helper.openPlaceDetailDrawer(view, { kind: 'hotel', id: 'ht-1', surface: 'hotels' });
    assert.ok(view._detailDrawerTarget);
    helper.closePlaceDetailDrawer(view);
    assert.equal(view._detailDrawerTarget, null);
    helper.closePlaceDetailDrawer(view); // no-op

    // Mobile viewport opens native <dialog> sheet and restores map on close
    globalThis.window.innerWidth = 375;
    const sheetDlg = new StubEl('DIALOG');
    const sheetStage = new StubEl('DIV');
    const sheetCloseBtn = new StubEl('BUTTON');
    sheetDlg._qMap = { '#tp-mobile-map-sheet-stage': sheetStage, '#btn-mobile-map-sheet-close': sheetCloseBtn };
    sheetStage._qMap = { 'tp-hotel-map, tp-trip-map': tripMap };
    globalThis.document = { createElement: () => ({ set innerHTML(_v) { this.firstElementChild = sheetDlg; } }) };

    helper.enterSplitMapSurface(view, 'food', 'pl-2');
    assert.equal(view._mobileMapSheetSurface, 'food');
    assert.equal(sheetDlg.open, true);
    sheetDlg.emit('click', { target: sheetStage });
    assert.equal(sheetDlg.open, true);
    sheetDlg.emit('click', { target: sheetDlg });
    assert.equal(view._mobileMapSheetSurface, null);

    helper.openMobileMapSheet(view, 'days', 'pl-1');
    sheetDlg.emit('cancel', { preventDefault() {} });
    assert.equal(view._mobileMapSheetSurface, null);

    helper.openMobileMapSheet(view, 'hotels', 'ht-1');
    assert.equal(view._mobileMapSheetSurface, 'hotels');
    view._activeBoundsBySurface = undefined; delete view._hotelCache.setActiveBounds;
    helper.handleAreaPillSelection(view, 'hotels', 'bund');
    helper.exitSplitMapSurface(view, 'hotels');
    assert.equal(view._mobileMapSheetSurface, null);

    const savedPlan = view._plan;
    view._plan = null;
    helper.openMobileMapSheet(view, 'map');
    helper.closeMobileMapSheet(view);
    view._plan = savedPlan;
});

test('renderers cover List Mode, Split Map Mode, Rich TripPlaceCard, and Map panToCoords/price-pill branches', async () => {
    const placeCard = await loadSrc('src/common/ui/trip-place-card.ts');
    const daysRen = await loadSrc('src/features/itinerary/ui/renderers/itinerary-days.renderer.ts');
    const mapTabRen = await loadSrc('src/features/itinerary/ui/renderers/itinerary-map-tab.renderer.ts');
    const pickerRen = await loadSrc('src/features/itinerary/ui/renderers/place-category-picker.renderer.ts');
    const hotelListRen = await loadSrc('src/features/hotel/ui/hotel-list.renderer.ts');
    const hotelMapMod = await loadSrc('src/features/hotel/ui/hotel-map.base.ts');
    const tripMapMod = await loadSrc('src/features/map/ui/trip-map.element.ts');

    const richCard = placeCard.renderTripPlaceCard({
        id: 'p1', kind: 'food', category: 'food', layout: 'rich', surface: 'food',
        place: { name: 'Pho', area: 'Q1', destination: 'HCMC' }, isSelected: true, isFocused: false,
        coverUrl: 'https://upload.wikimedia.org/p.jpg', categoryBadgeLabel: 'Specialty',
        ratingText: '4.8', ratingScale: '10', highlightText: 'Great broth', priceNote: '60k', actions: { variant: 'compact' }
    });
    assert.ok(richCard.includes('layout="rich"') && richCard.includes('Great broth') && richCard.includes('/10'));

    const plan = {
        id: 'p', request: { origin: 'HCM', destination: 'Shanghai', departDate: '2027-01-03', returnDate: '2027-01-04', days: 2, adults: 2, children: 0 },
        budget: { totalVnd: 1000000, perPersonVnd: 500000, currency: 'VND' }, flights: [], returnFlights: [],
        hotels: [{ id: 'h1', name: 'H1', stars: '4★', area: 'Bund', rating: '9.0/10', estimatedNightlyVnd: 1000000, totalEstimatedVnd: 1000000, selected: true, lat: 31.23, lng: 121.47 }],
        places: [
            { id: 'f1', name: 'F1', category: 'food', area: 'Bund', lat: 31.23, lng: 121.47, priceVnd: 100000, priceNote: '100k', rating: 4.6, highlight: 'Good', selected: true, day: 1, days: [1] },
            { id: 'pl1', name: 'P1', category: 'play', area: 'Pudong', lat: 31.24, lng: 121.5, priceVnd: 0, priceNote: '', rating: 3.5, highlight: 'Park', selected: false, day: 1, days: [] }
        ],
        itinerary: [{ day: 1, date: '2027-01-03', title: 'Day 1', blocks: [{ time: '09:00', place: 'F1', placeId: 'f1', category: 'food', lat: 31.23, lng: 121.47, estimatedCostVnd: 100000 }] }],
        checklist: [], sources: []
    };
    assert.ok(hotelListRen.renderHotelsSection(plan, { star: 'all', quick: 'all', sort: 'recommended' }, { shouldShowHotelMap: false, activeArea: 'bund' }).includes('tp-list-desktop-grid'));
    assert.ok(hotelListRen.renderHotelsSection(plan, { star: 'all', quick: 'all', sort: 'recommended' }, { shouldShowHotelMap: true, isSplitCollapsed: true }).includes('is-list-collapsed'));
    assert.ok(hotelListRen.renderHotelsSection(plan, { star: 'all', quick: 'all', sort: 'recommended', budgetPreset: 'under1', minRating: '8.5', bedType: 'double' }, { shouldShowHotelMap: true }).includes('tp-hotel-split-filter-pop'));
    assert.ok(hotelListRen.renderHotelsSection(plan, { star: 'all', quick: 'all', sort: 'priceAsc', query: '' }, { shouldShowHotelMap: true, isHotelsLoading: true }).includes('disabled'));
    assert.ok(hotelListRen.renderHotelsSection(plan, { star: 'all', quick: 'all', sort: 'ratingDesc', budgetPreset: 'all', minRating: '8.0', bedType: 'king_twin' }, { shouldShowHotelMap: true }).includes('selected'));
    assert.ok(hotelListRen.renderHotelsSection(plan, { star: 'all', quick: 'all', sort: 'ratingDesc', budgetPreset: 'all', minRating: '9.0', bedType: 'twin' }, { shouldShowHotelMap: true }).includes('selected'));
    const sectionsRen = await loadSrc('src/features/itinerary/ui/renderers/itinerary-sections.renderer.ts');
    assert.ok(sectionsRen.renderBudgetFullscreenDialog(true, plan, [], 'group', 'left').includes('is-side-left') && sectionsRen.renderBudgetFullscreenDialog(true, plan, [], 'group', 'right').includes('is-side-right'));
    assert.ok(daysRen.renderDaysTab(plan, 0, null, { mobilePane: 'schedule' }).includes('is-tl-schedule') && daysRen.renderDaysTab(plan, 0, null, { mobilePane: 'map' }).includes('is-tl-map'));
    assert.ok(!daysRen.renderDaysTab(plan, 0, null, { mobilePane: 'map' }).includes('data-toggle-split-collapse'));
    assert.ok(mapTabRen.renderMapPlannerTab(plan, plan.places, [], { activeDay: 0, activeCategory: 'all', isSplitMap: false }).includes('is-list-single-col'));
    assert.ok(mapTabRen.renderMapPlannerTab(plan, plan.places, [], { activeDay: 0, activeCategory: 'all', isSplitMap: true, isSplitCollapsed: true }).includes('is-list-collapsed'));
    assert.ok(pickerRen.renderPlaceCategoryPickerTab(plan, plan.places, 'food', { subFilter: 'all', isSplitMap: true, isSplitCollapsed: true, priceMode: 'perPerson', minRating: 4.5 }).includes('is-split-map'));
    assert.ok(pickerRen.renderPlaceCategoryPickerTab(plan, plan.places, 'play', { subFilter: 'all', isSplitMap: false, minRating: 4.0 }).includes('tp-list-desktop-grid'));

    let hRendered = 0;
    const hInst = Object.create(hotelMapMod.HotelMapBase.prototype);
    hInst._zoom = 12; hInst.renderView = () => { hRendered++; };
    hInst.panToCoords(31.23, 121.47); hInst.panToCoords(NaN, 121.47);
    assert.equal(hRendered, 1);
    const tInst = Object.create(tripMapMod.TripMapElement.prototype);
    Object.assign(tInst, { _zoom: 12, _width: 500, _height: 500, _centerLat: 31.23, _centerLng: 121.47, _offlineState: { isCacheChecked: true, cachedRange: { minZoom: 10, maxZoom: 16 }, isDownloading: false }, _data: { places: plan.places, routes: [], activeDay: 0, pinMode: 'price', priceMultiplier: 2, destinationCity: 'Shanghai' }, renderView() {} });
    tInst.panToCoords(31.23, 121.47); tInst.panToCoords(NaN, 0);
    assert.ok(tInst.buildMarkup().includes('is-price-pill'));
});
