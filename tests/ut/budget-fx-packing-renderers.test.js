'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');

let fxMod;
let budgetDetailMod;
let ledgerRendererMod;
let packingRendererMod;
let sectionsRendererMod;
let daysRendererMod;
let i18nMod;

test.before(async () => {
    fxMod = await loadTsModule(path.join(ROOT, 'src/features/itinerary/domain/budget-fx.helper.ts'));
    budgetDetailMod = await loadTsModule(path.join(ROOT, 'src/features/itinerary/domain/budget-detail.helper.ts'));
    ledgerRendererMod = await loadTsModule(path.join(ROOT, 'src/features/itinerary/ui/renderers/budget-ledger.renderer.ts'));
    packingRendererMod = await loadTsModule(path.join(ROOT, 'src/features/itinerary/ui/renderers/packing-guide.renderer.ts'));
    sectionsRendererMod = await loadTsModule(path.join(ROOT, 'src/features/itinerary/ui/renderers/itinerary-sections.renderer.ts'));
    daysRendererMod = await loadTsModule(path.join(ROOT, 'src/features/itinerary/ui/renderers/itinerary-days.renderer.ts'));
    i18nMod = await loadTsModule(path.join(ROOT, 'src/core/i18n/index.ts'));
});

test.afterEach(() => {
    i18nMod.setLanguage('vi');
});

