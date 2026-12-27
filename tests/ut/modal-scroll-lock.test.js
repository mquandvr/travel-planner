const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');

class FakeNode {
    constructor(tag = 'DIV') {
        this.tagName = tag.toUpperCase();
        this.isConnected = true; this.parentElement = null; this.children = [];
        this.scrollTop = 0; this.scrollHeight = 100; this.clientHeight = 100;
        this.scrollLeft = 0; this.scrollWidth = 100; this.clientWidth = 100;
        this.open = false; this.attrs = {}; this._listeners = new Map();
        this._rect = { left: 100, right: 500, top: 50, bottom: 550, width: 400, height: 500 };
        this._overflow = { x: 'visible', y: 'visible' }; this._classes = new Set();
    }
    appendChild(child) { child.parentElement = this; this.children.push(child); return child; }
    contains(node) { let cur = node; while (cur) { if (cur === this) return true; cur = cur.parentElement; } return false; }
    matches(sel) { return sel.startsWith('.') && this._classes.has(sel.slice(1)); }
    getBoundingClientRect() { return this._rect; }
    setAttribute(k, v) { this.attrs[k] = String(v); if (k === 'open') this.open = true; }
    addEventListener(type, fn) { this._listeners.set(type, [...(this._listeners.get(type) || []), fn]); }
    removeEventListener(type, fn) { this._listeners.set(type, (this._listeners.get(type) || []).filter(item => item !== fn)); }
    dispatch(type, ev = {}) { for (const fn of [...(this._listeners.get(type) || [])]) fn(ev); }
    showModal() { this.open = true; }
    close() { this.open = false; this.dispatch('close', {}); }
}

class FakeTextNode { constructor(parent) { this.parentElement = parent; } }

function setupFakeWindow() {
    const winListeners = new Map();
    const orig = { window: globalThis.window, Node: globalThis.Node, Element: globalThis.Element };
    globalThis.Node = Object;
    globalThis.Element = FakeNode;
    globalThis.window = {
        addEventListener(type, fn) { winListeners.set(type, [...(winListeners.get(type) || []), fn]); },
        removeEventListener(type, fn) { winListeners.set(type, (winListeners.get(type) || []).filter(item => item !== fn)); },
        getComputedStyle(el) { return { overflowX: el._overflow?.x || 'visible', overflowY: el._overflow?.y || 'visible' }; },
        emit(type, ev) { for (const fn of [...(winListeners.get(type) || [])]) fn(ev); },
        listenerCount(type) { return (winListeners.get(type) || []).length; }
    };
    return () => { globalThis.window = orig.window; globalThis.Node = orig.Node; globalThis.Element = orig.Element; };
}

let restoreEnv = null;
let mod = null;

test.beforeEach(async () => {
    restoreEnv = setupFakeWindow();
    mod = await loadTsModule(path.join(ROOT, 'src/common/ui/modal-scroll-lock.helper.ts'));
    mod.resetModalScrollLock();
});

test.afterEach(() => {
    mod?.resetModalScrollLock();
    restoreEnv?.();
    restoreEnv = null;
});

test('modal-scroll-lock manages single and nested dialogs, refCount, and cleans up global listeners', () => {
    const dlg1 = new FakeNode('DIALOG');
    const dlg2 = new FakeNode('DIALOG');
    dlg2.showModal = undefined;

    const release1 = mod.openModalDialogWithScrollLock(dlg1, { scrollContainerSelector: '.tp-drawer-scroll-body' });
    assert.equal(dlg1.open, true);
    assert.equal(mod.getModalScrollLockCount(), 1);
    assert.equal(globalThis.window.listenerCount('wheel'), 1);

    // Idempotent re-acquire updates selector (and preserves when omitted) without incrementing refCount
    const dupRel = mod.acquireModalScrollLock(dlg1, { scrollContainerSelector: '.tp-custom-scroll' });
    mod.acquireModalScrollLock(dlg1);
    assert.equal(mod.getModalScrollLockCount(), 1);
    assert.equal(typeof dupRel, 'function');

    // Nested dialog without native showModal falls back to open attr
    mod.openModalDialogWithScrollLock(dlg2);
    assert.equal(dlg2.open, true);
    assert.equal(dlg2.attrs.open, '');
    assert.equal(mod.getModalScrollLockCount(), 2);

    // Closing top dialog keeps bottom dialog locked
    dlg2.close();
    assert.equal(mod.getModalScrollLockCount(), 1);
    assert.equal(globalThis.window.listenerCount('wheel'), 1);

    // Releasing unknown element is a safe no-op
    mod.releaseModalScrollLock(new FakeNode('DIALOG'));
    assert.equal(mod.getModalScrollLockCount(), 1);

    // Releasing first dialog detaches global listeners cleanly
    dupRel();
    release1();
    assert.equal(mod.getModalScrollLockCount(), 0);
    assert.equal(globalThis.window.listenerCount('wheel'), 0);
    assert.equal(globalThis.window.listenerCount('touchmove'), 0);

    // Host page .tp-has-open-modal class ref-counting
    const hostPage = new FakeNode('PAGE-PLANNER');
    hostPage.classList = {
        add(c) { hostPage._classes.add(c); },
        remove(c) { hostPage._classes.delete(c); }
    };
    const dA = new FakeNode('DIALOG');
    const dB = new FakeNode('DIALOG');
    dA.closest = () => hostPage;
    dB.closest = () => hostPage;
    const relA = mod.openModalDialogWithScrollLock(dA);
    assert.equal(hostPage._classes.has('tp-has-open-modal'), true);
    const relB = mod.openModalDialogWithScrollLock(dB);
    assert.equal(hostPage._classes.has('tp-has-open-modal'), true);
    relA();
    assert.equal(hostPage._classes.has('tp-has-open-modal'), true);
    relB();
    assert.equal(hostPage._classes.has('tp-has-open-modal'), false);
});

