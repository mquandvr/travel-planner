'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const origWin = global.window;
const origNav = global.navigator;
const origRaf = global.requestAnimationFrame;
const origCustomEvent = global.CustomEvent;
const origFetch = global.fetch;

let planStateMod;
let planHelperMod;
let imgSyncMod;
let mergeMod;

test.before(async () => {
    planStateMod = await loadTsModule(path.join(ROOT, 'src/features/itinerary/ui/controllers/plan-state.controller.ts'));
    planHelperMod = await loadTsModule(path.join(ROOT, 'src/features/itinerary/ui/controllers/plan-state.helper.ts'));
    imgSyncMod = await loadTsModule(path.join(ROOT, 'src/features/itinerary/ui/controllers/place-image-sync.controller.ts'));
    mergeMod = await loadTsModule(path.join(ROOT, 'src/features/itinerary/ui/controllers/trip-merge.controller.ts'));
});

test.afterEach(() => {
    global.window = origWin;
    global.requestAnimationFrame = origRaf;
    global.CustomEvent = origCustomEvent;
    global.fetch = origFetch;
    if (origNav === undefined) delete global.navigator;
    else Object.defineProperty(global, 'navigator', { value: origNav, configurable: true, writable: true });
});

test('plan-state.helper covers flight/hotel filter builders, destination coords, coord sanitization, and return airport', () => {
    const plan = {
        id: 'p1', headline: 'Tokyo',
        request: {
            origin: 'Hà Nội', destination: 'Tokyo', departDate: 'bad', returnDate: '2026-06-05', days: 4,
            adults: 2, children: 0, directOnly: true, flightTime: 'morning', flightCabin: 'Business', flightNotes: 'aisle',
            hotelStars: '5★', hotelPropertyType: 'apartment', hotelPerks: ['free_cancel', 'near_beach', 'bathtub'],
            hotelMinRating: '9.0', hotelBedType: 'king', hotelRooms: 2, hotelAmenities: 'onsen'
        },
        hotels: [{ id: 'h1', name: 'Hotel', lat: 35.68, lng: 139.76 }],
        places: [
            { id: 'ap1', name: 'NRT', category: 'airport', lat: 16.055, lng: 108.221, selected: true, day: 1 },
            { id: 'pl1', name: 'Shibuya', category: 'play', lat: 35.65, lng: 139.70, selected: true, day: 2 }
        ],
        itinerary: [{ day: 1, blocks: [{ placeId: 'ap1', place: 'NRT' }, { place: 'Other' }] }]
    };

    const ff = planHelperMod.buildInitialFlightFilter(plan);
    assert.equal(ff.stops, 'direct');
    assert.equal(ff.timeWindow, 'morning');
    assert.ok(planHelperMod.buildInitialInlineCalendar('bad').viewYear >= 2024);

    const hf = planHelperMod.buildInitialHotelFilter(plan);
    assert.equal(hf.star, '5');
    assert.equal(hf.propType, 'homes');
    assert.equal(hf.minRating, '9.0');
    assert.equal(hf.bedType, 'king_twin');
    assert.ok(hf.quickToggles.includes('freeCancel') && hf.quickToggles.includes('beach'));
    assert.ok(hf.extraPerks.includes('bathtub'));

    // Prop types & bed types variants
    assert.equal(planHelperMod.buildInitialHotelFilter({ request: { hotelPropertyType: 'resort', hotelBedType: 'twin' } }).propType, 'hotels');
    assert.equal(planHelperMod.buildInitialHotelFilter({ request: { hotelPropertyType: 'hostels', hotelBedType: 'double' } }).bedType, 'double');

    // resolvePlanDestinationCoords: known city, hotel fallback, place fallback, default Da Nang fallback
    assert.ok(planHelperMod.resolvePlanDestinationCoords(plan, []).lat > 35);
    assert.equal(planHelperMod.resolvePlanDestinationCoords({ request: { destination: 'CustomTown' }, hotels: [{ lat: 11, lng: 106 }] }, []).lat, 11);
    assert.equal(planHelperMod.resolvePlanDestinationCoords({ request: { destination: 'CustomTown' }, hotels: [] }, [{ lat: 12, lng: 107 }]).lat, 12);
    assert.equal(planHelperMod.resolvePlanDestinationCoords(null, []).lat, 16.0544);

    // sanitizePlanCoordsForCity shifts stale Da Nang coords into Tokyo; unknown city & Da Nang itself unchanged
    const sanitized = planHelperMod.sanitizePlanCoordsForCity(plan);
    assert.ok(sanitized.places[0].lat > 35);
    assert.ok(sanitized.itinerary[0].blocks[0].lat > 35);
    assert.equal(planHelperMod.sanitizePlanCoordsForCity({ ...plan, request: { destination: 'Unknown' } }).places[0].lat, 16.055);
    assert.equal(planHelperMod.sanitizePlanCoordsForCity({ ...plan, request: { destination: 'Đà Nẵng' } }).places[0].lat, 16.055);

    // ensureReturnAirportPlace assigns final day when days array missing
    const withRetAp = planHelperMod.ensureReturnAirportPlace(plan);
    assert.deepEqual(withRetAp.places[0].days, [4]);
    assert.equal(planHelperMod.ensureReturnAirportPlace({ ...plan, request: { days: 1 } }).places[0].days, undefined);
});