function makeMultiCityBudgetPlan(overrides = {}) {
    return {
        id: 'trip-fx-1',
        mode: 'demo',
        createdAt: '2026-12-31T00:00:00Z',
        request: {
            origin: 'TP. Hồ Chí Minh',
            destination: 'Thượng Hải',
            sideCities: ['SZV', 'HGH'],
            departDate: '2027-02-07',
            returnDate: '2027-02-13',
            days: 7,
            adults: 2,
            children: 0,
            hotelRooms: 1,
            flightCabin: 'Economy',
            flightTime: 'any',
            directOnly: true,
            flightNotes: '',
            hotelStars: '4★',
            hotelArea: '',
            hotelAmenities: '',
            hotelBudget: '',
            tripStyle: 'balanced',
            extraNotes: '',
            lang: 'vi',
            ...(overrides.request || {})
        },
        headline: 'Shanghai Multi-City',
        summary: 'Summary',
        flights: overrides.flights ?? [{ id: 'fl-1', airline: 'China Eastern', route: 'SGN->PVG', departureTime: '02:00', arrivalTime: '07:15', duration: '4h', stops: 'Direct', cabin: 'Economy', estimatedPriceVnd: 16000000, badge: '', reason: '', bookingUrl: '', selected: true }],
        returnFlights: overrides.returnFlights ?? [{ id: 'fl-2', airline: 'China Eastern', route: 'PVG->SGN', departureTime: '19:00', arrivalTime: '22:30', duration: '4h', stops: 'Direct', cabin: 'Economy', estimatedPriceVnd: 16000000, badge: '', reason: '', bookingUrl: '', selected: true }],
        trains: [],
        returnTrains: [],
        interCityLegs: 'interCityLegs' in overrides ? overrides.interCityLegs : [
            { id: 'ic-1', day: 1, fromCity: 'Shanghai', toCity: 'Suzhou', mode: 'hsr', durationMin: 26, departureHub: 'Hongqiao', arrivalHub: 'Suzhou', securityBufferMin: 60, estimatedPriceVnd: 380000, status: 'estimated' },
            { id: 'ic-2', day: 2, fromCity: 'Suzhou', toCity: 'Hangzhou', mode: 'hsr', durationMin: 90, departureHub: 'Suzhou', arrivalHub: 'Hangzhou East', securityBufferMin: 60, estimatedPriceVnd: 910000, status: 'booked' }
        ],
        hotels: overrides.hotels ?? [
            { id: 'ht-sz-1', name: 'Suzhou Pingjiang Lodge', city: 'Suzhou', stayNights: 1, stars: '4★', area: 'Gusu', rating: '9.4', estimatedNightlyVnd: 1850000, totalEstimatedVnd: 1850000, highlights: [], badge: '', reason: '', bookingUrl: '', selected: true },
            { id: 'ht-hz-1', name: 'JI Hotel Hangzhou', city: 'Hangzhou', stayNights: 2, stars: '4★', area: 'West Lake', rating: '9.5', estimatedNightlyVnd: 2150000, totalEstimatedVnd: 4300000, highlights: [], badge: '', reason: '', bookingUrl: '', selected: true },
            { id: 'ht-sh-1', name: 'JI Hotel People Sq', city: 'Shanghai', stayNights: 3, stars: '4★', area: 'Huangpu', rating: '9.5', estimatedNightlyVnd: 2200000, totalEstimatedVnd: 6600000, highlights: [], badge: '', reason: '', bookingUrl: '', selected: true }
        ],
        places: overrides.places ?? [
            { id: 'sh-fd-23', name: 'Lai Lai Xiao Long', localName: '莱莱小笼', city: 'Shanghai', category: 'food', address: '506 Tianjin Rd', area: 'Huangpu', lat: 31.23, lng: 121.47, priceVnd: 250000, priceCny: 65, priceNote: '~65 CNY', highlight: 'Soup dumplings', transportHint: 'Metro', durationMin: 60, recommendedPeriod: 'lunch', selected: true, day: 6 },
            { id: 'sz-py-1', name: 'Humble Administrator Garden', localName: '拙政园', city: 'Suzhou', category: 'play', address: '178 Dongbei St', area: 'Gusu', lat: 31.32, lng: 120.62, priceVnd: 271000, priceCny: 70, priceNote: '~70 CNY', highlight: 'Garden', transportHint: 'Walk', durationMin: 120, recommendedPeriod: 'afternoon', selected: true, day: 1 }
        ],
        itinerary: overrides.itinerary ?? [
            {
                day: 1, date: '2027-02-07', title: 'Day 1', city: 'Thượng Hải → Tô Châu', lunarLabel: 'Mùng 2 Tết',
                blocks: [
                    { period: 'Afternoon', time: '14:30', place: 'Humble Administrator Garden', localName: '拙政园', city: 'Suzhou', placeId: 'sz-py-1', category: 'play', detail: 'Garden', tip: '', estimatedCostVnd: 271000 }
                ]
            }
        ],
        budget: { currency: 'VND', totalVnd: 0, perPersonVnd: 0, items: [] },
        exchangeRates: 'exchangeRates' in overrides ? overrides.exchangeRates : { base: 'VND', rates: { CNY: 3871.56, USD: 25971 } },
        bookedCosts: 'bookedCosts' in overrides ? overrides.bookedCosts : [
            { id: 'bk-1', label: 'Combo Air + Visa', status: 'booked', amount: 32000000, currency: 'VND', coversCategories: ['flight'], ticketNote: 'Ref VN2027' },
            { id: 'bk-2', label: 'Travel Insurance', status: 'paid', amount: 29.88, currency: 'USD' },
            { id: 'bk-3', label: 'HSR Tickets (3 legs)', status: 'pending', amount: 400, currency: 'CNY' }
        ],
        excludeUnbookedHotelsInBudget: overrides.excludeUnbookedHotelsInBudget ?? false,
        checklist: overrides.checklist ?? [],
        packingList: overrides.packingList ?? [],
        sources: [],
        guide: { isInternational: true },
        weather: 'weather' in overrides ? overrides.weather : {
            updatedAt: '2026-12-31T00:00:00Z',
            mode: 'seasonal',
            origin: { city: 'SGN', currentTempC: 30, currentCondition: 'Sunny', currentIcon: 'sunny', historicalNote: '', avgMinC: 25, avgMaxC: 33, rainyDaysHint: '', days: [] },
            destination: {
                city: 'Shanghai', currentTempC: 5, currentCondition: 'Cold', currentIcon: 'cloudy', historicalNote: '', avgMinC: 1, avgMaxC: 10, rainyDaysHint: '',
                days: [{ date: '2027-02-07', minC: 1, maxC: 9, rainProb: 45, condition: 'Cloudy', icon: 'cloudy', source: 'seasonal' }]
            }
        },
        notebookSummary: ''
    };
}

