'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const origFetch = global.fetch;
const origWarn = console.warn;
const origInfo = console.info;
const origTextEncoder = global.TextEncoder;

let budgetHelper;
let cloudDb;

test.before(async () => {
    budgetHelper = await loadTsModule(path.join(ROOT, 'src/services/cloud-payload-budget.helper.ts'));
    cloudDb = await loadTsModule(path.join(ROOT, 'src/services/cloud-db.service.ts'));
});

test.afterEach(() => {
    global.fetch = origFetch;
    console.warn = origWarn;
    console.info = origInfo;
    global.TextEncoder = origTextEncoder;
    cloudDb?.resetCloudSyncDiffCache?.();
});

function makeTrip(id, opts = {}) {
    return {
        id,
        mode: 'live',
        createdAt: opts.createdAt || '2026-12-20T08:00:00.000Z',
        updatedAt: opts.updatedAt ?? '2026-12-20T09:00:00.000Z',
        headline: opts.headline || `Trip ${id}`,
        summary: opts.summary || 'Summary text',
        notebookSummary: opts.notebookSummary || 'Notebook notes',
        request: {
            origin: 'TP.HCM',
            destination: opts.destination || 'Đà Nẵng',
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
            extraNotes: opts.extraNotes || '',
            lang: 'vi'
        },
        flights: [{
            id: `f-${id}`, airline: 'VN', route: 'SGN->DAD', departureTime: '08:00', arrivalTime: '09:20',
            duration: '1h20m', stops: 'Direct', cabin: 'Economy', estimatedPriceVnd: 1500000,
            badge: 'Best', reason: 'Fast', bookingUrl: 'https://example.com/f', selected: true
        }],
        ...(opts.withReturnFlights ? {
            returnFlights: [{
                id: `rf-${id}`, airline: 'VN', route: 'DAD->SGN', departureTime: '18:00', arrivalTime: '19:20',
                duration: '1h20m', stops: 'Direct', cabin: 'Economy', estimatedPriceVnd: 1500000,
                badge: 'Best', reason: 'Evening', bookingUrl: 'https://example.com/rf', selected: true
            }]
        } : {}),
        hotels: [{
            id: `h-${id}`, name: 'Hotel', stars: '4★', area: 'Center', rating: '9.0',
            estimatedNightlyVnd: 1200000, totalEstimatedVnd: 2400000, highlights: ['Pool', 'Gym', 'Spa'],
            badge: 'Top', reason: 'Great', bookingUrl: 'https://example.com/h', selected: true
        }],
        places: opts.places || [{
            id: `p-${id}`, name: 'Bridge', category: 'play', address: 'Addr', area: 'Area',
            lat: 16.06, lng: 108.22, priceVnd: 0, priceNote: '', highlight: 'Nice',
            transportHint: 'Taxi', durationMin: 60, recommendedPeriod: 'evening', selected: true, day: 1
        }],
        itinerary: [{
            day: 1, date: '2026-12-21', title: 'Day 1',
            blocks: opts.blocks || [{
                period: 'evening', time: '19:00', place: 'Bridge', placeId: `p-${id}`,
                category: 'play', estimatedCostVnd: 50000, lat: 16.06, lng: 108.22, detail: 'Walk', tip: 'Early'
            }]
        }],
        budget: { currency: 'VND', totalVnd: 5000000, perPersonVnd: 2500000, items: [] },
        checklist: [{ id: 'c1', text: 'ID', done: false }],
        sources: [{ title: 'OSM', url: 'https://openstreetmap.org', source: 'OSM' }]
    };
}

