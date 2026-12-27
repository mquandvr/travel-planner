const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

let tzHelper;
let budgetHelper;
let mediaHelper;

test.before(async () => {
    tzHelper = await loadTsModule(path.resolve(__dirname, '../..', 'src/features/itinerary/domain/timezone-hours.helper.ts'));
    budgetHelper = await loadTsModule(path.resolve(__dirname, '../..', 'src/features/itinerary/domain/budget-detail.helper.ts'));
    mediaHelper = await loadTsModule(path.resolve(__dirname, '../..', 'src/features/itinerary/domain/place-media.helper.ts'));
});

test('getDestinationTimeZone maps VN, CN, JP, KR, TH, SG cities correctly', () => {
    assert.equal(tzHelper.getDestinationTimeZone('TP.HCM'), 'Asia/Ho_Chi_Minh');
    assert.equal(tzHelper.getDestinationTimeZone('Hà Nội'), 'Asia/Ho_Chi_Minh');
    assert.equal(tzHelper.getDestinationTimeZone('Đà Nẵng'), 'Asia/Ho_Chi_Minh');
    assert.equal(tzHelper.getDestinationTimeZone('Thượng Hải'), 'Asia/Shanghai');
    assert.equal(tzHelper.getDestinationTimeZone('Beijing'), 'Asia/Shanghai');
    assert.equal(tzHelper.getDestinationTimeZone('Tokyo'), 'Asia/Tokyo');
    assert.equal(tzHelper.getDestinationTimeZone('Osaka'), 'Asia/Tokyo');
    assert.equal(tzHelper.getDestinationTimeZone('Seoul'), 'Asia/Seoul');
    assert.equal(tzHelper.getDestinationTimeZone('Bangkok'), 'Asia/Bangkok');
    assert.equal(tzHelper.getDestinationTimeZone('Singapore'), 'Asia/Singapore');
});

test('checkOpeningStatus handles normal, closing_soon, closed, 24/7, multi-shift, and overnight', () => {
    const open = tzHelper.checkOpeningStatus('08:00 - 22:00', 'Asia/Shanghai', '14:00', 'vi');
    assert.equal(open.code, 'open');
    assert.equal(open.isOpen, true);

    const closing = tzHelper.checkOpeningStatus('08:00 - 22:00', 'Asia/Shanghai', '21:30', 'vi');
    assert.equal(closing.code, 'closing_soon');
    assert.equal(closing.isOpen, true);

    const closed = tzHelper.checkOpeningStatus('17:00 - 23:30', 'Asia/Shanghai', '12:00', 'vi');
    assert.equal(closed.code, 'closed');
    assert.equal(closed.isOpen, false);
    assert.match(closed.warningBadge, /Ngoài giờ mở cửa/);
    assert.equal(closed.isLateNight, true);

    const always = tzHelper.checkOpeningStatus('24/7', 'Asia/Tokyo', '03:00', 'en');
    assert.equal(always.code, 'open_24h');
    assert.equal(always.isOpen, true);
    assert.equal(always.isLateNight, true);

    const overnightOpen = tzHelper.checkOpeningStatus('17:00 - 02:00', 'Asia/Tokyo', '01:15', 'vi');
    assert.equal(overnightOpen.code, 'closing_soon');
    assert.equal(overnightOpen.isOpen, true);
    assert.equal(overnightOpen.isLateNight, true);

    const overnightClosed = tzHelper.checkOpeningStatus('17:00 - 02:00', 'Asia/Tokyo', '10:00', 'vi');
    assert.equal(overnightClosed.code, 'closed');
    assert.equal(overnightClosed.isOpen, false);

    const multi = tzHelper.checkOpeningStatus('07:00–11:00, 17:00–22:00', 'Asia/Ho_Chi_Minh', '14:00', 'vi');
    assert.equal(multi.code, 'closed');
    assert.equal(multi.nextOpenTime, '17:00');
});

