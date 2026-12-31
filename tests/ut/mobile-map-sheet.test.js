'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');
const { StubNode, captureGlobals, restoreGlobals } = require('../helpers/dom-stub.cjs');

const ROOT = path.resolve(__dirname, '../..');
const load = rel => loadTsModule(path.join(ROOT, rel));

const GLOBAL_KEYS = [
    'document', 'window', 'navigator', 'ResizeObserver', 'Element', 'CustomEvent',
    'requestAnimationFrame', 'setTimeout', 'clearTimeout'
];
const origGlobals = captureGlobals(GLOBAL_KEYS);

let mobSheetMod, tripMapMod, daysRen, renderMapsMod, i18nMod;

test.before(async () => {
    [mobSheetMod, tripMapMod, daysRen, renderMapsMod, i18nMod] = await Promise.all([
        load('src/features/map/ui/mobile-map-sheet.helper.ts'),
        load('src/features/map/ui/trip-map.element.ts'),
        load('src/features/itinerary/ui/renderers/itinerary-days.renderer.ts'),
        load('src/features/itinerary/ui/controllers/render-maps.helper.ts'),
        load('src/core/i18n/index.ts')
    ]);
});

test.afterEach(() => {
    restoreGlobals(origGlobals);
    i18nMod.setLanguage('vi');
});

