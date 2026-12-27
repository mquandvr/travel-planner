'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const origWindow = global.window;
const origDocument = global.document;
const origSetTimeout = global.setTimeout;
let comboboxMod;

test.before(async () => {
    comboboxMod = await loadTsModule(path.join(ROOT, 'src/features/trip-form/ui/city-combobox.ts'));
});

test.afterEach(() => {
    global.window = origWindow;
    global.document = origDocument;
    global.setTimeout = origSetTimeout;
});

function createFakeEl(tag, opts = {}) {
    const classes = new Set(opts.classes || []);
    const attrs = new Map();
    const listeners = new Map();
    const el = {
        tagName: tag.toUpperCase(),
        value: opts.value || '',
        hidden: Boolean(opts.hidden),
        textContent: '',
        innerHTML: '',
        style: {},
        dataset: { ...(opts.dataset || {}) },
        classList: {
            add: c => classes.add(c),
            remove: c => classes.delete(c),
            contains: c => classes.has(c),
            toggle: (c, force) => (force ? classes.add(c) : classes.delete(c))
        },
        setAttribute: (k, v) => attrs.set(k, String(v)),
        getAttribute: k => attrs.get(k) ?? null,
        addEventListener(type, fn) {
            const list = listeners.get(type) || [];
            list.push(fn);
            listeners.set(type, list);
        },
        dispatchEvent(evt) {
            for (const fn of (listeners.get(evt.type) || [])) fn(evt);
            return true;
        },
        select() { el.selected = true; },
        focus() { el.focused = true; },
        scrollIntoView() { el.scrolled = true; },
        getBoundingClientRect: () => ({ left: 20, right: 260, top: 80, bottom: 116, width: 240, height: 36 }),
        contains: node => node === el,
        ownerDocument: null,
        querySelector: () => null,
        querySelectorAll: () => []
    };
    return el;
}

function makeComboDom(doc, { withIata = true, withToggle = true, initialValue = '' } = {}) {
    const box = createFakeEl('div');
    const input = createFakeEl('input', { value: initialValue });
    const list = createFakeEl('div', { hidden: true });
    const toggle = withToggle ? createFakeEl('button') : null;
    const iata = withIata ? createFakeEl('span', { hidden: true }) : null;
    input.ownerDocument = doc;
    list.ownerDocument = doc;

    let optButtons = [];
    Object.defineProperty(list, 'innerHTML', {
        get: () => list._html || '',
        set(html) {
            list._html = String(html);
            optButtons = [];
            const re = /data-city-opt="([^"]*)"[^>]*data-city-code="([^"]*)"[^>]*data-city-road="([^"]*)"/g;
            let m;
            while ((m = re.exec(list._html))) {
                optButtons.push(createFakeEl('button', {
                    classes: m[0].includes('is-active') ? ['tp-city-opt', 'is-active'] : ['tp-city-opt'],
                    dataset: { cityOpt: m[1], cityCode: m[2], cityRoad: m[3] }
                }));
            }
        }
    });
    list.querySelectorAll = sel => (sel === '[data-city-opt]' ? optButtons : []);
    list.querySelector = sel => (sel === '.tp-city-opt.is-active' ? (optButtons[0] || null) : null);

    box.contains = node => node === box || node === input || node === list || node === toggle;
    box.querySelector = sel => {
        if (sel === '.tp-city-input') return input;
        if (sel === '.tp-city-dropdown') return list;
        if (sel === '[data-city-toggle]') return toggle;
        if (sel === '[data-city-iata]') return iata;
        return null;
    };
    return { box, input, list, toggle, iata, getOpts: () => optButtons };
}

