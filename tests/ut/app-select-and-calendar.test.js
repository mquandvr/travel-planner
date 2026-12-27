'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const origDoc = global.document;
const origWin = global.window;
const origCss = global.CSS;

let appSelect;
let datePicker;
let i18nMod;

test.before(async () => {
    appSelect = await loadTsModule(path.join(ROOT, 'src/components/app-select.ts'));
    datePicker = await loadTsModule(path.join(ROOT, 'src/features/trip-form/ui/date-range-picker.ts'));
    i18nMod = await loadTsModule(path.join(ROOT, 'src/core/i18n/index.ts'));
});

test.afterEach(() => {
    global.document = origDoc;
    global.window = origWin;
    global.CSS = origCss;
    i18nMod.setLanguage('vi');
});

function mkFakeEl(tag, opts = {}) {
    const classes = new Set(opts.classes || []);
    const attrs = new Map(Object.entries(opts.attrs || {}));
    const listeners = new Map();
    const el = {
        tagName: tag.toUpperCase(),
        id: opts.id || '',
        value: opts.value ?? '',
        textContent: opts.textContent ?? '',
        hidden: Boolean(opts.hidden),
        tabIndex: 0,
        style: {},
        dataset: { ...(opts.dataset || {}) },
        children: [],
        parentNode: null,
        ownerDocument: opts.ownerDocument || null,
        classList: {
            add: (...c) => c.forEach(x => classes.add(x)),
            remove: (...c) => c.forEach(x => classes.delete(x)),
            contains: c => classes.has(c),
            toggle: (c, f) => (f === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c)) : (f ? classes.add(c) : classes.delete(c)))
        },
        get className() { return [...classes].join(' '); },
        set className(v) { classes.clear(); String(v).split(/\s+/).filter(Boolean).forEach(x => classes.add(x)); },
        getAttribute: k => (attrs.has(k) ? attrs.get(k) : null),
        setAttribute: (k, v) => attrs.set(k, String(v)),
        hasAttribute: k => attrs.has(k),
        removeAttribute: k => attrs.delete(k),
        addEventListener: (t, fn) => { const arr = listeners.get(t) || []; arr.push(fn); listeners.set(t, arr); },
        dispatchEvent: ev => { (listeners.get(ev.type) || []).forEach(fn => fn(ev)); return true; },
        append(...nodes) { nodes.forEach(n => this.appendChild(n)); },
        appendChild(n) { n.parentNode = this; this.children.push(n); return n; },
        insertBefore(n, ref) { n.parentNode = this; const i = this.children.indexOf(ref); if (i >= 0) this.children.splice(i, 0, n); else this.children.push(n); return n; },
        focus() { el.focused = true; if (global.document) global.document.activeElement = el; },
        getBoundingClientRect: () => ({ left: 20, right: 200, top: 80, bottom: 116, width: 180, height: 36 }),
        closest(sel) {
            let cur = this;
            while (cur) {
                if (sel === '.tp-cselect-wrap' && cur.classList.contains('tp-cselect-wrap')) return cur;
                if (sel === 'label' && cur.tagName === 'LABEL') return cur;
                if (sel === '[data-cselect-close]' && cur.dataset.cselectClose) return cur;
                if (sel === '.tp-cselect-opt' && cur.classList.contains('tp-cselect-opt')) return cur;
                cur = cur.parentNode;
            }
            return null;
        },
        querySelector(sel) { return this.querySelectorAll(sel)[0] || null; },
        querySelectorAll(sel) {
            const out = [];
            const visit = node => {
                for (const c of (node.children || [])) {
                    const match = (sel === 'select' && c.tagName === 'SELECT')
                        || (sel === '.tp-cselect-wrap.is-open' && c.classList.contains('tp-cselect-wrap') && c.classList.contains('is-open'))
                        || (sel === '.tp-cselect-trigger' && c.classList.contains('tp-cselect-trigger'))
                        || (sel === '.tp-cselect-menu' && c.classList.contains('tp-cselect-menu'))
                        || (sel === '.tp-cselect-label' && c.classList.contains('tp-cselect-label'))
                        || (sel === '.tp-cselect-opt' && c.classList.contains('tp-cselect-opt'))
                        || (sel === '.tp-cselect-opt.is-selected' && c.classList.contains('tp-cselect-opt') && c.classList.contains('is-selected'))
                        || (sel === 'span' && c.tagName === 'SPAN');
                    if (match) out.push(c);
                    visit(c);
                }
            };
            visit(this);
            return out;
        }
    };
    let rawHtml = '';
    Object.defineProperty(el, 'innerHTML', {
        get: () => rawHtml,
        set(v) {
            rawHtml = String(v);
            if (el.classList.contains('tp-cselect-menu')) {
                el.children = [];
                const closeBtn = mkFakeEl('button', { dataset: { cselectClose: '1' } });
                el.appendChild(closeBtn);
                for (const m of rawHtml.matchAll(/data-cval="([^"]*)"[^>]*>([^<]*)</g)) {
                    const isSel = m[0].includes('is-selected');
                    const btn = mkFakeEl('button', {
                        classes: isSel ? ['tp-cselect-opt', 'is-selected'] : ['tp-cselect-opt'],
                        dataset: { cval: m[1] }, textContent: m[2]
                    });
                    el.appendChild(btn);
                }
            }
        }
    });
    return el;
}

