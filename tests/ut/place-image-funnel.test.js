'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

function loadTs(relPath) {
    return require('../helpers/ts-resolve-hook.cjs').loadTsModule(path.resolve(__dirname, '../..', relPath));
}

let placeImg;
test.before(async () => {
    placeImg = await loadTs('src/services/place-image.helper.ts');
});

function jsonRes(body, ok = true, status = 200) {
    return {
        ok,
        status,
        json: async () => body,
        text: async () => JSON.stringify(body)
    };
}

test('Tier 1 resolves OSM direct image, wikidata P18, and filters svg/map files', async () => {
    placeImg.clearPlaceImageCache();

    // Direct OSM image URL
    const direct = await placeImg.resolvePlaceRealImage({
        name: 'Quán Phở Gia Truyền',
        destination: 'Hà Nội',
        category: 'food',
        osmTags: { image: 'https://upload.wikimedia.org/wikipedia/commons/pho_bowl.jpg' }
    }, {
        fetchFn: async () => { throw new Error('Direct OSM image should not fetch'); }
    });
    assert.equal(direct.source, 'osm-tag');
    assert.equal(direct.url, 'https://upload.wikimedia.org/wikipedia/commons/pho_bowl.jpg');

    // Wikidata P18 -> Commons imageinfo
    const wdCalls = [];
    const wd = await placeImg.resolvePlaceRealImage({
        name: 'Cầu Rồng',
        destination: 'Đà Nẵng',
        category: 'play',
        osmTags: { wikidata: 'Q10751908' }
    }, {
        targetCount: 1,
        fetchFn: async (url) => {
            wdCalls.push(url);
            if (url.includes('wikidata.org') && url.includes('property=P18')) {
                return jsonRes({ claims: { P18: [{ mainsnak: { datavalue: { value: 'Dragon_Bridge_Danang.jpg' } } }] } });
            }
            if (url.includes('commons.wikimedia.org') && url.includes('Dragon_Bridge_Danang.jpg')) {
                return jsonRes({
                    query: { pages: { '1': { title: 'File:Dragon_Bridge_Danang.jpg', imageinfo: [{ thumburl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/Dragon_Bridge_Danang.jpg' }] } } }
                });
            }
            return jsonRes({}, false, 404);
        }
    });
    assert.equal(wd.source, 'osm-tag');
    assert.match(wd.url, /Dragon_Bridge_Danang\.jpg$/);
    assert.equal(wdCalls.length, 2);

    // Filter checks
    assert.equal(placeImg.isAcceptableRealPhotoUrl('https://upload.wikimedia.org/foo.svg'), false);
    assert.equal(placeImg.isAcceptableRealPhotoUrl('https://upload.wikimedia.org/doc.pdf'), false);
    assert.equal(placeImg.isAcceptableRealPhotoUrl('https://upload.wikimedia.org/Vietnam_locator_map.png'), false);
    assert.equal(placeImg.isAcceptableRealPhotoUrl('https://upload.wikimedia.org/My_Khe_Beach.jpg'), true);
});

test('Tier 2 uses Wikimedia Commons geosearch by coordinates and filters bad files', async () => {
    placeImg.clearPlaceImageCache();
    let geoUrlCalled = '';
    const res = await placeImg.resolvePlaceRealImage({
        name: 'Bãi biển Mỹ Khê',
        destination: 'Đà Nẵng',
        category: 'play',
        lat: 16.0595,
        lng: 108.2468
    }, {
        fetchFn: async (url) => {
            if (url.includes('generator=geosearch')) {
                geoUrlCalled = url;
                return jsonRes({
                    query: {
                        pages: {
                            '1': { title: 'File:Danang_map.svg', imageinfo: [{ thumburl: 'https://upload.wikimedia.org/Danang_map.svg' }] },
                            '2': { title: 'File:My_Khe_Beach_Sunrise.jpg', imageinfo: [{ thumburl: 'https://upload.wikimedia.org/My_Khe_Beach_Sunrise.jpg' }] }
                        }
                    }
                });
            }
            return jsonRes({ query: { pages: {} } });
        }
    });
    assert.ok(geoUrlCalled.includes('ggsradius=250'));
    assert.ok(geoUrlCalled.includes('ggsnamespace=6'));
    assert.ok(geoUrlCalled.includes('ggslimit=12'));
    assert.equal(res.source, 'wikimedia-geosearch');
    assert.match(res.url, /My_Khe_Beach_Sunrise\.jpg$/);

    // Cache hit on second call
    const cached = await placeImg.resolvePlaceRealImage({
        name: 'Bãi biển Mỹ Khê',
        destination: 'Đà Nẵng',
        category: 'play',
        lat: 16.0595,
        lng: 108.2468
    }, {
        fetchFn: async () => { throw new Error('Should hit cache'); }
    });
    assert.equal(cached.isCached, true);
    assert.equal(cached.url, res.url);
});

test('Tier 3 extracts food dish keyword for small restaurants/cafes', async () => {
    placeImg.clearPlaceImageCache();
    assert.equal(placeImg.extractFoodSearchKeyword({ name: 'Bánh Mì Bà Lan', category: 'food' }), 'Banh mi Vietnamese sandwich');
    assert.equal(placeImg.extractFoodSearchKeyword({ name: 'Cà Phê Trứng Giảng', category: 'cafe' }), 'Specialty coffee cafe cup');
    assert.equal(placeImg.extractFoodSearchKeyword({ name: 'Hải Sản Bé Mặn', category: 'food' }), 'Grilled seafood shrimp fish dish');
    assert.equal(placeImg.extractFoodSearchKeyword({ name: 'Lẩu Bò Nhà Gỗ', category: 'food' }), 'Hot pot Asian food');
    assert.equal(placeImg.extractFoodSearchKeyword({ name: 'Nanxiang Steamed Bun Restaurant', highlight: 'Tiểu long bao nổi tiếng gần Dự Viên', category: 'food' }), 'Xiaolongbao steamed buns Shanghai');
    assert.equal(placeImg.extractFoodSearchKeyword({ name: 'Quán Ẩn Danh Không Rõ Món', category: 'food' }), '');

    const searches = [];
    const res = await placeImg.resolvePlaceRealImage({
        name: 'Quán Phở Cô Tư Hẻm Nhỏ',
        destination: 'Đà Nẵng',
        category: 'food',
        lat: 16.061,
        lng: 108.221
    }, {
        fetchFn: async (url) => {
            if (url.includes('gsrsearch=')) {
                const u = new URL(url);
                const q = u.searchParams.get('gsrsearch') || '';
                searches.push(q);
                if (q.includes('Pho Vietnamese noodle soup')) {
                    return jsonRes({
                        query: {
                            pages: {
                                '5': { title: 'File:Pho_Bo_Vietnam.jpg', imageinfo: [{ thumburl: 'https://upload.wikimedia.org/Pho_Bo_Vietnam.jpg' }] }
                            }
                        }
                    });
                }
            }
            return jsonRes({ query: { pages: {} } });
        }
    });
    assert.equal(res.source, 'food-keyword');
    assert.match(res.url, /Pho_Bo_Vietnam\.jpg$/);
    assert.ok(searches.some(q => q.includes('Pho Vietnamese noodle soup')));
});

test('Tier 4 queries Mapillary street-level photo within 50m when token is configured', async () => {
    placeImg.clearPlaceImageCache();
    let mapillaryUrl = '';
    const res = await placeImg.resolvePlaceRealImage({
        name: 'Hidden Alley Spot',
        destination: '',
        category: 'play',
        lat: 16.0544,
        lng: 108.2222
    }, {
        mapillaryToken: 'MLY|test-token',
        fetchFn: async (url) => {
            if (url.includes('graph.mapillary.com/images')) {
                mapillaryUrl = url;
                return jsonRes({
                    data: [{ id: '123', thumb_1024_url: 'https://scontent.xx.fbcdn.net/mapillary_street_123.jpg' }]
                });
            }
            return jsonRes({ query: { pages: {} } });
        }
    });
    assert.ok(mapillaryUrl.includes('access_token=MLY%7Ctest-token'));
    assert.ok(mapillaryUrl.includes('bbox='));
    assert.equal(res.source, 'mapillary');
    assert.match(res.url, /mapillary_street_123\.jpg$/);
});

test('Funnel accumulates 4+ unique real photos across tiers for gallery/carousel', async () => {
    placeImg.clearPlaceImageCache();
    const res = await placeImg.resolvePlaceRealImage({
        name: 'Cầu Rồng Đà Nẵng',
        destination: 'Đà Nẵng',
        category: 'play',
        lat: 16.0611,
        lng: 108.2275,
        osmTags: { wikimedia_commons: 'File:Dragon_1.jpg' }
    }, {
        targetCount: 4,
        fetchFn: async (url) => {
            if (url.includes('titles=File%3ADragon_1.jpg')) {
                return jsonRes({
                    query: { pages: { '1': { title: 'File:Dragon_1.jpg', imageinfo: [{ thumburl: 'https://upload.wikimedia.org/Dragon_1.jpg' }] } } }
                });
            }
            if (url.includes('generator=geosearch')) {
                return jsonRes({
                    query: {
                        pages: {
                            '2': { title: 'File:Dragon_2.jpg', imageinfo: [{ thumburl: 'https://upload.wikimedia.org/Dragon_2.jpg' }] },
                            '3': { title: 'File:Dragon_3.jpg', imageinfo: [{ thumburl: 'https://upload.wikimedia.org/Dragon_3.jpg' }] }
                        }
                    }
                });
            }
            if (url.includes('generator=search') && url.includes('commons.wikimedia.org')) {
                return jsonRes({
                    query: {
                        pages: {
                            '4': { title: 'File:Dragon_Bridge_Da_Nang_4.jpg', imageinfo: [{ thumburl: 'https://upload.wikimedia.org/Dragon_Bridge_Da_Nang_4.jpg' }] },
                            '5': { title: 'File:Dragon_Bridge_Da_Nang_5.jpg', imageinfo: [{ thumburl: 'https://upload.wikimedia.org/Dragon_Bridge_Da_Nang_5.jpg' }] }
                        }
                    }
                });
            }
            return jsonRes({ query: { pages: {} } });
        }
    });
    assert.equal(res.source, 'osm-tag');
    assert.equal(res.urls.length, 4);
    assert.deepEqual(res.urls, [
        'https://upload.wikimedia.org/Dragon_1.jpg',
        'https://upload.wikimedia.org/Dragon_2.jpg',
        'https://upload.wikimedia.org/Dragon_3.jpg',
        'https://upload.wikimedia.org/Dragon_Bridge_Da_Nang_4.jpg'
    ]);
});

test('Rejects personal portraits, ceremonies, propaganda, offices, and off-topic geosearch for restaurants', async () => {
    placeImg.clearPlaceImageCache();

    // Direct blocklist checks
    assert.equal(placeImg.isAcceptableRealPhotoUrl('https://upload.wikimedia.org/Portrait_of_man.jpg'), false);
    assert.equal(placeImg.isAcceptableRealPhotoUrl('https://upload.wikimedia.org/Family_selfie_beach.jpg'), false);
    assert.equal(placeImg.isAcceptableRealPhotoUrl('https://upload.wikimedia.org/Communist_propaganda_of_Da_Nang_in_2015_18.jpg'), false);
    assert.equal(placeImg.isAcceptableRealPhotoUrl('https://upload.wikimedia.org/UBND_xa_Dai_Thang.jpg'), false);
    assert.equal(placeImg.isAcceptableRealPhotoUrl('https://upload.wikimedia.org/Grand_Opening_of_the_Maker_Innovation_Space.jpg'), false);
    assert.equal(placeImg.isAcceptableRealPhotoUrl('https://upload.wikimedia.org/Sepiella_inermis_389528119.jpg'), false);

    // Restaurant geosearch rejects nearby theatre/statue and resolves actual Mi Quang dish photo
    const res = await placeImg.resolvePlaceRealImage({
        name: 'Mì Quảng Bà Mua',
        destination: 'Đà Nẵng',
        category: 'food',
        lat: 16.068,
        lng: 108.221
    }, {
        targetCount: 2,
        fetchFn: async (url) => {
            if (url.includes('generator=geosearch')) {
                return jsonRes({
                    query: {
                        pages: {
                            '1': { title: 'File:Trung_Vuong_Theatre_front.JPG', imageinfo: [{ thumburl: 'https://upload.wikimedia.org/Trung_Vuong_Theatre_front.JPG' }] },
                            '2': { title: 'File:Quan_Am_statue_in_Da_Nang.jpg', imageinfo: [{ thumburl: 'https://upload.wikimedia.org/Quan_Am_statue_in_Da_Nang.jpg' }] }
                        }
                    }
                });
            }
            if (url.includes('generator=search') && url.includes('commons.wikimedia.org')) {
                return jsonRes({
                    query: {
                        pages: {
                            '3': { title: 'File:Mi_Quang_Da_Nang_bowl.jpg', imageinfo: [{ thumburl: 'https://upload.wikimedia.org/Mi_Quang_Da_Nang_bowl.jpg' }] },
                            '4': { title: 'File:Vietnamese_noodle_dish.jpg', imageinfo: [{ thumburl: 'https://upload.wikimedia.org/Vietnamese_noodle_dish.jpg' }] }
                        }
                    }
                });
            }
            return jsonRes({ query: { pages: {} } });
        }
    });
    assert.equal(res.source, 'food-keyword');
    assert.deepEqual(res.urls, [
        'https://upload.wikimedia.org/Mi_Quang_Da_Nang_bowl.jpg',
        'https://upload.wikimedia.org/Vietnamese_noodle_dish.jpg'
    ]);
});
