'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');

let checklistMod;
let packingMod;

test.before(async () => {
    checklistMod = await loadTsModule(path.join(ROOT, 'src/features/itinerary/domain/pre-trip-checklist.helper.ts'));
    packingMod = await loadTsModule(path.join(ROOT, 'src/features/itinerary/domain/packing-advisor.helper.ts'));
});

function makeBenchmarkPlan(overrides = {}) {
    return {
        id: 'trip-bench-ck',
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
            lang: 'vi',
            ...(overrides.request || {})
        },
        headline: 'Shanghai-Suzhou-Hangzhou Tet 2027',
        summary: 'Multi-city benchmark',
        flights: overrides.flights ?? [{ id: 'fl-1', selected: true }],
        returnFlights: overrides.returnFlights ?? [],
        trains: overrides.trains ?? [],
        returnTrains: overrides.returnTrains ?? [],
        interCityLegs: overrides.interCityLegs ?? [
            { id: 'ic-1', day: 1, fromCity: 'Thượng Hải', toCity: 'Tô Châu', mode: 'hsr', durationMin: 26, departureHub: 'Hongqiao', arrivalHub: 'Suzhou', securityBufferMin: 60, estimatedPriceVnd: 380000, status: 'estimated', luggageLimitKg: 20, luggageSumCm: 130 }
        ],
        hotels: [],
        places: overrides.places ?? [
            { id: 'sh-py-10', name: 'Shanghai Disneyland', city: 'Shanghai', category: 'play', selected: true, day: 5 },
            { id: 'sz-py-1', name: 'Humble Administrator\'s Garden', city: 'Suzhou', category: 'play', selected: true, day: 1 },
            { id: 'hz-py-3', name: 'Lingyin Temple', city: 'Hangzhou', category: 'play', selected: true, day: 3 }
        ],
        itinerary: overrides.itinerary ?? [],
        budget: { currency: 'VND', totalVnd: 0, perPersonVnd: 0, items: [] },
        checklist: overrides.checklist ?? [],
        packingList: overrides.packingList ?? [],
        sources: [],
        guide: overrides.guide ?? { isInternational: true },
        weather: 'weather' in overrides ? overrides.weather : {
            updatedAt: '2026-12-31T00:00:00Z',
            mode: 'seasonal',
            origin: { city: 'TP.HCM', currentTempC: 29, currentCondition: 'Sunny', currentIcon: 'sunny', historicalNote: '', avgMinC: 24, avgMaxC: 33, rainyDaysHint: '', days: [] },
            destination: {
                city: 'Thượng Hải', currentTempC: 6, currentCondition: 'Cold', currentIcon: 'cloudy', historicalNote: '', avgMinC: 2, avgMaxC: 10, rainyDaysHint: '',
                days: [
                    { date: '2027-02-07', minC: 2, maxC: 10, rainProb: 40, condition: 'Cloudy', icon: 'cloudy', source: 'seasonal' },
                    { date: '2027-02-08', minC: 1, maxC: 9, rainProb: 20, condition: 'Cold', icon: 'cloudy', source: 'seasonal' }
                ]
            }
        },
        notebookSummary: ''
    };
}

test('pre-trip-checklist.helper computes T-15/T-12/T-7 countdowns, enforces city isolation & preserves custom state', () => {
    assert.equal(checklistMod.computeDueIsoDate('2027-02-07', 15), '2027-01-23');
    assert.equal(checklistMod.computeDueIsoDate('2027-02-07', 12), '2027-01-26');
    assert.equal(checklistMod.computeDueIsoDate('2027-02-07', 7), '2027-01-31');
    assert.equal(checklistMod.computeDueIsoDate('invalid', 7), '');
    assert.equal(checklistMod.computeDueIsoDate('', 7), '');
    assert.equal(checklistMod.formatShortDueDate('2027-01-23'), '23/01');
    assert.equal(checklistMod.formatShortDueDate('bad'), '');
    assert.equal(checklistMod.formatShortDueDate(''), '');

    const benchPlan = makeBenchmarkPlan({
        checklist: [
            { id: 'ck-cn-hsr-15d', text: 'old', done: true },
            { id: 'ck-custom-user', text: 'Buy winter hand warmers', done: false }
        ]
    });
    const viList = checklistMod.buildSmartCountdownChecklist(benchPlan, 'vi');
    const byId = Object.fromEntries(viList.map(i => [i.id, i]));
    assert.equal(byId['ck-peak-hotel'].priority, 'critical');
    assert.equal(byId['ck-cn-hsr-15d'].dueDate, '2027-01-23');
    assert.equal(byId['ck-cn-hsr-15d'].done, true);
    assert.equal(byId['ck-cn-hsr-15d'].status, 'done');
    assert.equal(byId['ck-sh-disney-10d'].dueDate, '2027-01-26');
    assert.equal(byId['ck-sz-garden-7d'].dueDate, '2027-01-31');
    assert.equal(byId['ck-hz-lingyin-7d'].dueDate, '2027-01-31');
    assert.ok(byId['ck-cn-pay-apps'] && byId['ck-cn-esim'] && byId['ck-sh-toiletries'] && byId['ck-transit-buffers']);
    assert.ok(byId['ck-custom-user']);

    const enList = checklistMod.buildSmartCountdownChecklist(benchPlan, 'en');
    assert.ok(enList.some(i => i.id === 'ck-hz-lingyin-7d' && i.text.includes('FREE Lingyin')));
    assert.ok(enList.some(i => i.id === 'ck-sh-toiletries' && i.channel === 'Packing'));

    // Trip Isolation Guard: plain Shanghai without sideCities / Suzhou / Hangzhou emits zero Suzhou/Hangzhou rules
    const plainSh = makeBenchmarkPlan({
        request: { sideCities: [], departDate: '2027-04-10', returnDate: '2027-04-14' },
        interCityLegs: [],
        trains: [{ id: 'tr-1', selected: true }],
        places: [{ id: 'sh-py-1', name: 'The Bund', city: 'Shanghai', category: 'play' }],
        itinerary: [{ day: 1, date: '2027-04-10', title: 'D1', city: 'Shanghai', blocks: [{ place: 'The Bund' }] }]
    });
    const plainList = checklistMod.buildSmartCountdownChecklist(plainSh, 'vi');
    assert.equal(plainList.some(i => i.id === 'ck-sz-garden-7d'), false);
    assert.equal(plainList.some(i => i.id === 'ck-hz-lingyin-7d'), false);
    assert.equal(plainList.some(i => i.id === 'ck-sh-disney-10d'), false);
    assert.equal(plainList.some(i => i.id === 'ck-cn-hsr-15d'), true);

    const domPlan = makeBenchmarkPlan({
        request: { destination: 'Đà Nẵng', sideCities: [], departDate: '', returnDate: '' },
        interCityLegs: [],
        places: [{ id: 'p-nocity', name: 'My Khe', category: 'play' }],
        itinerary: [{ day: 1, date: '', title: 'D1', blocks: [{ place: 'Beach' }] }],
        guide: { isInternational: false },
        checklist: undefined
    });
    assert.deepEqual(checklistMod.buildSmartCountdownChecklist(domPlan, 'vi'), []);
    assert.deepEqual(checklistMod.buildSmartCountdownChecklist({ request: {} }, 'vi'), []);
});

