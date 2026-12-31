'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');
const { StubNode, DOM_CTORS, installDomCtors, captureGlobals, restoreGlobals } = require('../helpers/dom-stub.cjs');

const ROOT = path.resolve(__dirname, '../..');
const load = rel => loadTsModule(path.join(ROOT, rel));

const GLOBAL_KEYS = ['document', 'window', 'IntersectionObserver', 'CustomEvent', 'requestAnimationFrame', ...DOM_CTORS];
const origGlobals = captureGlobals(GLOBAL_KEYS);

let bindHotelsMod;

test.before(async () => {
    bindHotelsMod = await load('src/features/itinerary/ui/bindings/bind-hotels.ts');
});

test.afterEach(() => {
    restoreGlobals(origGlobals);
});

test('BindHotelsMethods.bindHotelList covers Mode 1 in-place detail (0 map calls), locate, pin select, pagination & observer', () => {
    globalThis.document = {
        documentElement: new StubNode('HTML', { dataset: { platform: 'desktop' } }),
        querySelector: () => null, addEventListener() {}, removeEventListener() {},
        createElement: () => ({ content: { childNodes: [] }, set innerHTML(_v) {} })
    };
    globalThis.window = { innerWidth: 1280 };
    globalThis.requestAnimationFrame = fn => { fn(); return 1; };
    installDomCtors();

    let lastObserverCb = null;
    let observerDisconnected = 0;
    globalThis.IntersectionObserver = class {
        constructor(cb) { lastObserverCb = cb; }
        observe() {}
        disconnect() { observerDisconnected++; }
    };

    const hotels = Array.from({ length: 45 }, (_, i) => ({
        id: `h${i + 1}`, name: `Hotel ${i + 1}`, area: 'Bund', stars: '4★', rating: '9.0/10',
        estimatedNightlyVnd: 1000000 + i * 100000, totalEstimatedVnd: 2000000,
        lat: 31.23 + i * 0.001, lng: 121.48 + i * 0.001, selected: i === 0
    }));
    const mapMutations = [];
    const hotelMap = Object.assign(new StubNode('TP-HOTEL-MAP'), {
        focusHotel: id => mapMutations.push(['focusHotel', id]),
        setView: (...a) => mapMutations.push(['setView', a]),
        panToCoords: (...a) => mapMutations.push(['panToCoords', a]),
        invalidateSize: (...a) => mapMutations.push(['invalidateSize', a]),
        getBounds: () => ({ south: 31, north: 32, west: 121, east: 122 })
    });

    const listWrap = new StubNode('DIV');
    const detailHost = new StubNode('DIV', { hidden: true });
    const listCol = new StubNode('DIV', {
        scrollHeight: 900, clientHeight: 400, scrollTop: 150,
        q: { '.tp-list-items-wrap': listWrap, '.tp-inline-detail-host': detailHost }
    });
    const card1 = new StubNode('ARTICLE', { dataset: { hotelCardId: 'h1' } });
    const card42 = new StubNode('ARTICLE', { dataset: { hotelCardId: 'h42' } });
    const cardEmpty = new StubNode('ARTICLE');
    const btnToggle = new StubNode('BUTTON');
    const btnPage2 = new StubNode('BUTTON', { dataset: { hotelPage: '2' } });
    const btnPageBad = new StubNode('BUTTON', { dataset: { hotelPage: '0' } });
    const btnPageEmpty = new StubNode('BUTTON');
    const sentinel = new StubNode('DIV');
    const btnFocusMap = new StubNode('BUTTON', { dataset: { focusHotelMap: 'h1' } });
    const btnFocusEmpty = new StubNode('BUTTON');
    const btnPinned = new StubNode('BUTTON', { dataset: { focusPinnedHotel: 'h1' } });
    const btnPinnedBad = new StubNode('BUTTON', { dataset: { focusPinnedHotel: 'missing' } });
    const btnPinnedEmpty = new StubNode('BUTTON');

    const root = new StubNode('DIV', {
        q: {
            '#btn-toggle-hotel-map': btnToggle, '#tp-hotel-load-sentinel': sentinel,
            '.tp-hotels-list-col': listCol, '.tp-hotels-list-col.tp-split-list-col': listCol,
            '#el-hotel-map': hotelMap, '[data-hotel-card-id="h1"]': card1, '[data-hotel-card-id="h42"]': card42
        },
        qa: {
            '[data-hotel-page]': [btnPage2, btnPageBad, btnPageEmpty],
            '[data-hotel-card-id]': [card1, card42, cardEmpty],
            '[data-focus-hotel-map]': [btnFocusMap, btnFocusEmpty],
            '[data-focus-pinned-hotel]': [btnPinned, btnPinnedBad, btnPinnedEmpty]
        }
    });
    card1._closest['.tp-keep-alive-pane'] = root;

    const ac = new AbortController();
    const calls = { render: 0, enrich: [], bounds: [], activeBounds: [] };
    const view = {
        _plan: { id: 'p1', request: { origin: 'HCM', destination: 'Shanghai', departDate: '2027-02-01', returnDate: '2027-02-03', days: 2, adults: 2, children: 0 }, hotels, places: [], itinerary: [] },
        _routes: [], _priceMode: 'group', _shouldShowHotelMap: true, _hotelPage: 1,
        _focusedHotelId: null, _hotelDestKey: 'shanghai', _hotelMapView: null,
        _hotelFilter: { star: 'all', sort: 'recommended', quick: 'all' },
        _splitMapOpen: { hotels: true, food: false, play: false, map: false, days: false },
        _splitListCollapsed: { hotels: false }, _activeBoundsBySurface: {}, _savedListScrollTop: {},
        _inlineDetailTarget: null, _inlineDetailAbort: null, _detailDrawerTarget: null,
        _hotelLazyObserver: { disconnect() { observerDisconnected++; } },
        _hotelCache: { getHotelsInActiveBounds: () => hotels, getAllCached: () => hotels, setActiveBounds: b => calls.activeBounds.push(b) },
        getPlaces: () => [],
        getBindRoot: () => root, getBindSignal: () => ac.signal,
        resolveDestinationCoords: () => ({ key: 'shanghai', lat: 31.23, lng: 121.48 }),
        renderView: () => { calls.render++; },
        syncHotelMapElement() {}, syncMapElement() {}, invalidateVisibleMaps() {},
        enrichHotelAddress: id => { calls.enrich.push(id); },
        searchHotelsInMapBounds: b => { calls.bounds.push(b); },
        querySelector: sel => (sel === '#el-hotel-map' ? hotelMap : (sel.includes('"hotels"') ? root : null))
    };

    bindHotelsMod.BindHotelsMethods.prototype.bindHotelList.call(view);

    // Mode 1: Clicking hotel card in Split Map opens In-Place Detail with 0 Map camera calls
    card1.fire('click', { target: new StubNode('H4') });
    assert.equal(listWrap.hidden, true);
    assert.equal(detailHost.hidden, false);
    assert.equal(mapMutations.length, 0);

    // Clicking nested button without [data-open-detail-hotel] is ignored; with [data-open-detail-hotel] opens detail
    card1.fire('click', { target: new StubNode('BUTTON', { closest: { 'a, button, summary, details, input, trip-place-actions': new StubNode('BUTTON') } }) });
    view._shouldShowHotelMap = false;
    card1.fire('click', { target: new StubNode('BUTTON', { closest: { '[data-open-detail-hotel]': new StubNode('BUTTON') } }) });
    assert.equal(view._detailDrawerTarget.id, 'h1');
    assert.equal(mapMutations.length, 0);

    // Explicit locate button [data-focus-hotel-map] DOES focus map
    btnFocusEmpty.fire('click');
    btnFocusMap.fire('click');
    assert.equal(view._shouldShowHotelMap, true);
    assert.ok(mapMutations.some(m => m[0] === 'focusHotel' && m[1] === 'h1'));
    btnFocusMap.fire('click');
    assert.equal(card1.classList.contains('is-map-focused'), true);

    btnToggle.setAttribute('data-enter-split-map', 'hotels');
    btnToggle.fire('click');
    btnToggle.removeAttribute('data-enter-split-map');
    btnToggle.fire('click');
    assert.equal(view._shouldShowHotelMap, false);
    btnToggle.fire('click');
    assert.equal(view._shouldShowHotelMap, true);

    btnPageBad.fire('click'); btnPageEmpty.fire('click');
    btnPage2.fire('click');
    assert.equal(view._hotelPage, 2);
    lastObserverCb([{ isIntersecting: false }]);
    lastObserverCb([{ isIntersecting: true }]);
    assert.equal(view._hotelPage, 3);
    assert.ok(observerDisconnected >= 2);

    hotelMap.fire('tp:hotel-pin-select', { detail: null });
    assert.equal(card1.classList.contains('is-map-focused'), false);
    view._hotelPage = 1;
    hotelMap.fire('tp:hotel-pin-select', { detail: 'h1' });
    assert.equal(card1.scrolled, true);
    hotelMap.fire('tp:hotel-pin-select', { detail: 'h42' });
    assert.equal(view._hotelPage, 2);
    hotelMap.fire('tp:hotel-pin-select', { detail: 'missing' });
    hotelMap.fire('tp:hotel-map-search-bounds', { detail: { south: 31, north: 32, west: 121, east: 122 } });
    assert.equal(calls.bounds.length, 1);
    hotelMap.fire('tp:hotel-map-search-bounds', { detail: null });
    view._hotelDestKey = '';
    hotelMap.fire('tp:hotel-map-moveend', { detail: { center: { lat: 31.25, lng: 121.5 }, zoom: 14, isAreaDirty: true } });
    assert.equal(view._hotelMapView.zoom, 14);
    hotelMap.fire('tp:hotel-map-moveend', { detail: {} });

    btnPinnedBad.fire('click'); btnPinnedEmpty.fire('click');
    btnPinned.fire('click');
    view._hotelMapView = null;
    root._q['#el-hotel-map'] = null;
    btnPinned.fire('click');
    root._q['#el-hotel-map'] = hotelMap;
    assert.ok(mapMutations.some(m => m[0] === 'setView'));

    // Also test IntersectionObserver with non-scrollable listCol
    listCol.scrollHeight = 400;
    bindHotelsMod.BindHotelsMethods.prototype.bindHotelList.call(view);

    view._plan = null;
    hotelMap.fire('tp:hotel-pin-select', { detail: 'h1' });
    ac.abort();
});

