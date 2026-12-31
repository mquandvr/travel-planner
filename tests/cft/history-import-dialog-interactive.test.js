'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const ORIG = {
    document: globalThis.document, window: globalThis.window,
    Node: globalThis.Node, Element: globalThis.Element, HTMLElement: globalThis.HTMLElement,
    navigator: Object.getOwnPropertyDescriptor(globalThis, 'navigator'),
    createObjectURL: URL.createObjectURL, revokeObjectURL: URL.revokeObjectURL
};
let dialogLazyMod, modalLockMod, i18nMod, tplMod, dtMod;

const parseAttrs = str => Object.fromEntries([...String(str || '').matchAll(/([a-zA-Z0-9:-]+)="([^"]*)"/g)].map(m => [m[1], m[2]]));

class MiniEl {
    constructor(tag = 'div', attrs = {}) {
        Object.assign(this, {
            tagName: tag.toUpperCase(), id: attrs.id || '', className: attrs.class || '',
            attrs: { ...attrs }, dataset: {}, value: attrs.value || '', files: null,
            children: [], parentElement: null, isConnected: true, open: false,
            scrollTop: 0, scrollLeft: 0, textContent: '', _html: '', _listeners: new Map(), _clicked: 0
        });
        this._classes = new Set(this.className.split(/\s+/).filter(Boolean));
        this.classList = { add: (...c) => c.forEach(x => this._classes.add(x)), remove: (...c) => c.forEach(x => this._classes.delete(x)), contains: c => this._classes.has(c) };
        for (const [k, v] of Object.entries(attrs)) {
            if (k.startsWith('data-')) this.dataset[k.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase())] = v;
        }
    }
    get firstElementChild() { return this.children[0] || null; }
    set innerHTML(raw) {
        this._html = String(raw || ''); this.children = [];
        const dlgM = /^<dialog\b([^>]*)>([\s\S]*)<\/dialog>$/i.exec(this._html.trim());
        if (dlgM) {
            const dlg = new MiniEl('dialog', parseAttrs(dlgM[1]));
            const shM = /<div\b([^>]*class="[^"]*tp-imp-dlg-shell[^"]*"[^>]*)>([\s\S]*)<\/div>\s*$/i.exec(dlgM[2].trim());
            if (shM) { const sh = new MiniEl('div', parseAttrs(shM[1])); sh.innerHTML = shM[2]; dlg.appendChild(sh); }
            this.appendChild(dlg); return;
        }
        for (const m of this._html.matchAll(/<(div|header|footer|section|button|input|textarea)\b([^>]*)>/gi)) this.appendChild(new MiniEl(m[1], parseAttrs(m[2])));
    }
    get innerHTML() { return this._html; }
    appendChild(c) { c.parentElement = this; this.children.push(c); return c; }
    remove() {
        this.isConnected = false;
        if (!this.parentElement) return;
        this.parentElement.children = this.parentElement.children.filter(c => c !== this);
        this.parentElement = null;
    }
    setAttribute(k, v) { this.attrs[k] = String(v); if (k === 'open') this.open = true; }
    getAttribute(k) { return this.attrs[k] ?? null; }
    matches(sel) {
        if (sel.startsWith('#')) return this.id === sel.slice(1);
        if (sel.startsWith('.')) return this._classes.has(sel.slice(1));
        return (sel === '[data-imp-tab]' && 'data-imp-tab' in this.attrs) || (sel === '[data-imp-panel]' && 'data-imp-panel' in this.attrs);
    }
    querySelectorAll(sel) { const out = []; const walk = n => { for (const c of n.children) { if (c.matches(sel)) out.push(c); walk(c); } }; walk(this); return out; }
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
    closest() { return null; }
    contains(n) { let cur = n; while (cur) { if (cur === this) return true; cur = cur.parentElement; } return false; }
    addEventListener(t, fn) { this._listeners.set(t, [...(this._listeners.get(t) || []), fn]); }
    removeEventListener(t, fn) { this._listeners.set(t, (this._listeners.get(t) || []).filter(f => f !== fn)); }
    dispatchEvent(ev) { for (const fn of [...(this._listeners.get(ev.type) || [])]) fn(ev); return true; }
    fire(t, ev = {}) { this.dispatchEvent({ type: t, target: this, preventDefault() {}, ...ev }); }
    click() { this._clicked++; this.fire('click'); }
    showModal() { this.open = true; }
    close() { this.open = false; this.fire('close'); }
}

