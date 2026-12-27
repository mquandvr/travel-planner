'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const origWin = global.window;

let dragScroll;
let fsView;
let formVal;

test.before(async () => {
    dragScroll = await loadTsModule(path.join(ROOT, 'src/common/ui/drag-scroll.helper.ts'));
    fsView = await loadTsModule(path.join(ROOT, 'src/common/ui/trip-fullscreen-view.ts'));
    formVal = await loadTsModule(path.join(ROOT, 'src/core/ui/form-validation.helper.ts'));
});

test.afterEach(() => {
    global.window = origWin;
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

test('drag-scroll.helper covers fade mask, mousedown/move/up drag, click suppression, scroll capture, and detach', () => {
    const winListeners = new Map();
    const timeouts = [];
    global.window = {
        addEventListener: (t, fn) => winListeners.set(t, fn),
        removeEventListener: (t) => winListeners.delete(t),
        setTimeout: fn => { timeouts.push(fn); return timeouts.length; }
    };

    const strip = Object.assign(new global.HTMLElement(), {
        scrollLeft: 10, clientWidth: 100, scrollWidth: 300,
        classList: makeClassList(),
        matches: sel => sel.includes('.tp-cat-filters'),
        closest: sel => (sel.includes('.tp-cat-filters') ? strip : null)
    });
    const nonScrollStrip = Object.assign(new global.HTMLElement(), {
        scrollLeft: 0, clientWidth: 200, scrollWidth: 200,
        classList: makeClassList(),
        closest: sel => (sel.includes('.tp-cat-filters') ? nonScrollStrip : null)
    });
    const inputChild = Object.assign(new global.HTMLElement(), {
        closest: sel => (sel.includes('input') ? inputChild : strip)
    });

    const rootListeners = new Map();
    const root = {
        addEventListener: (t, fn) => rootListeners.set(t, fn),
        removeEventListener: (t) => rootListeners.delete(t),
        querySelectorAll: () => [strip]
    };

    const detach = dragScroll.bindDragScroll(root);
    assert.equal(strip.classList.contains('has-scroll-left'), true);
    assert.equal(strip.classList.contains('has-scroll-right'), true);

    // Non-left click, non-HTMLElement target, input target, non-overflow strip -> all ignored
    rootListeners.get('mousedown')({ button: 2, target: strip });
    rootListeners.get('mousedown')({ button: 0, target: {} });
    rootListeners.get('mousedown')({ button: 0, target: inputChild });
    rootListeners.get('mousedown')({ button: 0, target: nonScrollStrip });
    rootListeners.get('mousemove')({ clientX: 50, preventDefault() {} });
    winListeners.get('mouseup')();

    // Small movement (< 5px) -> no drag
    rootListeners.get('mousedown')({ button: 0, target: strip, clientX: 100 });
    rootListeners.get('mousemove')({ clientX: 102, preventDefault() {} });
    winListeners.get('mouseup')();
    let clickPrevented = false;
    rootListeners.get('click')({ preventDefault() { clickPrevented = true; }, stopPropagation() {} });
    assert.equal(clickPrevented, false);

    // Real drag (> 5px) -> scrolls strip & suppresses immediate click
    rootListeners.get('mousedown')({ button: 0, target: strip, clientX: 100 });
    let movePrevented = false;
    rootListeners.get('mousemove')({ clientX: 70, preventDefault() { movePrevented = true; } });
    rootListeners.get('mousemove')({ clientX: 60, preventDefault() {} });
    assert.equal(movePrevented, true);
    assert.equal(strip.scrollLeft, 50);
    assert.equal(strip.classList.contains('is-dragging'), true);
    winListeners.get('mouseup')();
    assert.equal(strip.classList.contains('is-dragging'), false);
    rootListeners.get('click')({ preventDefault() { clickPrevented = true; }, stopPropagation() {} });
    assert.equal(clickPrevented, true);
    timeouts.forEach(fn => fn());

    // Scroll capture syncs fade mask for matching HTMLElement and ignores non-matching
    strip.scrollLeft = 0;
    rootListeners.get('scroll')({ target: strip });
    assert.equal(strip.classList.contains('has-scroll-left'), false);
    rootListeners.get('scroll')({ target: {} });

    detach();
    assert.equal(rootListeners.size, 0);
    assert.equal(winListeners.size, 0);
});

test('trip-fullscreen-view covers adaptive close, popover markup, click/Escape dismiss, and label sync', () => {
    const closeHtml = fsView.renderAdaptiveDialogCloseButton({
        id: 'btn-close', closeAriaLabel: 'Close', backLabel: 'Back', className: 'extra'
    });
    assert.ok(closeHtml.includes('id="btn-close"') && closeHtml.includes('extra'));
    assert.ok(fsView.renderAdaptiveDialogCloseButton({ id: 'b2', closeAriaLabel: 'C', backLabel: 'B' }).includes('tp-fs-adaptive-close'));

    const popHtml = fsView.renderFullscreenPopoverView({
        id: 'pop-1', triggerClass: 'trig', triggerHtml: 'Filter', triggerAriaLabel: 'Open filter',
        title: 'Filters', backLabel: 'Back', doneLabel: 'Apply', bodyHtml: '<p>Body</p>',
        bodyClass: 'extra-body', role: 'dialog', groupAriaLabel: 'Filter group'
    });
    assert.ok(popHtml.includes('id="pop-1"') && popHtml.includes('role="dialog"') && popHtml.includes('aria-label="Filter group"'));
    const minPop = fsView.renderFullscreenPopoverView({
        id: 'pop-2', triggerClass: 't', triggerHtml: 'F', title: 'T', backLabel: 'B', doneLabel: 'D', bodyHtml: ''
    });
    assert.ok(minPop.includes('id="pop-2"') && !minPop.includes('role='));

    const listeners = new Map();
    const dispatched = [];
    const titleEl = { textContent: '' };
    const doneEl = { textContent: '' };
    const backSpan = { textContent: '' };
    const backBtn = {
        attrs: new Map(),
        getAttribute(k) { return this.attrs.get(k) ?? null; },
        setAttribute(k, v) { this.attrs.set(k, v); },
        removeAttribute(k) { this.attrs.delete(k); },
        querySelector: () => backSpan
    };
    const summaryEl = { focused: false, focus() { this.focused = true; } };
    const parentDetails = { open: true, querySelector: () => summaryEl };

    class TestFsView extends fsView.TripFullscreenViewElement {
        attrs = new Map([['title', 'Filter Title'], ['back-label', 'Go Back'], ['done-label', 'Apply Now']]);
        hasNestedOpen = false;
        parent = parentDetails;
        hasBackBtn = true;
        getAttribute(k) { return this.attrs.get(k) ?? null; }
        addEventListener(t, fn) { listeners.set(t, fn); }
        removeEventListener() {}
        dispatchEvent(ev) { dispatched.push(ev.type); return true; }
        querySelector(sel) {
            if (sel === '[data-bind="fs-title"]') return titleEl;
            if (sel === '[data-bind="fs-done"]') return doneEl;
            if (sel === '.tp-fs-back-btn') return this.hasBackBtn ? backBtn : null;
            if (sel === '.tp-cselect-wrap.is-open') return this.hasNestedOpen ? {} : null;
            return null;
        }
        closest() { return this.parent; }
    }

    const view = new TestFsView();
    view.attributeChangedCallback(); // before mount
    view.connectedCallback();
    assert.equal(titleEl.textContent, 'Filter Title');
    assert.equal(backSpan.textContent, 'Go Back');
    assert.equal(doneEl.textContent, 'Apply Now');

    // Click without [data-fs-close] ignored
    listeners.get('click')({ target: { closest: () => null }, preventDefault() {}, stopPropagation() {} });
    // Click back button closes details & focuses summary
    listeners.get('click')({ target: { closest: () => ({ dataset: {} }) }, preventDefault() {}, stopPropagation() {} });
    assert.equal(parentDetails.open, false);
    assert.equal(summaryEl.focused, true);

    // Click apply button skips summary focus & dispatches tp:fs-apply
    parentDetails.open = true;
    listeners.get('click')({ target: { closest: () => ({ dataset: { fsApply: '1' } }) }, preventDefault() {}, stopPropagation() {} });
    assert.equal(parentDetails.open, false);
    assert.deepEqual(dispatched, ['tp:fs-apply']);

    // Keydown: non-Escape ignored, nested select open ignored, Escape closes open parent details
    listeners.get('keydown')({ key: 'Enter' });
    view.hasNestedOpen = true;
    listeners.get('keydown')({ key: 'Escape' });
    view.hasNestedOpen = false;
    parentDetails.open = true;
    let escPrevented = false;
    listeners.get('keydown')({ key: 'Escape', preventDefault() { escPrevented = true; }, stopPropagation() {} });
    assert.equal(escPrevented, true);
    assert.equal(parentDetails.open, false);

    // Standalone (no parent details) Escape no-op & dismissView dispatches tp:fs-close
    view.parent = null;
    listeners.get('keydown')({ key: 'Escape' });
    view.dismissView();
    assert.equal(dispatched.at(-1), 'tp:fs-close');

    // Attribute sync when attributes/backBtn are absent
    view.attrs.clear();
    view.hasBackBtn = false;
    view.attributeChangedCallback();
    view.attrs.set('back-label', 'B');
    view.attributeChangedCallback();
    fsView.registerTripFullscreenView();
    view.disconnectedCallback();
});

test('form-validation.helper covers applyFieldErrors, clearFieldError, clearAllFormErrors, and bindAutoClearErrors', () => {
    const byId = new Map();
    const removed = [];
    const makeEl = (opts = {}) => {
        const el = Object.assign(new global.HTMLElement(), {
            id: opts.id || '',
            className: opts.className || '',
            textContent: '',
            attrs: new Map(opts.attrs || []),
            classList: makeClassList(opts.classes || []),
            parentElement: opts.parentElement || null,
            nextElementSibling: opts.nextElementSibling || null,
            ownerDocument: null,
            closest: sel => (opts.anchor && sel.includes('.tp-date-input-wrap') ? opts.anchor : null),
            getAttribute(k) { return this.attrs.get(k) ?? null; },
            setAttribute(k, v) { this.attrs.set(k, String(v)); },
            removeAttribute(k) { this.attrs.delete(k); },
            matches: sel => opts.matches ?? sel.includes('input'),
            contains: node => opts.containsNode === node,
            insertAdjacentElement(_pos, node) { el.inserted = node; },
            remove() { removed.push(el); },
            scrollIntoView() { el.scrolled = true; },
            focus() { el.focused = true; }
        });
        return el;
    };
    const doc = {
        getElementById: id => byId.get(id) ?? null,
        createElement: () => makeEl({ classes: ['tp-field-error'] })
    };

    const errSib = makeEl({ id: 'e1-err', classes: ['tp-field-error'] });
    const errInContainer = makeEl({ id: 'e2-err', classes: ['tp-field-error'] });
    const errByDesc = makeEl({ id: 'desc-err', classes: ['tp-field-error'] });
    byId.set('e2-err', errInContainer);
    byId.set('desc-err', errByDesc);

    const container = makeEl({ containsNode: errInContainer });
    const anchor = makeEl({ parentElement: container, nextElementSibling: errSib });
    const f1 = makeEl({ id: 'e1', classes: ['input-error'], attrs: [['aria-describedby', 'desc-err']], anchor });
    f1.ownerDocument = doc;
    const f2 = makeEl({ id: 'e2', classes: ['input-error'], parentElement: container });
    f2.ownerDocument = doc;
    const fNoId = makeEl({ classes: ['input-error'], parentElement: container });
    fNoId.ownerDocument = doc;

    formVal.clearFieldError(null);
    formVal.clearFieldError(f1);
    assert.equal(f1.getAttribute('aria-describedby'), null);
    assert.ok(removed.includes(errByDesc) && removed.includes(errSib));

    formVal.clearFieldError(f2);
    assert.ok(removed.includes(errInContainer));
    formVal.clearFieldError(fNoId);

    const root = {
        querySelectorAll: sel => (sel === '.input-error'
            ? [makeEl({ classes: ['input-error'], attrs: [['aria-describedby', 'x-err']] }), makeEl({ classes: ['input-error'], attrs: [['aria-describedby', 'hint']] })]
            : [makeEl()])
    };
    const first = formVal.applyFieldErrors(root, [
        { el: null, message: 'skip' },
        { el: f1, message: '' },
        { el: f1, message: 'Origin required' },
        { el: fNoId, message: 'No id error' }
    ]);
    assert.equal(first, f1);
    assert.equal(f1.scrolled, true);
    assert.equal(f1.focused, true);
    assert.equal(f1.getAttribute('aria-describedby'), 'e1-err');
    assert.equal(formVal.applyFieldErrors(root, [], { shouldScroll: false, shouldFocus: false }), null);

    // bindAutoClearErrors
    formVal.bindAutoClearErrors(null);
    const formListeners = new Map();
    const form = { addEventListener: (t, fn) => formListeners.set(t, fn) };
    formVal.bindAutoClearErrors(form);
    f2.classList.add('input-error');
    formListeners.get('input')({ target: {} });
    formListeners.get('input')({ target: f2 });
    assert.equal(f2.classList.contains('input-error'), false);
    formListeners.get('change')({ target: f2 });
});