test('bindCityComboboxes handles search, keyboard navigation, road-only hasAirport:false badges, blur, toggle, and guards', () => {
    const win = { innerWidth: 1024, innerHeight: 800 };
    const doc = { defaultView: win, activeElement: null, getElementById: () => null };
    global.window = win;
    global.document = doc;
    global.setTimeout = fn => { fn(); return 1; };

    const c1 = makeComboDom(doc, { withIata: true, withToggle: true, initialValue: 'Hà Nội' });
    const c2 = makeComboDom(doc, { withIata: false, withToggle: false, initialValue: '' });
    const brokenBox = createFakeEl('div'); // missing input & list -> early return
    const root = createFakeEl('div');
    root.querySelectorAll = sel => (sel === '[data-city-combo]' ? [c1.box, c2.box, brokenBox] : []);

    comboboxMod.bindCityComboboxes(root);

    // Focus opens dropdown, selects text, clamps position
    c1.input.dispatchEvent({ type: 'focus' });
    assert.equal(c1.input.selected, true);
    assert.equal(c1.list.hidden, false);
    assert.equal(c1.box.classList.contains('is-open'), true);

    // Click when already open stays open; toggleBtn closes then reopens
    c1.input.dispatchEvent({ type: 'click' });
    let prevented = false;
    c1.toggle.dispatchEvent({ type: 'mousedown', preventDefault() { prevented = true; } });
    assert.equal(prevented, true);
    assert.equal(c1.list.hidden, true);
    c1.input.dispatchEvent({ type: 'click' });
    assert.equal(c1.list.hidden, false);

    // Toggle when closed focuses & opens
    c1.toggle.dispatchEvent({ type: 'mousedown', preventDefault() {} });
    assert.equal(c1.list.hidden, true);
    c1.toggle.dispatchEvent({ type: 'mousedown', preventDefault() {} });
    assert.equal(c1.input.focused, true);
    assert.equal(c1.list.hidden, false);

    // Input for road-only destination (Sa Pa -> hasAirport: false -> is-road badge)
    c1.list.hidden = true;
    c1.input.value = 'sa pa';
    c1.input.dispatchEvent({ type: 'input' });
    assert.equal(c1.list.hidden, false);
    assert.equal(c1.iata.classList.contains('is-road'), true);
    assert.equal(c1.iata.hidden, false);

    // ArrowDown / ArrowUp / Enter selection dispatches input + change events
    const fired = [];
    c1.input.addEventListener('change', () => fired.push('change'));
    c1.input.dispatchEvent({ type: 'keydown', key: 'ArrowDown', preventDefault() {} });
    c1.input.dispatchEvent({ type: 'keydown', key: 'ArrowUp', preventDefault() {} });
    c1.input.dispatchEvent({ type: 'keydown', key: 'Enter', preventDefault() {} });
    assert.equal(c1.input.value, 'Sa Pa');
    assert.equal(c1.list.hidden, true);
    assert.deepEqual(fired, ['change']);

    // ArrowDown when hidden reopens; ArrowUp when hidden is a no-op; Escape restores lastValid
    c1.input.dispatchEvent({ type: 'keydown', key: 'ArrowUp', preventDefault() {} });
    c1.input.dispatchEvent({ type: 'keydown', key: 'ArrowDown', preventDefault() {} });
    assert.equal(c1.list.hidden, false);
    c1.input.dispatchEvent({ type: 'keydown', key: 'ArrowDown', preventDefault() {} });
    c1.input.dispatchEvent({ type: 'keydown', key: 'ArrowUp', preventDefault() {} });
    c1.input.value = 'temporary';
    c1.input.dispatchEvent({ type: 'keydown', key: 'Escape' });
    assert.equal(c1.input.value, 'Sa Pa');
    assert.equal(c1.list.hidden, true);

    // Mousedown on option button selects it (and handles fallback empty datasets)
    c1.input.dispatchEvent({ type: 'focus' });
    const opts = c1.getOpts();
    assert.ok(opts.length > 0);
    opts[0].dataset.cityOpt = '';
    opts[0].dataset.cityCode = '';
    opts[0].dataset.cityRoad = '0';
    opts[0].dispatchEvent({ type: 'mousedown', preventDefault() {} });
    assert.equal(c1.input.value, 'Sa Pa');

    // Non-matching query yields 0 items (ArrowDown/ArrowUp/Enter safe when empty)
    c1.input.value = 'zzz-no-city-match';
    c1.input.dispatchEvent({ type: 'input' });
    assert.equal(c1.iata.hidden, true);
    c1.input.dispatchEvent({ type: 'keydown', key: 'ArrowDown', preventDefault() {} });
    c1.input.dispatchEvent({ type: 'keydown', key: 'ArrowUp', preventDefault() {} });
    c1.input.dispatchEvent({ type: 'keydown', key: 'Enter', preventDefault() {} });

    // Blur: inside box (no-op), custom non-catalog text, empty value, and known city
    doc.activeElement = c1.input;
    c1.input.dispatchEvent({ type: 'blur' });
    assert.equal(c1.list.hidden, false);

    doc.activeElement = null;
    c1.input.value = 'Custom Village';
    c1.input.dispatchEvent({ type: 'blur' });
    assert.equal(c1.list.hidden, true);

    c1.input.value = '   ';
    c1.input.dispatchEvent({ type: 'blur' });
    assert.equal(c1.input.value, '');

    c1.input.value = 'da nang';
    c1.input.dispatchEvent({ type: 'blur' });
    assert.equal(c1.input.value, 'Đà Nẵng');
    assert.equal(c1.iata.textContent, 'DAD');

    // Second combobox without iataEl / toggleBtn & opening it closes first combobox
    c1.input.dispatchEvent({ type: 'focus' });
    c2.input.dispatchEvent({ type: 'focus' });
    assert.equal(c1.list.hidden, true);
    assert.equal(c2.list.hidden, false);
    c2.input.value = 'tokyo';
    c2.input.dispatchEvent({ type: 'input' });
    assert.equal(c2.box.classList.contains('is-open'), true);
});
