'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const origDoc = global.document;
const origWin = global.window;
const origCustomEvent = global.CustomEvent;

let formHelper;
let formElementMod;

test.before(async () => {
    formHelper = await loadTsModule(path.join(ROOT, 'src/features/trip-form/ui/trip-form.helper.ts'));
    formElementMod = await loadTsModule(path.join(ROOT, 'src/features/trip-form/ui/trip-form.element.ts'));
});

test.afterEach(() => {
    global.document = origDoc;
    global.window = origWin;
    global.CustomEvent = origCustomEvent;
});

function mkField(id, value = '', extra = {}) {
    const listeners = new Map();
    const attrs = new Map();
    const classes = new Set();
    return {
        id, value, hidden: false, disabled: false, textContent: '', innerHTML: '',
        get ownerDocument() { return global.document; },
        appendChild() {},
        insertAdjacentElement() {},
        dataset: { ...(extra.dataset || {}) },
        classList: { add: c => classes.add(c), remove: c => classes.delete(c), contains: c => classes.has(c), toggle: (c, f) => (f ? classes.add(c) : classes.delete(c)) },
        getAttribute: k => attrs.get(k) ?? null,
        setAttribute: (k, v) => attrs.set(k, String(v)),
        removeAttribute: k => attrs.delete(k),
        addEventListener: (t, fn) => { const arr = listeners.get(t) || []; arr.push(fn); listeners.set(t, arr); },
        dispatchEvent: ev => { (listeners.get(ev.type) || []).forEach(fn => fn(ev)); return true; },
        closest: sel => extra.closest?.(sel) ?? null,
        querySelector: sel => extra.querySelector?.(sel) ?? null,
        querySelectorAll: () => [],
        focus() {},
        scrollIntoView() {}
    };
}

test('trip-form.helper covers parseIsoYearMonth, formatDaysNightsLabel, readTripFormValues, applyTripFormDates, and collectSubmitFieldErrors', () => {
    assert.equal(formHelper.parseIsoYearMonth('bad-iso').year >= 2024, true);
    assert.equal(formHelper.parseIsoYearMonth('2026-07-10').month, 6);
    assert.ok(formHelper.formatDaysNightsLabel(0).includes('1'));

    const fields = {
        '#tp-origin': mkField('tp-origin', 'Hà Nội'),
        '#tp-destination': mkField('tp-destination', 'Đà Nẵng'),
        '#tp-depart': mkField('tp-depart', '2026-06-01'),
        '#tp-return': mkField('tp-return', '2026-06-04'),
        '#tp-depart-display': mkField('tp-depart-display', '01/06/2026'),
        '#tp-return-display': mkField('tp-return-display', '04/06/2026'),
        '#tp-days': mkField('tp-days', '4'),
        '#tp-days-display': mkField('tp-days-display', ''),
        '#tp-adults': mkField('tp-adults', '2'),
        '#tp-children': mkField('tp-children', '1'),
        '#tp-trip-style': mkField('tp-trip-style', 'food'),
        '#tp-extra-notes': mkField('tp-extra-notes', 'seafood')
    };
    const root = { querySelector: sel => fields[sel] || null };
    const req = formHelper.readTripFormValues(root, { origin: '', destination: '', departDate: '', returnDate: '', days: 1, adults: 1, children: 0, lang: 'vi' });
    assert.equal(req.origin, 'Hà Nội');
    assert.equal(req.adults, 2);
    assert.equal(req.tripStyle, 'food');

    // Missing fields fallback in readTripFormValues
    const emptyReq = formHelper.readTripFormValues({ querySelector: () => null }, { origin: '', destination: '', departDate: '', returnDate: '', days: 1, adults: 1, children: 0, lang: 'vi' });
    assert.equal(emptyReq.tripStyle, 'balanced');
    assert.equal(emptyReq.adults, 1);

    formHelper.applyTripFormDates(root, '2026-06-05', '2026-06-08');
    assert.equal(fields['#tp-days'].value, '4');
    assert.equal(fields['#tp-depart-display'].value, '05/06/2026');

    // collectSubmitFieldErrors: empty origin/dest, invalid dates, inverted dates, bad adults
    fields['#tp-adults'].value = '0';
    const errs1 = formHelper.collectSubmitFieldErrors(root, { ...req, origin: '', destination: '' }, mkField('d', 'bad'), mkField('r', 'bad'));
    assert.equal(errs1.length, 5);
    fields['#tp-adults'].value = '2';
    const errs2 = formHelper.collectSubmitFieldErrors(root, req, mkField('d', '10/06/2026'), mkField('r', '05/06/2026'));
    assert.equal(errs2.length, 1);
    const errs3 = formHelper.collectSubmitFieldErrors(root, { ...req, departDate: '2026-06-01', returnDate: '2026-06-05' }, null, null);
    assert.equal(errs3.length, 0);
});

