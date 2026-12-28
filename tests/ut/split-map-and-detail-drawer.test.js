const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const loadSrcModule = rel => loadTsModule(path.join(ROOT, rel));

const SAMPLE_PLAN = {
    id: 'trip-sh-drawer',
    createdAt: '2026-12-01T00:00:00.000Z',
    request: {
        origin: 'TP. Hồ Chí Minh',
        destination: 'Thượng Hải',
        departDate: '2027-01-03',
        returnDate: '2027-01-06',
        days: 4,
        adults: 2,
        children: 0,
        hotelRooms: 1
    },
    budget: { totalVnd: 18000000, perPersonVnd: 9000000, currency: 'VND' },
    flights: [],
    returnFlights: [],
    hotels: [
        {
            id: 'ht-1',
            name: 'JI Hotel Shanghai',
            stars: '4★',
            area: 'Hoàng Phố',
            address: '120 Nanjing Rd, Huangpu, Shanghai',
            rating: '9.2 / 10',
            reviewCountLabel: '1,240 đánh giá',
            estimatedNightlyVnd: 2000000,
            totalEstimatedVnd: 6000000,
            selected: true,
            lat: 31.2335,
            lng: 121.4752,
            reason: 'Gần tàu điện ngầm Quảng trường Nhân Dân.',
            distanceNote: '300 m từ ga Metro',
            amenities: ['Wi-Fi miễn phí', 'Ăn sáng', 'Lễ tân 24h'],
            images: ['https://upload.wikimedia.org/a.jpg', 'https://upload.wikimedia.org/b.jpg'],
            otaLinks: { googleHotels: 'https://www.google.com/travel/hotels?q=JI', trip: 'https://www.trip.com/hotels/list?keyword=JI' },
            reviews: [{ author: 'Minh', travelerType: 'Cặp đôi', date: '12/2026', score: '9.4', comment: 'Phòng sạch và yên tĩnh.' }]
        },
        {
            id: 'ht-2',
            name: 'Bund Riverside Hotel',
            stars: '5★',
            area: 'Bến Thượng Hải',
            estimatedNightlyVnd: 0,
            totalEstimatedVnd: 0,
            selected: false,
            lat: 31.2401,
            lng: 121.4902,
            reason: 'View sông Hoàng Phố.'
        }
    ],
    places: [
        {
            id: 'pl-food-1',
            name: 'Jia Jia Tang Bao',
            category: 'food',
            area: 'Hoàng Phố',
            address: '90 Huanghe Rd, Huangpu, Shanghai',
            lat: 31.2348,
            lng: 121.4718,
            priceVnd: 150000,
            priceNote: '150.000 ₫/người',
            rating: 4.7,
            reviewCount: 820,
            highlight: 'Tiểu long bao cua nổi tiếng.',
            signatureItems: ['Tiểu long bao cua', 'Canh rong biển'],
            openHours: '07:30 - 20:00',
            transportHint: 'Đi bộ 5 phút',
            images: ['https://upload.wikimedia.org/food1.jpg', 'https://upload.wikimedia.org/food2.jpg'],
            reviews: [{ author: 'Lan', text: 'Vỏ mỏng, nước dùng ngọt.' }],
            selected: true,
            day: 1,
            days: [1]
        },
        {
            id: 'pl-play-1',
            name: 'The Bund Promenade',
            category: 'play',
            area: 'Bến Thượng Hải',
            address: 'Zhongshan East 1st Rd, Shanghai',
            lat: 31.2403,
            lng: 121.4906,
            priceVnd: 0,
            priceNote: 'Miễn phí',
            rating: 4.9,
            highlight: 'Ngắm skyline Phố Đông về đêm.',
            selected: true,
            day: 1,
            days: [1]
        },
        {
            id: 'pl-far',
            name: 'Distant Airport',
            category: 'airport',
            area: 'Phố Đông',
            lat: 31.1443,
            lng: 121.8083,
            priceVnd: 0,
            priceNote: '',
            highlight: 'Sân bay quốc tế',
            selected: true,
            day: 1,
            days: [1]
        }
    ],
    itinerary: [
        {
            day: 1,
            date: '2027-01-03',
            title: 'Ngày 1 · Trung tâm Thượng Hải',
            blocks: [
                { time: '14:00', place: 'JI Hotel Shanghai', placeId: 'ht-1', category: 'hotel', lat: 31.2335, lng: 121.4752, estimatedCostVnd: 0, costNote: 'Đã tính trong tiền phòng' },
                { time: '16:00', place: 'Distant Airport', placeId: 'pl-far', category: 'airport', lat: 31.1443, lng: 121.8083, estimatedCostVnd: 0, costNote: 'Đã tính trong vé chặng' },
                { time: '18:00', place: 'Jia Jia Tang Bao', placeId: 'pl-food-1', category: 'food', lat: 31.2348, lng: 121.4718, estimatedCostVnd: 150000, costNote: '150.000 ₫' },
                { time: '20:00', place: 'The Bund Promenade', placeId: 'pl-play-1', category: 'play', lat: 31.2403, lng: 121.4906, estimatedCostVnd: 0, costNote: 'Miễn phí' }
            ]
        }
    ],
    checklist: [],
    sources: []
};

