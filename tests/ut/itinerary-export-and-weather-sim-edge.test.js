'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
let exportMod;
let wxSim;

test.before(async () => {
    exportMod = await loadTsModule(path.join(ROOT, 'src/features/itinerary/domain/itinerary-export.ts'));
    wxSim = await loadTsModule(path.join(ROOT, 'src/features/itinerary/domain/weather-simulation.helper.ts'));
});

test('itinerary-export covers exportPlanToMarkdown, buildGoogleSheetsTsv, and buildGoogleSheetXlsx (VI/EN + empty)', () => {
    const richPlan = {
        id: 'p1', headline: 'Da Nang 3D2N', summary: 'HN -> DN',
        request: { origin: 'Hà Nội', destination: 'Đà Nẵng', departDate: '2026-06-01', returnDate: '2026-06-03', days: 3, adults: 2, children: 1 },
        flights: [{ id: 'f1', airline: 'VN', departureTime: '08:00', arrivalTime: '09:30', stops: 'Direct', cabin: 'Economy', estimatedPriceVnd: 2000000, reason: '23kg' }],
        hotels: [{ id: 'h1', name: 'Sala Hotel', stars: '4★', area: 'Son Tra', rating: '9.1', roomType: 'King', hasBidet: true, bidetNote: 'Yes', estimatedNightlyVnd: 1500000, totalEstimatedVnd: 3000000, amenities: ['Pool'], reason: 'Beach', bookingUrl: 'https://trip.com', selected: true }],
        places: [
            { id: 'fd1', name: 'Mì Quảng', category: 'food', area: 'Hải Châu', address: '19 TBT', openHours: '07:00-21:00', signatureItems: ['Mì Quảng'], highlight: 'Yum', priceVnd: 75000, priceNote: '75k', transportHint: 'Taxi', selected: true, day: 1 },
            { id: 'pl1', name: 'Cầu Rồng', category: 'play', area: 'Hải Châu', address: 'NVL', highlight: 'Bridge', priceVnd: 0, selected: false, day: 2 }
        ],
        itinerary: [{
            day: 1, date: '2026-06-01', title: 'Arrival',
            blocks: [{ time: '09:00', period: 'Morning', category: 'food', place: 'Mì Quảng', dishOrActivity: 'Noodles', detail: 'Yum', address: '19 TBT', costNote: '75k', transport: 'Taxi', distanceKm: 2.5, estimatedCostVnd: 75000 }]
        }],
        budget: { totalVnd: 6000000, perPersonVnd: 2000000, items: [{ label: 'Flights', amountVnd: 2000000 }] },
        sources: [{ title: 'Wiki', url: 'https://wiki.org', source: 'Wikipedia' }]
    };

    const md = exportMod.exportPlanToMarkdown(richPlan);
    assert.ok(md.includes('# Da Nang 3D2N') && md.includes('## Reference Sources') && md.includes('Where: 19 TBT'));
    const mdMin = exportMod.exportPlanToMarkdown({ ...richPlan, sources: [], itinerary: [{ day: 1, date: '', title: 'D1', blocks: [{ time: '09:00', period: 'M', place: 'X', detail: 'D' }] }] });
    assert.ok(!mdMin.includes('## Reference Sources'));

    assert.ok(exportMod.buildGoogleSheetsTsv(richPlan, 'en').includes('Done\tDay'));
    assert.ok(exportMod.buildGoogleSheetsTsv(richPlan, 'vi').includes('Đã đi\tNgày'));

    const xlsxEn = exportMod.buildGoogleSheetXlsx(richPlan, 'en');
    assert.ok(xlsxEn instanceof Uint8Array && xlsxEn.length > 100);
    const emptyPlan = { ...richPlan, hotels: [], places: [], itinerary: [], budget: { totalVnd: 0, perPersonVnd: 0, items: [] } };
    const xlsxEmpty = exportMod.buildGoogleSheetXlsx(emptyPlan, 'vi');
    assert.ok(xlsxEmpty instanceof Uint8Array && xlsxEmpty.length > 100);
});

test('weather-simulation.helper covers subarctic/winter/spring/southern/tropical climates and flat-weather variation', () => {
    // Subarctic winter (lat 60, Jan), temperate spring (lat 35, Apr), tropical rainy (lat 16, Oct), invalid returnDate
    const subarctic = wxSim.generateSimulatedTripWeather({ origin: 'Oslo', destination: 'Tromso', departDate: '2026-01-10', returnDate: '2026-01-13', destLat: 69.6, originLat: 59.9, lang: 'en' });
    assert.equal(subarctic.destination.days.length, 4);
    const spring = wxSim.generateSimulatedTripWeather({ origin: 'Tokyo', destination: 'Seoul', departDate: '2026-04-10', returnDate: 'bad', destLat: 37.5, originLat: 35.6, lang: 'vi' });
    assert.equal(spring.destination.days.length, 4);
    const trop = wxSim.generateSimulatedTripWeather({ origin: 'HCMC', destination: 'Da Nang', departDate: '2026-10-10', returnDate: '2026-10-12', destLat: 16.06, originLat: 10.82, lang: 'vi' });
    assert.equal(trop.destination.days.length, 3);

    // ensureVariedTripWeather: missing -> generated; already varied -> unchanged; flat destination & flat origin -> varied
    const params = { origin: 'Hà Nội', destination: 'Đà Nẵng', departDate: '2026-06-01', returnDate: '2026-06-03', destLat: 16.06, originLat: 21.02, lang: 'en' };
    assert.equal(wxSim.ensureVariedTripWeather(undefined, params).hasChanged, true);
    const flatDay = { date: '2026-06-01', minC: 25, maxC: 32, rainProb: 20, condition: 'Sunny', icon: 'sun', source: 'seasonal', hourly: [] };
    const flatWeather = {
        updatedAt: '2026-01-01', mode: 'seasonal',
        origin: { city: 'Hà Nội', currentTempC: 28, currentCondition: 'Sunny', currentIcon: 'sun', avgMinC: 25, avgMaxC: 32, days: [flatDay, { ...flatDay, date: '2026-06-02' }, { ...flatDay, date: '2026-06-03' }] },
        destination: { city: 'Đà Nẵng', currentTempC: 28, currentCondition: 'Sunny', currentIcon: 'sun', avgMinC: 25, avgMaxC: 32, days: [flatDay, { ...flatDay, date: '2026-06-02' }, { ...flatDay, date: '2026-06-03' }] }
    };
    const varied = wxSim.ensureVariedTripWeather(flatWeather, params);
    assert.equal(varied.hasChanged, true);
    assert.equal(varied.weather.destination.days.length, 3);
    assert.equal(varied.weather.origin.days.length, 3);
    assert.equal(wxSim.ensureVariedTripWeather(varied.weather, params).hasChanged, false);
});
