'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '..', '..');

test('TripEditMethods.applyInlineTripEdit scales trains and returnTrains prices when guest count changes', async () => {
    const { TripEditMethods } = await loadTsModule(path.join(ROOT, 'src/features/itinerary/ui/controllers/trip-edit.controller.ts'));
    const { TripMergeMethods } = await loadTsModule(path.join(ROOT, 'src/features/itinerary/ui/controllers/trip-merge.controller.ts'));
    const { createServerlessTripPlan } = await loadTsModule(path.join(ROOT, 'src/features/itinerary/domain/plan.factory.ts'));

    const base = createServerlessTripPlan({
        origin: 'TP. Hồ Chí Minh', destination: 'Đà Nẵng',
        departDate: '2026-08-01', returnDate: '2026-08-03', days: 3,
        adults: 2, children: 0, flightCabin: '', flightTime: 'any', directOnly: false,
        flightNotes: '', hotelStars: 'any', hotelRooms: 1, tripStyle: 'balanced', extraNotes: '', lang: 'vi'
    }, 'vi');

    base.trains = [{ ...base.flights[0], id: 'tr-out-1', mode: 'train', estimatedPriceVnd: 2000000, selected: true }];
    base.returnTrains = [{ ...base.flights[0], id: 'tr-ret-1', mode: 'train', estimatedPriceVnd: 2200000, selected: true }];

    const values = {
        '#tp-inline-origin': 'TP. Hồ Chí Minh',
        '#tp-inline-dest': 'Đà Nẵng',
        '#tp-inline-depart-display': '01/08/2026',
        '#tp-inline-return-display': '03/08/2026',
        '#tp-inline-depart': '2026-08-01',
        '#tp-inline-return': '2026-08-03',
        '#tp-inline-adults': '4',
        '#tp-inline-children': '0'
    };

    let emitted = null;
    const fakeHost = {
        _plan: base,
        _routes: [],
        _isEditingTripBar: true,
        _inlineCal: { isOpen: false, picking: 'depart', viewYear: 2026, viewMonth: 7 },
        querySelector: sel => (sel in values ? { value: values[sel] } : null),
        getPlaces: () => base.places,
        buildTripHeadline: TripMergeMethods.prototype.buildTripHeadline,
        buildTripSummary: TripMergeMethods.prototype.buildTripSummary,
        recalcFlightHotelBudget: TripMergeMethods.prototype.recalcFlightHotelBudget,
        dispatchEvent: ev => { emitted = ev.detail; return true; }
    };

    const ok = TripEditMethods.prototype.applyInlineTripEdit.call(fakeHost);
    assert.equal(ok, true);
    assert.ok(emitted && emitted.plan, 'Should emit tp:inline-loading-update with scaled plan');
    assert.equal(emitted.plan.trains[0].estimatedPriceVnd, 4000000);
    assert.equal(emitted.plan.returnTrains[0].estimatedPriceVnd, 4400000);

    // Cover shouldRefreshFlights branches: dates unchanged with short flights/returnFlights
    const oneOut = { ...base, flights: [base.flights[0]], returnFlights: [base.flights[0]] };
    TripEditMethods.prototype.applyInlineTripEdit.call({ ...fakeHost, _plan: oneOut });
    assert.equal(emitted.shouldRefreshFlights, true);
    const twoOutOneRet = { ...base, flights: [base.flights[0], { ...base.flights[0], id: 'f2' }], returnFlights: [base.flights[0]] };
    TripEditMethods.prototype.applyInlineTripEdit.call({ ...fakeHost, _plan: twoOutOneRet });
    assert.equal(emitted.shouldRefreshFlights, true);
    const twoOutTwoRet = { ...base, flights: [base.flights[0], { ...base.flights[0], id: 'f2' }], returnFlights: [base.flights[0], { ...base.flights[0], id: 'r2' }] };
    TripEditMethods.prototype.applyInlineTripEdit.call({ ...fakeHost, _plan: twoOutTwoRet });
    assert.equal(emitted.shouldRefreshFlights, false);
    const prevRet = values['#tp-inline-return-display'];
    values['#tp-inline-return-display'] = '04/08/2026';
    values['#tp-inline-return'] = '2026-08-04';
    TripEditMethods.prototype.applyInlineTripEdit.call({ ...fakeHost, _plan: twoOutTwoRet });
    assert.equal(emitted.shouldRefreshFlights, true);
    values['#tp-inline-return-display'] = prevRet;
    values['#tp-inline-return'] = '2026-08-03';
});

