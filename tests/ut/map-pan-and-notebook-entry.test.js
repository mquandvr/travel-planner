'use strict';

const test = require('node:test');
const { afterEach } = test;
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');
const ROOT = process.cwd();

const origDocument = globalThis.document;
const origResizeObserver = globalThis.ResizeObserver;

afterEach(() => {
    globalThis.document = origDocument;
    globalThis.ResizeObserver = origResizeObserver;
});

function createFakeStage() {
    const listeners = new Map();
    const layers = [{ style: { transform: '' } }, { style: { transform: '' } }];
    return {
        layers,
        classList: { remove() {} },
        setPointerCapture() {},
        addEventListener(type, fn, opts) {
            if (!listeners.has(type)) listeners.set(type, new Set());
            const set = listeners.get(type);
            set.add(fn);
            if (opts && opts.signal) {
                if (opts.signal.aborted) set.delete(fn);
                else opts.signal.addEventListener('abort', () => set.delete(fn), { once: true });
            }
        },
        dispatch(type, evt) {
            const set = listeners.get(type);
            if (!set) return;
            for (const fn of Array.from(set)) fn(evt);
        },
        listenerCount(type) {
            return listeners.get(type)?.size || 0;
        }
    };
}

test('bindMapPanGesture cleans up via AbortSignal, ignores secondary fingers & sub-threshold drags, and preserves Web Mercator math', async () => {
    const { bindMapPanGesture, latLngToWorld, worldToLatLng } = await loadTsModule(path.join(ROOT, 'src/common/ui/map-viewport.helper.ts'));
    const stage = createFakeStage();
    const commits = [];
    const states = [];
    let abortCtrl = null;

    const rebind = () => {
        abortCtrl?.abort();
        abortCtrl = new AbortController();
        bindMapPanGesture(stage, {
            ignoreSelector: 'button, .tp-map-popup',
            getPanLayers: () => stage.layers,
            thresholdPx: 3,
            signal: abortCtrl.signal,
            onStateChange: (isDragging, hasDragMoved) => states.push({ isDragging, hasDragMoved }),
            onPanCommit: (dx, dy) => {
                commits.push({ dx, dy });
                rebind();
            }
        });
    };

    rebind();

    // Ignored interactive target must not start a drag
    stage.dispatch('pointerdown', { pointerId: 9, clientX: 10, clientY: 10, target: { closest: sel => sel.includes('button') } });
    stage.dispatch('pointermove', { pointerId: 9, clientX: 80, clientY: 80 });
    stage.dispatch('pointerup', { pointerId: 9, clientX: 80, clientY: 80, target: null });
    assert.equal(commits.length, 0);

    // Sub-threshold movement cancels without committing
    stage.dispatch('pointerdown', { pointerId: 8, clientX: 50, clientY: 50, target: null });
    stage.dispatch('pointermove', { pointerId: 8, clientX: 51, clientY: 51 });
    stage.dispatch('pointercancel', { pointerId: 8 });
    assert.equal(commits.length, 0);

    // Perform 5 consecutive 40px drags; each drag MUST fire onPanCommit exactly ONCE
    for (let i = 0; i < 5; i++) {
        assert.equal(stage.listenerCount('pointerdown'), 1, `cycle ${i}: expected 1 pointerdown listener`);
        assert.equal(stage.listenerCount('pointerup'), 1, `cycle ${i}: expected 1 pointerup listener`);
        stage.dispatch('pointerdown', { pointerId: 1, clientX: 200, clientY: 200, target: null });
        stage.dispatch('pointerdown', { pointerId: 2, clientX: 10, clientY: 10, target: null });
        stage.dispatch('pointermove', { pointerId: 2, clientX: 500, clientY: 500 });
        stage.dispatch('pointermove', { pointerId: 1, clientX: 240, clientY: 170 });
        stage.dispatch('pointerup', { pointerId: 1, clientX: 240, clientY: 170, target: null });
        assert.equal(stage.layers[0].style.transform, '', 'pan layer transform must reset before commit');
    }

    assert.equal(commits.length, 5, '5 drags must produce exactly 5 linear pan commits (no exponential drift)');
    for (const c of commits) assert.deepEqual(c, { dx: 40, dy: -30 });
    assert.ok(states.some(s => s.isDragging && s.hasDragMoved));

    // Abort (unmount) must remove all listeners cleanly
    abortCtrl.abort();
    assert.equal(stage.listenerCount('pointerdown'), 0);
    assert.equal(stage.listenerCount('pointermove'), 0);
    assert.equal(stage.listenerCount('pointerup'), 0);
    assert.equal(stage.listenerCount('pointercancel'), 0);

    // Exact Web Mercator round-trip check (Shanghai ~31.2304, 121.4737)
    const world = latLngToWorld(31.2304, 121.4737, 13);
    const back = worldToLatLng(world.x, world.y, 13);
    assert.ok(Math.abs(back.lat - 31.2304) < 1e-6);
    assert.ok(Math.abs(back.lng - 121.4737) < 1e-6);
});

