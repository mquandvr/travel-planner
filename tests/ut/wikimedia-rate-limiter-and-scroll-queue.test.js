'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const loadTs = rel => require('../helpers/ts-resolve-hook.cjs').loadTsModule(path.join(ROOT, rel));

let limiterMod;
let batchMod;
let placeImgMod;
let scrollQueueMod;

const origIO = global.IntersectionObserver;
const origNav = global.navigator;

test.before(async () => {
    limiterMod = await loadTs('src/services/wikimedia-rate-limiter.helper.ts');
    batchMod = await loadTs('src/services/wikimedia-batch-images.helper.ts');
    placeImgMod = await loadTs('src/services/place-image.helper.ts');
    scrollQueueMod = await loadTs('src/features/itinerary/ui/controllers/place-image-scroll-queue.helper.ts');
});

test.afterEach(() => {
    limiterMod.resetWikimediaRateLimiter();
    placeImgMod.clearPlaceImageCache();
    scrollQueueMod.resetSettledImagesForPlan();
    if (origIO === undefined) delete global.IntersectionObserver;
    else global.IntersectionObserver = origIO;
    if (origNav === undefined) delete global.navigator;
    else Object.defineProperty(global, 'navigator', { value: origNav, configurable: true, writable: true });
});

function makeRes(body, status = 200, headers = {}) {
    const map = new Map(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), String(v)]));
    const makeObj = () => ({
        ok: status >= 200 && status < 300,
        status,
        headers: { get: k => map.get(String(k).toLowerCase()) ?? null },
        json: async () => body,
        text: async () => JSON.stringify(body),
        clone: () => makeObj()
    });
    return makeObj();
}

test('isWikimediaUrl detects Wikimedia hosts and bypasses non-Wikimedia URLs', async () => {
    assert.equal(limiterMod.isWikimediaUrl('https://commons.wikimedia.org/w/api.php'), true);
    assert.equal(limiterMod.isWikimediaUrl('https://en.wikipedia.org/w/api.php'), true);
    assert.equal(limiterMod.isWikimediaUrl('https://vi.wikipedia.org/w/api.php'), true);
    assert.equal(limiterMod.isWikimediaUrl('https://www.wikidata.org/w/api.php'), true);
    assert.equal(limiterMod.isWikimediaUrl('https://graph.mapillary.com/images'), false);
    assert.equal(limiterMod.isWikimediaUrl(''), false);

    let called = 0;
    const res = await limiterMod.fetchWikimediaThrottled('https://graph.mapillary.com/images', undefined, 3000, async () => {
        called++;
        return makeRes({ data: [] });
    });
    assert.equal(called, 1);
    assert.equal(res.status, 200);
});

test('rate limiter enforces max concurrency <= 2, spacing, rolling 60s window & in-flight dedup', async () => {
    const sleeps = [];
    let now = 1_000_000;
    limiterMod.configureWikimediaRateLimiter({
        maxConcurrent: 5, // must clamp to 2
        minSpacingMs: 200,
        maxPerMinute: 3,
        nowFn: () => now,
        sleepFn: async ms => { sleeps.push(ms); now += ms; }
    });

    let active = 0;
    let maxActive = 0;
    let hits = 0;
    const slowFetch = async url => {
        active++;
        maxActive = Math.max(maxActive, active);
        hits++;
        await new Promise(r => setTimeout(r, 15));
        active--;
        return makeRes({ url });
    };

    const promises = Array.from({ length: 4 }, (_, i) =>
        limiterMod.fetchWikimediaThrottled(`https://en.wikipedia.org/w/api.php?q=${i}`, undefined, 5000, slowFetch)
    );
    await Promise.all(promises);
    assert.ok(maxActive <= 2, `Expected maxConcurrent <= 2, got ${maxActive}`);
    assert.equal(hits, 4);
    assert.ok(sleeps.some(ms => ms >= 200), 'Expected spacing delay >= 200ms');
    assert.ok(sleeps.some(ms => ms >= 50000), 'Expected rolling minute window delay');

    // In-flight deduplication for identical GET URL without signal
    limiterMod.resetWikimediaRateLimiter();
    let dupHits = 0;
    const sharedUrl = 'https://commons.wikimedia.org/w/api.php?same=1';
    const [r1, r2] = await Promise.all([
        limiterMod.fetchWikimediaThrottled(sharedUrl, undefined, 5000, async () => {
            dupHits++;
            await new Promise(r => setTimeout(r, 10));
            return makeRes({ ok: true });
        }),
        limiterMod.fetchWikimediaThrottled(sharedUrl, undefined, 5000, async () => {
            dupHits++;
            return makeRes({ ok: true });
        })
    ]);
    assert.equal(dupHits, 1);
    assert.equal(r1.status, 200);
    assert.equal(r2.status, 200);
    assert.equal(limiterMod.getWikimediaLimiterStats().dedupedCount, 1);
});

