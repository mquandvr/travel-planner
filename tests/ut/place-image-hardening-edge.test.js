'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const loadTs = rel => require('../helpers/ts-resolve-hook.cjs').loadTsModule(path.join(ROOT, rel));

let queryMod;
let relMod;
let batchMod;
let wikiMod;
let commonsMod;
let cacheMod;
let placeImg;
let limiterMod;

test.before(async () => {
    [queryMod, relMod, batchMod, wikiMod, commonsMod, cacheMod, placeImg, limiterMod] = await Promise.all([
        loadTs('src/common/ui/place-image-query.helper.ts'),
        loadTs('src/common/ui/place-image-relevance.helper.ts'),
        loadTs('src/services/wikimedia-batch-images.helper.ts'),
        loadTs('src/services/place-image-wiki-providers.helper.ts'),
        loadTs('src/services/place-image-commons.helper.ts'),
        loadTs('src/services/place-image-cache.helper.ts'),
        loadTs('src/services/place-image.helper.ts'),
        loadTs('src/services/wikimedia-rate-limiter.helper.ts')
    ]);
});

const origLocalStorage = global.localStorage;
test.afterEach(() => {
    placeImg.clearPlaceImageCache();
    limiterMod.resetWikimediaRateLimiter();
    if (origLocalStorage === undefined) delete global.localStorage;
    else global.localStorage = origLocalStorage;
});

function jsonRes(body, ok = true, status = 200) {
    return { ok, status, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body) };
}

test('place-image-query.helper covers canonical key, diacritics, native/destination keywords, and contradiction edges', () => {
    assert.equal(queryMod.extractCanonicalMediaFilenameKey('https://upload.wikimedia.org/%E0%A4%A.jpg'), '%e0%a4%a.jpg');
    assert.equal(queryMod.extractCanonicalMediaFilenameKey('https://upload.wikimedia.org/100px-'), 'https://upload.wikimedia.org/100px-');
    assert.equal(queryMod.hasVietnameseDiacritics(''), false);
    assert.equal(queryMod.extractNativeScriptName({ name: '' }), '');
    assert.equal(queryMod.extractNativeScriptName({ name: 'X', nativeName: 'EnglishOnly' }), '');
    assert.equal(queryMod.extractNativeScriptName({ name: 'X', nativeName: '上海博物馆' }), '上海博物馆');
    assert.equal(queryMod.isForeignDestination({ name: '上海博物馆' }), true);
    assert.equal(queryMod.isForeignDestination({ name: 'Chùa 上海', destination: 'Hà Nội' }), false);
    assert.equal(queryMod.normalizeEnglishDestination('Bình Thuận'), 'binh thuan');
    assert.equal(queryMod.isTruncatedLatinPrefixWithNative('', '上海'), true);
    assert.equal(queryMod.isTruncatedLatinPrefixWithNative('center', '上海'), true);
    assert.equal(queryMod.isTruncatedLatinPrefixWithNative('Sheraton Hongkou', '上海'), false);
    assert.equal(queryMod.isTruncatedLatinPrefixWithNative('Tam', ''), false);

    assert.deepEqual(queryMod.getDestinationMatchKeywords(), []);
    assert.deepEqual(queryMod.getDestinationMatchKeywords('a'), []);
    assert.ok(queryMod.getDestinationMatchKeywords('Thượng Hải').includes('上海'));
    assert.equal(queryMod.hasDestinationMention('Shanghai'), false);
    assert.equal(queryMod.hasDestinationMention('', 'Shanghai'), false);
    assert.equal(queryMod.hasDestinationMention('上海浦东', 'Shanghai'), true);
    assert.equal(queryMod.isStandaloneAmbiguousQuery(''), true);
    assert.equal(queryMod.isStandaloneAmbiguousQuery('上海浦东丽思卡尔顿酒店'), false);

    assert.equal(queryMod.hasWrongCityContradiction(' tokyo ', { name: 'Spot' }), false);
    assert.equal(queryMod.hasWrongCountryOrForeignLanguageContradiction('Austria', ' austria ', { name: 'Spot' }), false);
    assert.equal(queryMod.hasWrongCountryOrForeignLanguageContradiction('China', ' china ', { name: 'Peace Hotel', destination: 'Shanghai' }), false);
});

