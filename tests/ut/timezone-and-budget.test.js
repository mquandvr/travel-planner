const test = require('node:test');
const assert = require('node:assert/strict');
const esbuild = require('esbuild');
const path = require('node:path');
const vm = require('node:vm');

function loadTs(relPath) {
    const abs = path.resolve(__dirname, '../..', relPath);
    const out = esbuild.buildSync({
        entryPoints: [abs],
        bundle: true,
        platform: 'node',
        format: 'cjs',
        write: false
    });
    const code = out.outputFiles[0].text;
    const mod = { exports: {} };
    vm.runInNewContext(code, { module: mod, exports: mod.exports, require, console, Intl, Date, Math, Object, Array, Number, String, Boolean, RegExp, Map, Set });
    return mod.exports;
}

const tzHelper = loadTs('src/features/itinerary/domain/timezone-hours.helper.ts');
const budgetHelper = loadTs('src/features/itinerary/domain/budget-detail.helper.ts');
const mediaHelper = loadTs('src/features/itinerary/domain/place-media.helper.ts');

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
