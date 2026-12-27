'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '..', '..');

let budgetMod;
let daysRenderer;
let routeHelper;
let i18nMod;
let keepAliveMod;

test.before(async () => {
    budgetMod = await loadTsModule(path.join(ROOT, 'src/features/itinerary/domain/budget-detail.helper.ts'));
    daysRenderer = await loadTsModule(path.join(ROOT, 'src/features/itinerary/ui/renderers/itinerary-days.renderer.ts'));
    routeHelper = await loadTsModule(path.join(ROOT, 'src/features/itinerary/domain/route.helper.ts'));
    i18nMod = await loadTsModule(path.join(ROOT, 'src/core/i18n/index.ts'));
    keepAliveMod = await loadTsModule(path.join(ROOT, 'src/features/itinerary/ui/controllers/keep-alive.helper.ts'));
});

test.afterEach(() => {
    i18nMod.setLanguage('vi');
});

function parseVndText(text) {
    const digits = String(text || '').replace(/[^\d]/g, '');
    return digits ? Number(digits) : 0;
}

function extractDayPricingFromHtml(html) {
    const pills = new Map();
    const pillRe = /data-day-filter="(\d+)"[^>]*data-day-total-vnd="(\d+)"[^>]*>[\s\S]*?<span class="tp-day-pill-sub tp-mono">([^<]*)<\/span>/g;
    let m;
    while ((m = pillRe.exec(html)) !== null) {
        pills.set(Number(m[1]), { totalVnd: Number(m[2]), subText: m[3].trim() });
    }

    const days = new Map();
    const articleRe = /<article class="tp-day-card[^"]*" data-day-num="(\d+)" data-day-total-vnd="(\d+)"[^>]*>([\s\S]*?)<\/article>/g;
    while ((m = articleRe.exec(html)) !== null) {
        const dayNum = Number(m[1]);
        const attrTotal = Number(m[2]);
        const body = m[3];
        const headerMatch = body.match(/data-day-header-vnd="(\d+)"[^>]*>([^<]+)<\/strong>/);
        const headerVnd = headerMatch ? Number(headerMatch[1]) : 0;
        const headerTextVnd = headerMatch ? parseVndText(headerMatch[2]) : 0;

        const blockAttrCosts = [];
        const blockTextCosts = [];
        const costRe = /data-block-cost-vnd="(\d+)"[^>]*>([^<]+)<\/span>/g;
        let cm;
        while ((cm = costRe.exec(body)) !== null) {
            blockAttrCosts.push(Number(cm[1]));
            blockTextCosts.push(parseVndText(cm[2]));
        }
        days.set(dayNum, {
            attrTotal,
            headerVnd,
            headerTextVnd,
            sumAttrCosts: blockAttrCosts.reduce((s, n) => s + n, 0),
            sumTextCosts: blockTextCosts.reduce((s, n) => s + n, 0),
            body
        });
    }
    return { pills, days };
}