test('BindHotelsMethods.bindHotelPaneControls covers search click, Enter/non-Enter keydown, focus expand & cancel', () => {
    const ac = new AbortController();
    const btnSearch = new StubNode('BUTTON');
    const searchInput = new StubNode('INPUT');
    const scraperStage = new StubNode('APP-SCRAPER-STAGE');
    const paneEl = new StubNode('DIV', {
        classes: ['is-filter-collapsed'],
        q: { '#btn-search-hotels': btnSearch, '#tp-hotel-search': searchInput, 'app-scraper-stage[cancel-event="tp:cancel-hotel-search"]': scraperStage }
    });
    const calls = { search: 0, render: 0, aborted: 0 };
    const view = {
        _collapsedFilterTabs: new Set(['hotels']),
        _hotelReloadCtrl: { abort() { calls.aborted++; } },
        _isHotelsLoading: true,
        searchHotelsExplicit: () => { calls.search++; },
        renderView: () => { calls.render++; },
        querySelector: () => paneEl
    };
    bindHotelsMod.BindHotelsMethods.prototype.bindHotelPaneControls.call(view, paneEl, ac.signal);
    btnSearch.fire('click');
    searchInput.fire('keydown', { key: 'a' });
    searchInput.fire('keydown', { key: 'Enter' });
    paneEl.classList.add('is-filter-collapsed');
    searchInput.fire('focus');
    paneEl.classList.remove('is-filter-collapsed');
    searchInput.fire('focus');
    scraperStage.fire('tp:cancel-hotel-search');
    assert.equal(calls.search, 2);
    assert.equal(calls.aborted, 1);
    assert.equal(view._isHotelsLoading, false);
    ac.abort();
});
