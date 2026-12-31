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
let placeImg;
let limiterMod;

test.before(async () => {
    [queryMod, relMod, batchMod, wikiMod, commonsMod, placeImg, limiterMod] = await Promise.all([
        loadTs('src/common/ui/place-image-query.helper.ts'),
        loadTs('src/common/ui/place-image-relevance.helper.ts'),
        loadTs('src/services/wikimedia-batch-images.helper.ts'),
        loadTs('src/services/place-image-wiki-providers.helper.ts'),
        loadTs('src/services/place-image-commons.helper.ts'),
        loadTs('src/services/place-image.helper.ts'),
        loadTs('src/services/wikimedia-rate-limiter.helper.ts')
    ]);
});

test.afterEach(() => {
    placeImg.clearPlaceImageCache();
    limiterMod.resetWikimediaRateLimiter();
});

function jsonRes(body, ok = true, status = 200) {
    return { ok, status, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body) };
}

function assertWikiApiContract(url) {
    if (!/(wikipedia|wikimedia|wikidata)\.org\/w\/api\.php/.test(url)) return;
    const u = new URL(url);
    assert.equal(u.searchParams.get('format'), 'json', `Missing format=json in ${url}`);
    assert.equal(u.searchParams.get('formatversion'), '2', `Missing formatversion=2 in ${url}`);
    assert.equal(u.searchParams.get('origin'), '*', `Missing origin=* in ${url}`);
}

test('Ca 1: Courtyard in Jing-an Shanghai skips bare queries and rejects Austrian castle & no-coords generic articles', async () => {
    const courtyard = { name: 'Courtyard', destination: 'Shanghai', category: 'hotel', lat: 31.227, lng: 121.454 };
    assert.equal(queryMod.isStandaloneAmbiguousQuery('Courtyard', 'Shanghai'), true);
    assert.equal(queryMod.isStandaloneAmbiguousQuery('Courtyard Shanghai', 'Shanghai'), false);

    const batchUrls = [];
    const batchRes = await batchMod.batchPreResolveWikipediaImages([courtyard], 'Shanghai', {
        fetchFn: async url => { batchUrls.push(url); return jsonRes({ query: { pages: [] } }); }
    });
    assert.equal(batchRes.size, 0);
    assert.equal(batchUrls.length, 0);

    let bareWdCalls = 0;
    assert.deepEqual(await wikiMod.searchWikidataEntityImages('Courtyard', courtyard, async () => { bareWdCalls++; return jsonRes({}); }), []);
    assert.equal(bareWdCalls, 0);

    const calls = [];
    const res = await placeImg.resolvePlaceRealImage(courtyard, {
        fetchFn: async url => {
            assertWikiApiContract(url);
            calls.push(url);
            const u = new URL(url);
            if (u.searchParams.get('action') === 'wbsearchentities') {
                assert.notEqual((u.searchParams.get('search') || '').trim().toLowerCase(), 'courtyard');
                return jsonRes({
                    search: [
                        { id: 'Q1001', label: 'Courtyard', description: 'architectural space in Tyrol, Austria' },
                        { id: 'Q1002', label: 'Courtyard', description: 'generic hotel brand' }
                    ]
                });
            }
            if (u.searchParams.get('action') === 'wbgetentities' && u.searchParams.get('ids') === 'Q1002') {
                return jsonRes({
                    entities: {
                        Q1002: {
                            labels: { en: { value: 'Courtyard' }, zh: {} },
                            descriptions: { en: { value: 'generic hotel chain' }, zh: {} },
                            claims: { P373: [{ mainsnak: { datavalue: { value: 'Courtyard_hotels' } } }] }
                        }
                    }
                });
            }
            if (url.includes('en.wikipedia.org')) {
                return jsonRes({
                    query: {
                        pages: [{
                            title: 'Courtyard',
                            pageprops: { 'wikibase-shortdesc': 'Enclosed area surrounded by walls' },
                            categories: [{ title: 'Category:Architectural elements' }],
                            thumbnail: { source: 'https://upload.wikimedia.org/Castle_Courtyard_Austria.jpg', width: 800, height: 600 }
                        }]
                    }
                });
            }
            if (url.includes('commons.wikimedia.org') && u.searchParams.get('generator') === 'search') {
                return jsonRes({
                    query: {
                        pages: [{
                            title: 'File:Courtyard_Castle_Tyrol_Austria.jpg',
                            imageinfo: [{
                                thumburl: 'https://upload.wikimedia.org/Courtyard_Castle_Tyrol_Austria.jpg',
                                mime: 'image/jpeg', width: 800, height: 600,
                                extmetadata: { ImageDescription: { value: 'Medieval castle courtyard in Tyrol, Austria' } }
                            }]
                        }]
                    }
                });
            }
            return jsonRes({ query: { pages: [] } });
        }
    });
    assert.equal(res, null);
    assert.ok(calls.some(u => u.includes('action=wbsearchentities') && u.includes('Courtyard+Shanghai')));
    assert.equal(relMod.isContradictingImageUrlForPlace('https://upload.wikimedia.org/Courtyard_Castle_Austria.jpg', courtyard), true);
});

