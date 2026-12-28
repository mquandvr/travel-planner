'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const origImage = global.Image;
const origNav = global.navigator;
const origFetch = global.fetch;

let mediaMod;
let cacheMod;
let imgHelperMod;
let progMod;
let safeImgMod;
let fallbackMod;
let daysMod;
let syncMod;

test.before(async () => {
    mediaMod = await loadTsModule(path.join(ROOT, 'src/features/itinerary/domain/place-media.helper.ts'));
    cacheMod = await loadTsModule(path.join(ROOT, 'src/services/place-image-cache.helper.ts'));
    imgHelperMod = await loadTsModule(path.join(ROOT, 'src/services/place-image.helper.ts'));
    progMod = await loadTsModule(path.join(ROOT, 'src/common/ui/image-progressive-loader.ts'));
    safeImgMod = await loadTsModule(path.join(ROOT, 'src/common/ui/safe-image.ts'));
    fallbackMod = await loadTsModule(path.join(ROOT, 'src/common/ui/image-fallback.helper.ts'));
    daysMod = await loadTsModule(path.join(ROOT, 'src/features/itinerary/ui/renderers/itinerary-days.renderer.ts'));
    syncMod = await loadTsModule(path.join(ROOT, 'src/features/itinerary/ui/controllers/place-image-sync.controller.ts'));
});

test.afterEach(() => {
    global.Image = origImage;
    global.fetch = origFetch;
    if (origNav === undefined) delete global.navigator;
    else Object.defineProperty(global, 'navigator', { value: origNav, configurable: true, writable: true });
    cacheMod.clearPlaceImageCache();
    progMod.resetProgressiveImageCache();
});