function buildShanghaiRegressionPlan(guests = 2, hotelRooms = 1) {
    return {
        id: 'trip-sh-day-sync',
        request: {
            origin: 'TP. Hồ Chí Minh',
            destination: 'Thượng Hải',
            departDate: '2027-01-03',
            returnDate: '2027-01-05',
            days: 3,
            adults: guests,
            children: 0,
            hotelRooms
        },
        flights: [{ id: 'fl-1', airline: 'China Eastern', flightNumber: 'MU282', departureTime: '02:00', arrivalTime: '07:15', estimatedPriceVnd: 4500000 * guests, selected: true }],
        returnFlights: [{ id: 'fl-2', airline: 'Vietnam Airlines', flightNumber: 'VN523', departureTime: '15:10', arrivalTime: '18:30', estimatedPriceVnd: 4500000 * guests, selected: true }],
        hotels: [{
            id: 'ht-sh-boutique',
            name: 'Thượng Hải Boutique Old Quarter',
            estimatedNightlyVnd: 1640000,
            totalEstimatedVnd: 1640000 * 2 * hotelRooms,
            selected: true
        }],
        places: [
            { id: 'pl-air-1', name: 'Sân bay Thượng Hải (PVG)', category: 'airport', priceVnd: 0, priceNote: 'Chuyến bay', selected: true, day: 1, days: [1] },
            { id: 'pl-ht-1', name: 'Thượng Hải Boutique Old Quarter', category: 'hotel', priceVnd: 1640000, priceNote: '1.640.000 ₫', selected: true, day: 1, days: [1] },
            { id: 'pl-food-1', name: 'Nanxiang Steamed Bun', category: 'food', priceVnd: 250000, priceNote: '250.000 ₫', selected: true, day: 2, days: [2] },
            { id: 'pl-play-1', name: 'Yu Garden', category: 'play', priceVnd: 150000, priceNote: '150.000 ₫', selected: true, day: 2, days: [2] },
            { id: 'pl-play-free', name: 'The Bund', category: 'play', priceVnd: 0, priceNote: 'Miễn phí', selected: true, day: 2, days: [2] },
            { id: 'pl-rail-1', name: 'Shanghai Hongqiao Station', category: 'station', priceVnd: 0, priceNote: 'Ga tàu hỏa', selected: true, day: 2, days: [2] }
        ],
        itinerary: [
            {
                day: 1, date: '2027-01-03', title: 'Lộ trình tối ưu · Ngày 1', estimatedDayCostVnd: 999999,
                blocks: [
                    { time: '09:00', place: 'Sân bay Thượng Hải (PVG)', placeId: 'pl-air-1', category: 'airport', durationMin: 60, estimatedCostVnd: 0, costNote: 'Chuyến bay' },
                    { time: '10:30', place: 'Thượng Hải Boutique Old Quarter', placeId: 'pl-ht-1', category: 'hotel', durationMin: 30, estimatedCostVnd: 1640000, costNote: '1.640.000 ₫' }
                ]
            },
            {
                day: 2, date: '2027-01-04', title: 'Lộ trình tối ưu · Ngày 2', estimatedDayCostVnd: 1,
                blocks: [
                    { time: '09:00', place: 'The Bund', placeId: 'pl-play-free', category: 'play', durationMin: 60, estimatedCostVnd: 0, costNote: 'Miễn phí' },
                    { time: '11:30', place: 'Nanxiang Steamed Bun', placeId: 'pl-food-1', category: 'food', durationMin: 60, estimatedCostVnd: 250000, costNote: '250.000 ₫' },
                    { time: '14:00', place: 'Yu Garden', category: 'play', durationMin: 90, estimatedCostVnd: 150000, costNote: '150.000 ₫' },
                    { time: '18:00', place: 'Shanghai Hongqiao Station', placeId: 'pl-rail-1', category: 'station', durationMin: 30, estimatedCostVnd: 500000, costNote: '500.000 ₫' }
                ]
            },
            {
                day: 3, date: '2027-01-05', title: 'Lộ trình tối ưu · Ngày 3',
                blocks: []
            }
        ],
        budget: { currency: 'VND', totalVnd: 0, perPersonVnd: 0, items: [] },
        sources: []
    };
}

