'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const origFetch = global.fetch;
const origLs = global.localStorage;

let boundsCacheMod;
let wikiMod;
let filtersMod;
let cardMod;
let listMod;
let i18nMod;

test.before(async () => {
    boundsCacheMod = await loadTsModule(path.join(ROOT, 'src/features/hotel/domain/hotel-bounds-cache.helper.ts'));
    wikiMod = await loadTsModule(path.join(ROOT, 'src/features/hotel/infrastructure/hotel-wikimedia-image.helper.ts'));
    filtersMod = await loadTsModule(path.join(ROOT, 'src/features/hotel/ui/hotel-filters.helper.ts'));
    cardMod = await loadTsModule(path.join(ROOT, 'src/features/hotel/ui/hotel-card.renderer.ts'));
    listMod = await loadTsModule(path.join(ROOT, 'src/features/hotel/ui/hotel-list.renderer.ts'));
    i18nMod = await loadTsModule(path.join(ROOT, 'src/core/i18n/index.ts'));
});

test.afterEach(() => {
    global.fetch = origFetch;
    global.localStorage = origLs;
    wikiMod.clearHotelWikimediaImageCache();
    i18nMod.setLanguage('vi');
});

function mkHotel(id, extra = {}) {
    return {
        id, name: `Hotel ${id}`, stars: '4★', area: 'Sơn Trà', address: '36 Lam Hoanh Street, Da Nang',
        rating: '9.1/10', estimatedNightlyVnd: 1500000, totalEstimatedVnd: 3000000,
        highlights: ['Pool', 'Gym'], amenities: ['Hồ bơi', 'Gym', 'Bãi đỗ xe', 'Bồn tắm', 'Đưa đón sân bay', 'Gia đình'],
        badge: 'Top', reason: 'Double king room near beach', bookingUrl: 'https://trip.com/h',
        lat: 16.06, lng: 108.24, selected: false, freeCancellation: true, breakfastIncluded: true, hasPool: true, nearBeach: true, hasBidet: true,
        ...extra
    };
}