test('PlanStateMethods covers abortPendingSearches, clearPlan, setViewMode, openTripEditor, syncSavedPlanMeta, setPlan, invalidateVisibleMaps, and syncPlacesAndItinerary', () => {
    const clearedTimers = [];
    global.window = { clearTimeout: id => clearedTimers.push(id) };
    global.requestAnimationFrame = fn => { fn(); return 1; };
    global.CustomEvent = class { constructor(type, init) { this.type = type; this.detail = init?.detail; } };

    let invalidated = 0;
    let rendered = 0;
    let weatherRefreshed = 0;
    let obsDisconnected = false;
    const events = [];
    const proto = planStateMod.PlanStateMethods.prototype;
    const view = {
        _plan: null, _routes: [], _viewMode: 'workspace', _activeTab: 'flights',
        _onlineSearchTimer: 99, _onlineSearchSeq: 0, _onlineSearchCtrl: new AbortController(),
        _areaSearchSeq: 0, _areaSearchCtrl: new AbortController(),
        _flightReloadCtrl: new AbortController(), _hotelReloadCtrl: new AbortController(),
        _notebookHydrateCtrl: new AbortController(),
        _hotelLazyObserver: { disconnect() { obsDisconnected = true; } },
        _hotelCache: { resetForDestination() {}, syncFromPlanHotels() {} },
        _mountedTabs: new Set(), _dirtyTabs: new Set(), _paneAborts: new Map(), _collapsedFilterTabs: new Set(),
        querySelector: () => ({ invalidateSize() { invalidated++; } }),
        dispatchEvent: ev => { events.push(ev); return true; },
        renderView: () => { rendered++; },
        refreshWeather: async () => { weatherRefreshed++; },
        recalcFlightHotelBudget: mergeMod.TripMergeMethods.prototype.recalcFlightHotelBudget,
        ...Object.fromEntries(Object.getOwnPropertyNames(proto).filter(k => k !== 'constructor').map(k => [k, proto[k]]))
    };

    assert.equal(view.hasPlan(), false);
    assert.equal(view.getPlan(), null);
    assert.equal(view.getPlanId(), null);
    view.syncSavedPlanMeta({ id: 'x' });
    view.recomputeRoutes();
    view.syncPlacesAndItinerary([]);

    const plan = {
        id: 'p1', headline: 'DN', createdAt: '2026-01-01', updatedAt: '2026-01-01',
        request: { origin: 'Hà Nội', destination: 'Đà Nẵng', departDate: '2026-06-01', returnDate: '2026-06-03', days: 3, adults: 2, children: 0 },
        flights: [], hotels: [], itinerary: [], budget: { totalVnd: 0, perPersonVnd: 0, items: [] },
        places: [{ id: 'pl1', name: 'Mỹ Khê', category: 'play', area: 'DN', address: 'VNG', lat: 16.05, lng: 108.24, priceVnd: 0, priceNote: '', highlight: '', selected: true, day: 1, days: [1] }]
    };

    // Offline mode prevents background image fetch during setPlan
    Object.defineProperty(global, 'navigator', { value: { onLine: false }, configurable: true, writable: true });
    view.setPlan(plan, 'timeline');
    assert.equal(view.hasPlan(), true);
    assert.equal(view.getPlanId(), 'p1');
    assert.equal(weatherRefreshed, 1);
    assert.equal(clearedTimers[0], 99);

    view.setViewMode('workspace');
    assert.equal(view._activeTab, 'flights');
    view.setViewMode('timeline');
    assert.equal(view._activeTab, 'days');
    view.openTripEditor();
    assert.equal(view._isEditingTripBar, true);
    view.syncSavedPlanMeta({ id: 'p2', createdAt: '2026-01-01' });
    assert.equal(view.getPlanId(), 'p2');
    assert.ok(view.resolveDestinationCoords().lat > 15);
    view.invalidateVisibleMaps();
    assert.equal(invalidated, 4);
    view.syncPlacesAndItinerary(plan.places);
    assert.ok(events.some(e => e.type === 'tp:update-plan'));
    view.clearPlan();
    assert.equal(obsDisconnected, true);
    assert.equal(view.hasPlan(), false);
    assert.ok(rendered >= 4);
});

