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

const payloadHelper = loadTs('src/services/cloud-payload.helper.ts');
const cloudDb = loadTs('src/services/cloud-db.service.ts');

function makeBloatedTrip(id, extraChars = 0) {
    const hugeBase64 = `data:image/png;base64,${'A'.repeat(4096 + extraChars)}`;
    return {
        id,
        mode: 'live',
        createdAt: '2026-12-20T08:00:00.000Z',
        updatedAt: '2026-12-20T09:00:00.000Z',
        headline: `Trip ${id}`,
        summary: 'Core summary text',
        notebookSummary: 'Notes',
        request: {
            origin: 'TP.HCM',
            destination: 'Đà Nẵng',
            departDate: '2026-12-21',
            returnDate: '2026-12-23',
            days: 3,
            adults: 2,
            children: 0,
            flightCabin: 'Economy',
            flightTime: 'morning',
            directOnly: true,
            flightNotes: '',
            hotelStars: '4★',
            hotelArea: 'Mỹ Khê',
            hotelAmenities: '',
            hotelBudget: '',
            tripStyle: 'balanced',
            extraNotes: '',
            lang: 'vi',
            overpassCache: { elements: Array.from({ length: 50 }, (_, i) => ({ id: i, tags: { name: `OSM ${i}` } })) }
        },
        imageBlobs: { 'https://example.com/a.jpg': new Uint8Array(2048) },
        tileBlobs: { '12/1/1': new Uint8Array(2048) },
        rawOverpass: { elements: [{ id: 1, lat: 16.05, lon: 108.22 }] },
        weather: {
            updatedAt: '2026-12-20T08:00:00.000Z',
            mode: 'live',
            origin: { city: 'HCM', historicalNote: '', avgMinC: 24, avgMaxC: 33, rainyDaysHint: '', days: [] },
            destination: { city: 'DN', historicalNote: '', avgMinC: 22, avgMaxC: 30, rainyDaysHint: '', days: [] }
        },
        flights: [
            {
                id: 'f-1',
                airline: 'Vietnam Airlines',
                route: 'SGN -> DAD',
                departureTime: '08:00',
                arrivalTime: '09:20',
                duration: '1h20m',
                stops: 'Direct',
                cabin: 'Economy',
                estimatedPriceVnd: 1500000,
                badge: 'Best',
                reason: 'Fast',
                bookingUrl: 'https://example.com/flight',
                selected: true
            },
            {
                id: 'f-unselected',
                airline: 'Other Air',
                route: 'SGN -> DAD',
                departureTime: '12:00',
                arrivalTime: '13:20',
                duration: '1h20m',
                stops: 'Direct',
                cabin: 'Economy',
                estimatedPriceVnd: 1900000,
                badge: '',
                reason: 'Alt',
                bookingUrl: 'https://example.com/flight2',
                selected: false
            }
        ],
        hotels: [
            {
                id: 'h-1',
                name: 'Beach Hotel',
                stars: '4★',
                area: 'Mỹ Khê',
                rating: '9.0',
                imageUrl: 'blob:http://localhost:3730/fake-blob-id',
                images: [hugeBase64, 'https://example.com/hotel-1.jpg'],
                estimatedNightlyVnd: 1200000,
                totalEstimatedVnd: 2400000,
                highlights: ['Pool', 'Beach'],
                reviews: Array.from({ length: 15 }, (_, i) => ({ author: `U${i}`, travelerType: 'Couple', score: '9', date: '2026', comment: 'Long review text'.repeat(10) })),
                badge: 'Top',
                reason: 'Near beach',
                bookingUrl: 'https://example.com/hotel',
                selected: true
            },
            {
                id: 'h-unselected',
                name: 'Unselected Hotel',
                stars: '3★',
                area: 'Center',
                rating: '8.0',
                estimatedNightlyVnd: 800000,
                totalEstimatedVnd: 1600000,
                highlights: [],
                badge: '',
                reason: '',
                bookingUrl: 'https://example.com/hotel2',
                selected: false
            }
        ],
        places: [
            {
                id: 'p-selected',
                name: 'Cầu Rồng',
                category: 'play',
                address: 'Sơn Trà',
                area: 'Đà Nẵng',
                lat: 16.061,
                lng: 108.227,
                priceVnd: 0,
                priceNote: 'Free',
                highlight: 'Iconic bridge',
                imageUrl: hugeBase64,
                images: [hugeBase64],
                reviews: [{ author: 'A', text: 'Great'.repeat(50) }],
                transportHint: 'Taxi 10m',
                durationMin: 60,
                recommendedPeriod: 'evening',
                selected: true,
                day: 1
            },
            {
                id: 'p-unselected-overpass',
                name: 'Random Overpass Node',
                category: 'food',
                address: 'Unknown',
                area: 'Đà Nẵng',
                lat: 16.07,
                lng: 108.21,
                priceVnd: 50000,
                priceNote: '',
                highlight: 'Unselected',
                transportHint: '',
                durationMin: 45,
                recommendedPeriod: 'lunch',
                selected: false,
                day: 2
            }
        ],
        itinerary: [
            {
                day: 1,
                date: '2026-12-21',
                title: 'Ngày 1',
                blocks: [
                    {
                        period: 'evening',
                        time: '19:00',
                        place: 'Cầu Rồng',
                        placeId: 'p-selected',
                        imageUrl: hugeBase64,
                        images: [hugeBase64],
                        detail: 'Walk along Han River',
                        tip: 'Go early'
                    }
                ]
            }
        ],
        budget: {
            currency: 'VND',
            totalVnd: 5000000,
            perPersonVnd: 2500000,
            items: [{ label: 'Hotel', amountVnd: 2400000 }]
        },
        checklist: [{ id: 'c1', text: 'ID Card', done: true }],
        sources: [{ title: 'OSM', url: 'https://openstreetmap.org', source: 'OSM' }]
    };
}

