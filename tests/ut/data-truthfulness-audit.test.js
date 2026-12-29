'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '..', '..');
const loadTs = rel => loadTsModule(path.join(ROOT, rel));

let loc;
let addrSvc;
let rel;
let cacheMod;
let routeHelper;
let routeOpt;
let hotelList;
let hotelPopup;
let picker;
let mapTab;
let i18n;
let demoData;
let shanghaiData;
let dtHelper;
let budgetMod;

test.before(async () => {
    dtHelper = await loadTs('src/common/formatters/datetime.helper.ts');
    budgetMod = await loadTs('src/features/itinerary/domain/budget-detail.helper.ts');
    loc = await loadTs('src/core/i18n/place-localization.helper.ts');
    addrSvc = await loadTs('src/common/place-address-service.ts');
    rel = await loadTs('src/common/ui/place-image-relevance.helper.ts');
    cacheMod = await loadTs('src/services/place-image-cache.helper.ts');
    routeHelper = await loadTs('src/features/itinerary/domain/route.helper.ts');
    routeOpt = await loadTs('src/features/itinerary/domain/route-optimizer.ts');
    hotelList = await loadTs('src/features/hotel/ui/hotel-list.renderer.ts');
    hotelPopup = await loadTs('src/features/hotel/ui/hotel-map-popup.renderer.ts');
    picker = await loadTs('src/features/itinerary/ui/renderers/place-category-picker.renderer.ts');
    mapTab = await loadTs('src/features/itinerary/ui/renderers/itinerary-map-tab.renderer.ts');
    i18n = await loadTs('src/core/i18n/index.ts');
    demoData = require(path.join(ROOT, 'server/demo-data.js'));
    shanghaiData = require(path.join(ROOT, 'server/shanghai-data.js'));
});

test.afterEach(() => {
    i18n.setLanguage('vi');
});

test('Place & address localization preserves contiguous house numbers and rejects mangled partial Hanzi', () => {
    // Contiguous house numbers never split into "3 3 9" or "1 7"
    assert.equal(loc.transliterateCjkSegment('广东路339号', 'vi'), '339 Đường Quảng Đông');
    assert.equal(loc.transliterateCjkSegment('广东路339号', 'en'), '339 Guangdong Road');
    assert.equal(loc.transliterateCjkSegment('17号南南路', 'vi'), '17 Đường Nam Nam');
    assert.equal(loc.transliterateCjkSegment('17号南南路', 'en'), '17 Nan Nan Road');
    assert.equal(loc.transliterateCjkSegment('339号广东路', 'vi'), '339 Đường Quảng Đông');
    assert.equal(loc.transliterateCjkSegment('北 京路', 'en'), 'Bei Jing Road');
    assert.equal(loc.transliterateCjkSegment('339号饕餮路', 'vi'), null);
    assert.equal(loc.transliterateCjkSegment('饕餮路339号', 'vi'), null);

    // Known Shanghai hotel & street exact mappings
    assert.equal(loc.formatLocalizedPlaceName('上海国际饭店', 'vi'), 'Khách sạn Park Hotel Thượng Hải (上海国际饭店)');
    assert.equal(loc.formatLocalizedPlaceName('上海国际饭店', 'en'), 'Park Hotel Shanghai');
    assert.equal(loc.formatLocalizedPlaceName('船长青年酒店', 'vi'), 'Khách sạn Captain Youth Hostel (船长青年酒店)');
    assert.equal(loc.formatLocalizedPlaceName('船长青年酒店', 'en'), 'Captain Youth Hostel');

    // Unmapped Hanzi stems must NEVER drop chars and emit mangled Sino-Vietnamese like "Nhà trọ Lão"
    assert.equal(loc.transliterateCjkSegment('老陕客栈', 'vi'), null);
    assert.equal(loc.transliterateCjkSegment('老陕客栈', 'en'), null);
    assert.equal(loc.formatLocalizedPlaceName('老陕客栈', 'vi', { en: 'Laoshan Inn' }), 'Laoshan Inn (老陕客栈)');
    const osmInn = loc.extractLocalizedOsmName({ name: '老陕客栈', 'name:en': 'Laoshan Inn' }, 'vi');
    assert.equal(osmInn.name, 'Laoshan Inn (老陕客栈)');

    // Canonical English copy keeps house numbers intact
    const enAddr = addrSvc.getCopyableEnglishAddress({
        name: '船长青年酒店',
        address: '广东路339号, 黄浦区, 上海市',
        destination: 'Thượng Hải'
    });
    assert.ok(enAddr.includes('Captain Youth Hostel'));
    assert.ok(enAddr.includes('339 Guangdong Road'));
    assert.equal(/\b\d\s+\d\s+\d\b/.test(enAddr), false);
});

