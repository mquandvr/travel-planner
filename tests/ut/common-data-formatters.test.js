'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const origFetch = global.fetch;
const origAbortController = global.AbortController;
const origNav = global.navigator;
const origDoc = global.document;
const origWin = global.window;

let currency;
let datetime;
let clipboard;
let network;

test.before(async () => {
    currency = await loadTsModule(path.join(ROOT, 'src/common/formatters/currency.helper.ts'));
    datetime = await loadTsModule(path.join(ROOT, 'src/common/formatters/datetime.helper.ts'));
    clipboard = await loadTsModule(path.join(ROOT, 'src/common/data/clipboard.helper.ts'));
    network = await loadTsModule(path.join(ROOT, 'src/common/data/network.helper.ts'));
});

test.afterEach(() => {
    global.fetch = origFetch;
    global.AbortController = origAbortController;
    if (origNav === undefined) delete global.navigator;
    else Object.defineProperty(global, 'navigator', { value: origNav, configurable: true, writable: true });
    if (origDoc === undefined) delete global.document;
    else Object.defineProperty(global, 'document', { value: origDoc, configurable: true, writable: true });
    if (origWin === undefined) delete global.window;
    else Object.defineProperty(global, 'window', { value: origWin, configurable: true, writable: true });
    clipboard.registerCommonNotifier(() => {});
});

test('currency.helper & datetime.helper cover 100% of formatting and parsing branches', () => {
    assert.equal(currency.formatVnd(Number.NaN), '0 ₫');
    assert.equal(currency.formatVnd(125000.4), `${(125000).toLocaleString('vi-VN')} ₫`);
    assert.equal(currency.formatCompactVnd(0), '0 đ');
    assert.equal(currency.formatCompactVnd(-5, 'en'), '0 VND');
    assert.equal(currency.formatCompactVnd(2_000_000, 'vi'), '2M đ');
    assert.equal(currency.formatCompactVnd(2_500_000, 'vi'), '2,5M đ');
    assert.equal(currency.formatCompactVnd(2_500_000, 'en'), '2.5M VND');
    assert.equal(currency.formatCompactVnd(850_000, 'vi'), '850K đ');
    assert.equal(currency.formatCompactVnd(850_000, 'en'), '850K VND');
    assert.equal(currency.formatCompactVnd(500, 'vi'), '500 đ');
    assert.equal(currency.formatCompactVnd(500, 'en'), '500 VND');
    assert.equal(currency.formatShortPrice(0), '');
    assert.equal(currency.formatShortPrice(Number.NaN, 'Free'), 'Free');
    assert.equal(currency.formatShortPrice(1_500_000), '1.5tr ₫');
    assert.equal(currency.formatShortPrice(85_000), '85k ₫');
    assert.equal(currency.scalePriceByMode(100_000, 0, 'group'), 100_000);
    assert.equal(currency.scalePriceByMode(100_000, 4, 'perPerson'), 25_000);
    assert.equal(currency.scalePriceByMode(Number.NaN, 2, 'group'), 0);

    assert.equal(datetime.formatDateRangeDdMmYyyy('', '2026-06-15'), '15/06/2026');
    assert.equal(datetime.formatDateRangeDdMmYyyy('2026-06-15', ''), '15/06/2026');
    assert.equal(datetime.formatDateRangeDdMmYyyy('2026-06-15', '2026-06-15'), '15/06/2026');
    assert.equal(datetime.formatDateRangeDdMmYyyy('2026-06-15', '2026-06-18'), '15/06/2026 – 18/06/2026');
    assert.equal(datetime.formatGmtOffset(420), 'GMT+7');
    assert.equal(datetime.formatGmtOffset(330), 'GMT+5:30');
    assert.equal(datetime.formatGmtOffset(-300), 'GMT-5');
    assert.equal(datetime.parseTimeToMinutes(''), null);
    assert.equal(datetime.parseTimeToMinutes('25:00'), null);
    assert.equal(datetime.parseTimeToMinutes('10:60'), null);
    assert.equal(datetime.parseTimeToMinutes('24:00'), 1440);
    assert.equal(datetime.parseTimeToMinutes('24:30'), 1470);
    assert.equal(datetime.parseTimeToMinutes('09:15'), 555);
    assert.equal(datetime.formatMinutesToHHmm(-60), '23:00');
    assert.equal(datetime.formatMinutesToHHmm(1505), '01:05');
});

