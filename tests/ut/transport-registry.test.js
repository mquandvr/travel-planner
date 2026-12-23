'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const esbuild = require('esbuild');

function loadTs(relPath) {
    const abs = path.join(__dirname, '..', '..', relPath);
    const out = esbuild.buildSync({
        entryPoints: [abs],
        bundle: true,
        write: false,
        format: 'cjs',
        platform: 'node'
    });
    const mod = { exports: {} };
    new Function('exports', 'require', 'module', out.outputFiles[0].text)(mod.exports, require, mod);
    return mod.exports;
}

test('TransportRegistry registers flight and train (active) and bus (coming soon)', () => {
    const flightMod = loadTs('src/features/transport/domain/flight-transport.strategy.ts');
    const regMod = loadTs('src/features/transport/domain/transport-registry.ts');
    regMod.TransportRegistry.register(flightMod.flightTransportStrategy);
    regMod.TransportRegistry.register(flightMod.trainTransportStrategy);
    regMod.TransportRegistry.register(flightMod.busTransportStrategy);

    const list = regMod.TransportRegistry.list();
    assert.equal(list.length, 3);
    assert.equal(regMod.TransportRegistry.get('flight').available, true);
    assert.equal(regMod.TransportRegistry.get('train').available, true);
    assert.equal(regMod.TransportRegistry.get('bus').available, false);
});

test('flight strategy returns 18-25 unselected flights per leg and serverless plan starts at 0 VND', () => {
    const factory = loadTs('src/features/itinerary/domain/plan.factory.ts');
    const validator = loadTs('src/features/trip-form/domain/trip-form.validator.ts');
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
