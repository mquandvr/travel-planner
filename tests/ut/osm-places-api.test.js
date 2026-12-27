'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const origFetch = global.fetch;

let osmPlaces;

test.before(async () => {
    osmPlaces = await loadTsModule(path.join(ROOT, 'src/features/itinerary/infrastructure/osm-places.api.ts'));
});

test.afterEach(() => {
    global.fetch = origFetch;
});

test('fetchHotelsInBounds covers too-wide guard, abort, unavailable fallback (VI & EN), and OSM element parsing', async () => {
    // 1. Too wide (>35km)
    const wide = await osmPlaces.fetchHotelsInBounds({ south: 15, west: 107, north: 17, east: 109 }, 'Da Nang', 2, 1, 'vi');
    assert.equal(wide.isTooWide, true);

    const smallBounds = { south: 16.04, west: 108.20, north: 16.08, east: 108.25 };

    // 2. Pre-aborted signal
    const ac = new AbortController();
    ac.abort();
    const aborted = await osmPlaces.fetchHotelsInBounds(smallBounds, 'Da Nang', 2, 1, 'vi', ac.signal);
    assert.equal(aborted.isAborted, true);

    // 3. Unavailable mirrors -> builds 4 area fallback hotels (VI & EN)
    global.fetch = async () => ({ ok: false, status: 503, text: async () => '' });
    const fbVi = await osmPlaces.fetchHotelsInBounds(smallBounds, 'Đà Nẵng', 0, 0, 'vi');
    assert.equal(fbVi.isFallback, true);
    assert.equal(fbVi.hotels.length, 4);
    const fbEn = await osmPlaces.fetchHotelsInBounds(smallBounds, 'Da Nang', 3, 2, 'en');
    assert.equal(fbEn.isFallback, true);
    assert.ok(fbEn.hotels[0].name.includes('Da Nang'));

    // 4. Overpass success with apartment, hostel, resort, 5-star hotel, dedupe, missing coords, short name, real image, and >45 cap
    const elements = [
        { type: 'node', id: 1, lat: 16.06, lon: 108.22, tags: { name: 'A' } }, // too short -> skipped
        { type: 'node', id: 2, tags: { name: 'No Coords Hotel' } }, // no coords -> skipped
        { type: 'node', id: 3, lat: 16.06, lon: 108.22, tags: { name: 'Beach Resort', tourism: 'resort', stars: '5', image: 'https://img.test/r.jpg', 'addr:street': 'Vo Nguyen Giap' } },
        { type: 'node', id: 4, lat: 16.06, lon: 108.22, tags: { name: 'Beach Resort', tourism: 'resort' } }, // dup -> skipped
        { type: 'way', id: 5, center: { lat: 16.065, lon: 108.225 }, tags: { name: 'Sky Apartment', tourism: 'apartment', image: 'ftp://bad' } },
        { type: 'node', id: 6, lat: 16.066, lon: 108.226, tags: { name: 'Backpacker Hostel', tourism: 'hostel' } },
        ...Array.from({ length: 45 }, (_, i) => ({
            type: 'node', id: 100 + i, lat: 16.05 + i * 0.0001, lon: 108.21, tags: { name: `Hotel Extra ${i}`, tourism: 'hotel' }
        }))
    ];
    global.fetch = async () => ({
        ok: true, status: 200,
        text: async () => JSON.stringify({ elements })
    });
    const okEn = await osmPlaces.fetchHotelsInBounds(smallBounds, 'Da Nang', 2, 1, 'en');
    assert.equal(okEn.isOk, true);
    assert.equal(okEn.hotels.length, 45);
    assert.equal(okEn.hotels[0].propertyType, 'Resort');
    assert.equal(okEn.hotels[0].imageUrl, 'https://img.test/r.jpg');
    assert.equal(okEn.hotels[1].propertyType, 'Apartment');
    assert.equal(okEn.hotels[2].propertyType, 'Hostel');

    const okVi = await osmPlaces.fetchHotelsInBounds(smallBounds, 'Đà Nẵng', 2, 1, 'vi');
    assert.equal(okVi.hotels[1].roomType, 'Căn hộ Studio / 1PN');
});

test('searchPlacesInCity covers short query, HTTP/network failure, and all 4 categories in VI & EN', async () => {
    assert.deepEqual(await osmPlaces.searchPlacesInCity('a', 'Da Nang', 16.06, 108.22, 'vi'), []);

    global.fetch = async () => ({ ok: false, status: 500 });
    assert.deepEqual(await osmPlaces.searchPlacesInCity('pho', 'Da Nang', 16.06, 108.22, 'vi'), []);

    global.fetch = async () => { throw new Error('network'); };
    assert.deepEqual(await osmPlaces.searchPlacesInCity('pho', 'Da Nang', 16.06, 108.22, 'vi'), []);

    const payload = [
        { place_id: 1, name: 'Da Nang Airport', class: 'aeroway', type: 'aerodrome', lat: '16.04', lon: '108.20', display_name: 'Airport, Da Nang' },
        { place_id: 2, name: 'Sea Hotel', class: 'tourism', type: 'hotel', lat: '16.06', lon: '108.24', address: { road: 'Vo Nguyen Giap' } },
        { place_id: 3, name: 'Pho 24', class: 'amenity', type: 'restaurant', lat: '16.07', lon: '108.22', address: { road: 'Le Loi' } },
        { name: '', display_name: 'Dragon Bridge, Da Nang', class: 'tourism', type: 'attraction', lat: '16.06', lon: '108.23' },
        { place_id: 5, name: 'No Coords', class: 'tourism', type: 'museum', lat: '', lon: '' }
    ];
    global.fetch = async () => ({ ok: true, status: 200, json: async () => payload });

    const viRes = await osmPlaces.searchPlacesInCity('test', 'Đà Nẵng', 16.06, 108.22, 'vi');
    assert.equal(viRes.length, 4);
    assert.deepEqual(viRes.map(x => x.category), ['airport', 'hotel', 'food', 'play']);
    assert.equal(viRes[0].typeLabel, 'Sân bay');

    const enRes = await osmPlaces.searchPlacesInCity('test', 'Da Nang', 16.06, 108.22, 'en');
    assert.equal(enRes[1].typeLabel, 'Hotel / Stay');
    assert.equal(enRes[2].typeLabel, 'Food & Drink');
    assert.equal(enRes[3].typeLabel, 'Attraction');
});
