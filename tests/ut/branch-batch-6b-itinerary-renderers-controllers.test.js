const { describe, it, before, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const load = rel => loadTsModule(path.join(ROOT, rel));

let imgSync;
let weatherSim;
let tzHours;
let routeHelper;
let visaEn;
let visaExport;
let visaRows;
let filterCollapse;
let keepAlive;
let mapTab;
let mapSections;
let planStateHelper;
let planStateCtrl;
let staySteps;
let itinSections;
let setLanguage;

const origFetch = globalThis.fetch;
const origNav = globalThis.navigator;
const origDoc = globalThis.document;

before(async () => {
    imgSync = await load('src/features/itinerary/ui/controllers/place-image-sync.controller.ts');
    weatherSim = await load('src/features/itinerary/domain/weather-simulation.helper.ts');
    tzHours = await load('src/features/itinerary/domain/timezone-hours.helper.ts');
    routeHelper = await load('src/features/itinerary/domain/route.helper.ts');
    visaEn = await load('src/features/itinerary/domain/visa-en.helper.ts');
    visaExport = await load('src/features/itinerary/domain/visa-export.helper.ts');
    visaRows = await load('src/features/itinerary/domain/visa-export-rows.helper.ts');
    filterCollapse = await load('src/features/itinerary/ui/bindings/filter-collapse.helper.ts');
    keepAlive = await load('src/features/itinerary/ui/controllers/keep-alive.helper.ts');
    mapTab = await load('src/features/itinerary/ui/renderers/itinerary-map-tab.renderer.ts');
    mapSections = await load('src/features/itinerary/ui/renderers/itinerary-map-tab-sections.renderer.ts');
    planStateHelper = await load('src/features/itinerary/ui/controllers/plan-state.helper.ts');
    planStateCtrl = await load('src/features/itinerary/ui/controllers/plan-state.controller.ts');
    staySteps = await load('src/features/itinerary/ui/renderers/itinerary-stay-steps.renderer.ts');
    itinSections = await load('src/features/itinerary/ui/renderers/itinerary-sections.renderer.ts');
    ({ setLanguage } = await load('src/core/i18n/index.ts'));
});

afterEach(() => {
    globalThis.fetch = origFetch;
    if (origNav === undefined) delete globalThis.navigator;
    else Object.defineProperty(globalThis, 'navigator', { value: origNav, configurable: true, writable: true });
    globalThis.document = origDoc;
    setLanguage('vi');
});

describe('place-image-sync, weather-simulation, timezone, route & visa remaining branches', () => {
    it('covers place-image-sync mid-flight plan change, category sort & undefined arrays', async () => {
        Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true, writable: true });
        let callIdx = 0;
        const view = {
            _plan: {
                id: 'sync-1',
                request: { destination: 'Đà Nẵng', days: 1 },
                places: [
                    { id: 'p1', name: 'My Khe', category: 'play', imageUrl: '', images: undefined },
                    { id: 'p2', name: 'Pho', category: 'food', imageUrl: '', images: undefined }
                ],
                hotels: [{ id: 'h1', name: 'Sala', imageUrl: '', images: undefined }],
                itinerary: [{ day: 1, blocks: undefined }]
            },
            getPlaces() { return this._plan.places; },
            persistPlan(p) { this._plan = p; },
            recomputeRoutes() {},
            renderView() {}
        };
        globalThis.fetch = async () => {
            callIdx++;
            if (callIdx === 2) view._plan = { ...view._plan, id: 'sync-changed' };
            return { ok: true, json: async () => ({ query: { pages: { '1': { title: 'My Khe Beach Da Nang', imageinfo: [{ url: 'https://upload.wikimedia.org/wikipedia/commons/1/11/My_Khe_Beach_Da_Nang.jpg' }] } } } }) };
        };
        await imgSync.enrichMissingPlanImages(view, 'food');

        // Single-place enrich when plan changes mid-flight
        view._plan = { id: 'sp-1', request: { destination: 'Đà Nẵng', days: 1 }, places: [{ id: 'px', name: 'My Khe Beach', category: 'play', imageUrl: '', images: [] }], hotels: [], itinerary: [] };
        globalThis.fetch = async () => {
            view._plan = { ...view._plan, id: 'sp-2' };
            return { ok: true, json: async () => ({ query: { pages: { '1': { title: 'My Khe Beach Da Nang', imageinfo: [{ url: 'https://upload.wikimedia.org/wikipedia/commons/1/11/My_Khe_Beach_Da_Nang.jpg' }] } } } }) };
        };
        await imgSync.enrichSinglePlaceImage(view, 'px');
        assert.equal(view._plan.id, 'sp-2');
    });

    it('covers weather-simulation VI flat variation, midnight timezone, route periods & visa-en/export edges', () => {
        const flat = [
            { date: '2026-05-01', minC: 20, maxC: 25, rainProb: undefined, condition: 'Mây', icon: '☁️' },
            { date: '2026-05-02', minC: 20, maxC: 25, rainProb: undefined, condition: 'Mây', icon: '☁️' }
        ];
        const variedDays = [
            { date: '2026-05-01', minC: 18, maxC: 25, rainProb: 10, condition: 'Nắng', icon: '☀️' },
            { date: '2026-05-02', minC: 22, maxC: 30, rainProb: 60, condition: 'Mưa', icon: '🌧' }
        ];
        // Non-flat destination + flat origin in VI
        const r1 = weatherSim.ensureVariedTripWeather({
            destination: { city: 'A', avgMinC: 20, avgMaxC: 28, currentTempC: 24, currentCondition: 'Nắng', currentIcon: '☀️', days: variedDays },
            origin: { city: 'B', avgMinC: 20, avgMaxC: 25, currentTempC: 22, currentCondition: 'Mây', currentIcon: '☁️', days: flat }
        }, { destination: 'A', origin: 'B', destLat: 16, originLat: 21, departDate: '2026-05-01', returnDate: '2026-05-02', lang: 'vi' });
        assert.equal(r1.hasChanged, true);

        // Flat destination + non-flat origin
        const r2 = weatherSim.ensureVariedTripWeather({
            destination: { city: 'A', avgMinC: 20, avgMaxC: 25, currentTempC: 22, currentCondition: 'Mây', currentIcon: '☁️', days: flat },
            origin: { city: 'B', avgMinC: 20, avgMaxC: 28, currentTempC: 24, currentCondition: 'Nắng', currentIcon: '☀️', days: variedDays }
        }, { destination: 'A', origin: 'B', destLat: 16, originLat: 21, departDate: '2026-05-01', returnDate: '2026-05-02', lang: 'vi' });
        assert.equal(r2.hasChanged, true);

        // Midnight UTC -> en-GB hour === 24 branch
        const midnight = new Date('2026-05-01T00:15:00Z');
        assert.equal(tzHours.getTimeZoneOffsetMinutes('UTC', midnight), 0);
        assert.equal(tzHours.getLocalClockInfo('UTC', 'en', midnight).hour, 0);

        // route.helper: invalid departDate, afternoon/evening EN, unparseable prevBlock time & area carry-over
        const built = routeHelper.buildItineraryFromRoutes(
            {
                id: 'r1',
                request: { destination: 'Đà Nẵng', departDate: '', returnDate: '', days: 2, adults: 2, children: 0 },
                hotels: [], places: [], flights: [],
                itinerary: [{ day: 1, date: '', title: 'D1', blocks: [{ placeId: 's2', time: 'bad', place: 'Stop2', area: 'OldArea' }] }]
            },
            [{
                day: 1,
                stops: [
                    { id: 's1', name: 'Stop1', category: 'play', lat: 16.05, lng: 108.22, area: 'A' },
                    { id: 's2', name: 'Stop2', category: 'play', lat: 16.06, lng: 108.23, area: '' },
                    { id: 's3', name: 'Stop3', category: 'play', lat: 16.07, lng: 108.24, area: 'B' },
                    { id: 's4', name: 'Stop4', category: 'food', lat: 16.08, lng: 108.25, area: 'C' },
                    { id: 's5', name: 'Stop5', category: 'play', lat: 16.09, lng: 108.26, area: 'D' },
                    { id: 's6', name: 'Stop6', category: 'food', lat: 16.10, lng: 108.27, area: 'E' }
                ],
                legs: [
                    { from: { id: 's1' }, to: { id: 's2' }, distanceKm: 2, durationMin: 10, mode: 'car', estimatedCostVnd: 0 },
                    { from: { id: 's2' }, to: { id: 's3' }, distanceKm: 2, durationMin: 10, mode: 'car', estimatedCostVnd: 0 },
                    { from: { id: 's3' }, to: { id: 's4' }, distanceKm: 2, durationMin: 10, mode: 'car', estimatedCostVnd: 0 },
                    { from: { id: 's4' }, to: { id: 's5' }, distanceKm: 2, durationMin: 10, mode: 'car', estimatedCostVnd: 0 },
                    { from: { id: 's5' }, to: { id: 's6' }, distanceKm: 2, durationMin: 10, mode: 'car', estimatedCostVnd: 0 }
                ],
                totalDistanceKm: 10, totalDurationMin: 50
            }, { day: 2, stops: [], legs: [], totalDistanceKm: 0, totalDurationMin: 0 }],
            'en'
        );
        assert.ok(built[0].blocks.some(b => b.period === 'Afternoon'));
        assert.ok(built[0].blocks.some(b => b.period === 'Evening'));

        // visa-en & visa-export-rows/helper fallbacks
        assert.equal(visaEn.formatHotelRoomNotesEn('', 'Boutique', '14:00'), 'Boutique · Check-in 14:00');
        assert.equal(visaEn.formatFlightCabinStopsEn('', ''), 'Economy');
        assert.match(visaEn.formatBlockActivityEn({ time: '09:00', place: 'Cafe', dishOrActivity: 'Cafe', category: 'food' }, false, false), /Cafe/);
        assert.equal(visaRows.formatHotelAddress({ address: '12 Main St, Center', area: 'Center' }, 'bilingual', ''), '12 Main St, Center');
        assert.match(visaRows.buildVisaFileSlug({ request: { destination: '', departDate: '' } }), /^visa-itinerary-trip-/);
        assert.match(visaRows.buildVisaDocumentTitle({ request: { destination: '', departDate: '' } }), /Travel_Itinerary_Trip/);
        const vDoc = visaExport.buildVisaItineraryDoc({
            id: 've1', request: { origin: 'A', destination: 'B', departDate: '2026-06-01', returnDate: '2026-06-01', days: 0, adults: 1, children: 0 },
            flights: [], returnFlights: [], hotels: [], places: [], itinerary: []
        }, 'en');
        assert.equal(vDoc.days, 1);
    });
});