test('TripMapBase and HotelMapBase invalidateSize({ pan: false }) preserve center during drag/resize and disconnectedCallback cleans observers & listeners', async () => {
    const { TripMapBase } = await loadTsModule(path.join(ROOT, 'src/features/map/ui/trip-map.base.ts'));
    const { HotelMapBase } = await loadTsModule(path.join(ROOT, 'src/features/hotel/ui/hotel-map.base.ts'));

    const removedDocListeners = [];
    globalThis.document = {
        addEventListener() {},
        removeEventListener(type, fn) { removedDocListeners.push({ type, fn }); }
    };

    for (const [label, BaseCls, stageSel, obsProp] of [
        ['TripMapBase', TripMapBase, '.tp-map-stage', '_resizeObserver'],
        ['HotelMapBase', HotelMapBase, '.tp-hmap-stage', '_resizeObs']
    ]) {
        let renderCalls = 0;
        let obsDisconnected = false;
        let envDetached = false;
        let stageRect = { width: 720, height: 540 };

        class TestMap extends BaseCls {
            querySelector(sel) {
                if (sel === stageSel) return { getBoundingClientRect: () => stageRect };
                return null;
            }
            renderView() { renderCalls++; }
            buildMarkup() { return ''; }
        }

        const map = new TestMap();
        map.setView(31.2304, 121.4737, 14);
        const pointerHandler = () => {};
        map.handleDocumentPointerDown = pointerHandler;
        map[obsProp] = { disconnect() { obsDisconnected = true; } };
        map._eventsAbort = new AbortController();
        map._precacheAbort = new AbortController();
        map._detachEnvListeners = () => { envDetached = true; };

        // 1. While user is dragging, invalidateSize({ pan: false }) MUST bail out without touching center or re-rendering
        map._isDragging = true;
        stageRect = { width: 880, height: 600 };
        map.invalidateSize({ pan: false });
        assert.equal(renderCalls, 0, `${label}: must not render while dragging`);
        assert.deepEqual(
            { lat: map.getViewportState().lat, lng: map.getViewportState().lng, zoom: map.getViewportState().zoom },
            { lat: 31.2304, lng: 121.4737, zoom: 14 },
            `${label}: center must not drift while dragging`
        );

        // 2. When not dragging, invalidateSize({ pan: false }) updates dimensions and renders WITHOUT resetting center
        map._isDragging = false;
        map.invalidateSize({ pan: false });
        assert.equal(renderCalls, 1, `${label}: should re-render after real size change`);
        assert.equal(map.getViewportState().lat, 31.2304, `${label}: lat must stay centered on resize`);
        assert.equal(map.getViewportState().lng, 121.4737, `${label}: lng must stay centered on resize`);
        assert.equal(map.getViewportState().zoom, 14, `${label}: zoom must stay unchanged on resize`);

        // 3. Tiny sub-4px resize jitter does not trigger unnecessary re-render
        stageRect = { width: 882, height: 602 };
        map.invalidateSize({ pan: false });
        assert.equal(renderCalls, 1, `${label}: <=4px resize delta should be ignored`);

        // 4. disconnectedCallback cleans ResizeObserver, document pointerdown listener, AbortControllers, and env listeners
        const evSig = map._eventsAbort.signal;
        const pcSig = map._precacheAbort.signal;
        map.disconnectedCallback();
        assert.equal(obsDisconnected, true, `${label}: ResizeObserver must disconnect`);
        assert.equal(map[obsProp], null, `${label}: observer ref must be nulled`);
        assert.equal(evSig.aborted, true, `${label}: _eventsAbort must be aborted`);
        assert.equal(pcSig.aborted, true, `${label}: _precacheAbort must be aborted`);
        assert.equal(envDetached, true, `${label}: env listeners must be detached`);
        assert.equal(map.handleDocumentPointerDown, null);
        assert.ok(removedDocListeners.some(item => item.type === 'pointerdown' && item.fn === pointerHandler));
    }
});

test('NotebookLM trigger button is unified to a Single Entry Point in page-tools and removed from header bar and all 4 sub-tabs', () => {
    const removedFiles = [
        'src/features/itinerary/ui/elements/trip-header-bar.ts',
        'src/features/transport/ui/flights.renderer.ts',
        'src/features/transport/ui/train-section.renderer.ts',
        'src/features/hotel/ui/hotel-toolbar.renderer.ts',
        'src/features/itinerary/ui/renderers/place-category-picker.renderer.ts',
        'src/features/itinerary/ui/elements/selection-summary-strip.ts'
    ];
    for (const rel of removedFiles) {
        const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
        assert.doesNotMatch(src, /renderNotebookTriggerButton/, `${rel} must not render duplicate NotebookLM button`);
        assert.doesNotMatch(src, /data-open-notebook/, `${rel} must not contain duplicate data-open-notebook trigger`);
        assert.doesNotMatch(src, /btn-header-notebook/, `${rel} must not contain removed #btn-header-notebook trigger`);
    }

    const toolsMarkupSrc = fs.readFileSync(path.join(ROOT, 'src/app/pages/page-tools.markup.ts'), 'utf8');
    assert.match(toolsMarkupSrc, /id="tools-btn-notebook"/, 'page-tools.markup must host the single #tools-btn-notebook entry point');
    assert.match(toolsMarkupSrc, /data-open-notebook="\$\{escapeHtml\(tripCtx\.notebookScope\)\}"/, 'page-tools must preserve smart notebookScope');

    const viewSrc = fs.readFileSync(path.join(ROOT, 'src/features/itinerary/ui/itinerary-view.element.ts'), 'utf8');
    assert.match(viewSrc, /notebookScope:\s*resolveHeaderNotebookScope\(resolveEffectiveTab\(this\)\)/, 'itinerary-view must sync smart notebookScope to tools context');
});