test('formatLocalClockNote formats local clock with GMT and VN difference', () => {
    const fixedUtc = new Date('2026-12-20T06:15:00Z'); // 13:15 VN, 14:15 Shanghai, 15:15 Tokyo
    const shNote = tzHelper.formatLocalClockNote('Thượng Hải', 'vi', fixedUtc);
    assert.match(shNote, /14:15/);
    assert.match(shNote, /GMT\+8/);
    assert.match(shNote, /Nhanh hơn VN 1 tiếng/);

    const tkNote = tzHelper.formatLocalClockNote('Tokyo', 'en', fixedUtc);
    assert.match(tkNote, /15:15/);
    assert.match(tkNote, /GMT\+9/);
    assert.match(tkNote, /2h ahead of VN/);
});

test('formatCompactLocalClock omits GMT+7 for VN and keeps GMT+X for other zones', () => {
    const fixedUtc = new Date('2026-12-20T06:15:00Z'); // 13:15 VN, 14:15 Shanghai, 15:15 Tokyo
    assert.equal(tzHelper.formatCompactLocalClock('Phú Quốc', 'vi', fixedUtc), '🕒 13:15');
    assert.equal(tzHelper.formatCompactLocalClock('Đà Nẵng', 'en', fixedUtc), '🕒 13:15');
    assert.equal(tzHelper.formatCompactLocalClock('Thượng Hải', 'vi', fixedUtc), '🕒 14:15 (GMT+8)');
    assert.equal(tzHelper.formatCompactLocalClock('Tokyo', 'en', fixedUtc), '🕒 15:15 (GMT+9)');
});

test('formatMapLocalClock formats compact single-line city clock with VN offset only when different', () => {
    const fixedUtc = new Date('2026-12-20T06:15:00Z'); // 13:15 VN, 14:15 Shanghai, 06:15 London
    assert.equal(tzHelper.formatMapLocalClock('Phú Quốc', 'vi', fixedUtc), '🕒 Phú Quốc · 13:15');
    assert.equal(tzHelper.formatMapLocalClock('Đà Nẵng', 'en', fixedUtc), '🕒 Đà Nẵng · 13:15');
    assert.equal(tzHelper.formatMapLocalClock('Thượng Hải', 'vi', fixedUtc), '🕒 Thượng Hải · 14:15 (+1h VN)');
    assert.equal(tzHelper.formatMapLocalClock('Tokyo', 'en', fixedUtc), '🕒 Tokyo · 15:15 (+2h VN)');
    assert.equal(tzHelper.formatMapLocalClock('London', 'en', fixedUtc), '🕒 London · 06:15 (-7h VN)');
});

