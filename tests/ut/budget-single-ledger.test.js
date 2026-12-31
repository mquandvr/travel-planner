'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const TET_JSON_PATH = path.join(ROOT, 'data/shanghai-suzhou-hangzhou-tet-2027.trip.json');

let budgetDetailMod;
let budgetLedgerMod;
let ledgerRendererMod;
let transitMod;
let routeMod;
let biGenMod;
let biCatMod;
let i18nMod;

test.before(async () => {
    budgetDetailMod = await loadTsModule(path.join(ROOT, 'src/features/itinerary/domain/budget-detail.helper.ts'));
    budgetLedgerMod = await loadTsModule(path.join(ROOT, 'src/features/itinerary/domain/budget-ledger.helper.ts'));
    ledgerRendererMod = await loadTsModule(path.join(ROOT, 'src/features/itinerary/ui/renderers/budget-ledger.renderer.ts'));
    transitMod = await loadTsModule(path.join(ROOT, 'src/features/itinerary/domain/transit-buffer.helper.ts'));
    routeMod = await loadTsModule(path.join(ROOT, 'src/features/itinerary/domain/route.helper.ts'));
    biGenMod = await loadTsModule(path.join(ROOT, 'src/services/bilingual-dynamic.generator.ts'));
    biCatMod = await loadTsModule(path.join(ROOT, 'src/services/bilingual-catalog.service.ts'));
    i18nMod = await loadTsModule(path.join(ROOT, 'src/core/i18n/index.ts'));
});

test.afterEach(() => {
    i18nMod.setLanguage('vi');
    biCatMod.clearBilingualCatalogCache();
});

function loadTet2027Plan() {
    const raw = JSON.parse(fs.readFileSync(TET_JSON_PATH, 'utf8'));
    return structuredClone(raw.trips[0]);
}

