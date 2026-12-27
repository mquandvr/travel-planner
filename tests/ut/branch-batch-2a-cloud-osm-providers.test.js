const { describe, it, before, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const load = rel => loadTsModule(path.join(ROOT, rel));

let cloudDb;
let dbSvc;
let osmDest;
let providers;
let imgSync;
let uiPrefs;

const origFetch = globalThis.fetch;
const origNav = globalThis.navigator;
const origPerf = globalThis.performance;
const origBc = globalThis.BroadcastChannel;
const origStorage = globalThis.localStorage;
const origConsoleWarn = console.warn;

before(async () => {
    cloudDb = await load('src/services/cloud-db.service.ts');
    dbSvc = await load('src/services/db.service.ts');
    osmDest = await load('src/features/itinerary/infrastructure/osm-destination.service.ts');
    providers = await load('src/services/place-image-providers.helper.ts');
    imgSync = await load('src/features/itinerary/ui/controllers/place-image-sync.controller.ts');
    uiPrefs = await load('src/core/ui/ui-preferences.store.ts');
});

afterEach(() => {
    cloudDb.resetCloudSyncDiffCache();
    osmDest.clearOsmDestinationCache();
    globalThis.fetch = origFetch;
    if (origNav === undefined) delete globalThis.navigator;
    else Object.defineProperty(globalThis, 'navigator', { value: origNav, configurable: true, writable: true });
    Object.defineProperty(globalThis, 'performance', { value: origPerf, configurable: true, writable: true });
    globalThis.BroadcastChannel = origBc;
    globalThis.localStorage = origStorage;
    console.warn = origConsoleWarn;
});

describe('cloud-db.service.ts & db.service.ts remaining lines & branches', () => {
    it('covers >512KB payload warn, missing performance, HTTP 404/405/500 snippets, non-Error throws & db BroadcastChannel catch', async () => {
        // db.service getChannel() BroadcastChannel constructor throw (DA 19-20)
        globalThis.BroadcastChannel = class { constructor() { throw new Error('bc denied'); } };
        const unsub = dbSvc.subscribeSync(() => {});
        assert.equal(typeof unsub, 'function');
        unsub();

        console.warn = () => {};
        Object.defineProperty(globalThis, 'performance', { value: undefined, configurable: true, writable: true });

        // > 512KB single trip hits CLOUD_PAYLOAD_CHUNK_THRESHOLD_BYTES + CLOUD_PAYLOAD_WARN_BYTES
        let putCount = 0;
        globalThis.fetch = async (url, init) => {
            putCount++;
            if (url.includes('/_meta')) return { ok: false, status: 405, statusText: 'Method Not Allowed', text: async () => '' };
            if (init?.method === 'PUT') return { ok: true, status: 200, text: async () => '{}' };
            return { ok: false, status: 500, statusText: '', text: async () => '' };
        };
        const hugeTrip = {
            id: `huge-${'a'.repeat(530_000)}`,
            request: { origin: 'Hanoi', destination: 'Da Nang', departDate: '2026-06-01', returnDate: '2026-06-02', days: 2, adults: 1, children: 0 },
            hotels: [], places: [], itinerary: [], flights: []
        };
        await cloudDb.pushTripsToCloud([hugeTrip]);
        assert.ok(putCount >= 1);

        // pullTripsFromCloud HTTP 500 with empty statusText & empty snippet -> 'Request failed'
        const pulledFail = await cloudDb.pullTripsFromCloud();
        assert.equal(pulledFail, null);

        // pushTripsToCloud when fetch fails with non-Error primitive & HTTP error w/ empty text
        cloudDb.resetCloudSyncDiffCache();
        globalThis.fetch = async () => ({ ok: false, status: 503, statusText: '', text: async () => '' });
        const pushedFail = await cloudDb.pushTripsToCloud([{ id: 't-fail', request: { destination: 'Da Nang', days: 1 }, hotels: [], places: [], itinerary: [], flights: [] }]);
        assert.equal(pushedFail, false);

        cloudDb.resetCloudSyncDiffCache();
        globalThis.fetch = async () => { throw ''; };
        assert.equal(await cloudDb.pushTripsToCloud([{ id: 't-throw', request: { destination: 'Da Nang', days: 1 }, hotels: [], places: [], itinerary: [], flights: [] }]), false);

        // Missing global fetch -> returns false
        globalThis.fetch = undefined;
        assert.equal(await cloudDb.pushTripsToCloud([]), false);
    });
});

describe('osm-destination.service.ts edge branches', () => {
    it('covers short query, offline, abort, non-ok, NaN coords, debounce & Overpass fallback branches', async () => {
        assert.equal(await osmDest.geocodeDestinationWithNominatim('a'), null);

        Object.defineProperty(globalThis, 'navigator', { value: { onLine: false }, configurable: true, writable: true });
        assert.equal(await osmDest.geocodeDestinationWithNominatim('Da Nang'), null);

        Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true, writable: true });
        const ac = new AbortController();
        ac.abort();
        let now = 20_000;
        const tick = () => { now += 2000; return now; };
        assert.equal(await osmDest.geocodeDestinationWithNominatim('Hue', { signal: ac.signal, nowFn: tick }), null);

        // non-ok & invalid coords & missing display_name fallback + global fetch default
        globalThis.fetch = async () => ({ ok: false, json: async () => [] });
        assert.equal(await osmDest.geocodeDestinationWithNominatim('Hoi An', { nowFn: tick }), null);
        assert.equal(await osmDest.geocodeDestinationWithNominatim('Nha Trang', { nowFn: tick, fetchFn: async () => ({ ok: true, json: async () => ({}) }) }), null);
        assert.equal(await osmDest.geocodeDestinationWithNominatim('Dalat', { nowFn: tick, fetchFn: async () => ({ ok: true, json: async () => [{ lat: 'bad', lon: 'bad' }] }) }), null);

        const okGeo = await osmDest.geocodeDestinationWithNominatim('Vung Tau', {
            nowFn: tick,
            fetchFn: async () => ({ ok: true, json: async () => [{ lat: '10.35', lon: '107.08' }] })
        });
        assert.equal(okGeo.displayName, 'Vung Tau');

        // debouncedGeocodeDestination cancels previous pending timer
        const pFirst = osmDest.debouncedGeocodeDestination('Sapa', { debounceMs: 5, nowFn: tick, fetchFn: async () => ({ ok: true, json: async () => [] }) });
        const pSecond = osmDest.debouncedGeocodeDestination('Sapa', { debounceMs: 5, nowFn: tick, fetchFn: async () => ({ ok: true, json: async () => [] }) });
        const [r1, r2] = await Promise.all([pFirst, pSecond]);
        assert.equal(r1, null);
        assert.equal(r2, null);

        // fetchDestinationPlacesOverpass: no center, offline with fallbackCenter, empty elements
        const noCenter = await osmDest.fetchDestinationPlacesOverpass('NoWhereCity', {
            nowFn: tick,
            fetchFn: async () => ({ ok: true, json: async () => [] })
        });
        assert.equal(noCenter.source, 'fallback');
        assert.equal(noCenter.center, null);

        Object.defineProperty(globalThis, 'navigator', { value: { onLine: false }, configurable: true, writable: true });
        const offRes = await osmDest.fetchDestinationPlacesOverpass('OfflineCity', {
            fallbackCenter: { lat: 16.05, lng: 108.22 },
            fallbackPlaces: [{ id: 'fb1', name: 'FB', category: 'play' }],
            fallbackHotels: [{ id: 'fh1', name: 'FH' }]
        });
        assert.equal(offRes.source, 'fallback');
        assert.equal(offRes.places.length, 1);

        Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true, writable: true });
        globalThis.fetch = async () => ({ ok: true, json: async () => ({ elements: [] }) });
        const emptyOverpass = await osmDest.fetchDestinationPlacesOverpass('EmptyCity', { fallbackCenter: { lat: 16.05, lng: 108.22 } });
        assert.equal(emptyOverpass.source, 'fallback');
    });
});

