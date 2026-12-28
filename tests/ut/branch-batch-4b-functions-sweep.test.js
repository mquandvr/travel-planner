const { describe, it, before, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const load = rel => loadTsModule(path.join(ROOT, rel));

let planFactory;
let osmNorm;
let osmApi;
let tzHours;
let planStateHelper;
let planStateCtrl;
let hotelMapMod;
let tripMapMod;
let tripFormMod;
let hotelArea;
let itinExport;
let cloudDb;
let placeImg;
let appSelect;
let mediaGallery;

const origFetch = globalThis.fetch;
const origNav = globalThis.navigator;
const origDoc = globalThis.document;
const origWin = globalThis.window;
const origResizeObs = globalThis.ResizeObserver;
const origWarn = console.warn;

before(async () => {
    planFactory = await load('src/features/itinerary/domain/plan.factory.ts');
    osmNorm = await load('src/features/itinerary/infrastructure/osm-destination.normalize.helper.ts');
    osmApi = await load('src/features/itinerary/infrastructure/osm-places.api.ts');
    tzHours = await load('src/features/itinerary/domain/timezone-hours.helper.ts');
    planStateHelper = await load('src/features/itinerary/ui/controllers/plan-state.helper.ts');
    planStateCtrl = await load('src/features/itinerary/ui/controllers/plan-state.controller.ts');
    hotelMapMod = await load('src/features/hotel/ui/hotel-map.element.ts');
    tripMapMod = await load('src/features/map/ui/trip-map.element.ts');
    tripFormMod = await load('src/features/trip-form/ui/trip-form.element.ts');
    hotelArea = await load('src/features/hotel/infrastructure/hotel-area-source.helper.ts');
    itinExport = await load('src/features/itinerary/domain/itinerary-export.ts');
    cloudDb = await load('src/services/cloud-db.service.ts');
    placeImg = await load('src/services/place-image.helper.ts');
    appSelect = await load('src/components/app-select.ts');
    mediaGallery = await load('src/common/ui/trip-media-gallery.ts');
});

afterEach(() => {
    cloudDb.resetCloudSyncDiffCache();
    globalThis.fetch = origFetch;
    if (origNav === undefined) delete globalThis.navigator;
    else Object.defineProperty(globalThis, 'navigator', { value: origNav, configurable: true, writable: true });
    globalThis.document = origDoc;
    globalThis.window = origWin;
    globalThis.ResizeObserver = origResizeObs;
    console.warn = origWarn;
});

describe('remaining functions & branches in plan.factory, osm, timezone, export, cloud-db & place-image', () => {
    it('covers plan.factory defaults, osm normalize/api branches, half-hour timezone diff & plan-state.helper', async () => {
        // plan.factory invalid date, empty origin/dest, days=0, weekend/weekday price factor
        const m1 = planFactory.createManualTripPlan({ origin: '', destination: '', departDate: 'bad', returnDate: 'bad', days: 0, adults: 1, children: 0 }, 'en');
        assert.equal(m1.request.days, 3);
        const s1 = planFactory.createServerlessTripPlan({ origin: '', destination: '', departDate: '2026-06-03', returnDate: '2026-06-05', days: 0, adults: 1, children: 0 }, 'en');
        assert.equal(s1.request.days, 4);
        const s2 = planFactory.createServerlessTripPlan({ origin: 'Hà Nội', destination: 'Đà Nẵng', departDate: '2026-06-06', returnDate: '2026-06-07', days: 2, adults: 1, children: 0 }, 'vi');
        assert.ok(s2.flights.length > 0);

        // osm-destination.normalize: missing tags, short name, bad coords, duplicate, cuisine EN, image URL
        const norm = osmNorm.normalizeOsmDestinationElements([
            { id: 1, type: 'node', lat: 16.05, lon: 108.22 },
            { id: 2, type: 'node', lat: 16.05, lon: 108.22, tags: { name: 'A' } },
            { id: 3, type: 'node', lat: 'bad', lon: 108.22, tags: { name: 'No Coord' } },
            { id: 4, type: 'node', lat: 16.05, lon: 108.22, tags: { name: 'Pho Spot', amenity: 'restaurant', cuisine: 'vietnamese;noodle', image: 'https://img.test/pho.jpg' } },
            { id: 5, type: 'node', lat: 16.05, lon: 108.22, tags: { name: 'Pho Spot', amenity: 'restaurant' } },
            { id: 6, type: 'node', lat: 16.06, lon: 108.23, tags: { name: 'Mystery Monument', historic: 'monument' } }
        ], 'Da Nang', 2, 1, 1, 'en');
        assert.ok(norm.places.length >= 2);
        assert.equal(norm.places[0].images[0], 'https://img.test/pho.jpg');

        // osm-places.api: aborted fetchHotelsInBounds & searchPlacesInCity sparse item
        Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true, writable: true });
        const ac = new AbortController();
        ac.abort();
        const abHotels = await osmApi.fetchHotelsInBounds({ south: 16, north: 16.1, west: 108.1, east: 108.3 }, 'Da Nang', 1, 1, 'en', ac.signal);
        assert.equal(abHotels.isAborted, true);

        globalThis.fetch = async () => ({
            ok: true,
            json: async () => ([
                { lat: '16.05', lon: '108.22', display_name: '' }
            ])
        });
        const nomPlaces = await osmApi.searchPlacesInCity('Cafe', 'Da Nang', 16.05, 108.22, 'en');
        assert.equal(nomPlaces.length, 1);

        // timezone-hours: half-hour offset (Asia/Kolkata = UTC+5:30 -> 1.5h behind VN) + invalid range + empty tz
        const clkIn = tzHours.getLocalClockInfo('Asia/Kolkata', 'en', new Date('2026-05-01T12:00:00Z'));
        assert.match(clkIn.diffNote, /1\.5/);
        assert.match(tzHours.formatMapLocalClock('Mumbai', 'vi', new Date('2026-05-01T12:00:00Z')), /1\.5|Mumbai/);
        assert.equal(tzHours.checkOpeningStatus('bad-range; 08:00-22:00', '', '10:00', 'vi').code, 'open');

        // plan-state.helper: missing destSeed, non-array places, invalid coords, no changes, itinerary sync
        const psUnchanged = planStateHelper.sanitizePlanCoordsForCity({ request: { destination: 'UnknownXYZ', days: 0 }, places: undefined, itinerary: undefined });
        assert.ok(psUnchanged);
        const psInvalid = planStateHelper.sanitizePlanCoordsForCity({ request: { destination: 'Đà Nẵng', days: 1 }, places: [{ id: 'p1', name: 'Bad', lat: Number.NaN, lng: Number.NaN }], itinerary: [{ day: 1, blocks: [{ place: 'Bad' }] }] });
        assert.equal(psInvalid.places.length, 1);
        assert.ok(planStateHelper.ensureReturnAirportPlace({ request: { destination: 'Đà Nẵng', days: 0 }, places: undefined }));
    });

    it('covers remaining functions in hotel-area, itinerary-export, cloud-db, place-image, plan-state, hotel-map, trip-map & trip-form', async () => {
        // hotel-area-source fetchOverpassWithFallback default doFetch (L130)
        globalThis.fetch = async () => ({ ok: false, json: async () => ({}) });
        assert.equal(await hotelArea.fetchOverpassWithFallback('[out:json];out;'), null);

        // itinerary-export XLSX selected playPlaces reduce (L257 anonymous_33)
        const xlsx = itinExport.buildGoogleSheetXlsx({
            id: 'x1', headline: 'X', request: { origin: 'A', destination: 'B', departDate: '2026-06-01', returnDate: '2026-06-02', days: 2, adults: 2, children: 0 },
            flights: [], hotels: [], itinerary: [], budget: { currency: 'VND', totalVnd: 0, perPersonVnd: 0, items: [] }, checklist: [],
            places: [{ id: 'p1', name: 'Park', category: 'play', selected: true, priceVnd: 200000 }]
        });
        assert.ok(xlsx.length > 100);

        // cloud-db text().catch() on push (L205) and pull (L231)
        console.warn = () => {};
        globalThis.fetch = async () => ({ ok: false, status: 502, statusText: 'BadGW', text: async () => { throw new Error('stream err'); } });
        assert.equal(await cloudDb.pushTripsToCloud([{ id: 'c1', request: { destination: 'A', days: 1 }, hotels: [], places: [], itinerary: [], flights: [] }]), false);
        assert.equal(await cloudDb.pullTripsFromCloud(), null);

        // place-image enrichPlacesWithRealImages merging existing images + resolved urls (L227 anonymous_14)
        Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true, writable: true });
        const mergedPlaces = await placeImg.enrichPlacesWithRealImages([
            { id: 'p1', name: 'Dragon Bridge', category: 'play', imageUrl: 'https://a.test/1.jpg', images: ['https://a.test/1.jpg'] }
        ], 'Da Nang', { p1: { image: 'File:Dragon_Bridge_Da_Nang.jpg' } }, {
            targetCount: 2,
            fetchFn: async () => ({ ok: true, json: async () => ({ query: { pages: { '1': { imageinfo: [{ url: 'https://upload.wikimedia.org/wikipedia/commons/1/11/Dragon_Bridge_Da_Nang.jpg' }] } } } }) })
        });
        assert.equal(mergedPlaces[0].images.length, 2);

        // plan-state.controller syncDynamicBilingualCatalog .catch() (L151 anonymous_11)
        const psCtx = {
            _plan: { id: 'ps2', request: { origin: 'Hà Nội', destination: 'Đà Nẵng', departDate: '2026-06-01', returnDate: '2026-06-02', days: 2, adults: 2, children: 0 }, hotels: [], places: [], itinerary: [] },
            _activeTab: 'budget', _activeCategory: 'food', _routes: [], _hotelCache: { resetForDestination() {} },
            renderView() {
                // Swap _plan with a throwing getter for request so localizePlanFromCatalog rejects inside .then()
                Object.defineProperty(this._plan, 'flights', { get() { throw new Error('localize boom'); }, configurable: true });
            },
            persistPlan(p) { this._plan = p; }, recomputeRoutes() {}, getPlaces: () => [],
            resolveDestinationCoords() {}, invalidateVisibleMaps() {}, syncSavedPlanMeta() {}, abortPendingSearches() {},
            resetTransientUiState() {}, sanitizePlanCoordsForCity: p => p, ensureReturnAirportPlace: p => p,
            recalcFlightHotelBudget: p => p, dispatchEvent() {},
            refreshWeather: () => Promise.resolve()
        };
        planStateCtrl.PlanStateMethods.prototype.setPlan.call(psCtx, psCtx._plan, true);
        await new Promise(r => setTimeout(r, 20));

        // hotel-map & trip-map ResizeObserver + attachMapOfflineListeners + hydrateMapTileImages callbacks
        const roCbs = [];
        globalThis.ResizeObserver = class { constructor(cb) { roCbs.push(cb); } observe() {} disconnect() {} };
        const winEvs = {};
        globalThis.window = { addEventListener(ev, fn) { (winEvs[ev] = winEvs[ev] || []).push(fn); }, removeEventListener() {}, dispatchEvent() {} };
        globalThis.document = { addEventListener() {}, removeEventListener() {}, getElementById: () => null };
        for (const Cls of [hotelMapMod.HotelMapElement, tripMapMod.TripMapElement]) {
            const m = Object.create(Cls.prototype);
            m._hotels = []; m._data = { places: [], routes: [], activeDay: 0, focusedPlaceId: null };
            m._centerLat = 16.05; m._centerLng = 108.22; m._zoom = 13; m._width = 600; m._height = 400;
            m._destLat = 16.05; m._destLng = 108.22; m._renderSeq = 0;
            m._offlineState = { cachedRange: null, isCacheChecked: false, isDownloading: false, percent: 0, completed: 0, total: 0, savedBytes: 0 };
            m.innerHTML = ''; m.closest = () => null; m.querySelector = () => null; m.bindEvents = () => {};
            m.querySelectorAll = sel => sel.includes('tp-map-tile') ? [{ dataset: { tileZ: '12', tileX: '1', tileY: '1' }, hidden: true, src: '', getAttribute: () => null, addEventListener() {} }] : [];
            m.onMount();
            m.renderView();
        }
        roCbs.forEach(cb => cb());
        (winEvs.online || []).forEach(fn => fn());
        await new Promise(r => setTimeout(r, 15));

        // trip-form bindCalendarEvents callbacks (getState/applyDates/rerender) + returnDisplay click + submit fallback error
        const tf = Object.create(tripFormMod.TripFormElement.prototype);
        tf._state = { origin: 'Hà Nội', destination: 'Đà Nẵng', departDate: '2026-06-01', returnDate: '2026-06-04', days: 4, adults: 2, children: 0 };
        tf._cal = { isOpen: true, picking: 'depart', viewYear: 2026, viewMonth: 5 };
        const mkEl = (val = '') => {
            const ls = {};
            return {
                value: val, textContent: '', innerHTML: '', hidden: false, disabled: false, dataset: {},
                classList: { toggle() {}, add() {}, remove() {} },
                closest: () => null, querySelectorAll: () => [],
                addEventListener(ev, fn) { (ls[ev] = ls[ev] || []).push(fn); },
                fire(ev, e = {}) { (ls[ev] || []).forEach(fn => fn(e)); },
                setAttribute() {}, getAttribute: () => null, removeAttribute() {}, nextElementSibling: null,
                ownerDocument: { createElement: () => ({ className: '', setAttribute() {}, textContent: '' }) },
                insertAdjacentElement() {}, focus() {}, scrollIntoView() {}
            };
        };
        const tfNodes = {
            '#tp-trip-form': mkEl(), '#tp-origin': mkEl(''), '#tp-destination': mkEl(''),
            '#tp-depart': mkEl('2026-06-01'), '#tp-return': mkEl('2026-06-04'),
            '#tp-depart-display': mkEl('01/06/2026'), '#tp-return-display': mkEl('04/06/2026'),
            '#tp-days': mkEl('4'), '#btn-submit-trip': mkEl(), '#tp-form-error': mkEl(), '#tp-cal-host': mkEl()
        };
        const rootListeners = {};
        tf.querySelector = s => tfNodes[s] || null;
        tf.querySelectorAll = () => [];
        tf.addEventListener = (ev, fn) => { (rootListeners[ev] = rootListeners[ev] || []).push(fn); };
        tf.bindEvents();
        tf.bindCalendarEvents();
        tfNodes['#tp-return-display'].fire('click');
        assert.equal(tf._cal.picking, 'return');
        // Click a calendar day inside bindCalendarPopover -> invokes getState, applyDates, rerender
        (rootListeners.click || []).forEach(fn => fn({ target: { closest: sel => sel === '[data-cal-day]' ? { dataset: { calDay: '2026-06-05' } } : null } }));
        // Submit with invalid state -> hits errBox textContent fallback
        tfNodes['#tp-trip-form'].fire('submit', { preventDefault() {} });
        assert.ok(tfNodes['#tp-form-error'].textContent.length > 0);
    });
});
