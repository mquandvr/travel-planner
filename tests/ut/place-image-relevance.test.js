'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

function loadTs(relPath) {
    return require('../helpers/ts-resolve-hook.cjs').loadTsModule(path.resolve(__dirname, '../..', relPath));
}

let rel;
let placeImg;
let galleryRend;
let progLoader;

test.before(async () => {
    rel = await loadTs('src/common/ui/place-image-relevance.helper.ts');
    placeImg = await loadTs('src/services/place-image.helper.ts');
    galleryRend = await loadTs('src/common/ui/trip-media-gallery.renderer.ts');
    progLoader = await loadTs('src/common/ui/image-progressive-loader.ts');
});

test.afterEach(() => {
    placeImg.clearPlaceImageCache();
    progLoader.resetProgressiveImageCache();
});

function jsonRes(body, ok = true, status = 200) {
    return { ok, status, json: async () => body, text: async () => JSON.stringify(body) };
}

test('scoreImageRelevance rejects pho / noodle soup for Nanxiang Steamed Bun and accepts authentic xiaolongbao photos', () => {
    const nanxiang = {
        name: 'Nanxiang Steamed Bun Restaurant',
        destination: 'Shanghai',
        category: 'food',
        highlight: 'Tiểu long bao nổi tiếng gần Dự Viên.',
        signatureItems: ['Tiểu long bao cua', 'Steamed Soup Bun']
    };

    const phoHit = rel.scoreImageRelevance({
        url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Pho_Bo_Vietnam.jpg/640px-Pho_Bo_Vietnam.jpg',
        title: 'File:Pho_Bo_Vietnam.jpg',
        categories: ['Vietnamese noodle soup'],
        caption: 'Hot beef pho noodle soup bowl'
    }, nanxiang);
    assert.equal(phoHit.isAccepted, false);
    assert.equal(phoHit.score, 0);
    assert.ok(phoHit.contradictingKeywords.includes('pho'));
    assert.ok(phoHit.contradictingKeywords.includes('noodle soup'));

    const bunBoHit = rel.scoreImageRelevance({
        url: 'https://upload.wikimedia.org/wikipedia/commons/Bun_bo_Hue_bowl.jpg',
        title: 'File:Bun_bo_Hue_bowl.jpg'
    }, nanxiang);
    assert.equal(bunBoHit.isAccepted, false);
    assert.ok(bunBoHit.contradictingKeywords.includes('bun bo'));

    const genericRestaurantHit = rel.scoreImageRelevance({
        url: 'https://upload.wikimedia.org/wikipedia/commons/Generic_Restaurant_Food_Table.jpg',
        title: 'File:Generic_Restaurant_Food_Table.jpg',
        categories: ['Restaurants in Shanghai']
    }, nanxiang);
    assert.equal(genericRestaurantHit.isAccepted, false);
    assert.equal(genericRestaurantHit.score, 0);

    const authenticHit = rel.scoreImageRelevance({
        url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/1/12/Nanxiang_Xiaolongbao_Shanghai.jpg/640px-Nanxiang_Xiaolongbao_Shanghai.jpg',
        title: 'File:Nanxiang_Xiaolongbao_Shanghai.jpg',
        categories: ['Nanxiang Mantou dian', 'Xiaolongbao'],
        caption: 'Fresh steamed buns at Nanxiang Steamed Bun Restaurant in Shanghai'
    }, nanxiang);
    assert.equal(authenticHit.isAccepted, true);
    assert.ok(authenticHit.score >= 8);
    assert.ok(authenticHit.matchedKeywords.includes('nanxiang'));
    assert.ok(authenticHit.matchedKeywords.includes('xiaolongbao'));
    assert.deepEqual(authenticHit.contradictingKeywords, []);
});

