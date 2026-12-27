const { describe, it, before, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const load = rel => loadTsModule(path.join(ROOT, rel));

let placeImg;
let imgCache;
let offlinePkg;
let biCatalog;
let biAssert;

const origNav = globalThis.navigator;
const origUrl = globalThis.URL;
const origFetch = globalThis.fetch;
const origStorage = globalThis.localStorage;
const origIndexedDB = globalThis.indexedDB;

before(async () => {
    placeImg = await load('src/services/place-image.helper.ts');
    imgCache = await load('src/services/place-image-cache.helper.ts');
    offlinePkg = await load('src/services/offline-package.service.ts');
    biCatalog = await load('src/services/bilingual-catalog.service.ts');
    biAssert = await load('src/services/bilingual-assert.ts');
});

afterEach(() => {
    placeImg.clearPlaceImageCache();
    offlinePkg.clearOfflinePackageMemoryCache();
    biCatalog.clearBilingualCatalogCache();
    if (origNav === undefined) delete globalThis.navigator;
    else Object.defineProperty(globalThis, 'navigator', { value: origNav, configurable: true, writable: true });
    globalThis.URL = origUrl;
    globalThis.fetch = origFetch;
    globalThis.localStorage = origStorage;
    globalThis.indexedDB = origIndexedDB;
    delete globalThis.__TP_MAPILLARY_TOKEN__;
});

describe('place-image.helper.ts offline, OSM tag tiers & enrichment', () => {
    it('handles offline mode with/without direct osmTags.image, File: tag, wikipedia tag, and Mapillary token sources', async () => {
        // Offline mode: direct image succeeds, missing direct image returns null
        Object.defineProperty(globalThis, 'navigator', { value: { onLine: false }, configurable: true, writable: true });
        const directRes = await placeImg.resolvePlaceRealImage({
            name: 'Cầu Rồng',
            destination: 'Đà Nẵng',
            osmTags: { image: 'https://upload.wikimedia.org/wikipedia/commons/a/a1/Dragon_Bridge_Da_Nang.jpg' }
        });
        assert.equal(directRes.source, 'osm-tag');
        assert.equal(directRes.isCached, false);
        assert.equal(await placeImg.resolvePlaceRealImage({ name: 'No Image', destination: 'Đà Nẵng' }), null);

        // Online mode: File:, wikimedia_commons, wikipedia vi: & bare, wikidata, mapillary token
        Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true, writable: true });
        globalThis.__TP_MAPILLARY_TOKEN__ = 'build-tok';
        const mockFetch = async url => {
            if (url.includes('File%3ADragon_Bridge')) {
                return {
                    ok: true,
                    json: async () => ({
                        query: { pages: { '1': { imageinfo: [{ url: 'https://upload.wikimedia.org/wikipedia/commons/1/11/Dragon_Bridge_Da_Nang.jpg' }] } } }
                    })
                };
            }
            if (url.includes('wikipedia.org')) {
                return {
                    ok: true,
                    json: async () => ({
                        query: { pages: { '2': { title: 'Dragon Bridge', thumbnail: { source: 'https://upload.wikimedia.org/wikipedia/commons/2/22/Dragon_Bridge_Night_Da_Nang.jpg' } } } }
                    })
                };
            }
            if (url.includes('graph.mapillary.com')) {
                return {
                    ok: true,
                    json: async () => ({ data: [{ thumb_1024_url: 'https://scontent.mapillary.com/v1/street_photo_1.jpg' }] })
                };
            }
            return { ok: true, json: async () => ({ query: { pages: {} }, entities: {}, search: [] }) };
        };

        const resTags = await placeImg.resolvePlaceRealImage({
            name: 'Quán Cầu Rồng (View)',
            destination: 'Đà Nẵng',
            lat: 16.061,
            lng: 108.227,
            osmTags: {
                image: 'File:Dragon_Bridge_Da_Nang.jpg',
                wikimedia_commons: 'Category:Dragon_Bridge',
                wikipedia: 'vi:Cầu Rồng',
                wikidata: 'Q12345'
            }
        }, { fetchFn: mockFetch, targetCount: 4 });
        assert.ok(resTags.urls.length >= 2);
        assert.equal(resTags.source, 'osm-tag');

        // Bare wikipedia tag (no colon) + in-flight dedupe (without fetchFn) + localStorage Mapillary token error
        delete globalThis.__TP_MAPILLARY_TOKEN__;
        globalThis.localStorage = { getItem() { throw new Error('blocked'); }, setItem() {}, removeItem() {} };
        globalThis.fetch = mockFetch;
        const [r1, r2] = await Promise.all([
            placeImg.resolvePlaceRealImage({ name: 'AB', destination: 'Đà Nẵng', lat: 16.07, lng: 108.22, osmTags: { wikipedia: 'My_Khe_Beach' } }),
            placeImg.resolvePlaceRealImage({ name: 'AB', destination: 'Đà Nẵng', lat: 16.07, lng: 108.22, osmTags: { wikipedia: 'My_Khe_Beach' } })
        ]);
        assert.ok(r1 && r1.url.includes('Dragon_Bridge_Night'));
        assert.equal(r2.url, r1.url);

        // enrichPlacesWithRealImages populates missing images & skips places with >=3 images
        const enriched = await placeImg.enrichPlacesWithRealImages([
            { id: 'p1', name: 'Cầu Rồng', category: 'play', lat: 16.061, lng: 108.227, imageUrl: '', images: [] },
            { id: 'p2', name: 'Full', category: 'play', imageUrl: 'https://a.com/1.jpg', images: ['https://a.com/1.jpg', 'https://a.com/2.jpg', 'https://a.com/3.jpg'] }
        ], 'Đà Nẵng', { p1: { image: 'File:Dragon_Bridge_Da_Nang.jpg' } }, { fetchFn: mockFetch });
        assert.ok(enriched[0].images.length >= 1);
        assert.equal(enriched[1].images.length, 3);
    });
});

