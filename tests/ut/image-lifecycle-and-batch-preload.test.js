'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const loadTs = rel => require('../helpers/ts-resolve-hook.cjs').loadTsModule(path.join(ROOT, rel));

let lifecycleMod;
let stateMod;
let placeCardMod;
let hotelCardMod;
let placeImgMod;
let batchMod;
let limiterMod;

test.before(async () => {
    lifecycleMod = await loadTs('src/common/ui/image-lifecycle.helper.ts');
    stateMod = await loadTs('src/common/ui/image-progressive-state.helper.ts');
    placeCardMod = await loadTs('src/common/ui/trip-place-card.ts');
    hotelCardMod = await loadTs('src/features/hotel/ui/hotel-card.renderer.ts');
    placeImgMod = await loadTs('src/services/place-image.helper.ts');
    batchMod = await loadTs('src/services/wikimedia-batch-images.helper.ts');
    limiterMod = await loadTs('src/services/wikimedia-rate-limiter.helper.ts');
});

test.afterEach(() => {
    lifecycleMod.resetItemImageStates();
    stateMod.resetProgressiveImageCache();
    stateMod.setImageQualityMode('balanced');
    limiterMod.resetWikimediaRateLimiter();
    placeImgMod.clearPlaceImageCache();
});

test('image lifecycle tracks pending -> loading -> loaded -> exhausted transitions cleanly', () => {
    assert.equal(lifecycleMod.getItemImageState('place:p1'), 'pending');
    assert.equal(lifecycleMod.resolveCardImageLifecycle({ coverUrl: '' }), 'pending');
    assert.equal(lifecycleMod.resolveCardImageLifecycle({ coverUrl: '', resolutionState: 'loading' }), 'loading');
    assert.equal(lifecycleMod.resolveCardImageLifecycle({ coverUrl: 'https://upload.wikimedia.org/a.jpg' }), 'loading');
    assert.equal(lifecycleMod.resolveCardImageLifecycle({ coverUrl: 'https://upload.wikimedia.org/a.jpg', resolutionState: 'loaded' }), 'loaded');
    assert.equal(lifecycleMod.resolveCardImageLifecycle({ coverUrl: '', resolutionState: 'exhausted' }), 'exhausted');
    assert.equal(lifecycleMod.resolveCardImageLifecycle({ coverUrl: '', isOfflineOrTextOnly: true }), 'exhausted');

    lifecycleMod.setItemImageState('place:p1', 'loading');
    assert.equal(lifecycleMod.getItemImageState('place:p1'), 'loading');
    lifecycleMod.setItemImageState('place:p1', 'exhausted');
    assert.equal(lifecycleMod.getItemImageState('place:p1'), 'exhausted');
    lifecycleMod.setItemImageState('', 'loaded');
    lifecycleMod.resetItemImageStates();
    assert.equal(lifecycleMod.getItemImageState('place:p1'), 'pending');
});

test('renderTripPlaceCard renders skeleton for pending/loading and fallback only on exhausted', () => {
    const baseOpts = {
        id: 'p-skel-1',
        kind: 'food',
        category: 'food',
        place: { name: 'Bun Bo Hue', area: 'Hue', destination: 'Hue' },
        lang: 'vi',
        layout: 'rich',
        surface: 'food',
        isSelected: false,
        isFocused: false,
        coverUrl: '',
        categoryBadgeLabel: 'Đặc sản',
        actions: { variant: 'compact' }
    };

    const pendingHtml = placeCardMod.renderTripPlaceCard({ ...baseOpts, imageState: 'pending' });
    assert.match(pendingHtml, /trip-skeleton-player/);
    assert.match(pendingHtml, /data-img-state="pending"/);
    assert.doesNotMatch(pendingHtml, /is-fallback/);

    const loadingHtml = placeCardMod.renderTripPlaceCard({ ...baseOpts, imageState: 'loading' });
    assert.match(loadingHtml, /trip-skeleton-player/);
    assert.match(loadingHtml, /data-img-state="loading"/);

    const exhaustedHtml = placeCardMod.renderTripPlaceCard({ ...baseOpts, imageState: 'exhausted' });
    assert.match(exhaustedHtml, /data-img-state="exhausted"/);
    assert.match(exhaustedHtml, /is-fallback/);
});