test('cloud-payload-budget: deduplicate, hash, fallback UTF-8 length, compact, and budget fit cover all branches', () => {
    assert.deepEqual(budgetHelper.deduplicateTripsForCloud([]), []);
    assert.deepEqual(budgetHelper.deduplicateTripsForCloud(null), []);

    const older = makeTrip('dup-1', { updatedAt: '2026-12-20T08:00:00.000Z', headline: 'Old' });
    const newer = makeTrip('dup-1', { updatedAt: '2026-12-20T10:00:00.000Z', headline: 'New' });
    const stale = makeTrip('dup-1', { updatedAt: '2026-12-20T07:00:00.000Z', headline: 'Stale' });
    const noUpdated = makeTrip('trip-2', { updatedAt: '', createdAt: '2026-12-21T00:00:00.000Z' });
    const noUpdatedB = makeTrip('trip-2b', { updatedAt: '', createdAt: '2026-12-20T12:00:00.000Z' });
    const noTs = { ...makeTrip('trip-3', { updatedAt: '', createdAt: '' }), createdAt: '', updatedAt: '' };
    const noTsB = { ...makeTrip('trip-4', { updatedAt: '', createdAt: '' }), createdAt: '', updatedAt: '' };
    const noTsDup = { ...makeTrip('trip-3', { updatedAt: '', createdAt: '' }), createdAt: '', updatedAt: '' };
    const noUpdatedDup = makeTrip('trip-2', { updatedAt: '', createdAt: '2026-12-22T00:00:00.000Z' });
    const blankId = makeTrip('   ');

    const deduped = budgetHelper.deduplicateTripsForCloud([noTs, noTsB, older, newer, stale, noUpdated, noUpdatedB, noUpdatedDup, noTsDup, blankId, null]);
    assert.equal(deduped.length, 5);
    assert.equal(deduped[0].id, 'trip-2');
    assert.equal(deduped[2].headline, 'New');

    const h1 = budgetHelper.computePayloadHash('hello');
    const h2 = budgetHelper.computePayloadHash('hello');
    const h3 = budgetHelper.computePayloadHash('world');
    assert.equal(h1, h2);
    assert.notEqual(h1, h3);

    const fp1 = budgetHelper.buildStableSyncFingerprint([newer], { a: '2026-01-01', b: '2026-01-02', bad: '' });
    const fp2 = budgetHelper.buildStableSyncFingerprint([newer], { b: '2026-01-02', a: '2026-01-01' });
    assert.equal(fp1, fp2);
    assert.deepEqual(budgetHelper.trimTombstonesForCloud(null), {});

    // Fallback when TextEncoder is unavailable
    assert.equal(budgetHelper.getUtf8ByteLength('abc'), 3);
    global.TextEncoder = undefined;
    assert.equal(budgetHelper.getUtf8ByteLength('abc'), 6);
    global.TextEncoder = origTextEncoder;
    assert.equal(budgetHelper.formatBytesKb(2048), '2.0 KB');

    // compactTripForTightBudget with optional branches present & absent
    const rich = makeTrip('rich', { withReturnFlights: true });
    const compactedRich = budgetHelper.compactTripForTightBudget(rich);
    assert.equal(compactedRich.returnFlights.length, 1);
    assert.equal(compactedRich.hotels[0].highlights.length, 2);
    assert.equal(compactedRich.itinerary[0].blocks[0].placeId, 'p-rich');

    const bare = {
        ...makeTrip('bare'),
        flights: undefined,
        hotels: undefined,
        places: undefined,
        itinerary: [{ day: 1, date: '2026-12-21', title: 'D1', blocks: [{ period: 'morning', time: '09:00', place: 'Walk', detail: 'd', tip: 't' }] }]
    };
    const compactedBare = budgetHelper.compactTripForTightBudget(bare);
    assert.equal(compactedBare.returnFlights, undefined);
    assert.equal(compactedBare.itinerary[0].blocks[0].placeId, undefined);
    assert.deepEqual(budgetHelper.compactTripForTightBudget({ ...bare, itinerary: undefined }).itinerary, []);
    assert.deepEqual(budgetHelper.compactTripForTightBudget({ ...bare, itinerary: [{ day: 1, date: 'x', title: 't', blocks: undefined }] }).itinerary[0].blocks, []);

    // packTripsIntoBatches empty + split
    assert.deepEqual(budgetHelper.packTripsIntoBatches([]), []);
    const batches = budgetHelper.packTripsIntoBatches([rich, newer], 500);
    assert.equal(batches.length, 2);

    // fitTripsWithinByteBudget: direct fit, compact fit, and drop fit
    const verboseTrip = makeTrip('verbose', {
        summary: 'S'.repeat(600),
        notebookSummary: 'N'.repeat(600)
    });
    const direct = budgetHelper.fitTripsWithinByteBudget([verboseTrip], {}, 50000);
    assert.equal(direct.droppedCount, 0);
    assert.equal(direct.shouldChunk, false);

    const compactOnly = budgetHelper.fitTripsWithinByteBudget([verboseTrip], {}, direct.bytes - 400);
    assert.equal(compactOnly.droppedCount, 0);
    assert.equal(compactOnly.trips[0].summary, '');

    const dropped = budgetHelper.fitTripsWithinByteBudget([verboseTrip, makeTrip('v2')], {}, 900);
    assert.ok(dropped.droppedCount >= 1);
    assert.ok(budgetHelper.fitTripsWithinByteBudget([verboseTrip], {}).bytes > 0);
});

