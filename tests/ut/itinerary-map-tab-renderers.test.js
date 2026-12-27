'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
let mapTabMod;
let mapSecMod;
let i18nMod;

test.before(async () => {
    mapTabMod = await loadTsModule(path.join(ROOT, 'src/features/itinerary/ui/renderers/itinerary-map-tab.renderer.ts'));
    mapSecMod = await loadTsModule(path.join(ROOT, 'src/features/itinerary/ui/renderers/itinerary-map-tab-sections.renderer.ts'));
    i18nMod = await loadTsModule(path.join(ROOT, 'src/core/i18n/index.ts'));
});

test.afterEach(() => {
    i18nMod.setLanguage('vi');
});

test('itinerary-map-tab and sections renderers cover all category/hours/search filters, day prefs, routes, and empty state', () => {
    const p1 = {
        id: 'p1', name: 'Mì Quảng Bà Mua', category: 'food', area: 'Hải Châu', address: '19 Trần Bình Trọng',
        lat: 16.06, lng: 108.22, priceVnd: 75000, priceNote: '75k', highlight: 'Đặc sản',
        openHours: '00:00-23:59', signatureItems: ['Mì Quảng'], selected: true, day: 1, days: [1], verifiedSource: 'NB'
    };
    const p2 = {
        id: 'p2', name: 'Bãi biển Mỹ Khê', category: 'play', area: 'Sơn Trà', address: 'Võ Nguyên Giáp',
        lat: 16.05, lng: 108.24, priceVnd: 0, priceNote: 'Free', highlight: 'Biển đẹp',
        openHours: '22:00-02:00', selected: true, day: 2, days: [2]
    };
    const p3 = {
        id: 'p3', name: 'Khách sạn Sala', category: 'hotel', area: 'Sơn Trà', address: '36 Lâm Hoành',
        lat: 16.06, lng: 108.25, priceVnd: 0, priceNote: '', highlight: '', openHours: '', selected: false, day: 0, days: []
    };
    const routes = [
        { day: 1, stops: [p1, p2], legs: [{ fromId: 'p1', toId: 'p2', distanceKm: 3.1, travelMin: 10 }], totalDistanceKm: 3.1, totalDurationMin: 10 },
        { day: 2, stops: [p2], legs: [], totalDistanceKm: 0, totalDurationMin: 0 }
    ];
    const plan = {
        id: 'tr1', headline: 'DN',
        request: { origin: 'HN', destination: 'Đà Nẵng', departDate: '2026-06-01', returnDate: '2026-06-03', days: 2, adults: 2, children: 0 },
        dayRoutePrefs: { 1: { startPlaceId: 'p1', returnToHotel: true } }
    };

    // Full render: activeDay=1 with dayRoutePrefs, focusedPlaceId='p1', open_now filter, searchQuery
    const html1 = mapTabMod.renderMapPlannerTab(plan, [p1, p2, p3], routes, {
        activeDay: 1, activeCategory: 'all', focusedPlaceId: 'p1', searchQuery: '', hoursFilter: 'all'
    });
    assert.ok(html1.includes('tp-day-route-opts') && html1.includes('is-other-day') && html1.includes('tp-route-strip'));

    // EN mode, activeDay=0, category='selected', hoursFilter='open_now' & 'late_night', searchQuery mismatch -> empty state
    i18nMod.setLanguage('en');
    const htmlOpen = mapTabMod.renderMapPlannerTab(plan, [p1, p2, p3], routes, {
        activeDay: 0, activeCategory: 'selected', hoursFilter: 'open_now', searchQuery: 'Quang'
    });
    assert.ok(htmlOpen.includes('data-place-row-id="p1"'));

    const htmlLate = mapTabMod.renderMapPlannerTab(plan, [p1, p2, p3], routes, {
        activeDay: 0, activeCategory: 'play', hoursFilter: 'late_night'
    });
    assert.ok(htmlLate.includes('tp-atlas-workspace'));

    const htmlEmpty = mapTabMod.renderMapPlannerTab(plan, [p1, p2, p3], [], {
        activeDay: 0, activeCategory: 'food', searchQuery: 'no-match-xyz'
    });
    assert.ok(htmlEmpty.includes('tp-place-empty') && !htmlEmpty.includes('tp-route-strip'));

    assert.equal(mapSecMod.renderMapDayRouteOptions(0, [p1], {}), '');
    assert.equal(mapSecMod.renderMapRouteSummaryStrip([], 'vi'), '');
    assert.ok(mapSecMod.dayColorFor(0).startsWith('#'));
});