test('Image relevance v8 blocks Cologne Zoo crab, mourning ceremonies, bookstores, and chili oil noise', () => {
    assert.ok(cacheMod.CACHE_VERSION >= 8);
    const blockedUrls = [
        'https://upload.wikimedia.org/wikipedia/commons/thumb/1/17/Zoo_K%C3%B6ln_Eriocheir_sinensis_31122014_2_bis.jpg/500px-Zoo_K%C3%B6ln_Eriocheir_sinensis_31122014_2_bis.jpg',
        'https://upload.wikimedia.org/wikipedia/commons/thumb/8/8f/2020%E5%B9%B44%E6%9C%884%E6%97%A5%E4%B8%AD%E5%9B%BD%E5%85%A8%E5%9B%BD%E6%80%A7%E5%93%80%E6%82%BC%E6%B4%BB%E5%8A%A8_%E4%B8%8A%E6%B5%B7_%EF%BC%883%EF%BC%89.jpg/500px-test.jpg',
        'https://upload.wikimedia.org/wikipedia/commons/thumb/f/f0/%E4%B8%8A%E6%B5%B7%E4%B9%A6%E5%9F%8E%E9%97%A8%E9%9D%A2.jpg/500px-test.jpg',
        'https://upload.wikimedia.org/wikipedia/commons/thumb/b/b8/Chilioil.jpg/500px-Chilioil.jpg'
    ];
    for (const u of blockedUrls) {
        assert.equal(rel.isAcceptableRealPhotoUrl(u), false, `Must reject unrelated photo: ${u}`);
    }
    assert.equal(rel.isAcceptableRealPhotoUrl('https://upload.wikimedia.org/ok.jpg', '', { caption: '上海书店活动' }), false);
    const wrongCity = rel.scoreImageRelevance(
        { url: 'https://upload.wikimedia.org/Cologne_Cathedral_View.jpg' },
        { name: 'Wang Baohe Restaurant', destination: 'Shanghai', category: 'food' }
    );
    assert.equal(wrongCity.isAccepted, false);
});

test('Server demo plan and Shanghai hotel dataset maintain unique coordinates, distinct day themes, and no cross-day repeats', () => {
    const req = {
        origin: 'TP. Hồ Chí Minh', destination: 'Thượng Hải',
        departDate: '2027-01-03', returnDate: '2027-01-07',
        days: 5, adults: 2, children: 0, hotelRooms: 1, lang: 'vi'
    };
    const shHotels = shanghaiData.buildShanghaiHotels(req, 4, 1);
    const coordSet = new Set(shHotels.map(h => `${h.lat.toFixed(4)},${h.lng.toFixed(4)}`));
    assert.equal(coordSet.size, shHotels.length, 'Every Shanghai hotel must have unique coordinates');

    const plan = demoData.buildDemoPlan(req, { citations: [] });
    assert.equal(plan.itinerary.length, 5);
    for (const day of plan.itinerary.slice(1)) {
        assert.equal(/hạ cánh|nhận phòng|arrival|check-in/i.test(day.title), false, `Day ${day.day} must not repeat arrival title`);
    }
    // Check hotel role progression across days
    assert.match(plan.itinerary[0].blocks.find(b => b.category === 'hotel').place, /^Nhận phòng · /);
    assert.match(plan.itinerary[1].blocks.find(b => b.category === 'hotel').place, /^Khởi hành từ /);
    assert.match(plan.itinerary[4].blocks.find(b => b.category === 'hotel').place, /^Trả phòng · /);
    // Zero repeated food/play stops across days
    const seenStops = new Set();
    for (const day of plan.itinerary) {
        for (const b of day.blocks) {
            if (b.category === 'food' || b.category === 'play') {
                assert.equal(seenStops.has(b.placeId), false, `Stop ${b.place} repeated across days`);
                seenStops.add(b.placeId);
            }
        }
    }
});