test('TripFormElement covers setRequest, resetForNewTrip, refreshLanguage, swap, calendar, date/days change, and submit validation', () => {
    global.document = {
        createElement: tag => mkField(tag),
        getElementById: () => null,
        addEventListener() {},
        querySelector: () => null,
        querySelectorAll: () => []
    };
    global.CustomEvent = class { constructor(type, init) { this.type = type; this.detail = init?.detail; } };

    const iataOrigin = mkField('iata-o');
    const iataDest = mkField('iata-d');
    const origCombo = { querySelector: sel => (sel === '[data-city-iata]' ? iataOrigin : null) };
    const destCombo = { querySelector: sel => (sel === '[data-city-iata]' ? iataDest : null) };

    const fields = {
        '#tp-trip-form': mkField('tp-trip-form'),
        '#tp-origin': mkField('tp-origin', 'Hà Nội', { closest: sel => (sel === '[data-city-combo]' ? origCombo : null) }),
        '#tp-destination': mkField('tp-destination', 'Sa Pa', { closest: sel => (sel === '[data-city-combo]' ? destCombo : null) }),
        '#tp-depart': mkField('tp-depart', '2026-06-01'),
        '#tp-return': mkField('tp-return', '2026-06-04'),
        '#tp-depart-display': mkField('tp-depart-display', '01/06/2026'),
        '#tp-return-display': mkField('tp-return-display', '04/06/2026'),
        '#tp-days': mkField('tp-days', '4'),
        '#tp-days-display': mkField('tp-days-display', '4 ngày 3 đêm'),
        '#tp-adults': mkField('tp-adults', '2'),
        '#tp-children': mkField('tp-children', '0'),
        '#tp-trip-style': mkField('tp-trip-style', 'balanced'),
        '#tp-extra-notes': mkField('tp-extra-notes', ''),
        '#tp-form-error': mkField('tp-form-error'),
        '#btn-submit-trip': mkField('btn-submit-trip'),
        '#btn-swap-route': mkField('btn-swap-route'),
        '#btn-form-back-home': mkField('btn-form-back-home'),
        '#btn-reset-form': mkField('btn-reset-form'),
        '#tp-cal-host': mkField('tp-cal-host')
    };
    const calBtnDep = mkField('cal-dep', '', { dataset: { openCal: 'depart' } });
    const calBtnRet = mkField('cal-ret', '', { dataset: { openCal: 'return' } });
    const events = [];

    class TestTripForm extends formElementMod.TripFormElement {
        dataset = {};
        innerHTML = '';
        querySelector(sel) { return fields[sel] || null; }
        querySelectorAll(sel) { return sel === '[data-open-cal]' ? [calBtnDep, calBtnRet] : []; }
        dispatchEvent(ev) { events.push(ev); return true; }
    }

    const form = new TestTripForm();
    form.connectedCallback();
    assert.ok(form.innerHTML.includes('id="tp-trip-form"'));
    assert.equal(fields['#btn-submit-trip'].disabled, false);

    // Route swap updates inputs and IATA/road badges
    fields['#btn-swap-route'].dispatchEvent({ type: 'click' });
    assert.equal(fields['#tp-origin'].value, 'Sa Pa');
    assert.equal(fields['#tp-destination'].value, 'Hà Nội');
    assert.equal(iataOrigin.classList.contains('is-road'), true);
    assert.equal(iataDest.textContent, 'HAN');

    // Back home button dispatches tp:go-home
    fields['#btn-form-back-home'].dispatchEvent({ type: 'click' });
    assert.equal(events.at(-1).type, 'tp:go-home');

    // Open/toggle calendar via display inputs & trigger buttons
    fields['#tp-depart-display'].dispatchEvent({ type: 'click' });
    assert.ok(fields['#tp-cal-host'].innerHTML.includes('tp-cal-popover'));
    calBtnDep.dispatchEvent({ type: 'click' }); // toggle closed
    assert.equal(fields['#tp-cal-host'].innerHTML, '');
    calBtnRet.dispatchEvent({ type: 'click' }); // open return
    assert.ok(fields['#tp-cal-host'].innerHTML.includes('tp-cal-popover'));

    // Date display change: invalid reverts, valid updates and clamps inverted return
    fields['#tp-depart-display'].value = 'invalid';
    fields['#tp-depart-display'].dispatchEvent({ type: 'change' });
    assert.equal(fields['#tp-depart-display'].value, '01/06/2026');
    fields['#tp-depart-display'].value = '10/06/2026';
    fields['#tp-depart-display'].dispatchEvent({ type: 'change' });
    assert.equal(fields['#tp-return'].value, '2026-06-10');

    fields['#tp-return-display'].value = 'invalid';
    fields['#tp-return-display'].dispatchEvent({ type: 'change' });
    assert.equal(fields['#tp-return-display'].value, '10/06/2026');
    fields['#tp-return-display'].value = '02/06/2026'; // < depart -> clamped to depart
    fields['#tp-return-display'].dispatchEvent({ type: 'change' });
    assert.equal(fields['#tp-return'].value, '2026-06-10');
    fields['#tp-return-display'].value = '15/06/2026';
    fields['#tp-return-display'].dispatchEvent({ type: 'change' });
    assert.equal(fields['#tp-return'].value, '2026-06-15');

    // Days change updates return date
    fields['#tp-days'].value = '5';
    fields['#tp-days'].dispatchEvent({ type: 'change' });
    assert.equal(fields['#tp-return'].value, '2026-06-14');

    // Invalid submit shows errBox; valid submit dispatches tp:submit-trip
    fields['#tp-origin'].value = '';
    fields['#tp-trip-form'].dispatchEvent({ type: 'submit', preventDefault() {} });
    assert.equal(fields['#tp-form-error'].hidden, false);

    fields['#tp-origin'].value = 'Hà Nội';
    fields['#tp-destination'].value = 'Đà Nẵng';
    fields['#tp-trip-form'].dispatchEvent({ type: 'submit', preventDefault() {} });
    assert.equal(fields['#tp-form-error'].hidden, true);
    assert.equal(events.at(-1).type, 'tp:submit-trip');

    // Public methods: setRequest, refreshLanguage, resetForNewTrip, reset button, registerTripFormElement
    form.setRequest({ origin: 'HN', destination: 'DN', departDate: '2026-06-01', returnDate: '2026-06-03', days: 3, adults: 2, children: 0, lang: 'vi', extraNotes: '' });
    form.refreshLanguage();
    form.resetForNewTrip();
    fields['#btn-reset-form'].dispatchEvent({ type: 'click' });
    formElementMod.registerTripFormElement();
});