test('cloud-db: enforces >=1500ms debounce constant, skips unchanged hash unless forced, and auto-chunks >400KB with 0 warnings', async () => {
    assert.ok(cloudDb.CLOUD_SYNC_DEBOUNCE_MS >= 1500, `Expected debounce >= 1500ms, got ${cloudDb.CLOUD_SYNC_DEBOUNCE_MS}`);

    const calls = [];
    const warnings = [];
    global.fetch = async (url, init) => {
        calls.push({ url, method: init?.method, body: init?.body });
        return { ok: true, status: 200, text: async () => '{}' };
    };
    console.warn = (...args) => { warnings.push(args.join(' ')); };

    const cfg = { databaseUrl: 'https://du-hi-cloud-proxy.mquandvr.workers.dev' };
    const t1 = makeTrip('diff-1');

    // First push succeeds
    assert.equal(await cloudDb.pushTripsToCloud([t1, t1], {}, cfg), true);
    assert.equal(calls.length, 1);
    assert.equal(cloudDb.getCloudSyncStatus(), 'ok');

    // Second identical push is skipped via hash diff
    assert.equal(await cloudDb.pushTripsToCloud([t1], {}, cfg), true);
    assert.equal(calls.length, 1, 'Identical sanitized payload must not trigger duplicate PUT');

    // Forced push bypasses diff cache
    assert.equal(await cloudDb.pushTripsToCloud([t1], {}, cfg, { isForce: true }), true);
    assert.equal(calls.length, 2);

    // Payload > 400 KB: direct Firebase RTDB chunks per-trip (0 warnings), while proxy compacts <= 140 KB (0 404s, 0 warnings)
    const bigTrips = Array.from({ length: 28 }, (_, idx) => makeTrip(`big-${idx}`, {
        headline: `Big trip ${idx} ${'X'.repeat(1200)}`,
        summary: 'Y'.repeat(1500),
        places: Array.from({ length: 20 }, (__, pIdx) => ({
            id: `p-${idx}-${pIdx}`, name: `Place ${pIdx} ${'Z'.repeat(260)}`, category: 'play',
            address: `Street ${'A'.repeat(240)}`, area: 'Center', lat: 16.06, lng: 108.22,
            priceVnd: 10000, priceNote: 'Ticket', highlight: 'H'.repeat(220),
            transportHint: 'Taxi', durationMin: 60, recommendedPeriod: 'morning', selected: true, day: 1
        }))
    }));
    const rawBytes = budgetHelper.getUtf8ByteLength(JSON.stringify({ trips: bigTrips, tombstones: {} }));
    assert.ok(rawBytes > budgetHelper.CLOUD_PAYLOAD_CHUNK_THRESHOLD_BYTES, `Expected test payload > 400 KB, got ${rawBytes}`);

    calls.length = 0;
    const proxyCompactOk = await cloudDb.pushTripsToCloud(bigTrips, { del1: '2026-12-20T00:00:00.000Z' }, cfg);
    assert.equal(proxyCompactOk, true);
    assert.equal(calls.length, 1, 'Worker proxy must stay on single collection PUT (never 404 per-trip PUT)');
    assert.ok(budgetHelper.getUtf8ByteLength(calls[0].body) <= budgetHelper.CLOUD_PAYLOAD_TARGET_BYTES, 'Proxy payload must be compacted <= 140 KB');

    calls.length = 0;
    const fbCfg = { databaseUrl: 'https://demo-app.firebaseio.com' };
    const chunkedOk = await cloudDb.pushTripsToCloud(bigTrips, { del1: '2026-12-20T00:00:00.000Z' }, fbCfg);
    assert.equal(chunkedOk, true);
    assert.equal(calls.length, bigTrips.length + 1, 'Direct Firebase RTDB should PUT each trip individually + PATCH tombstones');
    assert.equal(calls[calls.length - 1].method, 'PATCH');
    assert.equal(warnings.filter(w => w.includes('Large payload warning')).length, 0, 'Must emit 0 Large payload warnings');
});

