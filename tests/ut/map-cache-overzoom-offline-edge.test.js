const { describe, it, before, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const load = rel => loadTsModule(path.join(ROOT, rel));

let tileCache;
let overzoom;
let precache;
let offlineUi;
let smartTiles;
let tileBounds;
let vpBounds;
let mapIndex;

const origUrl = globalThis.URL;
const origDoc = globalThis.document;
const origImage = globalThis.Image;
const origCreateBitmap = globalThis.createImageBitmap;
const origWin = globalThis.window;
const origNav = globalThis.navigator;
const origFetch = globalThis.fetch;

before(async () => {
    tileCache = await load('src/features/map/infrastructure/map-tile-cache.service.ts');
    overzoom = await load('src/features/map/infrastructure/map-tile-overzoom.helper.ts');
    precache = await load('src/features/map/infrastructure/map-tile-precache.helper.ts');
    offlineUi = await load('src/features/map/ui/map-offline-ui.helper.ts');
    smartTiles = await load('src/features/map/domain/map-smart-tiles.helper.ts');
    tileBounds = await load('src/features/map/domain/map-tile-bounds.helper.ts');
    vpBounds = await load('src/features/map/domain/map-viewport-bounds.helper.ts');
    mapIndex = await load('src/features/map/index.ts');
});

afterEach(async () => {
    await tileCache.clearMapTileCache();
    overzoom.clearOverzoomTileCache();
    globalThis.URL = origUrl;
    globalThis.document = origDoc;
    globalThis.Image = origImage;
    globalThis.createImageBitmap = origCreateBitmap;
    globalThis.window = origWin;
    if (origNav === undefined) delete globalThis.navigator;
    else Object.defineProperty(globalThis, 'navigator', { value: origNav, configurable: true, writable: true });
    globalThis.fetch = origFetch;
});

describe('map domain helpers edge branches (smart-tiles, tile-bounds, viewport-bounds)', () => {
    it('covers invalid coords, diagonal outliers, antimeridian wrap, and cap truncation', () => {
        assert.equal(smartTiles.computeParentTileLookup(Number.NaN, 1, 1, 1), null);
        assert.equal(smartTiles.computeParentTileLookup(5, 1, 1, 0), null);
        assert.equal(smartTiles.findNearestParentLookupInIndex(new Map(), Number.NaN, 1, 1, 2), null);

        // Diagonal outliers where no point is within 1.35 of median (lat=10, lng=20)
        const diag = [{ lat: 0, lng: 20 }, { lat: 10, lng: 100 }, { lat: 20, lng: 0 }];
        const vp = vpBounds.computeFitViewport(diag, { width: 400, height: 300, padX: 40, padY: 40, fallbackLat: 16, fallbackLng: 108 });
        assert.equal(vp.zoom, 11);
        const smartDiag = smartTiles.enumerateSmartTripTiles(diag, { overviewZooms: [], detailZooms: [10, 11], maxTiles: 3 });
        assert.equal(smartDiag.length, 3);

        // Duplicate tile dedupe between overview & detail + cap break
        const dup = smartTiles.enumerateSmartTripTiles([{ lat: 16.05, lng: 108.2 }], {
            overviewZooms: [12],
            detailZooms: [12, 13],
            maxTiles: 2
        });
        assert.equal(dup.length, 2);

        // Antimeridian wrap (bounds minLng > maxLng and point near 179.99)
        const antiBounds = { minLat: -1, maxLat: 1, minLng: 179.9, maxLng: -179.9 };
        const antiTiles = tileBounds.enumerateTilesForBounds(antiBounds, [6, 6], 20);
        assert.ok(antiTiles.length > 0);
        const antiSmart = smartTiles.enumerateSmartTripTiles([{ lat: 0, lng: 179.999 }], {
            overviewZooms: [],
            detailZooms: [8],
            detailRadiusKm: 50,
            maxTiles: 5
        });
        assert.ok(antiSmart.length > 0);

        // parseTileKey 3-part key with and without expectedLang
        const dnTile = tileBounds.latLngToTileXY(16.05, 108.2, 12);
        const dnKey = `12/${dnTile.x}/${dnTile.y}`;
        const sizes = new Map([[dnKey, 100], [`vi/${dnKey}`, 200], ['bad', 50]]);
        const b = tileBounds.computePaddedBounds([{ lat: 16.05, lng: 108.2 }], 2);
        const keysAll = tileBounds.filterCachedKeysInBounds(sizes, b, 11, 13);
        assert.ok(keysAll.includes(dnKey));
        const keysEn = tileBounds.filterCachedKeysInBounds(sizes, b, 11, 13, 'en');
        assert.equal(keysEn.length, 0);
    });
});

describe('map-tile-overzoom.helper.ts canvas, Image fallback, eviction & errors', () => {
    it('evicts > 180 overzoom entries, falls back from createImageBitmap to Image & toDataURL, and handles errors', async () => {
        const revoked = [];
        globalThis.URL = {
            createObjectURL: () => `blob:oz-${Math.random().toString(36).slice(2)}`,
            revokeObjectURL: u => {
                revoked.push(u);
                if (revoked.length === 1) throw new Error('revoke ignored');
            }
        };
        let toBlobMode = 'ok';
        let ctxNull = false;
        let throwDataUrl = false;
        globalThis.document = {
            createElement: () => ({
                width: 0,
                height: 0,
                getContext: () => ctxNull ? null : ({ drawImage() {}, imageSmoothingEnabled: false, imageSmoothingQuality: '' }),
                toBlob: toBlobMode === 'missing' ? undefined : cb => {
                    if (toBlobMode === 'throw') throw new Error('toBlob boom');
                    if (toBlobMode === 'empty') cb(new Blob([]));
                    else cb(new Blob(['png']));
                },
                toDataURL: () => {
                    if (throwDataUrl) throw new Error('tainted');
                    return 'data:image/png;base64,AA';
                }
            })
        };

        // 1) createImageBitmap with zero width/height and throwing close()
        globalThis.createImageBitmap = async () => ({ width: 0, height: 0, close() { throw new Error('close err'); } });
        const lookup = { parentZ: 12, parentX: 1, parentY: 1, parentKey: '12/1/1', deltaZ: 1, cropX: 0, cropY: 0, cropSize: 0.5 };
        const blob = new Blob(['tile']);

        // Fill 181 entries to trigger eviction at 180
        for (let i = 0; i < 181; i++) {
            const url = await overzoom.renderOverzoomTileUrl(`13/${i}/1`, blob, lookup);
            assert.match(url, /^blob:oz-/);
        }
        assert.ok(revoked.length >= 1);

        // 2) createImageBitmap fails -> falls back to Image() with zero naturalWidth -> width fallback, toBlob throws -> toDataURL
        globalThis.createImageBitmap = async () => { throw new Error('decode fail'); };
        toBlobMode = 'throw';
        globalThis.Image = class FakeImage {
            constructor() { this.naturalWidth = 0; this.width = 0; this.naturalHeight = 0; this.height = 0; }
            set src(_v) { queueMicrotask(() => this.onload && this.onload()); }
        };
        const uData = await overzoom.renderOverzoomTileUrl('13/999/1', blob, lookup);
        assert.equal(uData, 'data:image/png;base64,AA');

        // 3) toBlob returns empty & toDataURL throws -> returns null
        toBlobMode = 'empty';
        throwDataUrl = true;
        assert.equal(await overzoom.renderOverzoomTileUrl('13/998/1', blob, lookup), null);

        // 4) ctx is null -> returns null
        ctxNull = true;
        assert.equal(await overzoom.renderOverzoomTileUrl('13/997/1', blob, lookup), null);
        ctxNull = false;

        // 5) Image onerror -> returns null
        globalThis.Image = class FailImage {
            set src(_v) { queueMicrotask(() => this.onerror && this.onerror()); }
        };
        assert.equal(await overzoom.renderOverzoomTileUrl('13/996/1', blob, lookup), null);

        // 6) resolveOverzoomTile with missing parent blob & null render
        const idx = new Map([['12/1/1', 120]]);
        assert.equal(await overzoom.resolveOverzoomTile(idx, async () => null, 13, 2, 2), null);
        assert.equal(await overzoom.resolveOverzoomTile(idx, async () => blob, 13, 2, 2), null);
    });
});

describe('map-tile-cache.service.ts, map-tile-precache.helper.ts & map-offline-ui.helper.ts edges', () => {
    it('covers object URL creation/revocation, in-flight dedupe, runtimeCacheTile, precache defaultDelay & failure', async () => {
        let objIdx = 0;
        const revoked = [];
        globalThis.URL = {
            createObjectURL: () => `blob:tile-${++objIdx}`,
            revokeObjectURL: u => {
                revoked.push(u);
                if (revoked.length === 1) throw new Error('revoke fail');
            }
        };
        const dispatched = [];
        globalThis.window = { dispatchEvent: ev => dispatched.push(ev.type), addEventListener() {}, removeEventListener() {} };
        Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true, writable: true });

        // Fetch and cache with in-flight deduplication + custom tileUrlBuilder + global fetch fallback
        const dn = tileBounds.latLngToTileXY(16.05, 108.2, 12);
        let fetchCalls = 0;
        globalThis.fetch = async () => {
            fetchCalls++;
            return { ok: true, blob: async () => new Blob(['12345']) };
        };
        const [s1, s2] = await Promise.all([
            tileCache.fetchAndCacheTile(12, dn.x, dn.y, { tileUrlBuilder: (z, x, y) => `https://t/${z}/${x}/${y}` }),
            tileCache.fetchAndCacheTile(12, dn.x, dn.y)
        ]);
        assert.equal(s1, 5);
        assert.equal(s2, 5);
        assert.equal(fetchCalls, 1);

        // Object URL creation + cached object URL hit
        const u1 = await tileCache.getCachedTileObjectUrl(12, dn.x, dn.y);
        const u2 = await tileCache.getCachedTileObjectUrl(12, dn.x, dn.y);
        assert.equal(u1, 'blob:tile-1');
        assert.equal(u2, u1);

        // Empty blob & offline runtimeCacheTile
        assert.equal(await tileCache.fetchAndCacheTile(12, dn.x + 1, dn.y, { fetchFn: async () => ({ ok: true, blob: async () => new Blob([]) }) }), 0);
        Object.defineProperty(globalThis, 'navigator', { value: { onLine: false }, configurable: true, writable: true });
        await tileCache.runtimeCacheTile(12, dn.x + 2, dn.y);
        Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true, writable: true });
        await tileCache.runtimeCacheTile(12, dn.x + 2, dn.y);
        assert.equal(fetchCalls, 2);

        // deleteCachedArea revokes object URLs and dispatches tp:map-tiles-updated
        const deleted = await tileCache.deleteCachedArea([{ lat: 16.05, lng: 108.2 }]);
        assert.ok(deleted >= 1);
        assert.ok(revoked.includes('blob:tile-1'));
        assert.ok(dispatched.includes('tp:map-tiles-updated'));

        // precache empty points, zero zooms, and real defaultDelay + failed tile count
        const emptyRes = await precache.runAreaTilesPrecache([], {}, { keySizeMap: new Map(), regionMetaMap: new Map(), fetchTile: async () => 0 });
        assert.equal(emptyRes.total, 0);
        const zeroZoom = await precache.runAreaTilesPrecache([{ lat: 16.05, lng: 108.2 }], { zooms: [] }, { keySizeMap: new Map(), regionMetaMap: new Map(), fetchTile: async () => 0 });
        assert.equal(zeroZoom.percent, 100);
        const realDelayRes = await precache.runAreaTilesPrecache([{ lat: 16.05, lng: 108.2 }], {
            zooms: [11, 12],
            maxTiles: 2,
            batchSize: 1,
            batchDelayMs: 1
        }, { keySizeMap: new Map(), regionMetaMap: new Map(), fetchTile: async () => 0 });
        assert.equal(realDelayRes.failed, 2);

        const mod = await mapIndex.loadMapTileCache();
        assert.equal(typeof mod.fetchAndCacheTile, 'function');
    });

    it('covers map-offline-ui inspectAreaCacheState catch, hydrateMapTileImages cached/overzoom/fallback/error & image precache', async () => {
        const state = offlineUi.createInitialOfflineUiState();
        const badPoints = new Proxy([{}], {
            get(_target, prop) { if (prop === 'length') return 1; throw new Error('bad points'); }
        });
        assert.equal(await offlineUi.inspectAreaCacheState(badPoints, state), true);
        assert.equal(await offlineUi.inspectAreaCacheState(badPoints, state), false);

        globalThis.URL = { createObjectURL: () => 'blob:hydrated', revokeObjectURL() {} };
        Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true, writable: true });
        await tileCache.fetchAndCacheTile(12, 3279, 1865, {
            lang: 'vi', fetchFn: async () => ({ ok: true, blob: async () => new Blob(['ok']) })
        });
        const mkTile = (dataset, extra = {}) => {
            const listeners = {};
            return {
                dataset, hidden: true, src: '', complete: false, naturalWidth: 0,
                getAttribute(a) { return a === 'src' ? this.src : null; },
                addEventListener(ev, fn) { listeners[ev] = fn; },
                trigger(ev) { if (listeners[ev]) listeners[ev](); },
                ...extra
            };
        };
        const tCached = mkTile({ tileZ: '12', tileX: '3279', tileY: '1865', tileSrc: 'https://live/1' });
        const tLive = mkTile({ tileZ: '12', tileX: '10', tileY: '10', tileSrc: 'https://live/2', tileFallback: 'https://fb/2' });
        const tOverzoomErr = mkTile({ tileZ: '12', tileX: '11', tileY: '11', tileSrc: 'https://live/3', tileOverzoom: '1' });
        const tAlreadyLoaded = mkTile({ tileZ: '12', tileX: '12', tileY: '12', tileLoadedLang: 'vi' }, { hidden: false, src: 'blob:x', complete: true, naturalWidth: 256 });
        await offlineUi.hydrateMapTileImages({ querySelectorAll: () => [tCached, tLive, tOverzoomErr, tAlreadyLoaded] }, false, () => true, 'vi');
        assert.equal(tCached.src, 'blob:hydrated');
        assert.equal(tCached.hidden, false);
        tLive.trigger('error');
        assert.equal(tLive.src, 'https://fb/2');
        tOverzoomErr.trigger('error');
        assert.equal(tOverzoomErr.hidden, true);
        globalThis.fetch = async () => ({ ok: false });
        tLive.trigger('load');

        globalThis.document = { getElementById: () => null };
        let renders = 0, done = 0;
        await offlineUi.startAreaPrecache(
            [{ lat: 16.05, lng: 108.2 }], offlineUi.createInitialOfflineUiState(), new AbortController(),
            () => { renders++; }, () => { done++; }, 'trip-1', ['https://img.example/a.jpg'], 'vi'
        );
        assert.ok(renders >= 1);
        assert.equal(done, 1);
    });
});
