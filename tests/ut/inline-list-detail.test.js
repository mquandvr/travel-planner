'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');
const { StubNode, DOM_CTORS, installDomCtors, captureGlobals, restoreGlobals } = require('../helpers/dom-stub.cjs');

const ROOT = path.resolve(__dirname, '../..');
const load = rel => loadTsModule(path.join(ROOT, rel));

const GLOBAL_KEYS = ['document', 'window', 'CustomEvent', ...DOM_CTORS];
const origGlobals = captureGlobals(GLOBAL_KEYS);

let bodyRen, inlineMod, i18nMod;

test.before(async () => {
    [bodyRen, inlineMod, i18nMod] = await Promise.all([
        load('src/common/ui/trip-place-detail-body.renderer.ts'),
        load('src/features/itinerary/ui/bindings/bind-inline-detail.helper.ts'),
        load('src/core/i18n/index.ts')
    ]);
});

test.afterEach(() => {
    restoreGlobals(origGlobals);
    i18nMod.setLanguage('vi');
});

function makeSamplePlan() {
    return {
        id: 'trip-sh',
        request: { origin: 'HCM', destination: 'Shanghai', departDate: '2027-02-01', returnDate: '2027-02-04', days: 3, adults: 2, children: 0, hotelRooms: 1 },
        flights: [], returnFlights: [],
        hotels: [{
            id: 'ht-1', name: 'Bund Palace Hotel', area: 'Huangpu', stars: '5★', rating: '9.3/10',
            estimatedNightlyVnd: 2400000, totalEstimatedVnd: 7200000, lat: 31.239, lng: 121.49, selected: true,
            address: '100 Zhongshan Rd, Shanghai', imageUrl: 'https://upload.wikimedia.org/h1.jpg',
            images: ['https://upload.wikimedia.org/h1.jpg', 'https://upload.wikimedia.org/h2.jpg']
        }],
        places: [{
            id: 'p-1', name: 'Yu Garden', localName: '豫园', category: 'play', area: 'Huangpu', city: 'Shanghai',
            address: '218 Anren St, Huangpu, Shanghai', lat: 31.227, lng: 121.492, priceVnd: 150000,
            priceNote: '150k', rating: 4.7, openHours: '09:00-17:00', highlight: 'Ming garden',
            imageUrl: 'https://upload.wikimedia.org/y1.jpg',
            images: ['https://upload.wikimedia.org/y1.jpg', 'https://upload.wikimedia.org/y2.jpg'],
            selected: true, day: 1, days: [1]
        }],
        itinerary: [{
            day: 1, date: '2027-02-01', title: 'Day 1',
            blocks: [{ time: '09:30', place: 'Yu Garden', placeId: 'p-1', category: 'play', lat: 31.227, lng: 121.492 }]
        }]
    };
}

