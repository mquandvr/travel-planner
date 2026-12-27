'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const origWin = global.window;

let keepAlive;
let staySteps;

test.before(async () => {
    keepAlive = await loadTsModule(path.join(ROOT, 'src/features/itinerary/ui/controllers/keep-alive.helper.ts'));
    staySteps = await loadTsModule(path.join(ROOT, 'src/features/itinerary/ui/renderers/itinerary-stay-steps.renderer.ts'));
});

test.afterEach(() => {
    global.window = origWin;
});

function mkEl(opts = {}) {
    const attrs = new Map(Object.entries(opts.attrs || {}));
    const classes = new Set(opts.classes || []);
    const listeners = new Map();
    return {
        id: opts.id || '',
        hidden: Boolean(opts.hidden),
        textContent: opts.textContent || '',
        dataset: { ...(opts.dataset || {}) },
        classList: {
            add: c => classes.add(c),
            remove: c => classes.delete(c),
            contains: c => classes.has(c),
            toggle: (c, f) => (f ? classes.add(c) : classes.delete(c))
        },
        getAttribute: k => (attrs.has(k) ? attrs.get(k) : null),
        setAttribute: (k, v) => attrs.set(k, String(v)),
        addEventListener: (t, fn) => listeners.set(t, fn),
        fire: t => listeners.get(t)?.(),
        querySelector: sel => opts.querySelector?.(sel) ?? null,
        querySelectorAll: sel => opts.querySelectorAll?.(sel) ?? []
    };
}