test('place-image-relevance.helper covers matchesEntityAndDestination and hotel geosearch >250m / off-category', () => {
    const shPlace = { name: 'Sheraton (虹口三至喜来登)', destination: 'Shanghai', category: 'hotel', lat: 31.265, lng: 121.486 };
    assert.equal(relMod.matchesEntityAndDestination('', shPlace), false);
    assert.equal(relMod.matchesEntityAndDestination('Tokyo Shanghai 虹口三至喜来登', shPlace), false);
    assert.equal(relMod.matchesEntityAndDestination('Austria Shanghai 虹口三至喜来登', shPlace), false);
    assert.equal(relMod.matchesEntityAndDestination('上海 虹口三至喜来登 酒店', shPlace), true);
    assert.equal(relMod.matchesEntityAndDestination('Shanghai Peace Hotel', { name: 'Peace Hotel', destination: 'Shanghai', category: 'hotel' }), true);

    const over250 = relMod.scoreImageRelevance({
        url: 'https://upload.wikimedia.org/Hotel_Facade.jpg', title: 'File:Hotel_Facade.jpg', distMeters: 280, isGeosearch: true
    }, shPlace);
    assert.equal(over250.isAccepted, false);
    assert.deepEqual(over250.contradictingKeywords, ['hotel-geosearch-irrelevant']);

    const museumNear = relMod.scoreImageRelevance({
        url: 'https://upload.wikimedia.org/Nearby_Museum_Entrance.jpg', title: 'File:Nearby_Museum_Entrance.jpg', distMeters: 20, isGeosearch: true
    }, shPlace);
    assert.equal(museumNear.isAccepted, false);
    assert.deepEqual(museumNear.contradictingKeywords, ['hotel-geosearch-irrelevant']);
});

test('place-image-commons.helper covers empty batch/category, non-ok category, empty member titles & default geosearch radius', async () => {
    const failFetch = async () => jsonRes({}, false, 500);
    assert.deepEqual(await commonsMod.fetchWikimediaCommonsByTitlesBatch(['   '], failFetch), []);
    assert.deepEqual(await commonsMod.fetchWikimediaCategoryFiles('Category:   ', failFetch), []);
    assert.deepEqual(await commonsMod.fetchWikimediaCategoryFiles('Shanghai_Hotels', failFetch), []);

    const emptyMembers = await commonsMod.fetchWikimediaCategoryFiles('Shanghai_Hotels', async () => jsonRes({
        query: { categorymembers: [{}, { title: 'File:Map_logo.svg' }] }
    }));
    assert.deepEqual(emptyMembers, []);

    const radii = [];
    await commonsMod.geosearchWikimediaCommons(31.23, 121.47, async url => {
        radii.push(new URL(url).searchParams.get('ggsradius'));
        return jsonRes({ query: { pages: [] } });
    }, undefined, 5, { name: 'Hotel X', category: 'hotel' });
    await commonsMod.geosearchWikimediaCommons(31.23, 121.47, async url => {
        radii.push(new URL(url).searchParams.get('ggsradius'));
        return jsonRes({ query: { pages: [] } });
    }, undefined, 5, { name: 'Park Y', category: 'play' });
    assert.deepEqual(radii, ['120', '250']);
});

