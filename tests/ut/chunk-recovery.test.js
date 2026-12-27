'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const origFetch = global.fetch;
const origWindow = global.window;
const origPerformanceDesc = Object.getOwnPropertyDescriptor(globalThis, 'performance');

let chunkRecovery;

test.before(async () => {
    chunkRecovery = await loadTsModule(path.join(ROOT, 'src/common/data/chunk-recovery.helper.ts'));
});

test.afterEach(() => {
    global.fetch = origFetch;
    global.window = origWindow;
    if (origPerformanceDesc) Object.defineProperty(globalThis, 'performance', origPerformanceDesc);
});

test('importWithChunkRecovery returns module directly on success and reports ok status', async () => {
    const statuses = [];
    const mod = await chunkRecovery.importWithChunkRecovery(
        'guide',
        async () => ({ openUserGuide: () => {} }),
        { onStatus: (st, ms) => statuses.push({ st, ms }) }
    );
    assert.equal(typeof mod.openUserGuide, 'function');
    assert.equal(statuses.length, 1);
    assert.equal(statuses[0].st, 'ok');
    assert.ok(statuses[0].ms >= 0);
});

test('importWithChunkRecovery recovers stale chunk from chunk-manifest.json and reports recovered status', async () => {
    const statuses = [];
    const importedUrls = [];
    global.window = { location: { href: 'https://example.com/app/#planner' } };

    const mod = await chunkRecovery.importWithChunkRecovery(
        'lazy-entry',
        async () => { throw new TypeError('Failed to fetch dynamically imported module'); },
        {
            fetchFn: async (url, init) => {
                assert.equal(url, './chunk-manifest.json');
                assert.equal(init.cache, 'no-store');
                return {
                    ok: true,
                    json: async () => ({ chunks: { 'lazy-entry': './chunks/lazy-entry-NEW12345.js' } })
                };
            },
            dynamicImport: async resolvedUrl => {
                importedUrls.push(resolvedUrl);
                return { registerItineraryFeatures: () => true };
            },
            validate: m => typeof m.registerItineraryFeatures === 'function',
            onStatus: (st, ms) => statuses.push({ st, ms })
        }
    );

    assert.equal(importedUrls[0], 'https://example.com/app/chunks/lazy-entry-NEW12345.js');
    assert.equal(mod.registerItineraryFeatures(), true);
    assert.equal(statuses.length, 1);
    assert.equal(statuses[0].st, 'recovered');
});

test('recoverChunkFromManifest rejects unsafe paths, non-ok manifest, invalid modules, and missing fetch', async () => {
    global.fetch = undefined;
    assert.equal(await chunkRecovery.recoverChunkFromManifest('guide'), null);
    assert.equal(await chunkRecovery.recoverChunkFromManifest('', {
        fetchFn: async () => ({ ok: true, json: async () => ({}) })
    }), null);

    // Non-OK manifest (503)
    assert.equal(await chunkRecovery.recoverChunkFromManifest('guide', {
        fetchFn: async () => ({ ok: false, status: 503 })
    }), null);

    // Unsafe traversal path & external URL
    for (const badPath of ['../evil.js', './chunks/../evil.js', 'https://evil.test/x.js', 42]) {
        const res = await chunkRecovery.recoverChunkFromManifest('guide', {
            fetchFn: async () => ({ ok: true, json: async () => ({ chunks: { guide: badPath } }) }),
            dynamicImport: async () => { throw new Error('Should never import unsafe URL'); }
        });
        assert.equal(res, null);
    }

    // Failed validate callback
    assert.equal(await chunkRecovery.recoverChunkFromManifest('guide', {
        fetchFn: async () => ({ ok: true, json: async () => ({ chunks: { guide: './chunks/guide-ABC12345.js' } }) }),
        dynamicImport: async () => ({ wrong: true }),
        validate: m => typeof m.openUserGuide === 'function'
    }), null);

    // Dynamic import throws
    assert.equal(await chunkRecovery.recoverChunkFromManifest('guide', {
        fetchFn: async () => ({ ok: true, json: async () => ({ chunks: { guide: './chunks/guide-ABC12345.js' } }) }),
        dynamicImport: async () => { throw new Error('Network down'); }
    }), null);

    // Null module
    assert.equal(await chunkRecovery.recoverChunkFromManifest('guide', {
        fetchFn: async () => ({ ok: true, json: async () => ({ chunks: { guide: './chunks/guide-ABC12345.js' } }) }),
        dynamicImport: async () => null
    }), null);

    // Without window resolves relative path directly
    global.window = undefined;
    const relMod = await chunkRecovery.recoverChunkFromManifest('guide', {
        fetchFn: async () => ({ ok: true, json: async () => ({ chunks: { guide: './chunks/guide-REL12345.js' } }) }),
        dynamicImport: async u => ({ url: u })
    });
    assert.equal(relMod.url, './chunks/guide-REL12345.js');
});

test('importWithChunkRecovery rethrows primary error and reports failed status when recovery fails', async () => {
    const statuses = [];
    const primary = new TypeError('Chunk 404');
    await assert.rejects(
        () => chunkRecovery.importWithChunkRecovery(
            'visa-export.lazy',
            async () => { throw primary; },
            {
                fetchFn: async () => ({ ok: false, status: 503 }),
                onStatus: st => statuses.push(st)
            }
        ),
        err => err === primary
    );
    assert.deepEqual(statuses, ['failed']);
});

test('chunk-recovery covers default fetch, custom manifestUrl, default dynamicImport, and Date.now fallback', async () => {
    Object.defineProperty(globalThis, 'performance', { value: undefined, configurable: true, writable: true });
    const direct = await chunkRecovery.importWithChunkRecovery('direct', async () => ({ ok: 1 }));
    assert.equal(direct.ok, 1);

    let seenUrl = '';
    global.fetch = async (url) => {
        seenUrl = url;
        return { ok: true, json: async () => ({ chunks: { 'missing-mod': './chunks/does-not-exist-test.js' } }) };
    };
    global.window = undefined;
    const defaultImportResult = await chunkRecovery.recoverChunkFromManifest('missing-mod', {
        manifestUrl: './custom-manifest.json'
    });
    assert.equal(seenUrl, './custom-manifest.json');
    assert.equal(defaultImportResult, null);

    // Omitted options on failure path rethrows primary error cleanly
    global.fetch = async () => ({ ok: false, status: 404 });
    await assert.rejects(
        () => chunkRecovery.importWithChunkRecovery('missing-mod', async () => { throw new Error('404'); }),
        /404/
    );
});