test('keep-alive.helper covers tab resolution, notebook scopes, dirty tracking, pane activation, and syncShellChrome', () => {
    assert.deepEqual(keepAlive.TIMELINE_KEEP_ALIVE_TABS, ['days', 'sources']);
    assert.equal(keepAlive.resolveEffectiveTab({ _viewMode: 'timeline', _activeTab: 'flights' }), 'days');
    assert.equal(keepAlive.resolveEffectiveTab({ _viewMode: 'timeline', _activeTab: 'budget' }), 'days');
    assert.equal(keepAlive.resolveEffectiveTab({ _viewMode: 'timeline', _activeTab: 'sources' }), 'sources');
    assert.equal(keepAlive.resolveEffectiveTab({ _viewMode: 'workspace', _activeTab: 'days' }), 'flights');
    assert.equal(keepAlive.resolveEffectiveTab({ _viewMode: 'workspace', _activeTab: 'hotels' }), 'hotels');

    assert.equal(keepAlive.resolveHeaderNotebookScope('flights'), 'flights');
    assert.equal(keepAlive.resolveHeaderNotebookScope('hotels'), 'hotels');
    assert.equal(keepAlive.resolveHeaderNotebookScope('food'), 'foods');
    assert.equal(keepAlive.resolveHeaderNotebookScope('play'), 'activities');
    assert.equal(keepAlive.resolveHeaderNotebookScope('map'), 'all');

    assert.equal(keepAlive.shouldShowMobileMapControl({ _viewMode: 'timeline' }, 'map'), false);
    assert.equal(keepAlive.shouldShowMobileMapControl({ _viewMode: 'workspace', _shouldShowHotelMap: true }, 'hotels'), true);
    assert.equal(keepAlive.shouldShowMobileMapControl({ _viewMode: 'workspace', _shouldShowHotelMap: false }, 'hotels'), false);

    const viewState = { _viewMode: 'workspace', _activeTab: 'food', _dirtyTabs: new Set(), _mountedTabs: new Set(['food']), _paneAborts: new Map([['food', new AbortController()]]) };
    keepAlive.markTabsDirty({}); // no _dirtyTabs -> no-op
    keepAlive.markTabsDirty(viewState, 'all');
    assert.equal(viewState._dirtyTabs.size, keepAlive.KEEP_ALIVE_TABS.length);
    viewState._dirtyTabs.clear();
    keepAlive.markTabsDirty(viewState, 'active');
    assert.equal(viewState._dirtyTabs.has('food'), true);
    keepAlive.markTabsDirty(viewState, ['hotels']);
    assert.equal(viewState._dirtyTabs.has('hotels'), true);

    keepAlive.resetKeepAliveState(viewState);
    assert.equal(viewState._mountedTabs.size, 0);
    const ac1 = keepAlive.resetScopedAbort(null);
    const ac2 = keepAlive.resetScopedAbort(ac1);
    assert.equal(ac1.signal.aborted, true);
    assert.equal(ac2.signal.aborted, false);

    assert.ok(keepAlive.buildKeepAliveContainersHtml('workspace').includes('data-keep-alive-tab="flights"'));
    assert.ok(keepAlive.buildKeepAliveContainersHtml('timeline').includes('data-keep-alive-tab="days"'));

    // activateKeepAlivePane & syncActivePaneIds
    const canonEl = mkEl({ id: 'el-trip-map-map', dataset: { canonicalId: 'el-trip-map' } });
    const emptyCanonEl = mkEl({ id: 'x', dataset: { canonicalId: '' } });
    const asideEl = mkEl({ attrs: { 'aria-labelledby': 'tp-picker-heading-map' } });
    const paneMap = mkEl({
        hidden: true, dataset: { keepAliveTab: 'map' },
        querySelector: sel => (sel === 'aside.tp-atlas-sidebar' ? asideEl : null),
        querySelectorAll: () => [canonEl, emptyCanonEl]
    });
    const paneFood = mkEl({ hidden: false, dataset: { keepAliveTab: 'food' }, querySelectorAll: () => [] });
    const panel = { querySelectorAll: () => [paneMap, paneFood] };
    const activated = keepAlive.activateKeepAlivePane(panel, 'map');
    assert.equal(activated, paneMap);
    assert.equal(paneMap.hidden, false);
    assert.equal(canonEl.id, 'el-trip-map');
    assert.equal(asideEl.getAttribute('aria-labelledby'), 'tp-picker-heading');
    paneMap.fire('animationend');
    assert.equal(paneMap.classList.contains('is-tab-entering'), false);

    // syncShellChrome: null plan guard, desktop + mobile widths, fab with & without label span
    keepAlive.syncShellChrome({ _plan: null }, 'map');
    const shellEl = mkEl();
    const headerBar = mkEl();
    const planTabs = mkEl();
    const summaryStrip = mkEl();
    const editHero = mkEl();
    const layoutEl = mkEl();
    const tabPanelEl = mkEl();
    const dockEl = mkEl();
    const fabLabelSpan = mkEl();
    let useSpan = true;
    const fabBtn = mkEl({ querySelector: () => (useSpan ? fabLabelSpan : null) });
    const mapDom = {
        '.tp-result-shell': shellEl, 'trip-header-bar': headerBar, 'trip-plan-tabs': planTabs,
        'selection-summary-strip': summaryStrip, '.tp-hero-card.is-compact': editHero,
        '.tp-workspace-layout': layoutEl, '.tp-tab-panel': tabPanelEl,
        '.tp-mobile-map-dock': dockEl, '.tp-mobile-map-fab': fabBtn
    };
    const plan = {
        request: { origin: 'Hà Nội', destination: 'Đà Nẵng', departDate: '2026-06-01', returnDate: '2026-06-04', days: 4, adults: 2, children: 1 },
        budget: { totalVnd: 9000000, perPersonVnd: 3000000 },
        flights: [{ id: 'f1', airline: 'VN', departureTime: '08:00', selected: true }],
        hotels: [{ id: 'h1', name: 'Sala Hotel', selected: true }]
    };
    const mockView = {
        _plan: plan, _viewMode: 'workspace', _priceMode: 'perPerson', _isEditingTripBar: true,
        _isBudgetDialogOpen: true, _isBudgetRailCollapsed: false, _tlBudgetSide: 'left',
        _isMobileMapMode: true, _shouldShowHotelMap: true,
        getPlaces: () => [{ category: 'food', selected: true }, { category: 'play', selected: true }],
        querySelector: sel => mapDom[sel] || null
    };
    global.window = { innerWidth: 800 };
    keepAlive.syncShellChrome(mockView, 'map');
    assert.equal(summaryStrip.hidden, false);
    assert.equal(planTabs.getAttribute('budget-open'), 'true');
    assert.equal(layoutEl.classList.contains('is-rail-left'), true);

    global.window = { innerWidth: 1440 };
    useSpan = false;
    mockView._viewMode = 'timeline';
    mockView._priceMode = 'group';
    mockView._isBudgetRailCollapsed = true;
    mockView._tlBudgetSide = 'right';
    mockView._isMobileMapMode = false;
    mockView._plan = { ...plan, flights: [], hotels: [] };
    keepAlive.syncShellChrome(mockView, 'days');
    assert.equal(summaryStrip.hidden, true);
    assert.equal(planTabs.getAttribute('view-mode'), 'timeline');
});