test('mobile-map-sheet.helper covers viewport, upper-half center, distances, VI/EN/China/photo-less sheet & events', async () => {
    const docEl = { dataset: {} };
    globalThis.document = { documentElement: docEl, querySelectorAll: () => [] };
    globalThis.window = { innerWidth: 375, setTimeout: fn => { fn(); return 1; }, clearTimeout() {} };
    docEl.dataset.platform = 'mobile';
    assert.equal(mobSheetMod.isMobileMapSheetViewport(), true);

    docEl.dataset.platform = 'desktop';
    assert.equal(mobSheetMod.isMobileMapSheetViewport(), false);
    docEl.dataset.platform = 'tablet';
    assert.equal(mobSheetMod.isMobileMapSheetViewport(), false);
    delete docEl.dataset.platform;
    globalThis.window = { innerWidth: 750 };
    assert.equal(mobSheetMod.isMobileMapSheetViewport(), true);
    globalThis.window = { innerWidth: 768 };
    assert.equal(mobSheetMod.isMobileMapSheetViewport(), false);
    const savedDoc = globalThis.document;
    delete globalThis.document;
    assert.equal(mobSheetMod.isMobileMapSheetViewport(), false);
    globalThis.document = savedDoc;

    // computeUpperHalfCenter shifts camera south so marker sits in upper half
    const shifted = mobSheetMod.computeUpperHalfCenter(31.23, 121.47, 14, 600);
    assert.ok(shifted.lat < 31.23 && Math.abs(shifted.lng - 121.47) < 0.001);
    const clamped = mobSheetMod.computeUpperHalfCenter(-84.9, 179.9, 2, 20);
    assert.ok(clamped.lat >= -85 && clamped.lat <= 85 && clamped.lng >= -180 && clamped.lng <= 180);

    // computeMarkerDistanceNote: invalid coords, prev stop, hotelCoords, places hotel, self hotel, too close, none
    const stop1 = { id: 's1', name: 'The Bund', localName: '外滩', category: 'play', area: 'Huangpu', city: 'Shanghai', address: 'Zhongshan East 1st Rd', addressLocal: '中山东一路', lat: 31.24, lng: 121.49, priceVnd: 0, priceNote: 'Miễn phí', rating: 4.8, openHours: '00:00-24:00', selected: true, day: 1, days: [1], images: ['https://upload.wikimedia.org/b1.jpg', 'blob:local-1'] };
    const stop2 = { id: 's2', name: 'Yu Garden', category: 'play', area: 'Huangpu', city: 'Shanghai', lat: 31.227, lng: 121.492, priceVnd: 150000, selected: true, day: 1, days: [1] };
    const hotelPlace = { id: 'h1', name: 'Peace Hotel', category: 'hotel', area: 'Huangpu', lat: 31.241, lng: 121.488, selected: true };
    const mapData = {
        places: [stop1, stop2, hotelPlace],
        routes: [{ day: 1, stops: [stop1, stop2], legs: [], totalDistanceKm: 1.5, totalDurationMin: 18 }],
        activeDay: 1, focusedPlaceId: 's2', destinationCity: 'Shanghai',
        scheduleMetaById: { s1: { timeLabel: '09:00 – 11:00', costLabel: 'Miễn phí' } },
        hotelCoords: { lat: 31.21, lng: 121.45 }
    };

    assert.equal(mobSheetMod.computeMarkerDistanceNote({ ...stop1, lat: NaN }, mapData, 'vi'), '');
    assert.ok(mobSheetMod.computeMarkerDistanceNote(stop2, mapData, 'vi').includes(i18nMod.t('map.fromPrevStop')));
    assert.ok(mobSheetMod.computeMarkerDistanceNote(stop2, { ...mapData, activeDay: 0 }, 'en').length > 0);
    assert.ok(mobSheetMod.computeMarkerDistanceNote(stop1, mapData, 'vi').includes(i18nMod.t('map.fromHotel')));
    assert.ok(mobSheetMod.computeMarkerDistanceNote(stop1, { ...mapData, hotelCoords: null }, 'vi').includes(i18nMod.t('map.fromHotel')));
    assert.equal(mobSheetMod.computeMarkerDistanceNote(hotelPlace, mapData, 'vi'), '');
    assert.equal(mobSheetMod.computeMarkerDistanceNote(stop1, { ...mapData, hotelCoords: { lat: 31.24, lng: 121.49 }, places: [stop1] }, 'vi'), '');
    assert.equal(mobSheetMod.computeMarkerDistanceNote({ ...stop2, lat: 31.24, lng: 121.49 }, { ...mapData, hotelCoords: null, places: [stop1, stop2] }, 'vi'), '');

    // renderMobileMarkerBottomSheet: China local copy + photos + offline blob filter + EN non-China + zero photos
    const cnHtml = mobSheetMod.renderMobileMarkerBottomSheet(stop1, 'Shanghai', false, mapData);
    assert.ok(cnHtml.includes('tp-map-mobile-sheet') && cnHtml.includes('data-copy-local-addr') && cnHtml.includes('tp-mob-sheet-photos'));
    assert.ok(cnHtml.includes('09:00 – 11:00') && cnHtml.includes('amap.com'));

    const cnOfflineHtml = mobSheetMod.renderMobileMarkerBottomSheet(stop1, 'Shanghai', true, mapData);
    assert.ok(cnOfflineHtml.includes('blob:local-1') && !cnOfflineHtml.includes('upload.wikimedia.org'));

    i18nMod.setLanguage('en');
    const enPlace = { id: 'p-en', name: 'Eiffel Tower', category: 'play', area: '7th', city: 'Paris', address: 'Champ de Mars, Paris', lat: 48.858, lng: 2.294, priceVnd: 0, highlight: 'Iconic landmark' };
    const enNoPhotoHtml = mobSheetMod.renderMobileMarkerBottomSheet(enPlace, 'Paris', false, { places: [enPlace], routes: [], activeDay: 0, focusedPlaceId: 'p-en' });
    assert.ok(enNoPhotoHtml.includes('data-copy-addr') && enNoPhotoHtml.includes('google.com/maps'));
    assert.ok(!enNoPhotoHtml.includes('tp-mob-sheet-photos') && !enNoPhotoHtml.includes('Chưa có ảnh thực tế'));

    const jpPlace = { id: 'p-jp', name: 'Shibuya', localName: '渋谷', category: 'play', area: 'Shibuya', city: 'Tokyo', address: 'Shibuya, Tokyo', addressLocal: '東京都渋谷区', lat: 35.659, lng: 139.701, priceVnd: 0 };
    const jpHtml = mobSheetMod.renderMobileMarkerBottomSheet(jpPlace, 'Tokyo', false, { places: [jpPlace], routes: [], activeDay: 0, focusedPlaceId: 'p-jp' });
    assert.ok(jpHtml.includes('data-copy-local-addr') && jpHtml.includes('google.com/maps'));

    const barePlace = { id: 'p-bare', name: '', category: 'play', area: '', city: '', lat: 0, lng: 0 };
    const bareHtml = mobSheetMod.renderMobileMarkerBottomSheet(barePlace, '', false, { places: [barePlace], routes: [], activeDay: 0, focusedPlaceId: 'p-bare' });
    assert.ok(bareHtml.includes('tp-map-mobile-sheet') && !bareHtml.includes('data-copy-addr'));

    // bindMobileMapSheetEvents: missing sheet, photo errors hiding strip, copy local/en (valid + blank), open-detail
    const ac = new AbortController();
    mobSheetMod.bindMobileMapSheetEvents(new StubNode('DIV'), ac.signal);

    const copiedTexts = [];
    Object.defineProperty(globalThis, 'navigator', { value: { clipboard: { writeText: async t => { copiedTexts.push(t); } } }, configurable: true, writable: true });
    globalThis.CustomEvent = class CustomEvent { constructor(type, init) { this.type = type; this.detail = init?.detail; } };
    globalThis.window = { innerWidth: 375, setTimeout: fn => { fn(); return 1; }, clearTimeout() {} };
    globalThis.setTimeout = fn => { fn(); return 1; };

    let photosLeft = [];
    const strip = new StubNode('DIV');
    strip.querySelectorAll = () => photosLeft;
    const pImg1 = new StubNode('IMG', { closest: { '.tp-mob-sheet-photos': strip }, onRemove: () => { photosLeft = photosLeft.filter(x => x !== pImg1); } });
    const pImg2 = new StubNode('IMG', { closest: { '.tp-mob-sheet-photos': strip }, onRemove: () => { photosLeft = photosLeft.filter(x => x !== pImg2); } });
    photosLeft = [pImg1, pImg2];

    const btnLocal = new StubNode('BUTTON', { dataset: { copyLocalAddr: '中山东一路' }, q: { span: { textContent: '' } } });
    const btnLocalEmpty = new StubNode('BUTTON', { dataset: {} });
    const btnEn = new StubNode('BUTTON', { dataset: { copyAddr: 'Champ de Mars' }, q: { span: { textContent: '' } } });
    const btnEnEmpty = new StubNode('BUTTON', { dataset: {} });
    const btnOpen = new StubNode('BUTTON', { dataset: { mobSheetOpenDetail: 's1' } });
    const btnOpenEmpty = new StubNode('BUTTON', { dataset: {} });

    const sheetEl = new StubNode('ASIDE', {
        q: { '[data-mob-sheet-open-detail]': btnOpen },
        qa: { '.tp-mob-sheet-photo': [pImg1, pImg2], '[data-copy-local-addr]': [btnLocal, btnLocalEmpty], '[data-copy-addr]': [btnEn, btnEnEmpty] }
    });
    const rootEl = new StubNode('DIV', { q: { '.tp-map-mobile-sheet': sheetEl } });

    mobSheetMod.bindMobileMapSheetEvents(rootEl, ac.signal);
    pImg1.fire('error');
    assert.equal(strip.hidden, false);
    pImg2.fire('error');
    assert.equal(strip.hidden, true);
    btnLocal.fire('click'); btnLocalEmpty.fire('click');
    btnEn.fire('click'); btnEnEmpty.fire('click');
    await new Promise(r => setImmediate(r));
    assert.deepEqual(copiedTexts, ['中山东一路', 'Champ de Mars']);
    btnOpen.fire('click');
    assert.equal(rootEl.dispatched.at(-1).type, 'tp:mob-sheet-open-detail');
    assert.equal(rootEl.dispatched.at(-1).detail, 's1');

    sheetEl._q['[data-mob-sheet-open-detail]'] = btnOpenEmpty;
    mobSheetMod.bindMobileMapSheetEvents(rootEl, ac.signal);
    const prevDisp = rootEl.dispatched.length;
    btnOpenEmpty.fire('click');
    assert.equal(rootEl.dispatched.length, prevDisp);
    ac.abort();
});