test('buildItineraryFromRoutes enforces hotel role labels, non-overlapping times, and opening-hours alignment (VI & EN)', () => {
    const hotel = { id: 'ht-1', name: 'Park Hotel', category: 'hotel', address: '170 W Nanjing Rd', lat: 31.234, lng: 121.47, priceVnd: 2000000, priceNote: '', highlight: '', transportHint: '', durationMin: 30, selected: true, day: 1, days: [1] };
    const cafe = { id: 'fd-1', name: 'Lunch Spot', category: 'food', address: '10 Rd', lat: 31.236, lng: 121.472, priceVnd: 150000, priceNote: '150k', openHours: '11:00 – 21:30', highlight: 'Dim sum', transportHint: '', durationMin: 90, selected: true, day: 2, days: [2] };
    const museum = { id: 'py-1', name: 'City Museum', category: 'play', address: '20 Rd', lat: 31.240, lng: 121.480, priceVnd: 100000, priceNote: '100k', openHours: '09:00 – 17:00', highlight: 'Art', transportHint: '', durationMin: 90, selected: true, day: 2, days: [2] };
    const lateBar = { id: 'fd-2', name: 'Night Bistro', category: 'food', address: '30 Rd', lat: 31.242, lng: 121.482, priceVnd: 200000, priceNote: '200k', openHours: '22:00 – 02:00', highlight: 'Night', transportHint: '', durationMin: 60, selected: true, day: 2, days: [2] };
    const airport = { id: 'ap-1', name: 'PVG Airport', category: 'airport', address: 'PVG', lat: 31.144, lng: 121.808, priceVnd: 0, priceNote: '', highlight: '', transportHint: '', durationMin: 60, selected: true, day: 3, days: [3] };

    const { routes } = routeOpt.optimizeTripRoutes([hotel, cafe, museum, lateBar, airport], 3, { 2: { returnToHotel: true } });
    const plan = {
        request: { destination: 'Thượng Hải', departDate: '2027-01-03', days: 3, adults: 2, children: 0 },
        flights: [], hotels: [], places: [hotel, cafe, museum, lateBar, airport], itinerary: [],
        dayRoutePrefs: { 2: { returnToHotel: true } }, guide: { isInternational: true }
    };

    const daysVi = routeHelper.buildItineraryFromRoutes(plan, routes, 'vi');
    assert.match(daysVi[0].blocks[0].place, /^Nhận phòng · Park Hotel$/);
    assert.equal(daysVi[0].blocks[0].durationMin, 20);
    assert.match(daysVi[1].blocks[0].place, /^Khởi hành từ Park Hotel$/);
    assert.equal(daysVi[1].blocks[0].durationMin, undefined);
    assert.match(daysVi[1].blocks[daysVi[1].blocks.length - 1].place, /^Quay về Park Hotel$/);
    assert.match(daysVi[2].blocks[0].place, /^Trả phòng · Park Hotel$/);
    assert.equal(daysVi[2].blocks[0].durationMin, 15);

    // Day 2 lunch spot (opens 11:00) must not start before 11:00 and blocks must not overlap
    const toMins = s => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
    const d2Blocks = daysVi[1].blocks;
    const lunchBlk = d2Blocks.find(b => b.placeId === 'fd-1');
    assert.ok(toMins(lunchBlk.time) >= 11 * 60, `Lunch spot should start >= 11:00, got ${lunchBlk.time}`);
    for (let i = 1; i < d2Blocks.length; i++) {
        const prevEnd = toMins(d2Blocks[i - 1].time) + (d2Blocks[i - 1].durationMin || 0);
        assert.ok(toMins(d2Blocks[i].time) >= prevEnd, `Overlap on Day 2 between ${d2Blocks[i - 1].place} and ${d2Blocks[i].place}`);
    }

    const daysEn = routeHelper.buildItineraryFromRoutes(plan, routes, 'en');
    assert.match(daysEn[0].blocks[0].place, /^Check-in · Park Hotel$/);
    assert.match(daysEn[1].blocks[0].place, /^Depart from Park Hotel$/);
    assert.match(daysEn[1].blocks[daysEn[1].blocks.length - 1].place, /^Return to Park Hotel$/);
    assert.match(daysEn[2].blocks[0].place, /^Check-out · Park Hotel$/);

    // Overnight shift (22:00-02:00) open at 23:00 and closed outside shift when dayEndMin < shift start
    const overnightCafe = { ...cafe, id: 'fd-ov', openHours: '22:00 – 02:00', day: 1, days: [1] };
    const { routes: ovRoutes } = routeOpt.optimizeTripRoutes([hotel, overnightCafe], 1, {});
    const ovDays = routeHelper.buildItineraryFromRoutes({ ...plan, request: { ...plan.request, days: 1 }, places: [hotel, overnightCafe] }, ovRoutes, 'vi');
    assert.equal(ovDays[0].blocks.length, 2);
});

