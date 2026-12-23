'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const esbuild = require('esbuild');
const { buildDemoPlaces } = require('../../server/demo-places');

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
    new Function('exports', 'require', 'module', out.outputFiles[0].text)(mod.exports, require, mod);
    return mod.exports;
}

const placeMedia = loadTs('src/features/itinerary/domain/place-media.helper.ts');
const hotelGallery = loadTs('src/features/hotel/domain/hotel-gallery.helper.ts');
const customPlace = loadTs('src/features/itinerary/domain/custom-place.helper.ts');

test('getPlaceImages returns only real https image URLs and never invents stock photos', () => {
    assert.equal(placeMedia.getPlaceImages({ name: 'Tokyo Disneyland', category: 'play' }).length, 0);
    assert.equal(placeMedia.getPlaceImages({ name: 'Ichiran Ramen Shinjuku', category: 'food' }).length, 0);
    assert.equal(placeMedia.getPlaceImages({ name: 'Local placeholder', category: 'hotel', imageUrl: './assets/logo.svg' }).length, 0);

    const customUrl = 'https://example.com/my-custom-place.jpg';
    const secondUrl = 'https://example.com/my-custom-place-2.jpg';
    const withCustom = placeMedia.getPlaceImages({
        name: 'My Spot',
        category: 'food',
        imageUrl: customUrl,
        images: [secondUrl, customUrl]
    });
    assert.equal(withCustom.length, 2);
    assert.equal(withCustom[0], secondUrl);
    assert.equal(withCustom[1], customUrl);
});

test('buildHotelGalleryPhotos rejects fake local pools and returns only real https photos', () => {
    const localOnly = hotelGallery.buildHotelGalleryPhotos({
        id: 'tokyo-ht-1',
        name: 'Tokyo Urban Design Hotel',
        imageUrl: './assets/logo.svg',
        images: ['./assets/logo.svg'],
        hasPool: true,
        nearBeach: false,
        stars: '4★'
    });
    assert.equal(localOnly.length, 0);

    const realOnly = hotelGallery.buildHotelGalleryPhotos({
        id: 'tokyo-ht-2',
        name: 'Real Hotel',
        imageUrl: 'https://example.com/hotel-1.jpg',
        images: ['https://example.com/hotel-1.jpg', 'https://example.com/hotel-2.jpg', './assets/logo.svg']
    });
    assert.equal(realOnly.length, 2);
    assert.equal(realOnly[0].url, 'https://example.com/hotel-1.jpg');
    assert.equal(realOnly[1].url, 'https://example.com/hotel-2.jpg');
    assert.equal(realOnly[0].captionKey, 'hotel.realPhotoCaption');
    assert.equal(realOnly[0].thumbKey, 'hotel.realPhotoThumb');

    // Cross-origin plain http:// (e.g. test port 3730 opened on 3741) & deleted assets/hotels/ must be blocked
    assert.equal(placeMedia.isValidImageUrl('http://127.0.0.1:3730/assets/logo.svg'), false);
    assert.equal(hotelGallery.isRealHotelImageUrl('http://127.0.0.1:3730/assets/logo.svg'), false);
    assert.equal(hotelGallery.isRealHotelImageUrl('https://example.com/assets/hotels/removed.webp'), false);
});

test('createCustomPlace omits fake images and respects destCenter fallback coords', () => {
    const tokyoCenter = { lat: 35.6762, lng: 139.6503 };
    const place = customPlace.createCustomPlace({
        name: 'Tokyo Disneyland',
        category: 'play',
        area: 'Urayasu',
        address: 'Mai hama, Chiba, Tokyo',
        priceVnd: 1500000,
        highlight: 'Công viên giải trí hàng đầu Nhật Bản',
        day: 2,
        lat: null,
        lng: null
    }, [], 'vi', tokyoCenter);

    assert.equal(place.images.length, 0);
    assert.equal(place.imageUrl, undefined);
    assert.ok(Math.abs(place.lat - tokyoCenter.lat) < 0.05);
    assert.ok(Math.abs(place.lng - tokyoCenter.lng) < 0.05);

    const withRealImg = customPlace.createCustomPlace({
        name: 'Real Photo Spot',
        category: 'food',
        area: 'Shinjuku',
        address: 'Tokyo',
        priceVnd: 200000,
        highlight: 'Verified spot',
        day: 1,
        imageUrl: 'https://example.com/spot.jpg'
    }, [], 'vi', tokyoCenter);
    assert.equal(withRealImg.imageUrl, 'https://example.com/spot.jpg');
    assert.equal(withRealImg.images.length, 1);
});

test('buildDemoPlaces generates Tokyo coordinates near Tokyo instead of Da Nang', () => {
    const places = buildDemoPlaces({
        destination: 'Tokyo',
        days: 4,
        lang: 'vi',
        hotelStars: '4★',
        hotelArea: 'Shinjuku'
    }, 2500000);
    assert.ok(places.length >= 20);
    for (const p of places) {
        assert.ok(Math.abs(p.lat - 35.6762) < 0.2, `Expected Tokyo lat for ${p.name}, got ${p.lat}`);
        assert.ok(Math.abs(p.lng - 139.6503) < 0.2, `Expected Tokyo lng for ${p.name}, got ${p.lng}`);
    }
});
