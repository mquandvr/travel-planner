'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const esbuild = require('esbuild');

const ROOT = path.join(__dirname, '..', '..');

function loadTs(relPath) {
    const abs = path.join(ROOT, relPath);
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

test('no static bilingual-catalog.json exists in src/data', () => {
    assert.equal(fs.existsSync(path.join(ROOT, 'src', 'data', 'bilingual-catalog.json')), false);
});

test('tField and tFieldList handle vi/en lookup, fallback, blank strings, and plain strings', () => {
    const helper = loadTs('src/core/i18n/bilingual.helper.ts');

    assert.equal(helper.tField({ vi: 'Cầu Rồng', en: 'Dragon Bridge' }, 'vi'), 'Cầu Rồng');
    assert.equal(helper.tField({ vi: 'Cầu Rồng', en: 'Dragon Bridge' }, 'en'), 'Dragon Bridge');
    assert.equal(helper.tField({ vi: 'Chỉ có VI' }, 'en'), 'Chỉ có VI');
    assert.equal(helper.tField({ en: 'Only EN' }, 'vi'), 'Only EN');
    assert.equal(helper.tField({ vi: 'Fallback VI', en: '   ' }, 'en'), 'Fallback VI');
    assert.equal(helper.tField('Plain Text', 'en'), 'Plain Text');
    assert.equal(helper.tField(null, 'vi'), '');

    assert.deepEqual(
        helper.tFieldList({ vi: ['Hồ bơi', 'Spa'], en: ['Pool', 'Spa'] }, 'en'),
        ['Pool', 'Spa']
    );
    assert.deepEqual(
        helper.tFieldList({ vi: ['Bữa sáng'] }, 'en'),
        ['Bữa sáng']
    );
});

test('matchesBilingualQuery performs diacritic-insensitive cross-language search', () => {
    const helper = loadTs('src/core/i18n/bilingual.helper.ts');

    const fields = [
        { vi: 'Bánh Tráng Cuốn Thịt Heo Trần', en: 'Tran Pork Rice Paper Rolls' },
        { vi: 'Hải Châu, Đà Nẵng', en: 'Hai Chau, Da Nang' }
    ];

    assert.equal(helper.matchesBilingualQuery('banh trang', fields), true);
    assert.equal(helper.matchesBilingualQuery('Bánh Tráng', fields), true);
    assert.equal(helper.matchesBilingualQuery('rice paper', fields), true);
    assert.equal(helper.matchesBilingualQuery('hai chau pork', fields), true);
    assert.equal(helper.matchesBilingualQuery('sushi tokyo', fields), false);
});

test('syncDynamicBilingualCatalog creates 4 separate DB regions >= 20 items each and refreshes updatedAt on upsert without duplicates', async () => {
    const mock = installMockLocalStorage();
    try {
        const svc = loadTs('src/services/bilingual-catalog.service.ts');
        const assertMod = loadTs('src/services/bilingual-assert.ts');
        const storeMod = loadTs('src/services/bilingual-store.service.ts');
        await storeMod.clearAllBilingualRegions();
        svc.clearBilingualCatalogCache();

        const t1 = '2026-12-20T01:00:00.000Z';
        const first = await svc.syncDynamicBilingualCatalog('Đà Nẵng', t1);
        assert.equal(first.destinationKey, 'da-nang');
        assert.ok(first.hotels.length >= 20, `hotels=${first.hotels.length}`);
        assert.ok(first.dining.length >= 20, `dining=${first.dining.length}`);
        assert.ok(first.attractions.length >= 20, `attractions=${first.attractions.length}`);
        assert.ok(first.reviews.length >= 20, `reviews=${first.reviews.length}`);

        // Verify 4 completely separate localStorage keys (test_ prefix in node test env)
        assert.ok(mock.store.has('tp_col_test_hotels_da-nang'));
        assert.ok(mock.store.has('tp_col_test_dining_da-nang'));
        assert.ok(mock.store.has('tp_col_test_attractions_da-nang'));
        assert.ok(mock.store.has('tp_col_test_reviews_da-nang'));

        // Verify hotel imageUrl is safe string with no removed local assets/hotels stock paths
        for (const h of first.hotels) {
            assert.equal(typeof h.imageUrl, 'string');
            assert.ok(!h.imageUrl.includes('assets/hotels/'), `unexpected local stock asset: ${h.imageUrl}`);
        }

        // Second sync simulates creating another trip to the same destination -> upsert refreshes updatedAt with NO duplicates
        const prevUpdatedAt = new Map(first.hotels.map(h => [h.id, h.updatedAt]));
        const t2 = '2026-12-20T02:30:00.000Z';
        const second = await svc.syncDynamicBilingualCatalog('Đà Nẵng', t2);

        assert.equal(second.hotels.length, first.hotels.length);
        assert.equal(second.dining.length, first.dining.length);
        assert.equal(second.attractions.length, first.attractions.length);
        assert.equal(second.reviews.length, first.reviews.length);

        const res = assertMod.runDynamicBilingualAssertions(second, prevUpdatedAt);
        assert.equal(res.isOk, true, `errors: ${res.errors.join('; ')}`);
        assert.equal(res.hasUniqueIds, true);
        assert.equal(res.isUpsertUpdatedAtValid, true);
        assert.equal(res.isFallbackValid, true);
        assert.equal(res.missingBilingual.length, 0);
    } finally {
        mock.restore();
    }
});

test('runDynamicBilingualAssertions detects missing translations and duplicate IDs', async () => {
    const mock = installMockLocalStorage();
    try {
        const svc = loadTs('src/services/bilingual-catalog.service.ts');
        const assertMod = loadTs('src/services/bilingual-assert.ts');
        svc.clearBilingualCatalogCache();

        const valid = await svc.syncDynamicBilingualCatalog('Hà Nội', '2026-12-20T03:00:00.000Z');
        const broken = {
            ...valid,
            hotels: [
                valid.hotels[0],
                valid.hotels[0], // duplicate id
                ...valid.hotels.slice(2, 10).map((h, i) => (i === 0 ? { ...h, name: { vi: 'Thiếu EN' } } : h))
            ]
        };
        const res = assertMod.runDynamicBilingualAssertions(broken);
        assert.equal(res.isOk, false);
        assert.equal(res.hasUniqueIds, false);
        assert.ok(res.missingBilingual.some(m => m.collection === 'hotels' && m.fields.includes('name')));
    } finally {
        mock.restore();
    }
});