test('TripMapElement on mobile (375px) renders bottom sheet, shifts camera on pin click/switch, and closes via #btn-map-close-popup', () => {
    globalThis.document = { documentElement: { dataset: { platform: 'mobile' } }, getElementById: () => null, addEventListener() {}, removeEventListener() {} };
    globalThis.window = { innerWidth: 375, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => true };
    globalThis.ResizeObserver = class { observe() {} disconnect() {} };
    globalThis.Element = class {};
    globalThis.CustomEvent = class CustomEvent { constructor(type, init) { this.type = type; this.detail = init?.detail; } };

    const pin1 = new StubNode('BUTTON', { dataset: { pinId: 'm1' } });
    const pin2 = new StubNode('BUTTON', { dataset: { pinId: 'm2' } });
    const btnClose = new StubNode('BUTTON', { id: 'btn-map-close-popup' });
    const stageEl = new StubNode('DIV', { rect: { width: 375, height: 640 } });
    const dispatched = [];

    class MobileTripMap extends tripMapMod.TripMapElement {
        dataset = {}; innerHTML = ''; firstChild = null;
        closest() { return null; }
        dispatchEvent(ev) { dispatched.push(ev); return true; }
        querySelector(sel) {
            if (sel === '.tp-map-stage') return stageEl;
            if (sel === '#btn-map-close-popup') return btnClose;
            return null;
        }
        querySelectorAll(sel) { return sel === '[data-pin-id]' ? [pin1, pin2] : []; }
    }

    const p1 = { id: 'm1', name: 'Stop One', category: 'play', area: 'Huangpu', lat: 31.24, lng: 121.49, selected: true, day: 1, days: [1] };
    const p2 = { id: 'm2', name: 'Stop Two', category: 'food', area: 'Xuhui', lat: 31.19, lng: 121.44, selected: true, day: 1, days: [1] };
    const map = new MobileTripMap();
    map.connectedCallback();
    map.setMapData({
        tripId: 'mob-1', places: [p1, p2],
        routes: [{ day: 1, stops: [p1, p2], legs: [], totalDistanceKm: 5.5, totalDurationMin: 20 }],
        activeDay: 1, focusedPlaceId: null, destinationKey: 'shanghai', destinationCity: 'Shanghai', destLat: 31.23, destLng: 121.47
    }, true);

    pin1.fire('pointerdown'); pin1.fire('click');
    assert.ok(map.innerHTML.includes('tp-map-mobile-sheet') && map.innerHTML.includes('Stop One'));
    assert.equal(map.isUserControlled(), true);
    assert.ok(map.getViewportState().lat < p1.lat);

    pin2.fire('pointerdown'); pin2.fire('click');
    assert.ok(map.innerHTML.includes('Stop Two') && map.getViewportState().lat < p2.lat);

    btnClose.fire('click');
    assert.ok(!map.innerHTML.includes('tp-map-mobile-sheet'));
    assert.equal(dispatched.at(-1).detail, null);

    map.focusPlace('m1');
    assert.ok(map.getViewportState().lat < p1.lat);
    map.disconnectedCallback();
});

