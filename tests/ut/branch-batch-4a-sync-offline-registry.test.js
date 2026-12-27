const { describe, it, before, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const load = rel => loadTsModule(path.join(ROOT, rel));

let hotelPlaceSync;
let offlinePkg;
let offStorage;
let cloudCfg;
let hotelFilters;
let hotelCardDetails;
let biCatalog;
let biStore;
let transportReg;
let routeHelper;
let offSchematic;
let tripMapRenderer;

const origStorage = globalThis.localStorage;
const origUrl = globalThis.URL;
const origWin = globalThis.window;
const origIdb = globalThis.indexedDB;

let transportDefaultBeforeFlight;

before(async () => {
    transportReg = await load('src/features/transport/domain/transport-registry.ts');
    transportReg.TransportRegistry.register({ id: 'bus', labelKey: 't.bus', icon: '🚌', available: true });
    transportDefaultBeforeFlight = transportReg.TransportRegistry.getDefault();
    hotelPlaceSync = await load('src/features/itinerary/domain/hotel-place-sync.helper.ts');
    offlinePkg = await load('src/services/offline-package.service.ts');
    offStorage = await load('src/services/offline-package-storage.helper.ts');
    cloudCfg = await load('src/services/cloud-db-config.helper.ts');
    hotelFilters = await load('src/features/hotel/ui/hotel-filters.helper.ts');
    hotelCardDetails = await load('src/features/hotel/ui/hotel-card-details.renderer.ts');
    biCatalog = await load('src/services/bilingual-catalog.service.ts');
    biStore = await load('src/services/bilingual-store.service.ts');
    routeHelper = await load('src/features/itinerary/domain/route.helper.ts');
    offSchematic = await load('src/features/map/ui/offline-schematic.renderer.ts');
    tripMapRenderer = await load('src/features/map/ui/trip-map.renderer.ts');
});

afterEach(() => {
    offlinePkg.clearOfflinePackageMemoryCache();
    biCatalog.clearBilingualCatalogCache();
    globalThis.localStorage = origStorage;
    globalThis.URL = origUrl;
    globalThis.window = origWin;
    globalThis.indexedDB = origIdb;
});

describe('hotel-place-sync, offline-package, cloud-db-config & hotel-filters/card-details branches', () => {
    it('covers hotel-place-sync create & toggle edge defaults', () => {
        const synced = hotelPlaceSync.syncHotelSelectionFromPlaces(
            [{ id: 'h-existing', name: 'Existing', selected: true }],
            { id: 'pl-new', name: 'New Stay', category: 'hotel', priceVnd: Number.NaN, rating: Number.NaN, area: '', address: '', highlight: '', images: undefined, lat: Number.NaN, lng: Number.NaN },
            true, 0, 0
        );
        assert.equal(synced.length, 2);
        assert.equal(synced[1].rating, '');

        // Same selected state early return + matching existing hotel
        const same = hotelPlaceSync.syncHotelSelectionFromPlaces(
            [{ id: 'h1', name: 'Stay A', selected: true }],
            { id: 'pl1', name: 'Stay A', category: 'hotel', priceVnd: 1000000, rating: 8.8, area: 'Center', address: '1 Main', highlight: 'Nice', images: ['https://a.jpg'], lat: 16.05, lng: 108.22 },
            true, 2, 1
        );
        assert.equal(same[0].selected, true);
    });

    it('covers offline-package undefined arrays, storage route sort & cloud-db-config prod/legacy branches', async () => {
        globalThis.URL = { createObjectURL: () => 'blob:x', revokeObjectURL() {} };
        const minPlan = { id: 'min1', request: { destination: 'Đà Nẵng', days: 1 }, hotels: undefined, places: undefined, itinerary: undefined };
        const sum = await offlinePkg.downloadTripOfflinePackage(minPlan, { fetchFn: async () => ({ ok: false }) });
        assert.equal(sum.imageCount, 0);
        const hyd = await offlinePkg.hydratePlanFromOfflinePackage(minPlan);
        assert.deepEqual(hyd.hotels, []);
        // Route coords multi-day sorting (anonymous_5 in offline-package-storage)
        const coords = offStorage.extractPlanRouteCoords({
            id: 'r1', request: { destination: 'Đà Nẵng', days: 3 },
            places: [
                { id: 'p2', name: 'P2', lat: 16.06, lng: 108.23, selected: true, days: [2] },
                { id: 'p1', name: 'P1', lat: 16.05, lng: 108.22, selected: true, days: [1] }
            ]
        });
        assert.equal(coords[0].day, 1);
        assert.equal(coords[1].day, 2);

        // cloud-db-config: prod hostname key, legacy `disabled`, sanitize sparse trip, empty tripId
        const mem = new Map();
        globalThis.localStorage = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k) };
        globalThis.window = { location: { hostname: 'mquandvr.github.io', search: '' } };
        mem.set('tp_firebase_cfg_v1', JSON.stringify({ databaseUrl: 'https://custom.firebaseio.com', disabled: true, lastSyncedAt: '' }));
        const prodCfg = cloudCfg.loadCloudDbConfig();
        assert.equal(prodCfg.isDisabled, true);
        cloudCfg.saveCloudDbConfig({ databaseUrl: 'https://custom2.firebaseio.com' });
        assert.equal(cloudCfg.encodeSafeTripKey(''), '');
        assert.equal(cloudCfg.normalizeCloudEndpoint(''), '');
        const norm = cloudCfg.extractTripsList({ trips: [{ id: 't1', headline: 'Trip', request: { destination: 'A', days: 1 }, itinerary: [] }] });
        assert.deepEqual(norm[0].flights, []);
        assert.deepEqual(norm[0].sources, []);
    });

    it('covers hotel-filters bilingual catalog search & grouping plus hotel-card-details empty/reviews branches', async () => {
        const cat = await biCatalog.syncDynamicBilingualCatalog('Đà Nẵng');
        biCatalog.patchCachedCatalogRegion('hotels', cat.destinationKey, [
            { id: 'hf1', name: { vi: 'Khách Sạn Biển', en: 'Ocean Breeze Hotel' }, area: { vi: 'Sơn Trà', en: 'Son Tra' }, address: { vi: '10 Võ Nguyên Giáp', en: '10 Vo Nguyen Giap' }, description: { vi: '', en: '' }, amenities: { vi: [], en: [] } }
        ]);
        const list = [
            { id: 'hf1', name: 'Khách Sạn Biển', stars: '4★', rating: '8.9/10', area: '', address: '', roomType: '', reason: '', amenities: undefined, highlights: undefined },
            { id: 'hf2', name: 'Low Rated', stars: '3★', rating: '7.0/10', area: 'Center', address: '12 Main (Near Beach)', propertyType: 'hostel' }
        ];
        const filtered = hotelFilters.filterAndSortHotels(list, {
            star: 'all', propType: 'hotels', minRating: '8.5', bedType: 'double', quick: 'pool', query: 'Ocean Breeze', sort: 'recommended'
        });
        assert.equal(filtered.length, 0);
        const byQuery = hotelFilters.filterAndSortHotels(list, { star: 'all', query: 'Ocean Breeze', sort: 'recommended' });
        assert.equal(byQuery.length, 1);
        const grouped = hotelFilters.groupHotelsByAddress(list);
        assert.ok(grouped.length >= 1);

        // hotel-card-details: blank/duplicate amenities -> empty string, reviews with open default & reviewCountLabel
        assert.equal(hotelCardDetails.renderGroupedAmenities(['', '  ', 'WiFi', 'wifi']), hotelCardDetails.renderGroupedAmenities(['WiFi']));
        assert.equal(hotelCardDetails.renderGroupedAmenities(['', '   ']), '');
        const revHtml = hotelCardDetails.renderReviews({
            id: 'h1', name: 'H', reviews: [{ author: 'A', comment: 'Great!', rating: 9 }], reviewCountLabel: '120 reviews'
        }, true);
        assert.match(revHtml, /<details class="tp-hotel-reviews" open>/);
        assert.match(revHtml, /120 reviews/);
        const links = hotelCardDetails.buildLiveHotelLinks({ id: 'h1', name: 'H' }, { request: { destination: 'Hue', adults: 0 } });
        assert.match(links.googleHotels, /adults=1|adults=2/);
    });
});

