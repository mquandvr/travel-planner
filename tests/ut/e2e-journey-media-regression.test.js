'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const loadSrc = rel => loadTsModule(path.join(ROOT, rel));
const { buildDemoHotels } = require(path.join(ROOT, 'server/demo-hotels.js'));
const { buildDemoPlaces } = require(path.join(ROOT, 'server/demo-places.js'));

let relMod;
let entityMod;
let cacheMod;
let placeImg;

test.before(async () => {
    [relMod, entityMod, cacheMod, placeImg] = await Promise.all([
        loadSrc('src/common/ui/place-image-relevance.helper.ts'),
        loadSrc('src/common/ui/place-image-entity.helper.ts'),
        loadSrc('src/services/place-image-cache.helper.ts'),
        loadSrc('src/services/place-image.helper.ts')
    ]);
});

test('Incident A: iNaturalist specimen URLs with ?utm_source query strings & spaces are blocked', () => {
    const cuttlefishUrl = 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ac/Sepiella_inermis_389528119.jpg/500px-Sepiella_inermis_389528119.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail';
    assert.equal(relMod.isAcceptableRealPhotoUrl(cuttlefishUrl, 'File:Sepiella inermis 389528119.jpg'), false);
    assert.equal(relMod.isAcceptableRealPhotoUrl('https://upload.wikimedia.org/Species_12345678.jpg?width=500', 'File:Species 12345678.jpg'), false);
    assert.equal(relMod.isAcceptableRealPhotoUrl('https://upload.wikimedia.org/Normal_Photo.jpg?utm_source=commons', 'File:Normal Photo.jpg', { categories: ['iNaturalist observations'] }), false);

    const beach = { name: 'Bãi biển Mỹ Khê', destination: 'Đà Nẵng', category: 'play', lat: 16.0592, lng: 108.2478 };
    const monarque = { name: 'Monarque Hotel Danang', destination: 'Đà Nẵng', category: 'hotel', lat: 16.0588, lng: 108.2468 };
    assert.equal(relMod.scoreImageRelevance({ url: cuttlefishUrl, title: 'File:Sepiella inermis 389528119.jpg', distMeters: 20, isGeosearch: true }, beach).isAccepted, false);
    assert.equal(relMod.scoreImageRelevance({ url: cuttlefishUrl, title: 'File:Sepiella inermis 389528119.jpg', distMeters: 20, isGeosearch: true }, monarque).isAccepted, false);
});

test('Incident B: USDA MyPlate & Serbian pita are rejected for Bánh xèo & Bánh tráng cuốn', () => {
    const banhXeo = { name: 'Bánh xèo Bà Dưỡng', destination: 'Đà Nẵng', category: 'food', lat: 16.0625, lng: 108.215 };
    const banhTrang = { name: 'Bánh tráng cuốn thịt heo Trần', destination: 'Đà Nẵng', category: 'food', lat: 16.0734, lng: 108.2212 };
    assert.equal(relMod.findMatchingDishProfile(banhXeo)?.id, 'banh_xeo');
    assert.equal(relMod.findMatchingDishProfile(banhTrang)?.id, 'banh_trang_cuon');

    const myPlate = 'https://thumb.wikimedia.org/wikipedia/commons/thumb/0/07/MyPlate_gov_Cultural_Food_%2820241025-USDA-FNS-UNK-0047%29.jpg/500px-MyPlate_gov_Cultural_Food_%2820241025-USDA-FNS-UNK-0047%29.jpg?utm_source=commons';
    const serbianPita = 'https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0d/Pita_savija%C4%8Da_%28Rolled_pie%2C_Serbian_cuisine%29.jpg/500px-Pita_savija%C4%8Da_%28Rolled_pie%2C_Serbian_cuisine%29.jpg';
    assert.equal(relMod.isAcceptableRealPhotoUrl(myPlate, 'File:MyPlate gov Cultural Food.jpg'), false);
    assert.equal(relMod.scoreImageRelevance({ url: myPlate, title: 'File:MyPlate_gov_Cultural_Food.jpg', isFreeSearch: true }, banhXeo).isAccepted, false);
    assert.equal(relMod.scoreImageRelevance({ url: myPlate, title: 'File:MyPlate_gov_Cultural_Food.jpg', isFreeSearch: true }, banhTrang).isAccepted, false);
    assert.equal(relMod.scoreImageRelevance({ url: serbianPita, title: 'File:Pita_savijača_(Rolled_pie,_Serbian_cuisine).jpg', isFreeSearch: true }, banhXeo).isAccepted, false);

    assert.equal(relMod.scoreImageRelevance({ url: 'https://upload.wikimedia.org/Banh_xeo_Da_Nang.jpg', title: 'File:Banh_xeo_Da_Nang.jpg', isFreeSearch: true }, banhXeo).isAccepted, true);
    assert.equal(relMod.scoreImageRelevance({ url: 'https://upload.wikimedia.org/Goi_cuon_Vietnamese_spring_roll.jpg', title: 'File:Goi_cuon_Vietnamese_spring_roll.jpg', isFreeSearch: true }, banhTrang).isAccepted, true);
});