test('Ca 2: Tam (虹口三至喜来登) drops truncated Latin prefix and rejects Vietnam mall & unverified no-GPS free search', async () => {
    const sheraton = { name: 'Tam (虹口三至喜来登)', englishName: 'Tam', destination: 'Thượng Hải', category: 'hotel', lat: 31.265, lng: 121.486 };
    assert.equal(queryMod.extractEnglishQueryName(sheraton), '');
    assert.equal(queryMod.extractNativeScriptName(sheraton), '虹口三至喜来登');

    const vnMall = relMod.scoreImageRelevance({
        url: 'https://upload.wikimedia.org/Trung_t%C3%A2m_th%C6%B0%C6%A1ng_m%E1%BA%A1i_Ng%E1%BB%8Dc_Ch%C3%A2u.jpg',
        title: 'File:Trung tâm thương mại Ngọc Châu.jpg',
        isFreeSearch: true
    }, sheraton);
    assert.equal(vnMall.isAccepted, false);
    assert.deepEqual(vnMall.contradictingKeywords, ['wrong-country']);

    const noGps = relMod.scoreImageRelevance({
        url: 'https://upload.wikimedia.org/Sheraton_Exterior_View.jpg',
        title: 'File:Sheraton_Exterior_View.jpg',
        isFreeSearch: true
    }, { name: 'Sheraton Hongkou', destination: 'Shanghai', category: 'hotel', lat: 31.265, lng: 121.486 });
    assert.equal(noGps.isAccepted, false);
    assert.deepEqual(noGps.contradictingKeywords, ['unverified-no-gps']);

    const allUrls = [];
    await batchMod.batchPreResolveWikipediaImages([sheraton], 'Thượng Hải', {
        fetchFn: async url => { assertWikiApiContract(url); allUrls.push(url); return jsonRes({ query: { pages: [] } }); }
    });
    const res = await placeImg.resolvePlaceRealImage(sheraton, {
        fetchFn: async url => {
            assertWikiApiContract(url);
            allUrls.push(url);
            if (url.includes('commons.wikimedia.org') && url.includes('generator=search')) {
                return jsonRes({
                    query: {
                        pages: [
                            { title: 'File:Trung_tâm_thương_mại_Ngọc_Châu.jpg', imageinfo: [{ thumburl: 'https://upload.wikimedia.org/Trung_tam_thuong_mai_Ngoc_Chau.jpg', mime: 'image/jpeg' }] },
                            { title: 'File:Hongkou_Vietnam_Mall.jpg', imageinfo: [{ thumburl: 'https://upload.wikimedia.org/Hongkou_Vietnam_Mall.jpg', mime: 'image/jpeg' }] }
                        ]
                    }
                });
            }
            return jsonRes({ query: { pages: [] }, search: [] });
        }
    });
    assert.equal(res, null);
    assert.ok(allUrls.length > 0);
    for (const u of allUrls) {
        const parsed = new URL(u);
        for (const k of ['titles', 'search', 'gsrsearch']) {
            assert.equal(/\btam\b/i.test(parsed.searchParams.get(k) || ''), false, `Must never send truncated "Tam" in ${k}`);
        }
    }
});