test('modal-scroll-lock blocks backdrop/outside wheel & boundary chaining while allowing inner vertical and horizontal scroll', () => {
    const dlg = new FakeNode('DIALOG');
    const scrollBody = new FakeNode('DIV');
    scrollBody._classes.add('tp-drawer-scroll-body');
    scrollBody._overflow = { x: 'hidden', y: 'auto' };
    scrollBody.scrollHeight = 800;
    scrollBody.clientHeight = 300;
    scrollBody.scrollTop = 100;

    const hStrip = new FakeNode('DIV');
    hStrip._overflow = { x: 'auto', y: 'hidden' };
    hStrip.scrollWidth = 600;
    hStrip.clientWidth = 250;
    hStrip.scrollLeft = 50;

    const textarea = new FakeNode('TEXTAREA');
    textarea.scrollHeight = 400;
    textarea.clientHeight = 120;
    textarea.scrollTop = 30;

    const childText = new FakeNode('P');
    scrollBody.appendChild(childText);
    scrollBody.appendChild(hStrip);
    scrollBody.appendChild(textarea);
    dlg.appendChild(scrollBody);

    mod.openModalDialogWithScrollLock(dlg, { scrollContainerSelector: '.tp-drawer-scroll-body' });

    const fireWheel = (target, deltaX, deltaY, clientX = 200, clientY = 200) => {
        let isPrevented = false;
        globalThis.window.emit('wheel', { target, deltaX, deltaY, clientX, clientY, preventDefault() { isPrevented = true; } });
        return isPrevented;
    };

    // Outside dialog (background page) -> prevented
    assert.equal(fireWheel(new FakeNode('DIV'), 0, 40), true);
    // Dialog backdrop point outside dialog box -> prevented
    assert.equal(fireWheel(dlg, 0, 40, 10, 10), true);
    // Zero delta -> allowed
    assert.equal(fireWheel(childText, 0, 0), false);
    // Middle of vertical scroll body -> allowed
    assert.equal(fireWheel(childText, 0, 40), false);
    assert.equal(fireWheel(childText, 0, -40), false);
    // Top boundary scrolling up -> prevented; scrolling down -> allowed
    scrollBody.scrollTop = 0;
    assert.equal(fireWheel(childText, 0, -25), true);
    assert.equal(fireWheel(childText, 0, 25), false);
    // Bottom boundary scrolling down -> prevented; scrolling up -> allowed
    scrollBody.scrollTop = 500;
    assert.equal(fireWheel(childText, 0, 25), true);
    assert.equal(fireWheel(childText, 0, -25), false);
    // Textarea vertical scroll -> allowed in middle
    assert.equal(fireWheel(textarea, 0, 20), false);

    // Horizontal strip scroll inside modal
    assert.equal(fireWheel(hStrip, 30, 0), false);
    hStrip.scrollLeft = 0;
    assert.equal(fireWheel(hStrip, -20, 0), true);
    hStrip.scrollLeft = 350;
    assert.equal(fireWheel(hStrip, 20, 0), true);
    // Horizontal gesture on non-horizontal element -> prevented
    assert.equal(fireWheel(childText, 40, 0), true);

    // Touchmove guard (scroll up at top boundary prevented; inner move allowed)
    scrollBody.scrollTop = 0;
    globalThis.window.emit('touchstart', { touches: [] }); // empty touches guard
    globalThis.window.emit('touchstart', { touches: [{ clientX: 200, clientY: 200 }] });
    let touchPrevented = false;
    globalThis.window.emit('touchmove', { target: childText, touches: [{ clientX: 200, clientY: 240 }], preventDefault() { touchPrevented = true; } });
    assert.equal(touchPrevented, true);

    scrollBody.scrollTop = 120;
    let touchAllowed = false;
    globalThis.window.emit('touchmove', { target: childText, touches: [{ clientX: 200, clientY: 160 }], preventDefault() { touchAllowed = true; } });
    assert.equal(touchAllowed, false);
    globalThis.window.emit('touchmove', { target: childText, touches: [], preventDefault() {} });
});

