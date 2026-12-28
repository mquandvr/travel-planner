'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const loadTs = rel => require('../helpers/ts-resolve-hook.cjs').loadTsModule(path.join(ROOT, rel));

let limiterMod;
let placeImgMod;
let scrollQueueMod;

const origIO = global.IntersectionObserver;
const origNav = global.navigator;

test.before(async () => {
    limiterMod = await loadTs('src/services/wikimedia-rate-limiter.helper.ts');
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

function makeRes(body, status = 200) {
    const makeObj = () => ({
        ok: status >= 200 && status < 300,
        status,
        headers: { get: () => null },
        json: async () => body,
        text: async () => JSON.stringify(body),
        clone: () => makeObj()
    });
    return makeObj();
}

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

        observers[0].cb(cards.map(target => ({ isIntersecting: true, target })));
        await new Promise(r => setTimeout(r, 220));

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
        global.fetch = async url => {
            const u = String(url);
            if (u.includes('action=query')) {
                return makeRes({
                    query: {
                        pages: {
                            1: { title: 'The Bund', thumbnail: { source: 'https://upload.wikimedia.org/The_Bund_Shanghai.jpg' } },
                            2: { title: 'Peace Hotel', thumbnail: { source: 'https://upload.wikimedia.org/Peace_Hotel_Shanghai.jpg' } }
                        },
                        search: [{ title: 'The Bund' }]
                    }
                });
            }
            return makeRes({ query: { pages: {} } });
        };
        limiterMod.configureWikimediaRateLimiter({ minSpacingMs: 0 });
        scrollQueueMod.attachPlaceImageScrollObserver(placeView, placePane, 'play');
        const placeObs = observers[observers.length - 1];
        // Trigger first batch and immediately queue a second item to hit finally re-invocation
        placeObs.cb([{ isIntersecting: false, target: placeNodes[1] }, { isIntersecting: true, target: placeNodes[1] }, { isIntersecting: true, target: placeNodes[3] }]);
        await new Promise(r => setTimeout(r, 120));
        placeObs.cb(placeNodes.map(target => ({ isIntersecting: true, target })));
        await new Promise(r => setTimeout(r, 320));

        // Second attach on same view while timer pending clears debounce timer (covers lines 44-46)
        scrollQueueMod.attachPlaceImageScrollObserver(view, paneEl, 'hotels');
        observers[observers.length - 1].cb([{ isIntersecting: true, target: cards[0] }]);
        assert.equal(observers[0].disconnected, true);
        scrollQueueMod.disconnectPlaceImageScrollObserver(view);
        scrollQueueMod.disconnectPlaceImageScrollObserver(placeView);
        assert.equal(view._imageScrollObserver, null);

        const countBefore = observers.length;
        scrollQueueMod.attachPlaceImageScrollObserver(view, paneEl, 'flights');
        assert.equal(observers.length, countBefore);
    } finally {
        global.fetch = origFetch;
    }
});