test('renderDaysTab (mobile/tablet/routine blocks) & render-maps.helper (scheduleMetaById + hotelCoords) cover all branches', () => {
    const plan = {
        id: 'trip-2m',
        request: { origin: 'HCM', destination: 'Shanghai', departDate: '2027-02-01', returnDate: '2027-02-02', days: 2, adults: 2, children: 0 },
        flights: [], returnFlights: [],
        hotels: [{ id: 'h1', name: 'H1', area: 'Bund', stars: '4★', rating: '9.0/10', estimatedNightlyVnd: 1000000, totalEstimatedVnd: 1000000, lat: 31.24, lng: 121.49, selected: false }],
        places: [{ id: 'p1', name: 'Yu Garden', category: 'play', area: 'Huangpu', lat: 31.227, lng: 121.492, priceVnd: 150000, selected: true, day: 1, days: [1] }],
        itinerary: [
            {
                day: 1, date: '2027-02-01', title: 'Day 1',
                blocks: [
                    { time: '08:00', startTime: '08:00', endTime: '09:00', place: 'Dậy trễ, ăn sáng thư thả tại khách sạn', category: 'hotel' },
                    { time: '10:00', startTime: '10:00', endTime: '12:00', place: 'Yu Garden', placeId: 'p1', category: 'play', lat: 31.227, lng: 121.492, estimatedCostVnd: 150000 },
                    { time: '13:00', place: 'Yu Garden', placeId: 'p1', category: 'play', lat: 31.227, lng: 121.492 },
                    { time: '', place: 'Công viên miễn phí', costNote: 'Miễn phí', category: 'play', lat: 31.23, lng: 121.48 },
                    { time: '18:00', place: 'Trả phòng & di chuyển ra sân bay', category: 'transit' }
                ]
            },
            { day: 2, date: '2027-02-02', title: 'Day 2', blocks: [] }
        ]
    };

    const mobHtml = daysRen.renderDaysTab(plan, 1, null, { platform: 'mobile', mobilePane: 'map' });
    assert.ok(mobHtml.includes('tp-tl-mobile-switcher') && mobHtml.includes('tp-mob-map-topbar'));
    assert.ok(mobHtml.includes('data-exit-split-map="days"') && mobHtml.includes('data-tl-routine-block="1"') && mobHtml.includes('is-routine-block'));
    assert.ok(daysRen.renderDaysTab(plan, 0, null, { platform: 'mobile', mobilePane: 'schedule' }).includes('data-day-filter="0"'));

    const tabHtml = daysRen.renderDaysTab(plan, 1, null, { platform: 'tablet', isSplitMap: true });
    assert.ok(tabHtml.includes('tp-tl-tablet-topbar') && tabHtml.includes('is-desktop-split') && !tabHtml.includes('tp-mob-map-topbar'));
    assert.ok(daysRen.renderDaysTab(plan, 1, null, { platform: 'tablet', isSplitMap: false }).includes('is-desktop-list'));
    assert.ok(daysRen.renderDaysTab(plan, 1, null, { platform: 'desktop', isSplitMap: false }).includes('is-desktop-list'));
    const noFocusPlan = { ...plan, request: { ...plan.request, destination: 'Nowhereville' }, hotels: [], places: [], itinerary: [{ day: 1, date: '2027-02-01', title: 'D1', blocks: [{ time: '09:00', place: 'Mystery Stop' }] }] };
    assert.ok(!daysRen.renderDaysTab(noFocusPlan, 1, null, { platform: 'desktop' }).includes('data-tl-place-id='));

    globalThis.requestAnimationFrame = fn => fn();
    const mapCalls = [];
    const fakeTlMap = { setMapData: (...a) => mapCalls.push(a), invalidateSize() {} };
    const view = {
        _plan: plan, _activeTab: 'days', _activeDay: 1, _priceMode: 'group', _routes: undefined,
        _tlFocusedPlaceId: null, _timelineMapView: null,
        resolveDestinationCoords: () => ({ key: 'shanghai', city: 'Shanghai', lat: 31.23, lng: 121.47 }),
        querySelector: sel => (sel === '#el-timeline-map' ? fakeTlMap : null)
    };
    renderMapsMod.syncTripAndTimelineMapsForView(view);
    const tlData = mapCalls[0][0];
    assert.deepEqual(tlData.hotelCoords, { lat: 31.24, lng: 121.49 });
    assert.equal(tlData.scheduleMetaById.p1.timeLabel, '10:00 – 12:00');
    assert.ok(tlData.scheduleMetaById.p1.costLabel.includes('300'));

    renderMapsMod.syncTripAndTimelineMapsForView({ ...view, _activeDay: 0, _plan: { ...plan, hotels: undefined, itinerary: undefined } });
    renderMapsMod.syncTripAndTimelineMapsForView({ ...view, _activeDay: 1, _plan: { ...plan, hotels: undefined, itinerary: undefined } });
    assert.equal(mapCalls.at(-1)[0].hotelCoords, null);
    renderMapsMod.syncTripAndTimelineMapsForView({ ...view, _activeDay: 1, _plan: { ...plan, hotels: [{ id: 'h-bad', selected: true }], itinerary: [{ day: 1, date: '2027-02-01', title: 'D1', blocks: undefined }] } });
    assert.equal(mapCalls.at(-1)[0].hotelCoords, null);
    renderMapsMod.syncTripAndTimelineMapsForView({
        ...view, _activeDay: 1,
        _plan: { ...plan, request: { ...plan.request, destination: 'Nowhereville' }, hotels: [], places: [], itinerary: [{ day: 1, date: '2027-02-01', title: 'D1', blocks: [{ time: '09:00', place: 'Mystery Stop', category: 'play' }] }] }
    });
    assert.deepEqual(mapCalls.at(-1)[0].scheduleMetaById, {});
});
