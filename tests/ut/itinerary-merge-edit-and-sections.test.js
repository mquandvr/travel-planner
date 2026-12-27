'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const origDoc = global.document;
const origCustomEvent = global.CustomEvent;

let mergeMod;
let editMod;
let sectionsMod;
let i18nMod;

test.before(async () => {
    mergeMod = await loadTsModule(path.join(ROOT, 'src/features/itinerary/ui/controllers/trip-merge.controller.ts'));
    editMod = await loadTsModule(path.join(ROOT, 'src/features/itinerary/ui/controllers/trip-edit.controller.ts'));
    sectionsMod = await loadTsModule(path.join(ROOT, 'src/features/itinerary/ui/renderers/itinerary-sections.renderer.ts'));
    i18nMod = await loadTsModule(path.join(ROOT, 'src/core/i18n/index.ts'));
});

test.afterEach(() => {
    global.document = origDoc;
    global.CustomEvent = origCustomEvent;
    i18nMod.setLanguage('vi');
});

function mkPlan(extra = {}) {
    return {
        id: 'p1', headline: 'DN', summary: '', createdAt: '', updatedAt: '',
        request: { origin: 'Hà Nội', destination: 'Đà Nẵng', departDate: '2026-06-01', returnDate: '2026-06-03', days: 3, adults: 2, children: 0, hotelRooms: 1 },
        flights: [{ id: 'f1', airline: 'VN', departureTime: '08:00', estimatedPriceVnd: 2000000, selected: true }],
        returnFlights: [{ id: 'rf1', airline: 'VN', departureTime: '18:00', estimatedPriceVnd: 2000000, selected: true }],
        trains: [{ id: 't1', mode: 'train', airline: 'VNR', departureTime: '06:00', estimatedPriceVnd: 1000000, selected: false }],
        returnTrains: [{ id: 'rt1', mode: 'train', airline: 'VNR', departureTime: '19:00', estimatedPriceVnd: 1000000, selected: false }],
        hotels: [{ id: 'h1', name: 'Sala', estimatedNightlyVnd: 1000000, totalEstimatedVnd: 2000000, selected: true }],
        places: [
            { id: 'ap-return', name: 'DAD Airport', category: 'airport', area: 'DN', address: 'DAD', lat: 16.04, lng: 108.20, priceVnd: 0, priceNote: '', highlight: '', selected: true, day: 3, days: [3] },
            { id: 'fd1', name: 'Mì Quảng', category: 'food', area: 'DN', address: '19 TBT', lat: 16.06, lng: 108.22, priceVnd: 75000, priceNote: '75k', highlight: '', selected: true, day: 1, days: [1, 2] },
            { id: 'pl1', name: 'Mỹ Khê', category: 'play', area: 'DN', address: 'VNG', lat: 16.05, lng: 108.24, priceVnd: 50000, priceNote: '50k', highlight: '', selected: true, day: 2 }
        ],
        itinerary: [],
        budget: {
            totalVnd: 6000000, perPersonVnd: 3000000,
            items: [
                { label: 'Vé máy bay', amountVnd: 4000000 },
                { label: 'Di chuyển nội thành', amountVnd: 300000 },
                { label: 'Ăn uống', amountVnd: 500000 }
            ]
        },
        checklist: [{ id: 'c1', text: 'CCCD', done: true }, { id: 'c2', text: 'Vé', done: false }],
        sources: [{ title: 'Wiki', url: 'https://wiki.org', source: 'Wikipedia' }, { title: 'Bad', url: 'javascript:bad', source: 'X' }],
        ...extra
    };
}