test('Ca 3 & Ca 4: Rejects woodblock scanned books, non-photo MIMEs & emperor paintings; accepts real hotel facade', async () => {
    const ritz = { name: '上海浦东丽思卡尔顿酒店', destination: 'Shanghai', category: 'hotel', lat: 31.2363, lng: 121.5015 };
    assert.equal(relMod.isAcceptableRealPhotoUrl('https://upload.wikimedia.org/Scan.jpg', 'File:Scan.jpg', { mime: 'image/tiff' }), false);
    assert.equal(relMod.isAcceptableRealPhotoUrl('https://upload.wikimedia.org/Doc.png', 'File:Doc.png', { mime: 'application/pdf' }), false);
    assert.equal(relMod.isAcceptableRealPhotoUrl('https://upload.wikimedia.org/Small.jpg', 'File:Small.jpg', { mime: 'image/jpeg', width: 120, height: 120 }), false);
    assert.equal(relMod.isAcceptableRealPhotoUrl('https://upload.wikimedia.org/Banner.jpg', 'File:Banner.jpg', { mime: 'image/jpeg', width: 1000, height: 200 }), false);
    assert.equal(relMod.isAcceptableRealPhotoUrl('https://upload.wikimedia.org/Ancient.jpg', 'File:古籍木刻卷一.jpg', { mime: 'image/jpeg' }), false);
    assert.equal(relMod.isAcceptableRealPhotoUrl('https://upload.wikimedia.org/Page.png', 'File:Hotel.png', { categories: ['Scanned books', 'Woodblock manuscripts'], caption: 'Page 12 of book' }), false);
    assert.equal(relMod.isAcceptableRealPhotoUrl('https://upload.wikimedia.org/Qing.jpg', 'File:上海浦东丽思卡尔顿酒店.jpg', { categories: ['Qing dynasty paintings'], caption: 'Emperor portrait 肖像' }), false);

    let searchUrl = '';
    const commonsHits = await commonsMod.searchWikimediaCommons('上海浦东丽思卡尔顿酒店', async url => {
        assertWikiApiContract(url);
        searchUrl = url;
        return jsonRes({
            query: {
                pages: [
                    { title: 'File:上海浦东丽思卡尔顿酒店_古籍_book_page.jpg', imageinfo: [{ thumburl: 'https://upload.wikimedia.org/book_page.jpg', mime: 'image/jpeg', width: 800, height: 600 }] },
                    {
                        title: 'File:上海浦东丽思卡尔顿酒店_Emperor.jpg',
                        imageinfo: [{
                            thumburl: 'https://upload.wikimedia.org/emperor.jpg', mime: 'image/jpeg', width: 800, height: 600,
                            extmetadata: { Categories: { value: 'Paintings|Emperors of China' }, ObjectName: { value: 'Portrait of Qing Emperor' }, ImageDescription: { value: '清代皇帝画像' } }
                        }]
                    },
                    {
                        title: 'File:上海浦东丽思卡尔顿酒店_IFC_Tower_Facade.jpg',
                        imageinfo: [{
                            thumburl: 'https://upload.wikimedia.org/Ritz_Carlton_Pudong_Facade.jpg', mime: 'image/jpeg', width: 1024, height: 768,
                            extmetadata: { Categories: { value: 'Hotels in Pudong|Skyscrapers in Shanghai' }, ImageDescription: { value: 'Exterior facade of 上海浦东丽思卡尔顿酒店 in Shanghai' } }
                        }]
                    }
                ]
            }
        });
    }, undefined, 5, ritz);
    const parsedSearch = new URL(searchUrl);
    assert.ok((parsedSearch.searchParams.get('gsrsearch') || '').includes(relMod.COMMONS_CIRRUS_EXCLUSION_FILTER));
    assert.equal(parsedSearch.searchParams.get('iiprop'), 'url|size|mime|extmetadata');
    assert.deepEqual(commonsHits, ['https://upload.wikimedia.org/Ritz_Carlton_Pudong_Facade.jpg']);

    const galleryHits = await wikiMod.fetchWikipediaArticleGallery('zh', '上海浦东丽思卡尔顿酒店', async url => {
        assertWikiApiContract(url);
        if (url.includes('prop=images')) {
            return jsonRes({ query: { pages: [{ title: '上海浦东丽思卡尔顿酒店', images: [{ title: 'File:Qing_Dynasty_Robe_Artwork.jpg' }, { title: 'File:Pudong_Ritz_Tower.jpg' }] }] } });
        }
        return jsonRes({
            query: {
                pages: [
                    { title: 'File:Qing_Dynasty_Robe_Artwork.jpg', imageinfo: [{ thumburl: 'https://upload.wikimedia.org/Qing_Dynasty_Robe_Artwork.jpg', mime: 'image/jpeg', extmetadata: { Categories: { value: 'Portraits of Chinese emperors' }, ImageDescription: { value: 'Painting of emperor in dragon robe' } } }] },
                    { title: 'File:Pudong_Ritz_Tower.jpg', imageinfo: [{ thumburl: 'https://upload.wikimedia.org/Pudong_Ritz_Tower.jpg', mime: 'image/jpeg', extmetadata: { Categories: { value: 'Shanghai IFC' }, ImageDescription: { value: '上海浦东丽思卡尔顿酒店 skyscraper exterior in Shanghai' } } }] }
                ]
            }
        });
    }, undefined, 5, ritz);
    assert.deepEqual(galleryHits, ['https://upload.wikimedia.org/Pudong_Ritz_Tower.jpg']);
});