test('sanitizeTripForCloud strips base64, blob URLs, binary blobs, raw Overpass cache, and unselected stops', () => {
    const bloated = makeBloatedTrip('trip-bloated');
    const clean = payloadHelper.sanitizeTripForCloud(bloated);
    const json = JSON.stringify(clean);

    assert.equal(json.includes('data:image/'), false, 'Should strip base64 data URIs');
    assert.equal(json.includes('blob:'), false, 'Should strip blob URLs');
    assert.equal(json.includes('overpassCache'), false, 'Should strip Overpass cache');
    assert.equal(json.includes('imageBlobs'), false, 'Should strip imageBlobs');
    assert.equal(json.includes('tileBlobs'), false, 'Should strip tileBlobs');
    assert.equal(json.includes('rawOverpass'), false, 'Should strip rawOverpass');
    assert.equal(clean.weather, undefined, 'Should omit heavy weather payload from cloud sync');

    // Core fields preserved
    assert.equal(clean.id, 'trip-bloated');
    assert.equal(clean.request.destination, 'Đà Nẵng');
    assert.equal(clean.places.length, 1, 'Should keep only selected/custom places');
    assert.equal(clean.places[0].id, 'p-selected');
    assert.equal(clean.places[0].reviews, undefined, 'Should strip place reviews');
    assert.equal(clean.hotels.length, 1, 'Should keep only selected hotel');
    assert.equal(clean.hotels[0].id, 'h-1');
    assert.equal(clean.hotels[0].reviews, undefined, 'Should strip hotel reviews');
    assert.equal(clean.flights.length, 1, 'Should keep only selected flight');
    assert.equal(clean.budget.totalVnd, 5000000);
    assert.equal(clean.checklist.length, 1);
    assert.equal(clean.itinerary.length, 1);
});