test('scoreImageRelevance covers blocked media, malformed URI, landmark aliases, hotels, airports & cafe fallback', () => {
    const blocked = rel.scoreImageRelevance({ url: 'https://upload.wikimedia.org/Logo_map.svg', title: 'File:Logo_map.svg' }, { name: 'Yu Garden', category: 'play' });
    assert.equal(blocked.isAccepted, false);
    assert.deepEqual(blocked.contradictingKeywords, ['blocked-media']);
    assert.equal(rel.isAcceptableRealPhotoUrl('not-a-url'), false);
    assert.equal(rel.isAcceptableRealPhotoUrl('https://upload.wikimedia.org/abc.jpg', 'File:City_map.jpg'), false);
    assert.equal(rel.isAcceptableRealPhotoUrl('https://upload.wikimedia.org/abc.jpg', 'File:Group_selfie.jpg'), false);
    assert.equal(rel.isAcceptableRealPhotoUrl('https://upload.wikimedia.org/abc.jpg', 'File:Insect_1234567.jpg'), false);
    assert.equal(rel.isAcceptableRealPhotoUrl('https://upload.wikimedia.org/%E0%A4%A_photo.jpg'), true);
    assert.equal(rel.scoreImageRelevance({ url: 'https://upload.wikimedia.org/', title: 'Nanxiang' }, { name: 'Nanxiang', category: 'food', osmTags: { cuisine: 'xiaolongbao' } }).isAccepted, true);
    assert.equal(rel.extractFoodSearchKeyword({ name: 'Tiệm Góc Phố', category: 'food', osmTags: {} }), '');

    const dragon = rel.scoreImageRelevance(
        { url: 'https://upload.wikimedia.org/Dragon_Bridge_Danang.jpg', title: 'File:Dragon_Bridge_Danang.jpg' },
        { name: 'Cầu Rồng (Dragon)', destination: 'Đà Nẵng', category: 'play' }
    );
    assert.equal(dragon.isAccepted, true);

    const myKhe = rel.scoreImageRelevance(
        { url: 'https://upload.wikimedia.org/My_Khe_Beach_Sunrise.jpg', title: 'File:My_Khe_Beach_Sunrise.jpg' },
        { name: 'Bãi biển Mỹ Khê', destination: 'Đà Nẵng', category: 'play' }
    );
    assert.equal(myKhe.isAccepted, true);
    assert.ok(myKhe.matchedKeywords.includes('my khe'));

    const hotel = rel.scoreImageRelevance(
        { url: 'https://upload.wikimedia.org/Peninsula_Hotel_Shanghai_Exterior.jpg', title: 'File:Peninsula_Hotel_Shanghai_Exterior.jpg' },
        { name: 'The Peninsula Shanghai', destination: 'Shanghai', category: 'hotel' }
    );
    assert.equal(hotel.isAccepted, true);

    const airport = rel.scoreImageRelevance(
        { url: 'https://upload.wikimedia.org/Pudong_Airport_Terminal_PVG.jpg', title: 'File:Pudong_Airport_Terminal_PVG.jpg' },
        { name: 'Sân bay Phố Đông (PVG)', destination: 'Shanghai', category: 'airport' }
    );
    assert.equal(airport.isAccepted, true);

    const unknownCafe = rel.extractFoodSearchKeyword({ name: 'Tiệm Góc Phố', category: 'cafe' });
    assert.equal(unknownCafe, 'Specialty coffee cafe cup');
    const amenityCafe = rel.extractFoodSearchKeyword({ name: 'Tiệm Góc Phố', category: 'food', osmTags: { amenity: 'cafe' } });
    assert.equal(amenityCafe, 'Specialty coffee cafe cup');
    const unknownPlace = rel.extractFoodSearchKeyword({ name: 'Tiệm Góc Phố', category: 'food' });
    assert.equal(unknownPlace, '');

    const unknownUrlScore = rel.scoreImageRelevance(
        { url: 'https://upload.wikimedia.org/%E0%A4%A_x.jpg', title: 'Nanxiang' },
        { name: 'Nanxiang', category: 'food' }
    );
    assert.equal(unknownUrlScore.isAccepted, true);
    assert.equal(rel.normalizeImageText(''), '');
    assert.equal(rel.isAcceptableRealPhotoUrl(''), false);
    assert.equal(rel.isAcceptableRealPhotoUrl('https://upload.wikimedia.org/'), true);
    assert.deepEqual(rel.extractEntityTokens({ name: '' }), []);
    const shortToken = rel.scoreImageRelevance({ url: 'https://upload.wikimedia.org/Steamed_Bun_Basket.jpg' }, { name: 'A', highlight: 'steamed bun', category: 'restaurant' });
    assert.equal(shortToken.isAccepted, true);
    const streetFoodNoCtx = rel.scoreImageRelevance({ url: 'https://upload.wikimedia.org/Xiaolongbao_Basket.jpg' }, { name: 'Quán', highlight: 'tiểu long bao', category: 'street_food' });
    assert.equal(streetFoodNoCtx.isAccepted, true);
    const hotelNoCtx = rel.scoreImageRelevance({ url: 'https://upload.wikimedia.org/Peninsula_Facade.jpg' }, { name: 'Peninsula', category: 'hotel' });
    assert.equal(hotelNoCtx.isAccepted, true);
    const duplicateToken = rel.scoreImageRelevance({ url: 'https://upload.wikimedia.org/Nanxiang_Steamed_Bun.jpg' }, { name: 'Nanxiang', highlight: 'xiaolongbao', category: 'food' });
    assert.equal(duplicateToken.isAccepted, true);
    assert.equal(rel.isContradictingImageUrlForPlace('', { name: 'Nanxiang', category: 'food' }), false);
    assert.equal(rel.isContradictingImageUrlForPlace('assets/local.jpg', { name: 'Nanxiang', category: 'food' }), false);
    assert.equal(rel.isContradictingImageUrlForPlace('https://upload.wikimedia.org/map.svg', { name: 'Nanxiang', category: 'food' }), true);
    assert.equal(rel.isContradictingImageUrlForPlace('https://upload.wikimedia.org/Pho.jpg', { name: 'Yu Garden', category: 'play' }), false);
    assert.equal(rel.isContradictingImageUrlForPlace('https://upload.wikimedia.org/Pho_Bo.jpg', { name: 'Quán Ẩn Danh', category: 'food' }), false);
    assert.equal(rel.isContradictingImageUrlForPlace('https://upload.wikimedia.org/Pho_Bo.jpg', { name: 'Nanxiang Steamed Bun', category: 'food' }), true);
    assert.equal(rel.isContradictingImageUrlForPlace('https://upload.wikimedia.org/Pho_Bo.jpg', { name: 'Quán Tiểu Long Bao & Phở', highlight: 'Phở bò & tiểu long bao', category: 'food' }), false);

    const emptyAltGallery = galleryRend.renderTripMediaGallery({
        topic: 'hotel', images: ['https://upload.wikimedia.org/Peninsula_Hotel.jpg'], alt: '', noPhotoLabel: 'No photo', prevLabel: 'P', nextLabel: 'N'
    });
    assert.match(emptyAltGallery, /state="loading"/);
});