test('enhanceCustomSelects covers wrapping, aria fallbacks, keyboard/click/escape, clamping, and idempotent updates', () => {
    const docListeners = new Map();
    const root = mkFakeEl('div');
    const win = { innerWidth: 1024, innerHeight: 800 };
    global.window = win;
    global.CSS = { escape: s => s };

    const labelFor = mkFakeEl('label', { textContent: 'For Label' });
    const spanInLabel = mkFakeEl('span', { textContent: 'Span Label' });
    labelFor.appendChild(spanInLabel);

    const doc = {
        defaultView: win,
        activeElement: null,
        createElement: tag => mkFakeEl(tag, { ownerDocument: doc }),
        addEventListener: (t, fn) => { const arr = docListeners.get(t) || []; arr.push(fn); docListeners.set(t, arr); },
        querySelector: sel => (sel.startsWith('label[for=') ? labelFor : root.querySelector(sel)),
        querySelectorAll: sel => root.querySelectorAll(sel)
    };
    global.document = doc;

    const mkSelect = (opts = {}) => {
        const s = mkFakeEl('select', { ...opts, ownerDocument: doc });
        s.options = (opts.options || [{ value: 'a', textContent: 'Opt A' }, { value: 'b', textContent: 'Opt B' }]);
        s.value = s.options[0].value;
        Object.defineProperty(s, 'selectedIndex', { get: () => s.options.findIndex(o => o.value === s.value) });
        return s;
    };

    const s1 = mkSelect({ id: 'sel1', classes: ['tp-pref-select'], attrs: { 'aria-label': 'Sort' } });
    const s2 = mkSelect({ id: 'sel2', attrs: { 'aria-labelledby': 'lbl2' } });
    const s3 = mkSelect({ id: 'sel3' }); // linked via label[for=sel3]
    const orphanSelect = mkSelect({ id: 'orphan' }); // no parentNode -> skipped
    const labelWrap = mkFakeEl('label', { textContent: 'Closest Label' });
    const s4 = mkSelect({ id: '' }); // closest label
    labelWrap.appendChild(s4);
    root.append(s1, s2, s3, labelWrap);
    // Include orphanSelect via custom querySelectorAll override on a test wrapper
    const rootWithOrphan = { querySelectorAll: () => [s1, s2, s3, s4, orphanSelect] };

    appSelect.enhanceCustomSelects(rootWithOrphan);
    assert.equal(s1.dataset.cselectBound, '1');
    const wrap1 = s1.parentNode;
    assert.equal(wrap1.classList.contains('is-compact'), true);
    const trig1 = wrap1.querySelector('.tp-cselect-trigger');
    const menu1 = wrap1.querySelector('.tp-cselect-menu');
    assert.equal(trig1.getAttribute('aria-label'), 'Sort');
    assert.equal(s2.parentNode.querySelector('.tp-cselect-trigger').getAttribute('aria-labelledby'), 'lbl2');
    assert.equal(s3.parentNode.querySelector('.tp-cselect-trigger').getAttribute('aria-label'), 'Span Label');
    assert.equal(s4.parentNode.querySelector('.tp-cselect-trigger').getAttribute('aria-label'), 'Closest Label');

    // Open menu via click (desktop clamping), open second menu closes first, select option via click
    trig1.dispatchEvent({ type: 'click' });
    assert.equal(wrap1.classList.contains('is-open'), true);
    const trig2 = s2.parentNode.querySelector('.tp-cselect-trigger');
    trig2.dispatchEvent({ type: 'click' });
    assert.equal(wrap1.classList.contains('is-open'), false);
    assert.equal(s2.parentNode.classList.contains('is-open'), true);

    // Keyboard open on trig1, ArrowDown/ArrowUp/Escape in menu1
    trig1.dispatchEvent({ type: 'keydown', key: 'ArrowDown', preventDefault() {} });
    assert.equal(wrap1.classList.contains('is-open'), true);
    menu1.dispatchEvent({ type: 'keydown', key: 'ArrowDown', preventDefault() {} });
    menu1.dispatchEvent({ type: 'keydown', key: 'ArrowUp', preventDefault() {} });
    menu1.dispatchEvent({ type: 'keydown', key: 'Escape', preventDefault() {} });
    assert.equal(wrap1.classList.contains('is-open'), false);

    // Click option b, click same option, click close button, click outside menu, document Escape
    trig1.dispatchEvent({ type: 'click' });
    let changed = 0;
    s1.addEventListener('change', () => { changed++; });
    const opts1 = menu1.querySelectorAll('.tp-cselect-opt');
    menu1.dispatchEvent({ type: 'click', target: opts1[1] });
    assert.equal(s1.value, 'b');
    assert.equal(changed, 1);
    menu1.dispatchEvent({ type: 'click', target: opts1[1] });
    trig1.dispatchEvent({ type: 'click' });
    menu1.dispatchEvent({ type: 'click', target: menu1.children[0] }); // close btn
    assert.equal(wrap1.classList.contains('is-open'), false);
    menu1.dispatchEvent({ type: 'click', target: menu1 }); // non-option click

    // Global click outside + global Escape
    trig1.dispatchEvent({ type: 'click' });
    docListeners.get('click')[0]({ target: mkFakeEl('div') });
    assert.equal(wrap1.classList.contains('is-open'), false);
    docListeners.get('keydown')[0]({ key: 'Enter', stopImmediatePropagation() {} });
    docListeners.get('keydown')[0]({ key: 'Escape', stopImmediatePropagation() {} }); // none open
    trig1.dispatchEvent({ type: 'click' });
    let stopped = false;
    docListeners.get('keydown')[0]({ key: 'Escape', stopImmediatePropagation() { stopped = true; } });
    assert.equal(stopped, true);
    assert.equal(wrap1.classList.contains('is-open'), false);

    // Re-enhance already-bound select after changing aria-label & options
    s1.setAttribute('aria-label', 'New Sort');
    s1.options.push({ value: 'c', textContent: 'Opt C' });
    appSelect.enhanceCustomSelects(root);
    assert.equal(trig1.getAttribute('aria-label'), 'New Sort');
    assert.equal(menu1.querySelectorAll('.tp-cselect-opt').length, 3);
    global.document = undefined;
    appSelect.enhanceCustomSelects();
});

