'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const loadTs = rel => require('../helpers/ts-resolve-hook.cjs').loadTsModule(path.join(ROOT, rel));

let fifoMod;
let hotelCacheMod;
let pickerFilterMod;
let pickerMod;

test.before(async () => {
    fifoMod = await loadTs('src/common/data/fifo-list.helper.ts');
    hotelCacheMod = await loadTs('src/features/hotel/domain/hotel-bounds-cache.helper.ts');
    pickerFilterMod = await loadTs('src/features/itinerary/ui/renderers/place-picker-filters.helper.ts');
    pickerMod = await loadTs('src/features/itinerary/ui/renderers/place-category-picker.renderer.ts');
});

function makePlace(i, overrides = {}) {
    return {
        id: `p-${i}`,
        name: `Place ${i}`,
        category: 'food',
        area: i % 2 === 0 ? 'Huangpu' : 'Pudong',
        address: `${i} Main St`,
        lat: 31.2 + i * 0.001,
        lng: 121.4 + i * 0.001,
        priceVnd: (i % 4) * 120000,
        priceNote: i % 4 === 0 ? 'Miễn phí' : '',
        rating: 3.5 + (i % 4) * 0.4,
        highlight: 'Great',
        transportHint: 'Walk',
        durationMin: 60,
        recommendedPeriod: 'lunch',
        imageUrl: '',
        images: [],
        selected: false,
        day: 1,
        ...overrides
    };
}

test('enforceFifoCap keeps exact 100 items (3 selected + 97 newest unselected) when adding 130 items', () => {
    const items = Array.from({ length: 130 }, (_, i) => ({
        id: `item-${i}`,
        selected: i === 0 || i === 1 || i === 2
    }));
    const capped = fifoMod.enforceFifoCap([], items, {
        maxItems: fifoMod.MAX_CANDIDATE_ITEMS,
        getId: x => x.id,
        isPinned: x => x.selected
    });
    assert.equal(capped.length, 100);
    assert.ok(capped.some(x => x.id === 'item-0'));
    assert.ok(capped.some(x => x.id === 'item-1'));
    assert.ok(capped.some(x => x.id === 'item-2'));
    assert.ok(!capped.some(x => x.id === 'item-3'));
    assert.ok(capped.some(x => x.id === 'item-129'));

    const prepended = fifoMod.enforceFifoCap(
        [{ id: 'a', selected: false }, { id: 'b', selected: true }],
        [{ id: 'c', selected: false }],
        { maxItems: 2, getId: x => x.id, isPinned: x => x.selected, prependNew: true }
    );
    assert.deepEqual(prepended.map(x => x.id), ['c', 'b']);
});

test('enforceCategoryFifoCap caps per category without evicting other categories', () => {
    const playKeep = makePlace(999, { id: 'play-1', category: 'play', selected: false });
    const foodOld = Array.from({ length: 60 }, (_, i) => makePlace(i, { selected: i < 2 }));
    const foodNew = Array.from({ length: 60 }, (_, i) => makePlace(60 + i));
    const result = fifoMod.enforceCategoryFifoCap([playKeep, ...foodOld], foodNew, 'food', 100);
    const foods = result.filter(p => p.category === 'food');
    assert.equal(foods.length, 100);
    assert.ok(result.some(p => p.id === 'play-1'));
    assert.ok(foods.some(p => p.id === 'p-0'));
    assert.ok(foods.some(p => p.id === 'p-1'));
    assert.ok(!foods.some(p => p.id === 'p-2'));
    assert.ok(foods.some(p => p.id === 'p-119'));
});

test('HotelBoundsCache enforces 100-item FIFO cap while protecting selected hotels', () => {
    const cache = new hotelCacheMod.HotelBoundsCache();
    const initial = Array.from({ length: 50 }, (_, i) => ({
        id: `ht-${i}`,
        name: `Hotel ${i}`,
        area: 'Center',
        address: `${i} Rd`,
        lat: 31.23,
        lng: 121.47,
        estimatedNightlyVnd: 1000000,
        totalEstimatedVnd: 2000000,
        selected: i === 0 || i === 1
    }));
    cache.resetForDestination('shanghai', initial);
    const more = Array.from({ length: 80 }, (_, i) => ({
        id: `ht-${50 + i}`,
        name: `Hotel ${50 + i}`,
        area: 'Pudong',
        address: `${50 + i} Rd`,
        lat: 31.24,
        lng: 121.5,
        estimatedNightlyVnd: 1200000,
        totalEstimatedVnd: 2400000,
        selected: false
    }));
    cache.upsertHotels(more);
    const all = cache.getAllCached();
    assert.equal(all.length, 100);
    assert.ok(all.some(h => h.id === 'ht-0'));
    assert.ok(all.some(h => h.id === 'ht-1'));
    assert.ok(!all.some(h => h.id === 'ht-2'));
    assert.ok(all.some(h => h.id === 'ht-129'));
});

