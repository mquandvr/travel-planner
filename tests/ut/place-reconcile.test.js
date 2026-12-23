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
    new Function('exports', 'require', 'module', out.outputFiles[0].text)(mod.exports, require, mod);
    return mod.exports;
}

function installMockLocalStorage() {
    const orig = global.localStorage;
    const store = new Map();
    global.localStorage = {
        get length() { return store.size; },
        key: i => [...store.keys()][i] ?? null,
        getItem: k => (store.has(k) ? store.get(k) : null),
        setItem: (k, v) => { store.set(k, String(v)); },
        removeItem: k => { store.delete(k); }
    };
    return {
        store,
        restore: () => { global.localStorage = orig; }
    };
}

test('normalizePlaceName removes diacritics and generic hospitality stopwords', () => {
    const rec = loadTs('src/services/place-reconcile.service.ts');
    assert.equal(rec.normalizePlaceName('Khách sạn Ánh Dương Hotel'), 'anh duong');
    assert.equal(rec.normalizePlaceName('The Bund Restaurant'), 'bund');
    assert.ok(rec.haversineMeters(31.2304, 121.4737, 31.2306, 121.4737) < 40);
});

test('reconcileAndUpsertPlaces preserves rich DB record on match and creates bilingual new entries', async () => {
    const mock = installMockLocalStorage();
    try {
        const rec = loadTs('src/services/place-reconcile.service.ts');
        const store = loadTs('src/services/bilingual-store.service.ts');
        await store.clearAllBilingualRegions();

        await store.upsertCollectionRegion('hotels', 'thuong-hai', [{
            id: 'rich-ht-1',
            destinationKey: 'thuong-hai',
            updatedAt: '2026-12-01T00:00:00.000Z',
            name: { vi: 'Khách sạn Bến Thượng Hải', en: 'The Bund Riverside Hotel' },
            area: { vi: 'Bến Thượng Hải', en: 'The Bund' },
            address: { vi: 'Thượng Hải', en: 'Shanghai' },
            description: { vi: 'Khách sạn di sản view sông.', en: 'Heritage riverside hotel.' },
            amenities: { vi: ['Hồ bơi', 'Spa'], en: ['Pool', 'Spa'] },
            stars: '5★',
            rating: 9.5,
            estimatedNightlyVnd: 3200000,
            imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Bund.jpg/640px-Bund.jpg',
            lat: 31.2397,
            lng: 121.4906,
            freeCancellation: true,
            breakfastIncluded: true,
            hasPool: true,
            nearBeach: false,
            hasBidet: true,
            propertyType: 'hotel'
        }]);

        const res = await rec.reconcileAndUpsertPlaces('hotels', 'Thượng Hải', [
            {
                id: 'osm-ht-99',
                name: 'Bund Riverside Hotel',
                address: '88 Zhongshan Rd, Shanghai',
                lat: 31.23975,
                lng: 121.49062
            },
            {
                id: 'osm-ht-100',
                name: 'Pudong Sky Tower',
                area: 'Pudong',
                address: '12 Lujiazui Ring Rd, Shanghai',
                lat: 31.235,
                lng: 121.505
            }
        ], '2026-12-20T10:00:00.000Z');

        assert.equal(res.matchedCount, 1);
        assert.equal(res.createdCount, 1);

        const matched = res.records[0];
        assert.equal(matched.id, 'rich-ht-1');
        assert.equal(matched.rating, 9.5);
        assert.equal(matched.imageUrl, 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Bund.jpg/640px-Bund.jpg');
        assert.equal(matched.address.vi, '88 Zhongshan Rd, Shanghai');
        assert.equal(matched.description.en, 'Heritage riverside hotel.');

        const created = res.records[1];
        assert.equal(created.name.vi, 'Pudong Sky Tower');
        assert.equal(created.name.en, 'Pudong Sky Tower');
        assert.equal(created.imageUrl, '');
    } finally {
        mock.restore();
    }
});

test('fetchHotelsInBounds enforces 35 km viewport limit and checks real Haversine span', async () => {
    const osm = loadTs('src/features/itinerary/infrastructure/osm-places.api.ts');
    const wide = await osm.fetchHotelsInBounds(
        { south: 31.0, west: 121.0, north: 31.5, east: 121.6 },
        'Thượng Hải',
        3,
        1,
        'vi'
    );
    assert.equal(wide.isOk, false);
    assert.equal(wide.isTooWide, true);
});