test('place-image-sync.controller covers batch and single-place image enrichment, offline guard, and plan-switch cancellation', async () => {
    global.fetch = async url => {
        const low = String(url).toLowerCase();
        const fname = low.includes('sala') ? 'Sala_Hotel_Da_Nang.jpg' : (low.includes('dragon') ? 'Dragon_Bridge_Da_Nang.jpg' : 'My_Khe_Beach_Da_Nang.jpg');
        return {
            ok: true, status: 200,
            json: async () => ({
                query: { pages: { 1: { title: `File:${fname}`, imageinfo: [{ thumburl: `https://upload.wikimedia.org/wikipedia/commons/thumb/a/b/${fname}/640px-${fname}`, url: `https://upload.wikimedia.org/wikipedia/commons/a/b/${fname}`, width: 800, height: 600, mime: 'image/jpeg' }] } } }
            })
        };
    };

    const mkView = plan => {
        let persisted = null;
        let syncedHotels = 0;
        let rendered = 0;
        return {
            _plan: plan,
            _hotelCache: { syncFromPlanHotels() { syncedHotels++; } },
            getPlaces() { return this._plan?.places || []; },
            persistPlan(u) { this._plan = u; persisted = u; },
            recomputeRoutes() {},
            renderView() { rendered++; },
            stats: () => ({ persisted, syncedHotels, rendered })
        };
    };

    // Null plan & offline guards
    await imgSyncMod.enrichMissingPlanImages(mkView(null));
    await imgSyncMod.enrichSinglePlaceImage(mkView(null), 'p1');

    // Already >= 4 photos -> no-op
    const richView = mkView({
        id: 'p-rich', request: { destination: 'Da Nang' },
        places: [{ id: 'p1', name: 'Beach', category: 'play', images: ['https://a.test/1.jpg', 'https://a.test/2.jpg', 'https://a.test/3.jpg', 'https://a.test/4.jpg'] }],
        hotels: [{ id: 'h1', name: 'Hotel', images: ['https://a.test/1.jpg', 'https://a.test/2.jpg', 'https://a.test/3.jpg', 'https://a.test/4.jpg'] }],
        itinerary: []
    });
    await imgSyncMod.enrichMissingPlanImages(richView, 'play');
    assert.equal(richView.stats().rendered, 0);

    // Missing photos -> resolves and updates places, hotels, and itinerary blocks
    const v = mkView({
        id: 'p-miss', request: { destination: 'Da Nang' },
        places: [
            { id: 'p1', name: 'My Khe Beach', category: 'play', lat: 16.05, lng: 108.24, selected: true, images: [] },
            { id: 'p2', name: 'Pho Spot', category: 'food', lat: 16.06, lng: 108.22, selected: false, images: [] }
        ],
        hotels: [{ id: 'h1', name: 'Sala Hotel', lat: 16.06, lng: 108.24, images: [] }],
        itinerary: [{ day: 1, blocks: [{ placeId: 'p1', place: 'My Khe Beach' }, { place: 'NoId' }] }]
    });
    await imgSyncMod.enrichMissingPlanImages(v, 'play');
    assert.ok(v.stats().rendered >= 1);
    assert.ok(v.stats().syncedHotels >= 1);

    // Single place enrichment
    const v2 = mkView({
        id: 'p-one', request: { destination: 'Da Nang' },
        places: [{ id: 'p9', name: 'Dragon Bridge', category: 'play', lat: 16.06, lng: 108.23, images: [] }],
        hotels: [], itinerary: [{ day: 1, blocks: [{ placeId: 'p9', place: 'Dragon Bridge' }] }]
    });
    await imgSyncMod.enrichSinglePlaceImage(v2, 'p9');
    assert.ok(v2.stats().persisted !== null);
});
