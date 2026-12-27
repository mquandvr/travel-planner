const { describe, it, before, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const load = rel => loadTsModule(path.join(ROOT, rel));

let visaExport;
let visaEn;
let planFactory;
let routeOpt;
let tzHours;
let tzCity;
let customPlace;
let hotelFilters;
let tripEdit;
let hotelMapMod;
let tileCache;
let tileBounds;

const origNav = globalThis.navigator;
const origDoc = globalThis.document;
const origWin = globalThis.window;
const origStorage = globalThis.localStorage;

before(async () => {
    visaExport = await load('src/features/itinerary/domain/visa-export.helper.ts');
    visaEn = await load('src/features/itinerary/domain/visa-en.helper.ts');
    planFactory = await load('src/features/itinerary/domain/plan.factory.ts');
    routeOpt = await load('src/features/itinerary/domain/route-optimizer.ts');
    tzHours = await load('src/features/itinerary/domain/timezone-hours.helper.ts');
    tzCity = await load('src/features/itinerary/domain/timezone-city.data.ts');
    customPlace = await load('src/features/itinerary/domain/custom-place.helper.ts');
    hotelFilters = await load('src/features/hotel/ui/hotel-filters.helper.ts');
    tripEdit = await load('src/features/itinerary/ui/controllers/trip-edit.controller.ts');
    hotelMapMod = await load('src/features/hotel/ui/hotel-map.element.ts');
    tileCache = await load('src/features/map/infrastructure/map-tile-cache.service.ts');
    tileBounds = await load('src/features/map/domain/map-tile-bounds.helper.ts');
});

afterEach(async () => {
    await tileCache.clearMapTileCache();
    if (origNav === undefined) delete globalThis.navigator;
    else Object.defineProperty(globalThis, 'navigator', { value: origNav, configurable: true, writable: true });
    globalThis.document = origDoc;
    globalThis.window = origWin;
    globalThis.localStorage = origStorage;
});

describe('itinerary domain edge lines (visa, plan.factory, route-optimizer, timezone, custom-place)', () => {
    it('covers visa-export synthetic return row and visa-en activity category fallbacks', () => {
        const docEn = visaExport.buildVisaItineraryDoc({
            id: 'v1',
            request: { origin: 'TP. Hồ Chí Minh', destination: 'Tokyo', departDate: '2026-06-01', returnDate: '2026-06-04', days: 4, adults: 2, children: 2 },
            flights: [{ id: 'f1', airline: 'Vietnam Airlines', flightNumber: 'VN300', departTime: '00:05', arriveTime: '08:00', cabin: 'Economy', selected: true }],
            returnFlights: [],
            hotels: [{ id: 'h1', name: 'Shinjuku Hotel', address: '1-1 Shinjuku', selected: true }],
            places: [],
            itinerary: []
        }, 'en');
        assert.equal(docEn.flights.length, 2);
        assert.equal(docEn.flights[1].legLabel, 'Return');

        const docBi = visaExport.buildVisaItineraryDoc({
            id: 'v2',
            request: { origin: 'Hà Nội', destination: 'Đà Nẵng', departDate: '2026-06-01', returnDate: '2026-06-03', days: 3, adults: 1, children: 0 },
            flights: [{ id: 'f1', airline: '', selected: true }],
            returnFlights: [],
            hotels: [],
            places: [],
            itinerary: []
        }, 'bilingual');
        assert.equal(docBi.flights[1].legLabel, 'Return / Chiều về');
        assert.equal(docBi.flights[1].airline, 'TBD');

        assert.match(visaEn.formatBlockActivityEn({ time: '09:00', place: 'Hotel A', dishOrActivity: 'Nhận phòng nghỉ ngơi', category: 'hotel' }, true, false), /check-in/i);
        assert.match(visaEn.formatBlockActivityEn({ time: '11:00', place: 'Hotel A', dishOrActivity: 'Trả phòng rời đi', category: 'hotel' }, false, true), /check-out/i);
        assert.match(visaEn.formatBlockActivityEn({ time: '08:00', place: 'Hotel A', dishOrActivity: 'Nghỉ ngơi tại khách sạn', category: 'hotel' }, false, false), /daily departure base/i);
        assert.match(visaEn.formatBlockActivityEn({ time: '14:00', place: 'Sân bay', dishOrActivity: 'Làm thủ tục nhập cảnh', category: 'airport' }, true, false), /arrival/i);
        assert.match(visaEn.formatBlockActivityEn({ time: '15:00', place: 'Sân bay', dishOrActivity: 'Bay về nước', category: 'airport' }, false, true), /return flight/i);
        assert.match(visaEn.formatBlockActivityEn({ time: '16:00', place: 'Sân bay', dishOrActivity: 'Trung chuyển sân bay', category: 'airport' }, false, false), /transfer/i);
        assert.match(visaEn.formatBlockActivityEn({ time: '12:00', place: 'Quán Phở', dishOrActivity: 'Thưởng thức món ngon', category: 'food' }, false, false), /culinary stop/i);
        assert.match(visaEn.formatBlockActivityEn({ time: '17:00', place: 'Bảo tàng', dishOrActivity: 'Tham quan di tích lịch sử', category: 'play' }, false, false), /cultural visit/i);
    });

    it('covers plan.factory EN manual trip, invalid date factor, route-optimizer 2-opt & returnToHotel, timezone fallbacks & custom hotel place', () => {
        const manualEn = planFactory.createManualTripPlan({
            origin: 'Hanoi', destination: 'Tokyo', departDate: '2026-07-01', returnDate: '2026-07-03', days: 3, adults: 2, children: 0
        }, 'en');
        assert.match(manualEn.summary, /Manual offline trip/);
        assert.equal(manualEn.checklist.length, 3);

        const badDatePlan = planFactory.createServerlessTripPlan({
            origin: 'UnknownOrigin', destination: 'UnknownDest', departDate: 'not-a-date', returnDate: 'not-a-date', days: 2, adults: 1, children: 0
        }, 'vi');
        assert.equal(badDatePlan.request.days, 2);

        // 2-opt crossing path improvement + returnToHotel
        const crossingPlaces = [
            { id: 'h1', name: 'Hotel', category: 'hotel', lat: 16.00, lng: 108.00, selected: true, days: [1] },
            { id: 'a1', name: 'P1', category: 'play', lat: 16.00, lng: 108.30, selected: true, days: [1] },
            { id: 'a2', name: 'P2', category: 'play', lat: 16.30, lng: 108.00, selected: true, days: [1] },
            { id: 'a3', name: 'P3', category: 'play', lat: 16.30, lng: 108.30, selected: true, days: [1] },
            { id: 'a4', name: 'P4', category: 'play', lat: 16.01, lng: 108.29, selected: true, days: [1] }
        ];
        const opt = routeOpt.optimizeTripRoutes(crossingPlaces, 1, { 1: { returnToHotel: true } });
        assert.equal(opt.routes[0].stops[opt.routes[0].stops.length - 1].id, 'h1');
        // Direct 2-opt call with crossing order
        const improved = routeOpt.optimizeDayStops(crossingPlaces[0], [crossingPlaces[3], crossingPlaces[1], crossingPlaces[2], crossingPlaces[4]]);
        assert.equal(improved.length, 5);

        // Timezone invalid IANA fallback & unknown city default
        assert.equal(tzHours.getTimeZoneOffsetMinutes('Invalid/Zone_XYZ', new Date('2026-05-01T12:00:00Z')), 420);
        const badClock = tzHours.getLocalClockInfo('Invalid/Zone_XYZ', 'en', new Date('2026-05-01T12:00:00Z'));
        assert.equal(typeof badClock.diffNote, 'string');
        assert.equal(tzCity.getDestinationTimeZone('ZZZ_No_Such_City_999'), 'Asia/Ho_Chi_Minh');

        // Custom hotel place in VI & EN
        const chVi = customPlace.createCustomPlace({ name: 'KS Mới', category: 'hotel', area: '', address: '', highlight: '', priceVnd: 1200000, day: 1 }, [], 'vi');
        assert.match(chVi.priceNote, /đêm/);
        assert.match(chVi.highlight, /Khách sạn/);
        const chEn = customPlace.createCustomPlace({ name: 'New Hotel', category: 'hotel', area: '', address: '', highlight: '', priceVnd: 1200000, day: 1 }, [], 'en');
        assert.match(chEn.priceNote, /night/);
        assert.match(chEn.highlight, /Custom hotel/);
    });
});

describe('hotel-filters, trip-edit.controller & hotel-map.element/base edge lines', () => {
    it('covers hotel-filters default returns and trip-edit.controller date/city validation', () => {
        const sample = [{ id: 'h1', name: 'Alpha', estimatedNightlyVnd: 1500000, stars: '4*', ratingScore: 8.5, roomType: 'Deluxe' }];
        const res = hotelFilters.filterAndSortHotels(sample, {
            star: 'all', budgetPreset: 'future_preset', bedType: 'future_bed', sort: 'recommended', quick: 'all'
        });
        assert.equal(res.length, 1);

        globalThis.document = { getElementById: () => null };
        const mkInput = value => ({ value, closest: () => null, nextElementSibling: null, ownerDocument: { createElement: () => ({ className: '', setAttribute() {}, textContent: '' }) }, insertAdjacentElement() {}, setAttribute() {}, removeAttribute() {}, focus() {}, scrollIntoView() {}, classList: { add() {}, remove() {} } });
        const form = { querySelectorAll: () => [] };
        const ctxInvalid = {
            _plan: { request: { origin: 'Hà Nội', destination: 'Đà Nẵng', departDate: '2026-05-05', returnDate: '2026-05-08', days: 4, adults: 2, children: 0 } },
            querySelector(sel) {
                if (sel === '#tp-inline-trip-form') return form;
                if (sel === '#tp-inline-origin') return mkInput('CustomOrigin');
                if (sel === '#tp-inline-dest') return mkInput('CustomDest');
                if (sel === '#tp-inline-depart-display') return mkInput('08/05/2026');
                if (sel === '#tp-inline-return-display') return mkInput('05/05/2026');
                if (sel === '#tp-inline-adults') return mkInput('2');
                return mkInput('0');
            }
        };
        assert.equal(tripEdit.TripEditMethods.prototype.applyInlineTripEdit.call(ctxInvalid), false);

        let dispatched = null;
        const ctxCustomSame = {
            _plan: {
                id: 'p1',
                request: { origin: 'CustomTown', destination: 'CustomBay', departDate: '2026-05-05', returnDate: '2026-05-08', days: 4, adults: 2, children: 0 },
                hotels: [], places: [], itinerary: [], flights: [], returnFlights: [],
                budget: { currency: 'VND', totalVnd: 0, perPersonVnd: 0, items: [] }
            },
            _inlineCal: { isOpen: true },
            _isEditingTripBar: true,
            querySelector(sel) {
                if (sel === '#tp-inline-trip-form') return form;
                if (sel === '#tp-inline-origin') return mkInput('CustomTown');
                if (sel === '#tp-inline-dest') return mkInput('CustomBay');
                if (sel === '#tp-inline-depart-display') return mkInput('05/05/2026');
                if (sel === '#tp-inline-return-display') return mkInput('07/05/2026');
                if (sel === '#tp-inline-adults') return mkInput('2');
                return mkInput('0');
            },
            getPlaces: () => [],
            buildTripHeadline: (d, dest) => `${d}d ${dest}`,
            buildTripSummary: () => 'summary',
            recalcFlightHotelBudget: p => p,
            dispatchEvent(ev) { dispatched = ev; }
        };
        assert.equal(tripEdit.TripEditMethods.prototype.applyInlineTripEdit.call(ctxCustomSame), true);
        assert.equal(dispatched.type, 'tp:inline-loading-update');
    });

    it('covers hotel-map hidden pane/page ID suffixing, offline empty state & far-center reset', async () => {
        Object.defineProperty(globalThis, 'navigator', { value: { onLine: false }, configurable: true, writable: true });
        const el = Object.create(hotelMapMod.HotelMapElement.prototype);
        el._hotels = [];
        el._focusedId = null;
        el._centerLat = 10.0;
        el._centerLng = 106.0;
        el._zoom = 13;
        el._width = 600;
        el._height = 400;
        el._destLat = 16.05;
        el._destLng = 108.22;
        el._destinationKey = 'danang';
        el._destinationCity = 'Đà Nẵng';
        el._priceDivisor = 1;
        el._renderSeq = 0;
        el._hasFitted = true;
        el._isAreaDirty = false;
        el._isDragging = false;
        el._hasDragMoved = false;
        el._offlineState = { cachedRange: null, isCacheChecked: true, isDownloading: false, percent: 0, completed: 0, total: 0, savedBytes: 0 };

        // Offline empty state markup
        assert.match(el.buildMarkup(), /tp-map-offline-empty/);

        // Hidden keep-alive pane + hidden background page ID suffixing during renderView
        const canonEl = { id: 'btn-x', dataset: { canonicalId: 'btn-x' } };
        const bgEl = { id: 'map-y', dataset: {} };
        const alreadySuffixed = { id: 'map-z--bg-timeline', dataset: {} };
        el.innerHTML = '';
        el.closest = sel => {
            if (sel.includes('keep-alive')) return { dataset: { keepAliveTab: 'stay' } };
            return { tagName: 'PAGE-ITINERARY' };
        };
        el.querySelectorAll = sel => {
            if (sel === '[data-canonical-id]') return [canonEl];
            if (sel === '[id]') return [bgEl, alreadySuffixed];
            return [];
        };
        el.bindEvents = () => {};
        el.renderView();
        assert.equal(canonEl.id, 'btn-x-stay');
        assert.equal(bgEl.id, 'map-y--bg-timeline');

        // setHotels with same destinationKey but center > 100km away resets view to destContext
        el.setHotels([], null, false, 1, { key: 'danang', city: 'Đà Nẵng', lat: 16.05, lng: 108.22 });
        assert.equal(el._centerLat, 16.05);

        // refreshCachedAreaStatus clamps zoom when cachedRange exists in offline mode
        const dn = tileBounds.latLngToTileXY(16.05, 108.22, 12);
        await tileCache.fetchAndCacheTile(12, dn.x, dn.y, {
            lang: 'vi',
            fetchFn: async () => ({ ok: true, blob: async () => new Blob(['ok']) })
        });
        el._zoom = 8;
        el._offlineState.isCacheChecked = false;
        el.refreshCachedAreaStatus(true);
        await new Promise(r => setTimeout(r, 20));
        assert.equal(el._zoom, 12);
    });
});
