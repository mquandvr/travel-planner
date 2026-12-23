const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const esbuild = require('esbuild');

const ROOT = path.resolve(__dirname, '..', '..');

async function loadTsBundle(entryCode) {
    const res = await esbuild.build({
        stdin: { contents: entryCode, resolveDir: ROOT, loader: 'ts' },
        bundle: true,
        write: false,
        platform: 'node',
        format: 'cjs',
        target: 'es2021',
        define: {
            __TP_STATIC_MODE__: 'false',
            __TP_PROD_BUILD__: 'false',
            __TP_CLOUD_PROXY_URL__: '""',
            __TP_CLOUD_PROXY_URL_TEST__: '""',
            __TP_CLOUD_SYNC_KEY__: '""',
            __TP_FIREBASE_CONFIG_PROD__: '""',
            __TP_FIREBASE_CONFIG_TEST__: '""',
            __TP_MAPILLARY_TOKEN__: '""'
        }
    });
    const mod = { exports: {} };
    const fn = new Function('require', 'module', 'exports', res.outputFiles[0].text);
    fn(require, mod, mod.exports);
    return mod.exports;
}

test('parseImportedTrips enforces char/binary safety limits, strips markdown fences & caps records', async () => {
    const dt = await loadTsBundle(`
        export { MAX_HISTORY_IMPORT_BYTES, MAX_HISTORY_IMPORT_CHARS, parseImportedTrips } from './src/features/trip-history/domain/data-transfer';
    `);
    assert.equal(dt.MAX_HISTORY_IMPORT_BYTES, 2 * 1024 * 1024);
    assert.equal(dt.MAX_HISTORY_IMPORT_CHARS, 2_000_000);

    const tooLarge = dt.parseImportedTrips(' '.repeat(dt.MAX_HISTORY_IMPORT_CHARS + 5));
    assert.equal(tooLarge.isOk, false);
    assert.equal(tooLarge.errorKey, 'io.errFileTooLarge');

    const binaryPayload = dt.parseImportedTrips('{"trips":[\u0000]}');
    assert.equal(binaryPayload.isOk, false);
    assert.equal(binaryPayload.errorKey, 'io.errInvalidFileType');

    const fencedTrip = [
        '```json',
        JSON.stringify({
            trips: [{
                id: 't-safe-1',
                headline: 'Safe Import',
                request: { origin: 'HCMC', destination: 'Da Nang', departDate: '2027-02-06', returnDate: '2027-02-08', days: 3, adults: 2, children: 0 },
                itinerary: [],
                flights: Array.from({ length: 60 }, (_, i) => ({ id: `f-${i}` })),
                hotels: Array.from({ length: 55 }, (_, i) => ({ id: `h-${i}`, imageUrl: 'https://example.com/a.jpg', imageUrls: ['https://example.com/a.jpg', 'https://example.com/b.jpg'] })),
                places: Array.from({ length: 220 }, (_, i) => ({ id: `p-${i}`, imageUrls: ['https://example.com/p.jpg', 'javascript:alert(1)'] }))
            }]
        }),
        '```'
    ].join('\n');

    const parsed = dt.parseImportedTrips(fencedTrip);
    assert.equal(parsed.isOk, true);
    assert.equal(parsed.trips[0].flights.length, 50);
    assert.equal(parsed.trips[0].hotels.length, 50);
    assert.deepEqual(parsed.trips[0].hotels[0].images, ['https://example.com/a.jpg', 'https://example.com/b.jpg']);
    assert.equal(parsed.trips[0].places.length, 200);
    assert.deepEqual(parsed.trips[0].places[0].images, ['https://example.com/p.jpg']);
});

test('open-saved-timeline navigates directly to timeline without touching planner or pipeline', () => {
    const bootTripEventsSrc = fs.readFileSync(path.join(ROOT, 'src/app/boot-trip-events.ts'), 'utf8');
    const handlerMatch = /async function openSavedTimelineDirectly[\s\S]*?\n\}/.exec(bootTripEventsSrc);
    assert.ok(handlerMatch, 'openSavedTimelineDirectly helper must exist');
    const body = handlerMatch[0];
    assert.doesNotMatch(body, /setVisiblePage\(\s*['"]planner['"]/);
    assert.doesNotMatch(body, /setPlannerStep\(\s*['"]pipeline['"]/);
    assert.match(body, /setPlan\(\s*hydrated\s*,\s*['"]timeline['"]\s*\)/);
    assert.match(body, /setVisiblePage\(\s*['"]timeline['"]\s*\)/);

    const planStateSrc = fs.readFileSync(path.join(ROOT, 'src/features/itinerary/ui/controllers/plan-state.controller.ts'), 'utf8');
    assert.match(planStateSrc, /setPlan\([\s\S]*initialViewMode\?:\s*'workspace'\s*\|\s*'timeline'/);
    assert.match(planStateSrc, /this\._activeTab\s*=\s*this\._viewMode\s*===\s*'timeline'\s*\?\s*'days'/);
});
