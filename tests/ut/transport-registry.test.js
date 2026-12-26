'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

function loadTs(relPath) {
    return require('../helpers/ts-resolve-hook.cjs').loadTsModule(path.resolve(__dirname, '../..', relPath));
}

test('TransportRegistry registers flight and train (active) and bus (coming soon)', async () => {
    const flightMod = await loadTs('src/features/transport/domain/flight-transport.strategy.ts');
    const regMod = await loadTs('src/features/transport/domain/transport-registry.ts');
    regMod.TransportRegistry.register(flightMod.flightTransportStrategy);
    regMod.TransportRegistry.register(flightMod.trainTransportStrategy);
    regMod.TransportRegistry.register(flightMod.busTransportStrategy);

    const list = regMod.TransportRegistry.list();
    assert.equal(list.length, 3);
    assert.equal(regMod.TransportRegistry.get('flight').available, true);
    assert.equal(regMod.TransportRegistry.get('train').available, true);
    assert.equal(regMod.TransportRegistry.get('bus').available, false);
});

test('flight strategy returns 18-25 unselected flights per leg and serverless plan starts at 0 VND', async () => {
    const factory = await loadTs('src/features/itinerary/domain/plan.factory.ts');
    const validator = await loadTs('src/features/trip-form/domain/trip-form.validator.ts');
    const req = {
        ...validator.createDefaultTripRequest('vi'),
        origin: 'TP. Hồ Chí Minh',
        destination: 'Thượng Hải'
    };
    const plan = factory.createServerlessTripPlan(req, 'vi');

    assert.ok(plan.flights.length >= 18 && plan.flights.length <= 25, `outbound=${plan.flights.length}`);
    assert.ok(plan.returnFlights.length >= 18 && plan.returnFlights.length <= 25, `return=${plan.returnFlights.length}`);
    assert.equal(plan.flights.some(f => f.selected), false);
    assert.equal(plan.returnFlights.some(f => f.selected), false);
    assert.equal(plan.hotels.some(h => h.selected), false);
    assert.equal(plan.budget.totalVnd, 0);
    assert.equal(plan.budget.perPersonVnd, 0);
    assert.equal('notebookNotes' in plan.request, false);
});