function setupEnv({ emptyMount = false } = {}) {
    const downloads = [], copied = [], revoked = [];
    let urlSeq = 0;
    globalThis.Node = globalThis.Element = globalThis.HTMLElement = MiniEl;
    globalThis.window = { addEventListener() {}, removeEventListener() {}, setTimeout: fn => { fn(); return 1; }, clearTimeout() {}, getComputedStyle: () => ({ overflowX: 'visible', overflowY: 'auto' }) };
    globalThis.document = {
        body: new MiniEl('body'), documentElement: { lang: 'vi' }, getElementById: () => null, querySelectorAll: () => [],
        createElement: tag => {
            const el = new MiniEl(tag);
            if (emptyMount && tag === 'div') Object.defineProperty(el, 'firstElementChild', { get: () => null });
            if (tag === 'a') el.click = () => downloads.push({ href: el.href, download: el.download });
            return el;
        }
    };
    Object.defineProperty(globalThis, 'navigator', { value: { clipboard: { writeText: async txt => { copied.push(txt); } } }, configurable: true, writable: true });
    URL.createObjectURL = () => `blob:tp-${++urlSeq}`;
    URL.revokeObjectURL = u => { revoked.push(u); };
    return { downloads, copied, revoked };
}

function makeFile(name, content, sizeOverride) {
    const bytes = content instanceof Uint8Array ? content : new TextEncoder().encode(String(content));
    return {
        name, size: sizeOverride !== undefined ? sizeOverride : bytes.byteLength,
        async text() { return typeof content === 'string' ? content : new TextDecoder().decode(bytes); },
        async arrayBuffer() { return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength); }
    };
}

const flush = () => new Promise(r => setTimeout(r, 15));

test.before(async () => {
    const load = rel => loadTsModule(path.join(ROOT, rel));
    [dialogLazyMod, modalLockMod, i18nMod, tplMod, dtMod] = await Promise.all([
        load('src/features/trip-history/ui/history-import-dialog.lazy.ts'),
        load('src/common/ui/modal-scroll-lock.helper.ts'),
        load('src/core/i18n/index.ts'),
        load('src/features/trip-history/domain/trip-template.helper.ts'),
        load('src/features/trip-history/domain/data-transfer.ts')
    ]);
});

test.afterEach(() => {
    modalLockMod?.resetModalScrollLock();
    Object.assign(globalThis, { document: ORIG.document, window: ORIG.window, Node: ORIG.Node, Element: ORIG.Element, HTMLElement: ORIG.HTMLElement });
    if (ORIG.navigator) Object.defineProperty(globalThis, 'navigator', ORIG.navigator);
    else delete globalThis.navigator;
    URL.createObjectURL = ORIG.createObjectURL;
    URL.revokeObjectURL = ORIG.revokeObjectURL;
    i18nMod?.setLanguage('vi');
});