test('Zero Wrong-Photo Policy: resolvePlaceRealImage returns null instead of pho top-up and resolves Wikidata Q6964451', async () => {
    const queries = [];
    const noMatch = await placeImg.resolvePlaceRealImage({
        name: 'Nanxiang Steamed Bun Restaurant',
        destination: 'Shanghai',
        category: 'food',
        highlight: 'Tiểu long bao nổi tiếng gần Dự Viên.',
        lat: 31.2272,
        lng: 121.4922
    }, {
        fetchFn: async (url) => {
            queries.push(url);
            if (url.includes('commons.wikimedia.org')) {
                return jsonRes({
                    query: {
                        pages: {
                            '1': { title: 'File:Pho_Bo_Vietnam.jpg', imageinfo: [{ thumburl: 'https://upload.wikimedia.org/Pho_Bo_Vietnam.jpg' }] },
                            '2': { title: 'File:Vietnamese_noodle_soup.jpg', imageinfo: [{ thumburl: 'https://upload.wikimedia.org/Vietnamese_noodle_soup.jpg' }] }
                        }
                    }
                });
            }
            return jsonRes({ search: [] });
        }
    });
    assert.equal(noMatch, null, 'Must return null so UI shows Food SVG Placeholder rather than wrong pho photos');
    assert.equal(queries.some(u => /Vietnamese(?:\+|%20)cuisine/i.test(u)), false, 'Must never execute generic Vietnamese cuisine top-up');

    placeImg.clearPlaceImageCache();
    const wikidataResolved = await placeImg.resolvePlaceRealImage({
        name: 'Nanxiang Steamed Bun Restaurant',
        destination: 'Shanghai',
        category: 'food',
        highlight: 'Tiểu long bao nổi tiếng gần Dự Viên.'
    }, {
        targetCount: 2,
        fetchFn: async (url) => {
            if (url.includes('action=wbsearchentities')) {
                return jsonRes({
                    search: [{ id: 'Q6964451', label: 'Nanxiang Steamed Bun Restaurant', description: 'historic xiaolongbao restaurant in Shanghai' }]
                });
            }
            if (url.includes('action=wbgetclaims') && url.includes('entity=Q6964451')) {
                return jsonRes({ claims: { P18: [{ mainsnak: { datavalue: { value: 'Nanxiang_Mantou_Dian_Shanghai.jpg' } } }] } });
            }
            if (url.includes('titles=File%3ANanxiang_Mantou_Dian_Shanghai.jpg')) {
                return jsonRes({ query: { pages: { '1': { title: 'File:Nanxiang_Mantou_Dian_Shanghai.jpg', imageinfo: [{ thumburl: 'https://upload.wikimedia.org/Nanxiang_Mantou_Dian_Shanghai.jpg' }] } } } });
            }
            if (url.includes('haswbstatement%3AP180%3DQ6964451')) {
                return jsonRes({
                    query: {
                        pages: {
                            '2': {
                                title: 'File:Xiaolongbao_at_Nanxiang.jpg',
                                categories: [{ title: 'Category:Nanxiang Mantou dian' }],
                                imageinfo: [{
                                    thumburl: 'https://upload.wikimedia.org/Xiaolongbao_at_Nanxiang.jpg',
                                    extmetadata: {
                                        Categories: { value: 'Xiaolongbao|Shanghai food' },
                                        ObjectName: { value: 'Xiaolongbao basket' },
                                        ImageDescription: { value: '<p>Steamed buns at Nanxiang</p>' }
                                    }
                                }]
                            }
                        }
                    }
                });
            }
            return jsonRes({ query: { pages: {} } });
        }
    });
    assert.equal(wikidataResolved?.source, 'wikidata-entity');
    assert.deepEqual(wikidataResolved?.urls, [
        'https://upload.wikimedia.org/Nanxiang_Mantou_Dian_Shanghai.jpg',
        'https://upload.wikimedia.org/Xiaolongbao_at_Nanxiang.jpg'
    ]);
});