test('place-image-wiki-providers & wikimedia-batch-images cover formatversion=2 arrays, error paths & no-coords batch checks', async () => {
    const failFetch = async () => jsonRes({}, false, 500);
    assert.deepEqual(await wikiMod.fetchWikidataCategoryAndGeo('bad-id', failFetch), { urls: [], isGeoRejected: false, hasCoords: false });
    assert.deepEqual(await wikiMod.fetchWikidataCategoryAndGeo('Q999', failFetch), { urls: [], isGeoRejected: false, hasCoords: false });
    assert.deepEqual(await wikiMod.fetchWikipediaPageDetail({ lang: 'en', titleOrQuery: '   ', isExactTitle: true, doFetch: failFetch }), { urls: [] });
    assert.deepEqual(await wikiMod.fetchWikipediaPageDetail({ lang: 'en', titleOrQuery: 'Peace Hotel', isExactTitle: true, doFetch: failFetch }), { urls: [] });
    assert.deepEqual(await wikiMod.fetchWikipediaArticleGallery('en', '  ', failFetch), []);
    assert.deepEqual(await wikiMod.fetchWikipediaArticleGallery('en', 'Peace Hotel', failFetch), []);
    assert.deepEqual(await wikiMod.fetchWikipediaArticleGallery('en', 'Peace Hotel', async () => jsonRes({})), []);
    assert.deepEqual(await wikiMod.fetchWikipediaPageDetail({
        lang: 'en', titleOrQuery: 'Peace Hotel', isExactTitle: true,
        doFetch: async () => jsonRes({ query: { pages: [{ title: 'Peace Hotel', categories: [{}] }] } })
    }), { urls: [], matchedTitle: 'Peace Hotel', wikibaseItem: undefined });

    // Wikidata entity with undefined labels & descriptions rejected when no P625 coords and hint mismatches
    const noLabelGeo = await wikiMod.fetchWikidataCategoryAndGeo(
        'Q555',
        async () => jsonRes({ entities: { Q555: { claims: {} } } }),
        undefined,
        { name: 'Peace Hotel', destination: 'Shanghai', lat: 31.24, lng: 121.49 },
        5,
        'Generic Hotel'
    );
    assert.equal(noLabelGeo.isGeoRejected, true);

    // searchWikidataEntityImages: non-ok, non-place desc, wrong city/country, empty destination, native match & dest match
    const shProfile = { name: '虹口三至喜来登', destination: 'Shanghai', category: 'hotel', lat: 31.265, lng: 121.486 };
    assert.deepEqual(await wikiMod.searchWikidataEntityImages('虹口三至喜来登', shProfile, failFetch, undefined, 5, 'zh'), []);
    const wdNative = await wikiMod.searchWikidataEntityImages('虹口三至喜来登', shProfile, async url => {
        if (url.includes('action=wbsearchentities')) {
            return jsonRes({
                search: [
                    { id: 'Q1', label: '虹口三至喜来登', description: 'actor' },
                    { id: 'Q2', label: '虹口三至喜来登 Tokyo', description: 'hotel in Tokyo' },
                    { id: 'Q3', label: '虹口三至喜来登', description: 'hotel in Austria' },
                    { id: 'Q4', label: '虹口三至喜来登', description: 'hotel in Shanghai' }
                ]
            });
        }
        if (url.includes('action=wbgetentities')) {
            return jsonRes({ entities: { Q4: { labels: { zh: { value: '虹口三至喜来登' } }, descriptions: { en: { value: 'hotel in Shanghai' } }, claims: {} } } });
        }
        if (url.includes('action=wbgetclaims')) {
            return jsonRes({ claims: { P18: [{ mainsnak: { datavalue: { value: 'Sheraton_Hongkou_Shanghai.jpg' } } }] } });
        }
        return jsonRes({
            query: {
                pages: [{
                    title: 'File:虹口三至喜来登_Shanghai.jpg',
                    imageinfo: [{ thumburl: 'https://upload.wikimedia.org/Sheraton_Hongkou_Shanghai.jpg', mime: 'image/jpeg' }]
                }]
            }
        });
    }, undefined, 1, 'zh');
    assert.deepEqual(wdNative, ['https://upload.wikimedia.org/Sheraton_Hongkou_Shanghai.jpg']);

    // searchWikidataEntityImages with empty destination or missing label/desc fields falls back cleanly
    const wdNoDest = await wikiMod.searchWikidataEntityImages('Ritz Carlton Pudong', { name: 'Ritz Carlton Pudong', category: 'hotel' }, async url => {
        if (url.includes('action=wbsearchentities')) return jsonRes({ search: [{ id: 'Q88', label: 'Ritz Carlton Pudong' }] });
        if (url.includes('action=wbgetentities')) return jsonRes({ entities: { Q88: { claims: {} } } });
        if (url.includes('action=wbgetclaims')) return jsonRes({ claims: {} });
        return jsonRes({ query: { pages: [] } });
    }, undefined, 2, 'en');
    assert.deepEqual(wdNoDest, []);
    const wdNoLabel = await wikiMod.searchWikidataEntityImages('Ritz Carlton Shanghai', { name: 'Ritz Carlton', destination: 'Shanghai', category: 'hotel' }, async url => {
        if (url.includes('action=wbsearchentities')) {
            return jsonRes({ search: [{ id: 'Q89', label: 'Ritz Carlton' }, { id: 'Q90', description: 'Ritz Carlton hotel in Shanghai' }] });
        }
        if (url.includes('action=wbgetentities')) return jsonRes({ entities: { Q90: { claims: {} } } });
        if (url.includes('action=wbgetclaims')) return jsonRes({ claims: {} });
        return jsonRes({ query: { pages: [] } });
    }, undefined, 2, 'en');
    assert.deepEqual(wdNoLabel, []);

    // fetchWikipediaPageImagesBatch: empty titles, formatversion=2 array pages, categories, shortdesc, no-coords reject vs accept, relevance reject
    assert.equal((await batchMod.fetchWikipediaPageImagesBatch([], 'en', failFetch)).size, 0);
    const profiles = new Map([
        ['Generic No Coords', { name: 'Peace Hotel', destination: 'Shanghai', category: 'hotel', lat: 31.24, lng: 121.49 }],
        ['Matched No Coords', { name: 'Peace Hotel', destination: 'Shanghai', category: 'hotel', lat: 31.24, lng: 121.49 }],
        ['Far Coords Page', { name: 'Peace Hotel', destination: 'Shanghai', category: 'hotel', lat: 31.24, lng: 121.49 }],
        ['Bad Photo Page', { name: 'Peace Hotel', destination: 'Shanghai', category: 'hotel' }]
    ]);
    const batchOut = await batchMod.fetchWikipediaPageImagesBatch(
        ['Generic No Coords', 'Matched No Coords', 'Far Coords Page', 'Bad Photo Page', 'No Thumb Page'],
        'en',
        async () => jsonRes({
            query: {
                pages: [
                    { title: 'No Thumb Page' },
                    {
                        title: 'Far Coords Page',
                        coordinates: [{ lat: 47.26, lon: 11.39 }],
                        thumbnail: { source: 'https://upload.wikimedia.org/Peace_Hotel_Shanghai_Far.jpg', width: 640, height: 480 }
                    },
                    {
                        title: 'Generic No Coords',
                        categories: [{ title: 'Category:Generic things' }, {}],
                        pageprops: { 'wikibase-shortdesc': 'Unrelated topic' },
                        thumbnail: { source: 'https://upload.wikimedia.org/Generic.jpg', width: 640, height: 480 }
                    },
                    {
                        title: 'Matched No Coords',
                        categories: [{ title: 'Category:Hotels in Shanghai' }],
                        pageprops: { 'wikibase-shortdesc': 'Historic Peace Hotel in Shanghai' },
                        thumbnail: { source: 'https://upload.wikimedia.org/Peace_Hotel_Shanghai_Exterior.jpg', width: 640, height: 480 }
                    },
                    {
                        title: 'Bad Photo Page',
                        categories: [{ title: 'Category:Portraits' }],
                        thumbnail: { source: 'https://upload.wikimedia.org/Portrait_of_man.jpg', width: 640, height: 480 }
                    }
                ]
            }
        }),
        undefined,
        profiles
    );
    assert.equal(batchOut.has('Generic No Coords'), false);
    assert.equal(batchOut.has('Far Coords Page'), false);
    assert.equal(batchOut.has('Bad Photo Page'), false);
    assert.deepEqual(batchOut.get('Matched No Coords'), ['https://upload.wikimedia.org/Peace_Hotel_Shanghai_Exterior.jpg']);
});

