'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');
const { buildShanghaiHotels, buildShanghaiPlaces } = require('../../server/shanghai-data');
const { buildDemoHotels } = require('../../server/demo-hotels');
const { buildDemoPlaces } = require('../../server/demo-places');

const ROOT = path.resolve(__dirname, '../..');
let addrSvc;
let i18n;
let addrHelper;
let mapLinksHelper;

const origNav = global.navigator;
const origDoc = global.document;

test.before(async () => {
    addrSvc = await loadTsModule(path.join(ROOT, 'src/common/place-address-service.ts'));
    i18n = await loadTsModule(path.join(ROOT, 'src/core/i18n/index.ts'));
    addrHelper = await loadTsModule(path.join(ROOT, 'src/common/formatters/address.helper.ts'));
    mapLinksHelper = await loadTsModule(path.join(ROOT, 'src/common/formatters/map-links.helper.ts'));
});

test.afterEach(() => {
    if (origNav === undefined) delete global.navigator;
    else Object.defineProperty(global, 'navigator', { value: origNav, configurable: true, writable: true });
    if (origDoc === undefined) delete global.document;
    else Object.defineProperty(global, 'document', { value: origDoc, configurable: true, writable: true });
    i18n.setLanguage('vi');
});

test('getCopyableEnglishAddress always returns canonical English regardless of VI/EN UI language', () => {
    i18n.setLanguage('vi');
    const vnHotel = addrSvc.getCopyableEnglishAddress({
        name: 'Khách sạn Sala Đà Nẵng',
        address: '36–38 Lâm Hoành, Phường Phước Mỹ, Quận Sơn Trà, Đà Nẵng',
        destination: 'Đà Nẵng'
    });
    assert.equal(vnHotel, 'Sala Da Nang Hotel, 36-38 Lam Hoanh, Phuoc My Ward, Son Tra District, Da Nang, Vietnam');

    const cnFood = addrSvc.getCopyableEnglishAddress({
        name: 'Nanxiang Steamed Bun Restaurant (南翔馒头店)',
        addressEn: '85 Yuyuan Old Street, Huangpu District, Shanghai, China',
        addressVi: '85 Yuyuan Old Street, Quận Hoàng Phố, Thượng Hải, Trung Quốc',
        destination: 'Thượng Hải'
    });
    assert.equal(cnFood, 'Nanxiang Steamed Bun Restaurant, 85 Yuyuan Old Street, Huangpu District, Shanghai, China');

    const beijingCjk = addrSvc.getCopyableEnglishAddress({
        name: '王府半岛酒店',
        address: '8 金鱼胡同, 王府井社区, Quận Đông Thành, Bắc Kinh',
        destination: 'Bắc Kinh'
    });
    assert.equal(beijingCjk, 'The Peninsula Beijing, 8 Jinyu Hutong, Wangfujing Community, Dongcheng District, Beijing, China');

    // Bilingual English name & explicit nameEn & paren alias handling
    assert.equal(addrSvc.getEnglishPlaceName({ nameEn: 'GrandHotelShanghai' }), 'Grand Hotel Shanghai');
    assert.equal(addrSvc.getEnglishPlaceName({ name: 'The Bund (Bến Thượng Hải)' }), 'The Bund');
    assert.equal(addrSvc.getEnglishPlaceName({ name: 'The Bund (外滩)' }), 'The Bund');
    assert.equal(addrSvc.getEnglishPlaceName({ name: 'Bến Thượng Hải', bilingual: { name: { en: 'The Bund (Shanghai)' } } }), 'The Bund (Shanghai)');
    assert.equal(addrSvc.getEnglishPlaceName({ name: 'Nanxiang (南翔)', bilingual: { name: { en: 'Nanxiang (南翔)' } } }), 'Nanxiang');
    assert.equal(addrSvc.getEnglishPlaceName({ name: 'Nanxiang (南翔)' }), 'Nanxiang');
    assert.equal(addrSvc.getEnglishPlaceName({ name: '外滩', bilingual: { name: { en: '外滩' } } }), 'The Bund');
    assert.equal(addrSvc.getEnglishPlaceName({ name: '' }), '');

    // Deduplication when address already begins with place name or one side is empty
    assert.equal(addrSvc.getCopyableEnglishAddress({ name: 'The Bund', addressEn: 'The Bund, Huangpu District, Shanghai, China' }), 'The Bund, Huangpu District, Shanghai, China');
    assert.equal(addrSvc.getCopyableEnglishAddress({ name: 'Shanghai', addressEn: 'Shanghai' }), 'Shanghai, China');
    assert.equal(addrSvc.getCopyableEnglishAddress({ name: 'Riverside Plaza', addressEn: 'Riverside Plaza' }), 'Riverside Plaza');
    assert.equal(addrSvc.getCopyableEnglishAddress({ name: '', addressEn: '123 Main St, London, United Kingdom' }), '123 Main St, London, United Kingdom');
    assert.equal(addrSvc.getCopyableEnglishAddress({ name: 'Only Name' }), 'Only Name');
    assert.equal(addrSvc.getCopyableEnglishAddress({}), '');
});