test('date-range-picker covers getNextFridayIso, EN/VI render, presets, nav, Escape, and depart/return selection', () => {
    assert.equal(datePicker.getNextFridayIso(new Date(2026, 4, 15)), '2026-05-22'); // Friday -> +7 days
    assert.equal(datePicker.getNextFridayIso(new Date(2026, 4, 14)), '2026-05-15'); // Thursday -> +1 day
    assert.equal(datePicker.renderCalendarPopover({ isOpen: false, picking: 'depart', viewYear: 2026, viewMonth: 5 }, '2026-06-01', '2026-06-05'), '');

    i18nMod.setLanguage('en');
    const enHtml = datePicker.renderCalendarPopover({ isOpen: true, picking: 'return', viewYear: 2026, viewMonth: 5 }, '2026-06-05', '2026-06-08');
    assert.ok(enHtml.includes('June 2026') && enHtml.includes('is-in-range'));
    assert.equal(datePicker.applyCalendarPreset('weekend', '').departDate.length, 10);
    assert.equal(datePicker.applyCalendarPreset('unknown', '2026-06-01').returnDate, '2026-06-04');

    // bindCalendarPopover: missing popover guard, backdrop/close/Escape, nav, preset, depart & return date clicks
    const cal = { isOpen: true, picking: 'depart', viewYear: 2026, viewMonth: 5 };
    const applied = [];
    let rerenders = 0;
    datePicker.bindCalendarPopover({ root: { querySelector: () => null }, getCal: () => cal, getState: () => ({}), applyDates: () => {}, rerender: () => {} });

    const backdrop = mkFakeEl('div');
    const closeBtn = mkFakeEl('button');
    const navNext = mkFakeEl('button', { dataset: { calNav: '1' } });
    const presetBtn = mkFakeEl('button', { dataset: { calPreset: '2n' } });
    const emptyDateBtn = mkFakeEl('button', { dataset: { calDate: '' } });
    const d1 = mkFakeEl('button', { dataset: { calDate: '2026-06-10' } });
    const dEarly = mkFakeEl('button', { dataset: { calDate: '2026-06-02' } });
    const dLate = mkFakeEl('button', { dataset: { calDate: '2026-06-14' } });
    const pop = mkFakeEl('div');
    pop.querySelector = sel => (sel === '#btn-cal-close' ? closeBtn : null);
    pop.querySelectorAll = sel => {
        if (sel === '[data-cal-nav]') return [navNext];
        if (sel === '[data-cal-preset]') return [presetBtn];
        if (sel === '[data-cal-date]') return [emptyDateBtn, d1, dEarly, dLate];
        return [];
    };
    const state = { departDate: '2026-06-05', returnDate: '2026-06-08' };
    const root = { querySelector: sel => (sel === '#tp-cal-popover' ? pop : (sel === '#tp-cal-backdrop' ? backdrop : null)) };

    datePicker.bindCalendarPopover({
        root, getCal: () => cal, getState: () => state,
        applyDates: (d, r) => { state.departDate = d; state.returnDate = r; applied.push([d, r]); },
        rerender: () => { rerenders++; }
    });
    navNext.dispatchEvent({ type: 'click' });
    assert.equal(cal.viewMonth, 6);
    presetBtn.dispatchEvent({ type: 'click' });
    assert.equal(cal.isOpen, false);
    cal.isOpen = true; cal.picking = 'depart';
    emptyDateBtn.dispatchEvent({ type: 'click' });
    d1.dispatchEvent({ type: 'click' }); // depart > curReturn -> return clamped to depart
    assert.equal(cal.picking, 'return');
    assert.deepEqual(applied.at(-1), ['2026-06-10', '2026-06-10']);
    dEarly.dispatchEvent({ type: 'click' }); // return < depart -> clamped to depart
    assert.deepEqual(applied.at(-1), ['2026-06-10', '2026-06-10']);
    cal.isOpen = true; cal.picking = 'return';
    dLate.dispatchEvent({ type: 'click' });
    assert.deepEqual(applied.at(-1), ['2026-06-10', '2026-06-14']);
    cal.isOpen = true;
    pop.dispatchEvent({ type: 'keydown', key: 'Escape', preventDefault() {} });
    assert.equal(cal.isOpen, false);
    cal.isOpen = true;
    backdrop.dispatchEvent({ type: 'click' });
    assert.equal(cal.isOpen, false);
    assert.ok(rerenders >= 6);
});