test('clipboard.helper covers writeText, execCommand fallback, error paths, toast fallback, and button feedback reset', async () => {
    const notes = [];
    clipboard.registerCommonNotifier((m, l) => notes.push({ m, l }));
    assert.equal(await clipboard.copyToClipboard(''), false);

    // 1. writeText throws -> execCommand succeeds
    let focusedBack = false;
    const prevEl = Object.assign(new global.HTMLElement(), { focus: () => { focusedBack = true; } });
    const fakeTa = { style: {}, setAttribute() {}, select() {}, setSelectionRange() {}, remove() {} };
    global.document = {
        activeElement: prevEl,
        body: { appendChild() {} },
        createElement: () => fakeTa,
        execCommand: () => true
    };
    Object.defineProperty(global, 'navigator', {
        value: { clipboard: { writeText: async () => { throw new Error('denied'); } } },
        configurable: true, writable: true
    });
    assert.equal(await clipboard.copyToClipboard('Hello', { successMsg: 'Copied!' }), true);
    assert.equal(focusedBack, true);
    assert.equal(notes.at(-1).l, 'success');

    // 2. writeText throws & execCommand throws -> shouldFallbackToTextToast vs errorMsg
    global.document = {
        activeElement: {},
        body: { appendChild() {} },
        createElement: () => fakeTa,
        execCommand: () => { throw new Error('blocked'); }
    };
    assert.equal(await clipboard.copyToClipboard('Addr', { shouldFallbackToTextToast: true }), false);
    assert.equal(notes.at(-1).m, 'Addr');
    assert.equal(await clipboard.copyToClipboard('Addr', { errorMsg: 'Fail' }), false);
    assert.equal(notes.at(-1).l, 'error');

    // 3. No navigator.clipboard -> execCommand true, then false with toast fallback & errorMsg
    Object.defineProperty(global, 'navigator', { value: undefined, configurable: true, writable: true });
    global.document = { body: { appendChild() {} }, createElement: () => fakeTa, execCommand: () => true };
    assert.equal(await clipboard.copyToClipboard('NoClip', { successMsg: 'OK' }), true);
    global.document = undefined;
    assert.equal(await clipboard.copyToClipboard('NoDoc', { shouldFallbackToTextToast: true }), false);
    assert.equal(await clipboard.copyToClipboard('NoDoc', { errorMsg: 'Err', onNotify: (m, l) => notes.push({ m, l }) }), false);
    clipboard.registerCommonNotifier(null);
    assert.equal(await clipboard.copyToClipboard('Silent', { errorMsg: 'None' }), false);

    // 4. copyButtonWithFeedback: empty text no-op, success with timer reset & clearTimeout on rapid re-click, failed copy
    const labelEl = { textContent: '' };
    const timers = [];
    let clearedId = null;
    global.window = {
        setTimeout: (fn) => { timers.push(fn); return timers.length; },
        clearTimeout: (id) => { clearedId = id; }
    };
    Object.defineProperty(global, 'navigator', {
        value: { clipboard: { writeText: async () => {} } },
        configurable: true, writable: true
    });
    const btn = {
        dataset: {},
        attrs: new Map([['title', 'Copy']]),
        classList: { s: new Set(), add(c) { this.s.add(c); }, remove(c) { this.s.delete(c); } },
        getAttribute(k) { return this.attrs.get(k) ?? null; },
        setAttribute(k, v) { this.attrs.set(k, String(v)); },
        querySelector: sel => (sel === '.lbl' ? labelEl : null)
    };
    clipboard.copyButtonWithFeedback(btn, { text: '', copiedLabel: 'Done', defaultLabel: 'Copy' });
    clipboard.copyButtonWithFeedback(btn, { text: 'Addr 1', labelSelector: '.lbl', copiedLabel: 'Done', defaultLabel: 'Copy', resetMs: 50 });
    await new Promise(r => setTimeout(r, 10));
    assert.equal(labelEl.textContent, 'Done');
    clipboard.copyButtonWithFeedback(btn, { text: 'Addr 2', copiedLabel: 'Done', defaultLabel: 'Copy' });
    assert.equal(clearedId, 1);
    await new Promise(r => setTimeout(r, 10));
    timers.forEach(fn => fn());
    assert.equal(btn.classList.s.has('is-copied'), false);

    // Without window & failed clipboard & missing title attr
    const noTitleBtn = { ...btn, dataset: {}, attrs: new Map(), classList: { s: new Set(), add(c) { this.s.add(c); }, remove(c) { this.s.delete(c); } } };
    global.window = undefined;
    clipboard.copyButtonWithFeedback(noTitleBtn, { text: 'NoWin', copiedLabel: 'Done', defaultLabel: 'Copy' });
    await new Promise(r => setTimeout(r, 10));
    Object.defineProperty(global, 'navigator', { value: undefined, configurable: true, writable: true });
    clipboard.copyButtonWithFeedback(btn, { text: 'Fail', copiedLabel: 'Done', defaultLabel: 'Copy' });
    await new Promise(r => setTimeout(r, 10));
    assert.equal(await clipboard.copyToClipboard('DefaultOpts'), false);
});