const SAMPLE_ROUTES = [
    {
        day: 1,
        stops: [
            { id: 'ht-1', name: 'JI Hotel Shanghai', category: 'hotel', lat: 31.2335, lng: 121.4752 },
            { id: 'pl-food-1', name: 'Jia Jia Tang Bao', category: 'food', lat: 31.2348, lng: 121.4718 }
        ],
        legs: [{ fromId: 'ht-1', toId: 'pl-food-1', distanceKm: 1.2, durationMin: 8, estimatedCostVnd: 45000 }],
        totalDistanceKm: 1.2,
        totalDurationMin: 8
    }
];

test('split-map-shell.helper extracts area pills, matches area keys, and renders preview/overlay/mobile sheet markup', async () => {
    const shell = await loadSrcModule('src/common/ui/split-map-shell.helper.ts');
    const pills = shell.extractQuickAreaPills(
        [
            { area: 'Hoàng Phố', lat: 31.23, lng: 121.47 },
            { area: 'Hoàng Phố', lat: 31.24, lng: 121.48 },
            { area: 'Bến Thượng Hải', lat: 31.24, lng: 121.49 },
            { area: '   ' },
            { area: '!!!' }
        ],
        'hoang-pho',
        'vi'
    );
    assert.equal(pills.length, 2);
    assert.equal(pills[0].key, 'hoang-pho');
    assert.equal(pills[0].count, 2);
    assert.equal(pills[0].isActive, true);
    assert.equal(shell.matchesSelectedAreaKey('Hoàng Phố', 'hoang-pho'), true);
    assert.equal(shell.matchesSelectedAreaKey('Phố Đông', 'hoang-pho'), false);
    assert.equal(shell.matchesSelectedAreaKey('Phố Đông', ''), true);

    const preview = shell.renderMapPreviewCard({ surface: 'hotels', ctaLabel: 'Show on map', destinationLabel: 'Shanghai', countLabel: '2/2' });
    assert.ok(preview.includes('data-enter-split-map="hotels"'));
    assert.ok(shell.renderMobileMapChip({ surface: 'food', label: 'Show on map' }).includes('tp-mobile-map-chip'));

    const overlayExpanded = shell.renderSplitMapOverlayChrome({
        surface: 'food', closeLabel: 'Đóng bản đồ', collapseLabel: 'Thu gọn', expandLabel: 'Mở rộng',
        isListCollapsed: false, areaPills: pills, areaAriaLabel: 'Khu vực', allAreasLabel: 'Tất cả'
    });
    assert.ok(overlayExpanded.includes('data-exit-split-map="food"'));
    assert.ok(overlayExpanded.includes('aria-expanded="true"'));
    assert.ok(overlayExpanded.includes('data-map-area-pill="hoang-pho"'));

    const overlayCollapsed = shell.renderSplitMapOverlayChrome({
        surface: 'days', closeLabel: 'Close', collapseLabel: 'Collapse', expandLabel: 'Expand',
        isListCollapsed: true, hideCollapseBtn: true, areaPills: [], areaAriaLabel: 'Areas', allAreasLabel: 'All'
    });
    assert.ok(!overlayCollapsed.includes('data-toggle-split-collapse'));
    assert.ok(overlayCollapsed.includes('data-exit-split-map="days"'));

    assert.equal(shell.renderMobileMapSheetDialog({ isOpen: false, surface: 'play', title: 'Map', backLabel: 'Back', areaPills: [], areaAriaLabel: 'Areas', allAreasLabel: 'All' }), '');
    const sheetHtml = shell.renderMobileMapSheetDialog({ isOpen: true, surface: 'play', title: 'Map', backLabel: 'Back', areaPills: pills, areaAriaLabel: 'Areas', allAreasLabel: 'All' });
    assert.ok(sheetHtml.includes('id="tp-mobile-map-sheet-dialog"'));
    assert.ok(sheetHtml.includes('id="btn-mobile-map-sheet-close"'));
});