test('Filter count parity across Hotels, Food/Play, Step 5 Map, and stay-aware Hotel Map Popup live URL', () => {
    const plan = {
        request: { origin: 'TP. Hồ Chí Minh', destination: 'Thượng Hải', departDate: '2027-01-03', returnDate: '2027-01-07', days: 5, adults: 2, children: 0, hotelRooms: 1 },
        flights: [],
        hotels: [
            { id: 'h1', name: 'Park Hotel', area: 'The Bund', address: '170 W Nanjing Rd', stars: '5★', rating: '9.4', estimatedNightlyVnd: 2000000, totalEstimatedVnd: 8000000, lat: 31.234, lng: 121.47, selected: true },
            { id: 'h1-dup', name: 'Park Hotel', area: 'The Bund', address: '170 W Nanjing Rd', stars: '5★', rating: '9.4', estimatedNightlyVnd: 2000000, totalEstimatedVnd: 8000000, lat: 31.234, lng: 121.47, selected: false },
            { id: 'h2', name: 'Xintiandi Inn', area: 'Xintiandi', address: '10 Taicang Rd', stars: '4★', rating: '9.1', estimatedNightlyVnd: 1400000, totalEstimatedVnd: 5600000, lat: 31.219, lng: 121.475, selected: false }
        ],
        places: [
            { id: 'f1', name: 'Bund Cafe', category: 'food', area: 'The Bund', address: '1 Bund', lat: 31.24, lng: 121.49, priceVnd: 80000, openHours: '08:00 – 22:00', selected: false, day: 1, days: [] },
            { id: 'f2', name: 'Xintiandi Diner', category: 'food', area: 'Xintiandi', address: '2 Xintiandi', lat: 31.219, lng: 121.475, priceVnd: 250000, openHours: '11:00 – 22:00', selected: false, day: 1, days: [] }
        ],
        itinerary: [], budget: { currency: 'VND', totalVnd: 0, perPersonVnd: 0, items: [] }, sources: []
    };

    // Hotels deduplicates duplicate name and scopes counts to activeArea
    const hHtml = hotelList.renderHotelsSection(plan, { star: 'all', quick: 'all', sort: 'recommended' }, {
        shouldShowHotelMap: false, activeArea: 'the-bund', platform: 'desktop'
    });
    assert.ok(hHtml.includes('1/1'), 'Area-scoped hotel count must be 1/1 after dedup');

    // Food Split-Map with activeArea scopes chip counts to the active area & omits empty rating group
    const fHtml = picker.renderPlaceCategoryPickerTab(plan, plan.places, 'food', {
        subFilter: 'all', isSplitMap: false, activeArea: 'the-bund', platform: 'desktop'
    });
    assert.ok(fHtml.includes('1/1'), 'Area-scoped food count must be 1/1');
    assert.equal(fHtml.includes('data-place-rating='), false, 'Empty 0-count rating group must be omitted');

    // When places have ratings, rating group renders with exact counts
    const ratedPlaces = [{ ...plan.places[0], rating: 4.7 }, { ...plan.places[1], rating: 4.1 }];
    const fRatedHtml = picker.renderPlaceCategoryPickerTab(plan, ratedPlaces, 'food', {
        subFilter: 'all', isSplitMap: false, platform: 'desktop'
    });
    assert.ok(fRatedHtml.includes('data-place-rating="4.5"'));

    // Step 5 Map with activeArea & Split-Map activeBounds scopes chip counts to area/bounds
    const mHtml = mapTab.renderMapPlannerTab(plan, plan.places, [], {
        activeDay: 0, activeCategory: 'all', isSplitMap: true, activeArea: 'the-bund', platform: 'desktop'
    });
    assert.match(mHtml, /data-place-cat="all"[^>]*>[\s\S]*?1<\/span>/);
    const bounds = { south: 31.23, west: 121.48, north: 31.25, east: 121.50 };
    const mBoundsHtml = mapTab.renderMapPlannerTab(plan, plan.places, [], {
        activeDay: 0, activeCategory: 'all', isSplitMap: true, activeBounds: bounds, platform: 'desktop'
    });
    assert.match(mBoundsHtml, /data-place-cat="all"[^>]*>[\s\S]*?1<\/span>/);
    const fBoundsHtml = picker.renderPlaceCategoryPickerTab(plan, plan.places, 'food', {
        subFilter: 'all', isSplitMap: true, activeBounds: bounds, platform: 'desktop'
    });
    assert.ok(fBoundsHtml.includes('1/1'));

    // Hotel Map Popup live URL preserves check-in, check-out, and guest count (plus fallback without stay)
    const popHtml = hotelPopup.renderHotelMapPopup(plan.hotels[0], {
        isOfflineMode: false, destinationCity: 'Thượng Hải', priceDivisor: 1, lang: 'vi',
        hotelStay: { checkInDate: '2027-01-03', checkOutDate: '2027-01-07', nights: 4, guests: 2 }
    });
    assert.ok(popHtml.includes('checkin=2027-01-03'));
    assert.ok(popHtml.includes('checkout=2027-01-07'));
    assert.ok(popHtml.includes('adults=2'));
    const popNoGuest = hotelPopup.renderHotelMapPopup(plan.hotels[0], {
        isOfflineMode: false, destinationCity: 'Thượng Hải', priceDivisor: 1, lang: 'en',
        hotelStay: { checkInDate: '2027-01-03', checkOutDate: '2027-01-07' }
    });
    assert.ok(popNoGuest.includes('adults=2'));
});