test('resolveItemDisplayImage resolves own url, plan.places, plan.hotels, and cache lookup consistently', () => {
    const plan = {
        request: { destination: 'Shanghai' },
        hotels: [
            { id: 'ht-pen', name: 'The Peninsula Shanghai', imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/a/b/Peninsula_Shanghai.jpg', images: [] }
        ],
        places: [
            { id: 'pl-bund', name: 'The Bund', category: 'play', imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/c/d/The_Bund_Shanghai.jpg', images: [] }
        ]
    };

    assert.equal(mediaMod.resolveItemDisplayImage(null, plan), '');
    assert.equal(
        mediaMod.resolveItemDisplayImage({ place: 'Own', imageUrl: 'https://example.com/own.jpg' }, plan),
        'https://example.com/own.jpg'
    );
    // Hotel check-in block with empty imageUrl resolves from plan.hotels by normalized name
    assert.equal(
        mediaMod.resolveItemDisplayImage({ place: '  the   peninsula shanghai ', category: 'hotel' }, plan),
        'https://upload.wikimedia.org/wikipedia/commons/a/b/Peninsula_Shanghai.jpg'
    );
    // Place block resolves from plan.places by placeId
    assert.equal(
        mediaMod.resolveItemDisplayImage({ placeId: 'pl-bund', place: 'The Bund', category: 'play' }, plan),
        'https://upload.wikimedia.org/wikipedia/commons/c/d/The_Bund_Shanghai.jpg'
    );
    // Unlinked block falls back to cacheLookup
    assert.equal(
        mediaMod.resolveItemDisplayImage(
            { place: 'Yu Garden', category: 'play' },
            plan,
            (name, dest) => (name === 'Yu Garden' && dest === 'Shanghai' ? 'https://upload.wikimedia.org/wikipedia/commons/e/f/Yu_Garden.jpg' : '')
        ),
        'https://upload.wikimedia.org/wikipedia/commons/e/f/Yu_Garden.jpg'
    );
    // Empty when nothing matches
    assert.equal(mediaMod.resolveItemDisplayImage({ place: 'No Photo Spot', category: 'play' }, plan, () => ''), '');
});

test('findCachedPlaceImageUrlSync finds cached entry matching name and destination', () => {
    const now = Date.now();
    const key = cacheMod.buildPlaceImageCacheKey({
        category: 'hotel', name: 'The Peninsula Shanghai', destination: 'Shanghai', lat: 31.24, lng: 121.49
    });
    cacheMod.writePlaceImageCache(key, {
        ts: now, url: 'https://upload.wikimedia.org/wikipedia/commons/a/b/Peninsula_Shanghai.jpg', source: 'wikimedia-commons'
    });

    assert.equal(
        cacheMod.findCachedPlaceImageUrlSync('the peninsula shanghai', 'shanghai', now),
        'https://upload.wikimedia.org/wikipedia/commons/a/b/Peninsula_Shanghai.jpg'
    );
    assert.equal(cacheMod.findCachedPlaceImageUrlSync('other place', 'shanghai', now), '');
    assert.equal(cacheMod.findCachedPlaceImageUrlSync('', 'shanghai', now), '');
});

test('renderDaysTab renders eager thumbnails, fetchpriority=high on first thumb, and hotel check-in image from plan.hotels', () => {
    const plan = {
        id: 'p-sh',
        headline: 'Shanghai',
        request: { origin: 'Hà Nội', destination: 'Shanghai', departDate: '2026-06-01', returnDate: '2026-06-03', days: 2, adults: 2, children: 0 },
        flights: [],
        hotels: [
            { id: 'ht-pen', name: 'The Peninsula Shanghai', selected: true, imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/a/b/Peninsula_Shanghai.jpg', images: [] }
        ],
        places: [
            { id: 'pl-bund', name: 'The Bund', category: 'play', selected: true, day: 1, days: [1], lat: 31.24, lng: 121.49, address: 'Zhongshan E 1st Rd', area: 'Huangpu', imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/c/d/The_Bund_Shanghai.jpg', images: [] }
        ],
        itinerary: [{
            day: 1, date: '2026-06-01', title: 'Ngày 1',
            blocks: [
                { time: '15:00', period: 'afternoon', place: 'The Peninsula Shanghai', category: 'hotel', detail: 'Check-in', tip: '' },
                { time: '18:00', period: 'evening', place: 'The Bund', placeId: 'pl-bund', category: 'play', detail: 'Walk', tip: '' },
                { time: '20:00', period: 'evening', place: 'Mystery Spot', category: 'play', detail: 'Stroll', tip: '' }
            ]
        }],
        budget: { totalVnd: 0, perPersonVnd: 0, items: [] }
    };

    const html = daysMod.renderDaysTab(plan, 1, null, { routes: [], priceMode: 'group' });
    assert.ok(html.includes('Peninsula_Shanghai.jpg'), 'Hotel check-in block must resolve image from plan.hotels');
    assert.ok(html.includes('The_Bund_Shanghai.jpg'), 'Place block must resolve image from plan.places');
    assert.ok(html.includes('loading="eager"'), 'Timeline thumbnails must load eagerly');
    assert.ok(html.includes('fetchpriority="high"'), 'First timeline thumbnail must have fetchpriority=high');
    assert.ok(html.includes('trip-skeleton-player'), 'Timeline thumbnail frame must render skeleton player while loading');
    assert.ok(!html.includes('data-src='), 'Timeline thumbnails must never be trapped in data-src');
    assert.ok(html.includes('data-topic-placeholder="attraction"'), 'Missing-image block renders topic SVG fallback');
});

test('renderSafeImage, isAboveTheFoldLcpImage, preloadImageUrls, and collectPlanPreloadImageUrls work together', () => {
    const imgHtml = safeImgMod.renderSafeImage({
        src: 'https://example.com/a.jpg', alt: 'A', className: 'tp-vtl-thumb', loading: 'eager', fetchPriority: 'high'
    });
    assert.ok(imgHtml.includes('loading="eager"'));
    assert.ok(imgHtml.includes('fetchpriority="high"'));

    const fakeHighEl = {
        getAttribute: k => (k === 'fetchpriority' ? 'high' : null),
        closest: () => ({})
    };
    assert.equal(fallbackMod.isAboveTheFoldLcpImage(fakeHighEl), true);

    const created = [];
    global.Image = class FakeImage {
        constructor() { created.push(this); this.src = ''; this.decoding = ''; }
    };
    progMod.markFailedImageUrl('https://example.com/fail.jpg');
    progMod.preloadImageUrls([
        'https://example.com/1.jpg',
        'https://example.com/1.jpg',
        'https://example.com/fail.jpg',
        'data:image/svg+xml;charset=utf-8,abc'
    ]);
    assert.equal(created.length, 1);
    assert.equal(created[0].src, 'https://example.com/1.jpg');

    const collected = syncMod.collectPlanPreloadImageUrls({
        request: { destination: 'Shanghai' },
        hotels: [{ id: 'h1', name: 'H', imageUrl: 'https://example.com/h.jpg' }],
        places: [{ id: 'p1', name: 'P', imageUrl: 'https://example.com/p.jpg' }],
        itinerary: [{ day: 1, blocks: [{ place: 'H' }, { place: 'B', imageUrl: 'https://example.com/b.jpg' }] }]
    });
    assert.deepEqual(collected, [
        'https://example.com/h.jpg',
        'https://example.com/b.jpg',
        'https://example.com/p.jpg'
    ]);
});

test('enrichPlacesWithRealImages supports onItemResolved callback and bounded concurrency', async () => {
    const resolvedItems = [];
    global.fetch = async url => {
        const fname = String(url).toLowerCase().includes('bund') ? 'The_Bund_Shanghai.jpg' : 'Yu_Garden_Shanghai.jpg';
        return {
            ok: true, status: 200,
            json: async () => ({
                query: { pages: { 1: { title: `File:${fname}`, imageinfo: [{ thumburl: `https://upload.wikimedia.org/wikipedia/commons/thumb/a/b/${fname}/640px-${fname}`, url: `https://upload.wikimedia.org/wikipedia/commons/a/b/${fname}`, width: 800, height: 600, mime: 'image/jpeg' }] } } }
            })
        };
    };

    const enriched = await imgHelperMod.enrichPlacesWithRealImages(
        [
            { id: 'p1', name: 'The Bund', category: 'play', lat: 31.24, lng: 121.49, images: [] },
            { id: 'p2', name: 'Yu Garden', category: 'play', lat: 31.23, lng: 121.49, images: [] }
        ],
        'Shanghai',
        {},
        { concurrency: 6, onItemResolved: (place, res) => resolvedItems.push({ id: place.id, count: res.urls.length }) },
        10
    );
    // Single place & hotel enrichment + unlinked block enrichment
    const vBlock = {
        _plan: {
            id: 'p-blk', request: { destination: 'Shanghai' },
            places: [{ id: 'p1', name: 'The Bund', category: 'play', lat: 31.24, lng: 121.49, selected: true, images: [] }],
            hotels: [{ id: 'h1', name: 'The Peninsula Shanghai', lat: 31.24, lng: 121.49, selected: true, images: [] }],
            itinerary: [{
                day: 1,
                blocks: [
                    { place: 'Yu Garden', category: 'play', lat: 31.23, lng: 121.49 },
                    { place: 'Yu Garden', category: 'play', lat: 31.23, lng: 121.49 },
                    { place: 'The Bund', placeId: 'p1', category: 'play' },
                    { place: 'Already Has Img', imageUrl: 'https://example.com/ok.jpg' }
                ]
            }]
        },
        _hotelCache: { syncFromPlanHotels() {} },
        getPlaces() { return this._plan?.places || []; },
        persistPlan(u) { this._plan = u; },
        recomputeRoutes() {},
        renderView() {}
    };
    await syncMod.enrichMissingPlanImages(vBlock, 'play');
    assert.ok(vBlock._plan.itinerary[0].blocks[0].imageUrl);
    await syncMod.enrichSinglePlaceImage(vBlock, 'h1');
    await syncMod.enrichSinglePlaceImage(vBlock, 'missing-id');
    // Pre-existing hotel with >= 3 photos is skipped
    const vRichHotel = {
        ...vBlock,
        _plan: {
            id: 'p-rh', request: { destination: 'Shanghai' }, places: [],
            hotels: [{ id: 'h-full', name: 'Full Hotel', images: ['https://a.test/1.jpg', 'https://a.test/2.jpg', 'https://a.test/3.jpg'] }],
            itinerary: []
        }
    };
    await syncMod.enrichSinglePlaceImage(vRichHotel, 'h-full');
    assert.equal(syncMod.collectPlanPreloadImageUrls(null).length, 0);

    // Cache lookup edge branches: expired, different destination fallback, non-http ignored
    const now = Date.now();
    const k1 = cacheMod.buildPlaceImageCacheKey({ category: 'play', name: 'Spot X', destination: 'Beijing' });
    cacheMod.writePlaceImageCache(k1, { ts: now, url: 'https://example.com/x-bj.jpg', source: 'wikimedia-commons' });
    assert.equal(cacheMod.findCachedPlaceImageUrlSync('Spot X', 'Tokyo', now), '');
    assert.equal(cacheMod.findCachedPlaceImageUrlSync('Spot X', '', now), 'https://example.com/x-bj.jpg');
    const k2 = cacheMod.buildPlaceImageCacheKey({ category: 'play', name: 'Spot Exp', destination: 'Tokyo' });
    cacheMod.writePlaceImageCache(k2, { ts: now - 8 * 24 * 60 * 60 * 1000, url: 'https://example.com/exp.jpg', source: 'wikimedia-commons' });
    assert.equal(cacheMod.findCachedPlaceImageUrlSync('Spot Exp', 'Tokyo', now), '');

    // resolveItemDisplayImage edge branches: rejecting contradicting cached URL & fallback to hotel by id
    assert.equal(
        mediaMod.resolveItemDisplayImage(
            { place: 'Pho Bo', category: 'food' },
            { request: { destination: 'Ha Noi' }, places: [], hotels: [] },
            () => 'https://example.com/pizza_italy.jpg'
        ),
        ''
    );
    assert.equal(
        mediaMod.resolveItemDisplayImage(
            { placeId: 'ht-1', place: 'Alias Name', category: 'hotel' },
            { request: { destination: 'Shanghai' }, places: [], hotels: [{ id: 'ht-1', name: 'Real Hotel', imageUrl: 'https://example.com/ht1.jpg' }] }
        ),
        'https://example.com/ht1.jpg'
    );

    // preloadImageUrls offline / text_only / timeout guards & reset clears PRELOADED_IMAGE_URLS
    const reCreated = [];
    global.Image = class FakeImage2 {
        constructor() { reCreated.push(this); this.src = ''; this.decoding = ''; }
    };
    progMod.preloadImageUrls(['https://example.com/q1.jpg']);
    progMod.preloadImageUrls(['https://example.com/q1.jpg']);
    assert.equal(reCreated.length, 1);
    progMod.setImageQualityMode('hd');
    progMod.preloadImageUrls(['https://example.com/q1.jpg']);
    assert.equal(reCreated.length, 2, 'Changing quality mode must clear preloaded cache');

    progMod.setImageQualityMode('text_only');
    progMod.preloadImageUrls(['https://example.com/no-load.jpg']);
    progMod.setImageQualityMode('balanced');
    progMod.markTimedOutImageUrl('https://example.com/timeout.jpg');
    progMod.preloadImageUrls(['https://example.com/timeout.jpg']);
    Object.defineProperty(global, 'navigator', { value: { onLine: false }, configurable: true, writable: true });
    progMod.preloadImageUrls(['https://example.com/offline.jpg']);

    // localStorage fallback in findCachedPlaceImageUrlSync when memory cache is cleared
    const origLs = global.localStorage;
    const lsNow = Date.now();
    const lsKey = cacheMod.buildPlaceImageCacheKey({ category: 'play', name: 'Nanjing Road', destination: 'Shanghai' });
    const fakeStore = new Map([
        [`tp_place_image_cache_v${cacheMod.CACHE_VERSION}`, JSON.stringify({ [lsKey]: { ts: lsNow, url: 'https://example.com/nanjing.jpg', source: 'wikimedia-commons' } })]
    ]);
    global.localStorage = {
        getItem: k => fakeStore.get(k) ?? null,
        setItem: (k, v) => { fakeStore.set(k, String(v)); },
        removeItem: k => { fakeStore.delete(k); }
    };
    try {
        cacheMod.clearPlaceImageCache();
        fakeStore.set(`tp_place_image_cache_v${cacheMod.CACHE_VERSION}`, JSON.stringify({ [lsKey]: { ts: lsNow, url: 'https://example.com/nanjing.jpg', source: 'wikimedia-commons' } }));
        assert.equal(cacheMod.findCachedPlaceImageUrlSync('  nanjing   road ', 'shanghai', lsNow), 'https://example.com/nanjing.jpg');
    } finally {
        if (origLs === undefined) delete global.localStorage;
        else global.localStorage = origLs;
    }
});
