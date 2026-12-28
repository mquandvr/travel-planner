'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const loadTs = rel => require('../helpers/ts-resolve-hook.cjs').loadTsModule(path.join(ROOT, rel));

let weatherRenMod;
let mapTabRenMod;
let lifecycleMod;
let placeFilterMod;
let i18nMod;

test.before(async () => {
    weatherRenMod = await loadTs('src/features/itinerary/ui/renderers/itinerary-weather.renderer.ts');
    mapTabRenMod = await loadTs('src/features/itinerary/ui/renderers/itinerary-map-tab.renderer.ts');
    lifecycleMod = await loadTs('src/common/ui/image-lifecycle.helper.ts');
    placeFilterMod = await loadTs('src/features/itinerary/ui/renderers/place-picker-filters.helper.ts');
    i18nMod = await loadTs('src/core/i18n/index.ts');
});

test.afterEach(() => {
    i18nMod.setLanguage('vi');
    lifecycleMod.resetItemImageStates();
});

function makeWeatherPlan() {
    return {
        id: 'trip-wx-1',
        updatedAt: '2026-12-28T00:00:00Z',
        request: {
            origin: 'TP. Hồ Chí Minh', destination: 'Thượng Hải',
            departDate: '2027-01-03', returnDate: '2027-01-06',
            days: 4, adults: 2, children: 0, hotelRooms: 1
        },
        budget: { totalVnd: 12000000, perPersonVnd: 6000000, breakdown: [] },
        flights: [], returnFlights: [], hotels: [], itinerary: [], checklist: [],
        places: [
            {
                id: 'pl-free', name: 'The Bund', category: 'play', area: 'Waitan',
                address: 'Zhongshan East 1st Rd', lat: 31.24, lng: 121.49,
                day: 1, days: [1], selected: true, rating: 4.8,
                priceVnd: 0, priceNote: 'Miễn phí', openHours: '00:00-24:00'
            }
        ],
        weather: {
            mode: 'seasonal',
            origin: {
                city: 'TP. Hồ Chí Minh', currentTempC: 28,
                currentCondition: 'Nắng ấm, quang mây', currentIcon: 'sun',
                avgMinC: 24, avgMaxC: 32, days: []
            },
            destination: {
                city: 'Thượng Hải', currentTempC: 2,
                currentCondition: 'Nắng nhẹ, trời quang', currentIcon: 'sun',
                avgMinC: 0, avgMaxC: 6,
                days: [{ date: '2027-01-03', minC: 0, maxC: 6, rainProb: 15, condition: 'Nắng nhẹ, trời quang', icon: 'sun' }]
            }
        }
    };
}

test('localizeWeatherCondition translates VI/EN bidirectionally and keeps #btn-open-weather-fs aria-label aligned', () => {
    assert.equal(weatherRenMod.localizeWeatherCondition('', 'en'), '');
    assert.equal(weatherRenMod.localizeWeatherCondition('Nắng nhẹ, trời quang', 'en'), 'Clear & bright skies');
    assert.equal(weatherRenMod.localizeWeatherCondition('Clear & bright skies', 'vi'), 'Nắng nhẹ, trời quang');
    assert.equal(weatherRenMod.localizeWeatherCondition('Custom sky', 'en'), 'Custom sky');

    const plan = makeWeatherPlan();
    i18nMod.setLanguage('en');
    const inlineEn = weatherRenMod.renderInlineWeatherBar(plan, false);
    assert.ok(inlineEn.includes('Clear &amp; bright skies'));
    assert.ok(inlineEn.includes('aria-label="2°C · Clear &amp; bright skies · 15% —'));

    const dialogEn = weatherRenMod.renderWeatherFullscreenDialog(true, plan, false);
    assert.ok(dialogEn.includes('Clear &amp; bright skies'));
    assert.ok(dialogEn.includes('Warm &amp; sunny'));

    i18nMod.setLanguage('vi');
    const inlineVi = weatherRenMod.renderInlineWeatherBar(plan, false);
    assert.ok(inlineVi.includes('Nắng nhẹ, trời quang'));
    assert.ok(inlineVi.includes('aria-label="2°C · Nắng nhẹ, trời quang · 15% —'));
});

test('EN map tab localizes Free price label, image preloader guards throwing factory, and priceAsc sorts zero last', async () => {
    const plan = makeWeatherPlan();
    i18nMod.setLanguage('en');
    const mapEnHtml = mapTabRenMod.renderMapPlannerTab(plan, plan.places, [], {
        activeDay: 0, activeCategory: 'all', isSplitMap: false
    });
    assert.ok(mapEnHtml.includes('>Free<'));

    const thrownRes = await lifecycleMod.preloadSingleImageUrl('https://upload.wikimedia.org/throw-edge.jpg', {
        createImage: () => { throw new Error('boom'); }
    });
    assert.equal(thrownRes, null);

    const sorted = placeFilterMod.filterAndSortStepPlaces({
        stepKind: 'food',
        stepPlaces: [
            { id: 'z1', name: 'Zero', category: 'food', priceVnd: 0, area: 'A' },
            { id: 'p1', name: 'Paid', category: 'food', priceVnd: 100000, area: 'A' },
            { id: 'z2', name: 'Zero2', category: 'food', priceVnd: 0, area: 'A' }
        ],
        subById: new Map([['z1', 'restaurant'], ['p1', 'restaurant'], ['z2', 'restaurant']]),
        statusById: new Map(),
        subFilter: 'all', activeArea: '', activeBounds: null, isSplitMap: false,
        hoursFilter: 'all', foodPriceFilter: 'all', playFreeOnly: false,
        minRating: 0, searchQuery: '', placeSort: 'priceAsc'
    });
    assert.equal(sorted[0].id, 'p1');
});
