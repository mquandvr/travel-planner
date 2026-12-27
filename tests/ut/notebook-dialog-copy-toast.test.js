'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const origDoc = global.document;
const origWin = global.window;
const origNav = global.navigator;
const origRaf = global.requestAnimationFrame;
const origSetTimeout = global.setTimeout;
const origClearTimeout = global.clearTimeout;

let toastMod;
let clipboardMod;
let dialogRendererMod;
let i18nMod;

test.before(async () => {
    toastMod = await loadTsModule(path.join(ROOT, 'src/features/notifications/toast.element.ts'));
    clipboardMod = await loadTsModule(path.join(ROOT, 'src/common/data/clipboard.helper.ts'));
    dialogRendererMod = await loadTsModule(path.join(ROOT, 'src/features/notebook-bridge/ui/notebook-bridge-dialog.renderer.ts'));
    i18nMod = await loadTsModule(path.join(ROOT, 'src/core/i18n/index.ts'));
});

test.afterEach(() => {
    global.document = origDoc;
    global.window = origWin;
    global.requestAnimationFrame = origRaf;
    global.setTimeout = origSetTimeout;
    global.clearTimeout = origClearTimeout;
    if (origNav === undefined) delete global.navigator;
    else Object.defineProperty(global, 'navigator', { value: origNav, configurable: true, writable: true });
    i18nMod?.setLanguage?.('vi');
});

test('tp-toast promotes #toast-stack into Top Layer via popover="manual" and safely handles mock/throwing DOM', () => {
    const timers = new Map();
    let nextId = 1;
    global.setTimeout = (fn) => { const id = nextId++; timers.set(id, fn); return id; };
    global.clearTimeout = (id) => { timers.delete(id); };
    global.requestAnimationFrame = fn => { fn(); return 1; };

    const toastEl = new toastMod.AppToastElement();
    toastEl.dataset = {};
    toastEl.connectedCallback();
    assert.match(toastEl.innerHTML, /id="toast-stack"/);
    assert.match(toastEl.innerHTML, /popover="manual"/);

    let isOpen = false;
    let showCalls = 0;
    let hideCalls = 0;
    let shouldThrowShow = false;
    let shouldThrowHide = false;

    const makeChild = () => {
        const cls = new Set();
        const listeners = new Map();
        return {
            className: '', textContent: '', innerHTML: '', children: [], removed: false,
            classList: { add: c => cls.add(c), remove: c => cls.delete(c), contains: c => cls.has(c) },
            setAttribute() {},
            appendChild(c) { this.children.push(c); return c; },
            addEventListener(t, fn) { listeners.set(t, fn); },
            fire(t) { listeners.get(t)?.(); },
            remove() { this.removed = true; }
        };
    };

    const stack = {
        children: [],
        appendChild(c) { this.children.push(c); return c; },
        matches(sel) { return sel === ':popover-open' && isOpen; },
        showPopover() {
            if (shouldThrowShow) throw new Error('detached');
            showCalls++;
            isOpen = true;
        },
        hidePopover() {
            if (shouldThrowHide) throw new Error('already-closed');
            hideCalls++;
            isOpen = false;
        }
    };

    global.document = {
        getElementById: id => (id === 'toast-stack' ? stack : null),
        createElement: () => makeChild()
    };

    // 1. First toast opens popover top-layer
    toastMod.showToast('Copied Prompt 1', 'success');
    assert.equal(showCalls, 1);
    assert.equal(hideCalls, 0);
    assert.equal(isOpen, true);

    // 2. Duplicate toast re-promotes popover (hide -> show) so it stays above showModal() dialogs
    toastMod.showToast('Copied Prompt 1', 'success');
    assert.equal(hideCalls, 1);
    assert.equal(showCalls, 2);

    // 3. Second distinct toast also re-promotes
    toastMod.showToast('Copied Prompt 2', 'info');
    assert.equal(hideCalls, 2);
    assert.equal(showCalls, 3);

    // 4. Dismissing first toast while second stays active keeps popover open
    stack.children[0].children[1].fire('click');
    for (const [id, fn] of [...timers.entries()]) {
        if (id >= 4) { timers.delete(id); fn(); }
    }
    assert.equal(isOpen, true);

    // 5. Dismissing last toast hides popover when empty
    for (const fn of [...timers.values()]) fn();
    for (const fn of [...timers.values()]) fn();
    assert.equal(isOpen, false);

    // 6. Throwing showPopover / hidePopover & missing stack on hide are swallowed safely
    shouldThrowShow = true;
    toastMod.showToast('Throws show', 'warn');
    shouldThrowShow = false;
    isOpen = true;
    shouldThrowHide = true;
    for (const fn of [...timers.values()]) fn();
    for (const fn of [...timers.values()]) fn();
    shouldThrowHide = false;

    // 7. Closed popover & missing stack on empty hide are no-ops
    toastMod.showToast('Closed hide', 'info');
    isOpen = false;
    for (const fn of [...timers.values()]) fn();
    for (const fn of [...timers.values()]) fn();

    toastMod.showToast('Detached hide', 'info');
    global.document = { getElementById: () => null, createElement: () => makeChild() };
    for (const fn of [...timers.values()]) fn();
    for (const fn of [...timers.values()]) fn();
});

