'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const loadSrc = rel => loadTsModule(path.join(ROOT, rel));

let entityMod, compoundMod, runnerMod, placeImg, cacheMod, hotelImg, syncMod, loaderMod, limiterMod;
const orig = { fetch: globalThis.fetch, localStorage: globalThis.localStorage };

test.before(async () => {
    [entityMod, compoundMod, runnerMod, placeImg, cacheMod, hotelImg, syncMod, loaderMod, limiterMod] = await Promise.all([
        loadSrc('src/common/ui/place-image-entity.helper.ts'),
        loadSrc('src/services/place-image-compound.helper.ts'),
        loadSrc('src/services/place-image-runner.helper.ts'),
        loadSrc('src/services/place-image.helper.ts'),
        loadSrc('src/services/place-image-cache.helper.ts'),
        loadSrc('src/features/hotel/infrastructure/hotel-wikimedia-image.helper.ts'),
        loadSrc('src/features/itinerary/ui/controllers/place-image-sync.helper.ts'),
        loadSrc('src/common/ui/image-progressive-loader.ts'),
        loadSrc('src/services/wikimedia-rate-limiter.helper.ts')
    ]);
});

test.afterEach(() => {
    globalThis.fetch = orig.fetch;
    globalThis.localStorage = orig.localStorage;
    placeImg.clearPlaceImageCache();
    loaderMod.setImageQualityMode('balanced');
    loaderMod.resetProgressiveImageCache();
    limiterMod.resetWikimediaRateLimiter();
});

const jsonRes = (body, ok = true, status = 200) => ({
    ok, status, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body)
});
const pageImg = (title, thumburl) => ({ title, imageinfo: [{ thumburl, mime: 'image/jpeg' }] });

test('place-image-entity.helper edge branches: splitter, interleave, food streets, dish queries, skyline noise, dedup helpers', () => {
    assert.deepEqual(entityMod.splitCompoundPlaceEntities({ name: '', category: 'play' }), []);
    assert.deepEqual(entityMod.splitCompoundPlaceEntities({ name: 'Single Landmark', category: 'play' }), []);
    assert.deepEqual(entityMod.splitCompoundPlaceEntities({ name: 'AB & Road & Disneytown & Disneytown', category: 'play' }), []);
    const capped = entityMod.splitCompoundPlaceEntities({ name: 'Alpha & Beta & Gamma & Delta (仅一个)', destination: 'Shanghai', category: 'play' });
    assert.equal(capped.length, 3);
    assert.equal(capped[0].nativeName, undefined);
    assert.equal(entityMod.splitCompoundPlaceEntities({ name: 'Chùa Một & Chùa Hai', destination: 'Shanghai', category: 'play' }).length, 2);

    assert.deepEqual(
        entityMod.interleaveRoundRobinUrls([['', 'https://img.test/Dup.jpg', 'https://img.test/A.jpg', 'https://img.test/A.jpg'], ['https://img.test/B.jpg', 'https://img.test/C.jpg']], 2, new Set(['dup.jpg'])),
        ['https://img.test/A.jpg', 'https://img.test/B.jpg']
    );
    assert.deepEqual(entityMod.interleaveRoundRobinUrls([['https://img.test/X.jpg']], 3), ['https://img.test/X.jpg']);

    assert.equal(entityMod.isFoodStreetEntity({ name: 'Huanghe Road Food Street', category: 'play' }), false);
    assert.equal(entityMod.isFoodStreetEntity({ name: '', category: 'food' }), false);
    assert.equal(entityMod.extractFoodStreetRootName({ name: '' }), null);
    assert.equal(entityMod.extractFoodStreetRootName({ name: 'Food Street' }), null);
    assert.deepEqual(entityMod.extractFoodStreetRootName({ name: 'Foo Bar Night Market', englishName: 'Foo Bar Night Market' }), { englishStreet: 'Foo Bar' });
    assert.deepEqual(entityMod.extractFoodStreetRootName({ name: '夜市 (新街夜市)' }), { englishStreet: '', nativeStreet: '新街' });

    const dishes = entityMod.extractDistinctFoodDishQueries({
        name: 'Sheng Jian Stall', highlight: 'Pan-fried Dumplings & Pork Ribs & Rice Cake',
        signatureItems: ['Pan-fried Dumplings', 'Street Snacks']
    });
    assert.ok(dishes.includes('Shengjian mantou Shanghai') && dishes.includes('生煎馒头') && dishes.includes('排骨年糕'));
    assert.deepEqual(entityMod.extractDistinctFoodDishQueries({ name: 'Plain Bistro' }), []);

    const makeBag = text => {
        const words = text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
        return { raw: text, wordSet: new Set(words), spaced: ` ${words.join(' ')} ` };
    };
    const sky = makeBag('Shanghai Skyline 东方明珠 Oriental Pearl');
    assert.equal(entityMod.hasSingleRestaurantSkylineNoise(sky.raw, sky.wordSet, sky.spaced, { name: 'Bund', category: 'play' }), false);
    assert.equal(entityMod.hasSingleRestaurantSkylineNoise(sky.raw, sky.wordSet, sky.spaced, { name: 'Huanghe Food Street', category: 'food' }), false);
    assert.equal(entityMod.hasSingleRestaurantSkylineNoise(sky.raw, sky.wordSet, sky.spaced, { name: 'Skyline Bistro', englishName: 'Oriental Pearl 东方明珠', category: 'food' }), false);
    assert.equal(entityMod.hasSingleRestaurantSkylineNoise(makeBag('东方明珠').raw, new Set(), ' ', { name: '', category: 'food' }), true);

    assert.deepEqual(entityMod.filterCrossCardDuplicateUrls(['', '?q=1', '?q=1', 'https://img.test/A.jpg', 'https://img.test/B.jpg'], undefined, 2), ['?q=1', 'https://img.test/A.jpg']);
    entityMod.claimCanonicalMediaKeys(['', '?q=1', 'https://img.test/Keep.jpg'], undefined);
    const pool = new Set();
    entityMod.claimCanonicalMediaKeys(['', '?q=1', 'https://img.test/Keep.jpg'], pool);
    assert.equal(pool.has('keep.jpg'), true);
    const collected = entityMod.collectUsedCanonicalKeys([
        { id: 'skip', imageUrl: 'https://img.test/Skip.jpg' },
        { id: 'keep', imageUrl: '/local.png', images: ['https://img.test/Hit.jpg'] },
        { id: 'empty' }
    ], 'skip');
    assert.deepEqual([...collected], ['hit.jpg']);
});