describe('filter-collapse, keep-alive, map-tab, stay-steps, sections & plan-state remaining branches', () => {
    it('covers null guards, keep-alive attributes, map-tab statuses & plan-state transitions', () => {
        // filter-collapse null guards
        assert.equal(filterCollapse.findResultsFocusTarget(null), null);
        filterCollapse.focusResultsRegion({ querySelector: () => null });
        assert.equal(filterCollapse.collapseTabFiltersAndFocus({ querySelector: () => null }, 'hotels'), false);
        filterCollapse.expandTabFilters({ querySelector: () => null }, 'hotels');
        filterCollapse.syncCollapsedFilterClass(null, true);

        // keep-alive: missing dataset tab, editing=true, selected hotel + food + play
        const attrs = {};
        const mkNode = () => ({ dataset: {}, setAttribute(k, v) { attrs[k] = v; }, getAttribute: k => attrs[k] ?? null });
        const headerBar = mkNode(); const summaryStrip = mkNode();
        const paneNoTab = { dataset: {}, hidden: true, querySelector: () => null, querySelectorAll: () => [] };
        keepAlive.syncActivePaneIds({ querySelectorAll: () => [paneNoTab] }, 'map');
        keepAlive.syncShellChrome({
            _plan: {
                request: { origin: 'A', destination: 'B', departDate: '2026-06-01', returnDate: '2026-06-02', days: 2, adults: 2, children: 0 },
                flights: [], hotels: [{ id: 'h1', name: 'H', selected: true }],
                places: [{ id: 'f1', category: 'food', selected: true }, { id: 'p1', category: 'play', selected: true }],
                itinerary: [], budget: { currency: 'VND', totalVnd: 0, perPersonVnd: 0, items: [] }
            },
            _isEditingTripBar: true, _activeTab: 'map', _priceMode: 'group', _viewMode: 'planner',
            _routes: [],
            querySelector: s => s === 'trip-header-bar' ? headerBar : (s === 'selection-summary-strip' ? summaryStrip : null),
            querySelectorAll: () => [paneNoTab],
            getPlaces() { return this._plan.places; }
        }, 'map', false);
        assert.equal(attrs.editing, 'true');
        assert.equal(attrs['food-ready'], 'true');
        assert.equal(attrs['play-ready'], 'true');

        // itinerary-map-tab: days=0, activeDay=1 with dayRoutePrefs, custom activeCategory, closing_soon/closed/unknown statuses
        const mtHtml = mapTab.renderMapPlannerTab(
            { request: { destination: 'Đà Nẵng', days: 0 }, dayRoutePrefs: { 1: { returnToHotel: true } } },
            [
                { id: 'p1', name: 'Closed', category: 'play', openHours: '00:01 - 00:02', selected: true, days: [1] },
                { id: 'p2', name: 'Unknown', category: 'food', openHours: '', selected: false }
            ],
            [],
            { activeDay: 1, activeCategory: 'custom_cat', focusedPlaceId: null, searchQuery: '', hoursFilter: 'all' }
        );
        assert.match(mtHtml, /custom_cat/);

        // stay-steps: returnTrains triggers split legs, no selected hotel, bilingual hotel name
        const ssPlan = {
            id: 's1', request: { origin: 'Hà Nội', destination: 'Đà Nẵng', departDate: '2026-06-01', returnDate: '2026-06-03', days: 3, adults: 2, children: 0 },
            flights: [], returnFlights: [], trains: [], returnTrains: [{ id: 'rt1', selected: false }],
            hotels: [{ id: 'h1', name: 'KS', bilingual: { name: { vi: 'KS', en: 'Hotel' } }, selected: true }],
            places: [], itinerary: []
        };
        assert.match(staySteps.renderMissingPrereqNote({ ...ssPlan, hotels: undefined }, 'map'), /tp-step-note-banner/);
        assert.ok(staySteps.renderFlightsStep(ssPlan, { activeTransportMode: 'train' }).length > 0);
        assert.match(staySteps.renderHotelsStep(ssPlan, {}), /KS/);

        // itinerary-sections sources tab without rainyDaysHint
        const srcHtml = itinSections.renderSourcesTab({
            request: { destination: 'Tokyo', days: 2 },
            weather: { destination: { city: 'Tokyo', avgMinC: 15, avgMaxC: 22, currentTempC: 18, currentCondition: 'Clear', currentIcon: '☀️', rainyDaysHint: '', days: [] } },
            sources: [{ title: 'Ref', url: 'https://ref.test' }]
        });
        assert.match(srcHtml, /Tokyo/);

        // plan-state.controller setViewMode -> days & budget + unchanged
        const ps = { _viewMode: 'planner', _activeTab: 'flights', _plan: { id: 'p1' }, renderView() {}, invalidateVisibleMaps() {} };
        planStateCtrl.PlanStateMethods.prototype.setViewMode.call(ps, 'timeline');
        assert.equal(ps._activeTab, 'days');
        planStateCtrl.PlanStateMethods.prototype.setViewMode.call(ps, 'timeline');
        ps._activeTab = 'budget';
        planStateCtrl.PlanStateMethods.prototype.setViewMode.call(ps, 'planner');
        assert.equal(ps._activeTab, 'flights');
    });
});
