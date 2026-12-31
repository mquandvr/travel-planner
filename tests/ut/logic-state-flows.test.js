const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '..', '..');
const origFetch = globalThis.fetch;

test.afterEach(() => {
    globalThis.fetch = origFetch;
});

function loadTs(relPath) {
    return loadTsModule(path.join(ROOT, relPath));
}

test('E2E logic: trip creation -> place selection -> route optimization -> VI/EN itinerary rebuild', async () => {
    const { createServerlessTripPlan } = await loadTs('src/features/itinerary/domain/plan.factory.ts');
    const { optimizeTripRoutes, buildItineraryFromRoutes } = await loadTs('src/features/itinerary/domain/route-optimizer.ts');
    const { buildDetailedBudgetBreakdown } = await loadTs('src/features/itinerary/domain/budget-detail.helper.ts');

    const req = {
        origin: 'TP. Hồ Chí Minh',
        destination: 'Đà Nẵng',
        departDate: '2026-07-10',
        returnDate: '2026-07-12',
        days: 3,
        adults: 2,
        children: 0,
        flightCabin: '',
        flightTime: 'any',
        directOnly: false,
        flightNotes: '',
        hotelStars: 'any',
        hotelRooms: 1,
        tripStyle: 'balanced',
        extraNotes: '',
        lang: 'vi'
    };

    const plan = createServerlessTripPlan(req, 'vi');
    assert.equal(plan.request.days, 3);
    assert.ok(plan.flights.length > 0);
    assert.ok(plan.hotels.length > 0);
    assert.ok(plan.places.length > 0);
    assert.ok(plan.weather);

    // Select flight, hotel, and 2 places on day 1
    plan.flights[0].selected = true;
    plan.hotels[0].selected = true;
    const updatedPlaces = plan.places.map((p, idx) => (idx < 3 ? { ...p, selected: true, day: 1, days: [1] } : p));
    const { routes } = optimizeTripRoutes(updatedPlaces, 3, {});
    const viDays = buildItineraryFromRoutes({ ...plan, places: updatedPlaces }, routes, 'vi');
    const enDays = buildItineraryFromRoutes({ ...plan, places: updatedPlaces }, routes, 'en');

    assert.equal(viDays.length, 3);
    assert.ok(viDays[0].blocks.length >= 2);
    assert.notEqual(viDays[0].blocks[0].period, enDays[0].blocks[0].period);

    const budget = buildDetailedBudgetBreakdown({ ...plan, places: updatedPlaces, itinerary: viDays }, routes, 'group', 'vi');
    assert.ok(budget.displayedTotalVnd > 0);
    assert.equal(budget.displayedSecondaryVnd, Math.round(budget.displayedTotalVnd / 2));
});

test('PlanStateMethods.clearPlan resets transient search, filters, focus, and drawer state', async () => {
    const { PlanStateMethods } = await loadTs('src/features/itinerary/ui/controllers/plan-state.controller.ts');
    let renderCount = 0;
    const fakeHost = {
        _plan: { id: 'trip-1' },
        _routes: [{}],
        _activeDay: 2,
        _mapDay: 2,
        _activeCategory: 'food',
        _placeHoursFilter: 'open_now',
        _placeSearch: 'pho',
        _activeFlightLeg: 'return',
        _expandedFlightId: 'fl-1',
        _flightPage: 3,
        _isFlightsLoading: true,
        _hotelPage: 4,
        _isHotelsLoading: true,
        _isWeatherLoading: true,
        _focusedPlaceId: 'pl-1',
        _tlFocusedPlaceId: 'pl-2',
        _focusedHotelId: 'ht-1',
        _activePhotoByHotel: { 'ht-1': 2 },
        _detailDrawerTarget: { kind: 'hotel', id: 'ht-1', surface: 'hotels' },
        _isAddPlaceOpen: true,
        _editingPlaceId: 'pl-1',
        _isEditingTripBar: true,
        _isMobileMapMode: true,
        _activeTab: 'map',
        _hotelLazyObserver: null,
        _hotelMapView: { destinationKey: 'da-nang', lat: 16, lng: 108, zoom: 13, isAreaDirty: true },
        _hotelDestKey: 'da-nang',
        _onlineSearchTimer: null,
        _onlineSearchSeq: 0,
        _onlineSearchCtrl: null,
        _areaSearchSeq: 0,
        _areaSearchCtrl: null,
        _flightReloadCtrl: null,
        _hotelReloadCtrl: null,
        _hotelCache: { resetForDestination: () => {} },
        abortPendingSearches: PlanStateMethods.prototype.abortPendingSearches,
        resetTransientUiState: PlanStateMethods.prototype.resetTransientUiState,
        renderView: () => { renderCount++; }
    };

    PlanStateMethods.prototype.clearPlan.call(fakeHost);

    assert.equal(fakeHost._plan, null);
    assert.equal(fakeHost._placeSearch, '');
    assert.equal(fakeHost._activeCategory, 'all');
    assert.equal(fakeHost._placeHoursFilter, 'all');
    assert.equal(fakeHost._activeDay, 0);
    assert.equal(fakeHost._mapDay, 0);
    assert.equal(fakeHost._focusedPlaceId, null);
    assert.equal(fakeHost._tlFocusedPlaceId, null);
    assert.equal(fakeHost._focusedHotelId, null);
    assert.deepEqual(fakeHost._activePhotoByHotel, {});
    assert.equal(fakeHost._detailDrawerTarget, null);
    assert.equal(fakeHost._isWeatherLoading, false);
    assert.equal(fakeHost._isAddPlaceOpen, false);
    assert.equal(fakeHost._activeTab, 'flights');
    assert.equal(renderCount, 1);
});