test('buildDetailedBudgetBreakdown computes line items and empty fallbacks accurately', () => {
    const plan = {
        request: { adults: 2, children: 0, days: 2, hotelRooms: 1, destination: 'Đà Nẵng' },
        flights: [],
        returnFlights: [],
        hotels: [],
        places: [
            { id: 'f1', name: 'Quán Mì Quảng', category: 'food', priceVnd: 100000, selected: true, day: 1, days: [1] },
            { id: 'p1', name: 'Bà Nà Hills', category: 'play', priceVnd: 900000, selected: true, day: 1, days: [1] }
        ],
        itinerary: [{ day: 1, blocks: [] }, { day: 2, blocks: [] }],
        budget: { currency: 'VND', totalVnd: 0, perPersonVnd: 0, items: [] }
    };
    const routes = [
        { day: 1, totalDistanceKm: 12, legs: [{ estimatedCostVnd: 150000 }] }
    ];
    const report = budgetHelper.buildDetailedBudgetBreakdown(plan, routes, 'group', 'vi');
    assert.equal(report.totalVnd, 2150000);
    assert.equal(report.perPersonVnd, 1075000);
    assert.equal(report.dayTotals[1], 2150000);
    assert.match(report.sections[0].lines[0].label, /Chưa chọn phương tiện/);
    assert.match(report.sections[1].lines[0].label, /Chưa chọn khách sạn/);
    assert.equal(budgetHelper.formatCompactVnd(1600000, 'vi'), '1,6M đ');
    assert.equal(budgetHelper.formatCompactVnd(820000, 'vi'), '820K đ');

    // Cover perPerson mode, EN singular/plural, mixed flights/trains, hotel fallback math, free items, itinerary block fallback, budget fallback
    const enSinglePlan = {
        request: { adults: 1, children: 0, days: 2, hotelRooms: 1, destination: 'Da Nang' },
        flights: [{ id: 'f1', airline: 'VN', flightNumber: 'VN123', departureTime: '08:00', arrivalTime: '09:20', estimatedPriceVnd: 1200000, selected: true }],
        returnFlights: [{ id: 'rf1', airline: 'VN', flightNumber: 'VN124', departureTime: '18:00', arrivalTime: '19:20', estimatedPriceVnd: 1200000, selected: false }],
        hotels: [{ id: 'h1', name: 'Sea Hotel', estimatedNightlyVnd: 800000, totalEstimatedVnd: 0, selected: true }],
        places: [
            { id: 'f0', name: 'Free Tea', category: 'food', priceVnd: 0, selected: true, day: 1 },
            { id: 'f2', name: 'Pho', category: 'food', priceVnd: 60000, selected: true, day: 1, days: [1] }
        ],
        itinerary: [
            { day: 1, blocks: [{ category: 'play', place: 'Beach', estimatedCostVnd: 0 }, { category: 'play', place: 'Museum', estimatedCostVnd: 50000 }, { category: 'food', place: 'Ignored' }] }
        ],
        budget: { currency: 'VND', totalVnd: 0, perPersonVnd: 0, items: [{ label: 'Local transport', amountVnd: 200000 }] }
    };
    const enSingle = budgetHelper.buildDetailedBudgetBreakdown(enSinglePlan, [], 'perPerson', 'en');
    assert.equal(enSingle.guests, 1);
    assert.equal(enSingle.nights, 1);
    assert.equal(enSingle.rooms, 1);
    assert.equal(enSingle.displayedTotalVnd, enSingle.perPersonVnd);
    assert.equal(enSingle.sections[0].lines[1].isEmpty, true);
    assert.match(enSingle.sections[1].lines[0].detail, /1 night × 1 room/);
    assert.equal(enSingle.sections[4].subtotalVnd, 200000);

    // EN multi-guest/nights/rooms/legs + hotel without estimatedNightlyVnd + zero-cost route skipped + empty sections
    const enMultiPlan = {
        request: { adults: 2, children: 1, days: 4, hotelRooms: 2, destination: 'Da Nang' },
        flights: [],
        returnTrains: [{ id: 'rt1', mode: 'train', trainCode: 'SE2', airline: 'DSVN', estimatedPriceVnd: 900000, selected: true }],
        hotels: [{ id: 'h2', name: 'Resort', estimatedNightlyVnd: 0, totalEstimatedVnd: 6000000, selected: true }],
        places: [],
        itinerary: [],
        budget: { currency: 'VND', totalVnd: 0, perPersonVnd: 0, items: [] }
    };
    const enMulti = budgetHelper.buildDetailedBudgetBreakdown(enMultiPlan, [
        { day: 2, totalDistanceKm: 0, legs: [{ estimatedCostVnd: 0 }] },
        { day: 1, totalDistanceKm: 18, legs: [{ estimatedCostVnd: 100000 }, { estimatedCostVnd: 80000 }] }
    ], 'group', 'en');
    assert.match(enMulti.sections[0].lines[0].label, /No transport selected/);
    assert.match(enMulti.sections[0].lines[1].detail, /3 guests/);
    assert.match(enMulti.sections[1].lines[0].detail, /3 nights × 2 rooms/);
    assert.equal(enMulti.sections[2].lines[0].isEmpty, true);
    assert.equal(enMulti.sections[3].lines[0].isEmpty, true);
    assert.match(enMulti.sections[4].lines[0].detail, /2 legs/);

    // VI empty food/play/transport + return unselected + default arguments + missing arrays
    const bareVi = budgetHelper.buildDetailedBudgetBreakdown({
        request: {},
        returnFlights: [{ id: 'rf', selected: false }],
        itinerary: []
    });
    assert.equal(bareVi.totalVnd, 0);
    assert.equal(bareVi.sections[0].lines[1].isEmpty, true);
    assert.equal(bareVi.sections[4].lines[0].isEmpty, true);

    // Zero-price outbound/return flights/hotels, EN outbound plural + return singular, VI itinerary food fallback, missing itinerary/blocks
    const edgeEnOut = budgetHelper.buildDetailedBudgetBreakdown({
        request: { adults: 2, children: 0, days: 2 },
        flights: [{ id: 'f0', airline: 'VN', flightNumber: 'VN1', estimatedPriceVnd: 0, selected: true }],
        returnFlights: [{ id: 'rf0', airline: 'VN', flightNumber: 'VN2', estimatedPriceVnd: 0, selected: true }],
        hotels: [{ id: 'h0', name: 'Zero Hotel', estimatedNightlyVnd: 0, totalEstimatedVnd: 0, selected: true }],
        places: [],
        itinerary: [{ day: 1, blocks: [{ category: 'food', place: 'Banh Mi', estimatedCostVnd: 30000 }] }, { day: 2 }],
        budget: undefined
    }, [], 'group', 'en');
    assert.match(edgeEnOut.sections[0].lines[0].detail, /2 guests/);
    assert.equal(edgeEnOut.sections[2].subtotalVnd, 60000);

    const edgeEnSingleRet = budgetHelper.buildDetailedBudgetBreakdown({
        request: { adults: 1, children: 0, days: 2 },
        flights: [],
        returnFlights: [{ id: 'rf1', airline: 'VN', flightNumber: 'VN2', estimatedPriceVnd: 500000, selected: true }],
        hotels: [],
        places: [],
        itinerary: undefined
    }, [], 'group', 'en');
    assert.match(edgeEnSingleRet.sections[0].lines[1].detail, /1 guest/);

    const edgeViItinFood = budgetHelper.buildDetailedBudgetBreakdown({
        request: { adults: 1, children: 0, days: 2 },
        flights: [], hotels: [], places: [],
        itinerary: [{ day: 1, blocks: [{ category: 'food', place: 'Phở', estimatedCostVnd: 50000 }] }],
        budget: { items: [{ label: 'Chi phí di chuyển', amountVnd: 100000 }] }
    }, [], 'group', 'vi');
    assert.equal(edgeViItinFood.sections[2].lines[0].label, 'N1 · Phở');
    assert.equal(edgeViItinFood.sections[4].subtotalVnd, 100000);
});