test('renderInPlaceListDetailMarkup renders full & minimal place details and returns empty for null', () => {
    assert.equal(bodyRen.renderInPlaceListDetailMarkup(null), '');
    const baseLabels = {
        closeAria: 'Close', backLabel: 'Back', viewOnMapLabel: 'View on map', shareCopyLabel: 'Copy',
        nearbyTitle: 'Nearby', nearbyEmpty: 'None', reviewsTitle: 'Reviews', amenitiesTitle: 'Amenities',
        priceCaption: 'Est. price', noPhotoLabel: 'No photo', loadingPhotoLabel: 'Loading',
        topicLabel: 'Play', prevPhotoLabel: 'Prev', nextPhotoLabel: 'Next', openGoogleMapsLabel: 'Maps'
    };
    const fullHtml = bodyRen.renderInPlaceListDetailMarkup({
        id: 'ht-1', kind: 'hotel', surface: 'hotels', category: 'hotel', categoryLabel: 'Hotel', lang: 'en',
        place: { name: 'Bund Palace', address: '100 Zhongshan Rd', destination: 'Shanghai', lat: 31.239, lng: 121.49 },
        stars: '5★', verifiedSource: 'Verified Partner', ratingScore: '9.3', ratingScale: '10',
        reviewCountText: '200 reviews', openStatusLabel: 'Open', openHours: '24/7',
        images: ['https://upload.wikimedia.org/1.jpg', 'https://upload.wikimedia.org/2.jpg'],
        description: 'Historic riverfront stay', amenities: ['Wi-Fi', 'Pool'], signatureItems: [],
        reviews: [{ author: 'Lan', score: '9.5', comment: 'Superb' }],
        nearbyPlaces: [{ id: 'p-1', name: 'Yu Garden', category: 'play', categoryLabel: 'Play', distanceLabel: '1.2 km', travelHint: '15m walk' }],
        pricePrimary: '2,400,000 VND', priceSecondary: 'Per night',
        primaryCta: { attrName: 'data-select-hotel-id', value: 'ht-1', label: 'Selected', isSelected: true },
        externalLinks: [{ label: 'Trip.com', href: 'https://trip.com' }],
        canLocateOnMap: true, locateId: 'ht-1', labels: baseLabels
    });
    assert.ok(fullHtml.includes('tp-inline-detail-panel') && fullHtml.includes('id="btn-inline-detail-close"'));
    assert.ok(fullHtml.includes('tp-hotel-stars') && fullHtml.includes('Yu Garden') && fullHtml.includes('2,400,000 VND'));

    const minHtml = bodyRen.renderInPlaceListDetailMarkup({
        id: 'p-1', kind: 'place', surface: 'play', category: 'play', categoryLabel: 'Play', lang: 'vi',
        place: { name: 'Local Park', destination: 'Shanghai' },
        images: [], amenities: [], signatureItems: [], reviews: [], nearbyPlaces: [],
        canLocateOnMap: false, locateId: '', labels: baseLabels
    });
    assert.ok(minHtml.includes('tp-inline-detail-panel') && !minHtml.includes('tp-hotel-stars'));
});

test('isDesktopOrTabletSplitViewport and syncMobileHeaderHeightVar handle desktop, tablet, mobile, and fallback heights', () => {
    const docEl = new StubNode('HTML');
    let headerRect = { height: 61.6 };
    globalThis.document = {
        documentElement: docEl,
        querySelector: sel => (sel === '.tp-header' ? { getBoundingClientRect: () => headerRect } : null)
    };
    globalThis.window = { innerWidth: 1440 };

    docEl.dataset.platform = 'mobile';
    assert.equal(inlineMod.isDesktopOrTabletSplitViewport(), false);
    docEl.dataset.platform = 'tablet';
    assert.equal(inlineMod.isDesktopOrTabletSplitViewport(), true);
    docEl.dataset.platform = 'desktop';
    assert.equal(inlineMod.isDesktopOrTabletSplitViewport(), true);
    delete docEl.dataset.platform;
    globalThis.window = { innerWidth: 750 };
    assert.equal(inlineMod.isDesktopOrTabletSplitViewport(), false);
    globalThis.window = { innerWidth: 1024 };
    assert.equal(inlineMod.isDesktopOrTabletSplitViewport(), true);

    assert.equal(inlineMod.syncMobileHeaderHeightVar(), 62);
    assert.equal(docEl.style.getPropertyValue('--tp-mobile-header-h'), '62px');
    headerRect = { height: 18 };
    assert.equal(inlineMod.syncMobileHeaderHeightVar(), 54);
    headerRect = { height: 220 };
    assert.equal(inlineMod.syncMobileHeaderHeightVar(), 54);
    globalThis.document = { documentElement: docEl, querySelector: () => null };
    assert.equal(inlineMod.syncMobileHeaderHeightVar(), 54);
    delete globalThis.document;
    assert.equal(inlineMod.syncMobileHeaderHeightVar(), 54);
});