test('openHistoryImportDialog manages 3-tab switching, scroll reset, modal lock, re-open, and close paths', () => {
    setupEnv();
    const host = new MiniEl('section');

    i18nMod.setLanguage('en');
    dialogLazyMod.openHistoryImportDialog(host);
    const dlg1 = host.querySelector('#tp-hist-import-dialog');
    assert.equal(dlg1.open, true);
    assert.equal(modalLockMod.getModalScrollLockCount(), 1);
    assert.equal(dlg1.dataset.activeTab, 'import');

    i18nMod.setLanguage('vi');
    dialogLazyMod.openHistoryImportDialog(host);
    const dlg2 = host.querySelector('#tp-hist-import-dialog');
    assert.notEqual(dlg2, dlg1);
    assert.equal(dlg1.open, false);
    dlg2.open = false;
    dialogLazyMod.openHistoryImportDialog(host);
    const dlg = host.querySelector('#tp-hist-import-dialog');
    assert.equal(modalLockMod.getModalScrollLockCount(), 1);

    // Same-tab click no-op + import -> template -> ai -> import (with empty dataset fallback)
    dlg.querySelector('#tp-imp-tab-import').click();
    const bodyEl = dlg.querySelector('.tp-imp-dlg-body');
    bodyEl.scrollTop = 180; bodyEl.scrollLeft = 24;
    dlg.querySelector('#tp-imp-tab-template').click();
    assert.equal(dlg.dataset.activeTab, 'template');
    assert.equal(dlg.querySelector('.tp-imp-dlg-body').scrollTop, 0);
    assert.equal(dlg.querySelectorAll('[data-imp-panel]').length, 1);
    assert.equal(dlg.querySelector('[data-imp-panel]').dataset.impPanel, 'template');

    dlg.querySelector('#tp-imp-tab-ai').click();
    assert.equal(dlg.dataset.activeTab, 'ai');
    const backBtn = dlg.querySelector('#tp-imp-tab-import');
    backBtn.dataset.impTab = '';
    backBtn.click();
    assert.equal(dlg.dataset.activeTab, 'import');

    // Inner click ignored, backdrop click closes, cancel closes, close button closes (including already-closed)
    dlg.fire('click', { target: dlg.querySelector('.tp-imp-dlg-body') });
    assert.equal(dlg.open, true);
    dlg.fire('click', { target: dlg });
    assert.equal(modalLockMod.getModalScrollLockCount(), 0);

    dialogLazyMod.openHistoryImportDialog(host);
    let prevented = false;
    host.querySelector('#tp-hist-import-dialog').fire('cancel', { preventDefault() { prevented = true; } });
    assert.equal(prevented, true);

    dialogLazyMod.openHistoryImportDialog(host);
    const dlgBtn = host.querySelector('#tp-hist-import-dialog');
    dlgBtn.open = false;
    dlgBtn.querySelector('#btn-imp-dlg-close').click();
    assert.equal(dlgBtn.isConnected, false);

    setupEnv({ emptyMount: true });
    dialogLazyMod.openHistoryImportDialog(host);
    assert.equal(host.querySelector('#tp-hist-import-dialog'), null);
});

test('openHistoryImportDialog handles file uploads (.json/.csv/.tsv/.txt/.xlsx), paste CSV, and confirm save', async () => {
    setupEnv();
    const host = new MiniEl('section');
    const imported = [];
    host.addEventListener('tp:import-trips', ev => imported.push(ev.detail));
    dialogLazyMod.openHistoryImportDialog(host);
    const dlg = host.querySelector('#tp-hist-import-dialog');

    const fi0 = dlg.querySelector('#tp-imp-spreadsheet-file');
    dlg.querySelector('#btn-imp-pick-file').click();
    assert.equal(fi0._clicked, 1);
    fi0.files = null; fi0.fire('change');
    fi0.files = []; fi0.fire('change');

    const pick = async file => { const fi = dlg.querySelector('#tp-imp-spreadsheet-file'); fi.files = [file]; fi.fire('change'); await flush(); };
    const validCsv = tplMod.buildTemplateCsvUtf8Bom('vi');

    await pick(makeFile('huge.csv', 'a,b', dtMod.MAX_HISTORY_IMPORT_BYTES * 2 + 1));
    assert.ok(dlg.querySelector('.tp-imp-error'));
    await pick(makeFile('bad.json', '{not-json'));
    await pick(makeFile('empty.json', JSON.stringify({ trips: [] })));
    await pick(makeFile('bad.csv', 'only-one-line'));
    assert.ok(dlg.querySelector('.tp-imp-error'));
    await pick(makeFile('ok.tsv', validCsv));
    await pick(makeFile('ok.txt', validCsv));
    assert.ok(dlg.querySelector('#btn-imp-confirm-save'));
    await pick(makeFile('bad.xlsx', new Uint8Array([1, 2, 3, 4])));
    await pick(makeFile('unmapped.xls', '<table><tr><td>Header</td><td>Only</td></tr></table>'));
    assert.ok(dlg.querySelector('.tp-imp-error'));
    await pick(makeFile('good.xlsx', tplMod.buildTemplateXlsxBytes('vi')));
    assert.ok(dlg.querySelector('#tp-imp-preview-box') && dlg.querySelector('#tp-imp-dlg-foot'));

    const setPaste = val => { const el = dlg.querySelector('#tp-imp-paste-text'); el.value = val; el.fire('input'); };
    setPaste(validCsv); dlg.querySelector('#btn-imp-parse-paste').click();
    const staleConfirmBtn = dlg.querySelector('#btn-imp-confirm-save');
    assert.ok(staleConfirmBtn);
    setPaste('invalid'); dlg.querySelector('#btn-imp-parse-paste').click();
    assert.equal(dlg.querySelector('#btn-imp-confirm-save'), null);
    staleConfirmBtn.click();
    assert.equal(imported.length, 0);

    setPaste(validCsv); dlg.querySelector('#btn-imp-parse-paste').click();
    dlg.querySelector('#btn-imp-confirm-save').click();
    assert.equal(imported.length, 1);
    assert.equal(dlg.open, false);

    dialogLazyMod.openHistoryImportDialog(host);
    const dlgJson = host.querySelector('#tp-hist-import-dialog');
    const fiJson = dlgJson.querySelector('#tp-imp-spreadsheet-file');
    fiJson.files = [makeFile('trip.json', JSON.stringify([{ id: 'trip-j1', headline: 'Tokyo', request: { destination: 'Tokyo' }, itinerary: [] }]))];
    fiJson.fire('change'); await flush();
    assert.equal(imported.length, 2);
    assert.equal(dlgJson.open, false);
});