test('place-picker-filters filters by Food price, Play free-entry, Split Map bounds and sorts', () => {
    assert.equal(pickerFilterMod.matchesFoodPriceFilter(0, 'budget'), false);
    assert.equal(pickerFilterMod.matchesFoodPriceFilter(80000, 'budget'), true);
    assert.equal(pickerFilterMod.matchesFoodPriceFilter(200000, 'mid'), true);
    assert.equal(pickerFilterMod.matchesFoodPriceFilter(450000, 'premium'), true);
    assert.equal(pickerFilterMod.isFreePlayPlace({ priceVnd: 0, priceNote: '' }), true);
    assert.equal(pickerFilterMod.isFreePlayPlace({ priceVnd: 100000, priceNote: 'Free entry' }), true);
    assert.equal(pickerFilterMod.isFreePlayPlace({ priceVnd: 150000, priceNote: 'Ticket' }), false);

    const p1 = makePlace(1, { area: 'Huangpu', lat: 31.23, lng: 121.47, priceVnd: 90000, rating: 4.2 });
    const p2 = makePlace(2, { area: 'Pudong', lat: 31.24, lng: 121.50, priceVnd: 250000, rating: 4.8 });
    const p3 = makePlace(3, { area: 'Huangpu', lat: 31.30, lng: 121.60, priceVnd: 400000, rating: 3.9 });
    const subById = new Map([[p1.id, 'specialty'], [p2.id, 'restaurant'], [p3.id, 'cafe']]);
    const statusById = new Map([
        [p1.id, { code: 'open', label: 'Open', isLateNight: false }],
        [p2.id, { code: 'closed', label: 'Closed', isLateNight: true }],
        [p3.id, { code: 'open', label: 'Open', isLateNight: false }]
    ]);

    const byBounds = pickerFilterMod.filterAndSortStepPlaces({
        stepKind: 'food', stepPlaces: [p1, p2, p3], subById, statusById,
        subFilter: 'all', activeArea: '', isSplitMap: true,
        activeBounds: { south: 31.22, west: 121.46, north: 31.25, east: 121.51 },
        hoursFilter: 'all', foodPriceFilter: 'all', playFreeOnly: false,
        minRating: 0, searchQuery: '', placeSort: 'ratingDesc'
    });
    assert.deepEqual(byBounds.map(p => p.id), ['p-2', 'p-1']);

    const byPrice = pickerFilterMod.filterAndSortStepPlaces({
        stepKind: 'food', stepPlaces: [p1, p2, p3], subById, statusById,
        subFilter: 'all', activeArea: '', isSplitMap: false,
        hoursFilter: 'all', foodPriceFilter: 'budget', playFreeOnly: false,
        minRating: 4.0, searchQuery: '', placeSort: 'priceAsc'
    });
    assert.deepEqual(byPrice.map(p => p.id), ['p-1']);

    const sidebar = pickerFilterMod.buildPlaceSidebarOptions({
        stepKind: 'food', destination: 'Shanghai', filteredCount: 2, totalCount: 3,
        stepPlaces: [p1, p2, p3], subChipItems: [{ key: 'all', label: 'All', count: 3 }],
        subFilter: 'all', hoursFilter: 'all', openNowCount: 2, lateNightCount: 1,
        foodPriceFilter: 'all', playFreeOnly: false, minRating: 4.5, areaPills: []
    });
    assert.equal(sidebar.priceItems.length, 4);
    assert.equal(sidebar.statusItems.length, 2);
    assert.equal(sidebar.ratingItems.length, 3);
});

test('renderPlaceCategoryPickerTab renders 2-column sidebar layout matching Hotels in List Mode', () => {
    const plan = {
        id: 'trip-ui-1',
        request: { destination: 'Shanghai', departDate: '2027-01-03', returnDate: '2027-01-06', adults: 2, children: 0, days: 3 },
        hotels: [],
        places: [],
        itinerary: []
    };
    const food = makePlace(10, { category: 'food', name: 'Shanghai Dumpling' });
    const html = pickerMod.renderPlaceCategoryPickerTab(plan, [food], 'food', {
        subFilter: 'all',
        isSplitMap: false,
        foodPriceFilter: 'all',
        placeSort: 'recommended'
    });
    assert.match(html, /tp-list-desktop-grid/);
    assert.match(html, /tp-list-sidebar/);
    assert.match(html, /tp-places-list-col/);
    assert.match(html, /id="tp-place-sort"/);
    assert.match(html, /data-food-price="budget"/);
    assert.match(html, /trip-skeleton-player/);
});
