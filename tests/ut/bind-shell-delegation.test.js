'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');
const { StubNode, DOM_CTORS, installDomCtors, captureGlobals, restoreGlobals } = require('../helpers/dom-stub.cjs');

const ROOT = path.resolve(__dirname, '../..');
const load = rel => loadTsModule(path.join(ROOT, rel));

const GLOBAL_KEYS = ['document', 'window', 'navigator', 'localStorage', 'CustomEvent', 'requestAnimationFrame', ...DOM_CTORS];
const origGlobals = captureGlobals(GLOBAL_KEYS);

let shellMod;

test.before(async () => {
    shellMod = await load('src/features/itinerary/ui/bindings/bind-shell-delegation.helper.ts');
});

test.afterEach(() => {
    restoreGlobals(origGlobals);
});

function setupEnv() {
    const store = new Map();
    globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
    globalThis.document = {
        documentElement: new StubNode('HTML', { dataset: { platform: 'desktop' } }),
        querySelector: () => null, addEventListener() {}, removeEventListener() {},
        createElement: () => ({ content: { childNodes: [] }, set innerHTML(_v) {} })
    };
    globalThis.window = { innerWidth: 1280, matchMedia: () => ({ matches: false }) };
    globalThis.requestAnimationFrame = fn => { fn(); return 1; };
    installDomCtors();
}

function createViewFixture() {
    const mapMutations = [];
    const mapSpy = {
        panToCoords: (...a) => mapMutations.push(['panToCoords', a]),
        setView: (...a) => mapMutations.push(['setView', a]),
        focusPlace: (...a) => mapMutations.push(['focusPlace', a]),
        focusHotel: (...a) => mapMutations.push(['focusHotel', a]),
        invalidateSize: (...a) => mapMutations.push(['invalidateSize', a]),
        computeFitBounds: (...a) => mapMutations.push(['computeFitBounds', a]),
        resetViewportControl: () => mapMutations.push(['resetViewportControl'])
    };
    const mkCol = cls => {
        const listWrap = new StubNode('DIV');
        const detailHost = new StubNode('DIV', { hidden: true });
        const col = new StubNode('DIV', { scrollTop: 210, q: { '.tp-list-items-wrap': listWrap, '.tp-inline-detail-host': detailHost } });
        const pane = new StubNode('DIV', { dataset: { keepAliveTab: cls === 'days' ? 'days' : 'food' }, q: { '.tp-tl-scroll-col': col, '.tp-split-list-col': col } });
        return { pane, col, listWrap, detailHost };
    };
    const daysDom = mkCol('days');
    const foodDom = mkCol('food');
    const plan = {
        id: 'trip-1',
        request: { origin: 'HCM', destination: 'Shanghai', departDate: '2027-02-01', returnDate: '2027-02-03', days: 3, adults: 2, children: 0 },
        flights: [], returnFlights: [],
        hotels: [
            { id: 'h1', name: 'Bund Hotel', area: 'Bund', stars: '4★', rating: '9.0/10', estimatedNightlyVnd: 1000000, totalEstimatedVnd: 2000000, lat: 31.23, lng: 121.49, selected: false },
            { id: 'h2', name: 'Pudong Inn', area: 'Pudong', stars: '4★', rating: '8.8/10', estimatedNightlyVnd: 900000, totalEstimatedVnd: 1800000, lat: 31.24, lng: 121.5, selected: true }
        ],
        places: [
            { id: 'p1', name: 'Noodle House', category: 'food', area: 'Bund', lat: 31.23, lng: 121.48, priceVnd: 100000, selected: false, day: 1, days: [] },
            { id: 'p2', name: 'Yu Garden', category: 'play', area: 'Huangpu', lat: 31.227, lng: 121.492, priceVnd: 150000, selected: true, day: 1, days: [1] }
        ],
        itinerary: [{
            day: 1, date: '2027-02-01', title: 'Day 1',
            blocks: [
                { time: '09:00', place: 'Yu Garden', placeId: 'p2', category: 'play', lat: 31.227, lng: 121.492 },
                { time: '12:00', place: 'Lunch Spot', category: 'food', lat: 31.23, lng: 121.48 }
            ]
        }]
    };
    const calls = { render: [], switchTab: [], notebook: [], weather: 0, saved: 0, toolActions: [], persisted: 0, synced: 0, inv: 0, syncHotel: 0, syncMap: 0 };
    const view = Object.assign(new StubNode('PAGE-PLANNER'), {
        _plan: plan, _routes: [], _priceMode: 'group', _activeTab: 'days',
        _splitMapOpen: { hotels: false, food: true, play: false, map: true, days: true },
        _splitListCollapsed: { hotels: false, food: false, play: false, map: false, days: false },
        _activeAreaBySurface: { hotels: '', food: '', play: '', map: '', days: '' },
        _activeBoundsBySurface: { hotels: null, food: null, play: null, map: null, days: null },
        _savedListScrollTop: {}, _inlineDetailTarget: null, _inlineDetailAbort: null, _detailDrawerTarget: null,
        _isBudgetRailCollapsed: true, _isBudgetDialogOpen: false, _isWeatherDialogOpen: false,
        _isMobileMapMode: false, _tlBudgetSide: 'right', _placeMinRating: 0, _hotelPage: 1,
        _hotelFilter: { star: 'all', sort: 'recommended', quick: 'all', minRating: 'all' },
        _activePhotoByHotel: {}, _collapsedFilterTabs: new Set(), _hotelCache: { syncFromPlanHotels() {}, setActiveBounds() {} },
        getPlaces: () => plan.places,
        persistPlan: () => { calls.persisted++; },
        recalcFlightHotelBudget: p => p,
        syncPlacesAndItinerary: next => { plan.places = next; calls.synced++; },
        renderView: (...a) => { calls.render.push(a); },
        switchTab: (...a) => { calls.switchTab.push(a); },
        openNotebookModal: s => { calls.notebook.push(s); },
        refreshWeather: () => { calls.weather++; },
        saveCurrentPlan: () => { calls.saved++; },
        runTripToolAction: a => { calls.toolActions.push(a); },
        syncHotelMapElement: () => { calls.syncHotel++; },
        syncMapElement: () => { calls.syncMap++; },
        invalidateVisibleMaps: () => { calls.inv++; },
        querySelector: sel => {
            if (sel.includes('"days"')) return daysDom.pane;
            if (sel.includes('"food"')) return foodDom.pane;
            if (sel === '#el-timeline-map' || sel === '#el-trip-map' || sel === '#el-hotel-map') return mapSpy;
            return null;
        }
    });
    return { view, calls, mapMutations, daysDom, foodDom };
}