test('network.helper covers AbortController absence, pre-aborted/external abort, timeout, default fetch, and mirror fallback', async () => {
    // AbortController undefined
    global.AbortController = undefined;
    const noAc = await network.withAbortTimeout(100, undefined, async s => s ?? 'ok');
    assert.equal(noAc, 'ok');
    global.fetch = async (_u, init) => ({ ok: true, init });
    const noAcFetch = await network.fetchWithTimeout('https://example.test');
    assert.equal(noAcFetch.ok, true);
    global.AbortController = origAbortController;
    const withAcFetch = await network.fetchWithTimeout('https://example.test', { method: 'GET' }, 300);
    assert.equal(withAcFetch.ok, true);

    // Pre-aborted external signal throws ABORTED
    const pre = new AbortController();
    pre.abort();
    await assert.rejects(() => network.withAbortTimeout(200, pre.signal, async () => 'x'), /ABORTED/);

    // External abort mid-flight triggers inner abort
    const ext = new AbortController();
    let abortedInside = false;
    const mid = await network.withAbortTimeout(500, ext.signal, async s => {
        ext.abort();
        abortedInside = Boolean(s?.aborted);
        return 'done';
    });
    assert.equal(mid, 'done');
    assert.equal(abortedInside, true);

    // Timeout aborts signal
    let timedOut = false;
    await network.withAbortTimeout(100, undefined, s => new Promise(resolve => {
        s.addEventListener('abort', () => { timedOut = true; resolve('aborted'); });
    }));
    assert.equal(timedOut, true);

    // fetchWithMirrorFallback: aborted signal, error rotation, null rotation, timeout branch, success
    assert.equal(await network.fetchWithMirrorFallback(['https://a'], async () => 'a', { signal: pre.signal }), null);
    const mirrored = await network.fetchWithMirrorFallback(['https://bad', 'https://null', 'https://good'], async u => {
        if (u.includes('bad')) throw new Error('net');
        if (u.includes('null')) return null;
        return 'ok';
    }, { timeoutMs: 200 });
    assert.equal(mirrored, 'ok');
    assert.equal(await network.fetchWithMirrorFallback(['https://null'], async () => null), null);
});
