'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');

test('brand-agnostic custom elements exist and follow <= 300 line ceiling', () => {
    const files = [
        'src/core/ui/base-element.ts',
        'src/core/ui/app-shell.ts',
        'src/common/ui/trip-fullscreen-view.ts',
        'src/common/ui/trip-fullscreen-view.css',
        'src/common/place-address-service.ts',
        'src/common/ui/trip-place-actions.ts',
        'src/common/ui/trip-place-actions.css',
        'src/common/ui/trip-place-card.ts',
        'src/common/ui/trip-place-card.css',
        'src/common/ui/trip-item-card.ts',
        'src/common/ui/trip-item-card.css',
        'src/common/ui/trip-filter-bar.ts',
        'src/common/ui/dom-morph.helper.ts',
        'src/features/itinerary/ui/elements/live-clock.ts',
        'src/features/itinerary/ui/elements/budget-summary.ts',
        'src/features/itinerary/ui/elements/map-panel.ts',
        'src/features/itinerary/ui/elements/trip-header-bar.ts',
        'src/features/itinerary/ui/elements/trip-plan-tabs.ts',
        'src/features/itinerary/ui/elements/selection-summary-strip.ts',
        'src/features/itinerary/ui/controllers/keep-alive.helper.ts'
    ];
    for (const rel of files) {
        const full = path.join(ROOT, rel);
        assert.equal(fs.existsSync(full), true, `Missing ${rel}`);
        const lineCount = fs.readFileSync(full, 'utf8').split(/\r?\n/).length;
        assert.equal(lineCount <= 300, true, `${rel} exceeds 300 lines (${lineCount})`);
        assert.equal(/(?:duhi|travel-planner)/i.test(path.basename(rel)), false, `${rel} contains brand name`);
    }
});

test('BaseElement runtime lifecycle cleans abort signal, runs subscribeSlice diffing, and patches text/attributes', async () => {
    const { BaseElement } = await loadTsModule(path.join(ROOT, 'src/core/ui/base-element.ts'));

    let mountCount = 0;
    let unmountCount = 0;
    let sliceEvents = [];
    const attrs = new Map();
    const fakeChild = { textContent: 'old' };

    class SampleElement extends BaseElement {
        dataset = {};
        firstChild = null;
        querySelector(sel) { return sel === '.lbl' ? fakeChild : null; }
        getAttribute(k) { return attrs.get(k) ?? null; }
        setAttribute(k, v) { attrs.set(k, String(v)); }
        removeAttribute(k) { attrs.delete(k); }
        hasAttribute(k) { return attrs.has(k); }
        onMount() { mountCount++; }
        onUnmount() { unmountCount++; }
        runHelpers() {
            this.patchText('.lbl', 'updated');
            this.toggleAttr(this, 'data-active', true, '1');
            this.toggleAttr(this, 'data-disabled', false);
        }
        watch(bus) {
            this.subscribeSlice(bus, 'count-change', detail => sliceEvents.push(detail));
        }
        getSignal() { return this.signal; }
    }

    const bus = new EventTarget();
    const el = new SampleElement();
    el.connectedCallback();
    assert.equal(mountCount, 1);
    const sig = el.getSignal();
    assert.equal(sig.aborted, false);

    el.runHelpers();
    assert.equal(fakeChild.textContent, 'updated');
    assert.equal(attrs.get('data-active'), '1');
    assert.equal(attrs.has('data-disabled'), false);

    el.watch(bus);
    bus.dispatchEvent(new CustomEvent('count-change', { detail: { count: 2 } }));
    assert.deepEqual(sliceEvents, [{ count: 2 }]);

    el.disconnectedCallback();
    assert.equal(unmountCount, 1);
    assert.equal(sig.aborted, true);
    bus.dispatchEvent(new CustomEvent('count-change', { detail: { count: 3 } }));
    assert.equal(sliceEvents.length, 1, 'subscribeSlice must stop listening after disconnect');
});

