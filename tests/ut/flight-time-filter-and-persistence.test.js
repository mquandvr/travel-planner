'use strict';

const { afterEach, before, test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
let flightFilterMod;
let dataTransferMod;
let idbStoreMod;
let boundsHelperMod;

before(async () => {
    flightFilterMod = await loadTsModule(path.join(ROOT, 'src/features/transport/domain/flight-time-filter.helper.ts'));
    dataTransferMod = await loadTsModule(path.join(ROOT, 'src/features/trip-history/domain/data-transfer.ts'));
    idbStoreMod = await loadTsModule(path.join(ROOT, 'src/features/map/infrastructure/map-tile-indexeddb.store.ts'));
    boundsHelperMod = await loadTsModule(path.join(ROOT, 'src/features/map/domain/map-tile-bounds.helper.ts'));
});

const origIndexedDb = globalThis.indexedDB;
const origCaches = globalThis.caches;

afterEach(() => {
    if (origIndexedDb === undefined) delete globalThis.indexedDB;
    else globalThis.indexedDB = origIndexedDb;
    if (origCaches === undefined) delete globalThis.caches;
    else globalThis.caches = origCaches;
});

function makeFlight(overrides = {}) {
    return {
        id: 'fl-1',
        airline: 'Vietnam Airlines',
        airlineCode: 'VN',
        flightNumber: 'VN 522',
        departureTime: '08:00',
        arrivalTime: '12:00',
        duration: '4h',
        stops: 'Bay thẳng',
        cabin: 'Economy',
        estimatedPriceVnd: 5_000_000,
        bookingUrl: 'https://example.com',
        reason: 'Hành lý ký gửi 23kg',
        badge: '',
        selected: false,
        ...overrides
    };
}

function makePlan(overrides = {}) {
    return {
        id: 'trip-1',
        mode: 'live',
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-02T00:00:00.000Z',
        headline: 'HCM -> Shanghai',
        summary: '',
        notebookSummary: '',
        request: {
            origin: 'TP. Hồ Chí Minh',
            destination: 'Thượng Hải',
            departDate: '2027-02-07',
            returnDate: '2027-02-13',
            days: 7,
            adults: 2,
            children: 0,
            flightCabin: 'Economy',
            flightTime: 'any',
            directOnly: false,
            flightNotes: '',
            hotelStars: '4',
            hotelArea: '',
            hotelAmenities: '',
            hotelBudget: '',
            tripStyle: 'balanced',
            extraNotes: '',
            lang: 'vi'
        },
        flights: [],
        returnFlights: [],
        trains: [],
        returnTrains: [],
        hotels: [],
        places: [],
        itinerary: [],
        budget: { currency: 'VND', totalVnd: 0, perPersonVnd: 0, items: [] },
        checklist: [],
        sources: [],
        ...overrides
    };
}

test('flight-time-filter helper unifies classification and counts (fixes 4 vs 3 mismatch)', () => {
    const {
        classifyFlightStops,
        classifyFlightTimeWindow,
        countFlightsByTimeWindow,
        filterAndSortFlights,
        filterFlightsIgnoringTimeWindow,
        hasFlightCheckedBaggage,
        normalizeFlightTimeFilter
    } = flightFilterMod;
    assert.equal(normalizeFlightTimeFilter('morning'), 'morning');
    assert.equal(normalizeFlightTimeFilter('EVENING'), 'evening');
    assert.equal(normalizeFlightTimeFilter('any'), 'all');
    assert.equal(normalizeFlightTimeFilter(''), 'all');
    assert.equal(normalizeFlightTimeFilter(null), 'all');
    assert.equal(normalizeFlightTimeFilter('invalid-slot'), 'all');

    assert.equal(classifyFlightStops('Bay thẳng'), 'direct');
    assert.equal(classifyFlightStops('Direct'), 'direct');
    assert.equal(classifyFlightStops('1 điểm dừng'), '1stop');

    assert.equal(classifyFlightTimeWindow('01:15'), 'early');
    assert.equal(classifyFlightTimeWindow('06:00'), 'morning');
    assert.equal(classifyFlightTimeWindow('10:59'), 'morning');
    assert.equal(classifyFlightTimeWindow('11:00'), 'afternoon');
    assert.equal(classifyFlightTimeWindow('17:59'), 'afternoon');
    assert.equal(classifyFlightTimeWindow('18:00'), 'evening');
    assert.equal(classifyFlightTimeWindow('invalid'), 'afternoon');

    assert.equal(hasFlightCheckedBaggage('23kg checked'), true);
    assert.equal(hasFlightCheckedBaggage('7kg xách tay'), false);

    // 4 morning flights overall, only 3 are direct flights (reproduces 4 vs 3 mismatch)
    const flights = [
        makeFlight({ id: 'e1', departureTime: '01:15', stops: 'Bay thẳng', estimatedPriceVnd: 4_000_000 }),
        makeFlight({ id: 'm1', departureTime: '06:30', stops: 'Bay thẳng', estimatedPriceVnd: 5_200_000 }),
        makeFlight({ id: 'm2', departureTime: '08:15', stops: 'Bay thẳng', airline: 'China Eastern Airlines', estimatedPriceVnd: 4_800_000 }),
        makeFlight({ id: 'm3', departureTime: '09:45', stops: 'Bay thẳng', cabin: 'Economy', estimatedPriceVnd: 5_500_000 }),
        makeFlight({ id: 'm4', departureTime: '10:20', stops: '1 điểm dừng', estimatedPriceVnd: 3_900_000 }),
        makeFlight({ id: 'a1', departureTime: '13:10', stops: 'Bay thẳng', reason: 'Chỉ xách tay 7kg', estimatedPriceVnd: 4_200_000 }),
        makeFlight({ id: 'v1', departureTime: '20:30', stops: 'Bay thẳng', cabin: 'Business', estimatedPriceVnd: 12_000_000 })
    ];

    const stateDirect = { sort: 'best', stops: 'direct', airlines: [], timeWindow: 'morning' };
    const countsDirect = countFlightsByTimeWindow(flights, stateDirect);
    assert.equal(countsDirect.morning, 3);
    assert.equal(countsDirect.morning, filterAndSortFlights(flights, { ...stateDirect, timeWindow: 'morning' }).length);
    assert.equal(countsDirect.all, filterAndSortFlights(flights, { ...stateDirect, timeWindow: 'all' }).length);
    assert.equal(countsDirect.early, filterAndSortFlights(flights, { ...stateDirect, timeWindow: 'early' }).length);
    assert.equal(countsDirect.afternoon, filterAndSortFlights(flights, { ...stateDirect, timeWindow: 'afternoon' }).length);
    assert.equal(countsDirect.evening, filterAndSortFlights(flights, { ...stateDirect, timeWindow: 'evening' }).length);

    // Resetting to 'all' (Mọi khung giờ) returns all matching flights regardless of previous window
    const allReset = filterAndSortFlights(flights, { sort: 'cheapest', stops: 'all', airlines: [], timeWindow: 'all' });
    assert.equal(allReset.length, flights.length);
    assert.equal(allReset[0].id, 'm4');

    // Airline (single fallback), cabin, and checked bag filters stay synchronized with time counts
    const filteredBag = filterFlightsIgnoringTimeWindow(flights, {
        sort: 'best', stops: 'all', airline: 'Vietnam Airlines', cabin: 'Economy', hasCheckedBag: true, timeWindow: 'all'
    });
    assert.equal(filteredBag.some(f => f.id === 'a1'), false);
    assert.equal(filteredBag.some(f => f.id === 'm2'), false);
    assert.equal(filteredBag.some(f => f.id === 'v1'), false);
    assert.equal(countFlightsByTimeWindow(flights, {
        sort: 'best', stops: 'all', airline: 'Vietnam Airlines', cabin: 'Economy', hasCheckedBag: true, timeWindow: 'morning'
    }).morning, 3);

    // Null/undefined flights list handled safely
    assert.deepEqual(filterAndSortFlights(undefined, { sort: 'best', stops: 'all', timeWindow: 'all' }), []);
});

test('mergeTrips preserves local/IndexedDB flight candidates when cloud copy is stripped', () => {
    const { mergeTrips, preserveFlightCandidatesOnMerge } = dataTransferMod;
    const outFlights = [
        makeFlight({ id: 'out-1', selected: false }),
        makeFlight({ id: 'out-2', selected: true }),
        makeFlight({ id: 'out-3', selected: false }),
        makeFlight({ id: 'out-4', selected: false })
    ];
    const retFlights = [
        makeFlight({ id: 'ret-1', selected: false }),
        makeFlight({ id: 'ret-2', selected: false }),
        makeFlight({ id: 'ret-3', selected: true })
    ];
    const localRich = makePlan({
        updatedAt: '2026-12-02T00:00:00.000Z',
        flights: outFlights,
        returnFlights: retFlights,
        trains: [makeFlight({ id: 'tr-1' }), makeFlight({ id: 'tr-2' })],
        returnTrains: [makeFlight({ id: 'rtr-1' }), makeFlight({ id: 'rtr-2' })]
    });
    const cloudStrippedNewer = makePlan({
        updatedAt: '2026-12-03T00:00:00.000Z',
        flights: [makeFlight({ id: 'out-3', selected: true })],
        returnFlights: [makeFlight({ id: 'ret-new', selected: true })],
        trains: [],
        returnTrains: []
    });

    const merged = mergeTrips([localRich], [cloudStrippedNewer]);
    assert.equal(merged.length, 1);
    assert.equal(merged[0].flights.length, 4);
    assert.equal(merged[0].flights.find(f => f.id === 'out-3')?.selected, true);
    assert.equal(merged[0].flights.find(f => f.id === 'out-2')?.selected, false);
    assert.equal(merged[0].returnFlights.length, 4);
    assert.equal(merged[0].returnFlights[0].id, 'ret-new');
    assert.equal(merged[0].returnFlights[0].selected, true);
    assert.equal(merged[0].trains.length, 2);
    assert.equal(merged[0].returnTrains.length, 2);

    // Local newer merged with stripped older incoming also preserves candidates
    const mergedReverse = mergeTrips([cloudStrippedNewer], [localRich]);
    assert.equal(mergedReverse[0].flights.length, 4);

    // Different route or departDate does not merge stale candidates
    const diffRoute = makePlan({
        updatedAt: '2026-12-04T00:00:00.000Z',
        request: { ...localRich.request, destination: 'Đà Nẵng' },
        flights: [makeFlight({ id: 'dad-1', selected: true })]
    });
    assert.equal(preserveFlightCandidatesOnMerge(localRich, diffRoute).flights.length, 1);

    const diffDate = makePlan({
        updatedAt: '2026-12-04T00:00:00.000Z',
        request: { ...localRich.request, departDate: '2027-03-01', returnDate: '2027-03-05' },
        flights: [makeFlight({ id: 'new-1', selected: true })],
        returnFlights: [makeFlight({ id: 'new-ret', selected: true })]
    });
    const preservedDiffDate = preserveFlightCandidatesOnMerge(localRich, diffDate);
    assert.equal(preservedDiffDate.flights.length, 1);
    assert.equal(preservedDiffDate.returnFlights[0].id, 'new-ret');

    // Incoming with no selected flight keeps local list; undefined lists return cleanly
    const incNoSel = makePlan({
        updatedAt: '2026-12-03T00:00:00.000Z',
        flights: [makeFlight({ id: 'out-1', selected: false })],
        returnFlights: undefined
    });
    assert.equal(preserveFlightCandidatesOnMerge(localRich, incNoSel).flights.length, 4);
    assert.equal(preserveFlightCandidatesOnMerge(makePlan({ flights: undefined }), makePlan({ flights: undefined })).flights.length, 0);
    assert.equal(preserveFlightCandidatesOnMerge(makePlan({ request: undefined }), makePlan({ request: undefined })).flights.length, 0);
    assert.equal(preserveFlightCandidatesOnMerge(
        makePlan({ request: { ...localRich.request, origin: '', destination: '', departDate: '', returnDate: '' } }),
        makePlan({ request: { ...localRich.request, origin: '', destination: '', departDate: '', returnDate: '' } })
    ).flights.length, 0);
    assert.equal(mergeTrips([localRich], [makePlan({ id: 'brand-new', updatedAt: '2026-12-01T00:00:00.000Z' })]).length, 2);
    assert.equal(mergeTrips([localRich], [makePlan({ updatedAt: '2026-12-01T00:00:00.000Z', flights: [makeFlight({ id: 'old-1' })] })])[0].flights.length, 4);
});

test('map tile IndexedDB store bumps version to v2 and invalidates legacy watermark cache', async () => {
    const { OFFLINE_MAPS_DB_VERSION, TILE_CACHE_API, readTileBlobFromStores } = idbStoreMod;
    const { buildLocalizedTileUrl } = boundsHelperMod;
    assert.ok(OFFLINE_MAPS_DB_VERSION >= 2);
    assert.equal(TILE_CACHE_API, 'tp-map-tiles-v2');
    assert.equal(buildLocalizedTileUrl(12, 100, 200, 'vi', false, true), 'https://tile.openstreetmap.org/12/100/200.png');
    assert.equal(buildLocalizedTileUrl(12, 100, 200, 'vi', false, false, 'https://worker.example'), 'https://worker.example/api/map-tile/12/100/200.png?lang=vi');

    const deletedStores = [];
    const createdStores = [];
    const deletedCaches = [];
    const existingStores = new Set(['tiles', 'regions']);

    const fakeDb = {
        objectStoreNames: { contains: name => existingStores.has(name) },
        deleteObjectStore: name => { deletedStores.push(name); existingStores.delete(name); },
        createObjectStore: name => { createdStores.push(name); existingStores.add(name); },
        transaction: () => ({
            objectStore: () => ({ get: () => { const r = {}; queueMicrotask(() => r.onsuccess?.()); return r; } }),
            onabort: null
        }),
        close: () => {}
    };

    globalThis.caches = {
        delete: async name => { deletedCaches.push(name); return true; },
        open: async () => ({ match: async () => undefined })
    };
    globalThis.indexedDB = {
        open: (_name, version) => {
            assert.equal(version, OFFLINE_MAPS_DB_VERSION);
            const req = { result: fakeDb };
            queueMicrotask(() => {
                req.onupgradeneeded?.({ oldVersion: 1 });
                req.onsuccess?.();
            });
            return req;
        }
    };

    await readTileBlobFromStores('vi/12/100/200');
    assert.deepEqual(deletedCaches, ['tp-map-tiles-v1']);
    assert.deepEqual(deletedStores, ['tiles', 'regions']);
    assert.deepEqual(createdStores, ['tiles', 'regions']);

    // Rejecting caches.delete during upgrade is swallowed safely
    globalThis.caches = {
        delete: async () => { throw new Error('cache-delete-failed'); },
        open: async () => ({ match: async () => undefined })
    };
    await readTileBlobFromStores('vi/12/100/200');
});