test('place-image-compound.helper full branch coverage: resolveCompoundPlaceImages & resolveFoodStreetImages', async () => {
    const profile = { name: 'Alpha & Beta', destination: 'Shanghai', category: 'play', lat: 31.23, lng: 121.48 };
    const compoundFetch = async url => {
        const u = new URL(url); const host = u.hostname; const prop = u.searchParams.get('prop') || '';
        const action = u.searchParams.get('action') || ''; const gsr = u.searchParams.get('gsrsearch') || '';
        const cm = u.searchParams.get('cmtitle') || ''; const titles = u.searchParams.get('titles') || '';
        if (cm === 'Category:AlphaZone') return jsonRes({ query: { categorymembers: [{ title: 'File:Alpha_Shanghai_Used.jpg' }, { title: 'File:Alpha_Shanghai_Ok.jpg' }] } });
        if (cm === 'Category:AlphaQ10') return jsonRes({ query: { categorymembers: [{ title: 'File:Alpha_Shanghai_WD.jpg' }] } });
        if (cm === 'Category:BetaZhZone') return jsonRes({ query: { categorymembers: [{ title: 'File:Beta_Shanghai_ZhWD.jpg' }] } });
        if (host === 'commons.wikimedia.org' && titles) {
            if (titles.includes('Alpha_Shanghai_Used')) return jsonRes({ query: { pages: [pageImg('File:Alpha_Shanghai_Used.jpg', 'https://upload.wikimedia.org/Alpha_Shanghai_Used.jpg'), pageImg('File:Alpha_Shanghai_Ok.jpg', 'https://upload.wikimedia.org/Alpha_Shanghai_Ok.jpg')] } });
            if (titles.includes('Alpha_Shanghai_WD')) return jsonRes({ query: { pages: [pageImg('File:Alpha_Shanghai_WD.jpg', 'https://upload.wikimedia.org/Alpha_Shanghai_WD.jpg')] } });
            if (titles.includes('Beta_Shanghai_ZhWD')) return jsonRes({ query: { pages: [pageImg('File:Beta_Shanghai_ZhWD.jpg', 'https://upload.wikimedia.org/Beta_Shanghai_ZhWD.jpg')] } });
        }
        if (host === 'en.wikipedia.org' && prop.includes('pageimages')) {
            if (titles.includes('Alpha')) return jsonRes({ query: { pages: [{ title: 'Alpha Shanghai', pageprops: { wikibase_item: 'Q10' }, coordinates: [{ lat: 31.23, lon: 121.48 }], thumbnail: { source: 'https://upload.wikimedia.org/Alpha_Shanghai_Wiki.jpg', width: 600, height: 400 } }] } });
            return jsonRes({ query: { pages: [{ title: 'Beta Shanghai', pageprops: { wikibase_item: 'Q20' }, coordinates: [{ lat: 31.23, lon: 121.48 }], thumbnail: { source: 'https://upload.wikimedia.org/Beta_Shanghai_Tokyo_Bad.jpg', width: 600, height: 400 } }] } });
        }
        if (host === 'en.wikipedia.org' && prop === 'images') return jsonRes({ query: { pages: [{ title: 'Alpha Shanghai', images: [{ title: 'File:Alpha_Shanghai_Gal.jpg' }] }] } });
        if (host === 'en.wikipedia.org' && prop === 'imageinfo') return jsonRes({ query: { pages: [pageImg('File:Alpha_Shanghai_Gal.jpg', 'https://upload.wikimedia.org/Alpha_Shanghai_Gal.jpg')] } });
        if (action === 'wbgetentities') {
            const id = u.searchParams.get('ids');
            if (id === 'Q10') return jsonRes({ entities: { Q10: { claims: { P373: [{ mainsnak: { datavalue: { value: 'AlphaQ10' } } }], P625: [{ mainsnak: { datavalue: { value: { latitude: 31.23, longitude: 121.48 } } } }] } } } });
            if (id === 'Q20') return jsonRes({ entities: { Q20: { claims: { P373: [{ mainsnak: { datavalue: { value: 'BetaQ20' } } }], P625: [{ mainsnak: { datavalue: { value: { latitude: 48.85, longitude: 2.35 } } } }] } } } });
            if (id === 'Q30') return jsonRes({ entities: { Q30: { claims: { P373: [{ mainsnak: { datavalue: { value: 'BetaZhZone' } } }], P625: [{ mainsnak: { datavalue: { value: { latitude: 31.23, longitude: 121.48 } } } }] } } } });
        }
        if (host === 'zh.wikipedia.org') return jsonRes({ query: { pages: [{ title: '贝塔上海', pageprops: { wikibase_item: 'Q30' }, coordinates: [{ lat: 31.23, lon: 121.48 }], thumbnail: { source: 'https://upload.wikimedia.org/Beta_上海_Zh.jpg', width: 600, height: 400 } }] } });
        if (gsr.includes('Beta')) return jsonRes({ query: { pages: [pageImg('File:Beta_Shanghai_C1.jpg', 'https://upload.wikimedia.org/Beta_Shanghai_C1.jpg')] } });
        if (gsr.includes('贝塔')) return jsonRes({ query: { pages: [pageImg('File:贝塔_Shanghai_C2.jpg', 'https://upload.wikimedia.org/Beta_Zh_Commons.jpg')] } });
        return jsonRes({ query: { pages: [] } });
    };

    const compRes = await compoundMod.resolveCompoundPlaceImages({
        input: profile, subEntities: [{ name: 'Alpha', commonsCategory: 'Category:AlphaZone' }, { name: 'Beta Shanghai', nativeName: '贝塔' }],
        destEn: 'Shanghai', doFetch: compoundFetch, targetCount: 6, usedCanonicalKeys: new Set(['alpha_shanghai_used.jpg'])
    });
    assert.equal(compRes.hasMatchedSubEntity, true);
    assert.equal(compRes.source, 'wikimedia-commons');
    assert.equal(compRes.urls.some(u => u.includes('Alpha_Shanghai_Used')), false);
    assert.ok(compRes.urls.length >= 4);

    const missRes = await compoundMod.resolveCompoundPlaceImages({
        input: profile, subEntities: [{ name: 'NoHit', nativeName: '无图' }], destEn: '', targetCount: 2,
        doFetch: async url => {
            const u = new URL(url);
            if (u.hostname === 'zh.wikipedia.org') return jsonRes({ query: { pages: [{ title: '无图', pageprops: { wikibase_item: 'Q20' } }] } });
            if (u.searchParams.get('action') === 'wbgetentities') return jsonRes({ entities: { Q20: { claims: { P373: [{ mainsnak: { datavalue: { value: 'FarCat' } } }], P625: [{ mainsnak: { datavalue: { value: { latitude: 48.85, longitude: 2.35 } } } }] } } } });
            return jsonRes({ query: { pages: [] } });
        }
    });
    assert.equal(missRes.hasMatchedSubEntity, false);

    const foodInput = { name: 'Foo Street Food Street', destination: 'Shanghai', category: 'food', lat: 31.23, lng: 121.48, signatureItems: ['Street Snacks', 'Pan-fried Dumplings', 'Braised Duck Neck'] };
    const streetRes = await compoundMod.resolveFoodStreetImages({
        input: foodInput, streetInfo: { englishStreet: 'Foo Street', nativeStreet: '福街' }, destEn: 'Shanghai', targetCount: 2,
        doFetch: async url => {
            const u = new URL(url);
            if (u.hostname === 'zh.wikipedia.org') return jsonRes({ query: { pages: [{ title: '福街', coordinates: [{ lat: 31.23, lon: 121.48 }], thumbnail: { source: 'https://upload.wikimedia.org/Foo_Street_Zh.jpg', width: 600, height: 400 } }] } });
            if (u.hostname === 'en.wikipedia.org') return jsonRes({ query: { pages: [{ title: 'Foo Street Shanghai', coordinates: [{ lat: 31.23, lon: 121.48 }], thumbnail: { source: 'https://upload.wikimedia.org/Foo_Street_En.jpg', width: 600, height: 400 } }] } });
            return jsonRes({ query: { pages: [] } });
        }
    });
    assert.equal(streetRes.source, 'wikipedia-zh');
    assert.equal(streetRes.urls.length, 2);

    const foodFallback = await compoundMod.resolveFoodStreetImages({
        input: { ...foodInput, lat: undefined, lng: undefined }, streetInfo: { englishStreet: '', nativeStreet: '福街' }, destEn: 'Shanghai', targetCount: 3,
        doFetch: async url => {
            if (new URL(url).searchParams.get('gsrsearch')?.includes('Shengjian')) return jsonRes({ query: { pages: [pageImg('File:Shengjian_Dumpling_1.jpg', 'https://upload.wikimedia.org/Shengjian_Dumpling_1.jpg')] } });
            return jsonRes({ query: { pages: [] } });
        }
    });
    assert.equal(foodFallback.source, 'food-keyword');
    assert.deepEqual(foodFallback.urls, ['https://upload.wikimedia.org/Shengjian_Dumpling_1.jpg']);

    const enCommonsStreet = await compoundMod.resolveFoodStreetImages({
        input: { name: 'Shanghai Foo Food Street', destination: 'Shanghai', category: 'food' },
        streetInfo: { englishStreet: 'Shanghai Foo' }, destEn: 'Shanghai', targetCount: 1,
        doFetch: async url => (url.includes('generator=search') ? jsonRes({ query: { pages: [pageImg('File:Shanghai_Foo_Street.jpg', 'https://upload.wikimedia.org/Shanghai_Foo_Street.jpg')] } }) : jsonRes({ query: { pages: [] } }))
    });
    assert.equal(enCommonsStreet.source, 'wikimedia-commons');
});