test('hotel-bounds-cache and hotel-wikimedia-image cover syncFromPlanHotels, text_only, enrichment, and fallbacks', async () => {
    const cache = new boundsCacheMod.HotelBoundsCache();
    const b = { south: 16.0, west: 108.0, north: 16.2, east: 108.3 };
    cache.resetForDestination('da-nang', [mkHotel('h1'), mkHotel('')]);
    assert.equal(cache.getDestinationKey(), 'da-nang');
    cache.syncFromPlanHotels([mkHotel('h1', { selected: true }), mkHotel('h2', { lat: 17.0, lng: 109.0 }), mkHotel('')]);
    cache.setActiveBounds(b);
    assert.deepEqual(cache.getActiveBounds(), b);
    assert.equal(cache.getHotelsInActiveBounds().length, 1);
    cache.setActiveBounds(null);
    assert.equal(cache.getActiveBounds(), null);

    // Wikimedia helper: pickLocalHotelFallbackGallery, text_only mode, fetch failure fallback, enrichHotelsWithWikimediaImages
    assert.deepEqual(wikiMod.pickLocalHotelFallbackGallery('seed'), []);
    global.localStorage = { getItem: () => JSON.stringify({ imageQuality: 'text_only' }) };
    const textOnlyRes = await wikiMod.resolveHotelImageFromWikimedia({ name: 'Sala Hotel', destination: 'Da Nang' });
    assert.equal(textOnlyRes.source, 'local-fallback');

    global.localStorage = { getItem: () => null };
    global.fetch = async () => ({ ok: true, json: async () => ({ query: { pages: { 1: { imageinfo: [{ thumburl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/b/Sala.jpg/640px-Sala.jpg', url: 'https://upload.wikimedia.org/wikipedia/commons/a/b/Sala.jpg' }] } } } }) });
    const hRich = mkHotel('rich', { imageUrl: 'https://a.test/1.jpg', images: ['https://a.test/1.jpg', 'https://a.test/2.jpg', 'https://a.test/3.jpg'] });
    const hNeed = mkHotel('need', { imageUrl: '', images: [] });
    const enriched = await wikiMod.enrichHotelsWithWikimediaImages([hRich, hNeed], 'Da Nang', {}, { targetCount: 1 }, 5);
    assert.equal(enriched.length, 2);
    // Abort signal skips enrichment loop
    const ac = new AbortController(); ac.abort();
    assert.equal((await wikiMod.enrichHotelsWithWikimediaImages([hNeed], 'Da Nang', {}, { signal: ac.signal })).length, 1);
});

test('hotel-filters.helper covers prop types, quick flags, budgets, bed types, sorting, and address grouping', () => {
    assert.equal(filtersMod.classifyHotelPropType(mkHotel('1', { name: 'Ocean Villa', propertyType: 'villa' })), 'homes');
    assert.equal(filtersMod.classifyHotelPropType(mkHotel('2', { name: 'Backpacker Hostel', propertyType: 'hostel' })), 'hostels');
    assert.equal(filtersMod.classifyHotelPropType(mkHotel('3', { name: 'Grand Hotel' })), 'hotels');

    const h1 = mkHotel('1', { estimatedNightlyVnd: 800000, rating: '9.2/10', roomType: 'King / Twin' });
    const h2 = mkHotel('2', { estimatedNightlyVnd: 2500000, rating: '8.0/10', roomType: 'Double', freeCancellation: false, breakfastIncluded: false, hasPool: false, nearBeach: false, hasBidet: false, amenities: [], highlights: [] });
    const h3 = mkHotel('3', { estimatedNightlyVnd: 4200000, rating: '', roomType: 'Standard' });
    const h4 = mkHotel('4', { estimatedNightlyVnd: 0 });
    const baseState = { star: 'all', quick: 'all', sort: 'recommended' };

    for (const k of ['freeCancel', 'breakfast', 'pool', 'beach', 'bidet', 'under1500', 'bathtub', 'family', 'airport_shuttle', 'parking', 'gym_spa', 'unknown']) {
        assert.equal(filtersMod.matchesQuickFlag(h1, k), true);
    }
    assert.equal(filtersMod.filterAndSortHotels([h1, h2, h3, h4], { ...baseState, propType: 'hotels', quick: 'freeCancel', quickToggles: ['pool'], extraPerks: ['gym_spa'], budgetPreset: 'under1', minRating: '8.5', bedType: 'king_twin', query: 'Sơn Trà' }).length, 1);
    assert.equal(filtersMod.filterAndSortHotels([h1, h2, h3, h4], { ...baseState, budgetPreset: '1to2' }).length, 0);
    assert.equal(filtersMod.filterAndSortHotels([h1, h2, h3, h4], { ...baseState, budgetPreset: '2to35', bedType: 'double' }).length, 1);
    assert.equal(filtersMod.filterAndSortHotels([h1, h2, h3, h4], { ...baseState, budgetPreset: 'over35' }).length, 1);
    assert.equal(filtersMod.filterAndSortHotels([h1, h2, h3], { ...baseState, minPriceM: '1', maxPriceM: '3' }).length, 1);
    assert.equal(filtersMod.filterAndSortHotels([h1, h2], { ...baseState, bedType: 'twin' }).length, 1);
    assert.equal(filtersMod.filterAndSortHotels([h1, h2], { ...baseState, sort: 'priceAsc' })[0].id, '1');
    assert.equal(filtersMod.filterAndSortHotels([h1, h2, h3], { ...baseState, sort: 'ratingDesc' })[0].id, '1');
    assert.equal(filtersMod.filterAndSortHotels([h1], { ...baseState, star: '5' }).length, 0);
    assert.equal(filtersMod.filterAndSortHotels([h1], { ...baseState, query: 'no-match-xyz' }).length, 0);

    // Grouping: dedupe same name, group same street address, promote selected sibling to lead
    const g = filtersMod.groupHotelsByAddress([
        mkHotel('a', { name: 'Alpha', address: '36 Lam Hoanh Street, Da Nang' }),
        mkHotel('a-dup', { name: 'Alpha', address: '36 Lam Hoanh Street, Da Nang' }),
        mkHotel('b', { name: 'Beta', address: '36 Lam Hoanh Street, Da Nang', selected: true }),
        mkHotel('c', { name: 'Gamma', address: '36 Lam Hoanh Street, Da Nang' }),
        mkHotel('d', { name: 'Delta', address: 'Da Nang' })
    ], 'Da Nang');
    assert.equal(g[0].lead.id, 'b');
    assert.equal(g[0].siblings.length, 2);
});

test('hotel-card.renderer and hotel-list.renderer cover gallery dialog, map/list cards, siblings, OOB pinned, and pagination', async () => {
    const plan = {
        id: 'p1', headline: 'DN',
        request: { origin: 'HN', destination: 'Đà Nẵng', departDate: '2026-06-01', returnDate: '2026-06-04', days: 4, adults: 2, children: 0, hotelRooms: 1 },
        hotels: []
    };
    const hLead = mkHotel('h1', { selected: true, distanceNote: '200m to beach', verifiedSource: 'NB', imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/a.jpg', images: ['https://upload.wikimedia.org/wikipedia/commons/a.jpg'] });
    const hSib = mkHotel('h2', { name: 'Sibling Hotel', selected: false, estimatedNightlyVnd: 0 });
    const hNoImg = mkHotel('h3', { name: 'Plain Stay', address: '12 Le Loi St, Da Nang', imageUrl: '', images: [], bookingUrl: 'javascript:bad', tripComUrl: 'javascript:bad', estimatedNightlyVnd: 0, totalEstimatedVnd: 0, stars: '', rating: '—', amenities: [], highlights: [] });

    // Gallery dialog: null, empty images, VI & EN
    assert.equal(listMod.renderHotelGalleryDialog(null, 0), '');
    assert.equal(listMod.renderHotelGalleryDialog(hNoImg, 0), '');
    assert.ok(listMod.renderHotelGalleryDialog(hLead, 0).includes('tp-hotel-gallery-dialog'));
    i18nMod.setLanguage('en');
    assert.ok(listMod.renderHotelGalleryDialog(hLead, -1).includes('Photo'));
    i18nMod.setLanguage('vi');

    // Full card (shouldShowHotelMap = false) with photo & without photo + siblings
    const cardCtx = { activePhotoByHotel: {}, focusedHotelId: 'h2', shouldShowHotelMap: false, priceMode: 'perPerson', nights: 3, rooms: 1, scaleHotelPrice: v => Math.round(v / 2) };
    const fullWithImg = cardMod.renderHotelGroupCard({ lead: hLead, areaLabel: '36 Lam Hoanh', siblings: [hSib] }, plan, cardCtx);
    assert.ok(fullWithImg.includes('tp-hotel-sublist') && fullWithImg.includes('tp-hotel-media'));
    const fullNoImg = cardMod.renderHotelGroupCard({ lead: hNoImg, areaLabel: '', siblings: [] }, plan, { ...cardCtx, priceMode: 'group' });
    assert.ok(fullNoImg.includes('tp-img-skeleton') && fullNoImg.includes('trip-skeleton-player'));
    const lifecycleMod = await loadTsModule(path.join(ROOT, 'src/common/ui/image-lifecycle.helper.ts'));
    lifecycleMod.setItemImageState(`hotel:${hNoImg.id}`, 'exhausted');
    const fullExhausted = cardMod.renderHotelGroupCard({ lead: hNoImg, areaLabel: '', siblings: [] }, plan, { ...cardCtx, priceMode: 'group' });
    assert.ok(fullExhausted.includes('tp-hotel-media-empty'));
    lifecycleMod.resetItemImageStates();

    // renderHotelsSection: loading, OOB pinned selected, map mode, empty filter, lazy pagination (>40 groups)
    const manyHotels = Array.from({ length: 42 }, (_, i) => mkHotel(`m${i}`, { name: `Unique Hotel ${i}`, address: `${i + 1} Street ${i}, Da Nang` }));
    const secHtml = listMod.renderHotelsSection({ ...plan, hotels: manyHotels }, { star: 'all', quick: 'all', sort: 'recommended' }, {
        isHotelsLoading: true, shouldShowHotelMap: true, priceMode: 'perPerson', focusedHotelId: 'm0',
        outOfBoundsSelected: [hLead, hNoImg]
    });
    assert.ok(secHtml.includes('tp-hotel-pinned-oob') && secHtml.includes('tp-hotel-lazy-sentinel') && secHtml.includes('tp-hotel-map'));
    const emptySec = listMod.renderHotelsSection(plan, { star: '5', quick: 'all', sort: 'recommended' }, { shouldShowHotelMap: false });
    assert.ok(emptySec.includes('btn-hotel-reset-filter'));
});