test('toCanonicalEnglishText, getEnglishFullAddress, and getDisplayAddress cover all edge branches', () => {
    assert.equal(addrSvc.toCanonicalEnglishText(''), '');
    assert.equal(addrSvc.toCanonicalEnglishText('Quận 1, Phường 3, TP. Hồ Chí Minh · 10.77, 106.70'), 'District 1, Ward 3, Ho Chi Minh City');
    assert.equal(addrSvc.toCanonicalEnglishText('Đường Võ Nguyên Giáp, Huyện Hòa Vang, Đà Nẵng, Đà Nẵng'), 'Vo Nguyen Giap Street, Hoa Vang District, Da Nang');
    assert.equal(addrSvc.toCanonicalEnglishText(' , , '), '');

    const fromFallback = addrSvc.getEnglishFullAddress({
        district: 'Quận Hải Châu',
        area: 'Hải Châu',
        destination: 'Đà Nẵng'
    });
    assert.equal(fromFallback, 'Hai Chau District, Da Nang, Vietnam');

    const areaOnly = addrSvc.getEnglishFullAddress({ area: 'Bãi biển Mỹ Khê' });
    assert.equal(areaOnly, 'My Khe Beach');
    assert.equal(addrSvc.getEnglishFullAddress({ addressEn: 'Alpha, Alpha Long Segment, Alpha Long Segment Extra' }), 'Alpha, Alpha Long Segment, Alpha Long Segment Extra');
    assert.equal(addrSvc.getEnglishFullAddress({ addressEn: 'Alpha Long Segment Extra, Alpha Long Segment' }), 'Alpha Long Segment Extra');
    assert.equal(addrSvc.getEnglishFullAddress({ address: ' , , ' }), '');

    const withExplicitCountry = addrSvc.getEnglishFullAddress({ address: '10 Downing St', destination: 'London', country: 'United Kingdom' });
    assert.equal(withExplicitCountry, '10 Downing St, London, United Kingdom');
    assert.equal(addrSvc.getEnglishFullAddress({ area: 'Soho', country: 'United Kingdom' }), 'Soho, United Kingdom');
    assert.equal(addrSvc.getEnglishFullAddress({ bilingual: { address: { en: '88 Nanjing Road, Shanghai, China' } } }), '88 Nanjing Road, Shanghai, China');
    assert.equal(addrSvc.getEnglishFullAddress({ addressVi: '10 Trần Phú, Đà Nẵng', destination: 'Đà Nẵng' }), '10 Tran Phu, Da Nang, Vietnam');
    assert.equal(addrSvc.getDisplayPlaceName({ name: 'Chợ Hàn' }, 'vi'), 'Chợ Hàn');
    assert.equal(addrSvc.getDisplayPlaceName({ name: 'The Bund', bilingual: { name: { vi: 'Bến Thượng Hải' } } }, 'vi'), 'Bến Thượng Hải');

    // Display name & address respect VI vs EN
    const sample = {
        name: 'The Bund (Bến Thượng Hải)',
        addressVi: 'Đường Trung Sơn Đông 1, Quận Hoàng Phố, Thượng Hải',
        addressEn: 'Zhongshan East 1st Road, Huangpu District, Shanghai, China',
        destination: 'Thượng Hải'
    };
    assert.equal(addrSvc.getDisplayPlaceName(sample, 'en'), 'The Bund');
    assert.match(addrSvc.getDisplayPlaceName(sample, 'vi'), /The Bund/);
    assert.equal(addrSvc.getDisplayAddress(sample, 'en'), 'Zhongshan East 1st Road, Huangpu District, Shanghai, China');
    assert.equal(addrSvc.getDisplayAddress(sample, 'vi'), 'Đường Trung Sơn Đông 1, Quận Hoàng Phố, Thượng Hải');
    assert.equal(addrSvc.getDisplayAddress({ addressLocal: '85 Yuyuan Old Street', destination: 'Thượng Hải' }, 'vi'), '85 Yuyuan Old Street');
    assert.equal(addrSvc.getDisplayAddress({ bilingual: { address: { vi: '10 Trần Phú, Đà Nẵng' } }, destination: 'Đà Nẵng' }, 'vi'), '10 Trần Phú, Đà Nẵng');
    assert.equal(addrSvc.getDisplayAddress({ address: '15 Bạch Đằng, Đà Nẵng', destination: 'Đà Nẵng' }, 'vi'), '15 Bạch Đằng, Đà Nẵng');
    assert.match(addrSvc.getDisplayAddress({ area: 'Khu vực trung tâm', destination: 'Hà Nội', lat: 21.02, lng: 105.85 }, 'vi'), /Hà Nội/);
    assert.equal(addrSvc.getDisplayAddress({ lat: 21.0285, lng: 105.8542 }, 'vi'), '21.0285, 105.8542');

    // Default lang path (uses currentLang) & addressHelper explicit/default lang
    i18n.setLanguage('en');
    assert.equal(addrSvc.getDisplayPlaceName(sample), 'The Bund');
    assert.equal(addrSvc.getDisplayAddress(sample), 'Zhongshan East 1st Road, Huangpu District, Shanghai, China');
    assert.equal(addrHelper.formatFullAddress({ addressEn: sample.addressEn, destination: 'Thượng Hải' }), sample.addressEn);
    assert.equal(addrHelper.formatFullAddress({ addressVi: sample.addressVi, destination: 'Thượng Hải', lang: 'vi' }), sample.addressVi);
    assert.equal(addrHelper.buildCopyAddressText('The Bund', 'Shanghai'), 'The Bund, Shanghai, China');
    assert.equal(addrSvc.isChinaDestination('', ''), false);
    assert.equal(addrSvc.isChinaDestination(undefined, 'Shanghai'), true);
});

