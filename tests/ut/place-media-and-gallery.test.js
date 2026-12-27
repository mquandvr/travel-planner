'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { buildDemoPlaces } = require('../../server/demo-places');

const ROOT = path.join(__dirname, '..', '..');

function loadTs(relPath) {
    return require('../helpers/ts-resolve-hook.cjs').loadTsModule(path.resolve(__dirname, '../..', relPath));
}

let placeMedia;
let hotelGallery;
let customPlace;
test.before(async () => {
    placeMedia = await loadTs('src/features/itinerary/domain/place-media.helper.ts');
    hotelGallery = await loadTs('src/features/hotel/domain/hotel-gallery.helper.ts');
    customPlace = await loadTs('src/features/itinerary/domain/custom-place.helper.ts');
});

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

test('place-media & hotel-gallery cover all category icons, URLs, dining/attraction aliases, ratings, and timeline pin contract', async () => {
    const placeCardMod = await loadTs('src/common/ui/trip-place-card.ts');
    const daysRenderer = await loadTs('src/features/itinerary/ui/renderers/itinerary-days.renderer.ts');

    assert.deepEqual(
        hotelGallery.buildHotelGalleryUrls({
            imageUrl: 'https://example.com/a.jpg',
            images: ['https://example.com/a.jpg', 'https://example.com/b.jpg']
        }),
        ['https://example.com/a.jpg', 'https://example.com/b.jpg']
    );
    assert.deepEqual(hotelGallery.buildHotelGalleryUrls({}), []);
    assert.equal(hotelGallery.isRealHotelImageUrl(''), false);
    assert.equal(placeMedia.isValidImageUrl(''), false);
    assert.deepEqual(placeMedia.enrichPlaceMeta({ id: 'p0', name: 'Food', category: 'food', address: '', area: '', lat: 0, lng: 0 }).amenityTags, ['Ăn tại chỗ', 'Đi bộ / Taxi']);

    assert.equal(placeMedia.getPlaceCategoryIcon('food'), '🍽');
    assert.equal(placeMedia.getPlaceCategoryIcon('hotel'), '🏨');
    assert.equal(placeMedia.getPlaceCategoryIcon('airport'), '✈️');
    assert.equal(placeMedia.getPlaceCategoryIcon('station'), '🚆');
    assert.equal(placeMedia.getPlaceCategoryIcon('play'), '📍');
    assert.ok(placeMedia.buildPlaceTripComUrl('Rex Hotel', 'HCMC', 'hotel').includes('/hotels/list'));
    assert.ok(placeMedia.buildPlaceTripComUrl('Ben Thanh', 'HCMC', 'play').includes('/travel-guide/'));

    const filteredUrls = placeMedia.getPlaceImages({
        name: 'Tiệm tiểu long bao Nam Tường (Xiaolongbao)',
        category: 'dining',
        images: [
            'https://upload.wikimedia.org/wikipedia/commons/vietnamese-pho-bo.jpg',
            'https://upload.wikimedia.org/wikipedia/commons/nanxiang-xiaolongbao.jpg'
        ]
    });
    assert.deepEqual(filteredUrls, ['https://upload.wikimedia.org/wikipedia/commons/nanxiang-xiaolongbao.jpg']);
    assert.equal(placeMedia.getPlaceImages({ name: 'Attraction', category: 'attraction', imageUrl: 'https://example.com/p.jpg' }).length, 1);
    assert.equal(placeMedia.getPlaceImages({ imageUrl: 'https://example.com/noname.jpg' }).length, 1);

    const enFood = placeMedia.enrichPlaceMeta({
        id: 'p1', name: 'Bistro', category: 'food', address: '1 Main', area: 'Q1', lat: 10, lng: 106,
        rating: 4.2, reviewCount: 1200, reviews: [null, { author: 'A', text: 'Good' }, { author: 'B', text: ' ' }, { author: 'C' }]
    }, 'en');
    assert.equal(enFood.starsHtml, '★★★★☆');
    assert.equal(enFood.reviewCountText, '1,200');
    assert.deepEqual(enFood.amenityTags, ['Dine-in', 'Walk / Taxi']);
    assert.equal(enFood.reviews.length, 1);

    const viHotel = placeMedia.enrichPlaceMeta({
        id: 'p2', name: 'Grand Hotel', category: 'hotel', address: '2 Main', area: 'Q1', lat: 10, lng: 106,
        rating: 4.6, reviewCount: 50
    }, 'vi');
    assert.equal(viHotel.starsHtml, '★★★★★');
    assert.deepEqual(viHotel.amenityTags, ['Lưu trú', 'Nhận phòng 14:00']);
    assert.deepEqual(placeMedia.enrichPlaceMeta({ id: 'p3', name: 'H', category: 'hotel', address: '', area: '', lat: 0, lng: 0 }, 'en').amenityTags, ['Stay', 'Check-in 14:00']);
    assert.deepEqual(placeMedia.enrichPlaceMeta({ id: 'p4', name: 'S', category: 'station', address: '', area: '', lat: 0, lng: 0 }, 'en').amenityTags, ['Transit']);
    assert.deepEqual(placeMedia.enrichPlaceMeta({ id: 'p5', name: 'S', category: 'airport', address: '', area: '', lat: 0, lng: 0 }, 'vi').amenityTags, ['Di chuyển']);
    assert.deepEqual(placeMedia.enrichPlaceMeta({ id: 'p6', name: 'P', category: 'play', address: '', area: '', lat: 0, lng: 0 }, 'en').amenityTags, ['Sightseeing', 'Walk / Taxi']);
    assert.deepEqual(placeMedia.enrichPlaceMeta({ id: 'p7', name: 'P', category: 'play', address: '', area: '', lat: 0, lng: 0 }, 'vi').amenityTags, ['Tham quan', 'Đi bộ / Taxi']);

    const foodCard = placeCardMod.renderTripPlaceCard({
        id: 'fd-1', kind: 'food', category: 'food',
        place: { name: 'Nanxiang Steamed Bun Restaurant', destination: 'Shanghai' },
        isSelected: false, isFocused: false,
        coverUrl: 'https://upload.wikimedia.org/wikipedia/commons/xiaolongbao.jpg',
        categoryBadgeLabel: 'Specialty', actions: { variant: 'compact' }
    });
    assert.ok(foodCard.includes('data-topic="food"'));
    assert.ok(foodCard.includes('data-place-name="Nanxiang Steamed Bun Restaurant"'));

    const tlHtml = daysRenderer.renderDaysTab({
        id: 'sh-tl', mode: 'live', createdAt: '2026-12-27T00:00:00Z', updatedAt: '2026-12-27T00:00:00Z',
        headline: 'Shanghai', summary: '', notebookSummary: '',
        request: { origin: 'TP.HCM', destination: 'Thượng Hải', departDate: '2026-12-28', returnDate: '2026-12-29', days: 2, adults: 2, children: 0 },
        flights: [], hotels: [],
        places: [{ id: 'sh-p1', name: 'The Bund', category: 'play', area: 'Huangpu', address: 'Zhongshan East Rd', lat: 31.239, lng: 121.49, priceVnd: 0, priceNote: 'Free', highlight: '', transportHint: '', durationMin: 60, recommendedPeriod: 'evening', selected: true, day: 1 }],
        itinerary: [{ day: 1, date: '2026-12-28', title: 'Day 1', totalDistanceKm: 1, estimatedDayCostVnd: 0, blocks: [{ time: '18:00', place: 'The Bund', placeId: 'sh-p1', category: 'play', lat: 31.239, lng: 121.49 }] }],
        budget: { currency: 'VND', totalVnd: 0, perPersonVnd: 0, items: [] }, checklist: [], sources: []
    }, 1, null, {});
    assert.ok(!tlHtml.includes('data-tl-save-plan'));
    assert.ok(tlHtml.includes('class="tp-slot-title-static"'));
    assert.ok(tlHtml.includes('data-tl-focus-id="sh-p1"'));
    const bindTlSrc = fs.readFileSync(path.join(ROOT, 'src/features/itinerary/ui/bindings/bind-timeline.ts'), 'utf8');
    assert.doesNotMatch(bindTlSrc, /li\.addEventListener\('click'/);
});
