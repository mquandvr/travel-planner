'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
let placeActionsMod;
let placeCardMod;
let clipboardMod;
let i18nMod;

const origNav = global.navigator;
const origDoc = global.document;
const origWin = global.window;

test.before(async () => {
    placeActionsMod = await loadTsModule(path.join(ROOT, 'src/common/ui/trip-place-actions.ts'));
    placeCardMod = await loadTsModule(path.join(ROOT, 'src/common/ui/trip-place-card.ts'));
    clipboardMod = await loadTsModule(path.join(ROOT, 'src/common/data/clipboard.helper.ts'));
    i18nMod = await loadTsModule(path.join(ROOT, 'src/core/i18n/index.ts'));
});

test.afterEach(() => {
    clipboardMod.registerCommonNotifier(() => {});
    if (origNav === undefined) delete global.navigator;
    else Object.defineProperty(global, 'navigator', { value: origNav, configurable: true, writable: true });
    if (origDoc === undefined) delete global.document;
    else Object.defineProperty(global, 'document', { value: origDoc, configurable: true, writable: true });
    if (origWin === undefined) delete global.window;
    else Object.defineProperty(global, 'window', { value: origWin, configurable: true, writable: true });
    i18nMod.setLanguage('vi');
});

test('renderTripPlaceActions renders unified English copy, Google Maps URL, locate & select across variants', () => {
    i18nMod.setLanguage('vi');
    const cnHtml = placeActionsMod.renderTripPlaceActions({
        place: {
            name: 'Tiểu long bao Nam Tường (南翔馒头店)',
            addressVi: '85 Yuyuan Old Street, Quận Hoàng Phố, Thượng Hải',
            addressEn: '85 Yuyuan Old Street, Huangpu District, Shanghai, China',
            destination: 'Thượng Hải',
            lat: 31.2272,
            lng: 121.4921,
            googlePlaceId: 'ChIJNanxiang1'
        },
        variant: 'popup',
        locateAction: { attrName: 'data-place-focus', value: 'sh-fd-2' },
        selectAction: { attrName: 'data-place-pick', value: 'sh-fd-2', label: '✓ Đã chọn', isSelected: true, extraClass: 'tp-place-pick-btn' },
        extraButtonsHtml: ['<button type="button" class="tp-extra">Edit</button>', ''],
        className: 'custom-cls'
    });
    assert.ok(cnHtml.includes('<trip-place-actions'));
    assert.ok(cnHtml.includes('data-en-address="Nanxiang Steamed Bun Restaurant, 85 Yuyuan Old Street, Huangpu District, Shanghai, China"'));
    assert.ok(cnHtml.includes('data-copy-addr="Nanxiang Steamed Bun Restaurant, 85 Yuyuan Old Street, Huangpu District, Shanghai, China"'));
    assert.ok(cnHtml.includes('https://www.google.com/maps/search/?api=1&amp;query=Nanxiang%20Steamed%20Bun%20Restaurant%2C%2085%20Yuyuan%20Old%20Street%2C%20Huangpu%20District%2C%20Shanghai%2C%20China&amp;query_place_id=ChIJNanxiang1'));
    assert.ok(cnHtml.includes('rel="noopener noreferrer"'));
    assert.ok(cnHtml.includes('data-place-focus="sh-fd-2"'));
    assert.ok(cnHtml.includes('btn-accent is-picked is-selected'));
    assert.ok(cnHtml.includes('tp-extra'));

    // Non-China card variant with map menu hidden, copy hidden, unselected button, custom locate labels
    const nonCnHtml = placeActionsMod.renderTripPlaceActions({
        place: { name: 'My Khe Beach', addressEn: 'Vo Nguyen Giap Street, Son Tra District, Da Nang, Vietnam', destination: 'Da Nang' },
        locateAction: { attrName: 'data-focus-hotel-map', value: 'ht-1', ariaLabel: 'Find hotel', title: 'Find hotel tip' },
        selectAction: { attrName: 'data-select-hotel-id', value: 'ht-1', label: 'Select', isSelected: false }
    });
    assert.ok(nonCnHtml.includes('is-card'));
    assert.ok(nonCnHtml.includes('Google Maps ↗'));
    assert.ok(nonCnHtml.includes('aria-pressed="false"'));
    assert.ok(nonCnHtml.includes('Find hotel tip'));

    const minimalHtml = placeActionsMod.renderTripPlaceActions({
        place: {},
        shouldShowMapMenu: false,
        shouldShowCopy: false
    });
    assert.ok(!minimalHtml.includes('tp-dir-more'));
    assert.ok(!minimalHtml.includes('data-copy-addr'));
});

