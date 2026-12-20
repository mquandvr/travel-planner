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

const netMode = loadTs('src/core/network/network-mode.helper.ts');
const offlinePkg = loadTs('src/services/offline-package.service.ts');
const osmSvc = loadTs('src/features/itinerary/infrastructure/osm-destination.service.ts');
const schematic = loadTs('src/features/map/ui/offline-schematic.renderer.ts');
const mapLinks = loadTs('src/features/map/domain/map-links.helper.ts');

function createMemStorage() {
    const map = new Map();
    return {
        getItem: (k) => (map.has(k) ? map.get(k) : null),
        setItem: (k, v) => map.set(k, String(v)),
        removeItem: (k) => map.delete(k)
    };
}

test('network-mode.helper enforces 5s fail-fast timeout and persists data-saver pref', async () => {
    assert.equal(netMode.FAIL_FAST_TIMEOUT_MS, 5000);
    const store = createMemStorage();
    assert.equal(netMode.getDataSaverPref(store), false);
    netMode.setDataSaverPref(true, store);
    assert.equal(netMode.getDataSaverPref(store), true);
    netMode.setDataSaverPref(false, store);
    assert.equal(netMode.getDataSaverPref(store), false);

    // Fail-fast aborts a hanging fetch quickly when timeout expires
    let aborted = false;
    await assert.rejects(
        netMode.fetchWithFailFastTimeout('https://example.com/slow', {}, 120, (_u, init) => new Promise((_res, rej) => {
            init.signal.addEventListener('abort', () => {
                aborted = true;
                rej(new Error('TIMEOUT_ABORTED'));
            });
        })),
        /TIMEOUT_ABORTED/
    );
    assert.equal(aborted, true);
});

test('osm-destination.service includes overpass.private.coffee mirror fallback', async () => {
    assert.ok(osmSvc.OVERPASS_MIRRORS.includes('https://overpass.private.coffee/api/interpreter'));
    osmSvc.clearOsmDestinationCache();

    const hitUrls = [];
    const mockFetch = async (url) => {
        hitUrls.push(url);
        if (url.includes('nominatim.openstreetmap.org')) {
            return { ok: true, status: 200, json: async () => [{ lat: '31.2304', lon: '121.4737', display_name: 'Shanghai' }] };
        }
        if (url.includes('overpass.private.coffee')) {
            return {
                ok: true,
                status: 200,
                json: async () => ({
                    elements: [{ id: 99, type: 'node', lat: 31.23, lon: 121.47, tags: { name: 'The Bund', tourism: 'attraction' } }]
                })
            };
        }
        return { ok: false, status: 504, json: async () => ({}) };
    };

    const res = await osmSvc.fetchDestinationPlacesOverpass('Shanghai', {
        lang: 'en',
        fetchFn: mockFetch,
        nowFn: () => 1700010000000
    });
    assert.equal(res.ok, true);
    assert.equal(res.places[0].name, 'The Bund');
    assert.ok(hitUrls.some(u => u.includes('overpass-api.de')));
    assert.ok(hitUrls.some(u => u.includes('overpass.kumi.systems')));
    assert.ok(hitUrls.some(u => u.includes('overpass.private.coffee')));
});

test('offline-package.service downloads hotel image Blobs, map tile Blobs, and route coords', async () => {
    offlinePkg.clearOfflinePackageMemoryCache();
    const samplePlan = {
        id: 'trip-off-1',
        request: { origin: 'SGN', destination: 'Shanghai', departDate: '2026-07-01', returnDate: '2026-07-03', days: 3 },
        hotels: [
            { id: 'h1', name: 'Bund Hotel', imageUrl: 'https://upload.wikimedia.org/bund.jpg', images: [], lat: 31.235, lng: 121.49 }
        ],
        places: [
            { id: 'p1', name: 'The Bund', category: 'play', lat: 31.24, lng: 121.49, day: 1, days: [1] },
            { id: 'p2', name: 'Yu Garden', category: 'play', lat: 31.227, lng: 121.492, day: 1, days: [1] }
        ]
    };

    const fakeBlob = new Blob([new Uint8Array([1, 2, 3, 4])], { type: 'image/png' });
    const summary = await offlinePkg.downloadTripOfflinePackage(samplePlan, {
        maxTiles: 4,
        fetchFn: async () => ({ ok: true, status: 200, blob: async () => fakeBlob })
    });

    assert.equal(summary.tripId, 'trip-off-1');
    assert.equal(summary.imageCount, 1);
    assert.equal(summary.tileCount, 4);
    assert.equal(summary.routeStopCount, 2);
    assert.ok(summary.totalBytes > 0);

    const loaded = await offlinePkg.loadTripOfflinePackage('trip-off-1');
    assert.ok(loaded);
    assert.equal(loaded.destination, 'Shanghai');
    assert.equal(loaded.routeCoords[0].stops.length, 2);
    assert.ok(loaded.imageBlobs['https://upload.wikimedia.org/bund.jpg'] instanceof Blob);
    assert.equal(Object.keys(loaded.tileBlobs).length, 4);
});

test('Zero-Tile offline SVG schematic renders numbered stops, km distances, and geo:/Apple/Amap links', () => {
    const geo = mapLinks.buildGeoUri('The Bund', 31.24, 121.49);
    assert.equal(geo, 'geo:31.24,121.49?q=31.24,121.49(The%20Bund)');

    const html = schematic.renderOfflineRouteSchematic({
        routes: [{
            day: 1,
            stops: [
                { id: 's1', name: 'The Bund', category: 'play', lat: 31.24, lng: 121.49, address: 'Shanghai', area: 'Huangpu' },
                { id: 's2', name: 'Yu Garden', category: 'play', lat: 31.227, lng: 121.492, address: 'Shanghai', area: 'Huangpu' }
            ],
            legs: [],
            totalDistanceKm: 1.5,
            totalDurationMin: 20
        }],
        places: [],
        activeDay: 1,
        width: 640,
        height: 480,
        destinationCity: 'Shanghai'
    });

    assert.ok(html.includes('tp-map-vector-layer'));
    assert.ok(html.includes('<svg class="tp-vector-svg"'));
    assert.ok(html.includes('The Bund'));
    assert.ok(html.includes('Yu Garden'));
    assert.ok(html.includes('km'));
    assert.ok(html.includes('href="geo:31.24,121.49'));
    assert.ok(html.includes('maps.apple.com'));
    assert.ok(html.includes('uri.amap.com'));
});