test('standardized custom elements render valid Light-DOM markup and keep-alive syncActivePaneIds prevents duplicate IDs', async () => {
    const fsMod = await loadTsModule(path.join(ROOT, 'src/common/ui/trip-fullscreen-view.ts'));
    const popHtml = fsMod.renderFullscreenPopoverView({
        id: 'tp-test-pop',
        triggerClass: 'tp-gf-select tp-pop-trigger',
        triggerHtml: '<span>Budget</span>',
        title: 'Ngân sách',
        backLabel: 'Quay lại',
        doneLabel: 'Áp dụng',
        bodyHtml: '<p>Controls</p>'
    });
    assert.match(popHtml, /<details class="tp-filter-pop" id="tp-test-pop">/);
    assert.match(popHtml, /<trip-fullscreen-view class="tp-filter-pop-body" mode="popover"/);
    assert.match(popHtml, /class="tp-fs-back-btn" data-fs-close="1"/);
    assert.match(popHtml, /class="btn btn-accent tp-fs-done-btn" data-fs-close="1"/);

    const closeBtnHtml = fsMod.renderAdaptiveDialogCloseButton({
        id: 'btn-nb-close',
        closeAriaLabel: 'Đóng',
        backLabel: 'Quay lại'
    });
    assert.match(closeBtnHtml, /id="btn-nb-close"/);
    assert.match(closeBtnHtml, /tp-fs-mobile-back/);
    assert.match(closeBtnHtml, /tp-fs-desktop-close/);

    const filterGroupMod = await loadTsModule(path.join(ROOT, 'src/common/ui/filter-chip-group.ts'));
    const filterHtml = filterGroupMod.renderFilterChipGroup({
        items: [{ key: 'all', label: 'Tất cả', count: 5 }],
        activeValue: 'all',
        ariaLabel: 'Filter'
    });
    assert.match(filterHtml, /<trip-filter-bar active-value="all">/);
    assert.match(filterHtml, /data-chip-key="all"/);

    const keepAliveMod = await loadTsModule(path.join(ROOT, 'src/features/itinerary/ui/controllers/keep-alive.helper.ts'));
    const plannerPanesHtml = keepAliveMod.buildKeepAliveContainersHtml('workspace');
    for (const tab of ['flights', 'hotels', 'food', 'play', 'map', 'sources']) {
        assert.match(plannerPanesHtml, new RegExp(`data-keep-alive-tab="${tab}"`));
    }
    assert.doesNotMatch(plannerPanesHtml, /data-keep-alive-tab="days"/);
    assert.equal(keepAliveMod.resolveEffectiveTab({ _viewMode: 'workspace', _activeTab: 'map' }), 'map');
    assert.equal(keepAliveMod.resolveEffectiveTab({ _viewMode: 'workspace', _activeTab: 'sources' }), 'sources');
    assert.equal(keepAliveMod.resolveEffectiveTab({ _viewMode: 'timeline', _activeTab: 'sources' }), 'sources');
    const timelinePanesHtml = keepAliveMod.buildKeepAliveContainersHtml('timeline');
    for (const tab of ['days', 'sources']) {
        assert.match(timelinePanesHtml, new RegExp(`data-keep-alive-tab="${tab}"`));
    }
    assert.doesNotMatch(timelinePanesHtml, /data-keep-alive-tab="budget"/);

    // Verify syncActivePaneIds activates canonical IDs ONLY on visible pane and strips them from hidden panes
    const makeCanonicalNode = (id) => {
        const node = {
            id,
            dataset: { canonicalId: id },
            getAttribute(k) { return k === 'data-canonical-id' ? this.dataset.canonicalId : (k === 'id' ? this.id : null); },
            setAttribute(k, v) { if (k === 'id') this.id = v; if (k === 'data-canonical-id') this.dataset.canonicalId = v; },
            removeAttribute(k) { if (k === 'id') this.id = ''; }
        };
        return node;
    };
    const foodMap = makeCanonicalNode('el-trip-map');
    const playMap = makeCanonicalNode('el-trip-map');
    const makePane = (tab, nodes) => ({
        dataset: { keepAliveTab: tab },
        hidden: tab !== 'food',
        querySelector: () => null,
        querySelectorAll: () => nodes
    });
    const fakePanel = {
        querySelectorAll: () => [makePane('food', [foodMap]), makePane('play', [playMap])]
    };
    keepAliveMod.syncActivePaneIds(fakePanel, 'food');
    assert.equal(foodMap.id, 'el-trip-map');
    assert.equal(playMap.id, 'el-trip-map-play');
    keepAliveMod.syncActivePaneIds(fakePanel, 'play');
    assert.equal(foodMap.id, 'el-trip-map-food');
    assert.equal(playMap.id, 'el-trip-map');
});

test('all 4 item domains use <trip-item-card> and check-patterns guards remain active', () => {
    const cardUsers = [
        'src/features/transport/domain/flight-transport.renderer.ts',
        'src/features/transport/domain/train-transport.renderer.ts',
        'src/features/hotel/ui/hotel-card.renderer.ts',
        'src/features/itinerary/ui/renderers/place-category-picker.renderer.ts',
        'src/features/itinerary/ui/renderers/itinerary-map-tab.renderer.ts'
    ];
    for (const rel of cardUsers) {
        const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
        assert.match(src, /<trip-item-card\b|renderTripPlaceCard\(/, `${rel} must use standardized <trip-item-card> / <trip-place-card>`);
    }

    const { scanPatternContent } = require('../../scripts/checks/check-patterns.js');
    const innerHtmlFindings = [];
    scanPatternContent('src/features/itinerary/ui/controllers/sample.controller.ts', 'this.innerHTML = "<div/>";', innerHtmlFindings);
    assert.equal(innerHtmlFindings.some(f => f.rule === 'no-container-innerhtml'), true);

    const brandFindings = [];
    scanPatternContent('src/core/ui/duhi-sample.ts', 'export class DuhiSampleElement {}', brandFindings);
    assert.equal(brandFindings.filter(f => f.rule === 'no-brand-in-identifier').length >= 2, true);
});