test('buildGoogleMapsUrl always encodes <English Place Name>, <Full English Address> + optional query_place_id', () => {
    // Even with coordinates present, MUST NOT fall back to bare lat,lng when name or address exists
    const urlWithCoords = addrSvc.buildGoogleMapsUrl({
        name: 'Bến Thượng Hải',
        nameEn: 'The Bund',
        addressVi: 'Đường Trung Sơn Đông 1, Quận Hoàng Phố, Thượng Hải',
        addressEn: 'Zhongshan East 1st Road, Huangpu District, Shanghai, China',
        lat: 31.24,
        lng: 121.4903,
        googlePlaceId: 'ChIJ_BundPlace123'
    });
    assert.equal(
        urlWithCoords,
        'https://www.google.com/maps/search/?api=1&query=The%20Bund%2C%20Zhongshan%20East%201st%20Road%2C%20Huangpu%20District%2C%20Shanghai%2C%20China&query_place_id=ChIJ_BundPlace123'
    );

    // Name-only with coords STILL uses place name instead of bare coords
    const nameOnlyWithCoords = addrSvc.buildGoogleMapsUrl('Nanxiang Steamed Bun Restaurant (南翔馒头店)', '', 31.2272, 121.4921, 'Thượng Hải');
    assert.ok(nameOnlyWithCoords.includes('Nanxiang%20Steamed%20Bun%20Restaurant'));
    assert.ok(!nameOnlyWithCoords.includes('31.2272'));

    // Bare coords fallback ONLY when name, address, and destination are all empty
    assert.equal(addrSvc.buildGoogleMapsUrl({ lat: 16.0544, lng: 108.2222 }), 'https://www.google.com/maps/search/?api=1&query=16.0544%2C108.2222');
    assert.equal(addrSvc.buildGoogleMapsUrl({ lat: 0, lng: 10 }), 'https://www.google.com/maps/search/?api=1&query=0%2C10');
    assert.equal(addrSvc.buildGoogleMapsUrl({ lat: 0, lng: 0 }), 'https://www.google.com/maps/search/?api=1&query=Travel');
    assert.equal(addrSvc.buildGoogleMapsUrl({}), 'https://www.google.com/maps/search/?api=1&query=Travel');

    // Amap, Apple Maps, Geo URI, and map-links delegator
    assert.equal(addrSvc.buildAmapUrl('', '', 31.23, 121.47), 'https://uri.amap.com/marker?position=121.47,31.23&name=Destination&callnative=1');
    assert.equal(addrSvc.buildAmapUrl('', 'Shanghai', 31.23, 121.47), 'https://uri.amap.com/marker?position=121.47,31.23&name=Shanghai&callnative=1');
    assert.equal(addrSvc.buildAmapUrl('', ''), 'https://ditu.amap.com/search?query=China');
    assert.equal(addrSvc.buildAppleMapsUrl('', ''), 'https://maps.apple.com/?q=Travel');
    assert.equal(addrSvc.buildGeoUri('', undefined, undefined), 'geo:0,0?q=Destination');

    const links = mapLinksHelper.buildMapLinks({ name: '', address: '', destination: '' });
    assert.equal(links.primary, 'google');
    assert.equal(links.geoUri, 'geo:0,0?q=Destination');
});

