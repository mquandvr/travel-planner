'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const load = rel => loadTsModule(path.join(ROOT, rel));

const GLOBAL_KEYS = ['window', 'document', 'requestAnimationFrame', 'CustomEvent', 'navigator', 'Element'];
const origGlobals = Object.fromEntries(GLOBAL_KEYS.map(k => [k, globalThis[k]]));

let bindTimelineMod;

test.before(async () => {
    bindTimelineMod = await load('src/features/itinerary/ui/bindings/bind-timeline.ts');
});

test.afterEach(() => {
    for (const k of GLOBAL_KEYS) {
        if (k === 'navigator') {
            if (origGlobals[k] === undefined) delete globalThis.navigator;
            else Object.defineProperty(globalThis, 'navigator', { value: origGlobals[k], configurable: true, writable: true });
        } else if (origGlobals[k] === undefined) delete globalThis[k];
        else globalThis[k] = origGlobals[k];
    }
});

function mkEl(extra = {}) {
    const ls = new Map();
    const classes = new Set(extra.classes || []);
    return {
        dataset: { ...(extra.dataset || {}) }, value: extra.value ?? '', checked: Boolean(extra.checked),
        offsetParent: extra.offsetParent ?? null, attrs: {}, scrolled: false,
        addEventListener(type, fn, opts) {
            if (!ls.has(type)) ls.set(type, new Set());
            ls.get(type).add(fn);
            if (opts?.signal) opts.signal.addEventListener('abort', () => ls.get(type)?.delete(fn), { once: true });
        },
        fire(type, ev = {}) {
            for (const fn of Array.from(ls.get(type) || [])) fn({ target: this, stopPropagation() {}, preventDefault() {}, ...ev });
        },
        classList: {
            add: (...c) => c.forEach(x => classes.add(x)),
            remove: (...c) => c.forEach(x => classes.delete(x)),
            toggle: (c, f) => (f ? classes.add(c) : classes.delete(c)),
            contains: c => classes.has(c)
        },
        setAttribute(k, v) { this.attrs[k] = v; },
        scrollIntoView() { this.scrolled = true; },
        ...extra
    };
}