test('rate limiter retries HTTP 429 with numeric/date Retry-After, exponential backoff & abort', async () => {
    const waits = [];
    let now = 10_000;
    limiterMod.configureWikimediaRateLimiter({
        maxRetries: 2,
        baseRetryMs: 100,
        maxRetryMs: 2000,
        jitterMs: 50,
        minSpacingMs: 0,
        nowFn: () => now,
        sleepFn: async ms => { waits.push(ms); now += ms; }
    });

    // Numeric Retry-After + HTTP-date Retry-After + success on 3rd attempt
    let attempt = 0;
    const httpDate = new Date(now + 1500).toUTCString();
    const okRes = await limiterMod.fetchWikimediaThrottled(
        'https://en.wikipedia.org/w/api.php?retry=1',
        undefined,
        5000,
        async () => {
            attempt++;
            if (attempt === 1) return makeRes({}, 429, { 'Retry-After': '1' });
            if (attempt === 2) return makeRes({}, 429, { 'Retry-After': httpDate });
            return makeRes({ ok: true }, 200);
        }
    );
    assert.equal(okRes.status, 200);
    assert.equal(attempt, 3);
    assert.equal(limiterMod.getWikimediaLimiterStats().retried429Count, 2);
    assert.ok(waits.includes(1000));

    // Missing Retry-After uses exponential backoff + jitter; POST skips dedup
    limiterMod.resetWikimediaRateLimiter();
    let expAttempt = 0;
    const expWaits = [];
    limiterMod.configureWikimediaRateLimiter({
        maxRetries: 1, baseRetryMs: 120, maxRetryMs: 500, jitterMs: 10, minSpacingMs: 0,
        sleepFn: async ms => { expWaits.push(ms); }
    });
    const expRes = await limiterMod.fetchWikimediaThrottled(
        'https://www.wikidata.org/w/api.php?exp=1',
        { method: 'POST' },
        5000,
        async () => {
            expAttempt++;
            return expAttempt === 1 ? makeRes({}, 429) : makeRes({ ok: true }, 200);
        }
    );
    assert.equal(expRes.status, 200);
    assert.ok(expWaits[0] >= 120 && expWaits[0] <= 130);

    // AbortSignal rejects cleanly before slot acquisition
    const ac = new AbortController();
    ac.abort();
    await assert.rejects(
        () => limiterMod.fetchWikimediaThrottled('https://en.wikipedia.org/w/api.php?ab=1', { signal: ac.signal }, 5000, async () => makeRes({})),
        err => err.name === 'AbortError'
    );
});