test('renderHotelGroupCard renders skeleton before resolution and noRealPhoto only after exhausted', () => {
    const hotel = {
        id: 'ht-skel-1',
        name: 'Grand Skeleton Hotel',
        area: 'Center',
        address: '1 Main St',
        stars: '4★',
        rating: '8.9',
        reason: 'Great view',
        estimatedNightlyVnd: 1200000,
        totalEstimatedVnd: 2400000,
        selected: false,
        imageUrl: '',
        images: []
    };
    const plan = { request: { destination: 'Shanghai', departDate: '2027-01-03', returnDate: '2027-01-06', adults: 2, children: 0, days: 3 } };
    const ctx = { activePhotoByHotel: {}, focusedHotelId: null, shouldShowHotelMap: false, priceMode: 'group', nights: 2, rooms: 1, scaleHotelPrice: v => v };
    const group = { lead: hotel, siblings: [], areaLabel: 'Center' };

    const pendingHtml = hotelCardMod.renderHotelGroupCard(group, plan, ctx);
    assert.match(pendingHtml, /trip-skeleton-player/);
    assert.doesNotMatch(pendingHtml, /Chưa có ảnh thực tế|No real photo yet/);

    lifecycleMod.setItemImageState('hotel:ht-skel-1', 'exhausted');
    const exhaustedHtml = hotelCardMod.renderHotelGroupCard(group, plan, ctx);
    assert.match(exhaustedHtml, /data-img-state="exhausted"/);
    assert.match(exhaustedHtml, /Chưa có ảnh thực tế|No real photo yet/);
});

test('preloadImageUrlsBatch runs Promise.allSettled in chunks without one failure breaking the batch', async () => {
    assert.equal(lifecycleMod.CDN_PRELOAD_CONCURRENCY, 6);
    const urls = Array.from({ length: 8 }, (_, i) => `https://upload.wikimedia.org/img-${i}.jpg`);
    const settledBatches = [];
    const createImage = () => {
        const img = { decoding: '', onload: null, onerror: null, _src: '' };
        Object.defineProperty(img, 'src', {
            get() { return img._src; },
            set(val) {
                img._src = val;
                queueMicrotask(() => {
                    if (val.includes('img-2')) img.onerror?.();
                    else img.onload?.();
                });
            }
        });
        return img;
    };

    const results = await lifecycleMod.preloadImageUrlsBatch(urls, {
        concurrency: 6,
        timeoutMs: 500,
        createImage,
        onBatchSettled: batch => settledBatches.push(batch)
    });
    assert.equal(results.length, 8);
    assert.equal(results[2], null);
    assert.equal(results.filter(Boolean).length, 7);
    assert.equal(settledBatches.length, 2);

    assert.equal(await lifecycleMod.preloadSingleImageUrl('not-a-url', { createImage }), null);
    assert.deepEqual(await lifecycleMod.preloadImageUrlsBatch(urls, { concurrency: 6, createImage }), []);
});

test('fetchWikipediaPageImagesBatch chunks titles up to 30 per request', async () => {
    const titles = Array.from({ length: 35 }, (_, i) => `Place Title ${i + 1}`);
    const requestedUrls = [];
    const mockFetch = async url => {
        requestedUrls.push(String(url));
        return { ok: true, status: 200, json: async () => ({ query: { pages: {} } }) };
    };
    await batchMod.fetchWikipediaPageImagesBatch(titles, 'en', mockFetch);
    assert.equal(requestedUrls.length, 2);
    const firstTitles = new URL(requestedUrls[0]).searchParams.get('titles').split('|');
    const secondTitles = new URL(requestedUrls[1]).searchParams.get('titles').split('|');
    assert.equal(firstTitles.length, 30);
    assert.equal(secondTitles.length, 5);
});

test('enrichPlacesWithRealImages runs chunked Promise.all and calls onItemExhausted', async () => {
    const exhaustedIds = [];
    const places = Array.from({ length: 5 }, (_, i) => ({
        id: `pl-ex-${i}`,
        name: `NoPhotoPlace ${i}`,
        category: 'food',
        address: '1 St',
        area: 'Center',
        lat: 0,
        lng: 0,
        priceVnd: 50000,
        priceNote: '',
        highlight: '',
        transportHint: '',
        durationMin: 45,
        recommendedPeriod: 'lunch',
        imageUrl: '',
        images: [],
        selected: false,
        day: 1
    }));
    const mockFetch = async () => ({ ok: true, status: 200, json: async () => ({ query: { pages: {} }, search: [] }) });
    await placeImgMod.enrichPlacesWithRealImages(places, 'TestCity', {}, {
        fetchFn: mockFetch,
        concurrency: 3,
        targetCount: 1,
        onItemExhausted: p => exhaustedIds.push(p.id)
    }, 5);
    assert.equal(exhaustedIds.length, 5);
});