describe('remaining uncovered functions across transport-registry, route, schematic, trip-map.renderer & bilingual-store', () => {
    it('covers transport-registry fallback, route returnToHotel duplicate stop, offline-schematic valid places, trip-map.renderer offline blob filter & bilingual-store tx.onerror', async () => {
        // transport-registry default fallback when flight was not registered yet
        assert.equal(transportDefaultBeforeFlight.id, 'bus');

        // route.helper repeat hotel stop on same day (L175 anonymous_13)
        const hStop = { id: 'h1', name: 'Hotel', category: 'hotel', lat: 16.05, lng: 108.22, selected: true, days: [1] };
        const pStop = { id: 'p1', name: 'Park', category: 'play', lat: 16.06, lng: 108.23, selected: true, days: [1] };
        const days = routeHelper.buildItineraryFromRoutes(
            { id: 'rt1', request: { destination: 'Đà Nẵng', departDate: '2026-06-01', returnDate: '2026-06-01', days: 1, adults: 2, children: 0 }, hotels: [], places: [hStop, pStop], itinerary: [], flights: [] },
            [{ day: 1, stops: [hStop, pStop, hStop], legs: [{ from: hStop, to: pStop, distanceKm: 2, durationMin: 10, mode: 'car', estimatedCostVnd: 50000 }, { from: pStop, to: hStop, distanceKm: 2, durationMin: 10, mode: 'car', estimatedCostVnd: 50000 }], totalDistanceKm: 4, totalDurationMin: 20 }],
            'vi'
        );
        assert.equal(days[0].blocks.length, 3);

        // offline-schematic with activeDay=0 (all places) & valid coords (L73 anonymous_7)
        const svg = offSchematic.renderOfflineRouteSchematic({
            places: [hStop, pStop],
            routes: [{ day: 1, stops: [hStop, pStop], legs: [], totalDistanceKm: 2, totalDurationMin: 10 }],
            activeDay: 0,
            focusedPlaceId: 'p1',
            width: 600,
            height: 400
        });
        assert.match(svg, /<svg/);

        // trip-map.renderer offline popup image filter (L105 anonymous_9)
        const popHtml = tripMapRenderer.renderTripMapPopup(
            { id: 'p1', name: 'Beach', category: 'play', lat: 16.06, lng: 108.23, images: ['https://remote.jpg', 'blob:local-1'] },
            'Đà Nẵng', true, 'vi'
        );
        assert.match(popHtml, /blob:local-1/);

        // bilingual-store clearAllBilingualRegions tx.onerror (L140)
        globalThis.indexedDB = {
            open() {
                const req = {};
                queueMicrotask(() => {
                    req.result = {
                        objectStoreNames: { contains: () => true },
                        createObjectStore: () => {},
                        close: () => {},
                        transaction() {
                            const tx = { objectStore: () => ({ clear() {} }) };
                            queueMicrotask(() => tx.onerror?.());
                            return tx;
                        }
                    };
                    req.onsuccess?.();
                });
                return req;
            }
        };
        await biStore.clearAllBilingualRegions();
    });
});