test('copyButtonWithFeedback supports 2200ms reset and onCopied live-status callback', async () => {
    const labelEl = { textContent: 'Copy Prompt 1' };
    const timers = [];
    global.window = {
        setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
        clearTimeout: () => {}
    };
    Object.defineProperty(global, 'navigator', {
        value: { clipboard: { writeText: async () => {} } },
        configurable: true, writable: true
    });

    const btn = {
        dataset: {},
        attrs: new Map([['title', 'Copy Prompt 1']]),
        classList: { s: new Set(), add(c) { this.s.add(c); }, remove(c) { this.s.delete(c); } },
        getAttribute(k) { return this.attrs.get(k) ?? null; },
        setAttribute(k, v) { this.attrs.set(k, String(v)); },
        querySelector: sel => (sel === '.tp-nb-copy-lbl' ? labelEl : null)
    };

    let statusAnnouncement = '';
    clipboardMod.copyButtonWithFeedback(btn, {
        text: 'Prompt 1 body',
        labelSelector: '.tp-nb-copy-lbl',
        defaultLabel: 'Copy Prompt 1',
        copiedLabel: '✓ Đã sao chép Prompt 1',
        successMsg: 'Đã sao chép Prompt 1.',
        resetMs: 2200,
        onCopied: () => { statusAnnouncement = 'Đã sao chép Prompt 1.'; },
        onReset: () => { statusAnnouncement = ''; }
    });
    await new Promise(r => origSetTimeout(r, 10));

    assert.equal(btn.classList.s.has('is-copied'), true);
    assert.equal(labelEl.textContent, '✓ Đã sao chép Prompt 1');
    assert.equal(statusAnnouncement, 'Đã sao chép Prompt 1.');
    assert.equal(timers[0].ms, 2200);

    timers[0].fn();
    assert.equal(btn.classList.s.has('is-copied'), false);
    assert.equal(labelEl.textContent, 'Copy Prompt 1');
    assert.equal(statusAnnouncement, '');
});

