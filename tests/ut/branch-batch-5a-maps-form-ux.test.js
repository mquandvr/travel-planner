const { describe, it, before, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const load = rel => loadTsModule(path.join(ROOT, rel));

let hotelMapMod;
let tripMapMod;
let tripEdit;
let offSchematic;
let trainRenderer;
let tripFormMod;
let datePicker;
let uxSvc;
let flightsHelper;
let routeOpt;
let themeReg;

const origDoc = globalThis.document;
const origWin = globalThis.window;
const origNav = globalThis.navigator;
const origRo = globalThis.ResizeObserver;
const origStorage = globalThis.localStorage;

before(async () => {
    hotelMapMod = await load('src/features/hotel/ui/hotel-map.element.ts');
    tripMapMod = await load('src/features/map/ui/trip-map.element.ts');
    tripEdit = await load('src/features/itinerary/ui/controllers/trip-edit.controller.ts');
    offSchematic = await load('src/features/map/ui/offline-schematic.renderer.ts');
    trainRenderer = await load('src/features/transport/ui/train-section.renderer.ts');
    tripFormMod = await load('src/features/trip-form/ui/trip-form.element.ts');
    datePicker = await load('src/features/trip-form/ui/date-range-picker.ts');
    uxSvc = await load('src/services/ux.service.ts');
    flightsHelper = await load('src/features/transport/ui/flights.helper.ts');
    routeOpt = await load('src/features/itinerary/domain/route-optimizer.ts');
    ({ ThemeRegistry: themeReg } = await load('src/core/index.ts'));
});

afterEach(() => {
    globalThis.document = origDoc;
    globalThis.window = origWin;
    if (origNav === undefined) delete globalThis.navigator;
    else Object.defineProperty(globalThis, 'navigator', { value: origNav, configurable: true, writable: true });
    globalThis.ResizeObserver = origRo;
    globalThis.localStorage = origStorage;
});

describe('remaining functions in hotel-map.base, trip-map.base, trip-edit, schematic, train-section & trip-form', () => {
    it('covers connectedCallback ResizeObserver + offline listeners on HotelMapElement and TripMapElement', async () => {
        const roCbs = [];
        globalThis.ResizeObserver = class { constructor(cb) { roCbs.push(cb); } observe() {} disconnect() {} };
        const winEvs = {};
        globalThis.window = { addEventListener(ev, fn) { (winEvs[ev] = winEvs[ev] || []).push(fn); }, removeEventListener() {}, dispatchEvent() {} };
        let docPtr = null;
        globalThis.document = { addEventListener(_ev, fn) { docPtr = fn; }, removeEventListener() {}, getElementById: () => null };

        for (const Cls of [hotelMapMod.HotelMapElement, tripMapMod.TripMapElement]) {
            const m = Object.create(Cls.prototype);
            m._hotels = [];
            m._data = { places: [], routes: [], activeDay: 0, focusedPlaceId: null };
            m._centerLat = 0; m._centerLng = 0; m._zoom = 13; m._width = 600; m._height = 400;
            m._destLat = null; m._destLng = null; m._renderSeq = 0;
            m._offlineState = { cachedRange: null, isCacheChecked: false, isDownloading: false, percent: 0, completed: 0, total: 0, savedBytes: 0 };
            m.dataset = {};
            m.innerHTML = ''; m.closest = () => null; m.querySelector = () => null; m.querySelectorAll = () => [];
            m.renderView = () => {};
            m.connectedCallback();
            // Exercise trip-map.base L101 centerLat===0 && centerLng===0 + setData focusedPlaceId transitions
            if (Cls === tripMapMod.TripMapElement) {
                assert.equal(m.getPrecachePoints().length, 0);
                m.setMapData({ places: [], routes: [], activeDay: 0, focusedPlaceId: 'x' });
                m.setMapData({ places: [], routes: [], activeDay: 0, focusedPlaceId: undefined });
            } else {
                // hotel-map.base L222 & L224 pointerdown handler
                m._focusedId = null;
                docPtr?.({ target: { closest: () => null } });
                m._focusedId = 'h1';
                docPtr?.({ target: { closest: () => ({}) } });
            }
            m.disconnectedCallback();
        }
        roCbs.forEach(cb => cb());
        (winEvs.online || []).forEach(fn => fn());
        assert.equal(roCbs.length, 2);
    });

    it('covers trip-edit sort comparator, offline-schematic empty routes, train-section fastest sort & trip-form calendar popover', () => {
        // trip-edit: p.days with >=2 distinct clamped values (hits .sort comparator), missing returnFlights/budget.items/days=0
        let dispatched = null;
        const mkIn = v => ({ value: v, closest: () => null, nextElementSibling: null, ownerDocument: { createElement: () => ({ className: '', setAttribute() {}, textContent: '' }) }, insertAdjacentElement() {}, setAttribute() {}, getAttribute: () => null, removeAttribute() {}, focus() {}, scrollIntoView() {}, classList: { add() {}, remove() {} } });
        const teCtx = {
            _plan: {
                id: 'te2',
                request: { origin: 'Hà Nội', destination: 'Đà Nẵng', departDate: '2026-06-01', returnDate: '2026-06-04', days: 0, adults: 2, children: 0 },
                flights: [], returnFlights: undefined, hotels: [],
                places: [
                    { id: 'ap1', name: 'AP', category: 'airport', day: 1, days: [1], selected: true },
                    { id: 'pl1', name: 'Multi', category: 'play', day: 3, days: [3, 1], selected: true }
                ],
                itinerary: [],
                budget: { currency: 'VND', totalVnd: 0, perPersonVnd: 0, items: undefined }
            },
            _inlineCal: { isOpen: false }, _isEditingTripBar: true,
            querySelector: s => {
                if (s === '#tp-inline-trip-form') return { querySelectorAll: () => [] };
                if (s === '#tp-inline-origin') return mkIn('Hà Nội');
                if (s === '#tp-inline-dest') return mkIn('Đà Nẵng');
                if (s === '#tp-inline-depart-display') return mkIn('01/06/2026');
                if (s === '#tp-inline-return-display') return mkIn('04/06/2026');
                if (s === '#tp-inline-adults') return mkIn('2');
                return null;
            },
            getPlaces() { return this._plan.places; },
            buildTripHeadline: (d, dest) => `${d} ${dest}`,
            buildTripSummary: () => 's',
            recalcFlightHotelBudget: p => p,
            dispatchEvent(ev) { dispatched = ev; }
        };
        assert.equal(tripEdit.TripEditMethods.prototype.applyInlineTripEdit.call(teCtx), true);
        assert.deepEqual(dispatched.detail.plan.places[1].days, [1, 3]);

        // offline-schematic: empty routes (hits L73 anonymous_7 & L112 & L142 long name > 22 chars & default w/h)
        const svg = offSchematic.renderOfflineRouteSchematic({
            places: [{ id: 'p1', name: 'A Very Long Landmark Name Exceeding 22 Chars', category: 'play', lat: 16.05, lng: 108.22, selected: true, days: [1] }],
            routes: [], activeDay: 0, focusedPlaceId: null, width: 0, height: 0
        });
        assert.match(svg, /…/);

        // train-section: >=2 visible trains hits fastestTrain .sort comparator + stations missing fallback + focusedTrain null
        const trHtml = trainRenderer.renderTrainsPanel({
            plan: { request: { origin: 'CustomTownA', destination: 'CustomTownB', departDate: '2026-06-01', returnDate: '2026-06-04', days: 4, adults: 2, children: 0 } },
            trains: [
                { id: 't1', trainCode: 'SE1', operator: 'VNR', trainType: 'regular', departTime: '06:00', arriveTime: '12:00', duration: '06h00m', seatClass: 'soft_seat', estimatedPriceVnd: 500000, selected: true, stopsCount: 1, departStation: 'A', arriveStation: 'B' },
                { id: 't2', trainCode: 'SE3', operator: 'VNR', trainType: 'high-speed', departTime: '08:00', arriveTime: '12:30', duration: '04h30m', seatClass: 'soft_seat', estimatedPriceVnd: 700000, selected: false, stopsCount: 0, departStation: 'A', arriveStation: 'B' }
            ],
            activeLeg: 'return', hasReturnLeg: true, expandedId: null, focusedTrainId: 'missing', isLoading: false, priceMode: 'group',
            state: { trainType: 'all', seatClass: 'all', timeWindow: 'all', sort: 'priceAsc', query: '' }
        });
        assert.match(trHtml, /SE3/);

        // trip-form bindCalendarEvents + date-range-picker popover buttons (getState, applyDates, rerender)
        const tf = Object.create(tripFormMod.TripFormElement.prototype);
        tf._state = { origin: 'Hà Nội', destination: 'Đà Nẵng', departDate: '2026-06-01', returnDate: '2026-06-04', days: 4, adults: 2, children: 0 };
        tf._cal = { isOpen: true, picking: 'depart', viewYear: 2026, viewMonth: 5 };
        const mkBtn = (ds = {}) => {
            const ls = {};
            return { dataset: ds, value: '', textContent: '', innerHTML: '', addEventListener(ev, fn) { (ls[ev] = ls[ev] || []).push(fn); }, fire(ev, e = {}) { (ls[ev] || []).forEach(fn => fn(e)); } };
        };
        const navBtn = mkBtn({ calNav: '' });
        const presetBtn = mkBtn({ calPreset: '' });
        const dayBtn1 = mkBtn({ calDate: '2026-06-10' });
        const dayBtn2 = mkBtn({ calDate: '2026-06-02' });
        const popover = {
            querySelector: () => mkBtn(),
            querySelectorAll: s => s === '[data-cal-nav]' ? [navBtn] : (s === '[data-cal-preset]' ? [presetBtn] : [dayBtn1, dayBtn2]),
            addEventListener() {}
        };
        const mkField = () => ({ value: '', classList: { remove() {}, add() {} }, removeAttribute() {}, getAttribute: () => null, closest: () => null, nextElementSibling: null });
        const tfMap = {
            '#tp-cal-popover': popover, '#tp-cal-host': { innerHTML: '' },
            '#tp-depart': mkField(), '#tp-return': mkField(),
            '#tp-depart-display': mkField(), '#tp-return-display': mkField(), '#tp-days': mkField()
        };
        tf.querySelector = s => tfMap[s] || null;
        tf.bindCalendarEvents();
        navBtn.fire('click');
        presetBtn.fire('click');
        tf._cal.picking = 'depart';
        dayBtn1.fire('click'); // picked > curReturn -> nextReturn = picked
        tf._cal.picking = 'depart';
        tfMap['#tp-return'].value = '2026-06-20';
        dayBtn2.fire('click'); // picked < curReturn -> nextReturn = curReturn
        assert.equal(tf._state.departDate, '2026-06-01');

        // date-range-picker render with today/past cells
        const now = new Date();
        const calHtml = datePicker.renderCalendarPopover({ isOpen: true, picking: 'depart', viewYear: now.getFullYear(), viewMonth: now.getMonth() }, '2026-06-01', '2026-06-04');
        assert.match(calHtml, /is-today/);
    });

    it('covers ux.service, flights.helper & route-optimizer edge branches', async () => {
        // ux.service WebKit UA, double settle, intent fallback, navigate default URL, hash default, theme label fallback
        Object.defineProperty(globalThis, 'navigator', { value: { userAgent: 'Mozilla/5.0 AppleWebKit/605.1.15 Safari/605.1.15' }, configurable: true, writable: true });
        globalThis.document = { startViewTransition: fn => { fn(); return { finished: Promise.resolve() }; } };
        let ran = 0;
        uxSvc.runViewTransition(() => { ran++; });
        assert.equal(ran, 1);

        const ls = new Map();
        globalThis.localStorage = { getItem: k => ls.get(k) ?? null, setItem: (k, v) => ls.set(k, String(v)), removeItem: k => ls.delete(k) };
        uxSvc.saveIntentState({});
        assert.equal(uxSvc.loadIntentState().lastPage, 'planner');

        let navFn = null;
        globalThis.window = {
            location: { href: 'https://example.test/#timeline', hash: '' },
            navigation: { addEventListener(_e, fn) { navFn = fn; }, removeEventListener() {} },
            addEventListener() {},
            removeEventListener() {}
        };
        const routes = [];
        const off1 = uxSvc.initNavigationSync(h => routes.push(h));
        navFn({ destination: {} });
        off1();

        let hashFn = null;
        globalThis.window = {
            location: { href: 'https://example.test/', hash: '' },
            addEventListener(e, fn) { if (e === 'hashchange') hashFn = fn; },
            removeEventListener() {}
        };
        const off2 = uxSvc.initNavigationSync(h => routes.push(h));
        hashFn();
        off2();
        assert.ok(routes.includes('#home'));

        themeReg.register({ id: 'nolabel', name: { vi: '', en: '' }, css: '/x.css', swatches: ['#000'] });
        const themes = uxSvc.listRegisteredThemes('en');
        assert.ok(themes.some(t => t.id === 'nolabel' && t.label === 'nolabel'));

        // flights.helper: invalid date, cabin/timeWindow filter, zero price sort, airlineCode option
        assert.equal(flightsHelper.formatLegDate('not-a-date', 'en'), 'not-a-date');
        assert.match(flightsHelper.buildLiveTripComUrl({ request: { origin: 'Hà Nội', destination: 'Đà Nẵng', departDate: '2026-06-01', returnDate: '2026-06-04', adults: 2, children: 0 } }, 'VN'), /airline=VN|trip\.com/);
        const fls = [
            { id: 'f1', airline: 'VN', departureTime: '08:00', cabin: 'Business', estimatedPriceVnd: 0 },
            { id: 'f2', airline: 'VJ', departureTime: '14:00', cabin: 'Economy', estimatedPriceVnd: 1500000 }
        ];
        const filt = flightsHelper.filterAndSortFlights(fls, { stops: 'all', timeWindow: 'morning', cabin: 'business', airlines: [], sort: 'priceAsc' });
        assert.equal(filt.length, 1);
        const sorted = flightsHelper.filterAndSortFlights(fls, { stops: 'all', timeWindow: 'all', cabin: 'all', airlines: [], sort: 'priceAsc' });
        assert.equal(sorted[0].id, 'f1');

        // route-optimizer: NaN day, totalDays=0, hotel day fallback
        assert.deepEqual(routeOpt.getPlaceDays({ id: 'p', days: [Number.NaN] }, 3), [1]);
        const r = routeOpt.optimizeTripRoutes([
            { id: 'h1', name: 'H1', category: 'hotel', lat: 16.05, lng: 108.22, selected: true, days: [1] },
            { id: 'h2', name: 'H2', category: 'hotel', lat: 16.06, lng: 108.23, selected: true, days: [2] }
        ], 0);
        assert.equal(r.routes.length, 1);
    });
});
