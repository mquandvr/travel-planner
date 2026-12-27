'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

let pop;

test.before(async () => {
    pop = await loadTsModule(path.resolve(__dirname, '../..', 'src/common/ui/popover-menu.ts'));
});

test('computeClampedPopoverPosition clamps left/right edges, oversized popups, and flips top/bottom accurately', () => {
    const leftEdge = pop.computeClampedPopoverPosition({
        anchorRect: { left: 26, right: 62, top: 200, bottom: 236, width: 36, height: 36 },
        popupWidth: 180, popupHeight: 112, viewportWidth: 375, viewportHeight: 812, preferredAlign: 'right'
    });
    assert.deepEqual(leftEdge, { left: 12, top: 242, placement: 'bottom', maxWidth: 351 });

    const rightEdge = pop.computeClampedPopoverPosition({
        anchorRect: { left: 325, right: 361, top: 200, bottom: 236, width: 36, height: 36 },
        popupWidth: 184, popupHeight: 110, viewportWidth: 375, viewportHeight: 812, preferredAlign: 'left'
    });
    assert.equal(rightEdge.left, 179);
    assert.equal(rightEdge.left + 184 <= 363, true);
    assert.equal(rightEdge.placement, 'bottom');

    const flippedUp = pop.computeClampedPopoverPosition({
        anchorRect: { left: 26, right: 62, top: 690, bottom: 726, width: 36, height: 36 },
        popupWidth: 168, popupHeight: 120, viewportWidth: 375, viewportHeight: 812, bottomMargin: 64
    });
    assert.deepEqual(flippedUp, { left: 26, top: 564, placement: 'top', maxWidth: 351 });

    const tightBottom = pop.computeClampedPopoverPosition({
        anchorRect: { left: 20, right: 56, top: 40, bottom: 76, width: 36, height: 36 },
        popupWidth: 160, popupHeight: 300, viewportWidth: 375, viewportHeight: 340
    });
    assert.deepEqual(tightBottom, { left: 20, top: 28, placement: 'bottom', maxWidth: 351 });

    const prefTopFits = pop.computeClampedPopoverPosition({
        anchorRect: { left: 100, right: 140, top: 300, bottom: 336, width: 40, height: 36 },
        popupWidth: 150, popupHeight: 100, viewportWidth: 375, viewportHeight: 812, preferredPlacement: 'top'
    });
    assert.deepEqual(prefTopFits, { left: 100, top: 194, placement: 'top', maxWidth: 351 });

    const prefTopFlipsDown = pop.computeClampedPopoverPosition({
        anchorRect: { left: 100, right: 140, top: 20, bottom: 56, width: 40, height: 36 },
        popupWidth: 150, popupHeight: 100, viewportWidth: 375, viewportHeight: 812, preferredPlacement: 'top'
    });
    assert.deepEqual(prefTopFlipsDown, { left: 100, top: 62, placement: 'bottom', maxWidth: 351 });

    const prefTopTight = pop.computeClampedPopoverPosition({
        anchorRect: { left: 100, right: 140, top: 260, bottom: 296, width: 40, height: 36 },
        popupWidth: 500, popupHeight: 300, viewportWidth: 375, viewportHeight: 340, preferredPlacement: 'top'
    });
    assert.deepEqual(prefTopTight, { left: 12, top: 12, placement: 'top', maxWidth: 351 });
});

function createFakeElement(tagName, opts = {}) {
    const classes = new Set(opts.classes || []);
    const listeners = new Map();
    const el = {
        tagName: tagName.toUpperCase(),
        open: Boolean(opts.open),
        style: {},
        dataset: {},
        classList: {
            add: c => classes.add(c),
            remove: c => classes.delete(c),
            contains: c => classes.has(c)
        },
        focused: false,
        focus() { this.focused = true; },
        getBoundingClientRect: () => ({ ...(opts.rect || { left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0 }) }),
        setRect(r) { opts.rect = r; },
        querySelector: opts.querySelector || (() => null),
        querySelectorAll: opts.querySelectorAll || (() => []),
        contains: opts.contains || (node => node === el),
        ownerDocument: opts.ownerDocument || null,
        addEventListener(type, fn) {
            const list = listeners.get(type) || [];
            list.push(fn);
            listeners.set(type, list);
        },
        removeEventListener(type, fn) {
            const list = listeners.get(type) || [];
            listeners.set(type, list.filter(f => f !== fn));
        },
        dispatch(type, event) {
            for (const fn of (listeners.get(type) || [])) fn(event);
        },
        listenerCount(type) {
            return (listeners.get(type) || []).length;
        }
    };
    return el;
}