test('modal-scroll-lock auto-prunes disconnected or closed dialogs and handles non-scrollable modals', () => {
    const dlg = new FakeNode('DIALOG');
    const inner = new FakeNode('DIV');
    dlg.appendChild(inner);
    mod.openModalDialogWithScrollLock(dlg);

    // Non-scrollable dialog prevents vertical wheel
    let prevented = false;
    globalThis.window.emit('wheel', { target: inner, deltaX: 0, deltaY: 20, clientX: 200, clientY: 200, preventDefault() { prevented = true; } });
    assert.equal(prevented, true);

    // Simulate DOM disconnect without calling release -> next event prunes lock cleanly
    dlg.isConnected = false;
    let afterDisconnectPrevented = false;
    globalThis.window.emit('wheel', { target: inner, deltaX: 0, deltaY: 20, clientX: 200, clientY: 200, preventDefault() { afterDisconnectPrevented = true; } });
    assert.equal(afterDisconnectPrevented, false);
    assert.equal(mod.getModalScrollLockCount(), 0);
    assert.equal(globalThis.window.listenerCount('wheel'), 0);

    // Non-dialog container element lock & release
    const sheet = new FakeNode('SECTION');
    const rel = mod.acquireModalScrollLock(sheet);
    assert.equal(mod.getModalScrollLockCount(), 1);
    assert.equal(mod.shouldPreventModalScrollEvent(sheet, { element: sheet }, 0, 10, 0, 0), true);
    rel();
    assert.equal(mod.getModalScrollLockCount(), 0);

    // Zero-rect dialog, omitted/zero clientX/Y, point inside dialog box, already-open dialog, non-Element text node, and missing getComputedStyle
    const zeroDlg = new FakeNode('DIALOG');
    zeroDlg._rect = { left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0 };
    zeroDlg.open = true;
    assert.equal(mod.shouldPreventModalScrollEvent(zeroDlg, { element: zeroDlg }, 0, 15), true);
    assert.equal(mod.shouldPreventModalScrollEvent(zeroDlg, { element: zeroDlg }, 0, 15, 0, 0), true);
    assert.equal(mod.shouldPreventModalScrollEvent(zeroDlg, { element: zeroDlg }, 0, 15, 50, 50), true);
    const relZero = mod.openModalDialogWithScrollLock(zeroDlg);
    const innerScroll = new FakeNode('DIV');
    innerScroll.scrollHeight = 400;
    innerScroll.clientHeight = 100;
    zeroDlg.appendChild(innerScroll);
    const origGetCS = globalThis.window.getComputedStyle;
    globalThis.window.getComputedStyle = undefined;
    assert.equal(mod.shouldPreventModalScrollEvent(innerScroll, { element: zeroDlg }, 0, 15, 50, 50), true);
    globalThis.window.getComputedStyle = () => ({ overflowX: '', overflowY: '' });
    assert.equal(mod.shouldPreventModalScrollEvent(innerScroll, { element: zeroDlg }, 0, 15, 50, 50), true);
    globalThis.window.getComputedStyle = origGetCS;
    // Non-Element Node inside dialog hits startTarget instanceof Element -> null branch
    const textNode = new FakeTextNode(innerScroll);
    assert.equal(mod.shouldPreventModalScrollEvent(textNode, { element: zeroDlg }, 0, 15), true);
    // Point inside dialog box returns false for outside check
    const boxDlg = new FakeNode('DIALOG');
    assert.equal(mod.shouldPreventModalScrollEvent(boxDlg, { element: boxDlg }, 0, 10, 200, 200), true);
    // Touchmove after stale prune exits cleanly
    zeroDlg.open = false;
    globalThis.window.emit('touchmove', { target: zeroDlg, touches: [{ clientX: 200, clientY: 220 }], preventDefault() {} });
    relZero();
    assert.equal(mod.getModalScrollLockCount(), 0);
});