test('Wanhe Zhizhen Hotel stays 0 VND across dynamic generator, catalog localize, breakdown & unified ledger', () => {
    const plan = loadTet2027Plan();
    const dynHotels = biGenMod.buildDynamicHotels('Thượng Hải', 'thuong-hai', [], plan, '2026-12-31T00:00:00Z');
    const wanheDyn = dynHotels.find(h => h.id === 'ht-sh-wanhe');
    assert.ok(wanheDyn);
    assert.equal(wanheDyn.estimatedNightlyVnd, 0);

    // Non-numeric or negative nightly still defaults to 1,500,000 VND
    const fallbackDyn = biGenMod.buildDynamicHotels('Đà Nẵng', 'da-nang', [], {
        ...plan,
        hotels: [{ id: 'ht-bad', name: 'Bad', estimatedNightlyVnd: -5, selected: true }]
    }, '2026-12-31T00:00:00Z');
    assert.equal(fallbackDyn.find(h => h.id === 'ht-bad').estimatedNightlyVnd, 1500000);

    const fakeCatalog = { destinationKey: 'thuong-hai', hotels: dynHotels, dining: [], attractions: [], reviews: [] };
    const localized = biCatMod.localizePlanFromCatalog(plan, 'en', fakeCatalog);
    const wanheLoc = localized.hotels.find(h => h.id === 'ht-sh-wanhe');
    assert.equal(wanheLoc.estimatedNightlyVnd, 0);
    assert.equal(wanheLoc.totalEstimatedVnd, 0);
    assert.equal(wanheLoc.stayNights, 3);
    assert.equal(wanheLoc.city, 'Thượng Hải');

    const reportVi = budgetDetailMod.buildDetailedBudgetBreakdown(localized, [], 'group', 'vi');
    const hotelSec = reportVi.sections.find(s => s.id === 'hotels');
    const wanheLine = hotelSec.lines.find(l => l.label.includes('Wanhe Zhizhen'));
    assert.equal(wanheLine.amountVnd, 0);
    assert.equal(wanheLine.isEmpty, true);
    assert.equal(wanheLine.statusBadge, 'booked');
    assert.match(wanheLine.detail, /0 đ \(Đã gồm trong Combo/);
    // Unbooked Suzhou (1N) + Hangzhou (2N) = 6,388,074 (NEVER +4,500,000!)
    assert.equal(hotelSec.subtotalVnd, 6388074);

    // When bookedCosts explicitly lists 'hotel', statusBadge becomes 'included_combo' and EN label renders
    const comboPlan = {
        ...localized,
        bookedCosts: localized.bookedCosts.map((b, i) => (i === 0 ? { ...b, coversCategories: ['flight', 'hotel'] } : b))
    };
    const reportEn = budgetDetailMod.buildDetailedBudgetBreakdown(comboPlan, [], 'group', 'en');
    const wanheEn = reportEn.sections.find(s => s.id === 'hotels').lines.find(l => l.label.includes('Wanhe Zhizhen'));
    assert.equal(wanheEn.statusBadge, 'included_combo');
    assert.match(wanheEn.detail, /Included in Combo/);

    const ledger = budgetLedgerMod.buildUnifiedBudgetLedger(plan, [], 'group', 'vi');
    assert.equal(ledger.summary.bookedVnd, 35064035);
    assert.equal(ledger.summary.grandAvgVnd, ledger.summary.bookedVnd + ledger.summary.remainingAvgVnd);
    assert.equal(ledger.groups.find(g => g.id === 'hotels').subtotalVnd, 6388074);
});

test('inter-city legs (>45km, hsr, cross-city) excluded from Local Urban Transit & PVG airport Metro prices as metro', () => {
    const pvg = { id: 'pvg', name: 'PVG T2', city: 'Shanghai', category: 'airport', lat: 31.1443, lng: 121.8083 };
    const jingan = { id: 'ja', name: "Jing'an Temple", city: 'Shanghai', category: 'play', lat: 31.2232, lng: 121.4457 };
    const suzhou = { id: 'sz', name: 'Humble Garden', city: 'Suzhou', category: 'play', lat: 31.3243, lng: 120.6295 };
    const hangzhou = { id: 'hz', name: 'West Lake', city: 'Hangzhou', category: 'play', lat: 30.2428, lng: 120.1445 };

    // PVG -> Jing'an (~42-44 km) with airport hub uses metro (35,000 VND, NOT ~640k taxi!)
    const pvgLeg = transitMod.estimateSmartRouteLeg(pvg, jingan, 42.5, 'Shanghai');
    assert.equal(pvgLeg.mode, 'metro');
    assert.equal(pvgLeg.estimatedCostVnd, 35000);
    assert.equal(transitMod.isInterCityRouteLeg(pvgLeg, pvg, jingan), false);

    // Non-hub >40km falls through to taxi; <=6km & <=18km metro bands
    assert.equal(transitMod.estimateSmartRouteLeg(jingan, { ...jingan, id: 'far' }, 42, 'Shanghai').mode, 'taxi');
    assert.equal(transitMod.estimateSmartRouteLeg(jingan, { ...jingan, id: 'm1' }, 4, 'Shanghai').estimatedCostVnd, 19000);
    assert.equal(transitMod.estimateSmartRouteLeg(jingan, { ...jingan, id: 'm2' }, 12, 'Shanghai').estimatedCostVnd, 27000);

    // Cross-city Shanghai <-> Suzhou <-> Hangzhou >= 35km -> hsr & filtered out from local transit
    const shToSz = transitMod.estimateSmartRouteLeg(jingan, suzhou, 88, 'Shanghai');
    assert.equal(shToSz.mode, 'hsr');
    assert.equal(transitMod.isInterCityRouteLeg(shToSz, jingan, suzhou), true);
    assert.equal(transitMod.isInterCityRouteLeg({ mode: 'taxi', distanceKm: 46 }, jingan, jingan), true);
    assert.equal(transitMod.isInterCityRouteLeg({ mode: 'taxi', distanceKm: 12 }, suzhou, hangzhou), true);
    assert.equal(transitMod.isInterCityRouteLeg({ mode: 'taxi', distanceKm: 0 }), false);

    const mixedRoute = {
        day: 1,
        stops: [pvg, jingan, suzhou],
        legs: [
            pvgLeg,
            shToSz,
            { fromId: 'ja', toId: 'pvg', distanceKm: 48, durationMin: 60, mode: 'taxi', estimatedCostVnd: 640000 }
        ],
        totalDistanceKm: 178.5,
        totalDurationMin: 180
    };
    const localOnly = transitMod.filterLocalRouteLegs(mixedRoute);
    assert.equal(localOnly.length, 1);
    assert.equal(localOnly[0].mode, 'metro');
    assert.deepEqual(transitMod.filterLocalRouteLegs(undefined), []);

    // isLocalUrbanTransitBlock branches: zero/food/play/explicit metro/inter-city/generic local move
    assert.equal(transitMod.isLocalUrbanTransitBlock({ category: 'station', estimatedCostVnd: 0 }), false);
    assert.equal(transitMod.isLocalUrbanTransitBlock({ category: 'food', estimatedCostVnd: 50000, transport: 'Metro' }), false);
    assert.equal(transitMod.isLocalUrbanTransitBlock({ category: 'station', estimatedCostVnd: 23000, place: 'Ga tàu cao tốc Hồng Kiều', transport: 'Metro Line 2' }), true);
    assert.equal(transitMod.isLocalUrbanTransitBlock({ category: 'station', estimatedCostVnd: 380000, place: 'Tàu cao tốc G', transport: 'HSR' }), false);
    assert.equal(transitMod.isLocalUrbanTransitBlock({ category: 'hotel', estimatedCostVnd: 25000, place: 'Di chuyển nội đô' }), true);
    assert.equal(transitMod.isLocalUrbanTransitBlock({ category: 'station', estimatedCostVnd: 500000, place: 'Hongqiao Station' }), false);
    assert.equal(transitMod.isLocalUrbanTransitBlock({ category: 'other', estimatedCostVnd: 20000 }), false);
    assert.equal(transitMod.resolveDayLocalTransit({ day: 1, blocks: [{ category: 'other', transport: 'Metro', estimatedCostVnd: 0 }] }, undefined, 2, 'perPerson').source, 'none');

    // resolveDayLocalTransit: blocks vs legs vs none, group vs perPerson, missing distanceKm
    const dayWithBlocks = {
        day: 1,
        blocks: [
            { place: 'Metro A', category: 'station', transport: 'Metro Line 2', estimatedCostVnd: 29000 },
            { place: 'Metro B', category: 'station', transport: 'Metro Line 2', estimatedCostVnd: 23000 }
        ]
    };
    const resGrp = transitMod.resolveDayLocalTransit(dayWithBlocks, mixedRoute, 2, 'group');
    assert.equal(resGrp.source, 'blocks');
    assert.equal(resGrp.rawTotalVnd, 104000);
    assert.equal(resGrp.legCount, 2);

    const resPax = transitMod.resolveDayLocalTransit(dayWithBlocks, mixedRoute, 2, 'perPerson');
    assert.equal(resPax.displayedTotalVnd, 52000);

    const resLegs = transitMod.resolveDayLocalTransit({ day: 1, blocks: [] }, { day: 1, stops: [], legs: [{ fromId: 'a', toId: 'b', mode: 'metro', distanceKm: undefined, estimatedCostVnd: undefined }] }, 2, 'perPerson');
    assert.equal(resLegs.source, 'legs');
    assert.equal(resLegs.rawTotalVnd, 0);
    assert.equal(transitMod.resolveDayLocalTransit(undefined, undefined, 2, 'group').source, 'none');

    // route.helper buildItineraryFromRoutes skips inter-city legs when computing estimatedDayCostVnd
    const miniPlan = loadTet2027Plan();
    const builtDays = routeMod.buildItineraryFromRoutes(miniPlan, [mixedRoute], 'en');
    assert.equal(builtDays.length, 1);
    assert.equal(builtDays[0].estimatedDayCostVnd, 35000);
});

test('buildUnifiedBudgetLedger & renderUnifiedBudgetLedgerCard cover all badges, toggles, EN/VI & edge states', () => {
    // formatLedgerBadgeLabel: all 6 statusBadge values in VI & EN
    const badges = ['paid', 'booked', 'pending', 'included_combo', 'free', 'estimated'];
    for (const b of badges) {
        assert.ok(budgetLedgerMod.formatLedgerBadgeLabel(b, 'vi').length > 0);
        assert.ok(budgetLedgerMod.formatLedgerBadgeLabel(b, 'en').length > 0);
    }

    const plan = loadTet2027Plan();
    // Toggle excludeUnbookedHotelsInBudget ON in both group and perPerson
    const exclPlan = { ...plan, excludeUnbookedHotelsInBudget: true };
    const ledGrp = budgetLedgerMod.buildUnifiedBudgetLedger(exclPlan, [], 'group', 'vi');
    const ledPax = budgetLedgerMod.buildUnifiedBudgetLedger(exclPlan, [], 'perPerson', 'en');
    assert.equal(ledGrp.summary.excludeHotelsActive, true);
    assert.equal(ledGrp.groups.find(g => g.id === 'hotels').subtotalVnd, 0);
    assert.equal(ledPax.summary.bookedDisplayedVnd, Math.round(35064035 / 2));
    assert.equal(ledPax.summary.grandDisplayedAvgVnd, Math.round(ledGrp.summary.grandAvgVnd / 2));

    // Uncovered flights + unbooked interCityLegs (with missing code/departTime/price) + free items + EN single/plural transit trips
    const uncoveredPlan = {
        ...plan,
        bookedCosts: [
            { id: 'bk-vnd', label: 'Visa Fee', status: 'paid', amount: 1500000, currency: 'VND' },
            { id: 'bk-cny', label: 'Deposit', status: 'booked', amount: 200, currency: 'CNY', sourceNote: 'Alipay' }
        ],
        flights: [{ id: 'f1', airline: 'MU', route: 'SGN-PVG', estimatedPriceVnd: 5000000, selected: true }],
        returnFlights: [{ id: 'f2', airline: 'MU', route: 'PVG-SGN', estimatedPriceVnd: 0, selected: false }],
        interCityLegs: [
            { id: 'ic-est', day: 2, fromCity: 'Shanghai', toCity: 'Suzhou', mode: 'hsr', estimatedPriceVnd: 400000, status: 'estimated' },
            { id: 'ic-zero', day: 3, fromCity: 'Suzhou', toCity: 'Hangzhou', mode: 'hsr', status: 'pending' }
        ],
        itinerary: [
            { day: 1, blocks: [{ place: 'Metro 1', category: 'station', transport: 'Metro Line 2', estimatedCostVnd: 20000 }] },
            { day: 2, blocks: [
                { place: 'Metro 2a', category: 'station', transport: 'Metro Line 1', estimatedCostVnd: 15000, distanceKm: 5 },
                { place: 'Metro 2b', category: 'station', transport: 'Metro Line 2', estimatedCostVnd: 15000 }
            ] }
        ]
    };
    const ledUncovEn = budgetLedgerMod.buildUnifiedBudgetLedger(uncoveredPlan, [], 'group', 'en');
    const g1 = ledUncovEn.groups.find(g => g.id === 'transport_main');
    assert.ok(g1.lines.some(l => l.label.includes('Rail: Shanghai')));
    assert.ok(g1.lines.some(l => l.label.includes('Outbound')));
    const transSec = ledUncovEn.report.sections.find(s => s.id === 'transport');
    assert.match(transSec.lines[0].detail, /1 local transit trip/);
    assert.match(transSec.lines[1].detail, /2 local transit trips/);
    assert.equal(ledUncovEn.report.daySchedules[2].blocks[0].kind, 'local_transit');
    assert.equal(ledUncovEn.report.daySchedules[2].blocks[0].transitDistanceKm, 5);
    assert.equal(ledUncovEn.report.daySchedules[2].blocks[1].transitDistanceKm, 0);

    // Default parameters & empty plan + renderUnifiedBudgetLedgerCard VI/EN full coverage
    const barePlan = { request: { adults: 1, children: 0, days: 1 }, flights: [], hotels: [], places: [], itinerary: [], budget: { currency: 'VND', totalVnd: 0, perPersonVnd: 0, items: [] } };
    const bareLed = budgetLedgerMod.buildUnifiedBudgetLedger(barePlan);
    assert.equal(bareLed.summary.bookedCount, 0);
    assert.equal(bareLed.summary.grandAvgVnd, 0);

    const htmlVi = ledgerRendererMod.renderUnifiedBudgetLedgerCard(uncoveredPlan);
    assert.ok(htmlVi.includes('tp-btn-mini-edit') && htmlVi.includes('tp-btn-mini-del') && htmlVi.includes('Miễn phí'));
    i18nMod.setLanguage('en');
    const htmlEn = ledgerRendererMod.renderUnifiedBudgetLedgerCard(exclPlan, [], 'perPerson', { isCompact: true, hasSideToggle: true, hasCollapseToggle: true });
    assert.ok(htmlEn.includes('Free') && htmlEn.includes('tp-toggle-excl-hotels') && htmlEn.includes('checked'));
});