test('budget-detail.helper computes exact multi-city hotel stayNights (1+2+3=6) with 0 VND delta', () => {
    const plan = makeMultiCityBudgetPlan();
    const reportVi = budgetDetailMod.buildDetailedBudgetBreakdown(plan, [], 'group', 'vi');
    const hotelSec = reportVi.sections.find(s => s.id === 'hotels');
    // 1*1.85M + 2*2.15M + 3*2.20M = 12,750,000 VND (NOT 6 * sum!)
    assert.equal(hotelSec.subtotalVnd, 12750000);
    assert.equal(hotelSec.lines.length, 3);
    assert.ok(hotelSec.lines[0].label.includes('(Suzhou)'));
    assert.ok(hotelSec.lines[0].detail.includes('1 đêm'));
    assert.ok(hotelSec.lines[1].detail.includes('2 đêm'));
    assert.ok(hotelSec.lines[2].detail.includes('3 đêm'));

    const reportEn = budgetDetailMod.buildDetailedBudgetBreakdown(plan, [], 'group', 'en');
    const hotelSecEn = reportEn.sections.find(s => s.id === 'hotels');
    assert.ok(hotelSecEn.lines[0].detail.includes('1 night'));
    assert.ok(hotelSecEn.lines[1].detail.includes('2 nights'));

    // Exact 0 VND delta between section subtotals and totalVnd
    const secSum = reportVi.sections.reduce((acc, s) => acc + s.subtotalVnd, 0);
    assert.equal(secSum - reportVi.totalVnd, 0);
});