test('Mode 1 In-Place List Detail opens, preserves scroll, handles bento/map CTA/Escape/close with 0 map camera calls', () => {
    const docListeners = new Map();
    const docEl = new StubNode('HTML', { dataset: { platform: 'desktop' } });
    globalThis.document = {
        documentElement: docEl,
        addEventListener(type, fn, opts) {
            if (!docListeners.has(type)) docListeners.set(type, new Set());
            docListeners.get(type).add(fn);
            if (opts?.signal) opts.signal.addEventListener('abort', () => docListeners.get(type)?.delete(fn), { once: true });
        },
        createElement: () => ({ content: { childNodes: [] }, set innerHTML(_v) {} })
    };
    const fireDocKey = key => {
        let prevented = false;
        for (const fn of Array.from(docListeners.get('keydown') || [])) fn({ key, preventDefault() { prevented = true; } });
        return prevented;
    };
    globalThis.window = { innerWidth: 1280 };
    installDomCtors();

    const mapMutations = [];
    const mapSpy = {
        panToCoords: (...a) => mapMutations.push(['panToCoords', a]),
        setView: (...a) => mapMutations.push(['setView', a]),
        focusPlace: (...a) => mapMutations.push(['focusPlace', a]),
        focusHotel: (...a) => mapMutations.push(['focusHotel', a]),
        invalidateSize: (...a) => mapMutations.push(['invalidateSize', a]),
        computeFitBounds: (...a) => mapMutations.push(['computeFitBounds', a])
    };

    const closeBtn = new StubNode('BUTTON', { id: 'btn-inline-detail-close' });
    const galleryCalls = { selected: -1, failed: -1 };
    const galleryEl = { selectSlide: idx => { galleryCalls.selected = idx; }, markSlideFailed: idx => { galleryCalls.failed = idx; } };
    const bentoWrap = new StubNode('DIV', { className: 'tp-drawer-bento is-count-3' });
    const bentoGrid = new StubNode('DIV', { className: 'tp-drawer-bento-grid is-tiles-2' });
    const tile1 = new StubNode('BUTTON', { dataset: { drawerBentoIdx: '1' } });
    const tile2 = new StubNode('BUTTON', { dataset: { drawerBentoIdx: '2' } });
    let gridTiles = [tile1, tile2];
    tile1._onRemove = () => { gridTiles = gridTiles.filter(t => t !== tile1); };
    tile2._onRemove = () => { gridTiles = gridTiles.filter(t => t !== tile2); };
    bentoGrid.querySelectorAll = () => gridTiles;
    bentoGrid.querySelector = sel => (sel.includes('"1"') ? tile1 : (sel.includes('"2"') ? tile2 : null));
    const img1 = new StubNode('IMG', { closest: { '.tp-drawer-bento-tile': tile1, '.tp-drawer-bento': bentoWrap, '.tp-drawer-bento-grid': bentoGrid } });
    const img2 = new StubNode('IMG', { closest: { '.tp-drawer-bento-tile': tile2, '.tp-drawer-bento': bentoWrap, '.tp-drawer-bento-grid': bentoGrid } });
    const imgBad = new StubNode('IMG');

    const makeSurfaceDom = colClass => {
        const listWrap = new StubNode('DIV', { className: 'tp-list-items-wrap' });
        const detailHost = new StubNode('DIV', {
            className: 'tp-inline-detail-host', hidden: true,
            q: { '#btn-inline-detail-close': closeBtn, 'trip-media-gallery': galleryEl, '.tp-drawer-bento': bentoWrap, '.tp-drawer-bento-grid': bentoGrid },
            qa: { '.tp-drawer-bento-tile img': [img1, img2, imgBad], '[data-drawer-bento-idx]': [tile1, tile2] }
        });
        const listCol = new StubNode('DIV', { className: colClass, scrollTop: 315, q: { '.tp-list-items-wrap': listWrap, '.tp-inline-detail-host': detailHost } });
        const pane = new StubNode('DIV', { q: { [`.${colClass.split(' ').join('.')}`]: listCol } });
        return { pane, listCol, listWrap, detailHost };
    };

    const daysDom = makeSurfaceDom('tp-tl-scroll-col');
    const hotelsDom = makeSurfaceDom('tp-hotels-list-col tp-split-list-col');
    const playDom = makeSurfaceDom('tp-split-list-col');
    const view = {
        _plan: makeSamplePlan(), _routes: [], _priceMode: 'group',
        _inlineDetailTarget: null, _inlineDetailAbort: null, _savedListScrollTop: {},
        querySelector: sel => {
            if (sel.includes('"days"')) return daysDom.pane;
            if (sel.includes('"hotels"')) return hotelsDom.pane;
            if (sel.includes('"play"')) return playDom.pane;
            if (sel === '#el-timeline-map' || sel === '#el-hotel-map' || sel === '#el-trip-map') return mapSpy;
            return null;
        }
    };

    assert.equal(inlineMod.openInPlaceListDetail({ ...view, _plan: null }, { kind: 'place', id: 'p-1', surface: 'play' }), false);
    assert.equal(inlineMod.openInPlaceListDetail(view, null), false);
    assert.equal(inlineMod.openInPlaceListDetail({ ...view, querySelector: () => null }, { kind: 'place', id: 'p-1', surface: 'play' }), false);
    const brokenCol = new StubNode('DIV');
    assert.equal(inlineMod.openInPlaceListDetail({ ...view, querySelector: () => ({ querySelector: () => brokenCol }) }, { kind: 'place', id: 'p-1', surface: 'play' }), false);
    assert.equal(inlineMod.openInPlaceListDetail(view, { kind: 'place', id: 'missing-id', surface: 'play' }), false);

    // Open on #timeline ('days') -> 0 map mutations, preserves scrollTop
    const anchor = new StubNode('DIV', { closest: { '.tp-keep-alive-pane': daysDom.pane } });
    assert.equal(inlineMod.openInPlaceListDetail(view, { kind: 'timeline-block', dayNum: 1, blockIdx: 0, surface: 'days' }, anchor), true);
    assert.equal(daysDom.listWrap.hidden, true);
    assert.equal(daysDom.detailHost.hidden, false);
    assert.equal(daysDom.listCol.scrollTop, 0);
    assert.equal(view._savedListScrollTop.days, 315);
    assert.equal(closeBtn.focused, true);
    assert.equal(mapMutations.length, 0);

    daysDom.listCol.scrollTop = 90;
    assert.equal(inlineMod.openInPlaceListDetail(view, { kind: 'timeline-block', dayNum: 1, blockIdx: 0, surface: 'days' }), true);
    assert.equal(view._savedListScrollTop.days, 315);

    daysDom.detailHost.fire('tp:gallery-index', { detail: 1 });
    daysDom.detailHost.fire('tp:gallery-index', {});
    assert.equal(tile1.getAttribute('aria-pressed'), 'false');
    tile2.dataset.drawerBentoIdx = '';
    daysDom.detailHost.fire('tp:gallery-index', { detail: 1 });
    daysDom.detailHost.fire('click', { target: new StubNode('SPAN', { closest: { '[data-drawer-bento-idx]': tile2 } }) });
    tile2.dataset.drawerBentoIdx = '2';
    daysDom.detailHost.fire('click', { target: new StubNode('SPAN', { closest: { '[data-drawer-bento-idx]': tile2 } }) });
    assert.equal(galleryCalls.selected, 2);
    daysDom.detailHost.fire('click', { target: null });
    daysDom.detailHost.fire('click', { target: new StubNode('DIV') });

    const mapCta = new StubNode('BUTTON', { dataset: { drawerViewMap: 'p-1' } });
    daysDom.detailHost.fire('click', { target: new StubNode('SPAN', { closest: { '[data-drawer-view-map]': mapCta } }) });
    assert.deepEqual(daysDom.detailHost.dispatched.at(-1).detail, { locateId: 'p-1', surface: 'days' });
    daysDom.detailHost.fire('click', { target: new StubNode('SPAN', { closest: { '[data-drawer-view-map]': new StubNode('BUTTON') } }) });

    imgBad.fire('error');
    img1.fire('error');
    assert.equal(galleryCalls.failed, 1);
    assert.equal(bentoWrap.className, 'tp-drawer-bento is-count-2');
    daysDom.detailHost.fire('tp:gallery-slide-failed', { detail: { failedIdx: 0, activeIdx: 2, validCount: 1 } });
    assert.equal(bentoWrap.className, 'tp-drawer-bento is-single is-count-1');
    gridTiles = [tile1, tile2];
    daysDom.detailHost.fire('tp:gallery-slide-failed', { detail: { failedIdx: 1, activeIdx: 0, validCount: 2 } });
    daysDom.detailHost.fire('tp:gallery-slide-failed', {});
    daysDom.detailHost._q['.tp-drawer-bento'] = null;
    daysDom.detailHost.fire('tp:gallery-slide-failed', { detail: { failedIdx: 1 } });
    daysDom.detailHost._q['.tp-drawer-bento'] = bentoWrap;

    assert.equal(fireDocKey('Enter'), false);
    assert.equal(fireDocKey('Escape'), true);
    assert.equal(view._inlineDetailTarget, null);
    assert.equal(daysDom.listWrap.hidden, false);
    assert.equal(daysDom.detailHost.hidden, true);
    assert.equal(daysDom.listCol.scrollTop, 315);
    assert.equal(mapMutations.length, 0);

    hotelsDom.listCol.scrollTop = 480;
    assert.equal(inlineMod.openInPlaceListDetail(view, { kind: 'hotel', id: 'ht-1', surface: 'hotels' }), true);
    closeBtn.fire('click');
    assert.equal(hotelsDom.listCol.scrollTop, 480);
    assert.equal(mapMutations.length, 0);

    inlineMod.closeInPlaceListDetail(view);
    inlineMod.closeInPlaceListDetail({ ...view, querySelector: () => null }, 'play');
    inlineMod.closeInPlaceListDetail({ ...view, querySelector: sel => (sel === '.tp-split-list-col' ? brokenCol : null) }, 'play');
    delete view._savedListScrollTop.play;
    inlineMod.closeInPlaceListDetail(view, 'play');
    assert.equal(playDom.listCol.scrollTop, 0);

    inlineMod.syncInPlaceListDetailOnPaneMount(view, 'play', playDom.pane);
    view._inlineDetailTarget = { kind: 'place', id: 'p-1', surface: 'play' };
    inlineMod.syncInPlaceListDetailOnPaneMount(view, 'food', playDom.pane);
    docEl.dataset.platform = 'mobile';
    inlineMod.syncInPlaceListDetailOnPaneMount(view, 'play', playDom.pane);
    assert.equal(view._inlineDetailTarget, null);

    docEl.dataset.platform = 'desktop';
    view._inlineDetailTarget = { kind: 'place', id: 'missing', surface: 'play' };
    const emptyPane = new StubNode('DIV'); emptyPane._closest['.tp-keep-alive-pane'] = emptyPane;
    inlineMod.syncInPlaceListDetailOnPaneMount(view, 'play', emptyPane);
    const brokenPane = new StubNode('DIV', { q: { '.tp-split-list-col': brokenCol } }); brokenPane._closest['.tp-keep-alive-pane'] = brokenPane;
    inlineMod.syncInPlaceListDetailOnPaneMount(view, 'play', brokenPane);
    const partialCol = new StubNode('DIV', { q: { '.tp-list-items-wrap': new StubNode('DIV') } });
    const partialPane = new StubNode('DIV', { q: { '.tp-split-list-col': partialCol } }); partialPane._closest['.tp-keep-alive-pane'] = partialPane;
    inlineMod.syncInPlaceListDetailOnPaneMount(view, 'play', partialPane);
    inlineMod.syncInPlaceListDetailOnPaneMount({ ...view, _plan: null }, 'play', playDom.pane);
    inlineMod.syncInPlaceListDetailOnPaneMount(view, 'play', playDom.pane);
    assert.equal(view._inlineDetailTarget, null);

    view._plan.hotels[0].imageUrl = ''; view._plan.hotels[0].images = [];
    view._inlineDetailTarget = { kind: 'hotel', id: 'ht-1', surface: 'hotels' };
    inlineMod.syncInPlaceListDetailOnPaneMount(view, 'hotels', hotelsDom.pane);
    assert.equal(hotelsDom.listWrap.hidden, true);
    assert.equal(hotelsDom.detailHost.hidden, false);
    assert.equal(mapMutations.length, 0);
});
