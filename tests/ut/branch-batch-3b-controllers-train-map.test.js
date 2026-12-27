const { describe, it, before, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const load = rel => loadTsModule(path.join(ROOT, rel));

let mapSections;
let planState;
let tripEdit;
let nbHydrate;
let trainRenderer;
let tripMapMod;
let biCatalog;
let setLanguage;

const origNav = globalThis.navigator;
const origFetch = globalThis.fetch;
const origDoc = globalThis.document;
const origWin = globalThis.window;
const origIdb = globalThis.indexedDB;
const origEl = globalThis.Element;
let activeMapEl = null;

before(async () => {
    mapSections = await load('src/features/itinerary/ui/renderers/itinerary-map-tab-sections.renderer.ts');
    planState = await load('src/features/itinerary/ui/controllers/plan-state.controller.ts');
    tripEdit = await load('src/features/itinerary/ui/controllers/trip-edit.controller.ts');
    nbHydrate = await load('src/features/notebook-bridge/infrastructure/notebook-hydration.service.ts');
    trainRenderer = await load('src/features/transport/ui/train-section.renderer.ts');
    tripMapMod = await load('src/features/map/ui/trip-map.element.ts');
    biCatalog = await load('src/services/bilingual-catalog.service.ts');
    ({ setLanguage } = await load('src/core/i18n/index.ts'));
});

afterEach(() => {
    activeMapEl?._precacheAbort?.abort();
    activeMapEl = null;
    biCatalog.clearBilingualCatalogCache();
    if (origNav === undefined) delete globalThis.navigator;
    else Object.defineProperty(globalThis, 'navigator', { value: origNav, configurable: true, writable: true });
    globalThis.fetch = origFetch;
    globalThis.document = origDoc;
    globalThis.window = origWin;
    globalThis.indexedDB = origIdb;
    globalThis.Element = origEl;
    setLanguage('vi');
});

describe('itinerary-map-tab-sections, train-section & trip-map.element edge branches', () => {
    it('covers late_night filter, bilingual catalog search, returnToHotel checked, train seat/price/leg branches & trip-map events', async () => {
        const cat = await biCatalog.syncDynamicBilingualCatalog('Đà Nẵng');
        biCatalog.patchCachedCatalogRegion('dining', cat.destinationKey, [
            { id: 'd1', name: { vi: 'Bún Chả', en: 'Grilled Pork Noodles' }, area: { vi: '', en: '' }, address: { vi: '', en: '' }, description: { vi: '', en: '' }, specialty: { vi: '', en: '' }, tags: { vi: [], en: [] } }
        ]);
        biCatalog.patchCachedCatalogRegion('attractions', cat.destinationKey, [
            { id: 'a1', name: { vi: 'Cầu Rồng', en: 'Dragon Bridge' }, area: { vi: '', en: '' }, address: { vi: '', en: '' }, description: { vi: '', en: '' }, tags: { vi: [], en: [] } }
        ]);
        const places = [
            { id: 'd1', name: 'Bún Chả', category: 'food', selected: true, days: [1] },
            { id: 'a1', name: 'Cầu Rồng', category: 'play', selected: true, days: [1] }
        ];
        const statusById = new Map([['d1', { code: 'open', isLateNight: true }], ['a1', { code: 'closed', isLateNight: false }]]);
        const filtered = mapSections.filterMapTabPlaces(places, {
            activeCategory: 'all', hoursFilter: 'late_night', query: 'Grilled Pork',
            statusById
        });
        assert.equal(filtered.length, 1);
        assert.equal(filtered[0].id, 'd1');

        const ctrlHtml = mapSections.renderMapDayRouteOptions(1, places, { returnToHotel: true });
        assert.match(ctrlHtml, /id="tp-day-return-hotel" checked/);

        // train-section.renderer: EN/VI, perPerson/group, return/outbound, focusedTrain, timeWindow, soft_seat & berth_4_vip
        const trainPlan = {
            request: { origin: 'Hà Nội', destination: 'Đà Nẵng', departDate: '2026-06-01', returnDate: '2026-06-04', days: 4, adults: 0, children: 0 }
        };
        const trains = [
            { id: 'se1', code: 'SE1', operator: 'VNR', trainType: 'regular', departTime: '06:00', arriveTime: '20:00', duration: '14h00m', seatClass: 'soft_seat', estimatedPriceVnd: 900000, selected: true, stopsCount: 2, departStation: 'Hà Nội', arriveStation: 'Đà Nẵng' },
            { id: 'se3', code: 'SE3', operator: 'VNR', trainType: 'high-speed', departTime: '19:00', arriveTime: '10:00', duration: '15h00m', seatClass: 'berth_4_vip', estimatedPriceVnd: 1500000, selected: false, stopsCount: 1, departStation: 'Hà Nội', arriveStation: 'Đà Nẵng' }
        ];
        setLanguage('en');
        const trEnRet = trainRenderer.renderTrainsPanel({
            plan: trainPlan, trains, activeLeg: 'return', hasReturnLeg: true, expandedId: null, isLoading: false, priceMode: 'perPerson',
            focusedTrainId: 'se1', state: { trainType: 'all', seatClass: 'soft_seat', timeWindow: 'morning', sort: 'priceAsc', query: '' }
        });
        assert.match(trEnRet, /value="soft_seat" selected/);
        setLanguage('vi');
        const trViOut = trainRenderer.renderTrainsPanel({
            plan: trainPlan, trains, activeLeg: 'outbound', hasReturnLeg: false, expandedId: null, isLoading: false, priceMode: 'perPerson',
            focusedTrainId: 'se3', state: { trainType: 'all', seatClass: 'berth_4_vip', timeWindow: 'custom_win', sort: 'priceAsc', query: '' }
        });
        assert.match(trViOut, /value="berth_4_vip" selected/);

        // trip-map.element: hidden page-planner suffix, single-stop route, pin drag skip, precache & clear buttons
        const tm = Object.create(tripMapMod.TripMapElement.prototype);
        tm._data = {
            places: [{ id: 'p1', name: 'Cầu Rồng', area: 'Hải Châu', category: 'play', lat: 16.06, lng: 108.22, selected: true, days: [1], bilingual: { name: { vi: 'Cầu Rồng', en: 'Dragon Bridge' }, area: { vi: 'Hải Châu', en: 'Hai Chau' } } }],
            routes: [{ day: 1, stops: [{ id: 'p1', name: 'Cầu Rồng', lat: 16.06, lng: 108.22 }], legs: [], totalDistanceKm: 0, totalDurationMin: 0 }],
            activeDay: 1, focusedPlaceId: 'p1', destinationCity: '', tripId: ''
        };
        tm._destLat = 16.06; tm._destLng = 108.22; tm._centerLat = 16.06; tm._centerLng = 108.22; tm._zoom = 11; tm._width = 600; tm._height = 400;
        tm._destinationKey = 'danang'; tm._renderSeq = 0; tm._isDragging = false; tm._hasDragMoved = false;
        tm._offlineState = { cachedRange: { minZoom: 11, maxZoom: 14, count: 2, totalBytes: 100 }, isCacheChecked: true, isDownloading: false, percent: 0, completed: 0, total: 0, savedBytes: 0 };
        const bgEl = { id: 'm1', dataset: {} };
        const bgDone = { id: 'm2--bg-planner', dataset: {} };
        const listeners = {};
        const mkBtn = (ds = {}) => ({ dataset: ds, addEventListener(ev, fn) { listeners[ds.pinId || ds.id] = fn; } });
        const pinBtn = mkBtn({ pinId: 'p1' });
        const dlBtn = mkBtn({ id: 'dl' });
        const clrBtn = mkBtn({ id: 'clr' });
        tm.innerHTML = '';
        tm.closest = sel => sel.includes('page-planner') ? { tagName: 'PAGE-PLANNER' } : null;
        tm.querySelectorAll = sel => {
            if (sel === '[id]') return [bgEl, bgDone];
            if (sel === '[data-pin-id]') return [pinBtn];
            return [];
        };
        tm.querySelector = sel => {
            if (sel.includes('btn-map-offline-dl')) return dlBtn;
            if (sel.includes('btn-map-offline-clear')) return clrBtn;
            return null;
        };
        tm.dispatchEvent = () => true;
        globalThis.Element = class {};
        tm.renderView();
        assert.equal(bgEl.id, 'm1--bg-planner');
        tm._hasDragMoved = true;
        listeners.p1({ stopPropagation() {} });
        tm._hasDragMoved = false;
        listeners.p1({ stopPropagation() {} });
        globalThis.document = { getElementById: () => null };
        globalThis.fetch = async () => ({ ok: false, status: 503 });
        activeMapEl = tm;
        tm._precacheAbort = new AbortController();
        listeners.dl({ stopPropagation() {} });
        tm._precacheAbort?.abort();
        listeners.clr({ stopPropagation() {} });
        await new Promise(r => setTimeout(r, 25));
    });
});

describe('plan-state.controller, trip-edit.controller & notebook-hydration edge branches', () => {
    it('covers plan-state days/budget sync, trip-edit returnFlights/trains/places clamping & notebook-hydration abort/image/store failures', async () => {
        // plan-state.controller
        let rendered = 0;
        const psCtx = {
            _plan: { id: 'ps1', request: { origin: '', destination: '', departDate: '', returnDate: '', days: 2, adults: 1, children: 0 }, hotels: undefined, places: undefined, itinerary: [] },
            _activeTab: 'days',
            _activeCategory: 'selected',
            _routes: [{ day: 1 }],
            _hotelCache: { resetForDestination() {} },
            _hotelDestKey: '',
            _isEditingTripBar: false,
            _inlineCal: { isOpen: false },
            renderView() { rendered++; },
            persistPlan(p) { this._plan = p; },
            recomputeRoutes: planState.PlanStateMethods.prototype.recomputeRoutes,
            getPlaces: planState.PlanStateMethods.prototype.getPlaces,
            resolveDestinationCoords() {},
            invalidateVisibleMaps() {},
            syncSavedPlanMeta() {},
            abortPendingSearches() {},
            resetTransientUiState() {},
            sanitizePlanCoordsForCity: p => p,
            ensureReturnAirportPlace: p => p,
            recalcFlightHotelBudget: p => p,
            refreshWeather: () => Promise.resolve(),
            dispatchEvent() {}
        };
        assert.deepEqual(psCtx.getPlaces(), []);
        psCtx.recomputeRoutes();
        assert.deepEqual(psCtx._routes, []);
        planState.PlanStateMethods.prototype.setPlan.call(psCtx, psCtx._plan, true);
        assert.ok(rendered >= 1);

        // trip-edit.controller with returnFlights, trains, returnTrains, hotel nightly=0, airport return & clamped places
        let dispatched = null;
        const mkIn = v => ({ value: v, closest: () => null, nextElementSibling: null, ownerDocument: { createElement: () => ({ className: '', setAttribute() {}, textContent: '' }) }, insertAdjacentElement() {}, setAttribute() {}, removeAttribute() {}, focus() {}, scrollIntoView() {}, classList: { add() {}, remove() {} } });
        const teCtx = {
            _plan: {
                id: 'te1',
                request: { origin: 'Hà Nội', destination: 'Đà Nẵng', departDate: '2026-06-01', returnDate: '2026-06-04', days: 4, adults: 2, children: 0, hotelRooms: 1 },
                flights: [{ id: 'f1', estimatedPriceVnd: 1_000_000 }],
                returnFlights: [{ id: 'rf1', estimatedPriceVnd: 1_000_000 }],
                trains: [{ id: 't1', estimatedPriceVnd: 500_000 }],
                returnTrains: [{ id: 'rt1', estimatedPriceVnd: 500_000 }],
                hotels: [{ id: 'h1', estimatedNightlyVnd: 0, totalEstimatedVnd: 900_000 }],
                places: [
                    { id: 'ap1', name: 'Airport', category: 'airport', day: 4, days: [4], selected: false },
                    { id: 'pl1', name: 'Spot', category: 'play', day: 4, days: [4, 2], selected: true },
                    { id: 'pl2', name: 'Spot2', category: 'food', day: 0, selected: false }
                ],
                itinerary: [],
                budget: { currency: 'VND', totalVnd: 0, perPersonVnd: 0, items: [{ label: 'Di chuyển', amountVnd: 300_000 }] }
            },
            _inlineCal: { isOpen: true },
            _isEditingTripBar: true,
            querySelector: s => {
                if (s === '#tp-inline-trip-form') return { querySelectorAll: () => [] };
                if (s === '#tp-inline-origin') return mkIn('Hà Nội');
                if (s === '#tp-inline-dest') return mkIn('Đà Nẵng');
                if (s === '#tp-inline-depart-display') return mkIn('01/06/2026');
                if (s === '#tp-inline-return-display') return mkIn('02/06/2026');
                if (s === '#tp-inline-adults') return mkIn('3');
                return null;
            },
            getPlaces() { return this._plan.places; },
            buildTripHeadline: (d, dest) => `${d}d ${dest}`,
            buildTripSummary: () => 'sum',
            recalcFlightHotelBudget: p => p,
            dispatchEvent(ev) { dispatched = ev; }
        };
        assert.equal(tripEdit.TripEditMethods.prototype.applyInlineTripEdit.call(teCtx), true);
        assert.equal(dispatched.detail.plan.returnFlights[0].estimatedPriceVnd, 1_500_000);

        // notebook-hydration: default resolvePlaceRealImage path, geocode rejection, hotel upsert & abort
        Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true, writable: true });
        globalThis.fetch = async () => ({ ok: true, json: async () => ({ query: { pages: { '1': { title: 'Dragon Bridge Da Nang', imageinfo: [{ url: 'https://upload.wikimedia.org/wikipedia/commons/1/11/Dragon_Bridge_Da_Nang.jpg' }] } } } }) });
        const nbPlan = { id: 'nb1', request: { destination: 'Đà Nẵng', days: 3, adults: 2, children: 0 }, hotels: [], places: [], itinerary: [], flights: [], sources: [] };
        const draft = {
            flights: [],
            returnFlights: [],
            trains: [],
            returnTrains: [],
            hotels: [{ id: 'nh1', name: { vi: 'Sala Hotel', en: 'Sala Hotel' }, area: { vi: 'Sơn Trà', en: 'Son Tra' }, address: { vi: '10 Võ Nguyên Giáp', en: '10 Vo Nguyen Giap' }, description: { vi: '', en: '' }, amenities: { vi: [], en: [] }, rating: 9.0, stars: '4', estimatedNightlyVnd: 1_200_000, lat: 16.06, lng: 108.24, hasValidImage: false, signatureItems: { vi: [], en: [] } }],
            foods: [{ id: 'nd1', name: { vi: 'Cầu Rồng Cafe', en: 'Dragon Bridge' }, area: { vi: 'Hải Châu', en: 'Hai Chau' }, address: { vi: '1 Bạch Đằng', en: '1 Bach Dang' }, description: { vi: 'View đẹp', en: 'Nice view' }, category: 'food', lat: Number.NaN, lng: Number.NaN, hasValidImage: false, signatureItems: { vi: ['Cà phê'], en: ['Coffee'] } }],
            activities: [],
            sources: []
        };
        const hydRes = await nbHydrate.hydrateNotebookImport(nbPlan, draft, { lang: 'vi', mode: 'replace' }, {
            geocodeFn: async () => { throw new Error('geo fail'); }
        });
        assert.ok(hydRes.plan);
        const ac = new AbortController();
        ac.abort();
        const abRes = await nbHydrate.hydrateNotebookImport(nbPlan, draft, { lang: 'vi', mode: 'fill_missing', signal: ac.signal }, {});
        assert.ok(abRes.plan);
    });
});