test('budget-fx.helper resolves FX rates, converts VND/USD/CNY, computes Part A/B & hotel exclusion toggle', () => {
    const plan = makeMultiCityBudgetPlan();
    const rates = fxMod.resolveTripExchangeRates(plan);
    assert.equal(rates.rates.CNY, 3871.56);
    assert.equal(rates.rates.USD, 25971);

    const fallbackRates = fxMod.resolveTripExchangeRates({ ...plan, exchangeRates: { base: 'VND', rates: { CNY: -1, USD: NaN } } });
    assert.equal(fallbackRates.rates.CNY, fxMod.DEFAULT_EXCHANGE_RATES.rates.CNY);
    assert.equal(fallbackRates.rates.USD, fxMod.DEFAULT_EXCHANGE_RATES.rates.USD);

    assert.equal(fxMod.convertCurrencyToVnd(32000000, 'VND', rates), 32000000);
    assert.equal(fxMod.convertCurrencyToVnd(29.88, 'USD', rates), Math.round(29.88 * 25971));
    assert.equal(fxMod.convertCurrencyToVnd(100, 'CNY', rates), Math.round(100 * 3871.56));
    assert.equal(fxMod.convertCurrencyToVnd(100, 'EUR', rates), 100);
    assert.equal(fxMod.convertCurrencyToVnd(NaN, 'VND', rates), 0);

    assert.equal(fxMod.formatBookedStatusLabel('paid', 'vi'), 'Đã thanh toán');
    assert.equal(fxMod.formatBookedStatusLabel('pending', 'vi'), 'Chờ xuất vé');
    assert.equal(fxMod.formatBookedStatusLabel('booked', 'vi'), 'Đã đặt');
    assert.equal(fxMod.formatBookedStatusLabel('paid', 'en'), 'Paid');
    assert.equal(fxMod.formatBookedStatusLabel('pending', 'en'), 'Requested');
    assert.equal(fxMod.formatBookedStatusLabel('booked', 'en'), 'Booked');

    // Full benchmark split summary (group mode)
    const report = budgetDetailMod.buildDetailedBudgetBreakdown(plan, [], 'group', 'vi');
    const split = fxMod.buildSplitBudgetSummary(plan, report, 'vi');
    const expectedPartA = 32000000 + Math.round(29.88 * 25971) + Math.round(400 * 3871.56);
    assert.equal(split.partA.totalVnd, expectedPartA);
    // Flights covered by Part A -> omitted from Part B; unbooked interCityLeg ic-1 (380k) added
    assert.equal(split.partB.lines.some(l => l.id === 'flights'), false);
    assert.ok(split.partB.lines.some(l => l.id === 'intercity_hsr' && l.avgVnd === 380000));
    assert.equal(split.grandTotal.avgVnd, split.partA.totalVnd + split.partB.avgVnd);

    // Toggle excludeUnbookedHotelsInBudget = true & perPerson report scaling + unknown section variance
    const perPersonReport = {
        ...budgetDetailMod.buildDetailedBudgetBreakdown(plan, [], 'perPerson', 'en'),
        sections: [
            ...budgetDetailMod.buildDetailedBudgetBreakdown(plan, [], 'perPerson', 'en').sections,
            { id: 'misc', title: 'Misc', subtotalVnd: 50000, lines: [] },
            { id: 'zero', title: 'Zero', subtotalVnd: 0, lines: [] }
        ]
    };
    const splitExcl = fxMod.buildSplitBudgetSummary({ ...plan, excludeUnbookedHotelsInBudget: true }, perPersonReport, 'en');
    assert.equal(splitExcl.partB.excludeHotelsActive, true);
    assert.equal(splitExcl.grandTotal.avgVnd, splitExcl.partA.totalVnd + splitExcl.partB.exclHotelsAvgVnd);
    assert.ok(splitExcl.partB.lines.some(l => l.id === 'intercity_hsr' && l.label.includes('Inter-city rail')));

    // Empty bookedCosts, no hotels, undefined exchangeRates & interCityLegs
    const emptyPlan = makeMultiCityBudgetPlan({ bookedCosts: undefined, hotels: [], exchangeRates: undefined, interCityLegs: undefined });
    const emptyRep = budgetDetailMod.buildDetailedBudgetBreakdown(emptyPlan, [], 'group', 'vi');
    const emptySplit = fxMod.buildSplitBudgetSummary(emptyPlan, emptyRep, 'vi');
    assert.equal(emptySplit.partA.totalVnd, 0);
    assert.equal(emptySplit.partB.exclHotelsAvgVnd, emptySplit.partB.avgVnd);
    const zeroLegSplit = fxMod.buildSplitBudgetSummary(makeMultiCityBudgetPlan({ interCityLegs: [{ id: 'z', status: 'estimated', estimatedPriceVnd: 0 }] }), emptyRep, 'vi');
    assert.equal(zeroLegSplit.partB.lines.some(l => l.id === 'intercity_hsr'), false);
});

