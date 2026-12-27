'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { registerTsResolveHook, loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const origDoc = global.document;
const origLs = global.localStorage;
const origWin = global.window;
const origHtmlEl = global.HTMLElement;

let coreIdx;
let i18nMod;
let addrHelper;
let biHelper;
let baseElMod;

test.before(async () => {
    registerTsResolveHook();
    // Exercise SSR fallback in base-element.ts and documentElement.lang='en' in i18n/index.ts
    global.document = { documentElement: { lang: 'en' }, querySelectorAll: () => [] };
    delete global.HTMLElement;
    baseElMod = await loadTsModule(path.join(ROOT, 'src/core/ui/base-element.ts'));
    global.HTMLElement = origHtmlEl || class {};
    i18nMod = await loadTsModule(path.join(ROOT, 'src/core/i18n/index.ts'));
    coreIdx = await loadTsModule(path.join(ROOT, 'src/core/index.ts'));
    addrHelper = await loadTsModule(path.join(ROOT, 'src/core/i18n/address.helper.ts'));
    biHelper = await loadTsModule(path.join(ROOT, 'src/core/i18n/bilingual.helper.ts'));
});

test.afterEach(() => {
    global.document = origDoc;
    global.localStorage = origLs;
    global.window = origWin;
    global.HTMLElement = origHtmlEl || class {};
    i18nMod.setLanguage('vi');
});

test('core/index and core/i18n/index cover escapeHtml, formatDateDdMmYyyy, formatVnd, listeners, and applyLanguage', () => {
    assert.equal(i18nMod.currentLang(), 'en');
    assert.equal(coreIdx.escapeHtml(null), '');
    assert.equal(coreIdx.formatDateDdMmYyyy(''), '');
    assert.equal(coreIdx.formatDateDdMmYyyy('2026-06-05'), '05/06/2026');
    assert.equal(coreIdx.formatVnd(Number.NaN), '0 ₫');
    assert.equal(coreIdx.formatVnd(12000), `${(12000).toLocaleString('vi-VN')} ₫`);

    const seen = [];
    const unsub = i18nMod.onLanguageChange(l => seen.push(l));
    global.localStorage = { setItem() { throw new Error('quota'); } };
    const textEl = { dataset: { i18n: 'app.title' }, textContent: '' };
    const emptyTextEl = { dataset: {}, textContent: 'keep' };
    const ariaEl = { dataset: { i18nAria: 'app.title' }, attrs: new Map(), setAttribute(k, v) { this.attrs.set(k, v); } };
    const emptyAriaEl = { dataset: {}, setAttribute() { throw new Error('should not call'); } };
    const phEl = { dataset: { i18nPlaceholder: 'app.title' }, placeholder: '' };
    const emptyPhEl = { dataset: {}, placeholder: 'keep' };
    global.document = {
        documentElement: { lang: 'vi' },
        querySelectorAll(sel) {
            if (sel === '[data-i18n]') return [textEl, emptyTextEl];
            if (sel === '[data-i18n-aria]') return [ariaEl, emptyAriaEl];
            if (sel === '[data-i18n-placeholder]') return [phEl, emptyPhEl];
            return [];
        }
    };
    i18nMod.setLanguage('en');
    assert.deepEqual(seen, ['en']);
    assert.equal(global.document.documentElement.lang, 'en');
    assert.ok(textEl.textContent.length > 0);
    assert.equal(emptyTextEl.textContent, 'keep');
    assert.ok(ariaEl.attrs.get('aria-label').length > 0);
    assert.ok(phEl.placeholder.length > 0);
    assert.equal(i18nMod.t('nonexistent.key.xyz'), 'nonexistent.key.xyz');
    i18nMod.applyLanguage();
    unsub();
    i18nMod.setLanguage('vi');
    assert.deepEqual(seen, ['en']);
});