test('renderPopoverMenu, positionAnchoredPopover & bindPopoverDismiss clamp fixed popovers, compensate offsets, and handle scroll/resize/Escape', () => {
    const html = pop.renderPopoverMenu({
        id: 'pop-1',
        rootClass: 'extra-root',
        triggerClass: 'extra-trig',
        bodyClass: 'extra-body',
        triggerAriaLabel: 'More actions',
        triggerTitle: 'More',
        role: 'menu',
        triggerHtml: '<span>Menu</span>',
        contentHtml: '<button>Item</button>'
    });
    assert.match(html, /id="pop-1"/);
    assert.match(html, /class="tp-pop-menu extra-root"/);
    assert.match(html, /role="menu"/);

    const minimalHtml = pop.renderPopoverMenu({ triggerHtml: 'Go', contentHtml: 'Body' });
    assert.match(minimalHtml, /class="tp-pop-menu"/);

    const navEl = createFakeElement('app-bottom-nav', { rect: { left: 0, right: 375, top: 756, bottom: 812, width: 375, height: 56 } });
    const win = createFakeElement('window');
    win.innerWidth = 375;
    win.innerHeight = 812;

    const doc = createFakeElement('document');
    doc.defaultView = win;
    doc.getElementById = id => (id === 'el-bottom-nav' ? navEl : null);

    // Missing body / closed / missing summary / missing window guards
    const bareDetails = createFakeElement('details', { open: true, ownerDocument: doc });
    assert.equal(pop.positionAnchoredPopover(bareDetails, win), null);
    const noSummaryDetails = createFakeElement('details', {
        open: true,
        ownerDocument: doc,
        querySelector: sel => (sel.includes('.tp-dir-popover') ? createFakeElement('div') : null)
    });
    assert.equal(pop.positionAnchoredPopover(noSummaryDetails, win), null);
    assert.equal(pop.positionAnchoredPopover(noSummaryDetails), null);

    const bodyEl = createFakeElement('div', { rect: { left: 10, right: 190, top: 40, bottom: 160, width: 180, height: 120 } });
    const summaryEl = createFakeElement('summary', { rect: { left: 26, right: 62, top: 650, bottom: 686, width: 36, height: 36 } });
    const detailsEl = createFakeElement('details', {
        open: false,
        ownerDocument: doc,
        querySelector: sel => {
            if (sel.includes('.tp-dir-popover')) return bodyEl;
            if (sel.includes('summary')) return summaryEl;
            return null;
        },
        contains: node => node === detailsEl || node === summaryEl || node === bodyEl
    });

    // Closed details clears inline positioning
    bodyEl.classList.add('is-clamped');
    assert.equal(pop.positionAnchoredPopover(detailsEl, win), null);
    assert.equal(bodyEl.classList.contains('is-clamped'), false);

    // Open without window returns null
    detailsEl.open = true;
    assert.equal(pop.positionAnchoredPopover(detailsEl, undefined), null);

    // Open on 375x812 with transformed ancestor offset (10, 40) & bottom-nav inset -> flips up & compensates offset
    const pos = pop.positionAnchoredPopover(detailsEl, win);
    assert.equal(pos.placement, 'top');
    assert.equal(pos.left, 26);
    assert.equal(pos.top, 524);
    assert.equal(bodyEl.style.left, '16px');
    assert.equal(bodyEl.style.top, '484px');
    assert.equal(bodyEl.dataset.popoverPlacement, 'top');

    // Right-half anchor aligns right & clamps inside 363px (also cover missing bottom-nav branch)
    doc.getElementById = () => null;
    summaryEl.setRect({ left: 325, right: 361, top: 180, bottom: 216, width: 36, height: 36 });
    bodyEl.setRect({ left: 0, right: 180, top: 0, bottom: 120, width: 180, height: 120 });
    const rightPos = pop.positionAnchoredPopover(detailsEl, win);
    assert.equal(rightPos.left, 181);
    assert.equal(rightPos.left + 180 <= 363, true);
    doc.getElementById = id => (id === 'el-bottom-nav' ? navEl : null);

    // Off-screen anchor auto-closes popover
    summaryEl.setRect({ left: 26, right: 62, top: -50, bottom: -14, width: 36, height: 36 });
    assert.equal(pop.positionAnchoredPopover(detailsEl, win), null);
    assert.equal(detailsEl.open, false);

    // bindPopoverDismiss handles toggle, scroll (inside vs outside), resize, outside click, Escape, and cleanup
    const openDetails = createFakeElement('details', {
        open: true,
        ownerDocument: doc,
        querySelector: sel => {
            if (sel.includes('.tp-dir-popover')) return bodyEl;
            if (sel.includes('summary')) return summaryEl;
            return null;
        },
        contains: node => node === openDetails || node === summaryEl || node === bodyEl
    });
    const nestedSelectDetails = createFakeElement('details', {
        open: true,
        ownerDocument: doc,
        querySelector: sel => (sel === '.tp-cselect-wrap.is-open' ? {} : null)
    });
    const root = createFakeElement('div', {
        ownerDocument: doc,
        querySelectorAll: () => [openDetails, nestedSelectDetails].filter(d => d.open)
    });
    summaryEl.setRect({ left: 24, right: 60, top: 200, bottom: 236, width: 36, height: 36 });
    const detach = pop.bindPopoverDismiss(root);

    // Toggle on non-DETAILS ignored; toggle on DETAILS repositions
    root.dispatch('toggle', { target: createFakeElement('div') });
    root.dispatch('toggle', { target: openDetails });
    assert.equal(bodyEl.style.left, '24px');

    // Scroll inside popover body is ignored; scroll outside repositions (and skips popovers without anchored body)
    summaryEl.setRect({ left: 24, right: 60, top: 220, bottom: 256, width: 36, height: 36 });
    doc.dispatch('scroll', { target: bodyEl });
    assert.equal(bodyEl.style.top, '242px');
    doc.dispatch('scroll', { target: doc });
    assert.equal(bodyEl.style.top, '262px');

    // Resize syncs position
    win.innerWidth = 1024;
    win.dispatch('resize', {});
    assert.equal(bodyEl.style.maxWidth, '1000px');

    // Non-Escape key ignored; Escape closes openDetails (skips nestedSelectDetails) and focuses summary
    doc.dispatch('keydown', { key: 'Enter' });
    assert.equal(openDetails.open, true);
    doc.dispatch('keydown', { key: 'Escape' });
    assert.equal(openDetails.open, false);
    assert.equal(nestedSelectDetails.open, true);
    assert.equal(summaryEl.focused, true);

    // Escape when only nestedSelectDetails is open leaves lastClosed null
    doc.dispatch('keydown', { key: 'Escape' });
    assert.equal(nestedSelectDetails.open, true);

    // Escape with 0 open popovers is a no-op
    nestedSelectDetails.open = false;
    doc.dispatch('keydown', { key: 'Escape' });

    // Outside click & null target close open popover; inside click keeps it open
    openDetails.open = true;
    doc.dispatch('click', { target: bodyEl });
    assert.equal(openDetails.open, true);
    doc.dispatch('click', { target: createFakeElement('span') });
    assert.equal(openDetails.open, false);
    openDetails.open = true;
    doc.dispatch('click', { target: null });
    assert.equal(openDetails.open, false);

    detach();
    assert.equal(doc.listenerCount('click'), 0);
    assert.equal(doc.listenerCount('keydown'), 0);
    assert.equal(doc.listenerCount('scroll'), 0);
    assert.equal(root.listenerCount('toggle'), 0);
    assert.equal(win.listenerCount('resize'), 0);

    // Also cover root-as-Document fallback (no ownerDocument, no defaultView)
    const bareDoc = createFakeElement('document', { querySelectorAll: () => [] });
    const detachDoc = pop.bindPopoverDismiss(bareDoc);
    detachDoc();
});