test('Ca 5: Mengxi Hotel geosearch rejects noodle/motor shops & >45m alleys, accepts close exterior & <=250m facades, else null', async () => {
    const mengxi = { name: 'Mengxi Hotel - 梦溪酒店', destination: 'Shanghai', category: 'hotel', lat: 31.2304, lng: 121.4737 };
    let geoUrl = '';
    const hits = await commonsMod.geosearchWikimediaCommons(31.2304, 121.4737, async url => {
        assertWikiApiContract(url);
        geoUrl = url;
        return jsonRes({
            query: {
                pages: [
                    { title: 'File:路边牛肉汤馆_店面.jpg', coordinates: [{ dist: 15 }], imageinfo: [{ thumburl: 'https://upload.wikimedia.org/noodle_shop.jpg', mime: 'image/jpeg' }] },
                    { title: 'File:五金电机维修店.jpg', coordinates: [{ dist: 20 }], imageinfo: [{ thumburl: 'https://upload.wikimedia.org/motor_shop.jpg', mime: 'image/jpeg' }] },
                    { title: 'File:Small_Alley_Lane_View.jpg', coordinates: [{ dist: 95 }], imageinfo: [{ thumburl: 'https://upload.wikimedia.org/alley_95m.jpg', mime: 'image/jpeg' }] },
                    { title: 'File:Street_Corner_Exterior.jpg', coordinates: [{ dist: 30 }], imageinfo: [{ thumburl: 'https://upload.wikimedia.org/close_exterior_30m.jpg', mime: 'image/jpeg' }] },
                    { title: 'File:Shanghai_Tower_Hotel_Facade.jpg', coordinates: [{ dist: 180 }], imageinfo: [{ thumburl: 'https://upload.wikimedia.org/hotel_facade_180m.jpg', mime: 'image/jpeg' }] },
                    { title: 'File:附近大厦外景.jpg', coordinates: [{ dist: 210 }], imageinfo: [{ thumburl: 'https://upload.wikimedia.org/building_cjk_210m.jpg', mime: 'image/jpeg' }] }
                ]
            }
        });
    }, undefined, 5, mengxi, 250);

    const parsedGeo = new URL(geoUrl);
    assert.equal(parsedGeo.searchParams.get('ggsprimary'), 'all');
    assert.equal(parsedGeo.searchParams.get('ggsnamespace'), '6');
    assert.deepEqual(hits, ['https://upload.wikimedia.org/close_exterior_30m.jpg', 'https://upload.wikimedia.org/hotel_facade_180m.jpg', 'https://upload.wikimedia.org/building_cjk_210m.jpg']);

    const alleyScore = relMod.scoreImageRelevance({ url: 'https://upload.wikimedia.org/alley_95m.jpg', title: 'File:Small_Alley_Lane_View.jpg', distMeters: 95, isGeosearch: true }, mengxi);
    assert.equal(alleyScore.isAccepted, false);
    assert.deepEqual(alleyScore.contradictingKeywords, ['hotel-geosearch-irrelevant']);

    const emptyRes = await placeImg.resolvePlaceRealImage(mengxi, {
        fetchFn: async url => {
            assertWikiApiContract(url);
            if (url.includes('generator=geosearch')) {
                return jsonRes({
                    query: {
                        pages: [
                            { title: 'File:牛肉汤馆.jpg', coordinates: [{ dist: 12 }], imageinfo: [{ thumburl: 'https://upload.wikimedia.org/beef_soup.jpg' }] },
                            { title: 'File:电机铺.jpg', coordinates: [{ dist: 18 }], imageinfo: [{ thumburl: 'https://upload.wikimedia.org/motor.jpg' }] },
                            { title: 'File:Alley_120m.jpg', coordinates: [{ dist: 120 }], imageinfo: [{ thumburl: 'https://upload.wikimedia.org/alley.jpg' }] }
                        ]
                    }
                });
            }
            return jsonRes({ query: { pages: [] }, search: [] });
        }
    });
    assert.equal(emptyRes, null);
});
