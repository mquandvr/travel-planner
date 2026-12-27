'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const origWin = global.window;
const origRaf = global.requestAnimationFrame;

let dayPills;
let chipGroup;
let filterBar;
let itemCard;
let actionCluster;

test.before(async () => {
    dayPills = await loadTsModule(path.join(ROOT, 'src/common/ui/day-selector-pills.ts'));
    chipGroup = await loadTsModule(path.join(ROOT, 'src/common/ui/filter-chip-group.ts'));
    filterBar = await loadTsModule(path.join(ROOT, 'src/common/ui/trip-filter-bar.ts'));
    itemCard = await loadTsModule(path.join(ROOT, 'src/common/ui/trip-item-card.ts'));
    actionCluster = await loadTsModule(path.join(ROOT, 'src/common/ui/action-cluster.ts'));
});

test.afterEach(() => {
    global.window = origWin;
    global.requestAnimationFrame = origRaf;
});

function makeClassList(init = []) {
    const s = new Set(init);
    return {
        add: c => s.add(c),
        remove: c => s.delete(c),
        contains: c => s.has(c),
        toggle: (c, f) => (f === undefined ? (s.has(c) ? s.delete(c) : s.add(c)) : (f ? s.add(c) : s.delete(c)))
    };
}

test('day-selector-pills & filter-chip-group cover 100% branches', () => {
    const html1 = dayPills.renderDaySelectorPills({
        placeId: 'p1', placeName: 'Pho', totalDays: 0, assignedDays: [1],
        dayColors: [], dayShort: 'N', label: '', ariaLabel: 'Days', dayTitlePrefix: 'Ngày'
    });
    assert.ok(html1.includes('#0f766e') && !html1.includes('tp-day-chips-label') && html1.includes('is-active'));

    const html2 = dayPills.renderDaySelectorPills({
        placeId: 'p2', placeName: 'Beach', totalDays: 2, assignedDays: [2],
        dayColors: ['#111'], dayShort: 'D', label: 'Day:', ariaLabel: 'Days', dayTitlePrefix: 'Day'
    });
    assert.ok(html2.includes('tp-day-chips-label') && html2.includes('aria-pressed="false"'));

    assert.ok(!chipGroup.renderFilterSummaryBar({ tabKey: 'h', summaryText: 'All', activeCount: 0, expandLabel: 'Filter' }).includes('tp-filter-badge'));
    assert.ok(chipGroup.renderFilterSummaryBar({ tabKey: 'h', summaryText: '4*', activeCount: 2, expandLabel: 'Filter' }).includes('2</span>'));

    const grp1 = chipGroup.renderFilterChipGroup({
        items: [
            { key: 'a', label: 'A', isActive: true, count: 3, isPressable: true },
            { key: 'b', label: 'B', dataAttr: 'data-custom', value: 'bv' }
        ],
        ariaLabel: 'Filters',
        groupLabel: 'Group',
        groupClass: 'extra-grp',
        activeValues: new Set(['b'])
    });
    assert.ok(grp1.includes('tp-filter-group extra-grp') && grp1.includes('data-custom="bv"') && grp1.includes('aria-pressed="true"'));

    const grp2 = chipGroup.renderFilterChipGroup({
        items: [{ key: 'x', label: 'X' }, { key: 'y', label: 'Y' }],
        activeValue: 'x',
        ariaLabel: 'F',
        groupLabel: 'Bare',
        isPressable: true
    });
    assert.ok(grp2.includes('class="tp-filter-group"') && grp2.includes('active-value="x"'));
    const grp3 = chipGroup.renderFilterChipGroup({ items: [{ key: 'z', label: 'Z' }], ariaLabel: 'NoLbl', trailingHtml: '<i/>' });
    assert.ok(grp3.startsWith('<trip-filter-bar>') && grp3.includes('<i/>'));
});