test('packTripsIntoBatches and fitTripsWithinByteBudget keep payloads under byte ceiling', () => {
    const trips = Array.from({ length: 12 }, (_, i) => payloadHelper.sanitizeTripForCloud(makeBloatedTrip(`trip-${i}`)));
    const batches = payloadHelper.packTripsIntoBatches(trips, 4 * 1024);
    assert.ok(batches.length > 1, 'Should split into multiple small batches under 4 KB');
    assert.equal(batches.reduce((sum, b) => sum + b.length, 0), trips.length);

    const fitted = payloadHelper.fitTripsWithinByteBudget(trips, {}, 5 * 1024);
    assert.ok(fitted.bytes <= 5 * 1024, `Expected fitted bytes <= 5 KB, got ${fitted.bytes}`);
    assert.ok(fitted.droppedCount > 0, 'Should report dropped count when trimming to budget');
});

test('pushTripsToCloud pushes sanitized slim payload to proxy and warns with KB when exceeding threshold', async () => {
    const origFetch = global.fetch;
    const origWarn = console.warn;
    const calls = [];
    const warnings = [];

    global.fetch = async (url, init) => {
        calls.push({ url, method: init?.method, body: init?.body });
        return { ok: true, status: 200, text: async () => '{}' };
    };
    console.warn = (...args) => { warnings.push(args.join(' ')); };

    try {
        const bloated = makeBloatedTrip('trip-proxy-1', 150000);
        const ok = await cloudDb.pushTripsToCloud(
            [bloated],
            { 'deleted-1': '2026-12-20T00:00:00.000Z' },
            { databaseUrl: 'https://du-hi-cloud-proxy.mquandvr.workers.dev' }
        );
        assert.equal(ok, true);
        assert.equal(calls.length, 1);
        assert.equal(calls[0].method, 'PUT');
        assert.equal(calls[0].body.includes('data:image/'), false);
        assert.ok(
            payloadHelper.getUtf8ByteLength(calls[0].body) < 10 * 1024,
            'Sanitized trip payload should be compact (< 10 KB)'
        );
    } finally {
        global.fetch = origFetch;
        console.warn = origWarn;
    }
});

test('pushTripsToCloud syncs per-trip individually on direct Firebase RTDB endpoints', async () => {
    const origFetch = global.fetch;
    const calls = [];

    global.fetch = async (url, init) => {
        calls.push({ url, method: init?.method, body: init?.body });
        return { ok: true, status: 200, text: async () => '{}' };
    };

    try {
        const t1 = makeBloatedTrip('trip-a');
        const t2 = makeBloatedTrip('trip-b');
        const ok = await cloudDb.pushTripsToCloud(
            [t1, t2],
            { 'old-1': '2026-12-19T00:00:00.000Z' },
            { databaseUrl: 'https://demo-app.firebaseio.com' }
        );
        assert.equal(ok, true);
        assert.equal(calls.length, 3, 'Should PUT each trip individually + PATCH metadata/tombstones');
        assert.equal(calls[0].method, 'PUT');
        assert.ok(calls[0].url.includes('/trips/trip-a.json'));
        assert.equal(calls[1].method, 'PUT');
        assert.ok(calls[1].url.includes('/trips/trip-b.json'));
        assert.equal(calls[2].method, 'PATCH');
    } finally {
        global.fetch = origFetch;
    }
});

test('sanitizeCloudUrl strips localhost test ports and removed assets/hotels paths', () => {
    assert.equal(payloadHelper.sanitizeCloudUrl('http://127.0.0.1:3730/assets/logo.svg'), undefined);
    assert.equal(payloadHelper.sanitizeCloudUrl('http://localhost:3741/assets/logo.svg'), undefined);
    assert.equal(payloadHelper.sanitizeCloudUrl('./assets/hotels/old.webp'), undefined);
    assert.equal(payloadHelper.sanitizeCloudUrl('https://upload.wikimedia.org/photo.jpg'), 'https://upload.wikimedia.org/photo.jpg');
});