describe('offline-package.service.ts blob hydration, restore & deletion', () => {
    it('hydrates from package and image cache, restores canonical URLs, and deletes per-trip blobs', async () => {
        const stores = new Map();
        globalThis.indexedDB = {
            open() {
                const req = {};
                queueMicrotask(() => {
                    req.result = {
                        objectStoreNames: { contains: n => stores.has(n) },
                        createObjectStore: n => { if (!stores.has(n)) stores.set(n, new Map()); },
                        transaction(n) {
                            if (!stores.has(n)) stores.set(n, new Map());
                            const st = stores.get(n);
                            const tx = {
                                objectStore: () => ({
                                    put: v => st.set(v.url || v.key || v.tripId, v),
                                    get: k => { const r = {}; queueMicrotask(() => { r.result = st.get(k); r.onsuccess?.(); }); return r; },
                                    delete: k => st.delete(k)
                                })
                            };
                            queueMicrotask(() => tx.oncomplete?.());
                            return tx;
                        }
                    };
                    req.onupgradeneeded?.();
                    req.onsuccess?.();
                });
                return req;
            }
        };
        let blobId = 0;
        const revoked = [];
        globalThis.URL = {
            createObjectURL: () => `blob:off-${++blobId}`,
            revokeObjectURL: u => {
                revoked.push(u);
                if (revoked.length === 1) throw new Error('revoke ignored');
            }
        };
        globalThis.fetch = async () => ({ ok: true, blob: async () => new Blob(['img-bytes']) });

        const plan = {
            id: 'trip-off-1',
            request: { destination: 'Đà Nẵng', days: 2 },
            hotels: [{ id: 'h1', name: 'Sala', lat: 16.05, lng: 108.24, imageUrl: 'https://img.test/h1.jpg', images: ['https://img.test/h1.jpg'] }],
            places: [{ id: 'p1', name: 'My Khe', lat: 16.06, lng: 108.25, imageUrl: '', images: ['blob:already'] }],
            itinerary: [{ day: 1, blocks: [{ title: 'Walk', imageUrl: 'https://img.test/h1.jpg' }] }]
        };
        const summary = await offlinePkg.downloadTripOfflinePackage(plan, { maxImages: 1, maxTiles: 1 });
        assert.equal(summary.imageCount, 1);

        // Save second URL only in place-image-cache so hydratePlanFromOfflinePackage hits getCachedImageBlobUrl fallback
        await imgCache.saveImageBlobOffline('https://img.test/cached-only.jpg', new Blob(['cached']));
        const planWithCached = {
            ...plan,
            places: [{ id: 'p1', name: 'My Khe', lat: 16.06, lng: 108.25, imageUrl: 'https://img.test/cached-only.jpg', images: ['https://img.test/cached-only.jpg', 'blob:already'] }]
        };

        const hydrated = await offlinePkg.hydratePlanFromOfflinePackage(planWithCached);
        assert.match(hydrated.hotels[0].imageUrl, /^blob:off-/);
        assert.match(hydrated.places[0].imageUrl, /^blob:off-/);
        // Second hydration hits blobUrlCache
        const hydrated2 = await offlinePkg.hydratePlanFromOfflinePackage(planWithCached);
        assert.equal(hydrated2.hotels[0].imageUrl, hydrated.hotels[0].imageUrl);

        // Restore canonical https URLs from blob URLs (plus unchanged item passthrough)
        const restored = offlinePkg.restoreCanonicalUrlsFromOfflineBlobs({
            ...hydrated,
            places: [...hydrated.places, { id: 'p-plain', name: 'Plain', imageUrl: 'https://plain.test/a.jpg', images: ['https://plain.test/a.jpg'] }]
        });
        assert.equal(restored.hotels[0].imageUrl, 'https://img.test/h1.jpg');
        assert.equal(restored.places[0].imageUrl, 'https://img.test/cached-only.jpg');
        assert.equal(restored.itinerary[0].blocks[0].imageUrl, 'https://img.test/h1.jpg');

        // Delete ignores empty id and only revokes matching tripId prefix
        await offlinePkg.deleteTripOfflinePackage('');
        await offlinePkg.deleteTripOfflinePackage('other-trip');
        assert.equal(revoked.length, 0);
        await offlinePkg.deleteTripOfflinePackage('trip-off-1');
        assert.ok(revoked.length >= 1);

        // Without URL.createObjectURL -> hydratePlanFromOfflinePackage returns plan as-is
        globalThis.URL = undefined;
        assert.equal(await offlinePkg.hydratePlanFromOfflinePackage(plan), plan);
    });
});