test('API contract: NFC normalization, Mapillary is_pano & bbox, and CACHE_VERSION === 13 invalidation', async () => {
    const nfd = 'Đà Nẵng'.normalize('NFD');
    const nfc = 'Đà Nẵng'.normalize('NFC');
    assert.equal(queryMod.normalizeQueryString(nfd), nfc);
    assert.equal(cacheMod.buildPlaceImageCacheKey({ name: nfd, destination: nfd }), cacheMod.buildPlaceImageCacheKey({ name: nfc, destination: nfc }));

    let mapillaryUrl = '';
    const mapHits = await commonsMod.fetchMapillaryStreetPhoto(31.23, 121.47, 'MLY|tok', async url => {
        mapillaryUrl = url;
        return jsonRes({
            data: [
                { id: 'p1', thumb_1024_url: 'https://scontent.xx.fbcdn.net/pano_360.jpg', compass_angle: 10, is_pano: true },
                { id: 'p2', thumb_256_url: 'https://scontent.xx.fbcdn.net/street_ok_1.jpg', compass_angle: 10, is_pano: false },
                { id: 'p3', thumb_1024_url: 'https://scontent.xx.fbcdn.net/street_ok_2.jpg', compass_angle: 350, is_pano: false },
                { id: 'p4', thumb_1024_url: 'https://scontent.xx.fbcdn.net/street_ok_3.jpg', compass_angle: 180, is_pano: false }
            ]
        });
    }, undefined, 5);
    const mu = new URL(mapillaryUrl);
    assert.equal(mu.searchParams.get('fields'), 'id,thumb_1024_url,compass_angle,geometry,is_pano');
    const [minLng, minLat, maxLng, maxLat] = (mu.searchParams.get('bbox') || '').split(',').map(Number);
    assert.ok(minLng < 121.47 && maxLng > 121.47 && minLat < 31.23 && maxLat > 31.23);
    assert.deepEqual(mapHits, ['https://scontent.xx.fbcdn.net/street_ok_1.jpg', 'https://scontent.xx.fbcdn.net/street_ok_3.jpg']);

    assert.equal(cacheMod.CACHE_VERSION, 13);
    const lsStore = new Map();
    global.localStorage = { getItem: k => (lsStore.has(k) ? lsStore.get(k) : null), setItem: (k, v) => lsStore.set(k, String(v)), removeItem: k => lsStore.delete(k) };
    const key = cacheMod.buildPlaceImageCacheKey({ name: 'Courtyard', destination: 'Shanghai', category: 'hotel' });
    const stalePayload = JSON.stringify({ [key]: { ts: Date.now(), url: 'https://upload.wikimedia.org/Stale_Austrian_Castle.jpg', source: 'wikipedia-en' } });
    lsStore.set('tp_place_image_cache_v9', stalePayload);
    lsStore.set('tp_place_image_cache_v10', stalePayload);
    lsStore.set('tp_place_image_cache_v11', stalePayload);
    assert.equal(cacheMod.readPlaceImageCacheSync(key, Date.now()), null);
    assert.equal(cacheMod.findCachedPlaceImageUrlSync('Courtyard', 'Shanghai', Date.now()), '');
});