test('BindTimelineMethods clears _timelineMapView on day filter, respects user control on mobile pane switch, and handles place actions', () => {
    const rafQueue = [];
    globalThis.requestAnimationFrame = fn => { rafQueue.push(fn); return rafQueue.length; };
    globalThis.window = { innerWidth: 1280, matchMedia: () => ({ matches: true }) };
    globalThis.document = { getElementById: () => null };
    globalThis.CustomEvent = class { constructor(type, init) { this.type = type; this.detail = init?.detail; } };
    globalThis.Element = class {};
    Object.defineProperty(globalThis, 'navigator', { value: { onLine: false }, configurable: true, writable: true });

    const plan = {
        id: 'trip-east-cn',
        request: { origin: 'Hà Nội', destination: 'Thượng Hải', days: 5, adults: 2, children: 0 },
        hotels: [
            { id: 'ht-1', name: 'West Lake Hotel', selected: true },
            { id: 'ht-custom-p1', name: 'Custom Hotel', selected: false }
        ],
        places: [
            { id: 'p1', name: 'West Lake', category: 'play', lat: 30.25, lng: 120.15, selected: true, day: 4, days: [4] },
            { id: 'p2', name: 'Nanjing Noodle', category: 'food', lat: 31.23, lng: 121.47, selected: true, day: 5, days: [5] }
        ],
        itinerary: [],
        dayRoutePrefs: { 4: { startPlaceId: 'p1', returnToHotel: false }, 5: { startPlaceId: 'p2', returnToHotel: true } }
    };

    const ac = new AbortController();
    const dayBtn = mkEl({ dataset: { dayFilter: '5' } });
    const dayBtnEmpty = mkEl({ dataset: {} });
    const paneMapBtn = mkEl({ dataset: { tlPane: 'map' } });
    const paneSchedBtn = mkEl({ dataset: { tlPane: 'schedule' } });
    const focusBtn = mkEl({ dataset: { tlFocusId: 'p1' } });
    const focusBtnEmpty = mkEl({ dataset: {} });
    const liP1 = mkEl({ dataset: { tlPlaceId: 'p1' } });
    const switcher = mkEl({ offsetParent: {} });
    const pair = mkEl();
    const invalidateOpts = [], focusedOnMap = [];
    const tlMap = mkEl({ invalidateSize(opts) { invalidateOpts.push(opts); }, focusPlace(id) { focusedOnMap.push(id); } });
    const mapDayBtn = mkEl({ dataset: { mapDay: '4' } });
    const mapDayBtnEmpty = mkEl({ dataset: {} });
    const searchInput = mkEl({ value: 'noodle' });
    const searchSubmit = mkEl();
    const foodPriceSel = mkEl({ value: 'mid' });
    const ratingSel = mkEl({ value: '4.5' });
    const openAddBtn = mkEl();
    const editBtn = mkEl({ dataset: { placeEdit: 'p1' } });
    const editBtnEmpty = mkEl({ dataset: {} });
    const startSel = mkEl({ value: 'p2' });
    const retHotelChk = mkEl({ checked: true });
    const rmBtn = mkEl({ dataset: { placeRemove: 'p1' } });
    const rmBtnEmpty = mkEl({ dataset: {} });

    const root = {
        querySelector: sel => {
            if (sel === '#el-timeline-map') return tlMap;
            if (sel === '.tp-tl-mobile-switcher') return switcher;
            if (sel === '.tp-tl-main-pair') return pair;
            if (sel.includes('tp-place-search')) return searchInput;
            if (sel === '[data-place-search-submit]') return searchSubmit;
            if (sel === '[data-food-price-select]') return foodPriceSel;
            if (sel === '[data-place-rating-select]') return ratingSel;
            if (sel.includes('btn-open-add-place')) return openAddBtn;
            if (sel === '#tp-day-start-select') return startSel;
            if (sel === '#tp-day-return-hotel') return retHotelChk;
            return null;
        },
        querySelectorAll: sel => {
            if (sel === '[data-day-filter]') return [dayBtn, dayBtnEmpty];
            if (sel === '[data-tl-pane]') return [paneMapBtn, paneSchedBtn];
            if (sel === '[data-tl-focus-id]') return [focusBtn, focusBtnEmpty];
            if (sel === '[data-tl-place-id]') return [liP1];
            if (sel === '[data-map-day]') return [mapDayBtn, mapDayBtnEmpty];
            if (sel === '[data-place-edit]') return [editBtn, editBtnEmpty];
            if (sel === '[data-place-remove]') return [rmBtn, rmBtnEmpty];
            return [];
        }
    };

    const view = {
        _plan: plan, _activeTab: 'days', _activeDay: 4, _mapDay: 4, _tlMobilePane: 'schedule',
        _tlFocusedPlaceId: 'p1', _focusedPlaceId: 'p1', _splitMapOpen: { days: false }, _splitListCollapsed: {},
        _timelineMapView: { contextKey: 'trip-east-cn|4|hz|order', lat: 30.7, lng: 120.7, zoom: 12, isUserControlled: true },
        _tripMapView: { destinationKey: 'shanghai', lat: 31.2, lng: 121.4, zoom: 13 },
        _hotelDestKey: 'shanghai', _collapsedFilterTabs: new Set(),
        _hotelCache: { resetForDestination() {} },
        getBindRoot: () => root, getBindSignal: () => ac.signal, getPlaces: () => plan.places,
        resolveDestinationCoords: () => ({ key: 'shanghai', city: 'Thượng Hải', lat: 31.23, lng: 121.47 }),
        querySelector: sel => root.querySelector(sel),
        renderView() {}, syncMapElement() {},
        syncPlacesAndItinerary(nextPlaces, nextPrefs, nextHotels) {
            plan.places = nextPlaces;
            if (nextPrefs) plan.dayRoutePrefs = nextPrefs;
            if (nextHotels) plan.hotels = nextHotels;
        },
        enrichPlaceAddress: async () => {}
    };

    bindTimelineMod.BindTimelineMethods.prototype.bindTimeline.call(view);
    bindTimelineMod.BindTimelineMethods.prototype.bindPlaceSearchAndActions.call(view);

    // Clicking [data-day-filter] clears _timelineMapView & _tlFocusedPlaceId
    dayBtn.fire('click');
    assert.equal(view._activeDay, 5);
    assert.equal(view._tlFocusedPlaceId, null);
    assert.equal(view._timelineMapView, null);
    dayBtnEmpty.fire('click');
    assert.equal(view._activeDay, 0);

    // Mobile pane switching respects _timelineMapView.isUserControlled
    view._timelineMapView = { contextKey: 'k', lat: 30.5, lng: 120.5, zoom: 12, isUserControlled: true };
    paneMapBtn.fire('click');
    rafQueue.splice(0).forEach(fn => fn());
    assert.equal(invalidateOpts.at(-1).fitBounds, false);
    paneMapBtn.fire('click');
    paneSchedBtn.fire('click');
    assert.equal(view._tlMobilePane, 'schedule');
    view._timelineMapView = null; view._tlFocusedPlaceId = null;
    paneMapBtn.fire('click');
    rafQueue.splice(0).forEach(fn => fn());
    assert.equal(invalidateOpts.at(-1).fitBounds, true);
    paneSchedBtn.fire('click');

    // Focus place: split closed -> enterSplitMapSurface; split open -> focusTimelinePlace + mobile scroll
    focusBtnEmpty.fire('click');
    focusBtn.fire('click');
    rafQueue.splice(0).forEach(fn => fn());
    assert.equal(view._splitMapOpen.days, true);
    view._tlMobilePane = 'schedule';
    focusBtn.fire('click');
    assert.ok(focusedOnMap.includes('p1'));
    assert.equal(pair.scrolled, true);
    globalThis.window = { innerWidth: 1280, matchMedia: () => ({ matches: false }) };
    view._tlMobilePane = 'schedule';
    focusBtn.fire('click');

    // Map tp:place-focus event (select & deselect)
    tlMap.fire('tp:place-focus', { detail: 'p1' });
    assert.equal(liP1.classList.contains('is-map-focused'), true);
    tlMap.fire('tp:place-focus', { detail: null });
    assert.equal(view._tlFocusedPlaceId, null);
    assert.equal(liP1.classList.contains('is-map-focused'), false);

    // Place search, filters, edit, route prefs & remove
    mapDayBtn.fire('click'); assert.equal(view._tripMapView, null);
    mapDayBtnEmpty.fire('click'); assert.equal(view._mapDay, 0);
    searchInput.fire('input'); assert.equal(view._placeSearch, 'noodle');
    searchInput.fire('keydown', { key: 'a' });
    searchInput.fire('keydown', { key: 'Enter' });
    searchSubmit.fire('click');
    foodPriceSel.fire('change'); foodPriceSel.value = ''; foodPriceSel.fire('change');
    ratingSel.fire('change'); ratingSel.value = ''; ratingSel.fire('change');
    openAddBtn.fire('click'); assert.equal(view._isAddPlaceOpen, true);
    editBtnEmpty.fire('click');
    editBtn.fire('click'); assert.equal(view._editingPlaceId, 'p1');

    // Route prefs early return (_mapDay === 0) & active day update
    startSel.fire('change'); retHotelChk.fire('change');
    view._mapDay = 4;
    startSel.fire('change'); assert.equal(plan.dayRoutePrefs[4].startPlaceId, 'p2');
    startSel.value = ''; startSel.fire('change');
    retHotelChk.fire('change'); assert.equal(plan.dayRoutePrefs[4].returnToHotel, true);
    plan.dayRoutePrefs = undefined;
    startSel.value = 'p1'; startSel.fire('change');
    plan.dayRoutePrefs = undefined;
    retHotelChk.fire('change');

    // Place removal: empty id, missing plan, and full removal syncing custom hotel + dayRoutePrefs
    rmBtnEmpty.fire('click');
    view._focusedPlaceId = 'p1'; view._tlFocusedPlaceId = 'p1';
    plan.dayRoutePrefs = { 4: { startPlaceId: 'p1' }, 5: { startPlaceId: 'p2' } };
    rmBtn.fire('click');
    assert.equal(plan.places.some(p => p.id === 'p1'), false);
    assert.equal(plan.hotels.some(h => h.id === 'ht-custom-p1'), false);
    assert.equal(plan.dayRoutePrefs[4].startPlaceId, undefined);
    assert.equal(view._focusedPlaceId, null);
    assert.equal(view._tlFocusedPlaceId, null);
    view._hotelDestKey = '';
    plan.hotels.push({ id: 'ht-custom-p2', name: 'Custom 2', selected: false });
    plan.dayRoutePrefs = undefined;
    rmBtn.dataset.placeRemove = 'p2';
    rmBtn.fire('click');
    view._plan = null;
    rmBtn.fire('click');
    ac.abort();
});