test('openHistoryImportDialog handles template downloads, AI prompt live sync/copy/parse, and missing-node guards', async () => {
    const env = setupEnv();
    const host = new MiniEl('section');
    dialogLazyMod.openHistoryImportDialog(host);
    const dlg = host.querySelector('#tp-hist-import-dialog');

    dlg.querySelector('#tp-imp-tab-template').click();
    dlg.querySelector('#btn-imp-dl-xlsx').click();
    dlg.querySelector('#btn-imp-dl-csv').click();
    assert.deepEqual(env.downloads.map(d => d.download), ['Travel_Planner_Template_5Sheets.xlsx', 'Travel_Planner_Template_UTF8.csv']);
    assert.equal(env.revoked.length, 2);

    dlg.querySelector('#tp-imp-tab-ai').click();
    const setField = (sel, val) => { const el = dlg.querySelector(sel); el.value = val; el.fire('input'); };
    for (const [s, v] of [['#tp-ai-origin', 'Hà Nội'], ['#tp-ai-cities', 'Tokyo, Kyoto'], ['#tp-ai-depart', '2027-04-01'], ['#tp-ai-return', '2027-04-07'], ['#tp-ai-guests', '4']]) setField(s, v);
    assert.ok(dlg.querySelector('#tp-ai-prompt-out').value.includes('Tokyo, Kyoto'));
    setField('#tp-ai-guests', '0'); setField('#tp-ai-guests', 'abc'); setField('#tp-ai-style', 'Ẩm thực & bảo tàng');
    assert.ok(dlg.querySelector('#tp-ai-prompt-out').value.includes('Ẩm thực & bảo tàng'));

    dlg.querySelector('#tp-ai-prompt-out').remove();
    setField('#tp-ai-origin', 'Đà Nẵng');
    dlg.querySelector('#btn-imp-copy-prompt').click(); await flush();
    assert.equal(env.copied.length, 1);

    const setAiPaste = val => { const el = dlg.querySelector('#tp-ai-paste-result'); el.value = val; el.fire('input'); };
    setAiPaste('bad-ai-output'); dlg.querySelector('#btn-imp-parse-ai').click();
    assert.ok(dlg.querySelector('.tp-imp-error'));
    setAiPaste(tplMod.buildTemplateCsvUtf8Bom('vi')); dlg.querySelector('#btn-imp-parse-ai').click();
    assert.ok(dlg.querySelector('#btn-imp-confirm-save'));

    const tabImport = dlg.querySelector('#tp-imp-tab-import');
    dlg.querySelector('.tp-imp-dlg-shell').remove();
    tabImport.click();
    assert.equal(dlg.dataset.activeTab, 'import');
    dlg.close();
    assert.equal(modalLockMod.getModalScrollLockCount(), 0);
});