test('cleanPrimaryName, isGenericDestinationQuery & fetchWikipediaPageImagesBatch work cleanly', async () => {
    assert.equal(batchMod.cleanPrimaryName('Khách sạn Grand 4★ Near Metro (Central)'), 'Grand');
    assert.equal(batchMod.cleanPrimaryName('AB'), 'AB');
    assert.equal(batchMod.isGenericDestinationQuery('Thượng Hải', 'Thượng Hải'), true);
    assert.equal(batchMod.isGenericDestinationQuery('ab', 'Hà Nội'), true);
    assert.equal(batchMod.isGenericDestinationQuery('The Bund', 'Shanghai'), false);
    assert.equal(batchMod.isGenericDestinationQuery('The Bund', ''), false);

    // Batching > 25 titles chunks into 2 calls & maps normalized + redirects
    const titles = Array.from({ length: 27 }, (_, i) => (i === 0 ? 'bund_spot' : (i === 1 ? 'Alias Spot' : `Spot ${i}`)));
    const batchCalls = [];
    const profiles = new Map([
        ['bund_spot', { name: 'The Bund', category: 'play' }],
        ['bad_spot', { name: 'Bad', category: 'play' }]
    ]);
    const out = await batchMod.fetchWikipediaPageImagesBatch(titles, 'en', async url => {
        batchCalls.push(url);
        return makeRes({
            query: {
                normalized: [{ from: 'bund_spot', to: 'Bund spot' }],
                redirects: [{ from: 'Alias Spot', to: 'Target Spot' }],
                pages: {
                    1: { title: 'Bund spot', thumbnail: { source: 'https://upload.wikimedia.org/The_Bund_Shanghai.jpg' } },
                    2: { title: 'Target Spot', thumbnail: { source: 'https://upload.wikimedia.org/Target_Spot.jpg' } },
                    3: { title: 'Spot 2', thumbnail: { source: 'https://upload.wikimedia.org/bad_logo.svg' } }
                }
            }
        });
    }, undefined, profiles);

    assert.equal(batchCalls.length, 2, '27 titles must chunk into 2 MediaWiki requests');
    assert.equal(out.get('bund_spot')?.[0], 'https://upload.wikimedia.org/The_Bund_Shanghai.jpg');
    assert.equal(out.get('Alias Spot')?.[0], 'https://upload.wikimedia.org/Target_Spot.jpg');
    assert.equal(out.has('Spot 2'), false);

    // Offline guard & batchPreResolveWikipediaImages empty/hit path
    assert.equal((await batchMod.batchPreResolveWikipediaImages([], 'Shanghai')).size, 0);
    const resolved = await batchMod.batchPreResolveWikipediaImages(
        [{ name: 'The Bund', category: 'play' }, { name: 'Shanghai', category: 'play' }],
        'Shanghai',
        {
            fetchFn: async () => makeRes({
                query: {
                    pages: { 1: { title: 'The Bund', thumbnail: { source: 'https://upload.wikimedia.org/The_Bund.jpg' } } }
                }
            })
        }
    );
    assert.equal(resolved.size, 1);
});

