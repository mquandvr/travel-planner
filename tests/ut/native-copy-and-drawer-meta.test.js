'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const origNav = global.navigator;
const origDoc = global.document;
const origWin = global.window;

let addrSvc;
let actionsMod;
let metaMod;
let drawerRendererMod;
let placeDetailMod;
let clipboardMod;
let i18nMod;

test.before(async () => {
    addrSvc = await loadTsModule(path.join(ROOT, 'src/common/place-address-service.ts'));
    actionsMod = await loadTsModule(path.join(ROOT, 'src/common/ui/trip-place-actions.ts'));
    metaMod = await loadTsModule(path.join(ROOT, 'src/common/ui/trip-place-detail-meta.helper.ts'));
    drawerRendererMod = await loadTsModule(path.join(ROOT, 'src/common/ui/trip-place-detail-drawer.renderer.ts'));
    placeDetailMod = await loadTsModule(path.join(ROOT, 'src/features/itinerary/domain/place-detail.helper.ts'));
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

test('bilingual native copy helpers & Amap native URL preserve canonical English copy invariant', async () => {
    const place = {
        name: 'Lai Lai Xiao Long',
        localName: '莱莱小笼',
        addressEn: 'No. 506 Tianjin Road, Huangpu District, Shanghai, China',
        addressLocal: '上海市黄浦区天津路506号',
        destination: 'Thượng Hải',
        lat: 31.2368,
        lng: 121.4775
    };

    // 1. Primary English copy invariant MUST stay canonical English in VI & EN
    i18nMod.setLanguage('vi');
    assert.equal(addrSvc.getCopyableEnglishAddress(place), 'Lai Lai Xiao Long, No. 506 Tianjin Road, Huangpu District, Shanghai, China');

    // 2. Native name & local address helpers for Amap / DiDi
    assert.equal(addrSvc.getLocalPlaceName(place), '莱莱小笼');
    assert.equal(addrSvc.getLocalPlaceName({ name: 'Nanxiang Steamed Bun (南翔馒头店)' }), '南翔馒头店');
    assert.equal(addrSvc.getLocalPlaceName({ name: '外滩' }), '外滩');
    assert.equal(addrSvc.getLocalPlaceName({ name: 'My Khe Beach' }), '');

    assert.equal(addrSvc.getCopyableLocalAddress(place), '莱莱小笼 上海市黄浦区天津路506号');
    assert.equal(addrSvc.getCopyableLocalAddress({ localName: '豫园', addressLocal: '上海市黄浦区豫园老街' }), '上海市黄浦区豫园老街');
    assert.equal(addrSvc.getCopyableLocalAddress({ localName: '豫园' }), '豫园');
    assert.equal(addrSvc.getCopyableLocalAddress({ addressLocal: '上海市黄浦区天津路506号' }), '上海市黄浦区天津路506号');
    assert.equal(addrSvc.getCopyableLocalAddress({ name: 'My Khe Beach' }), '');

    // 3. buildPlaceMapLinks passes native Chinese to Amap for China while keeping Google Maps canonical English
    const cnLinks = addrSvc.buildPlaceMapLinks(place);
    assert.equal(cnLinks.primary, 'amap');
    assert.ok(cnLinks.amapUrl.includes(encodeURIComponent('莱莱小笼')));
    assert.ok(cnLinks.googleMapsUrl.includes('Lai%20Lai%20Xiao%20Long'));
    assert.ok(!cnLinks.googleMapsUrl.includes(encodeURIComponent('莱莱小笼')));

    const cnNoCoords = addrSvc.buildPlaceMapLinks({ ...place, lat: undefined, lng: undefined });
    assert.ok(cnNoCoords.amapUrl.includes(encodeURIComponent('莱莱小笼 上海市黄浦区天津路506号')));

    const cnFallback = addrSvc.buildPlaceMapLinks({ name: 'The Bund', destination: 'Shanghai' });
    assert.equal(cnFallback.primary, 'amap');
    assert.ok(cnFallback.amapUrl.includes('The%20Bund'));

    const vnLinks = addrSvc.buildPlaceMapLinks({ name: 'My Khe Beach', addressEn: 'Vo Nguyen Giap, Da Nang, Vietnam', destination: 'Da Nang' });
    assert.equal(vnLinks.primary, 'google');

    // 4. copyPlaceLocalAddress & toast messages (VI & EN + empty input)
    const copied = [];
    const toasts = [];
    Object.defineProperty(global, 'navigator', {
        value: { clipboard: { writeText: async txt => copied.push(txt) } },
        configurable: true,
        writable: true
    });
    const resVi = await addrSvc.copyPlaceLocalAddress(place, (msg, lvl) => toasts.push({ msg, lvl }));
    assert.equal(resVi.isCopied, true);
    assert.equal(resVi.text, '莱莱小笼 上海市黄浦区天津路506号');
    assert.deepEqual(copied, ['莱莱小笼 上海市黄浦区天津路506号']);
    assert.ok(toasts[0].msg.includes('Amap / DiDi'));

    assert.ok(addrSvc.buildCopyLocalAddressToastMessage('豫园', 'en').startsWith('Copied native address (Amap / DiDi): 豫园'));
    assert.ok(addrSvc.buildCopyLocalAddressToastMessage('豫园').includes('bản địa'));
    assert.deepEqual(await addrSvc.copyPlaceLocalAddress({ name: 'My Khe Beach' }), { isCopied: false, text: '' });
});

test('TripPlaceActions renders and handles [data-copy-local-addr] ONLY when native local address exists', async () => {
    const cnHtml = actionsMod.renderTripPlaceActions({
        place: { name: 'Lai Lai Xiao Long', localName: '莱莱小笼', addressEn: '506 Tianjin Rd, Shanghai, China', addressLocal: '上海市黄浦区天津路506号', destination: 'Shanghai' }
    });
    assert.ok(cnHtml.includes('data-copy-local-addr="莱莱小笼 上海市黄浦区天津路506号"'));
    assert.ok(cnHtml.includes('data-copy-addr="Lai Lai Xiao Long, 506 Tianjin Rd, Shanghai, China"'));

    const vnHtml = actionsMod.renderTripPlaceActions({
        place: { name: 'My Khe Beach', addressEn: 'Vo Nguyen Giap, Da Nang, Vietnam', destination: 'Da Nang' }
    });
    assert.ok(!vnHtml.includes('data-copy-local-addr'));

    const copied = [];
    const toasts = [];
    clipboardMod.registerCommonNotifier((msg, lvl) => toasts.push({ msg, lvl }));
    Object.defineProperty(global, 'navigator', {
        value: { clipboard: { writeText: async txt => copied.push(txt) } },
        configurable: true,
        writable: true
    });
    global.window = { setTimeout: fn => { fn(); return 1; }, clearTimeout: () => {} };

    const handlers = new Map();
    const makeLocalBtn = (val, inside = true) => ({
        dataset: { copyLocalAddr: val },
        _inside: inside,
        classList: { add() {}, remove() {} },
        attrs: new Map(),
        getAttribute(k) { return this.attrs.get(k) ?? null; },
        setAttribute(k, v) { this.attrs.set(k, String(v)); },
        querySelector: () => null,
        closest: sel => (sel === '[data-copy-local-addr]' ? btnRef : null)
    });

    let btnRef = null;
    class LocalCopyActions extends actionsMod.TripPlaceActionsElement {
        dataset = {};
        addEventListener(t, fn) { handlers.set(t, fn); }
        removeEventListener() {}
        contains(node) { return Boolean(node?._inside); }
    }
    const el = new LocalCopyActions();
    el.connectedCallback();
    const onClick = handlers.get('click');

    btnRef = makeLocalBtn('莱莱小笼 上海市黄浦区天津路506号', true);
    let stopped = false;
    onClick({ target: btnRef, stopPropagation() { stopped = true; } });
    await new Promise(r => setTimeout(r, 10));
    assert.equal(stopped, true);
    assert.deepEqual(copied, ['莱莱小笼 上海市黄浦区天津路506号']);
    assert.ok(toasts.some(t => t.msg.includes('Amap / DiDi')));

    // Empty local text safely returns without writing clipboard
    btnRef = makeLocalBtn('   ', true);
    onClick({ target: btnRef, stopPropagation() {} });
    assert.equal(copied.length, 1);

    // Outside button ignored
    btnRef = makeLocalBtn('外滩', false);
    onClick({ target: btnRef, stopPropagation() {} });
    assert.equal(copied.length, 1);
    el.disconnectedCallback();
});

test('trip-place-detail-meta.helper, place-detail.helper & drawer renderer display operational meta in VI & EN', () => {
    // deduplicateCanonicalDrawerImages
    const deduped = metaMod.deduplicateCanonicalDrawerImages([
        '',
        '?q=1',
        'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Yuyuan.jpg/320px-Yuyuan.jpg',
        'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Yuyuan.jpg/640px-Yuyuan.jpg',
        'https://example.com/photo.jpg?w=320#top',
        'https://example.com/photo.jpg?w=640'
    ]);
    assert.equal(deduped.length, 3);

    // Empty operational meta returns ''
    assert.equal(metaMod.renderDrawerOperationalMetaHtml({ place: { name: 'Park' }, lang: 'vi' }), '');

    // Full operational meta in VI & EN
    const fullVi = metaMod.renderDrawerOperationalMetaHtml({
        place: { name: 'Humble Administrator Garden', localName: '拙政园', addressLocal: '江苏省苏州市东北街178号' },
        lang: 'vi',
        lastEntry: '16:30',
        bookingRule: 'Đặt trước 7 ngày bằng hộ chiếu',
        crowdTips: 'Đi slot chiều 14:30–16:30'
    });
    assert.ok(fullVi.includes('tp-drawer-op-box') && fullVi.includes('拙政园') && fullVi.includes('16:30'));
    assert.ok(fullVi.includes('Nhận khách cuối') && fullVi.includes('Quy định đặt vé thực danh') && fullVi.includes('Mẹo né đông'));

    const fullEn = metaMod.renderDrawerOperationalMetaHtml({
        place: { name: 'Humble Administrator Garden', localName: '拙政园', addressLocal: '江苏省苏州市东北街178号' },
        lang: 'en',
        lastEntry: '16:30',
        bookingRule: 'Book 7d prior',
        crowdTips: 'Go 14:30'
    });
    assert.ok(fullEn.includes('Last Entry') && fullEn.includes('Booking &amp; ID Rule') && fullEn.includes('Crowd-Avoidance'));

    // Partial: only localName (no addressLocal) & only addressLocal (no localName)
    const nameOnly = metaMod.renderDrawerOperationalMetaHtml({ place: { localName: '豫园' }, lang: 'en' });
    assert.ok(nameOnly.includes('tp-drawer-native-name') && !nameOnly.includes('tp-drawer-native-addr'));
    const addrOnly = metaMod.renderDrawerOperationalMetaHtml({ place: { addressLocal: '上海市黄浦区' }, lang: 'vi' });
    assert.ok(!addrOnly.includes('tp-drawer-native-name') && addrOnly.includes('tp-drawer-native-addr'));

    // End-to-end via buildPlaceDetailViewModel + renderPlaceDetailDrawerMarkup
    const plan = {
        id: 'p1', mode: 'demo', createdAt: '2026-12-31',
        request: { origin: 'SGN', destination: 'Thượng Hải', departDate: '2027-02-07', returnDate: '2027-02-13', days: 7, adults: 2, children: 0, lang: 'vi' },
        headline: 'SH', summary: '', flights: [],
        hotels: [{ id: 'ht-sz-1', name: 'Suzhou Lodge', localName: '苏州平江府', city: 'Suzhou', addressLocal: '白塔东路60号', stars: '4★', area: 'Gusu', rating: '9.4', estimatedNightlyVnd: 1850000, totalEstimatedVnd: 1850000, highlights: [], badge: '', reason: 'Great', bookingUrl: '', selected: true, lat: 31.32, lng: 120.63 }],
        places: [{ id: 'sz-py-1', name: 'Humble Garden', localName: '拙政园', city: 'Suzhou', addressLocal: '东北街178号', category: 'play', address: '178 Dongbei St', area: 'Gusu', lat: 31.32, lng: 120.62, priceVnd: 271000, priceNote: '70 CNY', openHours: '07:30-17:00', lastEntry: '16:30', bookingRule: 'Passport 7d', crowdTips: 'Afternoon', highlight: 'UNESCO', transportHint: 'Walk', durationMin: 120, recommendedPeriod: 'afternoon', selected: true, day: 1 }],
        itinerary: [{ day: 1, date: '2027-02-07', title: 'D1', city: 'Suzhou', blocks: [{ period: 'Afternoon', time: '14:30', place: 'Humble Garden', placeId: 'sz-py-1', category: 'play', detail: 'Visit', tip: '' }] }],
        budget: { currency: 'VND', totalVnd: 0, perPersonVnd: 0, items: [] }, checklist: [], sources: [], notebookSummary: ''
    };
    const placeVm = placeDetailMod.buildPlaceDetailViewModel({ kind: 'place', id: 'sz-py-1', surface: 'play' }, plan, [], 'group', 'vi');
    assert.equal(placeVm.lastEntry, '16:30');
    assert.equal(placeVm.bookingRule, 'Passport 7d');
    const drawerHtml = drawerRendererMod.renderPlaceDetailDrawerMarkup(placeVm);
    assert.ok(drawerHtml.includes('tp-drawer-op-box') && drawerHtml.includes('拙政园') && drawerHtml.includes('data-copy-local-addr'));

    const blockVm = placeDetailMod.buildPlaceDetailViewModel({ kind: 'timeline-block', dayNum: 1, blockIdx: 0, surface: 'days' }, plan, [], 'group', 'vi');
    assert.equal(blockVm.place.localName, '拙政园');
    assert.equal(blockVm.lastEntry, '16:30');
});