test('Gallery renderer, progressive loader & enrichPlaces strip contradicting pho URLs and fall back to Food SVG Placeholder', async () => {
    const html = galleryRend.renderTripMediaGallery({
        topic: 'food',
        images: [
            'https://upload.wikimedia.org/wikipedia/commons/Pho_Bo_Vietnam.jpg',
            'https://upload.wikimedia.org/wikipedia/commons/Bun_bo_Hue.jpg'
        ],
        alt: 'Nanxiang Steamed Bun Restaurant',
        noPhotoLabel: 'Chưa có ảnh thực tế',
        prevLabel: 'Prev',
        nextLabel: 'Next'
    });
    assert.match(html, /state="fallback"/);
    assert.match(html, /data-topic-placeholder="food"/);
    assert.match(html, /Chưa có ảnh thực tế/);

    const enriched = await placeImg.enrichPlacesWithRealImages([
        {
            id: 'pl-sh-food',
            name: 'Nanxiang Steamed Bun Restaurant',
            category: 'food',
            address: '85 Yuyuan Rd',
            area: 'Yuyuan',
            lat: 31.2272,
            lng: 121.4922,
            priceVnd: 120000,
            priceNote: '120k',
            highlight: 'Tiểu long bao nổi tiếng gần Dự Viên',
            signatureItems: ['Tiểu long bao cua'],
            imageUrl: 'https://upload.wikimedia.org/Pho_Bo_Vietnam.jpg',
            images: ['https://upload.wikimedia.org/Pho_Bo_Vietnam.jpg'],
            transportHint: 'Metro',
            durationMin: 60,
            recommendedPeriod: 'lunch'
        }
    ], 'Shanghai', {}, {
        fetchFn: async () => jsonRes({ query: { pages: {} }, search: [] })
    });
    assert.equal(enriched[0].imageUrl, '');
    assert.deepEqual(enriched[0].images, []);

    const fakeImg = {
        tagName: 'IMG',
        dataset: { topic: 'food', placeName: 'Nanxiang Steamed Bun Restaurant' },
        attributes: { src: 'https://upload.wikimedia.org/wikipedia/commons/Pho_Bo_Vietnam.jpg', alt: 'Nanxiang Steamed Bun Restaurant' },
        src: 'https://upload.wikimedia.org/wikipedia/commons/Pho_Bo_Vietnam.jpg',
        complete: false,
        naturalWidth: 0,
        hidden: false,
        classList: { _s: new Set(), add(...a) { a.forEach(x => this._s.add(x)); }, remove(...a) { a.forEach(x => this._s.delete(x)); }, contains(x) { return this._s.has(x); } },
        getAttribute(k) { return this.attributes[k] ?? null; },
        setAttribute(k, v) { this.attributes[k] = String(v); },
        hasAttribute(k) { return k in this.attributes; },
        addEventListener() {}
    };
    progLoader.enhanceImageElement(fakeImg);
    assert.equal(fakeImg.classList.contains('is-fallback'), true);
    assert.match(fakeImg.src, /^data:image\/svg\+xml/);

    const shData = require('../../server/shanghai-data');
    const shPlaces = shData.buildShanghaiPlaces({ destination: 'Shanghai', days: 4 }, false, 4);
    const nanxiangPlace = shPlaces.find(p => p.id === 'sh-fd-2');
    assert.ok(nanxiangPlace);
    assert.equal(nanxiangPlace.osmTags?.wikidata, 'Q6964451');
    assert.equal(nanxiangPlace.osmTags?.wikimedia_commons, 'Category:Nanxiang Mantou dian');
});