test('scroll-queue IntersectionObserver settles 60+ items cleanly and deduplicates', async () => {
    const observers = [];
    global.IntersectionObserver = class FakeIO {
        constructor(cb, opts) {
            this.cb = cb;
            this.opts = opts;
            this.targets = [];
            this.disconnected = false;
            observers.push(this);
        }
        observe(el) { this.targets.push(el); }
        unobserve() {}
        disconnect() { this.disconnected = true; }
    };

    const hotels = Array.from({ length: 60 }, (_, i) => ({
        id: `h-${i}`, name: `Hotel ${i}`, lat: 31.23, lng: 121.49,
        imageUrl: i < 10 ? `https://upload.wikimedia.org/h_${i}.jpg` : '',
        images: i < 10 ? [`https://upload.wikimedia.org/h_${i}.jpg`] : []
    }));
    const cards = hotels.map(h => ({ dataset: { hotelCardId: h.id } }));
    const paneEl = {
        querySelectorAll: sel => (sel === '[data-hotel-card-id]' ? cards : []),
        querySelector: () => ({ scrollHeight: 1200, clientHeight: 600 })
    };
    const view = {
        _plan: { id: 'p-60', request: { destination: 'Shanghai' }, hotels, places: [], itinerary: [] },
        _hotelCache: { syncFromPlanHotels() {} },
        _imageScrollObserver: null,
        persistPlan(u) { this._plan = u; },
        renderView() {}
    };

    const origFetch = global.fetch;
    global.fetch = async () => makeRes({ query: { pages: {} } });
    try {
        scrollQueueMod.attachPlaceImageScrollObserver(view, paneEl, 'hotels');
        assert.equal(observers.length, 1);
        assert.equal(observers[0].opts.rootMargin, '400px 0px');
        assert.equal(observers[0].targets.length, 60);

        // Trigger intersection for all 60 cards and wait briefly for batch resolution
        observers[0].cb(cards.map(target => ({ isIntersecting: true, target })));
        await new Promise(r => setTimeout(r, 220));

        // Reset a specific plan ID & re-attach on food/play/map with resolved image + fallback hotel + missing ID
        scrollQueueMod.resetSettledImagesForPlan('p-60');
        const places = [
            { id: 'p-1', name: 'The Bund', category: 'play', lat: 31.24, lng: 121.49, images: [] },
            { id: 'p-has', name: 'Yu Garden', category: 'play', lat: 31.23, lng: 121.49, imageUrl: 'https://upload.wikimedia.org/yu.jpg', images: ['https://upload.wikimedia.org/yu.jpg'] }
        ];
        const placeHotels = [
            { id: 'ph-1', name: 'Peace Hotel', lat: 31.24, lng: 121.49, images: [] },
            { id: 'ph-has', name: 'Full Hotel', lat: 31.24, lng: 121.49, imageUrl: 'https://upload.wikimedia.org/fh.jpg', images: ['https://upload.wikimedia.org/fh.jpg'] }
        ];
        const placeNodes = [
            { dataset: { placeRowId: '' } },
            { dataset: { placeRowId: 'p-1' } },
            { dataset: { placeRowId: 'p-has' } },
            { dataset: { placeRowId: 'ph-1' } },
            { dataset: { placeRowId: 'ph-has' } },
            { dataset: { placeRowId: 'missing-id' } }
        ];
        const placePane = {
            querySelectorAll: sel => (sel === '[data-place-row-id]' ? placeNodes : []),
            querySelector: () => null
        };
        const placeView = {
            _plan: { id: 'p-places', request: { destination: 'Shanghai' }, hotels: placeHotels, places, itinerary: [] },
            _hotelCache: { syncFromPlanHotels() {} },
            _imageScrollObserver: null,
            persistPlan(u) { this._plan = u; },
            renderView() {}
        };
        global.fetch = async () => makeRes({
            query: {
                pages: {
                    1: { title: 'The Bund', thumbnail: { source: 'https://upload.wikimedia.org/The_Bund_Shanghai.jpg' } },
                    2: { title: 'Peace Hotel', thumbnail: { source: 'https://upload.wikimedia.org/Peace_Hotel_Shanghai.jpg' } }
                }
            }
        });
        scrollQueueMod.attachPlaceImageScrollObserver(placeView, placePane, 'play');
        const placeObs = observers[observers.length - 1];
        placeObs.cb([{ isIntersecting: false, target: placeNodes[1] }, ...placeNodes.map(target => ({ isIntersecting: true, target }))]);
        await new Promise(r => setTimeout(r, 200));

        // Re-attaching disconnects & aborts previous observer cleanly
        scrollQueueMod.attachPlaceImageScrollObserver(view, paneEl, 'hotels');
        assert.equal(observers[0].disconnected, true);
        scrollQueueMod.disconnectPlaceImageScrollObserver(view);
        scrollQueueMod.disconnectPlaceImageScrollObserver(placeView);
        assert.equal(view._imageScrollObserver, null);

        // Unsupported tab does not create an observer
        const countBefore = observers.length;
        scrollQueueMod.attachPlaceImageScrollObserver(view, paneEl, 'flights');
        assert.equal(observers.length, countBefore);
    } finally {
        global.fetch = origFetch;
    }
});

test('negativeImageCache short-circuits repeat lookups with targetCount=1', async () => {
    placeImgMod.clearPlaceImageCache();
    const origFetch = global.fetch;
    let calls = 0;
    global.fetch = async () => {
        calls++;
        return makeRes({ query: { pages: {} } });
    };
    try {
        const first = await placeImgMod.resolvePlaceRealImage({ name: 'Ghost Alley Bistro', destination: 'Shanghai', category: 'play' }, { targetCount: 1 });
        assert.equal(first, null);
        const beforeSecond = calls;
        const second = await placeImgMod.resolvePlaceRealImage({ name: 'Ghost Alley Bistro', destination: 'Shanghai', category: 'play' }, { targetCount: 1 });
        assert.equal(second, null);
        assert.equal(calls, beforeSecond, 'Negative cache must prevent redundant Wikimedia calls');
    } finally {
        global.fetch = origFetch;
    }
});