describe('bilingual-catalog.service.ts LRU eviction, localization & bilingual-assert edges', () => {
    it('evicts oldest destination beyond 10 entries and localizes hotels/places across all fallback branches', async () => {
        for (let i = 1; i <= 11; i++) {
            await biCatalog.syncDynamicBilingualCatalog(`City ${i}`);
        }
        assert.equal(biCatalog.getCachedBilingualCatalog('City 1'), null);
        assert.ok(biCatalog.getCachedBilingualCatalog('City 11'));

        const cat = await biCatalog.syncDynamicBilingualCatalog('Đà Nẵng');
        // Re-sync same destination hits _memoryCache.has(destinationKey) move-to-front
        await biCatalog.syncDynamicBilingualCatalog('Đà Nẵng');
        assert.equal(biCatalog.getActiveDestinationKey(), cat.destinationKey);
        assert.equal(biCatalog.getReviewsForTarget('hotels', 'none', null).length, 0);

        const matchHotelId = cat.hotels[0]?.id || 'h-match';
        const matchDineId = cat.dining[0]?.id || 'd-match';
        const matchAttrId = cat.attractions[0]?.id || 'a-match';

        const localized = biCatalog.localizePlanFromCatalog({
            id: 'p-bi',
            request: { destination: 'Đà Nẵng', days: 3, hotelRooms: 2 },
            flights: [{ id: 'f1', airline: 'VN', stops: 'Bay thẳng' }],
            returnFlights: [{ id: 'f2', airline: 'VN', stops: '1 điểm dừng' }],
            hotels: [
                { id: matchHotelId, name: 'Matched', estimatedNightlyVnd: 0, totalEstimatedVnd: 500000, selected: true },
                { id: 'h-nobi', name: 'No Bi Hotel', area: 'Center', address: '12 Main St', selected: false },
                {
                    id: 'h-withbi', name: 'Bi Hotel', area: 'Beach', address: '99 Coast', reason: 'Default', amenities: ['WiFi'], highlights: ['WiFi'],
                    bilingual: { name: { vi: 'KS Bi', en: 'Bi Hotel' }, area: { vi: 'Biển', en: 'Beach' }, address: { vi: '99 Biển', en: '99 Coast' }, reason: { vi: 'Đẹp', en: 'Nice' }, amenities: { vi: ['Hồ bơi', 'Spa', 'Gym', 'Bar'], en: ['Pool', 'Spa', 'Gym', 'Bar'] } }
                },
                { id: 'h-minbi', name: 'Min Bi', area: 'A', address: 'B', bilingual: { name: { vi: 'M', en: 'M' }, area: { vi: 'A', en: 'A' }, address: { vi: 'B', en: 'B' } } }
            ],
            places: [
                { id: matchDineId, name: 'Dine', category: 'food' },
                { id: matchAttrId, name: 'Attr', category: 'play' },
                {
                    id: 'pl-bi', name: 'Place Bi', category: 'food',
                    bilingual: { name: { vi: 'Quán', en: 'Shop' }, area: { vi: 'Khu', en: 'Area' }, address: { vi: 'ĐC', en: 'Addr' }, highlight: { vi: 'Ngon', en: 'Tasty' }, signatureItems: { vi: ['Phở'], en: ['Pho'] }, transportHint: { vi: 'Đi bộ', en: 'Walk' } }
                },
                { id: 'pl-nobi', name: 'No Bi Place', area: 'X', address: 'Y', category: 'play' }
            ],
            itinerary: []
        }, 'en', cat);

        assert.equal(localized.hotels.length, 4);
        assert.equal(localized.hotels[2].highlights.length, 3);
        assert.equal(localized.places[2].transportHint, 'Walk');
        assert.ok(localized.places[3].bilingual);

        // bilingual-assert FAIL branch: hotel[1] has future updatedAt so upsert check fails and logs console.error
        const origErr = console.error;
        const origInfo = console.info;
        const errs = [];
        console.error = (...a) => errs.push(a);
        console.info = () => {};
        try {
            const brokenCat = {
                ...cat,
                hotels: cat.hotels.map((h, i) => i === 0 ? { ...h, updatedAt: 'invalid-date' } : { ...h, updatedAt: '2099-01-01T00:00:00.000Z' })
            };
            const failRes = await biAssert.assertDynamicBilingualCatalog('Đà Nẵng', brokenCat);
            assert.equal(failRes.isOk, false);
            assert.ok(errs.length >= 1);
            const passRes = await biAssert.assertDynamicBilingualCatalog();
            assert.equal(passRes.isOk, true);
        } finally {
            console.error = origErr;
            console.info = origInfo;
        }
    });
});