test('cloud-db: try/catch logs full diagnostic errors without unhandled rejections on HTTP/network failure', async () => {
    const warnings = [];
    console.warn = (...args) => { warnings.push(args.map(a => (typeof a === 'object' ? JSON.stringify(a) : String(a))).join(' ')); };

    const cfg = { databaseUrl: 'https://du-hi-cloud-proxy.mquandvr.workers.dev' };
    const fbCfg = { databaseUrl: 'https://demo-app.firebaseio.com' };

    // Collection push network throw
    global.fetch = async () => { throw new Error('ECONNRESET'); };
    assert.equal(await cloudDb.pushTripsToCloud([makeTrip('err-1')], {}, cfg), false);
    assert.equal(cloudDb.getCloudSyncStatus(), 'error');
    assert.ok(warnings.some(w => w.includes('ECONNRESET') && w.includes('push')));

    // Collection push HTTP 500
    warnings.length = 0;
    global.fetch = async () => ({ ok: false, status: 500, statusText: 'Server Error', text: async () => 'boom' });
    assert.equal(await cloudDb.pushTripsToCloud([makeTrip('err-2')], {}, cfg), false);
    assert.ok(warnings.some(w => w.includes('HTTP_500') && w.includes('boom')));

    // Per-trip chunked push network throw + PATCH throw + HTTP 503
    warnings.length = 0;
    global.fetch = async () => { throw new Error('CHUNK_NET_FAIL'); };
    assert.equal(await cloudDb.pushTripsToCloud([makeTrip('err-3')], {}, fbCfg), false);
    assert.ok(warnings.some(w => w.includes('CHUNK_NET_FAIL') && w.includes('push-trip')));

    warnings.length = 0;
    global.fetch = async (url, init) => {
        if (init?.method === 'PATCH') throw new Error('PATCH_META_FAIL');
        return { ok: true, status: 200, text: async () => '{}' };
    };
    assert.equal(await cloudDb.pushTripsToCloud([makeTrip('err-4')], {}, fbCfg), false);
    assert.ok(warnings.some(w => w.includes('PATCH_META_FAIL') && w.includes('patch-meta')));

    warnings.length = 0;
    global.fetch = async () => ({ ok: false, status: 503, statusText: 'Unavailable', text: async () => 'retry' });
    assert.equal(await cloudDb.pushTripsToCloud([makeTrip('err-5')], {}, fbCfg), false);
    assert.ok(warnings.some(w => w.includes('HTTP_503') && w.includes('retry')));
});