test('Hotel stay nights derive from returnDate - departDate and stars normalize bare digits to 4★ with 0 VND delta', () => {
    assert.equal(dtHelper.resolveStayNights({ departDate: '2027-01-03', returnDate: '2027-01-06', days: 5 }), 3);
    assert.equal(dtHelper.resolveStayNights({ days: 5 }), 4);
    assert.equal(dtHelper.resolveStayNights(null), 1);
    assert.equal(dtHelper.formatHotelStars('4'), '4★');
    assert.equal(dtHelper.formatHotelStars(5), '5★');
    assert.equal(dtHelper.formatHotelStars('4 stars'), '4★');
    assert.equal(dtHelper.formatHotelStars('★★★'), '3★');
    assert.equal(dtHelper.formatHotelStars(''), '');
    assert.equal(dtHelper.formatHotelStars('none'), '');

    const plan = {
        request: { origin: 'TP. Hồ Chí Minh', destination: 'Thượng Hải', departDate: '2027-01-03', returnDate: '2027-01-06', days: 5, adults: 2, children: 0, hotelRooms: 1 },
        flights: [], places: [], itinerary: [], sources: [],
        budget: { currency: 'VND', totalVnd: 0, perPersonVnd: 0, items: [] },
        hotels: [{ id: 'ji-1', name: 'JI Hotel (People Square)', area: 'Huangpu', address: '212 N Chongqing Rd', stars: '4', rating: '9.5', estimatedNightlyVnd: 2184000, totalEstimatedVnd: 8736000, lat: 31.23, lng: 121.47, selected: true }]
    };
    const html = hotelList.renderHotelsSection(plan, { star: 'all', quick: 'all', sort: 'recommended' }, { shouldShowHotelMap: false, platform: 'desktop' });
    assert.ok(html.includes('>4★<'), 'Bare "4" must render as "4★"');
    assert.ok(html.includes('6.552.000'), '3 nights × 2.184.000 must equal 6.552.000');
    const report = budgetMod.buildDetailedBudgetBreakdown(plan, [], 'group', 'vi');
    assert.equal(report.nights, 3);
    assert.equal(report.totalVnd, 6552000);
});