test('TripPlaceActionsElement handles copy clicks, dropdown exclusivity, link close, and self-click isolation', async () => {
    const copied = [];
    const toasts = [];
    clipboardMod.registerCommonNotifier((msg, lvl) => toasts.push({ msg, lvl }));
    Object.defineProperty(global, 'navigator', {
        value: { clipboard: { writeText: async (v) => copied.push(v) } },
        configurable: true,
        writable: true
    });
    global.window = {
        setTimeout: (fn) => { fn(); return 1; },
        clearTimeout: () => {}
    };

    const otherMenu = { open: true };
    const currentMenu = { open: false };
    const handlers = new Map();

    const makeBtn = (dataset = {}) => ({
        dataset,
        classList: {
            set: new Set(),
            add(c) { this.set.add(c); },
            remove(c) { this.set.delete(c); }
        },
        attrs: new Map(),
        getAttribute(k) { return this.attrs.get(k) ?? null; },
        setAttribute(k, v) { this.attrs.set(k, String(v)); },
        querySelector: () => null,
        closest(sel) {
            if (sel === '[data-copy-addr]' && 'copyAddr' in this.dataset) return this;
            if (sel === '.tp-dir-more > summary' && this.dataset.role === 'summary') return this;
            if (sel === '.tp-dir-popover .tp-dir-pop-link' && this.dataset.role === 'link') return this;
            if (sel === 'details.tp-dir-more' && this.dataset.role === 'link') return currentMenu;
            return null;
        },
        parentElement: currentMenu
    });

    const fakeDoc = {
        querySelectorAll: (sel) => (sel === 'details.tp-dir-more[open]' ? [otherMenu, currentMenu] : [])
    };
    global.document = fakeDoc;

    class TestPlaceActions extends placeActionsMod.TripPlaceActionsElement {
        dataset = { enAddress: 'Fallback English Addr, Da Nang, Vietnam' };
        ownerDocument = fakeDoc;
        addEventListener(type, fn) { handlers.set(type, fn); }
        removeEventListener() {}
        closest() { return null; }
        contains(node) { return node !== outsideBtn; }
    }

    const el = new TestPlaceActions();
    const outsideBtn = makeBtn({ copyAddr: 'Outside' });
    el.connectedCallback();
    const onClick = handlers.get('click');
    assert.equal(typeof onClick, 'function');

    // 1. Null target safely returns
    onClick({ target: null, stopPropagation() {} });

    // 2. Copy button click copies English address & notifies with exact address
    const copyBtn = makeBtn({ copyAddr: 'Sala Danang Beach Hotel, 36-38 Lam Hoanh Street, Da Nang, Vietnam' });
    let stopped = false;
    onClick({ target: copyBtn, stopPropagation() { stopped = true; } });
    await new Promise(r => setTimeout(r, 10));
    assert.equal(stopped, true);
    assert.deepEqual(copied, ['Sala Danang Beach Hotel, 36-38 Lam Hoanh Street, Da Nang, Vietnam']);
    assert.ok(toasts.some(x => x.msg.includes('Sala Danang Beach Hotel, 36-38 Lam Hoanh Street, Da Nang, Vietnam')));

    // 3. Copy button with empty copyAddr uses dataset.enAddress fallback; empty both does nothing
    const fallbackCopyBtn = makeBtn({ copyAddr: '' });
    onClick({ target: fallbackCopyBtn, stopPropagation() {} });
    await new Promise(r => setTimeout(r, 10));
    assert.equal(copied.at(-1), 'Fallback English Addr, Da Nang, Vietnam');

    el.dataset.enAddress = '';
    onClick({ target: makeBtn({ copyAddr: '' }), stopPropagation() {} });

    // 4. Summary click closes sibling open menu & keeps current menu untouched
    const summaryBtn = makeBtn({ role: 'summary' });
    currentMenu.open = true;
    otherMenu.open = true;
    onClick({ target: summaryBtn, stopPropagation() {} });
    assert.equal(otherMenu.open, false);
    assert.equal(currentMenu.open, true);

    // 5. Popover link click closes parent details menu
    const popLink = makeBtn({ role: 'link' });
    currentMenu.open = true;
    onClick({ target: popLink, stopPropagation() {} });
    assert.equal(currentMenu.open, false);

    // 6. Popover link without parent details & click directly on host stops propagation without error
    const orphanLink = {
        closest: (sel) => (sel === '.tp-dir-popover .tp-dir-pop-link' ? orphanLink : null)
    };
    onClick({ target: orphanLink, stopPropagation() {} });
    let hostStopped = false;
    onClick({ target: el, stopPropagation() { hostStopped = true; } });
    assert.equal(hostStopped, true);

    // 7. Click on inner select button (not copy/summary/link/host) bubbles freely for delegated selection handlers
    let innerStopped = false;
    onClick({ target: { closest: () => null }, stopPropagation() { innerStopped = true; } });
    assert.equal(innerStopped, false);

    // 8. Fallback to global document when ownerDocument is null
    el.ownerDocument = null;
    otherMenu.open = true;
    onClick({ target: summaryBtn, stopPropagation() {} });
    assert.equal(otherMenu.open, false);

    placeActionsMod.registerTripPlaceActions();
    el.disconnectedCallback();
});