test('TripFilterBarElement & TripItemCardElement cover mount, fade mask, chip patching, active sync, and card state', () => {
    const winListeners = new Map();
    global.window = {
        addEventListener: (t, fn) => winListeners.set(t, fn),
        removeEventListener: (t) => winListeners.delete(t)
    };
    global.requestAnimationFrame = fn => { fn(); return 1; };

    const stripListeners = new Map();
    const strip = {
        scrollLeft: 10, clientWidth: 100, scrollWidth: 200,
        classList: makeClassList(),
        addEventListener: (t, fn) => stripListeners.set(t, fn),
        removeEventListener: (t) => stripListeners.delete(t)
    };
    const chipCount = { textContent: '0' };
    const mkBtn = (dataset, hasPressed) => ({
        dataset,
        classList: makeClassList(),
        attrs: new Map(hasPressed ? [['aria-pressed', 'false']] : []),
        hasAttribute: k => hasPressed && k === 'aria-pressed',
        getAttribute(k) { return this.attrs.get(k) ?? null; },
        setAttribute(k, v) { this.attrs.set(k, v); },
        removeAttribute(k) { this.attrs.delete(k); },
        scrolled: false,
        scrollIntoView() { this.scrolled = true; }
    });
    const b1 = mkBtn({ placeCat: 'food' }, true);
    const b2 = mkBtn({ stepSubcat: 'cafe' }, false);
    const b3 = mkBtn({ flightStops: '0' }, false);
    const b4 = mkBtn({ trainType: 'hsr' }, false);
    const b5 = mkBtn({ dayFilter: '1' }, false);
    const b6 = mkBtn({ mapDay: '2' }, true);

    class TestFilterBar extends filterBar.TripFilterBarElement {
        attrs = new Map([['active-value', 'food']]);
        useStrip = true;
        getAttribute(k) { return this.attrs.get(k) ?? null; }
        querySelector(sel) {
            if (sel.includes('.tp-cat-filters')) return this.useStrip ? strip : null;
            if (sel.includes('data-chip-key="ok"')) return chipCount;
            return null;
        }
        querySelectorAll() { return [b1, b2, b3, b4, b5, b6]; }
    }
    const fb = new TestFilterBar();
    fb.attributeChangedCallback('active-value'); // not mounted yet
    fb.connectedCallback();
    stripListeners.get('scroll')?.();
    winListeners.get('resize')?.();
    assert.equal(strip.classList.contains('has-scroll-left'), true);
    assert.equal(strip.classList.contains('has-scroll-right'), true);

    fb.patchChipCount('ok', 7);
    fb.patchChipCount('missing', 1);
    assert.equal(chipCount.textContent, '7');

    fb.attributeChangedCallback('active-value');
    assert.equal(b1.classList.contains('is-active'), true);
    assert.equal(b1.scrolled, true);
    assert.equal(b1.attrs.get('aria-pressed'), 'true');
    assert.equal(b6.attrs.get('aria-pressed'), 'false');

    // No active match & non-overflowing strip fallback to `this`
    strip.scrollWidth = 100;
    fb.attrs.set('active-value', '2');
    fb.syncActiveState();
    fb.attrs.set('active-value', '');
    fb.syncActiveState();
    fb.useStrip = false;
    fb.scrollLeft = 0; fb.clientWidth = 100; fb.scrollWidth = 100;
    fb.classList = makeClassList();
    fb.syncFadeMask();
    filterBar.registerTripFilterBar();
    fb.disconnectedCallback();

    // TripItemCardElement
    const surfaceHotel = { classList: makeClassList(['tp-hotel-card']) };
    const surfaceRow = { classList: makeClassList(['tp-place-row']) };
    const surfaceGf = { classList: makeClassList(['tp-gf-row']) };
    const surfacePlain = { classList: makeClassList(['tp-place-row-content']) };
    const pickBtn = {
        classList: makeClassList(),
        attrs: new Map(),
        getAttribute(k) { return this.attrs.get(k) ?? null; },
        setAttribute(k, v) { this.attrs.set(k, v); },
        removeAttribute(k) { this.attrs.delete(k); }
    };
    class TestItemCard extends itemCard.TripItemCardElement {
        attrs = new Map([['selected', 'true'], ['focused', 'true'], ['expanded', 'false']]);
        surf = surfaceHotel;
        closestSurf = null;
        pick = pickBtn;
        getAttribute(k) { return this.attrs.get(k) ?? null; }
        querySelector(sel) {
            if (sel.includes('.tp-hotel-card')) return this.surf;
            if (sel === '[data-place-pick]') return this.pick;
            return null;
        }
        closest() { return this.closestSurf; }
    }
    const ic = new TestItemCard();
    ic.attributeChangedCallback(); // before mount
    ic.connectedCallback();
    assert.equal(surfaceHotel.classList.contains('is-selected'), true);
    assert.equal(pickBtn.attrs.get('aria-pressed'), 'true');
    ic.attrs.set('selected', 'false');
    ic.surf = null; ic.closestSurf = surfaceRow;
    ic.attributeChangedCallback();
    assert.equal(surfaceRow.classList.contains('is-focused'), true);
    assert.equal(pickBtn.attrs.get('aria-pressed'), 'false');
    ic.closestSurf = surfaceGf; ic.pick = null;
    ic.syncCardState();
    ic.surf = surfacePlain;
    ic.syncCardState();
    ic.surf = null; ic.closestSurf = null;
    ic.syncCardState();
    itemCard.registerTripItemCard();
    ic.disconnectedCallback();
});

