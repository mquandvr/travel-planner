'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const load = rel => loadTsModule(path.join(ROOT, rel));

const origRaf = globalThis.requestAnimationFrame;
let renderMapsMod, tripMapBaseMod;

test.before(async () => {
    [renderMapsMod, tripMapBaseMod] = await Promise.all([
        load('src/features/itinerary/ui/controllers/render-maps.helper.ts'),
        load('src/features/map/ui/trip-map.base.ts')
    ]);
});

test.afterEach(() => {
    if (origRaf === undefined) delete globalThis.requestAnimationFrame;
    else globalThis.requestAnimationFrame = origRaf;
});

function createSamplePlan() {
    return {
        id: 'trip-east-cn',
        request: { origin: 'Hà Nội', destination: 'Thượng Hải', departDate: '2027-02-01', returnDate: '2027-02-06', days: 5, adults: 2, children: 0, hotelRooms: 1 },
        flights: [], returnFlights: [],
        trains: [{ id: 'tr-1', trainCode: 'SE1', airline: 'VNR', departureStation: 'Ga Hà Nội', arrivalStation: 'Ga Đà Nẵng', departureStationLat: 21.024, departureStationLng: 105.841, stationLat: 16.071, stationLng: 108.213, departureTime: '08:00', arrivalTime: '22:00', duration: '14h', estimatedPriceVnd: 900000, selected: true }],
        returnTrains: [{ id: 'tr-2', trainCode: 'SE2', airline: 'VNR', departureStation: 'Ga Đà Nẵng', arrivalStation: 'Ga Hà Nội', departureStationLat: 16.071, departureStationLng: 108.213, stationLat: 21.024, stationLng: 105.841, departureTime: '18:00', arrivalTime: '08:00', duration: '14h', estimatedPriceVnd: 900000, selected: true }],
        hotels: [
            { id: 'ht-1', name: 'West Lake Hotel', area: 'Hàng Châu', stars: '4★', rating: '9.0/10', estimatedNightlyVnd: 1500000, totalEstimatedVnd: 3000000, lat: 30.25, lng: 120.15, selected: true }
        ],
        places: [
            { id: 'p1', name: 'West Lake', category: 'play', area: 'Hàng Châu', city: 'Hàng Châu', lat: 30.25, lng: 120.15, priceVnd: 0, selected: true, day: 4, days: [4] },
            { id: 'p2', name: 'Nanjing Noodle', category: 'food', area: 'Hoàng Phố', city: 'Thượng Hải', lat: 31.23, lng: 121.47, priceVnd: 120000, selected: true, day: 5, days: [5] }
        ],
        itinerary: [
            { day: 4, city: 'Hàng Châu', blocks: [{ time: '09:00', place: 'West Lake', placeId: 'p1', category: 'play', lat: 30.25, lng: 120.15 }] },
            { day: 5, city: 'Thượng Hải', blocks: [{ time: '10:00', place: 'Nanjing Noodle', placeId: 'p2', category: 'food', lat: 31.23, lng: 121.47 }] }
        ]
    };
}

