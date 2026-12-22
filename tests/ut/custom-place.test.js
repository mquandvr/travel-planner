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

const helper = loadTs('src/features/itinerary/domain/custom-place.helper.ts');

test('validateCustomPlace rejects empty name and accepts valid input', () => {
    assert.equal(helper.validateCustomPlace({ name: '   ' }).isValid, false);
    assert.equal(helper.validateCustomPlace({ name: 'Bún chả cá 109' }).isValid, true);
});

test('createCustomPlace builds selected custom place with fallback coordinates near existing stops', () => {
    const existing = [
        { id: 'p1', lat: 16.06, lng: 108.22 },
        { id: 'p2', lat: 16.07, lng: 108.24 }
    ];
    const place = helper.createCustomPlace({
        name: 'Quán Bún Chả Cá 109',
        category: 'food',
        area: 'Hải Châu',
        address: '109 Nguyễn Chí Thanh',
        priceVnd: 55000,
        highlight: 'Bún chả cá thu đặc sản',
        day: 2,
        lat: null,
        lng: null
    }, existing, 'vi');

    assert.equal(place.selected, true);
    assert.equal(place.isCustom, true);
    assert.equal(place.category, 'food');
    assert.ok(Math.abs(place.lat - 16.065) < 0.03);
    assert.ok(Math.abs(place.lng - 108.23) < 0.03);
    assert.match(place.priceNote, /55\.000/);
});

test('createCustomHotelOption maps custom hotel place into HotelOption with bidet note and no fake gallery', () => {
    const place = helper.createCustomPlace({
        name: 'Boutique Riverside Stay',
        category: 'hotel',
        area: 'Sông Hàn',
        address: '20 Bạch Đằng',
        priceVnd: 1800000,
        highlight: 'Phòng mới xây gần cầu Rồng',
        day: 1,
        stars: '4★',
        hasBidet: true
    }, [], 'vi');

    const mockPlan = {
        request: { destination: 'Đà Nẵng', days: 4, adults: 2, children: 0 }
    };
    const hotel = helper.createCustomHotelOption(place, { stars: '4★', hasBidet: true }, mockPlan, 'vi');
    assert.equal(hotel.name, 'Boutique Riverside Stay');
    assert.equal(hotel.stars, '4★');
    assert.equal(hotel.hasBidet, true);
    assert.ok(Array.isArray(hotel.images) && hotel.images.length === 0);
    assert.equal(hotel.imageUrl, undefined);
    assert.equal(hotel.rating, '');
    assert.equal(hotel.totalEstimatedVnd, 1800000 * 3);
});