test('core/i18n/bilingual.helper covers all scalar, object, array, query, and hasBothLanguages edge cases', () => {
    assert.equal(biHelper.tField(null), '');
    assert.equal(biHelper.tField(123), '123');
    assert.equal(biHelper.tField({ vi: '   ', en: 'Hello' }, 'vi'), 'Hello');
    assert.equal(biHelper.tField({ vi: '', en: '' }, 'en'), '');

    assert.deepEqual(biHelper.tFieldList(null), []);
    assert.deepEqual(biHelper.tFieldList(42), []);
    assert.deepEqual(biHelper.tFieldList([{ vi: 'Phở' }, 'Bún']), ['Phở', 'Bún']);
    assert.deepEqual(biHelper.tFieldList({ vi: ['', 'Phở'], en: ['Pho'] }, 'vi'), ['Phở']);
    assert.deepEqual(biHelper.tFieldList({ vi: ['', null] }, 'en'), []);
    assert.deepEqual(biHelper.tFieldList({ vi: ['Phở'] }, 'en'), ['Phở']);
    assert.deepEqual(biHelper.tFieldList({ en: ['Pho', null] }, 'vi'), ['Pho']);
    assert.deepEqual(biHelper.tFieldList({}, 'vi'), []);

    assert.equal(biHelper.stripDiacritics(''), '');
    const txt = biHelper.collectBilingualSearchText([
        null, 'Hà Nội', ['Sài Gòn', { vi: 'Đà Nẵng', en: 'Da Nang' }, { vi: '', en: '' }],
        { vi: 'Huế', en: 'Hue' }, { vi: ['Bánh mì'], en: ['Banh mi'] }, { vi: 123, en: 456 }
    ]);
    assert.ok(txt.includes('ha noi') && txt.includes('da nang') && txt.includes('banh mi'));
    assert.equal(biHelper.matchesBilingualQuery('', ['a']), true);
    assert.equal(biHelper.matchesBilingualQuery('ha banh', ['Hà Nội', 'Bánh mì']), true);
    assert.equal(biHelper.matchesBilingualQuery('missing', ['Hà Nội']), false);

    assert.equal(biHelper.hasBothLanguages(null), false);
    assert.equal(biHelper.hasBothLanguages(['a']), false);
    assert.equal(biHelper.hasBothLanguages({ vi: 'a', en: 'b' }), true);
    assert.equal(biHelper.hasBothLanguages({ vi: ['a'], en: ['b'] }), true);
    assert.equal(biHelper.hasBothLanguages({ vi: [], en: ['b'] }), false);
});

test('core/i18n/address.helper covers synthetic zones, HCMC District 1, dedupe non-latin, Overpass & Nominatim branches', () => {
    assert.equal(addrHelper.isSyntheticZoneLabel(''), false);
    assert.equal(addrHelper.isSyntheticZoneLabel('Khu vực 2'), true);
    assert.equal(addrHelper.isSyntheticZoneLabel('Travel Ave'), true);
    assert.equal(addrHelper.isSyntheticZoneLabel('District 1', 'Đà Nẵng'), true);
    assert.equal(addrHelper.isSyntheticZoneLabel('District 1', 'Ho Chi Minh City'), false);

    assert.equal(addrHelper.sanitizeAreaText('Area 3 (10.1, 106.2)', 'Da Nang'), 'Da Nang');
    assert.equal(addrHelper.sanitizeAreaText('Hải Châu', 'Da Nang'), 'Hải Châu');
    assert.equal(addrHelper.sanitizeAddressText('', 'Da Nang'), 'Da Nang');
    assert.equal(addrHelper.sanitizeAddressText('Travel Ave, Da Nang', 'Da Nang'), 'Da Nang');
    assert.equal(addrHelper.sanitizeAddressText('Zone 1, Area 2', 'Da Nang'), 'Da Nang');
    // Non-latin dedupe (normToken returns '') & substring dedupe
    assert.equal(addrHelper.sanitizeAddressText('東京, 東京, 渋谷区', 'Tokyo'), '東京, 渋谷区');
    assert.equal(addrHelper.sanitizeAddressText('Hai Chau, Hai Chau District, Da Nang', 'Da Nang'), 'Hai Chau, Da Nang');

    assert.equal(addrHelper.hasStreetAddress('', ''), false);
    assert.equal(addrHelper.hasStreetAddress('Da Nang', 'Da Nang'), false);
    assert.equal(addrHelper.hasStreetAddress('123 Le Loi, Da Nang', 'Da Nang'), true);
    assert.equal(addrHelper.hasStreetAddress('Le Loi Street, Da Nang', 'Da Nang'), true);
    assert.equal(addrHelper.hasStreetAddress('Part A, Part B, Part C', 'Other'), true);

    const ov1 = addrHelper.formatOverpassAddress(
        { 'addr:housenumber': '85', 'addr:street': '豫园老街', 'addr:street:en': 'Yuyuan Old Street', 'addr:district': 'Huangpu', 'addr:city': 'Shanghai' },
        'Shanghai', 'en'
    );
    assert.ok(ov1.address.includes('Yuyuan Old Street (豫园老街)') && ov1.hasStreet);
    const ov2 = addrHelper.formatOverpassAddress({ 'addr:street:vi': 'Đường Lê Lợi', 'addr:street': 'Le Loi', 'addr:full': 'Full' }, 'Da Nang', 'vi');
    assert.ok(ov2.address.includes('Đường Lê Lợi (Le Loi)'));
    const ov3 = addrHelper.formatOverpassAddress({ 'addr:full': '12 Tran Phu, Da Nang' }, 'Da Nang');
    assert.ok(ov3.address.includes('12 Tran Phu'));
    const ov4 = addrHelper.formatOverpassAddress(undefined, '');
    assert.equal(ov4.area, '');

    const nom1 = addrHelper.formatNominatimReverseAddress({ house_number: '10', pedestrian: 'Walking St', village: 'Old', county: 'Central', state: 'Hue' }, '', 'Hue');
    assert.ok(nom1.hasStreet && nom1.address.includes('10 Walking St'));
    const nom2 = addrHelper.formatNominatimReverseAddress({ suburb: 'Son Tra', borough: 'East', municipality: 'Da Nang' }, '', 'Da Nang');
    assert.equal(nom2.area, 'Son Tra');
    const nom3 = addrHelper.formatNominatimReverseAddress(undefined, 'Place A, Ward B, Dist C, City D, Country E', 'City D');
    assert.ok(nom3.address.includes('Place A'));
    const nom4 = addrHelper.formatNominatimReverseAddress({ footway: 'Lane 1' }, '', '');
    assert.equal(nom4.hasStreet, true);
});