test('NotebookLM dialog renderer & CSS lock responsive sizing, wrapped scope chips, copy buttons, and contain:none', () => {
    const baseState = {
        isOpen: true,
        scope: 'all',
        detailLevel: 'full',
        activeTab: 'research',
        isSampleVisible: true,
        rawJsonText: '',
        validation: null,
        importMode: 'merge',
        progressDefault: 'expanded',
        isHydrating: false,
        context: {
            origin: 'TP. Hồ Chí Minh',
            destination: 'Thượng Hải',
            departDate: '2027-01-03',
            returnDate: '2027-01-06',
            days: 4,
            adults: 2,
            children: 0,
            scope: 'all',
            detailLevel: 'full',
            lang: 'vi'
        }
    };

    const htmlP1 = dialogRendererMod.renderNotebookBridgeDialog(baseState);
    assert.match(htmlP1, /id="btn-nb-copy-p1"[^>]*>.*class="tp-nb-copy-lbl"/);
    assert.match(htmlP1, /id="tp-nb-copy-status"[^>]*role="status"[^>]*aria-live="polite"/);
    assert.doesNotMatch(htmlP1, />×</);

    assert.equal(dialogRendererMod.renderNotebookBridgeDialog({ ...baseState, isOpen: false }), '');
    assert.match(dialogRendererMod.renderNotebookTriggerButton('all'), /data-open-notebook="all"/);
    assert.match(dialogRendererMod.renderNotebookTriggerButton('hotels', 'Custom'), /Custom/);

    assert.match(dialogRendererMod.renderNotebookValidationMarkup(null, '   '), /tp-nb-val-empty/);
    assert.equal(dialogRendererMod.renderNotebookValidationMarkup(null, '{'), '');
    assert.match(dialogRendererMod.renderNotebookValidationMarkup({ isValid: false, errors: ['Bad'], warnings: [], hasStrippedFence: false, counts: { flights: 0, returnFlights: 0, hotels: 0, foods: 0, activities: 0, skippedCount: 0 } }, '{'), /is-error/);
    const okFull = dialogRendererMod.renderNotebookValidationMarkup({
        isValid: true, errors: [], warnings: ['W1'], hasStrippedFence: true,
        counts: { flights: 1, returnFlights: 1, trains: 1, returnTrains: 1, hotels: 2, foods: 3, activities: 4, itineraryDays: 2, skippedCount: 1 }
    }, '{}');
    assert.match(okFull, /tp-nb-val-note/);
    assert.match(okFull, /tp-nb-val-warns/);
    const okMin = dialogRendererMod.renderNotebookValidationMarkup({
        isValid: true, errors: [], warnings: [], hasStrippedFence: false,
        counts: { flights: 0, returnFlights: 0, hotels: 0, foods: 0, activities: 0, skippedCount: 0 }
    }, '{}');
    assert.match(okMin, /is-ok/);

    i18nMod.setLanguage('en');
    const htmlP2 = dialogRendererMod.renderNotebookBridgeDialog({ ...baseState, activeTab: 'schema' });
    assert.match(htmlP2, /id="btn-nb-copy-p2"/);
    assert.match(htmlP2, /id="btn-nb-copy-schema"/);
    assert.match(htmlP2, /Copy JSON Schema/);
    assert.doesNotMatch(dialogRendererMod.renderNotebookBridgeDialog({ ...baseState, activeTab: 'schema', isSampleVisible: false }), /tp-nb-sample/);

    const htmlImp1 = dialogRendererMod.renderNotebookBridgeDialog({
        ...baseState, activeTab: 'import', importMode: 'merge', progressDefault: 'expanded',
        validation: { isValid: true, errors: [], warnings: [], hasStrippedFence: false, counts: { flights: 1, returnFlights: 0, hotels: 0, foods: 0, activities: 0, skippedCount: 0 } },
        isHydrating: false
    });
    assert.match(htmlImp1, /id="btn-nb-import-apply">/);
    const htmlImp2 = dialogRendererMod.renderNotebookBridgeDialog({
        ...baseState, activeTab: 'import', importMode: 'fill_missing', progressDefault: 'auto_minimize', isHydrating: true
    });
    assert.match(htmlImp2, /id="btn-nb-import-apply" disabled/);
    assert.match(dialogRendererMod.renderNotebookBridgeDialog({ ...baseState, activeTab: 'import', importMode: 'replace' }), /value="replace" checked/);

    const nbCss = fs.readFileSync(path.join(ROOT, 'src/features/notebook-bridge/ui/notebook-bridge.css'), 'utf8');
    assert.match(nbCss, /width:\s*min\(1040px,\s*90vw\)/);
    assert.match(nbCss, /height:\s*min\(86vh,\s*860px\);\s*height:\s*min\(86dvh,\s*860px\)/);
    assert.match(nbCss, /width:\s*min\(92vw,\s*860px\)/);
    assert.match(nbCss, /max-height:\s*88vh;\s*max-height:\s*88dvh/);
    assert.match(nbCss, /\.tp-nb-scope-pills\s*\{[^}]*flex-wrap:\s*wrap/);
    assert.match(nbCss, /\.tp-nb-preview\s*\{[^}]*flex:\s*1 1 auto;[^}]*min-height:\s*clamp\(260px,\s*44vh,\s*520px\)/);
    assert.match(nbCss, /\.tp-nb-copy-btn\.is-copied/);

    const toolsCss = fs.readFileSync(path.join(ROOT, 'src/app/pages/page-tools.css'), 'utf8');
    assert.match(toolsCss, /page-tools:has\(dialog\[open\]\)/);
    assert.match(toolsCss, /page-trips:has\(dialog\[open\]\)/);

    const bindNb = fs.readFileSync(path.join(ROOT, 'src/features/itinerary/ui/bindings/bind-notebook.ts'), 'utf8');
    assert.match(bindNb, /copyButtonWithFeedback\(/);
    assert.match(bindNb, /resetMs:\s*2200/);
    assert.doesNotMatch(bindNb, /navigator\.clipboard\.writeText/);
});