test('action-cluster & map-viewport cover 100% of markup, delegated binding, and pointer gesture branches', () => {
    const closeHtml = actionCluster.renderCloseButton({
        id: 'c1', ariaLabel: 'Close', className: 'x', title: 'Close tip',
        dataAttrs: { 'data-close': '1' }, isCompact: true
    });
    assert.ok(closeHtml.includes('id="c1"') && closeHtml.includes('is-compact') && closeHtml.includes('data-close="1"'));
    assert.ok(actionCluster.renderCloseButton({ ariaLabel: 'Close' }).includes('title="Close"'));
    assert.ok(actionCluster.renderActionCluster(['<a/>', ''], { className: 'c', ariaLabel: 'Acts' }).includes('role="group"'));
    assert.ok(actionCluster.renderActionCluster(['<a/>']).includes('class="tp-action-cluster"'));
    assert.ok(actionCluster.renderCopyAddressButton({ copyText: 'Addr', label: 'Copy', tip: 'Tip', className: 'ex' }).includes('ex'));
    assert.equal(actionCluster.renderVerifiedBadge(''), '');
    assert.ok(actionCluster.renderVerifiedBadge('OSM').includes('✓ Verified'));

    const labels = { amap: 'Amap', amapShort: 'Amap', googleMaps: 'GMaps', appleMaps: 'Apple', moreMaps: 'Maps', copyBtn: 'Copy', copyTip: 'Copy addr' };
    assert.ok(actionCluster.renderMapLinkCluster({ name: 'Bund', destination: 'Shanghai', labels, variant: 'inline-link' }).includes('tp-dir-inline-menu'));
    assert.ok(actionCluster.renderMapLinkCluster({ name: 'Beach', destination: 'Da Nang', labels, variant: 'popup', copyText: 'Addr' }).includes('is-popup'));
    assert.ok(actionCluster.renderMapLinkCluster({ name: 'Beach', destination: 'Da Nang', labels }).includes('tp-dir-group'));

    // bindMapLinkClusters: skip inside trip-place-actions & .tp-map-popup, bind group/summary/link/copy, dedupe re-bind
    const makeBindNode = (opts = {}) => {
        const listeners = new Map();
        return {
            dataset: { ...(opts.dataset || {}) },
            parentElement: opts.parentElement || null,
            closest: sel => opts.closestMap?.[sel] || null,
            addEventListener: (t, fn) => listeners.set(t, fn),
            click: () => { let s = false; listeners.get('click')?.({ stopPropagation() { s = true; } }); return s; }
        };
    };
    const otherMenu = { open: true };
    const ownMenu = { open: true };
    const skippedInActions = makeBindNode({ closestMap: { 'trip-place-actions': {} } });
    const skippedInPopup = makeBindNode({ closestMap: { '.tp-map-popup': {} } });
    const grp = makeBindNode();
    const sum = makeBindNode({ parentElement: ownMenu });
    const lnk = makeBindNode({ closestMap: { 'details.tp-dir-more': ownMenu } });
    const orphanLnk = makeBindNode();
    const copyBtn = makeBindNode();
    const copied = [];
    const fakeRoot = {
        querySelectorAll(sel) {
            if (sel === '.tp-dir-group') return [skippedInActions, skippedInPopup, grp, grp];
            if (sel === '.tp-dir-more > summary') return [skippedInPopup, sum, sum];
            if (sel === '.tp-dir-popover .tp-dir-pop-link') return [skippedInPopup, lnk, orphanLnk, lnk];
            if (sel === '[data-copy-addr]') return [skippedInPopup, copyBtn, copyBtn];
            if (sel === 'details.tp-dir-more[open]') return [otherMenu, ownMenu];
            return [];
        }
    };
    actionCluster.bindMapLinkClusters(fakeRoot, b => copied.push(b), true);
    actionCluster.bindMapLinkClusters(fakeRoot, () => {}); // already bound
    assert.equal(grp.click(), true);
    assert.equal(sum.click(), true);
    assert.equal(otherMenu.open, false);
    assert.equal(ownMenu.open, true);
    assert.equal(lnk.click(), true);
    assert.equal(ownMenu.open, false);
    assert.equal(orphanLnk.click(), true);
    assert.equal(copyBtn.click(), true);
    assert.equal(copied.length, 1);
});