test('budget-ledger, packing-guide, itinerary-sections & itinerary-days renderers cover VI/EN and edge states', () => {
    const plan = makeMultiCityBudgetPlan();

    // budget-ledger.renderer: VI with booked items & hotels, EN with excludeHotelsActive + perPerson + compact toggles, and empty booked/hotels
    const ledgerVi = ledgerRendererMod.renderUnifiedBudgetLedgerCard(plan, [], 'group', { isCompact: true, hasSideToggle: true, hasCollapseToggle: true });
    assert.ok(ledgerVi.includes('tp-fx-cny') && ledgerVi.includes('Ref VN2027') && ledgerVi.includes('tp-ledger-summary-strip') && ledgerVi.includes('btn-swap-budget-side') && ledgerVi.includes('btn-close-budget-rail'));

    i18nMod.setLanguage('en');
    const ledgerEnExcl = ledgerRendererMod.renderUnifiedBudgetLedgerCard({ ...plan, excludeUnbookedHotelsInBudget: true }, [], 'perPerson');
    assert.ok(ledgerEnExcl.includes('checked') && ledgerEnExcl.includes('/pax'));

    const emptyFxPlan = makeMultiCityBudgetPlan({ bookedCosts: [], hotels: [] });
    const ledgerEmpty = ledgerRendererMod.renderUnifiedBudgetLedgerCard(emptyFxPlan, [], 'group');
    assert.ok(!ledgerEmpty.includes('tp-excl-hotel-toggle') && ledgerEmpty.includes('tp-booked-add-form'));

    // packing-guide.renderer: peak banner + conflict + packed items + missing note + no weather + non-peak
    const packEn = packingRendererMod.renderPackingAndLuggageSection({
        ...plan,
        packingList: [
            { id: 'pk-thermal', group: 'clothing', label: 'Thermal', qty: '3', essential: 'required', luggageZone: 'checked', packed: true },
            { id: 'pk-custom-no-note', group: 'essentials', label: 'Umbrella', qty: '1', essential: 'optional', luggageZone: 'either', packed: false }
        ]
    });
    assert.ok(packEn.includes('tp-holiday-peak-card') && packEn.includes('is-conflict') && packEn.includes('is-done-text'));

    i18nMod.setLanguage('vi');
    const packVi = packingRendererMod.renderPackingAndLuggageSection(plan);
    assert.ok(packVi.includes('Xách tay') && packVi.includes('Ký gửi'));

    const calmPlan = makeMultiCityBudgetPlan({
        request: { destination: 'Đà Nẵng', sideCities: [], departDate: '2027-04-10', returnDate: '2027-04-12' },
        interCityLegs: [],
        weather: undefined
    });
    assert.equal(packingRendererMod.renderHolidayPeakBanner(calmPlan), '');
    const packCalm = packingRendererMod.renderPackingAndLuggageSection(calmPlan);
    assert.ok(!packCalm.includes('is-conflict') && !packCalm.includes('tp-tag tp-mono'));

    // itinerary-sections.renderer: countdown badges for Now (>=25), T-15 + date, T-15 without date, On-site (0), custom no-badge
    const checkPlan = makeMultiCityBudgetPlan({
        checklist: [
            { id: 'ck-no-date', text: 'No due date', done: false, dueOffsetDays: 5, priority: 'high' },
            { id: 'ck-plain', text: 'Plain item', done: true }
        ]
    });
    const ckVi = sectionsRendererMod.renderChecklistCard(checkPlan);
    assert.ok(ckVi.includes('Ngay bây giờ') && ckVi.includes('Tại chỗ') && ckVi.includes('T-15'));
    i18nMod.setLanguage('en');
    const ckEn = sectionsRendererMod.renderChecklistCard(checkPlan);
    assert.ok(ckEn.includes('Now') && ckEn.includes('On-site') && ckEn.includes('T-5'));

    // itinerary-days.renderer: multi-city pill + lunar pill + block localName & same-city/dateless day
    const daysPlan = makeMultiCityBudgetPlan({
        itinerary: [
            ...plan.itinerary,
            { day: 2, date: '', title: 'Day 2', city: 'Thượng Hải', blocks: [{ period: 'Morning', time: '09:00', place: 'The Bund', placeId: 'sh-fd-23', category: 'food', detail: 'Walk', tip: '' }] }
        ]
    });
    i18nMod.setLanguage('vi');
    const daysHtml = daysRendererMod.renderDaysTab(daysPlan, 0, null, { routes: [], priceMode: 'group' });
    assert.ok(daysHtml.includes('tp-day-lunar-pill') && daysHtml.includes('Mùng 2 Tết'));
    assert.ok(daysHtml.includes('tp-day-city-pill') && daysHtml.includes('Thượng Hải → Tô Châu'));
});