describe('place-image-providers.helper.ts & place-image-sync.controller.ts edge branches', () => {
    it('covers thumbWidth<=0 (data-saver off), non-ok responses, invalid QIDs, Mapillary fallbacks & single-place catch', async () => {
        // Save imageQuality='text_only' to trigger thumbWidth <= 0 across all 4 Wikimedia/Wikipedia functions
        const ls = new Map();
        globalThis.localStorage = { getItem: k => ls.get(k) ?? null, setItem: (k, v) => ls.set(k, String(v)), removeItem: k => ls.delete(k) };
        uiPrefs.saveUiPreferences({ imageQuality: 'text_only' });
        const dummyFetch = async () => ({ ok: true, json: async () => ({}) });
        assert.deepEqual(await providers.fetchWikimediaCommonsByTitle('File:A.jpg', dummyFetch), []);
        assert.deepEqual(await providers.geosearchWikimediaCommons(16, 108, dummyFetch), []);
        assert.deepEqual(await providers.searchWikimediaCommons('bridge', dummyFetch), []);
        assert.deepEqual(await providers.fetchWikipediaPageImage({ lang: 'en', titleOrQuery: 'X', isExactTitle: true, doFetch: dummyFetch }), []);

        uiPrefs.saveUiPreferences({ imageQuality: 'balanced' });
        const failFetch = async () => ({ ok: false, json: async () => ({}) });
        assert.deepEqual(await providers.fetchWikimediaCommonsByTitle('File:A.jpg', failFetch), []);
        assert.deepEqual(await providers.fetchWikidataP18Image('INVALID', dummyFetch), []);
        assert.deepEqual(await providers.fetchWikidataP18Image('Q123', failFetch), []);
        assert.deepEqual(await providers.searchWikidataEntityImages('  ', { name: 'X' }, dummyFetch), []);
        assert.deepEqual(await providers.searchWikidataEntityImages('Dragon Bridge', { name: 'Dragon Bridge' }, async () => ({
            ok: true,
            json: async () => ({ search: [{ id: 'BAD', label: 'x' }, { id: 'Q10', label: 'Dragon Bridge', description: 'Da Nang' }] })
        })), []);

        // Mapillary: empty token, non-ok, thumb_256_url fallback, duplicate & maxCount cap
        assert.deepEqual(await providers.fetchMapillaryStreetPhoto(16, 108, '', dummyFetch), []);
        assert.deepEqual(await providers.fetchMapillaryStreetPhoto(16, 108, 'tok', failFetch), []);
        const mapUrls = await providers.fetchMapillaryStreetPhoto(16, 108, 'tok', async () => ({
            ok: true,
            json: async () => ({
                data: [
                    { thumb_256_url: 'https://scontent.mapillary.com/a.jpg' },
                    { thumb_256_url: 'https://scontent.mapillary.com/a.jpg' },
                    { thumb_1024_url: 'https://scontent.mapillary.com/b.jpg' },
                    { thumb_1024_url: 'https://scontent.mapillary.com/c.jpg' }
                ]
            })
        }), undefined, 2);
        assert.equal(mapUrls.length, 2);

        // place-image-sync enrichSinglePlaceImage catch (DA 174-175) when renderView throws + plan changed guard
        Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true, writable: true });
        globalThis.fetch = async () => ({
            ok: true,
            json: async () => ({
                query: { pages: { '1': { title: 'My Khe Beach Da Nang', imageinfo: [{ url: 'https://upload.wikimedia.org/wikipedia/commons/1/11/My_Khe_Beach_Da_Nang.jpg' }] } } }
            })
        });
        let renderCalled = 0;
        const viewErr = {
            _plan: { id: 'p-sync', request: { destination: '' }, places: [{ id: 'pl-x', name: 'My Khe Beach', category: 'play', imageUrl: '', images: [] }], hotels: [], itinerary: [] },
            getPlaces() { return this._plan.places; },
            persistPlan(p) { this._plan = p; },
            recomputeRoutes() {},
            renderView() { renderCalled++; throw new Error('sync render fail'); },
            dispatchEvent() {}
        };
        await imgSync.enrichSinglePlaceImage(viewErr, 'pl-x');
        assert.equal(renderCalled, 1);
        assert.ok(viewErr._plan.places[0].images.length >= 1);
    });
});