test('bindShellDelegationForView covers Mode 1 in-place detail (0 map calls), Mode 2 drawer/sheet, and all delegation clicks', () => {
    setupEnv();
    const { view, calls, mapMutations, daysDom, foodDom } = createViewFixture();
    const ac = new AbortController();
    shellMod.bindShellDelegationForView(view, ac.signal);

    // Mode 1 Desktop Split Map: timeline POI & Food POI open In-Place Detail with 0 map camera calls
    const tlTrigger = new StubNode('DIV', { dataset: { openDetailTlDay: '1', openDetailTlIdx: '0' }, closest: { '.tp-keep-alive-pane': daysDom.pane } });
    const tlClick = new StubNode('STRONG', { closest: { '[data-open-detail-tl-day]': tlTrigger } });
    view.fire('click', { target: tlClick });
    assert.equal(daysDom.listWrap.hidden, true);
    assert.equal(daysDom.detailHost.hidden, false);
    assert.equal(mapMutations.length, 0);

    // Routine block does NOT open detail or move map
    view.fire('click', { target: new StubNode('DIV', { dataset: { tlRoutineBlock: '1' } }) });
    view.fire('click', { target: new StubNode('BUTTON', { closest: { '[data-open-detail-tl-day]': tlTrigger, 'a, button, summary, details, trip-place-actions': new StubNode('BUTTON') } }) });
    view.fire('click', { target: new StubNode('SPAN', { closest: { '[data-open-detail-tl-day]': new StubNode('DIV', { dataset: {} }) } }) });
    view.fire('click', { target: new StubNode('SPAN', { closest: { '[data-open-detail-tl-day]': new StubNode('DIV', { dataset: { openDetailTlDay: '1' } }) } }) });
    assert.equal(mapMutations.length, 0);

    view._activeTab = 'food';
    const foodBtn = new StubNode('BUTTON', { dataset: { openDetailPlace: 'p1', detailSurface: 'food' }, closest: { '.tp-keep-alive-pane': foodDom.pane } });
    view.fire('click', { target: new StubNode('SPAN', { closest: { '[data-open-detail-place]': foodBtn } }) });
    assert.equal(foodDom.listWrap.hidden, true);
    assert.equal(mapMutations.length, 0);

    // List Mode (split closed) opens Detail Drawer instead
    view._splitMapOpen.food = false;
    view._splitMapOpen.days = false;
    view.fire('click', { target: new StubNode('SPAN', { closest: { '[data-open-detail-place]': foodBtn } }) });
    assert.equal(view._detailDrawerTarget.id, 'p1');
    view._activeTab = 'play';
    view.fire('click', { target: new StubNode('SPAN', { closest: { '[data-open-detail-place]': new StubNode('BUTTON', { dataset: { openDetailPlace: 'p2' } }) } }) });
    view._activeTab = 'map';
    view.fire('click', { target: new StubNode('SPAN', { closest: { '[data-open-detail-place]': new StubNode('BUTTON', { dataset: { openDetailPlace: 'p2' } }) } }) });
    view.fire('click', { target: new StubNode('SPAN', { closest: { '[data-open-detail-place]': new StubNode('BUTTON') } }) });
    view.fire('click', { target: tlClick });
    assert.equal(view._detailDrawerTarget.kind, 'timeline-block');

    // Custom events: tp:fs-apply, tp:drawer-close, tp:drawer-view-map, tp:mob-sheet-open-detail
    const fsPane = new StubNode('DIV', { dataset: { keepAliveTab: 'food' } });
    view.fire('tp:fs-apply', { target: new StubNode('BUTTON', { closest: { '.tp-keep-alive-pane': fsPane } }) });
    view.fire('tp:fs-apply', { target: null });
    view.fire('tp:drawer-close');
    assert.equal(view._detailDrawerTarget, null);
    view.fire('tp:drawer-view-map', { detail: { locateId: 'p2', surface: 'days' } });
    assert.ok(mapMutations.some(m => m[0] === 'focusPlace' && m[1][0] === 'p2'));
    view.fire('tp:drawer-view-map', { detail: {} });

    view._activeTab = 'days';
    view.fire('tp:mob-sheet-open-detail', { detail: '' });
    view.fire('tp:mob-sheet-open-detail', { detail: 'p2' });
    assert.equal(view._detailDrawerTarget.kind, 'timeline-block');
    view.fire('tp:mob-sheet-open-detail', { detail: 'tl-blk-1-1' });
    assert.equal(view._detailDrawerTarget.blockIdx, 1);
    view.fire('tp:mob-sheet-open-detail', { detail: 'unknown-id' });
    assert.equal(view._detailDrawerTarget.surface, 'map');
    view._activeTab = 'food';
    view.fire('tp:mob-sheet-open-detail', { detail: 'p1' });
    assert.equal(view._detailDrawerTarget.surface, 'food');
    view._activeTab = 'days';
    const savedItin = view._plan.itinerary;
    view._plan.itinerary = [{ day: 1, blocks: undefined }];
    view.fire('tp:mob-sheet-open-detail', { detail: 'p9' });
    view._plan.itinerary = undefined;
    view.fire('tp:mob-sheet-open-detail', { detail: 'p9' });
    view._plan.itinerary = savedItin;

    const clickMatch = (sel, el = new StubNode('BUTTON')) => view.fire('click', { target: new StubNode('SPAN', { closest: { [sel]: el } }) });
    view.fire('click', { target: null });
    clickMatch('[data-card-photo-prev], [data-card-photo-next]', new StubNode('BUTTON'));
    clickMatch('[data-enter-split-map]', new StubNode('BUTTON', { dataset: { enterSplitMap: 'food' } }));
    clickMatch('[data-enter-split-map]', new StubNode('BUTTON'));
    clickMatch('[data-exit-split-map]', new StubNode('BUTTON', { dataset: { exitSplitMap: 'food' } }));
    clickMatch('[data-exit-split-map]', new StubNode('BUTTON'));
    clickMatch('[data-toggle-split-collapse]', new StubNode('BUTTON', { dataset: { toggleSplitCollapse: 'food' } }));
    clickMatch('[data-toggle-split-collapse]', new StubNode('BUTTON'));
    clickMatch('[data-map-area-pill]', new StubNode('BUTTON', { dataset: { mapAreaPill: 'bund', areaSurface: 'food', areaLat: '31.23', areaLng: '121.48' } }));
    clickMatch('[data-map-area-pill]', new StubNode('BUTTON', { dataset: { mapAreaPill: '' } }));
    clickMatch('[data-place-rating]', new StubNode('BUTTON', { dataset: { placeRating: '4.5' } }));
    clickMatch('[data-place-rating]', new StubNode('BUTTON', { dataset: { placeRating: '4.5' } }));
    clickMatch('[data-place-rating]', new StubNode('BUTTON'));
    clickMatch('[data-hotel-rating-chip]', new StubNode('BUTTON', { dataset: { hotelRatingChip: '8.5' } }));
    clickMatch('[data-hotel-rating-chip]', new StubNode('BUTTON', { dataset: { hotelRatingChip: '8.5' } }));
    clickMatch('[data-hotel-rating-chip]', new StubNode('BUTTON'));
    clickMatch('[data-drawer-primary-cta]', new StubNode('BUTTON', { dataset: { selectHotelId: 'h1' } }));
    clickMatch('[data-drawer-primary-cta]', new StubNode('BUTTON', { dataset: { selectHotelId: 'h1' } }));
    assert.equal(calls.persisted, 2);
    clickMatch('[data-drawer-primary-cta]', new StubNode('BUTTON', { dataset: { placePick: 'p1' } }));
    clickMatch('[data-drawer-primary-cta]', new StubNode('BUTTON', { dataset: { placePick: 'p1' } }));
    view._plan.places[0].days = [2]; view._plan.places[0].day = 0; view._plan.request.days = 0;
    clickMatch('[data-drawer-primary-cta]', new StubNode('BUTTON', { dataset: { placePick: 'p1' } }));
    view._plan.places[0].day = 0; view._plan.places[0].days = undefined; view._plan.places[0].selected = false;
    clickMatch('[data-drawer-primary-cta]', new StubNode('BUTTON', { dataset: { placePick: 'p1' } }));
    view._plan.places[0].day = 0;
    clickMatch('[data-drawer-primary-cta]', new StubNode('BUTTON', { dataset: { placePick: 'p1' } }));
    clickMatch('[data-drawer-primary-cta]', new StubNode('BUTTON', { dataset: { placePick: 'missing' } }));
    clickMatch('[data-drawer-primary-cta]', new StubNode('BUTTON'));
    assert.equal(calls.synced, 5);
    clickMatch('[data-expand-filters]', new StubNode('BUTTON', { dataset: { expandFilters: 'food' } }));
    clickMatch('[data-expand-filters]', new StubNode('BUTTON', { dataset: {} }));
    clickMatch('button[data-tab]', new StubNode('BUTTON', { dataset: { tab: 'play' } }));
    clickMatch('button[data-tab]', new StubNode('BUTTON', { dataset: { tab: 'days' } }));
    clickMatch('button[data-open-timeline]');
    assert.equal(view.dispatched.at(-1).type, 'tp:open-timeline-view');
    clickMatch('button[data-next-tab]', new StubNode('BUTTON', { dataset: { nextTab: 'map' } }));
    clickMatch('button[data-next-tab]', new StubNode('BUTTON'));
    clickMatch('button[data-price-mode]', new StubNode('BUTTON', { dataset: { priceMode: 'perPerson' } }));
    clickMatch('button[data-price-mode]', new StubNode('BUTTON', { dataset: { priceMode: 'perPerson' } }));
    clickMatch('button[data-open-notebook]', new StubNode('BUTTON', { dataset: { openNotebook: 'food' } }));
    clickMatch('button[data-open-notebook]', new StubNode('BUTTON', { dataset: {} }));
    clickMatch('#btn-mobile-map-fab');
    clickMatch('#btn-mobile-map-fab');
    clickMatch('#btn-toggle-budget-rail');
    clickMatch('#btn-toggle-budget-rail');
    clickMatch('#btn-close-budget-rail');
    clickMatch('#btn-swap-budget-side');
    clickMatch('#btn-swap-budget-side');
    clickMatch('[data-open-weather-fs], .tp-wx-inline-trigger');
    clickMatch('.tp-wx-inline-refresh, #btn-refresh-weather');
    clickMatch('#btn-res-save');
    clickMatch('[data-res-action]', new StubNode('BUTTON', { dataset: { resAction: 'md' } }));
    clickMatch('[data-res-action]', new StubNode('BUTTON', { dataset: { resAction: 'unknown' } }));
    assert.equal(calls.weather, 1); assert.equal(calls.saved, 1); assert.deepEqual(calls.toolActions, ['trip-copy-md']);
    ac.abort();
});

