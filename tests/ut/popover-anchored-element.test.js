'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

let pop;

test.before(async () => {
    pop = await loadTsModule(path.resolve(__dirname, '../..', 'src/common/ui/popover-menu.ts'));
});

function createFakeEl(tagName, opts = {}) {
    const classes = new Set(opts.classes || []);
    return {
        tagName: tagName.toUpperCase(),
        open: Boolean(opts.open),
        style: {},
        dataset: {},
        classList: {
            add: c => classes.add(c),
            remove: c => classes.delete(c),
            contains: c => classes.has(c)
        },
        getBoundingClientRect: () => ({ ...(opts.rect || { left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0 }) }),
        querySelector: opts.querySelector || (() => null),
        ownerDocument: opts.ownerDocument ?? null
    };
}

test('positionAnchoredElement clamps selects/comboboxes and skips tp-filter-pop on mobile < 768px', () => {
    const win = { innerWidth: 375, innerHeight: 812 };
    const zeroNav = createFakeEl('nav', { rect: { left: 0, right: 375, top: 812, bottom: 812, width: 375, height: 0 } });
    const doc = { defaultView: win, getElementById: id => (id === 'el-bottom-nav' ? zeroNav : null) };

    const anchor = createFakeEl('button', {
        ownerDocument: doc,
        rect: { left: 300, right: 365, top: 120, bottom: 156, width: 65, height: 36 }
    });
    const menu = createFakeEl('div', {
        ownerDocument: doc,
        rect: { left: 0, right: 200, top: 0, bottom: 140, width: 200, height: 140 }
    });

    // Missing window guard returns null cleanly
    assert.equal(pop.positionAnchoredElement(anchor, menu, undefined), null);

    // Zero-height bottom nav keeps default 12px bottom margin & matches anchor minWidth
    const clamped = pop.positionAnchoredElement(anchor, menu, win, {
        preferredAlign: 'left',
        shouldMatchAnchorMinWidth: true
    });
    assert.ok(clamped);
    assert.equal(clamped.left, 163);
    assert.equal(menu.style.minWidth, '65px');
    assert.equal(menu.style.maxWidth, '351px');

    // Anchor without ownerDocument still clamps using default margin
    const detachedAnchor = createFakeEl('button', {
        ownerDocument: null,
        rect: { left: 20, right: 100, top: 100, bottom: 136, width: 80, height: 36 }
    });
    const detachedPos = pop.positionAnchoredElement(detachedAnchor, menu, win);
    assert.ok(detachedPos);
    assert.equal(detachedPos.left, 20);

    // Offscreen anchor triggers onOffscreen & clears inline styles
    const offscreenAnchor = createFakeEl('button', {
        ownerDocument: doc,
        rect: { left: 10, right: 100, top: -80, bottom: -44, width: 90, height: 36 }
    });
    let offscreenCalled = false;
    assert.equal(pop.positionAnchoredElement(offscreenAnchor, menu, win, {
        onOffscreen: () => { offscreenCalled = true; }
    }), null);
    assert.equal(offscreenCalled, true);

    // Filter popover skipped on mobile (< 768px) where CSS fullscreen sheet owns positioning
    const filterBody = createFakeEl('div', { classes: ['tp-filter-pop-body'] });
    const filterPop = createFakeEl('details', {
        open: true,
        classes: ['tp-filter-pop'],
        ownerDocument: doc,
        querySelector: sel => (sel.includes('.tp-dir-popover') ? filterBody : anchor)
    });
    assert.equal(pop.positionAnchoredPopover(filterPop, win), null);

    // Filter popover IS clamped on desktop/tablet (>= 768px)
    win.innerWidth = 1024;
    const desktopPos = pop.positionAnchoredPopover(filterPop, win);
    assert.ok(desktopPos);
    assert.equal(filterBody.classList.contains('is-clamped'), true);
});