test('Incident C: Hotel geosearch blocks Palace Museum art, Forbidden City, Fort, Wat, River, Bridges, unrelated Towers & Panoramio dumps', () => {
    const beijingHotel = { name: 'Bắc Kinh Garden Resort & Spa', destination: 'Bắc Kinh', category: 'hotel', lat: 39.9202, lng: 116.3939 };
    const bangkokHotel = { name: 'Bangkok Family Suites & Pool', destination: 'Bangkok', category: 'hotel', lat: 13.7563, lng: 100.5018 };
    const dalatHotel = { name: 'Đà Lạt Grand Central Hotel', destination: 'Đà Lạt', category: 'hotel', lat: 11.9404, lng: 108.4583 };
    const novotelDn = { name: 'Novotel Danang Premier Han River', destination: 'Đà Nẵng', category: 'hotel', lat: 16.0715, lng: 108.2242 };
    const hiltonDn = { name: 'Hilton Da Nang', destination: 'Đà Nẵng', category: 'hotel', lat: 16.0716, lng: 108.2248 };

    assert.deepEqual(relMod.extractEntityTokens(novotelDn), ['novotel']);

    const badCases = [
        [beijingHotel, 'https://upload.wikimedia.org/Artcollectionofpalacemuseumpic7.jpg', 'File:Artcollectionofpalacemuseumpic7.jpg', 25],
        [beijingHotel, 'https://upload.wikimedia.org/Forbbiden_city_corner_-_panoramio.jpg', 'File:Forbbiden_city_corner_-_panoramio.jpg', 30],
        [bangkokHotel, 'https://upload.wikimedia.org/Fort_Mahakan_07.23.jpg', 'File:Fort_Mahakan_07.23.jpg', 30],
        [bangkokHotel, 'https://upload.wikimedia.org/Wat_Sommanat_Bangkok.jpg', 'File:Wat_Sommanat_Bangkok.jpg', 35],
        [bangkokHotel, 'https://upload.wikimedia.org/Chao_Phraya_River_in_central_Bangkok.jpg', 'File:Chao_Phraya_River_in_central_Bangkok.jpg', 35],
        [dalatHotel, 'https://upload.wikimedia.org/Vietnam_-_panoramio_(49).jpg', 'File:Vietnam_-_panoramio_(49).jpg', 20],
        [novotelDn, 'https://upload.wikimedia.org/Han_River_bridge_in_2015_01.jpg', 'File:Han_River_bridge_in_2015_01.jpg', 30],
        [novotelDn, 'https://upload.wikimedia.org/Indochina_Riverside_Towers_West_tower.JPG', 'File:Indochina_Riverside_Towers_West_tower.JPG', 85],
        [novotelDn, 'https://upload.wikimedia.org/Tran_Phu_x_Le_Duan_DN.JPG', 'File:Tran_Phu_x_Le_Duan_DN.JPG', 120],
        [hiltonDn, 'https://upload.wikimedia.org/Indochina_Riverside_Towers_West_tower.JPG', 'File:Indochina_Riverside_Towers_West_tower.JPG', 90]
    ];
    for (const [place, url, title, distMeters] of badCases) {
        assert.equal(relMod.scoreImageRelevance({ url, title, distMeters, isGeosearch: true }, place).isAccepted, false, `Must reject ${title}`);
    }
    assert.equal(entityMod.isGenericPanoramioNoise('File:Vietnam_-_panoramio_(49).jpg'), true);
    assert.equal(entityMod.isGenericPanoramioNoise('File:Novotel_Danang_Hotel_Exterior.jpg'), false);
    assert.equal(relMod.scoreImageRelevance({ url: 'https://upload.wikimedia.org/Novotel_Danang_Hotel_Facade.jpg', title: 'File:Novotel_Danang_Hotel_Facade.jpg', distMeters: 90, isGeosearch: true }, novotelDn).isAccepted, true);
});

