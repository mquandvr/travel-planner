'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const esbuild = require('esbuild');

function loadTs(relPath) {
    const abs = path.join(__dirname, '..', '..', relPath);
    const out = esbuild.buildSync({
        entryPoints: [abs],
        bundle: true,
        write: false,
        format: 'cjs',
        platform: 'node'
    });
    const mod = { exports: {} };
    const fn = new Function('exports', 'require', 'module', out.outputFiles[0].text);
    fn(mod.exports, require, mod);
    return mod.exports;
}

const boundsHelper = loadTs('src/features/map/domain/map-tile-bounds.helper.ts');
const smartTiles = loadTs('src/features/map/domain/map-smart-tiles.helper.ts');
const tileCache = loadTs('src/features/map/infrastructure/map-tile-cache.service.ts');
const offlineUi = loadTs('src/features/map/ui/map-offline-ui.helper.ts');

test('computePaddedBounds adds ~1.5 km margin and enumerateTilesForBounds caps at 200 tiles', () => {
    const points = [
        { lat: 16.0544, lng: 108.2022 }, // Da Nang center
        { lat: 16.0611, lng: 108.2275 }  // Dragon Bridge
    ];
    const bounds = boundsHelper.computePaddedBounds(points, 1.5);
    assert.ok(bounds);
    assert.ok(bounds.minLat < 16.0544 - 0.01);
    assert.ok(bounds.maxLat > 16.0611 + 0.01);
    assert.ok(bounds.minLng < 108.2022 - 0.01);
    assert.ok(bounds.maxLng > 108.2275 + 0.01);

    const tiles = boundsHelper.enumerateTilesForBounds(bounds, [12, 13, 14, 15], 200);
    assert.ok(tiles.length > 0);
    assert.ok(tiles.length <= 200);
    assert.ok(tiles.some(tk => tk.z === 12));
    assert.ok(tiles.some(tk => tk.z === 13));
    assert.ok(tiles.some(tk => tk.z === 14));
    assert.ok(tiles.some(tk => tk.z === 15));

    // Huge area still strictly respects maxTiles cap
    const huge = boundsHelper.computePaddedBounds([
        { lat: 10.7, lng: 106.5 },
        { lat: 10.95, lng: 106.85 }
    ], 5);
    const capped = boundsHelper.enumerateTilesForBounds(huge, [12, 13, 14, 15], 200);
    assert.equal(capped.length, 200);
});

test('computeCachedZoomRangeForBounds detects cached zoom range and clamps zoom', () => {
    const bounds = boundsHelper.computePaddedBounds([{ lat: 16.0544, lng: 108.2022 }], 1.5);
    const emptyRange = boundsHelper.computeCachedZoomRangeForBounds(new Map(), bounds);
    assert.equal(emptyRange, null);

    const cached = new Map();
    for (const z of [12, 13, 14]) {
        const xy = boundsHelper.latLngToTileXY(16.0544, 108.2022, z);
        cached.set(boundsHelper.buildTileKey(z, xy.x, xy.y), 4096);
    }
    const range = boundsHelper.computeCachedZoomRangeForBounds(cached, bounds);
    assert.ok(range);
    assert.equal(range.minZoom, 12);
    assert.equal(range.maxZoom, 14);
    assert.equal(range.count, 3);
    assert.equal(range.totalBytes, 12288);

    assert.equal(boundsHelper.clampZoomToRange(16, range), 14);
    assert.equal(boundsHelper.clampZoomToRange(10, range), 12);
    assert.equal(boundsHelper.clampZoomToRange(13, range), 13);
    assert.equal(boundsHelper.formatTileCacheBytes(0), '0 KB');
    assert.equal(boundsHelper.formatTileCacheBytes(15360), '15 KB');
    assert.equal(boundsHelper.formatTileCacheBytes(2 * 1024 * 1024), '2.0 MB');
});

