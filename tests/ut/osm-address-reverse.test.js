'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const esbuild = require('esbuild');

function loadTs(relPath) {
    const abs = path.join(__dirname, '..', '..', relPath);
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

const addrHelper = loadTs('src/core/i18n/address.helper.ts');
const revSvc = loadTs('src/features/itinerary/infrastructure/osm-reverse-geocode.service.ts');
const dynGen = loadTs('src/services/bilingual-dynamic.generator.ts');
const reconcileMerge = loadTs('src/services/place-reconcile.merge.helper.ts');
const mapRenderer = loadTs('src/features/map/ui/trip-map.renderer.ts');
const demoPlaces = require('../../server/demo-places');

function jsonRes(body, ok = true, status = 200) {
    return {
        ok,
        status,
        json: async () => body,
        text: async () => JSON.stringify(body)
    };
}

test('sanitizeAddressText & sanitizeAreaText strip synthetic zone labels while keeping real District 1 HCMC', () => {
    assert.equal(addrHelper.sanitizeAddressText('Khu vực 4, Đà Nẵng', 'Đà Nẵng'), 'Đà Nẵng');
    assert.equal(addrHelper.sanitizeAddressText('District 4, Da Nang', 'Da Nang'), 'Da Nang');
    assert.equal(addrHelper.sanitizeAreaText('Khu 2', 'Đà Nẵng'), 'Đà Nẵng');
    assert.equal(addrHelper.sanitizeAreaText('Zone 3', 'Da Nang'), 'Da Nang');
    assert.equal(addrHelper.sanitizeAddressText('Số 19 Đường Du Lịch, Đà Nẵng', 'Đà Nẵng'), 'Đà Nẵng');
    assert.equal(addrHelper.sanitizeAddressText('123 Lê Lợi, District 1, Ho Chi Minh City', 'Ho Chi Minh City'), '123 Lê Lợi, District 1, Ho Chi Minh City');
    assert.equal(addrHelper.hasStreetAddress('Đà Nẵng', 'Đà Nẵng'), false);
    assert.equal(addrHelper.hasStreetAddress('Khu vực 4, Đà Nẵng', 'Đà Nẵng'), false);
    assert.equal(addrHelper.hasStreetAddress('123 Võ Nguyên Giáp, Mỹ An, Ngũ Hành Sơn, Đà Nẵng', 'Đà Nẵng'), true);
});

test('formatOverpassAddress composes house number, street, local street name, ward, district & city', () => {
    const vn = addrHelper.formatOverpassAddress({
        'addr:housenumber': '290',
        'addr:street': 'Hùng Vương',
        'addr:quarter': 'Vĩnh Trung',
        'addr:district': 'Thanh Khê',
        'addr:city': 'Đà Nẵng'
    }, 'Đà Nẵng', 'vi');
    assert.equal(vn.hasStreet, true);
    assert.equal(vn.address, '290 Hùng Vương, Vĩnh Trung, Thanh Khê, Đà Nẵng');
    assert.equal(vn.area, 'Vĩnh Trung');

    const overseas = addrHelper.formatOverpassAddress({
        'addr:housenumber': '1686',
        'addr:street': '南京西路',
        'addr:street:en': 'Nanjing West Rd',
        'addr:district': "Jing'an",
        'addr:city': 'Shanghai'
    }, 'Shanghai', 'en');
    assert.equal(overseas.hasStreet, true);
    assert.match(overseas.address, /1686 Nanjing West Rd \(南京西路\)/);
    assert.match(overseas.address, /Jing'an/);
    assert.match(overseas.address, /Shanghai/);
});

test('reverseGeocodeCoordinate queries Nominatim reverse zoom=18 with caching and prefers real road address', async () => {
    revSvc.clearReverseGeocodeCache();
    let calls = 0;
    let lastUrl = '';
    const fetchFn = async (url) => {
        calls++;
        lastUrl = url;
        return jsonRes({
            display_name: '105, Võ Nguyên Giáp, Khuê Mỹ, Ngũ Hành Sơn, Đà Nẵng, Việt Nam',
            address: {
                house_number: '105',
                road: 'Võ Nguyên Giáp',
                quarter: 'Khuê Mỹ',
                city_district: 'Ngũ Hành Sơn',
                city: 'Đà Nẵng'
            }
        });
    };

    const first = await revSvc.reverseGeocodeCoordinate(16.0389, 108.2501, {
        destination: 'Đà Nẵng',
        lang: 'vi',
        fetchFn,
        nowFn: () => 50000
    });
    assert.ok(first);
    assert.equal(first.isCached, false);
    assert.equal(first.hasStreet, true);
    assert.equal(first.address, '105 Võ Nguyên Giáp, Khuê Mỹ, Ngũ Hành Sơn, Đà Nẵng');
    assert.match(lastUrl, /nominatim\.openstreetmap\.org\/reverse/);
    assert.match(lastUrl, /addressdetails=1/);
    assert.match(lastUrl, /zoom=18/);

    const second = await revSvc.reverseGeocodeCoordinate(16.0389, 108.2501, {
        destination: 'Đà Nẵng',
        lang: 'vi',
        fetchFn,
        nowFn: () => 50500
    });
    assert.ok(second);
    assert.equal(second.isCached, true);
    assert.equal(calls, 1);
});

test('dynamic generators, demo-places, and reconcile merge never emit synthetic Khu/Zone/fake street labels', () => {
    const now = '2026-12-20T00:00:00.000Z';
    const hotels = dynGen.buildDynamicHotels('Nha Trang', 'nha-trang', [], null, now);
    const dining = dynGen.buildDynamicDining('Nha Trang', 'nha-trang', [], null, now);
    const attrs = dynGen.buildDynamicAttractions('Nha Trang', 'nha-trang', [], null, now);
    for (const rec of [...hotels, ...dining, ...attrs]) {
        assert.doesNotMatch(rec.address.vi, /Khu \d|Khu vực \d|Đường Du Lịch|Phố Ẩm Thực|Đại Lộ Tham Quan/i);
        assert.doesNotMatch(rec.address.en, /Zone \d|District \d|Travel Ave|Culinary St|Heritage Blvd/i);
    }

    const generic = demoPlaces.buildDemoPlaces({ destination: 'Nha Trang', lang: 'vi', days: 3 }, 1500000);
    for (const p of generic) {
        assert.doesNotMatch(String(p.area || ''), /^(Khu|Zone)\s*\d+$/i);
        assert.doesNotMatch(String(p.address || ''), /^(Khu vực|District)\s*\d+/i);
    }

    const merged = reconcileMerge.mergeHotelRecord(
        {
            id: 'ht-1',
            destinationKey: 'da-nang',
            updatedAt: now,
            name: { vi: 'Test Hotel', en: 'Test Hotel' },
            area: { vi: 'Khu 2', en: 'Zone 2' },
            address: { vi: 'Khu vực 2, Đà Nẵng', en: 'District 2, Da Nang' },
            description: { vi: '', en: '' },
            amenities: { vi: [], en: [] },
            stars: '4★',
            rating: 8.8,
            estimatedNightlyVnd: 1500000,
            imageUrl: '',
            lat: 16.05,
            lng: 108.22,
            freeCancellation: true,
            breakfastIncluded: true,
            hasPool: false,
            nearBeach: false,
            hasBidet: true,
            propertyType: 'hotel'
        },
        {
            name: 'Test Hotel',
            area: 'Hải Châu',
            address: '36 Bạch Đằng, Hải Châu, Đà Nẵng',
            lat: 16.05,
            lng: 108.22
        },
        'Đà Nẵng',
        'da-nang',
        now,
        0
    );
    assert.equal(merged.address.vi, '36 Bạch Đằng, Hải Châu, Đà Nẵng');
    assert.equal(merged.area.vi, 'Hải Châu');
});

test('buildCopyAddressText formats <Name> - <Full Street Address>', () => {
    assert.equal(
        mapRenderer.buildCopyAddressText('Chợ Cồn', '290 Hùng Vương, Vĩnh Trung, Thanh Khê, Đà Nẵng'),
        'Chợ Cồn - 290 Hùng Vương, Vĩnh Trung, Thanh Khê, Đà Nẵng'
    );
    assert.equal(
        mapRenderer.buildCopyAddressText('InterContinental', '105 Võ Nguyên Giáp, Ngũ Hành Sơn, Đà Nẵng'),
        'InterContinental - 105 Võ Nguyên Giáp, Ngũ Hành Sơn, Đà Nẵng'
    );
});