test('TripMergeMethods and TripEditMethods cover inline merge, route change, date/guest scaling, and validation errors', () => {
    global.document = { documentElement: { lang: 'vi' }, querySelectorAll: () => [], getElementById: () => null, createElement: () => ({ className: '', setAttribute() {}, remove() {} }) };
    global.CustomEvent = class { constructor(type, init) { this.type = type; this.detail = init?.detail; } };

    const inputs = {
        '#tp-inline-origin': { value: 'Hà Nội' },
        '#tp-inline-dest': { value: 'Đà Nẵng' },
        '#tp-inline-depart-display': { value: '01/06/2026' },
        '#tp-inline-return-display': { value: '05/06/2026' },
        '#tp-inline-depart': { value: '2026-06-01' },
        '#tp-inline-return': { value: '2026-06-05' },
        '#tp-inline-adults': { value: '3' },
        '#tp-inline-children': { value: '1' }
    };
    const events = [];
    const host = {
        _plan: mkPlan(),
        _routes: [{ day: 1, stops: [], legs: [{ estimatedCostVnd: 120000 }], totalDistanceKm: 5, totalDurationMin: 15 }],
        _inlineCal: { isOpen: true },
        _isEditingTripBar: true,
        querySelector: sel => inputs[sel] || null,
        getPlaces() { return this._plan.places; },
        recalcFlightHotelBudget: mergeMod.TripMergeMethods.prototype.recalcFlightHotelBudget,
        buildTripHeadline: mergeMod.TripMergeMethods.prototype.buildTripHeadline,
        buildTripSummary: mergeMod.TripMergeMethods.prototype.buildTripSummary,
        mergeInlineInputsIntoPlan: mergeMod.TripMergeMethods.prototype.mergeInlineInputsIntoPlan,
        applyInlineTripEdit: editMod.TripEditMethods.prototype.applyInlineTripEdit,
        dispatchEvent: ev => { events.push(ev); return true; }
    };

    // 1. mergeInlineInputsIntoPlan: missing inputs returns base unchanged
    assert.equal(host.mergeInlineInputsIntoPlan.call({ querySelector: () => null }, host._plan), host._plan);

    // 2. mergeInlineInputsIntoPlan with date & guest changes + EN mode
    i18nMod.setLanguage('en');
    const merged = host.mergeInlineInputsIntoPlan(host._plan);
    assert.equal(merged.request.days, 5);
    assert.equal(merged.request.adults, 3);
    assert.equal(merged.flights[0].estimatedPriceVnd, 4000000);
    assert.equal(merged.trains[0].estimatedPriceVnd, 2000000);
    assert.equal(merged.places.find(p => p.id === 'ap-return').day, 5);
    assert.ok(merged.headline.includes('5-Day'));

    // 3. mergeInlineInputsIntoPlan with route change generates new trip id
    inputs['#tp-inline-dest'].value = 'Huế';
    const routeChanged = host.mergeInlineInputsIntoPlan(host._plan);
    assert.notEqual(routeChanged.id, host._plan.id);

    // 4. applyInlineTripEdit: null plan, invalid fields (empty origin/dest/dates/adults, inverted dates), route change
    assert.equal(host.applyInlineTripEdit.call({ _plan: null }), false);
    inputs['#tp-inline-origin'].value = '';
    inputs['#tp-inline-dest'].value = '';
    inputs['#tp-inline-depart-display'].value = 'bad';
    inputs['#tp-inline-return-display'].value = 'bad';
    inputs['#tp-inline-adults'].value = '0';
    assert.equal(host.applyInlineTripEdit(), false);

    inputs['#tp-inline-origin'].value = 'Hà Nội';
    inputs['#tp-inline-dest'].value = 'Đà Nẵng';
    inputs['#tp-inline-depart-display'].value = '10/06/2026';
    inputs['#tp-inline-return-display'].value = '05/06/2026';
    inputs['#tp-inline-adults'].value = '2';
    assert.equal(host.applyInlineTripEdit(), false);

    inputs['#tp-inline-dest'].value = 'Huế';
    inputs['#tp-inline-return-display'].value = '12/06/2026';
    assert.equal(host.applyInlineTripEdit(), true);
    assert.equal(events.at(-1).type, 'tp:submit-trip');
});

test('itinerary-sections.renderer covers checklist, budget rail/dialog/tab, and sources tab with guide & weather fallback', () => {
    const planWithGuide = mkPlan({
        guide: {
            isInternational: true,
            weatherSummary: 'Cool 18-24°C',
            clothingTips: ['Bring jacket'],
            localTips: ['Use metro'],
            embassy: { name: 'VN Consulate', address: 'Shanghai', phone: '+86-21-6855 / 123', hotline: '+86-138' },
            emergencyContacts: [{ label: 'Police', note: '24/7', phone: '110' }]
        }
    });
    assert.ok(sectionsMod.renderBudgetChecklistRail(planWithGuide, [], 'perPerson').includes('btn-swap-budget-side'));
    assert.equal(sectionsMod.renderBudgetFullscreenDialog(false, planWithGuide), '');
    assert.ok(sectionsMod.renderBudgetFullscreenDialog(true, planWithGuide, [], 'group').includes('tp-budget-fs-dialog'));
    assert.ok(sectionsMod.renderBudgetTab(planWithGuide, 'group').includes('tp-budget-grid'));
    const srcGuide = sectionsMod.renderSourcesTab(planWithGuide);
    assert.ok(srcGuide.includes('tp-embassy-box') && srcGuide.includes('href="#"'));

    const planDomesticGuide = mkPlan({
        guide: {
            isInternational: false, weatherSummary: 'Sunny', clothingTips: ['Hat'], localTips: ['Grab'],
            emergencyContacts: [{ label: '113', note: 'Police', phone: '113' }]
        }
    });
    assert.ok(sectionsMod.renderSourcesTab(planDomesticGuide).includes('tp-emergency-card'));

    const planWeatherFallback = mkPlan({
        weather: {
            destination: {
                city: 'Da Nang', avgMinC: 24, avgMaxC: 32, rainyDaysHint: 'Light rain',
                days: [{ date: '2026-06-01', tempMinC: 24, tempMaxC: 32, rainProbPct: 40, condition: 'rain', summary: 'Rain', hourly: [] }]
            }
        },
        checklist: null
    });
    assert.ok(sectionsMod.renderSourcesTab(planWeatherFallback).includes('tp-guide-weather'));
    assert.ok(sectionsMod.renderChecklistCard(planWeatherFallback).includes('0/0'));
});