test('precacheAreaTiles stores region metadata in du-hi-offline-maps, reports progress, and supports deletion', async () => {
    assert.equal(tileCache.OFFLINE_MAPS_DB_NAME, 'du-hi-offline-maps');
    await tileCache.clearMapTileCache();
    const pts = [{ lat: 16.0544, lng: 108.2022 }];
    const fakePng = new Blob([new Uint8Array(2048)], { type: 'image/png' });
    let fetchCalls = 0;
    let delayCalls = 0;
    const progressEvents = [];

    const res = await tileCache.precacheAreaTiles(pts, {
        tripId: 'trip-danang-1',
        zooms: [12, 13],
        maxTiles: 10,
        batchSize: 2,
        batchDelayMs: 50,
        delayFn: async () => { delayCalls++; },
        fetchFn: async () => {
            fetchCalls++;
            return { ok: true, status: 200, blob: async () => fakePng };
        },
        onProgress: p => progressEvents.push({ ...p })
    });

    assert.equal(res.isCancelled, false);
    assert.ok(res.total > 0);
    assert.equal(res.completed, res.total);
    assert.equal(res.percent, 100);
    assert.equal(res.savedBytes, res.total * 2048);
    assert.ok(fetchCalls === res.total);
    assert.ok(delayCalls >= 1);
    assert.ok(progressEvents.length >= 2);
    assert.equal(progressEvents[progressEvents.length - 1].percent, 100);
    assert.ok(res.range);
    assert.equal(res.range.minZoom, 12);
    assert.equal(res.range.maxZoom, 13);
    assert.ok(res.regionMeta);
    assert.equal(res.regionMeta.tripId, 'trip-danang-1');
    assert.equal(res.regionMeta.tileCount, res.total);

    const savedMeta = await tileCache.getRegionMeta('trip-danang-1');
    assert.ok(savedMeta);
    assert.equal(savedMeta.sizeBytes, res.total * 2048);

    // Second run hits cache with zero extra network requests
    const prevFetchCalls = fetchCalls;
    const res2 = await tileCache.precacheAreaTiles(pts, {
        tripId: 'trip-danang-1',
        zooms: [12, 13],
        maxTiles: 10,
        batchSize: 2,
        batchDelayMs: 0,
        delayFn: async () => {},
        fetchFn: async () => {
            fetchCalls++;
            return { ok: true, status: 200, blob: async () => fakePng };
        }
    });
    assert.equal(fetchCalls, prevFetchCalls);
    assert.equal(res2.savedBytes, res.total * 2048);

    const xy13 = boundsHelper.latLngToTileXY(16.0544, 108.2022, 13);
    const cachedBlob = await tileCache.getCachedTileBlob(13, xy13.x, xy13.y);
    assert.ok(cachedBlob instanceof Blob);
    assert.equal(cachedBlob.size, 2048);

    const inspected = await tileCache.inspectCachedArea(pts);
    assert.ok(inspected);
    assert.equal(inspected.minZoom, 12);
    assert.equal(inspected.maxZoom, 13);

    // Deleting cached area removes tiles and region metadata
    const removed = await tileCache.deleteCachedArea(pts, 'trip-danang-1');
    assert.ok(removed > 0);
    assert.equal(await tileCache.inspectCachedArea(pts), null);
    assert.equal(await tileCache.getRegionMeta('trip-danang-1'), null);
});

test('tile markup prioritizes IndexedDB (no eager src), and toolbar renders update/clear buttons when cached', () => {
    const offlineTiles = offlineUi.buildTileLayerMarkup({ x: 10000, y: 10000 }, 13, 400, 300, true, 256);
    assert.ok(offlineTiles.includes('data-tile-z="13"'));
    assert.ok(offlineTiles.includes('hidden'));
    assert.equal(offlineTiles.includes('src='), false);
    assert.equal(offlineTiles.includes('data-tile-src='), false);

    const onlineTiles = offlineUi.buildTileLayerMarkup({ x: 10000, y: 10000 }, 13, 400, 300, false, 256);
    assert.ok(onlineTiles.includes('data-tile-src='));
    assert.equal(onlineTiles.includes(' src='), false);

    const state = offlineUi.createInitialOfflineUiState();
    const emptyOnline = offlineUi.renderOfflineEmptyState(state, true);
    assert.ok(emptyOnline.includes('btn-map-offline-dl'));
    assert.ok(emptyOnline.includes('Chưa tải bản đồ offline cho khu vực này'));

    const reminderOffline = offlineUi.renderOfflineReminderBar(state, false);
    assert.equal(reminderOffline.includes('btn-map-offline-dl'), false);
    assert.ok(reminderOffline.includes('Chưa tải bản đồ offline cho khu vực này'));

    state.cachedRange = { minZoom: 11, maxZoom: 16, count: 420, totalBytes: Math.round(6.8 * 1024 * 1024) };
    const cachedToolbar = offlineUi.renderOfflineMapToolbar(state, false, true, 0);
    assert.ok(cachedToolbar.includes('Đã lưu bản đồ offline · z11–16 (6.8 MB)'));
    assert.ok(cachedToolbar.includes('btn-map-offline-dl'));
    assert.ok(cachedToolbar.includes('btn-map-offline-clear'));
});