test('copyPlaceEnglishAddress copies canonical English with toast message and handles empty input', async () => {
    const copiedValues = [];
    const notifications = [];
    Object.defineProperty(global, 'navigator', {
        value: { clipboard: { writeText: async (txt) => { copiedValues.push(txt); } } },
        configurable: true,
        writable: true
    });

    i18n.setLanguage('vi');
    const res = await addrSvc.copyPlaceEnglishAddress({
        name: 'Chợ Hàn',
        address: '119 Trần Phú, Hải Châu 1, Hải Châu, Đà Nẵng',
        destination: 'Đà Nẵng'
    }, (msg, lvl) => notifications.push({ msg, lvl }));

    assert.equal(res.isCopied, true);
    assert.equal(res.text, 'Han Market, 119 Tran Phu, Hai Chau 1, Da Nang, Vietnam');
    assert.deepEqual(copiedValues, [res.text]);
    assert.equal(notifications.length, 1);
    assert.equal(notifications[0].lvl, 'success');
    assert.ok(notifications[0].msg.includes('Đã sao chép địa chỉ tiếng Anh'));
    assert.ok(notifications[0].msg.includes(res.text));

    assert.match(addrSvc.buildCopyAddressToastMessage('Test Addr', 'en'), /^Copied English address: Test Addr$/);
    assert.match(addrSvc.buildCopyAddressToastMessage('Test Addr'), /^Đã sao chép địa chỉ tiếng Anh: Test Addr$/);
    assert.deepEqual(await addrSvc.copyPlaceEnglishAddress({}), { isCopied: false, text: '' });
});

test('curated Shanghai and Da Nang datasets have valid street addresses, addressEn, and accurate coordinates', () => {
    const shHotels = buildShanghaiHotels({ destination: 'Thượng Hải', lang: 'vi' }, 3, 1);
    assert.equal(shHotels.length, 13);
    for (const h of shHotels) {
        assert.ok(h.addressEn && h.addressEn.includes('Shanghai, China'), `Missing Shanghai addressEn for ${h.name}: ${h.addressEn}`);
        assert.ok(!/deposit|projector|walkable|soundproof/i.test(h.addressEn), `Descriptive note leaked into addressEn for ${h.name}: ${h.addressEn}`);
        assert.ok(Number.isFinite(h.lat) && Number.isFinite(h.lng), `Missing coords for ${h.name}`);
    }

    const shPlaces = buildShanghaiPlaces({ destination: 'Thượng Hải', lang: 'vi' }, false, 5);
    const nanxiang = shPlaces.find(p => p.id === 'sh-fd-2');
    assert.equal(nanxiang.addressEn, '85 Yuyuan Old Street, Huangpu District, Shanghai, China');
    const luBoLang = shPlaces.find(p => p.id === 'sh-fd-5');
    assert.match(luBoLang.name, /Lu Bo Lang/);
    const oldJesse = shPlaces.find(p => p.id === 'sh-fd-6');
    assert.match(oldJesse.name, /Old Jesse/);

    const dnHotels = buildDemoHotels({ destination: 'Đà Nẵng', lang: 'vi' }, 3, 1);
    assert.equal(dnHotels.length, 12);
    for (const h of dnHotels) {
        assert.ok(h.addressEn && h.addressEn.includes('Da Nang, Vietnam'), `Missing Da Nang addressEn for ${h.name}`);
        assert.ok(h.lat > 15.9 && h.lat < 16.2 && h.lng > 108.1 && h.lng < 108.4, `Invalid Da Nang coords for ${h.name}`);
    }

    const dnPlaces = buildDemoPlaces({ destination: 'Đà Nẵng', lang: 'vi', days: 4 }, 1950000);
    const kemBo = dnPlaces.find(p => p.id === 'pl-fd-16');
    assert.ok(kemBo.lat < 16.05 && kemBo.lng > 108.23, `Kem Bo Co Van must be at Bac My An (Ngu Hanh Son), got ${kemBo.lat},${kemBo.lng}`);
    assert.equal(kemBo.addressEn, '25 Nguyen Ba Lan Street, Bac My An Market, Ngu Hanh Son District, Da Nang, Vietnam');
});
