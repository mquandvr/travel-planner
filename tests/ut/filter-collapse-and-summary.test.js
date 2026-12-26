'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '..', '..');

let collapseMod;
let chipMod;
let hotelToolbarMod;
let mapPopupMod;
let origWindow;
let origRaf;

test.before(async () => {
    collapseMod = await loadTsModule(path.join(ROOT, 'src/features/itinerary/ui/bindings/filter-collapse.helper.ts'));
    chipMod = await loadTsModule(path.join(ROOT, 'src/common/ui/filter-chip-group.ts'));
    hotelToolbarMod = await loadTsModule(path.join(ROOT, 'src/features/hotel/ui/hotel-toolbar.renderer.ts'));
    mapPopupMod = await loadTsModule(path.join(ROOT, 'src/features/map/ui/trip-map.renderer.ts'));
});

test.beforeEach(() => {
    origWindow = globalThis.window;
    origRaf = globalThis.requestAnimationFrame;
});

test.afterEach(() => {
    globalThis.window = origWindow;
    globalThis.requestAnimationFrame = origRaf;
});

function createPaneMock() {
    const classes = new Set();
    let scrolledOpts = null;
    let focusedOpts = null;
    let searchFocused = false;
    const attrs = new Map();
    const resultsEl = {
        hasAttribute: k => attrs.has(k),
        setAttribute: (k, v) => attrs.set(k, String(v)),
        getAttribute: k => attrs.get(k) || null,
        scrollIntoView: opts => { scrolledOpts = opts; },
        focus: opts => { focusedOpts = opts; }
    };
    const searchEl = {
        focus: () => { searchFocused = true; }
    };
    const pane = {
        classList: {
            add: c => classes.add(c),
            remove: c => classes.delete(c),
            toggle: (c, force) => (force ? classes.add(c) : classes.delete(c)),
            contains: c => classes.has(c)
        },
        querySelector: sel => {
            if (sel.includes('.tp-results-region')) return resultsEl;
            if (sel.includes('#tp-hotel-search')) return searchEl;
            return null;
        }
    };
    return {
        pane,
        getState: () => ({
            collapsed: classes.has('is-filter-collapsed'),
            tabindex: resultsEl.getAttribute('tabindex'),
            scrolledOpts,
            focusedOpts,
            searchFocused
        })
    };
}

test('filter-collapse helper collapses on mobile, scrolls smoothly and focuses results, respects reduced-motion, and expands back', () => {
    globalThis.requestAnimationFrame = cb => { cb(); return 1; };

    // Desktop (> 767px) must NOT auto-collapse
    globalThis.window = { innerWidth: 1440, matchMedia: () => ({ matches: false }) };
    const desktopMock = createPaneMock();
    const desktopView = { _collapsedFilterTabs: new Set(), querySelector: () => desktopMock.pane };
    assert.equal(collapseMod.collapseTabFiltersAndFocus(desktopView, 'hotels'), false);
    assert.equal(desktopMock.getState().collapsed, false);

    // Mobile (<= 767px) auto-collapses and smoothly focuses results
    globalThis.window = { innerWidth: 375, matchMedia: () => ({ matches: false }) };
    const mobMock = createPaneMock();
    const mobView = { _collapsedFilterTabs: new Set(), querySelector: () => mobMock.pane };
    assert.equal(collapseMod.collapseTabFiltersAndFocus(mobView, 'hotels'), true);
    const st = mobMock.getState();
    assert.equal(st.collapsed, true);
    assert.equal(mobView._collapsedFilterTabs.has('hotels'), true);
    assert.equal(st.tabindex, '-1');
    assert.deepEqual(st.scrolledOpts, { behavior: 'smooth', block: 'start' });
    assert.deepEqual(st.focusedOpts, { preventScroll: true });

    // Reduced motion switches scrollIntoView behavior to 'auto'
    globalThis.window = { innerWidth: 375, matchMedia: () => ({ matches: true }) };
    const rmMock = createPaneMock();
    const rmView = { _collapsedFilterTabs: new Set(), querySelector: () => rmMock.pane };
    collapseMod.collapseTabFiltersAndFocus(rmView, 'play');
    assert.deepEqual(rmMock.getState().scrolledOpts, { behavior: 'auto', block: 'start' });

    // Expand restores filter panel and focuses search input
    collapseMod.expandTabFilters(mobView, 'hotels');
    assert.equal(mobView._collapsedFilterTabs.has('hotels'), false);
    assert.equal(mobMock.getState().collapsed, false);
    assert.equal(mobMock.getState().searchFocused, true);

    // syncCollapsedFilterClass toggles class cleanly for mobile vs desktop
    globalThis.window = { innerWidth: 375, matchMedia: () => ({ matches: false }) };
    mobView._collapsedFilterTabs.add('hotels');
    collapseMod.syncCollapsedFilterClass(mobView, 'hotels', mobMock.pane);
    assert.equal(mobMock.getState().collapsed, true);
    globalThis.window = { innerWidth: 1440, matchMedia: () => ({ matches: false }) };
    collapseMod.syncCollapsedFilterClass(mobView, 'hotels', mobMock.pane);
    assert.equal(mobMock.getState().collapsed, false);
});

test('renderFilterSummaryBar, hotel toolbar, and map detail popup emit collapsed summary bar and <trip-media-gallery>', () => {
    const barHtml = chipMod.renderFilterSummaryBar({
        tabKey: 'hotels',
        summaryText: '4★ · Hủy miễn phí (5/12)',
        activeCount: 2,
        expandLabel: 'Mở rộng lọc'
    });
    assert.ok(barHtml.includes('data-filter-summary="hotels"'));
    assert.ok(barHtml.includes('data-expand-filters="hotels"'));
    assert.ok(barHtml.includes('tp-filter-badge'));
    assert.ok(barHtml.includes('>2<'));

    const hotelHtml = hotelToolbarMod.renderHotelToolbar({
        plan: { request: { hotelAmenities: '' } },
        state: { star: '4', propType: 'all', quick: 'all', quickToggles: ['freeCancel'], sort: 'recommended' },
        allHotels: [{ id: 'h1', stars: '4★', freeCancel: true }],
        visibleCount: 1,
        rooms: 1,
        isHotelsLoading: false,
        shouldShowHotelMap: true
    });
    assert.ok(hotelHtml.includes('tp-filter-summary-bar'));
    assert.ok(hotelHtml.includes('tp-hotel-search-row'));
    assert.ok(hotelHtml.includes('data-expand-filters="hotels"'));

    const popupHtml = mapPopupMod.renderTripMapPopup(
        {
            id: 'p1',
            name: 'Phở Thìn',
            category: 'food',
            area: 'Hà Nội',
            address: '13 Lò Đúc',
            lat: 21.01,
            lng: 105.85,
            priceVnd: 75000,
            priceNote: '75k',
            highlight: 'Phở tái lăn',
            transportHint: 'Đi bộ',
            durationMin: 45,
            recommendedPeriod: 'morning',
            selected: true,
            day: 1
        },
        'Hà Nội',
        false,
        0
    );
    assert.ok(popupHtml.includes('<trip-media-gallery'));
    assert.ok(popupHtml.includes('topic="food"'));
    assert.ok(popupHtml.includes('state="fallback"'));
});
