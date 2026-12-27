'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
let mapViewport;

test.before(async () => {
    mapViewport = await loadTsModule(path.join(ROOT, 'src/common/ui/map-viewport.helper.ts'));
});

function makeClassList(init = []) {
    const s = new Set(init);
    return { add: c => s.add(c), remove: c => s.delete(c), contains: c => s.has(c) };
}

test('map-viewport.helper covers world projection roundtrip and 100% of bindMapPanGesture branches', () => {
    const w = mapViewport.latLngToWorld(16.06, 108.22, 12);
    const back = mapViewport.worldToLatLng(w.x, w.y, 12);
    assert.ok(Math.abs(back.lat - 16.06) < 0.001 && Math.abs(back.lng - 108.22) < 0.001);

    const layer = { style: {} };
    const stageListeners = new Map();
    const stage = {
        classList: makeClassList(['is-dragging']),
        setPointerCapture: () => { throw new Error('synthetic'); },
        addEventListener: (t, fn) => stageListeners.set(t, fn)
    };
    const commits = [];
    let taps = 0;
    const ac = new AbortController();
    mapViewport.bindMapPanGesture(stage, {
        ignoreSelector: '.ignore',
        getPanLayers: () => [layer],
        shouldUseManhattanThreshold: true,
        signal: ac.signal,
        onStateChange: () => {},
        onPanCommit: (dx, dy) => commits.push([dx, dy]),
        onTapWithoutMove: () => { taps++; }
    });

    stageListeners.get('pointerdown')({ pointerId: 1, clientX: 0, clientY: 0, target: { closest: () => ({}) } });
    stageListeners.get('pointermove')({ pointerId: 1, clientX: 20, clientY: 20 });
    stageListeners.get('pointerup')({ pointerId: 1 });

    stageListeners.get('pointerdown')({ pointerId: 1, clientX: 10, clientY: 10, target: { closest: () => null } });
    stageListeners.get('pointerdown')({ pointerId: 2, clientX: 10, clientY: 10, target: { closest: () => null } });
    stageListeners.get('pointermove')({ pointerId: 1, clientX: 11, clientY: 11 });
    stageListeners.get('pointerup')({ pointerId: 2 });
    stageListeners.get('pointerup')({ pointerId: 1 });
    assert.equal(taps, 1);

    stageListeners.get('pointerdown')({ pointerId: 3, clientX: 10, clientY: 10, target: null });
    stageListeners.get('pointermove')({ pointerId: 3, clientX: 30, clientY: 40 });
    stageListeners.get('pointermove')({ pointerId: 3, clientX: 35, clientY: 45 });
    stageListeners.get('pointerup')({ pointerId: 3 });
    assert.deepEqual(commits, [[25, 35]]);

    stageListeners.get('pointerdown')({ pointerId: 4, clientX: 0, clientY: 0, target: null });
    stageListeners.get('pointercancel')({ pointerId: 99 });
    stageListeners.get('pointercancel')({ pointerId: 4 });
    assert.equal(stage.classList.contains('is-dragging'), false);

    const stage2Listeners = new Map();
    mapViewport.bindMapPanGesture(
        { classList: makeClassList(), addEventListener: (t, fn) => stage2Listeners.set(t, fn) },
        { ignoreSelector: '.x', getPanLayers: () => [layer], onStateChange: () => {}, onPanCommit: () => {} }
    );
    stage2Listeners.get('pointerdown')({ pointerId: 1, clientX: 0, clientY: 0, target: null });
    stage2Listeners.get('pointermove')({ pointerId: 1, clientX: 1, clientY: 1 });
    stage2Listeners.get('pointerup')({ pointerId: 1 });
});