test('Day block costs strictly equal Day Header and Day Pill totals (0 VND delta) across group/perPerson, VI/EN, and guests=2/3', () => {
    const routes = [
        { day: 1, totalDistanceKm: 6.2, legs: [{ fromId: 'pl-air-1', toId: 'pl-ht-1', distanceKm: 6.2, durationMin: 20, mode: 'taxi', estimatedCostVnd: 105000 }] },
        {
            day: 2, totalDistanceKm: 9.5, legs: [
                { fromId: 'pl-play-free', toId: 'pl-food-1', distanceKm: 3.1, durationMin: 12, mode: 'bike', estimatedCostVnd: 100000 },
                { fromId: 'pl-food-1', toId: 'pl-play-1', distanceKm: 0.4, durationMin: 5, mode: 'walk', estimatedCostVnd: 0 },
                { fromId: 'pl-play-1', toId: 'pl-rail-1', distanceKm: 6.0, durationMin: 18, mode: 'taxi', estimatedCostVnd: 100000 }
            ]
        },
        { day: 3, totalDistanceKm: 7.0, legs: [{ fromId: 'pl-ht-1', toId: 'pl-air-1', distanceKm: 7.0, durationMin: 22, mode: 'taxi', estimatedCostVnd: 105000 }] }
    ];

    for (const guests of [2, 3]) {
        for (const lang of ['vi', 'en']) {
            i18nMod.setLanguage(lang);
            for (const priceMode of ['group', 'perPerson']) {
                const plan = buildShanghaiRegressionPlan(guests, guests === 3 ? 2 : 1);
                const report = budgetMod.buildDetailedBudgetBreakdown(plan, routes, priceMode, lang);
                const html = daysRenderer.renderDaysTab(plan, 0, null, { routes, priceMode });
                const parsed = extractDayPricingFromHtml(html);

                // Hotel nightly rate & train ticket price must NEVER leak onto daily blocks
                assert.equal(html.includes('1.640.000'), false, `Nightly hotel rate leaked in ${lang}/${priceMode}`);
                assert.match(parsed.days.get(1).body, /data-cost-kind="included-hotel"/);
                assert.match(parsed.days.get(1).body, /data-cost-kind="included-transport"/);
                assert.match(parsed.days.get(2).body, /data-cost-kind="included-transport"/);
                assert.match(parsed.days.get(2).body, /data-cost-kind="free"/);
                assert.match(parsed.days.get(3).body, /is-transit-summary/);

                for (const dayNum of [1, 2, 3]) {
                    const dayInfo = parsed.days.get(dayNum);
                    const pillInfo = parsed.pills.get(dayNum);
                    assert.ok(dayInfo && pillInfo, `Missing day ${dayNum}`);

                    assert.equal(dayInfo.sumAttrCosts, dayInfo.headerVnd, `Day ${dayNum} (${lang}/${priceMode}/g=${guests}): attr sum !== header`);
                    assert.equal(dayInfo.sumTextCosts, dayInfo.headerTextVnd, `Day ${dayNum} (${lang}/${priceMode}/g=${guests}): text sum !== header text`);
                    assert.equal(dayInfo.headerVnd, pillInfo.totalVnd, `Day ${dayNum} (${lang}/${priceMode}/g=${guests}): header !== pill total`);
                    assert.equal(dayInfo.headerVnd, report.dayTotals[dayNum], `Day ${dayNum} (${lang}/${priceMode}/g=${guests}): header !== report.dayTotals`);
                    assert.equal(pillInfo.subText, budgetMod.formatCompactVnd(dayInfo.headerVnd, lang));
                }

                // Exact expected numbers on Day 1
                const expectedDay1 = priceMode === 'group' ? 105000 : Math.round(105000 / guests);
                assert.equal(parsed.days.get(1).headerVnd, expectedDay1);
            }
        }
    }
});