test('nearby-places.helper computes Haversine distances, walk/drive hints, and excludes self/far places', async () => {
    const nearby = await loadSrcModule('src/features/itinerary/domain/nearby-places.helper.ts');
    assert.equal(nearby.haversineDistanceKm(31.23, 121.47, 31.23, 121.47), 0);
    assert.equal(nearby.formatNearbyDistance(0.35, 'vi'), '350 m');
    assert.equal(nearby.formatNearbyDistance(1.4, 'vi'), '1,4 km');
    assert.equal(nearby.formatNearbyDistance(1.4, 'en'), '1.4 km');
    assert.equal(nearby.formatNearbyDistance(12.6, 'en'), '13 km');
    assert.ok(nearby.estimateNearbyTravelHint(0.8, 'vi').includes('đi bộ'));
    assert.ok(nearby.estimateNearbyTravelHint(0.8, 'en').includes('walk'));
    assert.ok(nearby.estimateNearbyTravelHint(3.5, 'vi').includes('taxi'));
    assert.ok(nearby.estimateNearbyTravelHint(3.5, 'en').includes('drive'));

    assert.deepEqual(nearby.findNearbyPlanPlaces({ id: 'x' }, SAMPLE_PLAN), []);
    const list = nearby.findNearbyPlanPlaces(
        { id: 'ht-1', name: 'JI Hotel Shanghai', lat: 31.2335, lng: 121.4752 },
        SAMPLE_PLAN,
        { maxCount: 4, maxDistanceKm: 10, lang: 'vi' }
    );
    assert.ok(list.length >= 2);
    assert.ok(list.every(item => item.id !== 'ht-1'));
    assert.ok(list.every(item => item.id !== 'pl-far'));
    assert.equal(list[0].id, 'pl-food-1');
});