test('deleteTripOfflinePackage removes stored trip offline package cleanly', async () => {
    const offlinePkg = await loadTsModule(path.join(ROOT, 'src/services/offline-package.service.ts'));
    offlinePkg.clearOfflinePackageMemoryCache();
    await offlinePkg.saveOfflinePackageRecord({
        tripId: 'trip-del-1', savedAt: new Date().toISOString(), destination: 'Da Nang',
        planJson: '{}', routeCoords: [], imageBlobs: {}, tileBlobs: {}, totalBytes: 2
    });
    assert.ok(await offlinePkg.loadTripOfflinePackage('trip-del-1'));
    await offlinePkg.deleteTripOfflinePackage('trip-del-1');
    assert.equal(await offlinePkg.loadTripOfflinePackage('trip-del-1'), null);
});

test('keep-alive panes, nested select Escape, map gallery delegation, NotebookLM timeline nav, and resetTransientUiState stay synchronized', async () => {
    const offlineUiSrc = fs.readFileSync(path.join(ROOT, 'src/features/map/ui/map-offline-ui.helper.ts'), 'utf8');
    assert.equal((offlineUiSrc.match(/data-canonical-id="btn-map-offline-dl"/g) || []).length >= 4, true);
    assert.ok(offlineUiSrc.includes("'data-canonical-id': 'btn-map-offline-cancel'"));

    const popoverSrc = fs.readFileSync(path.join(ROOT, 'src/common/ui/popover-menu.ts'), 'utf8');
    const fsViewSrc = fs.readFileSync(path.join(ROOT, 'src/common/ui/trip-fullscreen-view.ts'), 'utf8');
    assert.ok(popoverSrc.includes('.tp-cselect-wrap.is-open'));
    assert.ok(fsViewSrc.includes('.tp-cselect-wrap.is-open'));

    const bindHotelsSrc = fs.readFileSync(path.join(ROOT, 'src/features/itinerary/ui/bindings/bind-hotels.ts'), 'utf8');
    assert.ok(bindHotelsSrc.includes("closest('[data-open-detail-hotel]')"));
    assert.equal(bindHotelsSrc.includes('tp-hotel-gallery-dialog'), false);
    assert.equal(bindHotelsSrc.includes('data-open-gallery-id'), false);

    const bindNbImportSrc = fs.readFileSync(path.join(ROOT, 'src/features/itinerary/ui/bindings/bind-notebook-import.helper.ts'), 'utf8');
    assert.ok(bindNbImportSrc.includes("new CustomEvent('tp:open-timeline-view'"));

    const bindTimelineSrc = fs.readFileSync(path.join(ROOT, 'src/features/itinerary/ui/bindings/bind-timeline.ts'), 'utf8');
    const bindPlacesSrc = fs.readFileSync(path.join(ROOT, 'src/features/itinerary/ui/bindings/bind-places.ts'), 'utf8');
    assert.ok(bindTimelineSrc.includes("['food', 'play', 'map']"));
    assert.ok(bindPlacesSrc.includes("['food', 'play', 'map']"));

    const calSrc = fs.readFileSync(path.join(ROOT, 'src/features/itinerary/ui/controllers/calendar.controller.ts'), 'utf8');
    assert.ok(calSrc.includes('{ signal: sig }'));

    const { PlanStateMethods } = await loadTsModule(path.join(ROOT, 'src/features/itinerary/ui/controllers/plan-state.controller.ts'));
    const fakeView = { _tripMapView: { destinationKey: 'x', lat: 1, lng: 2, zoom: 13 } };
    PlanStateMethods.prototype.resetTransientUiState.call(fakeView);
    assert.equal(fakeView._tripMapView, null, 'resetTransientUiState must clear stale _tripMapView');
});