test('BaseElement covers SSR fallback, template/reconnect, timers/intervals/cleanups, toggleAttr, and reconcileKeyedList', () => {
    const clearedTimers = [];
    const clearedIntervals = [];
    global.window = {
        setTimeout: (_fn, ms) => ms,
        clearTimeout: id => clearedTimers.push(id),
        setInterval: (_fn, ms) => ms,
        clearInterval: id => clearedIntervals.push(id)
    };

    const mkNode = (key = '') => {
        const attrs = new Map(key ? [['data-item-id', key]] : []);
        return {
            parent: null, textContent: '', removed: false,
            getAttribute: k => attrs.get(k) ?? null,
            setAttribute: (k, v) => attrs.set(k, String(v)),
            hasAttribute: k => attrs.has(k),
            removeAttribute: k => attrs.delete(k),
            remove() { this.removed = true; if (this.parent) this.parent.children = this.parent.children.filter(c => c !== this); },
            get nextElementSibling() {
                if (!this.parent) return null;
                const i = this.parent.children.indexOf(this);
                return i >= 0 ? (this.parent.children[i + 1] || null) : null;
            }
        };
    };
    const mkContainer = (init = []) => {
        const c = {
            children: [],
            get firstElementChild() { return this.children[0] || null; },
            insertBefore(node, ref) {
                if (node.parent) node.parent.children = node.parent.children.filter(x => x !== node);
                node.parent = this;
                const i = ref ? this.children.indexOf(ref) : -1;
                if (i >= 0) this.children.splice(i, 0, node); else this.children.push(node);
            }
        };
        init.forEach(n => c.insertBefore(n, null));
        return c;
    };
    global.document = {
        createElement: () => {
            const tpl = { content: { firstElementChild: null } };
            Object.defineProperty(tpl, 'innerHTML', {
                set(v) { tpl.content.firstElementChild = v ? mkNode() : null; }
            });
            return tpl;
        }
    };

    class FullBase extends baseElMod.BaseElement {
        dataset = {};
        innerHTML = '';
        firstChild = null;
        querySelector() { return null; }
        template() { return '<p>hi</p>'; }
        runLifecycle(container) {
            let cleaned = 0;
            this.registerCleanup(() => { cleaned++; });
            this.setTimeoutSafe(() => {}, 11);
            this.setIntervalSafe(() => {}, 22);
            const tNode = mkNode('x');
            this.patchText(tNode, 'abc');
            this.patchText(tNode, 'abc');
            this.toggleAttr(null, 'hidden', true);
            this.toggleAttr('.missing', 'hidden', true);
            this.toggleAttr(tNode, 'hidden', true);
            this.toggleAttr(tNode, 'hidden', true);
            this.toggleAttr(tNode, 'hidden', false);
            this.toggleAttr(tNode, 'hidden', false);
            this.reconcileKeyedList(null, [], x => x, () => '');
            this.reconcileKeyedList(
                container,
                [{ id: 'b' }, { id: 'a' }, { id: 'c' }, { id: 'empty' }],
                x => x.id,
                x => (x.id === 'empty' ? '' : `<div>${x.id}</div>`),
                (el, x) => { el.textContent = x.id; }
            );
            return () => cleaned;
        }
    }
    class DefaultBase extends baseElMod.BaseElement {
        dataset = {};
        firstChild = null;
    }

    const def = new DefaultBase();
    def.connectedCallback();
    def.disconnectedCallback();
    def.connectedCallback(); // reconnect after disconnect creates new AbortController
    def.connectedCallback(); // reconnect while AbortController already exists

    const el = new FullBase();
    assert.ok(el.signal); // creates AbortController before mount
    el.connectedCallback();
    assert.equal(el.innerHTML, '<p>hi</p>');
    const keepA = mkNode('a');
    const keepB = mkNode('b');
    const staleZ = mkNode('z');
    const unkeyed = mkNode('');
    const cont = mkContainer([keepA, keepB, staleZ, unkeyed]);
    const getCleaned = el.runLifecycle(cont);
    assert.deepEqual(cont.children.map(c => c.getAttribute('data-item-id')).filter(Boolean), ['b', 'a', 'c']);
    assert.equal(staleZ.removed, true);
    el.disconnectedCallback();
    assert.deepEqual(clearedTimers, [11]);
    assert.deepEqual(clearedIntervals, [22]);
    assert.equal(getCleaned(), 1);
});