test('enrichPlaceMeta omits fake cover/rating/reviews and preserves real data and map links', () => {
    const emptyMeta = mediaHelper.enrichPlaceMeta({
        id: 'osm-123',
        name: 'Phở Thìn',
        category: 'food',
        address: '13 Lò Đúc, Hà Nội',
        lat: 21.01,
        lng: 105.85
    }, 'vi');
    assert.equal(emptyMeta.coverUrl, '');
    assert.equal(emptyMeta.images.length, 0);
    assert.equal(emptyMeta.hasRating, false);
    assert.equal(emptyMeta.rating, 0);
    assert.equal(emptyMeta.reviews.length, 0);
    assert.match(emptyMeta.googleMapsUrl, /google\.com\/maps\/search/);
    assert.match(emptyMeta.tripComUrl, /trip\.com/);
    assert.match(emptyMeta.klookUrl, /klook\.com/);

    const realMeta = mediaHelper.enrichPlaceMeta({
        id: 'db-456',
        name: 'Phở Thìn',
        category: 'food',
        address: '13 Lò Đúc, Hà Nội',
        lat: 21.01,
        lng: 105.85,
        imageUrl: 'https://example.com/pho-thin.jpg',
        rating: 4.6,
        reviewCount: 320,
        reviews: [{ author: 'Khách thật', text: 'Nước dùng đậm đà' }]
    }, 'vi');
    assert.equal(realMeta.coverUrl, 'https://example.com/pho-thin.jpg');
    assert.equal(realMeta.hasRating, true);
    assert.equal(realMeta.ratingText, '4.6');
    assert.equal(realMeta.reviews.length, 1);
});