test('computeParentTileLookup and findNearestParentLookupInIndex resolve nearest ancestor crop rect for z16-18 overzoom', () => {
    const z17 = smartTiles.computeParentTileLookup(17, 104857, 59763, 1);
    assert.ok(z17);
    assert.equal(z17.parentZ, 16);
    assert.equal(z17.parentX, Math.floor(104857 / 2));
    assert.equal(z17.parentY, Math.floor(59763 / 2));
    assert.equal(z17.cropSize, 0.5);
    assert.equal(z17.cropX, 0.5);
    assert.equal(z17.cropY, 0.5);

    const z18From16 = smartTiles.computeParentTileLookup(18, 209712, 119524, 2);
    assert.ok(z18From16);
    assert.equal(z18From16.parentZ, 16);
    assert.equal(z18From16.cropSize, 0.25);

    const idx = new Map();
    idx.set(boundsHelper.buildTileKey(13, Math.floor(209712 / 32), Math.floor(119524 / 32)), 4096);
    idx.set(boundsHelper.buildTileKey(15, Math.floor(209712 / 8), Math.floor(119524 / 8)), 4096);

    const nearest = smartTiles.findNearestParentLookupInIndex(idx, 18, 209712, 119524);
    assert.ok(nearest);
    assert.equal(nearest.parentZ, 15);
    assert.equal(nearest.deltaZ, 3);
    assert.equal(nearest.cropSize, 0.125);
});

test('enumerateSmartTripTiles creates 2-layer cache (z11-13 overview + z14-16 stop clusters) and skips empty gaps', () => {
    // Airport ~25 km from city center stops
    const points = [
        { lat: 21.2212, lng: 105.8072 }, // Noi Bai Airport
        { lat: 21.0285, lng: 105.8542 }, // Hoan Kiem Lake
        { lat: 21.0359, lng: 105.8342 }  // Old Quarter hotel
    ];
    const tiles = smartTiles.enumerateSmartTripTiles(points);
    assert.ok(tiles.length > 0);
    assert.ok(tiles.length <= 550);

    for (const z of [11, 12, 13, 14, 15, 16]) {
        assert.ok(tiles.some(tk => tk.z === z), `expected tiles at zoom z${z}`);
    }

    // Midpoint (~12 km between airport and center) should be covered at overview z12 but NOT wasted at z16
    const midLat = (21.2212 + 21.0285) / 2;
    const midLng = (105.8072 + 105.8542) / 2;
    const mid12 = boundsHelper.latLngToTileXY(midLat, midLng, 12);
    const mid16 = boundsHelper.latLngToTileXY(midLat, midLng, 16);
    const keys = new Set(tiles.map(tk => tk.key));
    assert.equal(keys.has(boundsHelper.buildTileKey(12, mid12.x, mid12.y)), true);
    assert.equal(keys.has(boundsHelper.buildTileKey(16, mid16.x, mid16.y)), false);

    // computeCachedZoomRangeForBounds must detect z11-16 even across large airport-to-center span
    const sizeMap = new Map(tiles.map(tk => [tk.key, 8192]));
    const bounds = boundsHelper.computePaddedBounds(points, 1.5);
    const range = boundsHelper.computeCachedZoomRangeForBounds(sizeMap, bounds);
    assert.ok(range);
    assert.equal(range.minZoom, 11);
    assert.equal(range.maxZoom, 16);
    assert.equal(range.count, tiles.length);
});