test('Incident D & E: Play geosearch rejects metro stations, roast duck eateries, diplomatic bureaus, bus fleet IDs & kites; single cafe rejects street-only photo', () => {
    const playCard = { name: 'Quảng Trường & Cầu Biểu Tượng · Bắc Kinh', destination: 'Bắc Kinh', category: 'play', lat: 39.897, lng: 116.4005 };
    for (const [file, dist] of [
        ['East_ChangAn_Avenue_Underground_station.jpg', 120],
        ['Line_8_platform,_Wangfujing_Station.jpg', 150],
        ['Li_Qun_Roast_Duck_Restaurant_Beijing.jpg', 80],
        ['Beijing_Service_Bureau_For_Diplomatic_Missions.jpg', 140],
        ['9838319_at_Donghuangchenggenbeikou.jpg', 110],
        ['风筝_-_Kite_(7893409190).jpg', 90],
        ['北京地铁站入口.jpg', 90]
    ]) {
        assert.equal(relMod.scoreImageRelevance({ url: `https://upload.wikimedia.org/${file}`, title: `File:${file}`, distMeters: dist, isGeosearch: true }, playCard).isAccepted, false, `Play geosearch must reject ${file}`);
    }
    assert.equal(entityMod.hasPlayGeosearchNoise('File:Kite_Park_View.jpg', ' kite park view ', { name: 'Kite Festival Park' }), false);
    assert.equal(entityMod.hasPlayGeosearchNoise('File:Beihai_Park_Beijing.jpg', ' beihai park beijing ', { name: 'Beihai Park' }), false);
    assert.equal(entityMod.hasPlayGeosearchNoise('File:北京地铁站入口.jpg', ' ', { name: '北京地铁站博物馆' }), false);
    assert.equal(entityMod.hasPlayGeosearchNoise('File:Beihai_Park_Beijing.jpg', ' beihai park beijing ', { name: '', englishName: 'Beihai Park' }), false);

    const cafe = { name: 'Cộng Cà Phê Bạch Đằng', destination: 'Đà Nẵng', category: 'food', lat: 16.0668, lng: 108.2248 };
    const streetPhoto = { url: 'https://upload.wikimedia.org/Bach_Dang_Street,_Da_Nang.jpg', title: 'File:Bach_Dang_Street,_Da_Nang.jpg', distMeters: 40, isGeosearch: true };
    const streetRes = relMod.scoreImageRelevance(streetPhoto, cafe);
    assert.equal(streetRes.isAccepted, false);
    assert.deepEqual(streetRes.contradictingKeywords, ['food-street-only-noise']);
    assert.equal(relMod.scoreImageRelevance({ url: 'https://upload.wikimedia.org/Bach_Dang_Cafe_Coffee.jpg', title: 'File:Bach_Dang_Cafe_Coffee.jpg', distMeters: 40, isGeosearch: true }, cafe).isAccepted, true);
    assert.equal(entityMod.hasFoodStreetOnlyNoise(' bach dang street ', new Set(['bach', 'dang', 'street']), { isFood: true, isFoodStreet: false, hasDishProfile: true, dishMatches: 0, isGeoOrFree: true }), true);
    assert.equal(entityMod.hasFoodStreetOnlyNoise(' bach dang cafe street ', new Set(['bach', 'dang', 'cafe', 'street']), { isFood: true, isFoodStreet: false, hasDishProfile: true, dishMatches: 0, isGeoOrFree: true }), false);
    assert.equal(entityMod.hasFoodStreetOnlyNoise(' bach dang garden ', new Set(['bach', 'dang', 'garden']), { isFood: true, isFoodStreet: false, hasDishProfile: true, dishMatches: 0, isGeoOrFree: true }), false);
});