test('renderTripPlaceCard and TripPlaceCardElement render skeleton/fallback media and sync selected/focused state', () => {
    const withCover = placeCardMod.renderTripPlaceCard({
        id: 'pl-1',
        kind: 'food',
        category: 'food',
        place: {
            name: 'Mì Quảng Bà Mua',
            addressVi: '19 Trần Bình Trọng, Hải Châu, Đà Nẵng',
            addressEn: '19 Tran Binh Trong Street, Hai Chau District, Da Nang, Vietnam',
            destination: 'Đà Nẵng'
        },
        lang: 'vi',
        isSelected: true,
        isFocused: true,
        coverUrl: 'https://upload.wikimedia.org/wikipedia/commons/example.jpg',
        categoryBadgeLabel: 'Đặc sản',
        verifiedSource: 'NotebookLM',
        openStatusLabel: 'Đang mở cửa',
        priceNote: '75.000đ',
        leadingHtml: '<input type="checkbox">',
        controlsLeadingHtml: '<div class="pills"></div>',
        actions: { variant: 'compact' }
    });
    assert.ok(withCover.includes('<trip-place-card'));
    assert.ok(withCover.includes('<trip-item-card'));
    assert.ok(withCover.includes('<trip-skeleton-player'));
    assert.ok(withCover.includes('<trip-place-actions'));
    assert.ok(withCover.includes('is-unknown'));
    assert.ok(withCover.includes('75.000đ'));

    const fallbackCard = placeCardMod.renderTripPlaceCard({
        id: 'pl-2',
        kind: 'play',
        category: 'play',
        place: { name: 'My Khe Beach', destination: 'Da Nang' },
        isSelected: false,
        isFocused: false,
        coverUrl: '',
        imageState: 'exhausted',
        categoryBadgeLabel: 'Sightseeing',
        openStatusLabel: 'Open',
        openStatusClass: 'is-open',
        actions: { variant: 'compact' }
    });
    assert.ok(fallbackCard.includes('data-topic-placeholder="attraction"'));
    assert.ok(fallbackCard.includes('is-open'));

    const minimalCard = placeCardMod.renderTripPlaceCard({
        id: 'pl-3',
        kind: 'hotel',
        category: 'hotel',
        place: { bilingual: { name: { vi: 'Khách sạn Biển', en: 'Ocean Hotel' } }, destination: 'Da Nang' },
        isSelected: false,
        isFocused: false,
        coverUrl: 'https://upload.wikimedia.org/wikipedia/commons/hotel.jpg',
        categoryBadgeLabel: 'Hotel',
        actions: { variant: 'card' }
    });
    assert.ok(minimalCard.includes('data-place-name="Khách sạn Biển"'));
    assert.ok(!minimalCard.includes('tp-open-badge'));

    const itemCardAttrs = new Map();
    const fakeItemCard = { setAttribute: (k, v) => itemCardAttrs.set(k, v) };
    class TestPlaceCard extends placeCardMod.TripPlaceCardElement {
        attrs = new Map([['selected', 'true'], ['focused', 'false']]);
        hasChild = true;
        getAttribute(k) { return this.attrs.get(k) ?? null; }
        querySelector(sel) { return sel === 'trip-item-card' && this.hasChild ? fakeItemCard : null; }
    }
    const cardEl = new TestPlaceCard();
    cardEl.attributeChangedCallback(); // before mount: no-op
    assert.equal(itemCardAttrs.size, 0);
    cardEl.connectedCallback();
    assert.equal(itemCardAttrs.get('selected'), 'true');
    assert.equal(itemCardAttrs.get('focused'), 'false');
    cardEl.attrs.set('selected', 'false');
    cardEl.attrs.set('focused', 'true');
    cardEl.attributeChangedCallback();
    assert.equal(itemCardAttrs.get('selected'), 'false');
    assert.equal(itemCardAttrs.get('focused'), 'true');
    cardEl.hasChild = false;
    cardEl.syncCardClasses();

    placeCardMod.registerTripPlaceCard();
    cardEl.disconnectedCallback();
});