test('render-maps.helper captures and restores _timelineMapView on matching contextKey and resets on day/trip change', () => {
    const rafQueue = [];
    globalThis.requestAnimationFrame = fn => { rafQueue.push(fn); return rafQueue.length; };
    const plan = createSamplePlan();

    const hotelVp = { lat: 30.25, lng: 120.15, zoom: 14, isAreaDirty: true, destinationKey: 'hangzhou' };
    const tripVp = { lat: 31.23, lng: 121.47, zoom: 13, destinationKey: 'shanghai', contextKey: 'trip-east-cn|0|shanghai|order', isUserControlled: true };
    const tlVp = { lat: 30.75, lng: 120.75, zoom: 11, destinationKey: 'hangzhou', contextKey: 'trip-east-cn|4|hangzhou|order', isUserControlled: true };
    const zeroVp = { lat: 0, lng: 0, zoom: 12, destinationKey: '', contextKey: '', isUserControlled: false };

    let curVp = hotelVp;
    const fakeMap = {
        getViewportState: () => curVp,
        getBounds: () => ({ south: 30.1, north: 30.4, west: 120.0, east: 120.3 }),
        querySelector: sel => (sel === '.tp-hmap-stage' ? { getBoundingClientRect: () => ({ width: 500, height: 400 }) } : null),
        setHotelsCalls: [],
        setHotels(...args) { this.setHotelsCalls.push(args); },
        setMapDataCalls: [],
        setMapData(...args) { this.setMapDataCalls.push(args); },
        invalidateCalls: [],
        invalidateSize(opts) { this.invalidateCalls.push(opts); }
    };

    const view = {
        _plan: plan, _activeTab: 'hotels', _hotelDestKey: 'hangzhou', _priceMode: 'perPerson',
        _hotelFilter: { star: 'all', sort: 'recommended', quick: 'all' },
        _activeAreaBySurface: {}, _activeBoundsBySurface: {}, _focusedHotelId: null,
        _activeTransportMode: 'train', _activeFlightLeg: 'outbound', _focusedTrainId: 'tr-1',
        _mapDay: 4, _activeDay: 4, _focusedPlaceId: null, _tlFocusedPlaceId: null,
        _routes: [], _hotelMapView: null, _tripMapView: null, _timelineMapView: null,
        _hotelCache: {
            bounds: null,
            getHotelsInActiveBounds: () => plan.hotels,
            getActiveBounds() { return this.bounds; },
            setActiveBounds(b) { this.bounds = b; },
            upsertHotels() {}
        },
        getPlaces: () => plan.places,
        resolveDestinationCoords: () => ({ key: 'shanghai', city: 'Thượng Hải', lat: 31.23, lng: 121.47 }),
        querySelector: sel => (['#el-hotel-map', '#el-trip-map', '#el-timeline-map', '#el-train-route-map'].includes(sel) ? fakeMap : null)
    };

    // 1. captureActiveMapViewportsForView
    renderMapsMod.captureActiveMapViewportsForView(view);
    assert.deepEqual(view._hotelMapView, { destinationKey: 'hangzhou', lat: 30.25, lng: 120.15, zoom: 14, isAreaDirty: true });

    view._activeTab = 'map'; curVp = tripVp;
    renderMapsMod.captureActiveMapViewportsForView(view);
    assert.equal(view._tripMapView.lat, 31.23);

    view._activeTab = 'days'; curVp = tlVp;
    renderMapsMod.captureActiveMapViewportsForView(view);
    assert.equal(view._timelineMapView.contextKey, tlVp.contextKey);
    assert.equal(view._timelineMapView.isUserControlled, true);

    curVp = zeroVp;
    view._activeTab = 'hotels'; renderMapsMod.captureActiveMapViewportsForView(view);
    view._activeTab = 'food'; renderMapsMod.captureActiveMapViewportsForView(view);
    view._activeTab = 'days'; renderMapsMod.captureActiveMapViewportsForView(view);

    // 2. syncHotelMapForView
    renderMapsMod.syncHotelMapForView({ ...view, _plan: null });
    renderMapsMod.syncHotelMapForView({ ...view, _activeTab: 'hotels', querySelector: () => null });
    view._activeTab = 'hotels'; view._hotelMapView = null; curVp = hotelVp;
    renderMapsMod.syncHotelMapForView(view);
    assert.ok(view._hotelCache.getActiveBounds());
    assert.equal(fakeMap.setHotelsCalls[0][2], true);
    view._priceMode = 'group';
    view._hotelMapView = { destinationKey: 'shanghai', lat: 31.2, lng: 121.4, zoom: 13, isAreaDirty: false };
    renderMapsMod.syncHotelMapForView(view);
    assert.equal(fakeMap.setHotelsCalls[1][2], false);
    rafQueue.splice(0).forEach(fn => fn());

    // 3. syncTripAndTimelineMapsForView: train route, food, play, map
    view._activeTab = 'flights';
    renderMapsMod.syncTripAndTimelineMapsForView({ ...view, querySelector: () => null });
    renderMapsMod.syncTripAndTimelineMapsForView(view);
    assert.equal(fakeMap.setMapDataCalls.length, 1);
    view._activeFlightLeg = 'return'; view._focusedTrainId = 'tr-2';
    renderMapsMod.syncTripAndTimelineMapsForView(view);
    renderMapsMod.syncTripAndTimelineMapsForView({ ...view, _plan: { ...plan, trains: undefined, returnTrains: undefined } });
    view._activeFlightLeg = 'outbound';
    renderMapsMod.syncTripAndTimelineMapsForView({ ...view, _plan: { ...plan, trains: undefined, returnTrains: undefined } });
    view._focusedTrainId = 'missing-train';
    renderMapsMod.syncTripAndTimelineMapsForView(view);

    view._activeTab = 'food';
    renderMapsMod.syncTripAndTimelineMapsForView({ ...view, querySelector: () => null });
    view._tripMapView = { destinationKey: 'shanghai', lat: 31.23, lng: 121.47, zoom: 14 };
    view._activeBoundsBySurface = { food: { south: 31, north: 32, west: 121, east: 122 } };
    renderMapsMod.syncTripAndTimelineMapsForView(view);
    renderMapsMod.syncTripAndTimelineMapsForView({ ...view, _plan: { ...plan, request: { ...plan.request, destination: '', adults: 0, children: 0 } } });
    view._activeTab = 'play'; view._tripMapView = null; view._priceMode = 'perPerson';
    renderMapsMod.syncTripAndTimelineMapsForView(view);
    view._activeTab = 'map'; view._activeAreaBySurface = { map: '' }; view._activeBoundsBySurface = {};
    renderMapsMod.syncTripAndTimelineMapsForView(view);
    rafQueue.splice(0).forEach(fn => fn());

    // 4. syncTripAndTimelineMapsForView on 'days': first call reveals exact contextKey, then matching contextKey preserves view
    view._activeTab = 'days';
    renderMapsMod.syncTripAndTimelineMapsForView({ ...view, _plan: null });
    fakeMap.setMapDataCalls.length = 0; fakeMap.invalidateCalls.length = 0; rafQueue.length = 0;
    renderMapsMod.syncTripAndTimelineMapsForView(view);
    const actualDay4CtxKey = tripMapBaseMod.buildMapViewportContextKey(fakeMap.setMapDataCalls[0][0]);

    view._timelineMapView = { contextKey: actualDay4CtxKey, lat: 30.75, lng: 120.75, zoom: 11, isUserControlled: true };
    fakeMap.setMapDataCalls.length = 0; fakeMap.invalidateCalls.length = 0; rafQueue.length = 0;
    renderMapsMod.syncTripAndTimelineMapsForView(view);
    assert.equal(fakeMap.setMapDataCalls[0][1], false, 'matching contextKey sets shouldAutoFit=false');
    assert.equal(fakeMap.setMapDataCalls[0][2], view._timelineMapView);
    rafQueue.splice(0).forEach(fn => fn());
    assert.equal(fakeMap.invalidateCalls[0].fitBounds, false);

    // Switch Day 4 -> Day 5 clears stale _timelineMapView & auto-fits Day 5
    view._activeDay = 5;
    fakeMap.setMapDataCalls.length = 0; fakeMap.invalidateCalls.length = 0; rafQueue.length = 0;
    renderMapsMod.syncTripAndTimelineMapsForView(view);
    assert.equal(view._timelineMapView, null);
    assert.equal(fakeMap.setMapDataCalls[0][1], true, 'day change sets shouldAutoFit=true');
    assert.equal(fakeMap.setMapDataCalls[0][2], null);
    rafQueue.splice(0).forEach(fn => fn());
    assert.equal(fakeMap.invalidateCalls[0].fitBounds, true);

    // Active day 0 with empty destination fallback & missing adults/children
    view._activeDay = 0;
    renderMapsMod.syncTripAndTimelineMapsForView({
        ...view,
        _plan: { ...plan, request: { ...plan.request, destination: '', adults: 0, children: 0 } }
    });
    renderMapsMod.syncHotelMapForView({
        ...view, _activeTab: 'hotels',
        _plan: { ...plan, request: { ...plan.request, adults: 0, children: 0 } }
    });
});
