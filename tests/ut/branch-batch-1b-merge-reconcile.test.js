const { describe, it, before, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const load = rel => loadTsModule(path.join(ROOT, rel));

let tripMerge;
let mergeHelper;
let setLanguage;

before(async () => {
    tripMerge = await load('src/features/itinerary/ui/controllers/trip-merge.controller.ts');
    mergeHelper = await load('src/services/place-reconcile.merge.helper.ts');
    ({ setLanguage } = await load('src/core/i18n/index.ts'));
});

afterEach(() => {
    setLanguage('vi');
});

describe('place-reconcile.merge.helper.ts full hotel/dining/attraction merge matrix', () => {
    const now = '2026-05-01T00:00:00.000Z';

    it('merges hotels with and without prev across address upgrade, stars, rating, images, coords & amenities', () => {
        // Create new hotel without address/amenities/images
        const createdMin = mergeHelper.mergeHotelRecord(null, { name: 'Mini Hotel', area: 'Hải Châu', address: '', lat: 16.05, lng: 108.22 }, 'Đà Nẵng', 'danang', now, 0);
        assert.equal(createdMin.amenities.vi.length, 3);
        assert.equal(createdMin.images, undefined);

        // Create new hotel with custom amenities & images
        const createdFull = mergeHelper.mergeHotelRecord(null, {
            name: 'Grand Hotel', area: 'Sơn Trà', address: '12 Võ Nguyên Giáp',
            amenities: ['Hồ bơi', 'Spa'], images: ['https://img.test/1.jpg'], lat: 16.05, lng: 108.24
        }, 'Đà Nẵng', 'danang', now, 1);
        assert.deepEqual(createdFull.amenities.vi, ['Hồ bơi', 'Spa']);
        assert.equal(createdFull.images.length, 1);

        // Merge with prev: keep street address when incoming lacks street; upgrade when prev is city-only or lacks digits
        const prevStreet = {
            ...createdFull,
            address: { vi: '12 Đường Võ Nguyên Giáp, Đà Nẵng', en: '12 Vo Nguyen Giap St, Da Nang' },
            area: { vi: '', en: 'Sơn Trà' },
            stars: '',
            rating: 0,
            images: ['https://img.test/old.jpg']
        };
        const mergedKeep = mergeHelper.mergeHotelRecord(prevStreet, { name: 'Grand Hotel', area: 'Sơn Trà', address: 'Sơn Trà', stars: '5★', rating: 9.1 }, 'Đà Nẵng', 'danang', now, 0);
        assert.match(mergedKeep.address.vi, /Võ Nguyên Giáp/);
        assert.equal(mergedKeep.stars, '5★');
        assert.equal(mergedKeep.rating, 9.1);
        assert.deepEqual(mergedKeep.images, ['https://img.test/old.jpg']);

        // Merge with prev having city-only address & missing stars/rating/coords -> upgrades address & falls back defaults
        const prevCityOnly = {
            ...createdMin,
            address: { vi: '', en: 'Đà Nẵng' },
            area: { vi: 'Đà Nẵng', en: 'Đà Nẵng' },
            stars: '',
            rating: 0,
            lat: 16.05,
            lng: 108.22
        };
        const mergedUp = mergeHelper.mergeHotelRecord(prevCityOnly, { name: 'Mini Hotel', area: 'Hải Châu', address: '88 Trần Phú, Hải Châu', images: ['https://img.test/new.jpg'], lat: 16.06, lng: 108.23 }, 'Đà Nẵng', 'danang', now, 0);
        assert.match(mergedUp.address.vi, /88 Trần Phú/);
        assert.equal(mergedUp.stars, '4★');
        assert.equal(mergedUp.rating, 8.6);

        // Merge with prev having non-digit street & incoming having digit street + empty candidate
        const prevNoDigit = { ...createdMin, address: { vi: 'Đường Bạch Đằng', en: 'Bach Dang St' }, stars: '3★', rating: 8.2 };
        const mergedDigit = mergeHelper.mergeHotelRecord(prevNoDigit, { name: 'Mini Hotel', address: '45 Đường Bạch Đằng' }, 'Đà Nẵng', 'danang', now, 0);
        assert.match(mergedDigit.address.vi, /45/);
        const prevEmptyAddr = { ...createdMin, address: { vi: '', en: '' } };
        const mergedFromEmpty = mergeHelper.mergeHotelRecord(prevEmptyAddr, { name: 'Mini Hotel', address: '10 Lê Duẩn' }, 'Đà Nẵng', 'danang', now, 0);
        assert.match(mergedFromEmpty.address.vi, /10 Lê Duẩn/);
        const mergedBlankInc = mergeHelper.mergeHotelRecord(prevNoDigit, { name: 'Mini Hotel', area: '', address: '' }, 'Đà Nẵng', 'danang', now, 0);
        assert.ok(mergedBlankInc.address.vi.length > 0);
    });

    it('merges dining & attraction records across all prev/inc combinations', () => {
        // Dining new without tags/images & with tags/images
        const dMin = mergeHelper.mergeDiningRecord(null, { name: 'Quán A', area: 'Center', address: '', lat: 16.05, lng: 108.22 }, 'Đà Nẵng', 'danang', now);
        assert.equal(dMin.tags.vi[0], 'Ẩm thực');
        assert.equal(dMin.images, undefined);
        const dFull = mergeHelper.mergeDiningRecord(null, { name: 'Quán B', area: 'Sơn Trà', address: '10 Đường Biển', tags: ['Hải sản'], images: ['https://img.test/d.jpg'], lat: 16.05, lng: 108.24 }, 'Đà Nẵng', 'danang', now);
        assert.equal(dFull.specialty.vi, 'Hải sản');
        assert.equal(dFull.images.length, 1);

        // Attraction new min & full
        const aMin = mergeHelper.mergeAttractionRecord(null, { name: 'Spot A', area: 'Center', address: '', lat: 16.05, lng: 108.22 }, 'Đà Nẵng', 'danang', now);
        assert.equal(aMin.tags.vi[0], 'Tham quan');
        assert.equal(aMin.images, undefined);
        const aFull = mergeHelper.mergeAttractionRecord(null, { name: 'Spot B', area: 'Sơn Trà', address: '20 Đường Núi', tags: ['Biển'], images: ['https://img.test/a.jpg'], lat: 16.06, lng: 108.25 }, 'Đà Nẵng', 'danang', now);
        assert.equal(aFull.images.length, 1);

        // Attraction merge with prev: upgrade address/area, fallback openHours/imageUrl/images/lat/lng
        const prevAttr = { ...aMin, address: { vi: '', en: 'Đà Nẵng' }, area: { vi: '', en: 'Đà Nẵng' }, openHours: '', imageUrl: 'https://img.test/old-a.jpg', images: ['https://img.test/old-a.jpg'], lat: 16.05, lng: 108.22 };
        const aUp = mergeHelper.mergeAttractionRecord(prevAttr, { name: 'Spot A', area: 'Hải Châu', address: '99 Trần Phú', openHours: '09:00–20:00', imageUrl: 'https://img.test/new-a.jpg', images: ['https://img.test/new-a.jpg'], lat: 16.07, lng: 108.23 }, 'Đà Nẵng', 'danang', now);
        assert.match(aUp.address.vi, /99 Trần Phú/);
        assert.equal(aUp.area.vi, 'Hải Châu');
        assert.equal(aUp.openHours, '09:00–20:00');
        assert.equal(aUp.imageUrl, 'https://img.test/new-a.jpg');

        // Attraction merge keeping prev when incoming lacks openHours/images/coords/street
        const aKeep = mergeHelper.mergeAttractionRecord({ ...aUp, openHours: '' }, { name: 'Spot A', area: '', address: 'Hải Châu' }, 'Đà Nẵng', 'danang', now);
        assert.equal(aKeep.openHours, '08:00–18:00');
        assert.equal(aKeep.imageUrl, 'https://img.test/new-a.jpg');
        assert.equal(aKeep.lat, 16.07);
    });
});

describe('trip-merge.controller.ts budget recalc & mergeInlineInputsForRegenerate matrix', () => {
    it('recalculates budget in EN/VI with singular/plural nights & rooms, hotel fallbacks, places & route legs', () => {
        const mkCtx = routes => ({ _routes: routes });
        setLanguage('en');
        const p1 = tripMerge.TripMergeMethods.prototype.recalcFlightHotelBudget.call(
            mkCtx([{ day: 1, stops: [], legs: [{ estimatedCostVnd: 120000 }, {}], totalDistanceKm: 5, totalDurationMin: 15 }]),
            {
                request: { days: 2, adults: 0, children: 0, hotelRooms: 1 },
                flights: [], returnFlights: [],
                hotels: [{ id: 'h1', name: 'H1', selected: true, totalEstimatedVnd: 0, estimatedNightlyVnd: 800000 }],
                places: [
                    { id: 'pl1', name: 'F1', category: 'food', selected: true, priceVnd: 150000, days: [1, 2] },
                    { id: 'pl2', name: 'P1', category: 'play', selected: true, priceVnd: 0 }
                ],
                budget: { currency: 'VND', totalVnd: 0, perPersonVnd: 0, items: [] }
            }
        );
        assert.ok(p1.budget.totalVnd > 0);
        assert.ok(p1.budget.items.some(i => i.subItems?.some(s => /1 night/.test(s.label))));

        // Plural EN + missing places/days fallback
        const p2 = tripMerge.TripMergeMethods.prototype.recalcFlightHotelBudget.call(
            mkCtx([]),
            {
                request: { days: 4, adults: 2, children: 1, hotelRooms: 2 },
                flights: [],
                hotels: [{ id: 'h1', name: 'H1', selected: true, totalEstimatedVnd: 0, estimatedNightlyVnd: 0 }],
                places: undefined,
                budget: { currency: 'VND', totalVnd: 0, perPersonVnd: 0, items: [] }
            }
        );
        assert.ok(p2.budget.items.some(i => i.subItems?.some(s => /3 nights/.test(s.label) && /2 rooms/.test(s.label))));
    });

    it('merges inline inputs with route change, date/guest scaling, trains, return airports & unchanged fallback', () => {
        const base = {
            id: 'trip-orig',
            request: { origin: 'Hà Nội', destination: 'Đà Nẵng', departDate: '2026-06-01', returnDate: '2026-06-04', days: 4, adults: 2, children: 0, hotelRooms: 1 },
            flights: [{ id: 'f1', estimatedPriceVnd: 2_000_000, selected: true }],
            returnFlights: [{ id: 'rf1', estimatedPriceVnd: 2_000_000, selected: true }],
            trains: [{ id: 't1', estimatedPriceVnd: 1_000_000, selected: true }],
            returnTrains: [{ id: 'rt1', estimatedPriceVnd: 1_000_000, selected: true }],
            hotels: [
                { id: 'h1', estimatedNightlyVnd: 1_000_000, totalEstimatedVnd: 3_000_000, selected: true },
                { id: 'h2', estimatedNightlyVnd: 0, totalEstimatedVnd: 500_000, selected: false }
            ],
            places: [
                { id: 'ap-return', name: 'Airport', category: 'airport', day: 4, days: [4], selected: true },
                { id: 'ap-unsel', name: 'Airport2', category: 'airport', day: 4, selected: false },
                { id: 'pl-day', name: 'Spot', category: 'play', day: 4, selected: true },
                { id: 'pl-arr', name: 'Spot2', category: 'food', day: 2, days: [2, 4], selected: false }
            ],
            itinerary: [],
            budget: { currency: 'VND', totalVnd: 0, perPersonVnd: 0, items: [{ label: 'Di chuyển', amountVnd: 500000 }, { label: 'Ăn uống', amountVnd: 600000 }] }
        };

        // 1) Guest & date change (different dates + different guests + route change)
        const ctxChanged = {
            _plan: base,
            _routes: [],
            querySelector(sel) {
                const map = {
                    '#tp-inline-origin': { value: 'TP. Hồ Chí Minh' },
                    '#tp-inline-dest': { value: 'Huế' },
                    '#tp-inline-depart-display': { value: '10/06/2026' },
                    '#tp-inline-return-display': { value: '11/06/2026' },
                    '#tp-inline-adults': { value: '3' },
                    '#tp-inline-children': { value: '1' }
                };
                return map[sel] || null;
            },
            getPlaces: () => base.places,
            buildTripHeadline: tripMerge.TripMergeMethods.prototype.buildTripHeadline,
            buildTripSummary: tripMerge.TripMergeMethods.prototype.buildTripSummary,
            recalcFlightHotelBudget: tripMerge.TripMergeMethods.prototype.recalcFlightHotelBudget
        };
        const merged1 = tripMerge.TripMergeMethods.prototype.mergeInlineInputsIntoPlan.call(ctxChanged, base);
        assert.notEqual(merged1.id, base.id);
        assert.equal(merged1.request.days, 2);
        assert.equal(merged1.trains[0].estimatedPriceVnd, 2_000_000);
        assert.equal(merged1.returnTrains[0].estimatedPriceVnd, 2_000_000);

        // 2) Same guests, only date change + invalid display dates falling back to hidden ISO / base
        const ctxDateOnly = {
            ...ctxChanged,
            querySelector(sel) {
                const map = {
                    '#tp-inline-origin': { value: 'Hà Nội' },
                    '#tp-inline-dest': { value: 'Đà Nẵng' },
                    '#tp-inline-depart-display': { value: '' },
                    '#tp-inline-return-display': { value: '' },
                    '#tp-inline-depart': { value: '2026-06-05' },
                    '#tp-inline-return': { value: '2026-06-07' },
                    '#tp-inline-adults': { value: '2' },
                    '#tp-inline-children': { value: '0' }
                };
                return map[sel] || null;
            }
        };
        const merged2 = tripMerge.TripMergeMethods.prototype.mergeInlineInputsIntoPlan.call(ctxDateOnly, { ...base, returnFlights: undefined, trains: undefined, returnTrains: undefined });
        assert.equal(merged2.id, base.id);
        assert.equal(merged2.request.days, 3);

        // 3) No dates or guests changed (invalid reversed dates -> keeps base dates/days)
        const ctxUnchanged = {
            ...ctxChanged,
            querySelector(sel) {
                if (sel === '#tp-inline-origin') return { value: 'Hà Nội' };
                if (sel === '#tp-inline-depart-display') return { value: '20/06/2026' };
                if (sel === '#tp-inline-return-display') return { value: '10/06/2026' };
                return null;
            }
        };
        const merged3 = tripMerge.TripMergeMethods.prototype.mergeInlineInputsIntoPlan.call(ctxUnchanged, base);
        assert.equal(merged3.request.days, base.request.days);
    });
});