test('packing-advisor.helper handles luggage conflicts, winter/cool/warm weather tiers & packed state retention', () => {
    const bench = makeBenchmarkPlan({
        packingList: [
            { id: 'pk-thermal', group: 'clothing', label: 'old', qty: '1', essential: 'required', luggageZone: 'checked', packed: true },
            { id: 'pk-user-1', group: 'essentials', label: 'Camera tripod', qty: '1', essential: 'optional', luggageZone: 'checked', packed: false }
        ]
    });

    const cnAdvVi = packingMod.buildLuggageConstraintAdvisory(bench, 'vi');
    assert.equal(cnAdvVi.hasConflict, true);
    assert.ok(cnAdvVi.railSummary.includes('130 cm'));
    assert.ok(cnAdvVi.powerbankRule.includes('XÁCH TAY'));
    const cnAdvEn = packingMod.buildLuggageConstraintAdvisory(bench, 'en');
    assert.equal(cnAdvEn.hasConflict, true);
    assert.ok(cnAdvEn.recommendation.includes('23 kg'));

    const jpHsr = makeBenchmarkPlan({
        request: { destination: 'Tokyo', sideCities: ['UKY'] },
        interCityLegs: [],
        trains: [{ id: 'tr-jp', selected: true, trainType: 'high-speed' }],
        flights: []
    });
    const jpAdvVi = packingMod.buildLuggageConstraintAdvisory(jpHsr, 'vi');
    assert.equal(jpAdvVi.hasConflict, false);
    assert.ok(jpAdvVi.railSummary.includes('Tàu cao tốc'));
    assert.ok(packingMod.buildLuggageConstraintAdvisory(jpHsr, 'en').railSummary.includes('High-speed rail'));

    const domNoHsr = makeBenchmarkPlan({ request: { destination: 'Đà Nẵng', sideCities: [] }, interCityLegs: [], guide: { isInternational: false } });
    assert.equal(packingMod.buildLuggageConstraintAdvisory(domNoHsr, 'vi').railSummary, '');
    assert.equal(packingMod.buildLuggageConstraintAdvisory(domNoHsr, 'en').railSummary, '');

    const winterVi = packingMod.buildSmartPackingList(bench, 'vi');
    assert.equal(winterVi.find(i => i.id === 'pk-thermal').packed, true);
    assert.ok(winterVi.some(i => i.id === 'pk-user-1'));
    assert.ok(winterVi.find(i => i.id === 'pk-essentials').label.includes('bình nước rỗng'));
    const winterEn = packingMod.buildSmartPackingList(bench, 'en');
    assert.ok(winterEn.some(i => i.id === 'pk-down-coat' && i.label.includes('Windproof')));

    const coolPlan = makeBenchmarkPlan({
        request: { destination: 'Đà Lạt', sideCities: [], days: 3 },
        places: [],
        guide: { isInternational: false },
        weather: { destination: { avgMinC: 11, avgMaxC: 20, days: [] } },
        packingList: undefined
    });
    assert.ok(packingMod.buildSmartPackingList(coolPlan, 'vi').some(i => i.id === 'pk-light-jacket'));
    assert.ok(packingMod.buildSmartPackingList(coolPlan, 'en').some(i => i.id === 'pk-light-jacket'));

    const warmPlan = makeBenchmarkPlan({
        request: { destination: 'Đà Nẵng', sideCities: [], days: 4 },
        places: [],
        guide: { isInternational: false },
        weather: undefined
    });
    assert.ok(packingMod.buildSmartPackingList(warmPlan, 'vi').some(i => i.id === 'pk-breathable'));
    assert.ok(packingMod.buildSmartPackingList(warmPlan, 'en').some(i => i.id === 'pk-breathable'));

    // Minimal empty request/plan defaults for packing & luggage
    assert.equal(packingMod.buildLuggageConstraintAdvisory({ request: {} }, 'vi').hasConflict, false);
    assert.ok(packingMod.buildSmartPackingList({ request: { destination: '', days: 0 } }, 'vi').length >= 6);
});
