const { describe, it, before, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const load = rel => loadTsModule(path.join(ROOT, rel));

let cloudCfg;
let cloudDb;
let nbHydrate;
let mediaGallery;
let imgProviders;
let offlinePkg;
let progLoader;
let placeImg;
let recMerge;
let biDyn;
let biMap;
let biStore;
let uxSvc;
let setLanguage;

const origFetch = globalThis.fetch;
const origDoc = globalThis.document;
const origWin = globalThis.window;
const origNav = globalThis.navigator;
const origLs = globalThis.localStorage;
const origCaches = globalThis.caches;
const origUrl = globalThis.URL;
const origIdb = globalThis.indexedDB;
const origHtmlImg = globalThis.HTMLImageElement;
const origMutObs = globalThis.MutationObserver;

before(async () => {
    await load('src/core/i18n/index.ts');
    delete globalThis.__TP_CLOUD_SYNC_KEY__;
    cloudCfg = await load('src/services/cloud-db-config.helper.ts');
    cloudDb = await load('src/services/cloud-db.service.ts');
    nbHydrate = await load('src/features/notebook-bridge/infrastructure/notebook-hydration.service.ts');
    mediaGallery = await load('src/common/ui/trip-media-gallery.ts');
    imgProviders = await load('src/services/place-image-providers.helper.ts');
    offlinePkg = await load('src/services/offline-package.service.ts');
    progLoader = await load('src/common/ui/image-progressive-loader.ts');
    placeImg = await load('src/services/place-image.helper.ts');
    recMerge = await load('src/services/place-reconcile.merge.helper.ts');
    biDyn = await load('src/services/bilingual-dynamic.generator.ts');
    biMap = await load('src/services/bilingual-record-mappers.helper.ts');
    biStore = await load('src/services/bilingual-store.service.ts');
    uxSvc = await load('src/services/ux.service.ts');
    ({ setLanguage } = await load('src/core/i18n/index.ts'));
});

afterEach(() => {
    globalThis.fetch = origFetch;
    globalThis.document = origDoc;
    globalThis.window = origWin;
    Object.defineProperty(globalThis, 'navigator', { value: origNav, configurable: true, writable: true });
    globalThis.localStorage = origLs;
    globalThis.caches = origCaches;
    globalThis.URL = origUrl;
    globalThis.indexedDB = origIdb;
    globalThis.HTMLImageElement = origHtmlImg;
    globalThis.MutationObserver = origMutObs;
    setLanguage('vi');
});

describe('Batch 8a: notebook hydration, media gallery, image providers, cloud & offline services', () => {
    it('covers notebook-hydration abort/offline/geo/image & place-image-providers edge branches', async () => {
        // notebook-hydration: pre-aborted signal, offline mode, geocode success + resolvePlaceRealImage success + abort mid-flight
        const basePlan = {
            id: 'p1', request: { origin: 'Hà Nội', destination: 'Đà Nẵng', departDate: '2026-06-01', returnDate: '2026-06-03', days: 3, adults: 2, children: 0 },
            flights: [], hotels: [], places: [], itinerary: []
        };
        const mkBundle = () => ({
            flights: [], returnFlights: [], trains: [], returnTrains: [], sources: [],
            hotels: [{ id: 'h1', name: { vi: 'KS A', en: 'Hotel A' }, area: { vi: 'A', en: 'A' }, address: { vi: 'B', en: 'B' }, description: { vi: 'D', en: 'D' }, amenities: { vi: [], en: [] }, stars: '4★', rating: 8.5, estimatedNightlyVnd: 1000000, hasValidCoords: false, hasValidImage: false }],
            foods: [{ id: 'f1', category: 'food', name: { vi: 'Cầu Rồng Food', en: 'Dragon Bridge Food' }, area: { vi: 'A', en: 'A' }, address: { vi: 'B', en: 'B' }, description: { vi: '', en: '' }, signatureItems: { vi: [], en: [] }, priceVnd: 50000, openingHours: '08:00-20:00', durationMin: 60, recommendedPeriod: 'lunch', hasValidCoords: false, hasValidImage: false }],
            activities: []
        });
        const ac1 = new AbortController(); ac1.abort();
        const rAbort = await nbHydrate.hydrateNotebookImport(basePlan, mkBundle(), { mode: 'merge', lang: 'vi', signal: ac1.signal }, { fallbackCenter: { lat: 16.05, lng: 108.22 } });
        assert.equal(rAbort.summary.hydratedCoordsCount, 0);

        Object.defineProperty(globalThis, 'navigator', { value: { onLine: false }, configurable: true, writable: true });
        const rOff = await nbHydrate.hydrateNotebookImport(basePlan, mkBundle(), { mode: 'fill_missing', lang: 'vi' }, { fallbackCenter: { lat: 16.05, lng: 108.22 } });
        assert.equal(rOff.summary.hydratedImageCount, 0);

        Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true, writable: true });
        const ac2 = new AbortController();
        globalThis.fetch = async url => {
            if (String(url).includes('commons.wikimedia.org')) {
                return { ok: true, json: async () => ({ query: { pages: { '1': { title: 'File:Dragon_Bridge_Food.jpg', imageinfo: [{ url: 'https://upload.wikimedia.org/Dragon_Bridge_Food.jpg' }] } } } }) };
            }
            return { ok: true, json: async () => ({ search: [] }) };
        };
        const rOk = await nbHydrate.hydrateNotebookImport(basePlan, mkBundle(), { mode: 'fill_missing', lang: 'en', signal: ac2.signal }, {
            fallbackCenter: { lat: 16.05, lng: 108.22 },
            geocodeFn: async () => ({ lat: 16.06, lng: 108.23 }),
            resolveHotelImageFn: async () => ['https://img.test/hotel-a.jpg']
        });
        assert.ok(rOk.summary.hydratedCoordsCount >= 1);

        // Abort right after geocode resolves to hit L130
        const ac3 = new AbortController();
        await nbHydrate.hydrateNotebookImport(basePlan, mkBundle(), { mode: 'fill_missing', lang: 'vi', signal: ac3.signal }, {
            fallbackCenter: { lat: 16.05, lng: 108.22 },
            geocodeFn: async () => { ac3.abort(); return { lat: 16.06, lng: 108.23 }; }
        });

        // place-image-providers: info.url fallback (L50), empty query (L154), empty label/desc & multi-word token (L163/166), empty pages (L242), Mapillary empty data & thumb_256_url (L271/272)
        assert.deepEqual(await imgProviders.searchWikidataEntityImages('', { name: 'Cầu Rồng' }, async () => ({ ok: true, json: async () => ({}) })), []);
        const wdUrls = await imgProviders.searchWikidataEntityImages('Cau Rong', { name: 'Cầu Rồng', category: 'play' }, async u => {
            if (String(u).includes('wbsearchentities')) return { ok: true, json: async () => ({ search: [{ id: 'Q99', label: '', description: '' }, { id: 'Q100', label: 'Dragon Bridge', description: 'bridge' }] }) };
            if (String(u).includes('wbgetclaims')) return { ok: true, json: async () => ({ claims: { P18: [{ mainsnak: { datavalue: { value: 'Dragon_Bridge_Da_Nang.jpg' } } }] } }) };
            return { ok: true, json: async () => ({ query: { pages: { '1': { title: 'File:Dragon_Bridge_Da_Nang.jpg', imageinfo: [{ url: 'https://upload.wikimedia.org/Dragon_Bridge_Da_Nang.jpg' }] } } } }) };
        });
        assert.equal(wdUrls.length >= 1, true);
        assert.deepEqual(await imgProviders.fetchWikipediaPageImage({ lang: 'en', titleOrQuery: 'Da Nang', isExactTitle: true, doFetch: async () => ({ ok: true, json: async () => ({ query: {} }) }) }), []);
        assert.deepEqual(await imgProviders.fetchMapillaryStreetPhoto(16.05, 108.22, 'tok', async () => ({ ok: true, json: async () => ({}) })), []);
        const mp256 = await imgProviders.fetchMapillaryStreetPhoto(16.05, 108.22, 'tok', async () => ({ ok: true, json: async () => ({ data: [{ thumb_256_url: 'https://mp.test/256.jpg' }, {}] }) }));
        assert.deepEqual(mp256, ['https://mp.test/256.jpg']);
    });

    it('covers trip-media-gallery & image-progressive-loader edge branches', () => {
        // trip-media-gallery: no-photo-label empty, active-index empty, _abort=null signal fallback, load/error listeners, fallback state, empty mgThumbIdx
        const el = Object.create(mediaGallery.TripMediaGalleryElement.prototype);
        const mkImg = () => {
            const ls = {};
            return {
                src: '', complete: false, naturalWidth: 0, hidden: false, dataset: {},
                classList: { add() {}, remove() {}, toggle() {} },
                getAttribute: () => null, setAttribute() {},
                addEventListener(ev, fn) { (ls[ev] = ls[ev] || []).push(fn); },
                fire(ev) { (ls[ev] || []).forEach(fn => fn()); }
            };
        };
        const mainImg = mkImg();
        const thumbImg = mkImg();
        const fbSpan = { textContent: '' };
        el.attrs = { 'images-json': JSON.stringify(['https://img.test/g1.jpg', 'https://img.test/g2.jpg']), topic: 'hotel' };
        el.getAttribute = k => el.attrs[k] ?? null;
        el.setAttribute = (k, v) => { el.attrs[k] = String(v); };
        el.removeAttribute = k => { delete el.attrs[k]; };
        el.isConnected = true;
        el._boundSlidesAbort = null;
        el._slides = [];
        el._state = 'loading';
        el._activeIdx = 0;
        el.querySelector = s => s === '[data-mg-main]' ? mainImg : (s === '[data-mg-thumb-img="0"]' ? thumbImg : (s === '.tp-mg-fallback-text' ? fbSpan : null));
        el.querySelectorAll = () => [];
        el.classList = { toggle() {}, add() {}, remove() {} };
        el.attributeChangedCallback('no-photo-label', 'old', null);
        assert.equal(fbSpan.textContent, '');
        const origAC = globalThis.AbortController;
        globalThis.AbortController = undefined;
        try {
            el.initializeSlides();
        } finally {
            globalThis.AbortController = origAC;
        }
        mainImg.naturalWidth = 800; mainImg.fire('load');
        mainImg.fire('error');
        thumbImg.naturalWidth = 400; thumbImg.fire('load');
        thumbImg.fire('error');
        el.clearAllTimers();
        el._state = 'fallback';
        el.syncVisualState();
        // Empty mgThumbIdx inside syncVisualState
        const fakeBtn = { dataset: {}, hidden: false, classList: { toggle() {} }, setAttribute() {} };
        el._state = 'ready';
        el._slides = [{ rawUrl: 'https://img.test/g1.jpg', optimizedUrl: 'https://img.test/g1.jpg', status: 'loaded', timer: null }];
        el.querySelectorAll = s => s === '[data-mg-thumb-idx]' ? [fakeBtn] : [];
        el.syncVisualState();
        assert.equal(fakeBtn.hidden, false);

        // image-progressive-loader: empty src, FAILED_IMAGE_URLS hit on rawSrc & origSrc, skip progressive image
        class FakeImg {}
        const mkProgImg = (attrs = {}, skip = false) => {
            const a = { ...attrs };
            const classes = new Set(skip ? ['tp-map-tile'] : []);
            const img = Object.assign(new FakeImg(), {
                complete: false, naturalWidth: 0, dataset: { ...(a['data-orig-src'] ? { origSrc: a['data-orig-src'] } : {}) }, src: a.src || '',
                getAttribute: k => a[k] ?? null, hasAttribute: k => k in a, setAttribute: (k, v) => { a[k] = String(v); }, removeAttribute: k => { delete a[k]; },
                closest: () => null, addEventListener() {}, removeEventListener() {},
                classList: { add: c => classes.add(c), remove: c => classes.delete(c), contains: c => classes.has(c), toggle: (c, f) => f ? classes.add(c) : classes.delete(c) }
            });
            return img;
        };
        progLoader.markFailedImageUrl('https://fail.test/raw.jpg');
        progLoader.markFailedImageUrl('https://fail.test/orig.jpg');
        const imgEmpty = mkProgImg({ src: '' });
        const imgFailRaw = mkProgImg({ src: 'https://fail.test/raw.jpg' });
        const imgFailOrig = mkProgImg({ src: 'https://ok.test/1.jpg', 'data-orig-src': 'https://fail.test/orig.jpg' });
        const imgSkipped = mkProgImg({ src: 'https://ok.test/2.jpg' }, true);
        let moCb = null;
        globalThis.HTMLImageElement = FakeImg;
        globalThis.MutationObserver = class { constructor(cb) { moCb = cb; } observe() {} disconnect() {} };
        globalThis.document = { documentElement: {}, querySelectorAll: () => [imgEmpty, imgFailRaw, imgFailOrig, imgSkipped] };
        progLoader.initProgressiveImageLoader();
        if (moCb) moCb([{ type: 'attributes', target: imgSkipped }]);
        progLoader.reapplyImagePreferences({ querySelectorAll: s => s.includes('img') ? [imgEmpty, imgFailRaw, imgFailOrig, imgSkipped] : [] });
        assert.equal(imgFailRaw.dataset.progFailed, '1');
        assert.equal(imgFailOrig.dataset.progFailed, '1');
    });

    it('covers cloud-db, offline-package, place-image, reconcile-merge, bilingual & ux.service branches', async () => {
        // cloud-db-config: BUILD_CLOUD_SYNC_KEY undefined, extractTripsList missing arrays, saveCloudDbConfig prev manual url
        assert.deepEqual(cloudCfg.buildCloudHeaders('https://proxy.test/api'), {});
        const trips = cloudCfg.extractTripsList([{ id: 't1', headline: 'H', request: { destination: 'DN' }, itinerary: [] }]);
        assert.deepEqual(trips[0].flights, []);
        const ls = new Map();
        globalThis.localStorage = { getItem: k => ls.get(k) ?? null, setItem: (k, v) => ls.set(k, String(v)), removeItem: k => ls.delete(k) };
        cloudCfg.saveCloudDbConfig({ databaseUrl: 'https://custom.db/trips' });
        const saved = cloudCfg.saveCloudDbConfig({ lastSyncedAt: '2026-06-01T00:00:00Z' });
        assert.equal(saved.databaseUrl, 'https://custom.db/trips');

        // cloud-db.service: non-object error code & missing trips/tombstones in push
        globalThis.fetch = async () => { throw 'raw-net-error'; };
        const pushRes = await cloudDb.pushTripsToCloud(() => ({}), undefined, undefined, { isForce: true });
        assert.equal(pushRes, false);

        // offline-package: seed reverseBlobUrlMap via IDB blob, then test missing arrays & restore/resolve fallback || u
        globalThis.URL = { createObjectURL: () => 'blob:fake-seed', revokeObjectURL() {} };
        globalThis.indexedDB = {
            open() {
                const req = {};
                queueMicrotask(() => {
                    req.result = {
                        objectStoreNames: { contains: () => true }, createObjectStore: () => {},
                        transaction: () => ({ objectStore: () => ({ get: k => { const r = {}; queueMicrotask(() => { r.result = k === 'https://seed.test/a.jpg' ? { url: k, blob: new Blob(['x']) } : undefined; r.onsuccess?.(); }); return r; } }) })
                    };
                    req.onsuccess?.();
                });
                return req;
            }
        };
        await offlinePkg.hydratePlanFromOfflinePackage({ id: 'p0', hotels: [{ id: 'h0', imageUrl: 'https://seed.test/a.jpg', images: ['https://seed.test/a.jpg', ''] }], itinerary: [{ day: 1 }] });
        const stripped = offlinePkg.restoreCanonicalUrlsFromOfflineBlobs({ id: 'p1', hotels: [{ id: 'h1', images: [''] }], itinerary: [{ day: 1 }] });
        assert.deepEqual(stripped.hotels[0].images, ['']);
        assert.deepEqual(offlinePkg.restoreCanonicalUrlsFromOfflineBlobs({ id: 'p2' }).hotels, []);

        // place-image.helper: empty name, empty targets, aborted queue, contradicting existing + merge
        assert.equal(await placeImg.resolvePlaceRealImage({ name: '', destination: 'Đà Nẵng' }), null);
        const noTargets = await placeImg.enrichPlacesWithRealImages([], 'Đà Nẵng');
        assert.equal(noTargets.length, 0);
        const ac = new AbortController(); ac.abort();
        const aborted = await placeImg.enrichPlacesWithRealImages([{ id: 'p1', name: 'Bãi biển Mỹ Khê', category: 'play', images: ['', 'https://bad.test/pizza.jpg'] }], 'Đà Nẵng', {}, { signal: ac.signal });
        assert.equal(aborted.length, 1);
        globalThis.fetch = async u => String(u).includes('commons.wikimedia.org')
            ? { ok: true, json: async () => ({ query: { pages: { '1': { title: 'File:My_Khe_Beach.jpg', imageinfo: [{ thumburl: 'https://upload.wikimedia.org/My_Khe_Beach.jpg' }] } } } }) }
            : { ok: true, json: async () => ({ search: [] }) };
        const merged = await placeImg.enrichPlacesWithRealImages([{ id: 'p2', name: 'My Khe Beach', category: 'play', images: ['bad-local', 'https://keep.test/beach.jpg'] }], 'Đà Nẵng');
        assert.equal(merged.length, 1);

        // place-reconcile.merge: empty candidate, empty cur, cur===dest & longer candidate
        const baseRec = { id: 'h1', name: { vi: 'H', en: 'H' }, area: { vi: 'Đà Nẵng', en: 'Đà Nẵng' }, address: { vi: '', en: '' }, lat: 16, lng: 108, stars: '4★', rating: 8.5 };
        const m1 = recMerge.mergeHotelRecord(baseRec, { name: 'H', area: 'Sơn Trà, Đà Nẵng', address: '123 Beach St', lat: 16, lng: 108 }, 'Đà Nẵng', 'dn', '2026-06-01T00:00:00Z', 0);
        assert.equal(m1.area.vi, 'Sơn Trà, Đà Nẵng');
        const m2 = recMerge.mergeHotelRecord(baseRec, { name: 'H', area: '', address: '', lat: 16, lng: 108 }, 'Đà Nẵng', 'dn', '2026-06-01T00:00:00Z', 0);
        assert.equal(m2.area.vi, 'Đà Nẵng');

        // bilingual-dynamic (empty dest), bilingual-record-mappers (VI free), bilingual-store (non-array cache), ux.service (navigator undefined + double settle)
        assert.ok(biDyn.buildDynamicHotels('', 'dn', [], null, '2026-06-01T00:00:00Z').length > 0);
        const freeVi = biMap.mapAttractionRecordToPlace({ id: 'a', name: { vi: 'A', en: 'A' }, area: { vi: 'B', en: 'B' }, address: { vi: 'C', en: 'C' }, description: { vi: 'D', en: 'D' }, tags: { vi: [], en: [] }, priceVnd: 0 }, 'vi');
        assert.equal(freeVi.priceNote, 'Miễn phí');
        globalThis.indexedDB = undefined;
        ls.set('tp_bilingual_v1_test_hotels_x', '{"not":"arr"}');
        assert.deepEqual(await biStore.readCollectionRegion('hotels', 'x'), []);
        Object.defineProperty(globalThis, 'navigator', { value: undefined, configurable: true, writable: true });
        globalThis.window = { matchMedia: () => ({ matches: false }) };
        let resolveFin;
        globalThis.document = { startViewTransition: cb => { cb(); return { finished: new Promise(r => { resolveFin = r; }) }; } };
        const origST = globalThis.setTimeout;
        let safetyFn = null;
        globalThis.setTimeout = fn => { safetyFn = fn; return 1; };
        try {
            let ran = 0;
            uxSvc.runViewTransition(() => { ran++; });
            safetyFn?.();
            resolveFin?.();
            await Promise.resolve();
            assert.equal(ran, 1);
        } finally {
            globalThis.setTimeout = origST;
        }
    });
});