test('place-image-runner, place-image, hotel-wikimedia-image & place-image-sync remaining edge branches (100% L/B/F)', async () => {
    const emptyFetch = async () => jsonRes({ query: { pages: [] }, search: [] });
    assert.equal(await runnerMod.runPlaceImageResolution({ input: { name: 'RareA & RareB', destination: 'Shanghai', category: 'play' }, opts: { fetchFn: emptyFetch }, cacheKey: 'k-comp', now: 1000, targetCount: 2, tags: {}, negativeCache: new Set() }), null);
    const resFs = await runnerMod.runPlaceImageResolution({
        input: { name: 'Food Street', highlight: 'Xiaolongbao', destination: 'Shanghai', category: 'food' },
        opts: { fetchFn: async url => (url.includes('Xiaolongbao') ? jsonRes({ query: { pages: [pageImg('File:Xiaolongbao_FoodStreet.jpg', 'https://upload.wikimedia.org/Xiaolongbao_FoodStreet.jpg')] } }) : emptyFetch()) },
        cacheKey: 'k-fs', now: 1000, targetCount: 2, tags: {}, negativeCache: new Set()
    });
    assert.equal(resFs?.source, 'food-keyword');
    assert.equal(await runnerMod.runPlaceImageResolution({ input: { name: 'Unknown Road Food Street', destination: 'Shanghai', category: 'food' }, opts: { fetchFn: emptyFetch }, cacheKey: 'k-fs2', now: 1000, targetCount: 2, tags: {}, negativeCache: new Set() }), null);

    const resDish = await runnerMod.runPlaceImageResolution({
        input: { name: 'Jichangxing Crab Roe Noodles', destination: 'Shanghai', category: 'food', signatureItems: ['Crab Roe Noodles'] },
        opts: {
            usedCanonicalKeys: new Set(['blocked_crab.jpg']),
            fetchFn: async url => (url.includes('generator=search') ? jsonRes({ query: { pages: [pageImg('File:Blocked_Crab.jpg', 'https://upload.wikimedia.org/Blocked_Crab.jpg'), pageImg('File:Fresh_Crab_Roe_Noodles.jpg', 'https://upload.wikimedia.org/Fresh_Crab_Roe_Noodles.jpg')] } }) : emptyFetch())
        },
        cacheKey: 'k-dish', now: 1000, targetCount: 1, tags: {}, negativeCache: new Set()
    });
    assert.deepEqual(resDish?.urls, ['https://upload.wikimedia.org/Fresh_Crab_Roe_Noodles.jpg']);

    const ck = cacheMod.buildPlaceImageCacheKey({ category: 'play', name: 'Cached Spot', destination: 'Shanghai' });
    cacheMod.writePlaceImageCache(ck, { ts: 1000, url: 'https://upload.wikimedia.org/Cached_Spot_Shanghai.jpg', urls: ['https://upload.wikimedia.org/Cached_Spot_Shanghai.jpg'], source: 'wikipedia-en', isPartial: false });
    globalThis.fetch = emptyFetch;
    assert.equal(await placeImg.resolvePlaceRealImage({ name: 'Cached Spot', destination: 'Shanghai', category: 'play' }, { nowFn: () => 1000, usedCanonicalKeys: new Set(['cached_spot_shanghai.jpg']) }), null);

    let exhaustedCount = 0; let firstCall = true;
    await placeImg.enrichPlacesWithRealImages(
        [{ id: 'p1', name: 'Spot One', imageUrl: 'https://upload.wikimedia.org/Pre_Claimed.jpg', images: [] }, { id: 'p2', name: 'Spot Two', imageUrl: 'https://upload.wikimedia.org/Pre_Claimed.jpg', images: ['https://upload.wikimedia.org/Pre_Claimed.jpg'] }],
        'Shanghai', {}, {
            targetCount: 2, concurrency: 1, usedCanonicalKeys: new Set(['external_used.jpg']),
            fetchFn: async () => {
                if (firstCall) { firstCall = false; throw new Error('batch boom'); }
                return jsonRes({ query: { pages: [pageImg('File:External_Used.jpg', 'https://upload.wikimedia.org/External_Used.jpg')] } });
            },
            onItemExhausted: p => { exhaustedCount++; if (p.id === 'p1') throw new Error('cb boom'); }
        }
    );
    assert.equal(exhaustedCount, 2);

    const acPlace = new AbortController();
    let nowCalls = 0;
    await placeImg.enrichPlacesWithRealImages(
        [{ id: 'ab1', name: 'Abort Spot 1', bilingual: { name: { en: 'Abort Spot 1' } }, category: 'play', images: [] }, { id: 'ab2', name: 'Abort Spot 2', category: 'play', images: [] }],
        'Shanghai', {}, {
            concurrency: 2, signal: acPlace.signal,
            nowFn: () => { nowCalls++; if (nowCalls === 2) acPlace.abort(); return 1000; },
            fetchFn: async () => emptyFetch()
        }
    );
    let raceExhausted = 0;
    await placeImg.enrichPlacesWithRealImages(
        [{ id: 'rc1', name: 'Race Landmark', category: 'play', images: [] }, { id: 'rc2', name: 'Race Landmark', category: 'play', images: [] }],
        'Shanghai', {}, {
            concurrency: 2, targetCount: 1,
            fetchFn: async url => (url.includes('generator=search') ? jsonRes({ query: { pages: [pageImg('File:Race_Landmark_Shanghai.jpg', 'https://upload.wikimedia.org/Race_Landmark_Shanghai.jpg')] } }) : emptyFetch()),
            onItemExhausted: () => { raceExhausted++; }
        }
    );
    assert.equal(raceExhausted, 1);
    const acMid = new AbortController();
    await placeImg.enrichPlacesWithRealImages(
        [{ id: 'ab3', name: 'Abort Spot 3', category: 'play', images: [] }],
        'Shanghai', {}, {
            concurrency: 1, signal: acMid.signal,
            fetchFn: async () => { acMid.abort(); return emptyFetch(); }
        }
    );

    assert.deepEqual(await hotelImg.enrichHotelsWithWikimediaImages([], 'Shanghai'), []);
    let hFirst = true; const ac = new AbortController();
    const hOut = await hotelImg.enrichHotelsWithWikimediaImages(
        [{ id: 'h1', name: 'Bund Palace Hotel', bilingual: { name: { en: 'Bund Palace' } }, addressEn: '1 Bund Rd', imageUrl: 'blob:local-1', images: ['blob:local-1', 'bad-url', 'https://example.com/'] }, { id: 'h2', name: 'Aborted Hotel', images: [] }],
        'Shanghai', {}, {
            usedCanonicalKeys: new Set(['used_hotel.jpg']), concurrency: 1, signal: ac.signal,
            fetchFn: async () => { if (hFirst) { hFirst = false; throw new Error('hotel batch boom'); } ac.abort(); return emptyFetch(); }
        }
    );
    assert.deepEqual(hOut[0].images, ['blob:local-1', 'https://example.com/']);

    assert.equal(syncMod.countRealPhotos({ imageUrl: 'https://example.com/', images: ['blob:x'] }), 2);
    assert.deepEqual(syncMod.mergePhotoUrls({ imageUrl: 'https://example.com/' }, ['https://img.test/Used.jpg', 'https://img.test/Ok.jpg'], new Set(['used.jpg'])), ['https://example.com/', 'https://img.test/Ok.jpg']);
    assert.equal(syncMod.buildUsedImagePoolsFromPlan({}).get('hotel').size, 0);
    assert.deepEqual([...syncMod.buildUsedImagePoolsFromPlan({ places: [{ id: 'a', imageUrl: 'https://img.test/A.jpg' }, { id: 'b', imageUrl: 'https://img.test/B.jpg' }] }, 'a').get('play')], ['b.jpg']);
    const syncPlan = { places: [{ id: 'p1', name: '', imageUrl: 'https://img.test/Dup.jpg' }, { id: 'p2', name: 'P2', images: [] }], hotels: [{ id: 'h1', name: '', imageUrl: 'https://img.test/Hdup.jpg' }, { id: 'h2', name: 'H2', images: [] }], itinerary: [] };
    const synced = syncMod.applyResolvedPlacePhotos(syncPlan, new Map([['p2', ['https://img.test/Dup.jpg']]]), new Map([['h2', ['https://img.test/Hdup.jpg']]]));
    assert.equal(synced.places[1], syncPlan.places[1]);
    assert.equal(synced.hotels[1], syncPlan.hotels[1]);
});