test('Incident F & Cache v12: Non-Da-Nang demo hotels & foreign demo places contain zero Da Nang beach copy or Vietnamese dish leaks', () => {
    assert.equal(cacheMod.CACHE_VERSION, 12);
    for (const dest of ['Bắc Kinh', 'Bangkok', 'Đà Lạt']) {
        const hotels = buildDemoHotels({ destination: dest, lang: 'vi', departDate: '2027-01-04', returnDate: '2027-01-09' }, 5, 1);
        const blob = JSON.stringify(hotels);
        assert.equal(/Mỹ Khê|Chợ Hàn|Cầu Rồng|An Thượng|Võ Nguyên Giáp|Bạch Đằng|Võ Văn Kiệt|Trần Phú|Beachfront|Tropical Lagoon/i.test(blob), false, `Found Da Nang copy leak in ${dest} hotels`);
    }
    const beijingPlaces = buildDemoPlaces({ destination: 'Bắc Kinh', lang: 'vi', days: 5 }, 1800000);
    const foreignFoodNames = beijingPlaces.filter(p => p.category === 'food').map(p => p.name).join(' | ');
    assert.equal(/Bánh Xèo|Nem Lụi|Quán Phở|Bún Bò|Bún Cá|Tiệm Bánh Mì/i.test(foreignFoodNames), false);

    const dalatPlaces = buildDemoPlaces({ destination: 'Đà Lạt', lang: 'vi', days: 4 }, 1800000);
    assert.ok(dalatPlaces.filter(p => p.category === 'food').some(p => /Phở|Bánh Xèo/i.test(p.name)));
});

test('Hotel exact-match priority: Commons brand match skips nearby geosearch padding (Novotel vs Indochina/Bach Dang Hotel)', async () => {
    placeImg.clearPlaceImageCache();
    let geoCalled = 0;
    const res = await placeImg.resolvePlaceRealImage({
        name: 'Novotel Danang Premier Han River',
        destination: 'Đà Nẵng',
        category: 'hotel',
        lat: 16.0715,
        lng: 108.2242
    }, {
        fetchFn: async url => {
            if (url.includes('generator=geosearch')) {
                geoCalled++;
                return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ query: { pages: [{ title: 'File:Bach_Dang_Hotel_DN.jpg', coordinates: [{ dist: 30 }], imageinfo: [{ thumburl: 'https://upload.wikimedia.org/Bach_Dang_Hotel_DN.jpg', mime: 'image/jpeg' }] }] } }) };
            }
            if (url.includes('commons.wikimedia.org') && url.includes('generator=search')) {
                return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ query: { pages: [{ title: 'File:Novotel_Danang_Premier_Han_River_Night_View.jpg', imageinfo: [{ thumburl: 'https://upload.wikimedia.org/Novotel_Danang_Premier_Han_River_Night_View.jpg', mime: 'image/jpeg' }] }] } }) };
            }
            return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ query: { pages: [] }, search: [] }) };
        }
    });
    assert.equal(geoCalled, 0, 'Must skip geosearch once exact Commons hotel photo is found');
    assert.deepEqual(res?.urls, ['https://upload.wikimedia.org/Novotel_Danang_Premier_Han_River_Night_View.jpg']);

    const playNative = await placeImg.resolvePlaceRealImage({
        name: 'Shichahai (什刹海)',
        destination: 'Beijing',
        category: 'play'
    }, {
        fetchFn: async url => {
            if (url.includes('commons.wikimedia.org') && url.includes('generator=search') && decodeURIComponent(url).includes('什刹海')) {
                return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ query: { pages: [{ title: 'File:Beijing_什刹海_Lake.jpg', imageinfo: [{ thumburl: 'https://upload.wikimedia.org/Beijing_Shichahai_Lake.jpg', mime: 'image/jpeg' }] }] } }) };
            }
            return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ query: { pages: [] }, search: [] }) };
        }
    });
    assert.deepEqual(playNative?.urls, ['https://upload.wikimedia.org/Beijing_Shichahai_Lake.jpg']);
    placeImg.clearPlaceImageCache();
});