test('bindInlineTripControlsForView covers form submit and city swap with & without missing inputs', () => {
    setupEnv();
    const ac = new AbortController();
    const form = new StubNode('FORM');
    const iataA = new StubNode('SPAN');
    const boxA = new StubNode('DIV', { q: { '[data-city-iata]': iataA } });
    const origEl = new StubNode('INPUT', { value: 'Hà Nội', closest: { '[data-city-combo]': boxA } });
    const iataB = new StubNode('SPAN');
    const destEl = new StubNode('INPUT', { value: 'UnknownTown', closest: { '[data-city-combo]': new StubNode('DIV', { q: { '[data-city-iata]': iataB } }) } });
    const swapBtn = new StubNode('BUTTON');
    const dd = new StubNode('DIV');
    let calBound = 0;
    const view = Object.assign(new StubNode('PAGE-PLANNER'), {
        _isEditingTripBar: true, applyInlineTripEdit: () => true, bindInlineCalendarEvents: () => { calBound++; },
        querySelector: sel => {
            if (sel === '#tp-inline-trip-form') return form;
            if (sel === '#btn-inline-swap-city') return swapBtn;
            if (sel === '#tp-inline-origin') return origEl;
            if (sel === '#tp-inline-dest') return destEl;
            return null;
        },
        querySelectorAll: sel => (sel === '.tp-city-dropdown' ? [dd] : [])
    });
    shellMod.bindInlineTripControlsForView(view, ac.signal);
    form.fire('submit');
    assert.equal(view._isEditingTripBar, false); assert.equal(calBound, 1);
    swapBtn.fire('click');
    assert.equal(origEl.value, 'UnknownTown'); assert.equal(destEl.value, 'Hà Nội');
    assert.equal(dd.hidden, true); assert.equal(iataA.hidden, true);

    view._isEditingTripBar = true; view.applyInlineTripEdit = () => false;
    form.fire('submit');
    assert.equal(view._isEditingTripBar, true);
    const viewNoInputs = Object.assign(new StubNode('PAGE-PLANNER'), {
        applyInlineTripEdit: () => false, bindInlineCalendarEvents() {},
        querySelector: sel => (sel === '#btn-inline-swap-city' ? swapBtn : null), querySelectorAll: () => []
    });
    shellMod.bindInlineTripControlsForView(viewNoInputs, ac.signal);
    swapBtn.fire('click');
    ac.abort();
});