test('Header budget total matches Budget sidebar breakdown to the exact VND', async () => {
    const { createServerlessTripPlan } = await loadTs('src/features/itinerary/domain/plan.factory.ts');
    const { optimizeTripRoutes } = await loadTs('src/features/itinerary/domain/route-optimizer.ts');
    const { buildDetailedBudgetBreakdown } = await loadTs('src/features/itinerary/domain/budget-detail.helper.ts');
    const { TripMergeMethods } = await loadTs('src/features/itinerary/ui/controllers/trip-merge.controller.ts');

    const plan = createServerlessTripPlan({
        origin: 'Ho Chi Minh City',
        destination: 'Da Nang',
        departDate: '2026-07-10',
        returnDate: '2026-07-12',
        days: 3,
        adults: 2,
        children: 0,
        flightCabin: '',
        flightTime: 'any',
        directOnly: false,
        flightNotes: '',
        hotelStars: 'any',
        hotelRooms: 1,
        tripStyle: 'balanced',
        extraNotes: '',
        lang: 'en'
    }, 'en');

    plan.flights[0].selected = true;
    plan.returnFlights[0].selected = true;
    plan.hotels[0].selected = true;
    const places = plan.places.map((p, idx) => (idx < 3 ? { ...p, selected: true, day: 1, days: [1] } : p));
    const { routes } = optimizeTripRoutes(places, 3, {});
    const draft = { ...plan, places };

    const recalced = TripMergeMethods.prototype.recalcFlightHotelBudget.call({ _routes: routes }, draft);
    const detailed = buildDetailedBudgetBreakdown(recalced, routes, 'group', 'en');

    assert.equal(recalced.budget.totalVnd, detailed.totalVnd);
    assert.equal(recalced.budget.perPersonVnd, detailed.perPersonVnd);
    assert.ok(detailed.sections.some(sec => sec.id === 'hotels' && sec.lines.some(l => l.detail && l.detail.includes('1 room'))));
});

test('PlanStateMethods.setPlan reconciles zeroed budget immediately with active routes and places', async () => {
    const { createServerlessTripPlan } = await loadTs('src/features/itinerary/domain/plan.factory.ts');
    const { PlanStateMethods } = await loadTs('src/features/itinerary/ui/controllers/plan-state.controller.ts');
    const { TripMergeMethods } = await loadTs('src/features/itinerary/ui/controllers/trip-merge.controller.ts');

    const plan = createServerlessTripPlan({
        origin: 'TP. Hồ Chí Minh',
        destination: 'Đà Nẵng',
        departDate: '2026-07-10',
        returnDate: '2026-07-12',
        days: 3,
        adults: 2,
        children: 0,
        flightCabin: '',
        flightTime: 'any',
        directOnly: false,
        flightNotes: '',
        hotelStars: 'any',
        hotelRooms: 1,
        tripStyle: 'balanced',
        extraNotes: '',
        lang: 'vi'
    }, 'vi');

    const zeroedPlan = {
        ...plan,
        places: plan.places.map((p, idx) => (idx < 3 ? { ...p, selected: true, day: 1, days: [1] } : p)),
        budget: { ...plan.budget, totalVnd: 0, perPersonVnd: 0, items: [] }
    };

    const fakeHost = {
        _plan: null,
        _routes: [],
        _viewMode: 'workspace',
        _onlineSearchTimer: null,
        _onlineSearchSeq: 0,
        _onlineSearchCtrl: null,
        _areaSearchSeq: 0,
        _areaSearchCtrl: null,
        _flightReloadCtrl: null,
        _hotelReloadCtrl: null,
        _hotelCache: { resetForDestination: () => {} },
        abortPendingSearches: PlanStateMethods.prototype.abortPendingSearches,
        resetTransientUiState: PlanStateMethods.prototype.resetTransientUiState,
        sanitizePlanCoordsForCity: PlanStateMethods.prototype.sanitizePlanCoordsForCity,
        ensureReturnAirportPlace: PlanStateMethods.prototype.ensureReturnAirportPlace,
        getPlaces: PlanStateMethods.prototype.getPlaces,
        recomputeRoutes: PlanStateMethods.prototype.recomputeRoutes,
        recalcFlightHotelBudget: TripMergeMethods.prototype.recalcFlightHotelBudget,
        renderView: () => {},
        refreshWeather: async () => {}
    };

    globalThis.fetch = async () => ({ ok: false, status: 503 });
    PlanStateMethods.prototype.setPlan.call(fakeHost, zeroedPlan);

    assert.ok(fakeHost._plan.budget.totalVnd > 0, 'Header budget should be recalculated on setPlan, not stuck at 0');
    assert.equal(fakeHost._tlMobilePane, 'schedule');
    fakeHost._plan = null;
    await new Promise(r => setTimeout(r, 20));
});

test('runViewTransition guards against nested startViewTransition calls', async () => {
    const { runViewTransition } = await loadTs('src/services/ux.service.ts');
    let vtCalls = 0;
    let innerRan = false;
    const prevDoc = global.document;
    global.document = {
        startViewTransition(cb) {
            vtCalls++;
            cb();
            return { finished: Promise.resolve(), ready: Promise.resolve(), updateCallbackDone: Promise.resolve() };
        }
    };
    try {
        runViewTransition(() => {
            runViewTransition(() => {
                innerRan = true;
            });
        });
    } finally {
        global.document = prevDoc;
    }
    assert.equal(innerRan, true);
    assert.equal(vtCalls, 1, 'Nested runViewTransition should execute synchronously without nested startViewTransition');
});
