'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const origWin = global.window;
const origNav = global.navigator;
const origDoc = global.document;
const origLoc = global.location;
const origElement = global.Element;
const origFetch = global.fetch;

let offlineUi;
let mapRenderer;
let schematicMod;
let i18nMod;

test.before(async () => {
    offlineUi = await loadTsModule(path.join(ROOT, 'src/features/map/ui/map-offline-ui.helper.ts'));
    mapRenderer = await loadTsModule(path.join(ROOT, 'src/features/map/ui/trip-map.renderer.ts'));
    schematicMod = await loadTsModule(path.join(ROOT, 'src/features/map/ui/offline-schematic.renderer.ts'));
    i18nMod = await loadTsModule(path.join(ROOT, 'src/core/i18n/index.ts'));
});

test.afterEach(() => {
    global.window = origWin;
    global.document = origDoc;
    global.location = origLoc;
    global.Element = origElement;
    global.fetch = origFetch;
    if (origNav === undefined) delete global.navigator;
    else Object.defineProperty(global, 'navigator', { value: origNav, configurable: true, writable: true });
    i18nMod.setLanguage('vi');
});

test('map-offline-ui.helper covers listeners, toolbar states, reminder/empty states, tile markup, hydration, and precache', async () => {
    // attachMapOfflineListeners with and without window
    global.window = undefined;
    let calls = 0;
    const detachNoWin = offlineUi.attachMapOfflineListeners(() => { calls++; });
    i18nMod.setLanguage('en');
    assert.equal(calls, 1);
    detachNoWin();

    const winHandlers = new Map();
    global.window = {
        addEventListener: (ev, fn) => winHandlers.set(ev, fn),
        removeEventListener: ev => winHandlers.delete(ev),
        dispatchEvent: () => true
    };
    const detachWin = offlineUi.attachMapOfflineListeners(() => { calls++; });
    assert.ok(winHandlers.has('online') && winHandlers.has('tp:map-tiles-updated'));
    detachWin();
    assert.equal(winHandlers.size, 0);

    // inspectAreaCacheState empty + non-empty
    const st = offlineUi.createInitialOfflineUiState();
    assert.equal(await offlineUi.inspectAreaCacheState([], st, 'vi'), true);
    assert.equal(await offlineUi.inspectAreaCacheState([], st, 'vi'), false);

    // renderOfflineMapToolbar: downloading, cached (same zoom & range, online & offline), uncached online & offline
    assert.ok(offlineUi.renderOfflineMapToolbar({ ...st, isDownloading: true, percent: 50, completed: 5, total: 10, savedBytes: 2048 }, false, true).includes('tp-map-dl-pill'));
    assert.ok(offlineUi.renderOfflineMapToolbar({ ...st, cachedRange: { minZoom: 13, maxZoom: 13, count: 4, totalBytes: 4096 } }, true, false).includes('z13'));
    assert.ok(offlineUi.renderOfflineMapToolbar({ ...st, cachedRange: { minZoom: 12, maxZoom: 14, count: 9, totalBytes: 8192 } }, false, true).includes('btn-map-offline-dl'));
    assert.equal(offlineUi.renderOfflineMapToolbar(st, true, false), '');
    assert.ok(offlineUi.renderOfflineMapToolbar(st, false, true, 12).includes('~12'));

    // renderOfflineReminderBar & renderOfflineEmptyState: downloading / online / offline
    assert.ok(offlineUi.renderOfflineReminderBar({ ...st, isDownloading: true, percent: 10, completed: 0, total: 0, savedBytes: 0 }, true).includes('tp-map-dl-pill'));
    assert.ok(offlineUi.renderOfflineReminderBar(st, true).includes('btn-map-offline-dl'));
    assert.ok(offlineUi.renderOfflineReminderBar(st, false).includes('tp-map-offline-hint'));
    assert.ok(offlineUi.renderOfflineEmptyState({ ...st, isDownloading: true, percent: 25, completed: 1, total: 4, savedBytes: 1024 }, true).includes('tp-map-dl-pill'));
    assert.ok(offlineUi.renderOfflineEmptyState(st, true).includes('btn-map-offline-dl'));
    assert.ok(offlineUi.renderOfflineEmptyState(st, false).includes('tp-map-offline-hint'));

    // buildTileLayerMarkup: localhost proxy & offline mode
    global.location = { hostname: 'localhost' };
    const tileHtml = offlineUi.buildTileLayerMarkup({ x: 1000, y: 1000 }, 3, 256, 256, false, 256, 'vi');
    assert.ok(tileHtml.includes('data-tile-src='));
    const offTileHtml = offlineUi.buildTileLayerMarkup({ x: 1000, y: 1000 }, 3, 256, 256, true, 256, 'en');
    assert.ok(!offTileHtml.includes('data-tile-src='));

    // hydrateMapTileImages: empty, invalid z, already-loaded skip, offline fallback hide, online load & error fallback
    global.fetch = async () => { throw new Error('offline-tile-test'); };
    await offlineUi.hydrateMapTileImages({ querySelectorAll: () => [] }, false, () => true, 'vi');
    const mkTileImg = (ds, opts = {}) => {
        const listeners = new Map();
        return {
            dataset: { ...ds }, hidden: Boolean(opts.hidden), complete: Boolean(opts.complete), naturalWidth: opts.naturalWidth || 0,
            src: opts.src || '', getAttribute: k => (k === 'src' ? (opts.src || null) : null),
            addEventListener: (t, fn) => listeners.set(t, fn),
            fire: t => listeners.get(t)?.()
        };
    };
    const badTile = mkTileImg({ tileZ: 'NaN', tileX: '1', tileY: '1' });
    const loadedTile = mkTileImg({ tileZ: '13', tileX: '1', tileY: '1', tileLoadedLang: 'vi' }, { src: 'blob:1', complete: true, naturalWidth: 256 });
    const liveTile = mkTileImg({ tileZ: '13', tileX: '2', tileY: '3', tileSrc: 'https://t.test/a.png', tileFallback: 'https://t.test/fb.png' }, { hidden: true });
    await offlineUi.hydrateMapTileImages({ querySelectorAll: () => [badTile, loadedTile, liveTile] }, false, () => true, 'vi');
    assert.equal(liveTile.src, 'https://t.test/a.png');
    liveTile.fire('error');
    assert.equal(liveTile.src, 'https://t.test/fb.png');
    liveTile.fire('error'); // fallback tried -> overzoom fails -> hidden
    liveTile.fire('load');
    const offImg = mkTileImg({ tileZ: '13', tileX: '9', tileY: '9' });
    await offlineUi.hydrateMapTileImages({ querySelectorAll: () => [offImg] }, true, () => true, 'vi');
    assert.equal(offImg.hidden, true);

    // startAreaPrecache empty points & aborted precache & clearAreaPrecache
    global.document = { getElementById: () => null };
    await offlineUi.startAreaPrecache([], st, new AbortController(), () => {}, () => {});
    const ac = new AbortController(); ac.abort();
    await offlineUi.startAreaPrecache([{ lat: 16.06, lng: 108.22 }], st, ac, () => {}, () => {}, 't1', ['https://img.test/a.jpg']);
    await offlineUi.clearAreaPrecache([{ lat: 16.06, lng: 108.22 }], st, () => {}, 't1');
    assert.equal(st.cachedRange, null);
});

