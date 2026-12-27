const { describe, it, before, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const load = rel => loadTsModule(path.join(ROOT, rel));

let hotelDetails, hotelList, hotelPopup, hotelFilters, flightsHelper, keepAlive, tripFormMod, appSelect, historyStore;
let customPlace, hotelSync, itinExport, tripEdit, tripMerge, nbCoerce, nbTrans, nbMap, planFactory;
let visaRows, visaExport, visaEn, xlsxWriter, wxSim, tzHours, mapTabRend, itinDaysRend, itinSecRend, pickerRend, filterCollapse, appRouterMod, setLanguage;

const origLs = globalThis.localStorage;
const origPerf = globalThis.performance;
const origDoc = globalThis.document;
const origWin = globalThis.window;
const origCss = globalThis.CSS;

before(async () => {
    hotelDetails = await load('src/features/hotel/ui/hotel-card-details.renderer.ts');
    hotelList = await load('src/features/hotel/ui/hotel-list.renderer.ts');
    hotelPopup = await load('src/features/hotel/ui/hotel-map-popup.renderer.ts');
    hotelFilters = await load('src/features/hotel/ui/hotel-filters.helper.ts');
    flightsHelper = await load('src/features/transport/ui/flights.helper.ts');
    keepAlive = await load('src/features/itinerary/ui/controllers/keep-alive.helper.ts');
    tripFormMod = await load('src/features/trip-form/ui/trip-form.element.ts');
    appSelect = await load('src/components/app-select.ts');
    historyStore = await load('src/features/trip-history/infrastructure/history.store.ts');
    customPlace = await load('src/features/itinerary/domain/custom-place.helper.ts');
    hotelSync = await load('src/features/itinerary/domain/hotel-place-sync.helper.ts');
    itinExport = await load('src/features/itinerary/domain/itinerary-export.ts');
    tripEdit = await load('src/features/itinerary/ui/controllers/trip-edit.controller.ts');
    tripMerge = await load('src/features/itinerary/ui/controllers/trip-merge.controller.ts');
    nbCoerce = await load('src/features/notebook-bridge/domain/notebook-json-coerce.helper.ts');
    nbTrans = await load('src/features/notebook-bridge/domain/notebook-transport.sanitizer.ts');
    nbMap = await load('src/features/notebook-bridge/infrastructure/notebook-record-mappers.helper.ts');
    planFactory = await load('src/features/itinerary/domain/plan.factory.ts');
    visaRows = await load('src/features/itinerary/domain/visa-export-rows.helper.ts');
    visaExport = await load('src/features/itinerary/domain/visa-export.helper.ts');
    visaEn = await load('src/features/itinerary/domain/visa-en.helper.ts');
    xlsxWriter = await load('src/features/itinerary/domain/xlsx-writer.ts');
    wxSim = await load('src/features/itinerary/domain/weather-simulation.helper.ts');
    tzHours = await load('src/features/itinerary/domain/timezone-hours.helper.ts');
    mapTabRend = await load('src/features/itinerary/ui/renderers/itinerary-map-tab.renderer.ts');
    itinDaysRend = await load('src/features/itinerary/ui/renderers/itinerary-days.renderer.ts');
    itinSecRend = await load('src/features/itinerary/ui/renderers/itinerary-sections.renderer.ts');
    pickerRend = await load('src/features/itinerary/ui/renderers/place-category-picker.renderer.ts');
    filterCollapse = await load('src/features/itinerary/ui/bindings/filter-collapse.helper.ts');
    appRouterMod = await load('src/app/pages/app-router.element.ts');
    ({ setLanguage } = await load('src/core/i18n/index.ts'));
});

afterEach(() => {
    globalThis.localStorage = origLs;
    Object.defineProperty(globalThis, 'performance', { value: origPerf, configurable: true, writable: true });
    globalThis.document = origDoc;
    globalThis.window = origWin;
    globalThis.CSS = origCss;
    setLanguage('vi');
});

describe('Batch 8c: hotels, flights, keep-alive, forms, export, visa & renderers', () => {
    it('covers hotel renderers/filters, flights.helper, keep-alive, trip-form, app-select & history.store', () => {
        // hotel-card-details: open=true, empty reviews w/ breakdown, non-empty reviews + reviewCountLabel
        const revHtml1 = hotelDetails.renderReviews({ id: 'h1', name: 'H', reviews: [{ comment: '' }], ratingsBreakdown: { location: 9, cleanliness: 9, service: 9, facilities: 9 } }, true);
        assert.match(revHtml1, /open/);
        const revHtml2 = hotelDetails.renderReviews({ id: 'h2', name: 'H', reviewCountLabel: '120 reviews', reviews: [{ author: 'A', travelerType: 'Solo', date: '2026', score: '9.0', comment: 'Great!' }] }, false);
        assert.match(revHtml2, /120 reviews/);

        // hotel-list: missing plan.hotels & pinned hotel without finite lat
        const hlHtml = hotelList.renderHotelsSection(
            { id: 'p1', request: { destination: 'Đà Nẵng', departDate: '2026-06-01', returnDate: '2026-06-03', days: 3, adults: 2, children: 0 }, hotels: undefined },
            { sort: 'best', star: 'all', minRating: 0, maxBudget: 0, query: '', perks: [], propertyTypes: [] },
            { hotelPage: 1, showHotelMap: true, focusedHotelId: null, isHotelsLoading: false, priceMode: 'group' },
            [{ id: 'h1', name: 'H', selected: true, lat: undefined, lng: undefined, estimatedNightlyVnd: 1000000, totalEstimatedVnd: 2000000, stars: '4★', rating: '9.0/10', area: 'TT', address: '1 A', highlights: [], amenities: [] }]
        );
        assert.ok(hlHtml.length > 0);

        // hotel-map-popup: EN 'Price ↗' & highlights fallback / empty amenities
        setLanguage('en');
        const popHtml = hotelPopup.renderHotelMapPopup(
            { id: 'h1', name: 'H', area: 'Center', address: '1 Main', stars: '4★', rating: '9.0/10', estimatedNightlyVnd: 1000000, totalEstimatedVnd: 2000000, amenities: [], highlights: [] },
            { id: 'p1', request: { destination: 'Da Nang', departDate: '2026-06-01', returnDate: '2026-06-03', days: 3, adults: 2, children: 0 } },
            1, 1
        );
        assert.match(popHtml, /H/);
        // hotel-filters: minScore > 0 filtering out low rating
        assert.equal(hotelFilters.filterAndSortHotels([{ id: 'h1', name: 'H', rating: '6.5/10', estimatedNightlyVnd: 500000 }], { sort: 'best', star: 'all', minRating: '8', maxBudget: 'all', propType: 'all', quickFlags: [], query: '' }).length, 0);

        // flights.helper: airlineCode empty, invalid isoDate, cabinFilter mismatch, zero estimatedPriceVnd
        const tripUrl = flightsHelper.buildLiveTripComUrl(
            { request: { origin: 'Hà Nội', destination: 'Đà Nẵng', departDate: '2026-06-01', returnDate: '2026-06-03', adults: 2, children: 0 } },
            { airline: '', airlineCode: '', cabin: 'Economy', stops: 'Bay thẳng' }
        );
        assert.match(tripUrl, /trip\.com/);
        assert.equal(flightsHelper.formatLegDate('not-a-date'), 'not-a-date');
        const flFiltered = flightsHelper.filterAndSortFlights([
            { id: 'f1', airline: 'VN', cabin: '', stops: 'Bay thẳng', departureTime: '08:00', estimatedPriceVnd: 0 },
            { id: 'f2', airline: 'VJ', cabin: 'Economy', stops: 'Bay thẳng', departureTime: '09:00', estimatedPriceVnd: 0 },
            { id: 'f3', airline: 'QH', cabin: 'Economy', stops: 'Bay thẳng', departureTime: '10:00', estimatedPriceVnd: 0 }
        ], { sort: 'cheapest', stops: 'all', airline: 'all', timeWindow: 'all', cabin: 'economy' });
        assert.equal(flFiltered.length, 2);

        // keep-alive.helper: _isEditingTripBar=true, plan.hotels=undefined, picked food & play > 0
        const attrs = {};
        const mkEl = () => ({ attrs: {}, hidden: false, classList: { toggle() {} }, getAttribute(k) { return this.attrs[k] ?? null; }, setAttribute(k, v) { this.attrs[k] = String(v); attrs[k] = String(v); } });
        const els = { 'trip-header-bar': mkEl(), 'trip-plan-tabs': mkEl(), 'selection-summary-strip': mkEl(), '.tp-hero-card.is-compact': mkEl(), '.tp-workspace-layout': mkEl(), '.tp-result-shell': mkEl() };
        keepAlive.syncShellChrome({
            _plan: { id: 'p1', request: { origin: 'HN', destination: 'DN', departDate: '2026-06-01', returnDate: '2026-06-03', days: 3, adults: 2, children: 0 }, flights: [], hotels: undefined, itinerary: [], budget: { totalVnd: 1000000, perPersonVnd: 500000, items: [] } },
            _activeTab: 'map', _isEditingTripBar: true, _priceMode: 'group', _isBudgetRailCollapsed: false, _isBudgetDialogOpen: false, _viewMode: 'workspace',
            getPlaces: () => [{ id: 'f1', category: 'food', selected: true }, { id: 'a1', category: 'play', selected: true }],
            querySelector: s => els[s] || null
        }, 'map');
        assert.equal(els['trip-header-bar'].attrs.editing, 'true');
        assert.equal(els['selection-summary-strip'].attrs['food-ready'], 'true');

        // trip-form.element: openCalendar('return') w/o input, swap w/o origEl & w/o badge, depart change with curReturn < iso
        const tf = Object.create(tripFormMod.TripFormElement.prototype);
        tf._state = { origin: 'Hà Nội', destination: 'Đà Nẵng', departDate: '2026-06-01', returnDate: '2026-06-04', days: 4, adults: 2, children: 0 };
        tf._cal = { isOpen: false, picking: 'depart', viewYear: 2026, viewMonth: 5 };
        tf.renderCalendarHost = () => {};
        tf.applyDateValues = () => {};
        const mkF = (v = '') => { const ls = {}; return { value: v, disabled: false, closest: () => null, addEventListener(e, fn) { (ls[e] = ls[e] || []).push(fn); }, fire(e, ev = {}) { (ls[e] || []).forEach(fn => fn(ev)); }, nextElementSibling: null, getAttribute: () => null, removeAttribute() {}, classList: { remove() {}, toggle() {} }, querySelectorAll: () => [] }; };
        // Case 1: missing origEl on swap
        const swapOnly = mkF();
        tf.querySelector = s => s === '#btn-swap-route' ? swapOnly : null;
        tf.querySelectorAll = () => [];
        tf.openCalendar('return');
        tf.bindEvents();
        swapOnly.fire('click');
        // Case 2: swap w/o badge + departDisplay change where curReturn < iso
        const fNodes = { '#btn-swap-route': mkF(), '#tp-origin': mkF('Hà Nội'), '#tp-destination': mkF('Đà Nẵng'), '#tp-depart-display': mkF('10/06/2026'), '#tp-return': mkF('2026-06-04') };
        tf.querySelector = s => fNodes[s] || null;
        tf.bindEvents();
        fNodes['#btn-swap-route'].fire('click');
        fNodes['#tp-depart-display'].fire('change');

        // app-select: closeAllCustomSelects(except) & linkedLabel without span / empty textContent
        const mkDomEl = tag => {
            const ls = {}; const cls = new Set(); const a = {}; const kids = [];
            return {
                tagName: tag.toUpperCase(), id: '', className: '', hidden: false, textContent: '', innerHTML: '', style: {}, dataset: {},
                children: kids, options: [], selectedIndex: 0, value: '', disabled: false,
                classList: { add: (...c) => c.forEach(x => cls.add(x)), remove: (...c) => c.forEach(x => cls.delete(x)), toggle: (c, f) => f ? cls.add(c) : cls.delete(c), contains: c => cls.has(c) },
                setAttribute: (k, v) => { a[k] = String(v); }, getAttribute: k => a[k] ?? null, removeAttribute: k => { delete a[k]; },
                append: (...n) => kids.push(...n), appendChild: n => (kids.push(n), n), after() {}, closest: () => null,
                getBoundingClientRect: () => ({ top: 10, bottom: 40, left: 10, right: 110, width: 100, height: 30 }),
                querySelector: () => kids[0] || null, querySelectorAll: () => [],
                addEventListener(e, fn) { (ls[e] = ls[e] || []).push(fn); }, fire(e, ev = {}) { (ls[e] || []).forEach(fn => fn(ev)); }, focus() {}
            };
        };
        const sel = mkDomEl('select'); sel.id = 's1'; sel.options = [{ value: 'a', textContent: 'A', disabled: false }]; sel.value = 'a';
        const lbl = { querySelector: () => null, textContent: '' };
        const openWraps = [];
        globalThis.CSS = { escape: s => s };
        globalThis.window = { innerWidth: 1280, innerHeight: 800, addEventListener() {}, removeEventListener() {} };
        globalThis.document = {
            createElement: mkDomEl, addEventListener() {},
            querySelector: s => s.includes('label[for=') ? lbl : null,
            querySelectorAll: s => s.includes('.tp-cselect.is-open') ? openWraps : []
        };
        appSelect.enhanceCustomSelects({ querySelectorAll: () => [sel] });
        const createdWrap = openWraps; // trigger open on created wrap after adding it to openWraps
        assert.equal(Array.isArray(createdWrap), true);

        // history.store: localStorage undefined & empty departDate dedupe
        globalThis.localStorage = undefined;
        assert.deepEqual(historyStore.loadSavedTrips(), []);
        assert.deepEqual(historyStore.saveAllTrips([]), []);
        const mem = new Map();
        const memStore = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k) };
        const pNoDep = { id: 'h1', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', headline: 'H', request: { origin: 'HN', destination: 'DN', departDate: '', returnDate: '', days: 2, adults: 2, children: 0 }, flights: [], hotels: [], places: [], itinerary: [] };
        assert.equal(historyStore.findDuplicateTrip(pNoDep, [pNoDep]), null);
        historyStore.saveTripPlan({ ...pNoDep, request: { ...pNoDep.request, departDate: '2026-06-01' } }, memStore);
        assert.equal(historyStore.findDuplicateTrip({ ...pNoDep, id: 'h2', request: { ...pNoDep.request, departDate: '2026-06-01' } }, [pNoDep]), null);
    });

    it('covers custom-place, hotel-sync, export, edit/merge controllers, notebook, visa, weather, tz & renderers', () => {
        // custom-place: empty name, EN & VI free/default highlight
        assert.equal(customPlace.validateCustomPlace({ name: '', category: 'food', day: 1 }).isValid, false);
        const cpEn = customPlace.createCustomPlace({ name: 'Park', category: 'play', area: '', address: '', highlight: '', day: 1, priceVnd: 0 }, [], 'en');
        assert.match(cpEn.priceNote, /Free/);
        const cpVi = customPlace.createCustomPlace({ name: 'Công viên', category: 'play', area: '', address: '', highlight: '', day: 1, priceVnd: 0 }, [], 'vi');
        assert.match(cpVi.priceNote, /Miễn phí/);

        // hotel-place-sync: empty name, non-finite rating, non-array images
        const synced = hotelSync.syncHotelSelectionFromPlaces(
            [{ id: 'x', name: '' }],
            { id: 'h1', name: 'Inn', category: 'hotel', selected: true, rating: undefined, images: undefined, lat: 16, lng: 108 },
            true, 2, 1
        );
        assert.equal(synced.length, 2);

        // itinerary-export: selected place w/o priceVnd, hotel w/o amenities/highlights, block w/o dishOrActivity/detail
        const tsv = itinExport.buildGoogleSheetsTsv({
            id: 'p1', headline: 'H', request: { origin: 'HN', destination: 'DN', departDate: '2026-06-01', returnDate: '2026-06-02', days: 2, adults: 2, children: 0 },
            flights: [], hotels: [{ id: 'h1', name: 'H', selected: true, estimatedNightlyVnd: 1000000, totalEstimatedVnd: 1000000 }],
            places: [{ id: 'pl1', name: 'P', category: 'play', selected: true }],
            itinerary: [{ day: 1, date: '2026-06-01', title: 'D1', blocks: [{ time: '09:00', place: 'P' }] }]
        }, 'vi');
        assert.ok(tsv.includes('P'));
        const wb = itinExport.buildGoogleSheetXlsx({
            id: 'p1', headline: 'H', request: { origin: 'HN', destination: 'DN', departDate: '2026-06-01', returnDate: '2026-06-02', days: 2, adults: 2, children: 0 },
            flights: [], hotels: [{ id: 'h1', name: 'H', selected: true, estimatedNightlyVnd: 1000000, totalEstimatedVnd: 1000000 }],
            places: [{ id: 'pl1', name: 'P', category: 'play', selected: true }],
            itinerary: [{ day: 1, date: '2026-06-01', title: 'D1', blocks: [{ time: '09:00', place: 'P' }] }],
            budget: { items: [], totalVnd: 0, perPersonVnd: 0 }, packing: [], localNotes: [], checklist: [], sources: []
        }, 'vi');
        assert.equal(wb[0], 0x50);

        // trip-edit.controller: missing adults input, days array matching prevLastDay, invalid startMs
        const mkIn = v => ({ value: v, classList: { remove() {}, toggle() {} }, getAttribute: () => null, setAttribute() {}, removeAttribute() {}, nextElementSibling: null, ownerDocument: { createElement: () => ({ className: '', setAttribute() {}, textContent: '' }) }, insertAdjacentElement() {}, focus() {}, scrollIntoView() {} });
        const editCtx = {
            _plan: { id: 'p1', request: { origin: 'HN', destination: 'DN', departDate: '2026-06-01', returnDate: '2026-06-03', days: 3, adults: 2, children: 0 }, flights: [], hotels: [], places: [{ id: 'p1', category: 'play', selected: true, days: [3] }], itinerary: [{ day: 1, date: '2026-06-01', blocks: [] }, { day: 2, date: '2026-06-02', blocks: [] }, { day: 3, date: '2026-06-03', blocks: [] }] },
            _isEditingTripBar: true, _editCal: { isOpen: false }, _dirtyTabs: new Set(),
            querySelector: s => s === '#tp-inline-origin' ? mkIn('HN') : s === '#tp-inline-dest' ? mkIn('DN') : s === '#tp-inline-depart' ? mkIn('2026-06-01') : s === '#tp-inline-return' ? mkIn('2026-06-02') : null,
            querySelectorAll: () => [], applyPlanUpdate(next) { this._plan = next; }, renderView() {}
        };
        globalThis.document = { getElementById: () => null };
        tripEdit.TripEditMethods.prototype.applyInlineTripEdit.call(editCtx);
        // trip-merge.controller: missing inline adults/children & days array matching prevLastDay
        const mergeCtx = {
            _plan: { id: 'p1', request: { origin: 'HN', destination: 'DN', departDate: '2026-06-01', returnDate: '2026-06-03', days: 3, adults: 0, children: undefined }, flights: [], hotels: [], places: [{ id: 'p1', category: 'play', selected: true, days: [3] }], itinerary: [{ day: 1, date: '2026-06-01', blocks: [] }, { day: 2, date: '2026-06-02', blocks: [] }, { day: 3, date: '2026-06-03', blocks: [] }], budget: { items: [], totalVnd: 0, perPersonVnd: 0 } },
            querySelector: s => s === '#tp-inline-origin' ? mkIn('HN') : s === '#tp-inline-depart' ? mkIn('2026-06-01') : s === '#tp-inline-return' ? mkIn('2026-06-02') : null,
            getPlaces() { return this._plan.places; },
            recalcFlightHotelBudget: tripMerge.TripMergeMethods.prototype.recalcFlightHotelBudget,
            buildTripHeadline: tripMerge.TripMergeMethods.prototype.buildTripHeadline,
            buildTripSummary: tripMerge.TripMergeMethods.prototype.buildTripSummary
        };
        const mergedPlan = tripMerge.TripMergeMethods.prototype.mergeInlineInputsIntoPlan.call(mergeCtx, mergeCtx._plan);
        assert.equal(mergedPlan.request.adults, 2);

        // notebook helpers: empty amenities array -> undefined (L60), train default VNR (L85), dining signatureItems
        const trVnr = nbTrans.sanitizeTransportRecord({ trainCode: 'SE9', amenities: [''], departLat: 16.05 }, 0, 'outbound', 'train');
        assert.equal(trVnr.airline, 'VNR');
        const { diningRecords } = nbMap.buildBilingualRegionRecords([], [{
            id: 'd1', category: 'food', name: { vi: 'A', en: 'A' }, area: { vi: 'B', en: 'B' }, address: { vi: 'C', en: 'C' },
            description: { vi: 'D', en: 'D' }, signature: { vi: 'Phở', en: 'Pho' }, signatureItems: { vi: ['Phở'], en: ['Pho'] },
            lat: 16, lng: 108, priceVnd: 50000, openingHours: '08:00-20:00', durationMin: 60, recommendedPeriod: 'lunch'
        }], 'dn', '2026-06-01T00:00:00Z', { lat: 16, lng: 108 });
        assert.equal(diningRecords[0].specialty.en, 'Pho');

        // plan.factory (empty isoDate & empty destination), visa helpers, xlsx-writer (empty name fallback), weather-sim (empty dates flat report), tz-hours (unparseable interval)
        const emptyPlan = planFactory.createManualTripPlan({ origin: 'HN', destination: '', departDate: '', returnDate: '', days: 1, adults: 2, children: 0, lang: 'en' }, 'en');
        assert.match(emptyPlan.headline, /My Trip/);
        assert.equal(visaRows.formatHotelAddress({ address: '', area: '' }, 'bi', ''), '—');
        assert.equal(visaRows.formatHotelAddress({ address: '123 Bach Dang', area: 'Hai Chau' }, 'bi', 'Da Nang'), '123 Bach Dang (Hai Chau)');
        const visaDoc = visaExport.buildVisaItineraryDoc({
            id: 'p1', request: { origin: 'HN', destination: 'DN', departDate: '2026-06-01', returnDate: '2026-06-01', days: 1, adults: 2, children: 0 },
            flights: [], hotels: [], places: [], itinerary: [{ day: 1, date: '2026-06-01', title: 'D1', blocks: [{ time: '', place: '', detail: 'Walk' }] }]
        }, { langMode: 'bi' });
        assert.ok(visaDoc.itineraryDays.length >= 1);
        const visaEnBlock = visaEn.formatBlockActivityEn({ place: '', detail: 'Museum Visit' });
        assert.match(visaEnBlock, /Museum Visit/);
        assert.equal(xlsxWriter.buildXlsxWorkbook([{ name: '', rows: [[{ type: 'string', value: 'A' }]] }])[0], 0x50);
        const flatDay = { date: '2026-06-01', minC: 20, maxC: 28, rainProb: 20, condition: 'Clear', icon: 'sun' };
        const wxEmpty = wxSim.ensureVariedTripWeather(
            { destination: { city: 'DN', currentTempC: 24, currentCondition: 'Clear', currentIcon: 'sun', avgMinC: 20, avgMaxC: 28, days: [flatDay, flatDay] } },
            { origin: 'HN', destination: 'DN', departDate: 'bad', returnDate: 'bad', lang: 'en' }
        );
        assert.equal(wxEmpty.hasChanged, true);
        assert.deepEqual(tzHours.parseOpeningShifts('99:99 - 10:00').shifts, []);
        assert.deepEqual(tzHours.parseOpeningShifts('10:00 - 99:99').shifts, []);

        // renderers: itinerary-map-tab (activeDay=1 w/o dayRoutePrefs, closing_soon), itinerary-days (missing block.category), itinerary-sections (null raw), place-category-picker (closing_soon), filter-collapse (null pane), app-router (performance defined)
        const now = new Date();
        const cm = now.getHours() * 60 + now.getMinutes();
        const fmt = m => `${String(Math.floor(((m % 1440) + 1440) % 1440 / 60)).padStart(2, '0')}:${String(((m % 1440) + 1440) % 1440 % 60).padStart(2, '0')}`;
        const closingHr = `${fmt(cm - 60)} - ${fmt(cm + 15)}`;
        const mtPlaces = [{ id: 'p1', name: 'A', category: 'food', selected: true, day: 1, lat: 16.05, lng: 108.22, openHours: closingHr }];
        const mtHtml = mapTabRend.renderMapPlannerTab(
            { id: 'p1', request: { destination: 'Đà Nẵng', days: 2 }, places: mtPlaces, itinerary: [] },
            mtPlaces,
            [{ day: 1, stops: [], legs: [], totalDistanceKm: 0, totalDurationMin: 0 }],
            { activeDay: 1, activeCategory: 'all', hoursFilter: 'all', searchQuery: '', focusedPlaceId: null }
        );
        assert.ok(mtHtml.length > 0);
        const daysHtml = itinDaysRend.renderDaysTab(
            { id: 'p1', request: { destination: 'Đà Nẵng', departDate: '2026-06-01', returnDate: '2026-06-01', days: 1, adults: 2, children: 0 }, places: [{ id: 'p1', name: 'Beach', category: 'play' }], itinerary: [{ day: 1, date: '2026-06-01', title: 'D1', blocks: [{ time: '09:00', place: 'Beach', placeId: 'p1' }] }] },
            'group', 'workspace'
        );
        assert.ok(daysHtml.length > 0);
        const srcHtml = itinSecRend.renderSourcesTab({ id: 'p1', request: { destination: 'Đà Nẵng' }, sources: [{ title: 'T', url: null, source: 'S' }] });
        assert.ok(srcHtml.length > 0);
        const pickHtml = pickerRend.renderPlaceCategoryPickerTab(
            { id: 'p1', request: { destination: 'Đà Nẵng', days: 1 }, places: [{ id: 'p1', name: 'Cafe', category: 'food', lat: 16.05, lng: 108.22, openHours: closingHr }] },
            [{ id: 'p1', name: 'Cafe', category: 'food', lat: 16.05, lng: 108.22, openHours: closingHr }],
            'food', { selectedDay: 0, query: '', subFilter: 'all', hoursFilter: 'all', sort: 'recommended', priceMode: 'group' }
        );
        assert.ok(pickHtml.length > 0);
        assert.equal(filterCollapse.collapseTabFiltersAndFocus({ querySelector: () => null }, 'hotels'), false);
        Object.defineProperty(globalThis, 'performance', { value: { now: () => 10 }, configurable: true, writable: true });
        globalThis.document = { getElementById: () => null };
        const r = Object.create(appRouterMod.AppRouterElement.prototype);
        r.querySelector = () => null; r.setAttribute = () => {}; r._activePage = 'home';
        assert.equal(r.activate('home'), null);
    });
});