test('itinerary-stay-steps.renderer covers missing prereq banners, flights step, and hotels step', () => {
    const emptyPlan = {
        id: 'p1', headline: 'DN',
        request: { origin: 'Hà Nội', destination: 'Đà Nẵng', departDate: '2026-06-01', returnDate: '2026-06-04', days: 4, adults: 2, children: 0 },
        flights: [], returnFlights: [{ id: 'rf1', airline: 'VN', departureTime: '18:00', selected: false }],
        hotels: [], places: [], itinerary: []
    };
    assert.ok(staySteps.renderMissingPrereqNote(emptyPlan, 'hotels').includes('data-next-tab="flights"'));
    assert.ok(staySteps.renderMissingPrereqNote(emptyPlan, 'map').includes('data-next-tab="hotels"'));

    const fullPlan = {
        ...emptyPlan,
        flights: [{ id: 'f1', airline: 'VN', departureTime: '08:00', arrivalTime: '09:30', duration: '1h30', route: 'HAN->DAD', stops: 'Bay thẳng', cabin: 'Economy', estimatedPriceVnd: 1e6, selected: true }],
        returnFlights: [{ id: 'rf1', airline: 'VN', departureTime: '18:00', arrivalTime: '19:30', duration: '1h30', route: 'DAD->HAN', stops: 'Bay thẳng', cabin: 'Economy', estimatedPriceVnd: 1e6, selected: true }],
        hotels: [{ id: 'h1', name: 'Sala Hotel', stars: '4★', area: 'Son Tra', address: '36 Lam Hoanh', rating: '9.0', estimatedNightlyVnd: 1e6, totalEstimatedVnd: 3e6, highlights: [], badge: '', reason: '', bookingUrl: 'https://trip.com', selected: true }]
    };
    assert.equal(staySteps.renderMissingPrereqNote(fullPlan, 'hotels'), '');
    assert.equal(staySteps.renderMissingPrereqNote(fullPlan, 'days'), '');
    assert.ok(staySteps.renderMissingPrereqNote({ ...fullPlan, hotels: [{ ...fullPlan.hotels[0], selected: false }] }, 'map').includes('data-next-tab="hotels"'));
    assert.ok(staySteps.renderMissingPrereqNote({ ...fullPlan, flights: [] }, 'map').includes('data-next-tab="flights"'));

    assert.ok(staySteps.renderFlightsStep(fullPlan).includes('tp-step-footer-cta'));
    assert.ok(staySteps.renderFlightsStep(emptyPlan).includes('tp-step-footer-cta'));
    assert.ok(staySteps.renderHotelsStep(fullPlan).includes('Sala Hotel'));
    assert.ok(staySteps.renderHotelsStep(emptyPlan, { shouldShowHotelMap: false }).includes('tp-step-footer-cta'));
});