test('day-budget.helper and route.helper cover deduplication, fallback legs, unlinked categories, and buildItineraryFromRoutes', () => {
    const plan = {
        request: { adults: 2, children: 0, days: 2, hotelRooms: 2, destination: 'Đà Nẵng', departDate: '2026-08-01' },
        flights: [{ id: 'f1', airline: 'VN', flightNumber: 'VN1', estimatedPriceVnd: 2000000, selected: true }],
        hotels: [{ id: 'h1', name: 'Sea Hotel', estimatedNightlyVnd: 1000000, totalEstimatedVnd: 2000000, selected: true }],
        places: [
            { id: 'p-food', name: 'Phở', category: 'food', priceVnd: 80000, selected: true, day: 1 },
            { id: 'p-hotel', name: 'Sea Hotel', category: 'hotel', priceVnd: 1000000, priceNote: '1.000.000 ₫', selected: true, day: 1, days: [1] }
        ],
        itinerary: [
            {
                day: 1, date: '2026-08-01', title: 'Ngày 1',
                blocks: [
                    { time: '09:00', place: 'Phở', placeId: 'p-food', category: 'food', estimatedCostVnd: 80000 },
                    { time: '10:00', place: 'Phở', placeId: 'p-food', category: 'food', estimatedCostVnd: 80000 },
                    { time: '12:00', place: 'Unselected Cafe', category: 'food', estimatedCostVnd: 50000 },
                    { time: '14:00', place: 'Unknown Stop' }
                ]
            },
            {
                day: 2, date: '2026-08-02', title: 'Ngày 2',
                blocks: [{ time: '09:00', place: 'Solo Stop', category: 'play', estimatedCostVnd: 40000 }]
            }
        ],
        budget: { currency: 'VND', totalVnd: 0, perPersonVnd: 0, items: [] },
        sources: []
    };

    const routes = [
        {
            day: 1, totalDistanceKm: 10, legs: [
                { fromId: 'x', toId: 'missing-1', distanceKm: 3, durationMin: 10, mode: 'bike', estimatedCostVnd: 25000 },
                { fromId: 'y', toId: 'missing-2', distanceKm: 3, durationMin: 10, mode: 'bike', estimatedCostVnd: 25000 },
                { fromId: 'z', toId: 'missing-3', distanceKm: 3, durationMin: 10, mode: 'bike', estimatedCostVnd: 25000 },
                { fromId: 'w', toId: '', distanceKm: 3, durationMin: 10, mode: 'bike', estimatedCostVnd: 25000 }
            ]
        },
        {
            day: 2, totalDistanceKm: 5, legs: [
                { fromId: 'p-hotel', toId: 'solo-missing', distanceKm: 5, durationMin: 15, mode: 'taxi', estimatedCostVnd: 60000 }
            ]
        }
    ];

    const report = budgetMod.buildDetailedBudgetBreakdown(plan, routes, 'group', 'vi');
    // Duplicate Phở counted once (80k * 2 = 160k); Unselected Cafe = 0; 4 legs * 25k = 100k => 260k
    assert.equal(report.daySchedules[1].blocks[0].stopCostVnd, 160000);
    assert.equal(report.daySchedules[1].blocks[1].stopCostVnd, 0);
    assert.equal(report.daySchedules[1].blocks[2].stopCostVnd, 0);
    assert.equal(report.daySchedules[1].blocks[3].kind, 'free');
    assert.equal(report.daySchedules[1].dayTotalVnd, 260000);
    assert.equal(report.dayTotals[1], 260000);
    // Day 2 single block absorbs fallback leg (60k) + play fallback (40k * 2 = 80k) = 140k
    assert.equal(report.daySchedules[2].dayTotalVnd, 140000);
    assert.equal(report.dayTotals[2], 140000);

    // Also test buildDayScheduleCosts with missing places/itinerary/blocks defensively
    const emptySched = budgetMod.buildDayScheduleCosts({ request: {} }, [], 1, 1, 'group');
    assert.deepEqual(emptySched, {});
    const noBlockSched = budgetMod.buildDayScheduleCosts({ request: {}, itinerary: [{ day: 1 }] }, [], 1, 1, 'group');
    assert.equal(noBlockSched[1].dayTotalVnd, 0);

    // Verify route.helper buildItineraryFromRoutes zeroes hotel/airport/station costs and scales estimatedDayCostVnd by guests
    const builtVi = routeHelper.buildItineraryFromRoutes(plan, [{
        day: 1, totalDistanceKm: 6, totalDurationMin: 20,
        stops: [
            { id: 'a1', name: 'Sân bay DAD', category: 'airport', address: 'DAD', lat: 16.05, lng: 108.2, priceVnd: 900000, priceNote: 'Chuyến bay', highlight: '', transportHint: '', selected: true, day: 1 },
            { id: 'h1', name: 'Sea Hotel', category: 'hotel', address: 'Beach', lat: 16.06, lng: 108.24, priceVnd: 1000000, priceNote: '1.000.000 ₫', highlight: '', transportHint: '', selected: true, day: 1 },
            { id: 'f1', name: 'Phở', category: 'food', address: 'Center', lat: 16.07, lng: 108.22, priceVnd: 80000, priceNote: '80.000 ₫', highlight: '', transportHint: '', selected: true, day: 1 },
            { id: 'h1', name: 'Sea Hotel', category: 'hotel', address: 'Beach', lat: 16.06, lng: 108.24, priceVnd: 1000000, priceNote: '1.000.000 ₫', highlight: '', transportHint: '', selected: true, day: 1 }
        ],
        legs: [{ fromId: 'a1', toId: 'h1', distanceKm: 6, durationMin: 20, mode: 'taxi', estimatedCostVnd: 105000 }]
    }], 'vi');
    assert.equal(builtVi[0].blocks[0].estimatedCostVnd, 0);
    assert.equal(builtVi[0].blocks[0].costNote, 'Đã tính trong vé chặng');
    assert.equal(builtVi[0].blocks[1].estimatedCostVnd, 0);
    assert.equal(builtVi[0].blocks[1].costNote, 'Đã tính trong tiền phòng');
    assert.equal(builtVi[0].blocks[3].costNote, 'Về khách sạn');
    assert.equal(builtVi[0].estimatedDayCostVnd, 80000 * 2 + 105000);

    const builtEn = routeHelper.buildItineraryFromRoutes(plan, [{
        day: 1, totalDistanceKm: 0, totalDurationMin: 0,
        stops: [
            { id: 's1', name: 'Station', category: 'station', address: 'St', lat: 16.05, lng: 108.2, priceVnd: 500000, priceNote: 'Rail', highlight: '', transportHint: '', selected: true, day: 1 },
            { id: 'h1', name: 'Sea Hotel', category: 'hotel', address: 'Beach', lat: 16.06, lng: 108.24, priceVnd: 1000000, priceNote: '1.000.000 ₫', highlight: '', transportHint: '', selected: true, day: 1 }
        ],
        legs: []
    }], 'en');
    assert.equal(builtEn[0].blocks[0].costNote, 'Included in ticket');
    assert.equal(builtEn[0].blocks[1].costNote, 'Included in hotel');

    // Verify syncShellChrome updates budget-amount strictly from buildDetailedBudgetBreakdown in group & perPerson
    const attrs = new Map();
    const tabsEl = { getAttribute: k => attrs.get(k) ?? null, setAttribute: (k, v) => attrs.set(k, String(v)) };
    const viewStub = {
        _plan: plan, _routes: routes, _viewMode: 'timeline', _priceMode: 'group',
        _isEditingTripBar: false, _isBudgetDialogOpen: false, _isBudgetRailCollapsed: false,
        _tlBudgetSide: 'right', _isMobileMapMode: false, _shouldShowHotelMap: false,
        getPlaces: () => plan.places,
        querySelector: sel => (sel === 'trip-plan-tabs' ? tabsEl : null)
    };
    keepAliveMod.syncShellChrome(viewStub, 'days');
    const expectedGroupTotal = budgetMod.buildDetailedBudgetBreakdown(plan, routes, 'group', 'vi').displayedTotalVnd;
    assert.equal(parseVndText(attrs.get('budget-amount')), expectedGroupTotal);

    viewStub._priceMode = 'perPerson';
    keepAliveMod.syncShellChrome(viewStub, 'days');
    const expectedPerPersonTotal = budgetMod.buildDetailedBudgetBreakdown(plan, routes, 'perPerson', 'vi').displayedTotalVnd;
    assert.equal(parseVndText(attrs.get('budget-amount')), expectedPerPersonTotal);
    assert.equal(expectedPerPersonTotal, Math.round(expectedGroupTotal / 2));
});