test('trip-map.renderer and offline-schematic.renderer cover all categories, popups, reviews, and schematic states', () => {
    for (const cat of ['airport', 'station', 'hotel', 'food', 'play']) {
        assert.ok(mapRenderer.categoryIconSvg(cat).includes('<svg'));
    }
    assert.ok(mapRenderer.renderCopyAddressButton('123 Le Loi, Da Nang').includes('data-copy-addr'));
    assert.ok(mapRenderer.renderDirectionsGroup({ name: 'Beach', destination: 'Da Nang', variant: 'popup' }).includes('trip-place-actions'));
    assert.ok(mapRenderer.renderDirectionsGroup({ name: 'Beach', destination: 'Da Nang', variant: 'inline-link' }).includes('trip-place-actions'));
    assert.ok(mapRenderer.renderDirectionsGroup({ name: 'Beach', destination: 'Da Nang' }).includes('trip-place-actions'));

    // copyAddressWithFeedback empty & non-empty + closeOpenDirectionMenus
    mapRenderer.copyAddressWithFeedback({ dataset: { copyAddr: '' } });
    mapRenderer.copyAddressWithFeedback({ dataset: { copyAddr: 'Addr' }, classList: { add() {}, remove() {} }, getAttribute: () => '', setAttribute() {}, querySelector: () => null });
    class FakeEl {}
    global.Element = FakeEl;
    const insideEl = new FakeEl();
    const d1 = { removed: false, contains: el => el === insideEl, removeAttribute() { this.removed = true; } };
    const d2 = { removed: false, contains: () => false, removeAttribute() { this.removed = true; } };
    mapRenderer.closeOpenDirectionMenus({ querySelectorAll: () => [d1, d2] }, insideEl);
    assert.equal(d1.removed, false);
    assert.equal(d2.removed, true);

    // renderTripMapPopup: with reviews & sourceLink, without reviews (play -> Klook link), offline blob filter
    const placeRich = {
        id: 'p1', name: 'Mì Quảng', category: 'food', area: 'Hải Châu', address: '19 Tran Binh Trong',
        lat: 16.06, lng: 108.22, priceVnd: 75000, priceNote: '75k', highlight: 'Ngon', openHours: '00:00-23:59',
        rating: 4.8, reviewCount: 120, reviews: [{ author: 'An', text: 'Great!' }],
        signatureItems: ['Mì Quảng'], images: ['https://img.test/1.jpg', 'blob:http://localhost/1'],
        sourceLink: 'https://maps.google.com/?q=1', verifiedSource: 'NB', selected: true
    };
    const pop1 = mapRenderer.renderTripMapPopup(placeRich, 'Da Nang', false, 0);
    assert.ok(pop1.includes('tp-popup-reviews') && pop1.includes('tp-source-link-btn') && pop1.includes('tp-sig-row'));
    const pop2 = mapRenderer.renderTripMapPopup({ ...placeRich, category: 'play', openHours: '', reviews: [], signatureItems: [], images: [], sourceLink: '' }, '', true, 0);
    assert.ok(pop2.includes('tp-popup-reviews-empty') && pop2.includes('Klook'));

    // offline-schematic.renderer: empty places, multi-stop routes, activeDay filter, focused place
    assert.ok(schematicMod.renderOfflineRouteSchematic({ routes: [], places: [], activeDay: 0, width: 600, height: 400, destinationCity: 'Da Nang', focusedPlace: null }).includes('<svg'));
    const pA = { id: 'a', name: 'A', category: 'hotel', area: 'DN', address: 'A', lat: 16.05, lng: 108.20, priceVnd: 0, priceNote: '', highlight: '', selected: true, day: 1, days: [1] };
    const pB = { id: 'b', name: 'B', category: 'food', area: 'DN', address: 'B', lat: 16.08, lng: 108.25, priceVnd: 0, priceNote: '', highlight: '', selected: true, day: 1, days: [1] };
    const sch = schematicMod.renderOfflineRouteSchematic({
        routes: [{ day: 1, stops: [pA, pB], legs: [{ fromId: 'a', toId: 'b', distanceKm: 3.2, travelMin: 12 }], totalDistanceKm: 3.2, totalDurationMin: 12 }],
        places: [pA, pB], activeDay: 1, width: 600, height: 400, destinationCity: 'Da Nang', focusedPlace: pB
    });
    assert.ok(sch.includes('data-pin-id="b"') && sch.includes('is-focused'));
});