test('place-detail.helper builds synchronized view models across Hotel, Place, and Timeline Block (0 VND delta)', async () => {
    const detail = await loadSrcModule('src/features/itinerary/domain/place-detail.helper.ts');
    const drawer = await loadSrcModule('src/common/ui/trip-place-detail-drawer.renderer.ts');
    const hotelSidebar = await loadSrcModule('src/features/hotel/ui/hotel-sidebar.renderer.ts');
    const surfaceSidebar = await loadSrcModule('src/features/itinerary/ui/renderers/surface-sidebar.renderer.ts');
    const mapRenderer = await loadSrcModule('src/features/map/ui/trip-map.renderer.ts');

    assert.equal(detail.buildPlaceDetailViewModel(null, SAMPLE_PLAN, SAMPLE_ROUTES, 'group', 'vi'), null);
    assert.equal(detail.buildPlaceDetailViewModel({ kind: 'hotel', id: 'missing', surface: 'hotels' }, SAMPLE_PLAN, SAMPLE_ROUTES, 'group', 'vi'), null);

    const hotelVm = detail.buildPlaceDetailViewModel({ kind: 'hotel', id: 'ht-1', surface: 'hotels' }, SAMPLE_PLAN, SAMPLE_ROUTES, 'perPerson', 'vi');
    assert.equal(hotelVm.ratingScale, '10');
    assert.equal(hotelVm.ratingScore, '9.2');
    assert.ok(hotelVm.pricePrimary.includes('1.000.000'));
    assert.equal(hotelVm.externalLinks.length, 2);
    const hotelDrawerHtml = drawer.renderPlaceDetailDrawerMarkup(hotelVm);
    assert.ok(hotelDrawerHtml.includes('id="tp-place-detail-drawer"'));
    assert.ok(hotelDrawerHtml.includes('data-hide-thumbs="1"'));
    assert.ok(!hotelDrawerHtml.includes('data-mg-thumbs="1"'));
    assert.ok(hotelDrawerHtml.includes('data-drawer-view-map="ht-1"'));

    // Adaptive Bento gallery counts: 1, 2, 3, 4 (is-span-wide), 5, and 7 (+2 badge)
    const mkImgs = n => Array.from({ length: n }, (_, i) => `https://upload.wikimedia.org/p${i}.jpg`);
    assert.ok(drawer.renderPlaceDetailDrawerMarkup({ ...hotelVm, images: mkImgs(1) }).includes('is-count-1'));
    assert.ok(drawer.renderPlaceDetailDrawerMarkup({ ...hotelVm, images: mkImgs(2) }).includes('is-count-2'));
    assert.ok(drawer.renderPlaceDetailDrawerMarkup({ ...hotelVm, images: mkImgs(3) }).includes('is-count-3'));
    const b4 = drawer.renderPlaceDetailDrawerMarkup({ ...hotelVm, images: mkImgs(4) });
    assert.ok(b4.includes('is-count-4') && b4.includes('is-span-wide'));
    const b7 = drawer.renderPlaceDetailDrawerMarkup({ ...hotelVm, images: mkImgs(7), lang: 'en' });
    assert.ok(b7.includes('is-count-5') && b7.includes('+2 photos'));
    const b7Vi = drawer.renderPlaceDetailDrawerMarkup({ ...hotelVm, images: mkImgs(7), lang: 'vi' });
    assert.ok(b7Vi.includes('+2 ảnh'));
    const bDup = drawer.renderPlaceDetailDrawerMarkup({ ...hotelVm, images: ['https://upload.wikimedia.org/wiki/640px-same.jpg?w=640', 'https://upload.wikimedia.org/wiki/320px-same.jpg?w=320'] });
    assert.ok(bDup.includes('is-single is-count-1'));
    const b0 = drawer.renderPlaceDetailDrawerMarkup({ ...hotelVm, images: undefined });
    assert.ok(b0.includes('is-count-1'));

    const placeVm = detail.buildPlaceDetailViewModel({ kind: 'place', id: 'pl-food-1', surface: 'food' }, SAMPLE_PLAN, SAMPLE_ROUTES, 'group', 'en');
    assert.equal(placeVm.ratingScale, '5');
    assert.ok(placeVm.pricePrimary.includes('300.000'));
    assert.equal(placeVm.primaryCta.attrName, 'data-place-pick');
    assert.ok(drawer.renderPlaceDetailDrawerMarkup(placeVm).includes('tp-drawer-review-item'));

    const tlHotelVm = detail.buildPlaceDetailViewModel({ kind: 'timeline-block', dayNum: 1, blockIdx: 0, surface: 'days' }, SAMPLE_PLAN, SAMPLE_ROUTES, 'group', 'vi');
    assert.ok(tlHotelVm.priceInclusionBadge.includes('phòng'));
    const tlAirportVm = detail.buildPlaceDetailViewModel({ kind: 'timeline-block', dayNum: 1, blockIdx: 1, surface: 'days' }, SAMPLE_PLAN, SAMPLE_ROUTES, 'group', 'vi');
    assert.ok(tlAirportVm.priceInclusionBadge.includes('vé'));
    const tlFoodVm = detail.buildPlaceDetailViewModel({ kind: 'timeline-block', dayNum: 1, blockIdx: 2, surface: 'days' }, SAMPLE_PLAN, SAMPLE_ROUTES, 'group', 'vi');
    assert.ok(tlFoodVm.pricePrimary.includes('300.000'));
    assert.ok(tlFoodVm.priceSecondary.includes('45.000'));
    const tlFreeVm = detail.buildPlaceDetailViewModel({ kind: 'timeline-block', dayNum: 1, blockIdx: 3, surface: 'days' }, SAMPLE_PLAN, SAMPLE_ROUTES, 'group', 'en');
    assert.ok(tlFreeVm.pricePrimary.includes('Free') || tlFreeVm.pricePrimary.includes('Miễn phí'));
    assert.equal(detail.buildPlaceDetailViewModel({ kind: 'timeline-block', dayNum: 9, blockIdx: 0, surface: 'days' }, SAMPLE_PLAN, SAMPLE_ROUTES, 'group', 'vi'), null);
    assert.equal(drawer.renderPlaceDetailDrawerMarkup(null), '');

    assert.ok(hotelSidebar.renderHotelListSidebar({ destination: 'Shanghai', allHotels: SAMPLE_PLAN.hotels, visibleCount: 2, state: { star: '4', sort: 'recommended', quick: 'all' }, areaPills: [] }).includes('tp-map-preview-cta'));
    assert.ok(surfaceSidebar.renderSurfaceListSidebar({ surface: 'food', destination: 'Shanghai', countLabel: '1/1', popularItems: [], categoryItems: [], areaPills: [] }).includes('tp-list-sidebar'));
    assert.equal(mapRenderer.formatMapPricePill(0, 'en'), 'Free');
    assert.equal(mapRenderer.formatMapPricePill(0, 'vi'), 'Miễn phí');
    assert.equal(mapRenderer.formatMapPricePill(150000, 'vi'), '150k');
    assert.equal(mapRenderer.formatMapPricePill(1500000, 'vi'), '1.5tr');
    assert.equal(mapRenderer.formatMapPricePill(12000000, 'vi'), '12tr');
});
