const { describe, it, before, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const load = rel => loadTsModule(path.join(ROOT, rel));

let hotelPopup, hotelSync, osmDest, osmPlaces, osmNorm, tripEdit, itinDaysRend, trainsHelper, historyStore;
let placeImg, mediaGallery, hotelAreaSrc, hotelList, planFactory, visaExport, filterCollapse, mapOfflineUi;
let offSchem, tripMapRend, nbVal, nbTrans, flightsHelper, flightsRend, tripFormMod, biDyn, biStore, cloudDb, setLanguage;

const origFetch = globalThis.fetch;
const origLs = globalThis.localStorage;
const origIdb = globalThis.indexedDB;
const origDoc = globalThis.document;
const origWin = globalThis.window;

before(async () => {
    hotelPopup = await load('src/features/hotel/ui/hotel-map-popup.renderer.ts');
    hotelSync = await load('src/features/itinerary/domain/hotel-place-sync.helper.ts');
    osmDest = await load('src/features/itinerary/infrastructure/osm-destination.service.ts');
    osmPlaces = await load('src/features/itinerary/infrastructure/osm-places.api.ts');
    osmNorm = await load('src/features/itinerary/infrastructure/osm-destination.normalize.helper.ts');
    tripEdit = await load('src/features/itinerary/ui/controllers/trip-edit.controller.ts');
    itinDaysRend = await load('src/features/itinerary/ui/renderers/itinerary-days.renderer.ts');
    trainsHelper = await load('src/features/transport/ui/trains.helper.ts');
    historyStore = await load('src/features/trip-history/infrastructure/history.store.ts');
    placeImg = await load('src/services/place-image.helper.ts');
    mediaGallery = await load('src/common/ui/trip-media-gallery.ts');
    hotelAreaSrc = await load('src/features/hotel/infrastructure/hotel-area-source.helper.ts');
    hotelList = await load('src/features/hotel/ui/hotel-list.renderer.ts');
    planFactory = await load('src/features/itinerary/domain/plan.factory.ts');
    visaExport = await load('src/features/itinerary/domain/visa-export.helper.ts');
    filterCollapse = await load('src/features/itinerary/ui/bindings/filter-collapse.helper.ts');
    mapOfflineUi = await load('src/features/map/ui/map-offline-ui.helper.ts');
    offSchem = await load('src/features/map/ui/offline-schematic.renderer.ts');
    tripMapRend = await load('src/features/map/ui/trip-map.renderer.ts');
    nbVal = await load('src/features/notebook-bridge/domain/notebook-json.validator.ts');
    nbTrans = await load('src/features/notebook-bridge/domain/notebook-transport.sanitizer.ts');
    flightsHelper = await load('src/features/transport/ui/flights.helper.ts');
    flightsRend = await load('src/features/transport/ui/flights.renderer.ts');
    tripFormMod = await load('src/features/trip-form/ui/trip-form.element.ts');
    biDyn = await load('src/services/bilingual-dynamic.generator.ts');
    biStore = await load('src/services/bilingual-store.service.ts');
    cloudDb = await load('src/services/cloud-db.service.ts');
    ({ setLanguage } = await load('src/core/i18n/index.ts'));
});

afterEach(() => {
    globalThis.fetch = origFetch;
    globalThis.localStorage = origLs;
    globalThis.indexedDB = origIdb;
    globalThis.document = origDoc;
    globalThis.window = origWin;
    setLanguage('vi');
});

describe('Batch 9b: final branch sweep (part 2)', () => {
    it('covers hotel, transport, trip-form, history, visa, notebook, map & renderer remaining branches', () => {
        // hotel-map-popup L22 (renderHotelMapPins EN 'Price ↗') & L65 (undefined amenities & highlights)
        setLanguage('en');
        const pinsEn = hotelPopup.renderHotelMapPins({
            hotels: [{ id: 'h1', name: 'KS', lat: 16.05, lng: 108.22, estimatedNightlyVnd: 0 }],
            focusedId: null, priceDivisor: 1, zoom: 12, centerWorld: { x: 0, y: 0 }, halfW: 200, halfH: 150, lang: 'en'
        });
        assert.match(pinsEn, /Price ↗/);
        setLanguage('vi');
        const popVi = hotelPopup.renderHotelMapPopup(
            { id: 'h1', name: 'KS', area: 'TT', address: '1 A', stars: '4★', rating: '9.0/10', estimatedNightlyVnd: 1000000, totalEstimatedVnd: 2000000 },
            { id: 'p1', request: { destination: 'Đà Nẵng', departDate: '2026-06-01', returnDate: '2026-06-03', days: 3, adults: 2, children: 0 } },
            1, 1
        );
        assert.match(popVi, /KS/);

        // hotel-place-sync L44 (finite rating) & L54 (array images)
        const synced = hotelSync.syncHotelSelectionFromPlaces(
            [],
            { id: 'h2', name: 'Sea Hotel', category: 'hotel', selected: true, rating: 9.2, images: ['https://a.test/1.jpg'], lat: 16, lng: 108 },
            true, 2, 1
        );
        assert.equal(synced[0].rating, '9.2/10');
        assert.deepEqual(synced[0].images, ['https://a.test/1.jpg']);

        // hotel-area-source L79 (missing namedetails.name & raw.name)
        const nomEls = hotelAreaSrc.nominatimToElements([{ lat: '16.05', lon: '108.22', type: 'hotel' }]);
        assert.equal(nomEls[0].tags.name, '');

        // hotel-list L115 (pinned out-of-bounds hotel with non-finite lat while shouldShowHotelMap=true)
        const hlHtml = hotelList.renderHotelsSection(
            { id: 'p1', request: { destination: 'Đà Nẵng', departDate: '2026-06-01', returnDate: '2026-06-03', days: 3, adults: 2, children: 0 }, hotels: [{ id: 'h0', name: 'Visible Hotel', area: 'TT', address: '1 A', stars: '4★', rating: '9.0/10', estimatedNightlyVnd: 1000000, totalEstimatedVnd: 2000000, highlights: [], amenities: [] }] },
            { sort: 'best', star: 'all', minRating: 'all', maxBudget: 'all', propType: 'all', quickFlags: [], query: '' },
            { hotelPage: 1, shouldShowHotelMap: true, focusedHotelId: null, isHotelsLoading: false, priceMode: 'group', outOfBoundsSelected: [{ id: 'h1', name: 'PinnedNoCoords', selected: true, lat: Number.NaN, lng: Number.NaN, estimatedNightlyVnd: 1000000, totalEstimatedVnd: 2000000, stars: '4★', rating: '9.0/10', area: 'TT', address: '1 A', highlights: [], amenities: [] }] }
        );
        assert.match(hlHtml, /tp-hotel-pinned-oob/);

        // trip-edit.controller L136: return airport matched ONLY by days.includes(prevLastDay)
        const mkIn = v => ({ value: v, classList: { remove() {}, toggle() {} }, getAttribute: () => null, setAttribute() {}, removeAttribute() {}, nextElementSibling: null, ownerDocument: { createElement: () => ({ className: '', setAttribute() {}, textContent: '' }) }, insertAdjacentElement() {}, focus() {}, scrollIntoView() {} });
        let savedEdit = null;
        const editCtx = {
            _plan: {
                id: 'p1', request: { origin: 'Hà Nội', destination: 'Đà Nẵng', departDate: '2026-06-01', returnDate: '2026-06-03', days: 3, adults: 2, children: 0 },
                flights: [], returnFlights: [], trains: [], returnTrains: [], hotels: [],
                places: [{ id: 'ap-custom', name: 'DAD', category: 'airport', selected: true, day: 1, days: [3], lat: 16.05, lng: 108.2 }],
                itinerary: [{ day: 1, date: '2026-06-01', blocks: [] }],
                budget: { items: [], totalVnd: 0, perPersonVnd: 0 }
            },
            _isEditingTripBar: true, _inlineCal: { isOpen: false }, _routes: [],
            querySelector: s => s === '#tp-inline-origin' ? mkIn('Hà Nội') : s === '#tp-inline-dest' ? mkIn('Đà Nẵng')
                : s === '#tp-inline-depart' ? mkIn('2026-06-01') : s === '#tp-inline-return' ? mkIn('2026-06-02')
                : s === '#tp-inline-depart-display' ? mkIn('01/06/2026') : s === '#tp-inline-return-display' ? mkIn('02/06/2026')
                : s === '#tp-inline-adults' ? mkIn('2') : s === '#tp-inline-children' ? mkIn('0') : null,
            querySelectorAll: () => [],
            getPlaces() { return this._plan.places; },
            buildTripHeadline: () => 'H', buildTripSummary: () => 'S',
            recalcFlightHotelBudget: p => p,
            persistPlan(p) { savedEdit = p; }, renderView() {}, dispatchEvent(ev) { if (ev?.detail?.plan) savedEdit = ev.detail.plan; return true; }
        };
        globalThis.document = { getElementById: () => null };
        assert.equal(tripEdit.TripEditMethods.prototype.applyInlineTripEdit.call(editCtx), true);
        assert.equal(savedEdit.places[0].day, 2);

        // itinerary-days L167 (weather + block w/o category, linkedPlace has category) & L218 (neither linkedPlace nor block has category -> 'play')
        const daysHtml = itinDaysRend.renderDaysTab({
            id: 'p1', request: { destination: 'Đà Nẵng', departDate: '2026-06-01', returnDate: '2026-06-01', days: 1, adults: 2, children: 0 },
            weather: { destination: { city: 'Đà Nẵng', currentTempC: 30, currentCondition: 'Rain', currentIcon: 'rain', avgMinC: 25, avgMaxC: 32, days: [{ date: '2026-06-01', minC: 25, maxC: 32, rainProb: 85, condition: 'Heavy Rain', icon: 'heavyRain', hourly: [{ hour: '09:00', tempC: 28, rainProb: 90, condition: 'Rain', icon: 'rain' }] }] } },
            places: [{ id: 'p1', name: 'My Khe Beach', category: 'play' }],
            itinerary: [{ day: 1, date: '2026-06-01', title: 'D1', blocks: [
                { time: '09:00', place: 'My Khe Beach', placeId: 'p1' },
                { time: '14:00', place: 'Mystery Stop', imageUrl: 'https://img.test/m.jpg' }
            ] }]
        }, 1, 'schedule');
        assert.match(daysHtml, /My Khe Beach/);

        // trains.helper L53 (seatClass filter using cabin fallback) & L67 (best sort with estimatedPriceVnd=0)
        const trRes = trainsHelper.filterAndSortTrains([
            { id: 't1', trainType: 'regular', seatClass: '', cabin: 'Khoang 4 VIP', departureTime: '08:00', duration: '10h', estimatedPriceVnd: 0 },
            { id: 't2', trainType: 'high-speed', seatClass: 'berth_4_vip', departureTime: '09:00', duration: '8h', estimatedPriceVnd: 0 }
        ], { sort: 'best', trainType: 'all', seatClass: 'berth_4_vip', timeWindow: 'all' });
        assert.equal(trRes.length, 2);

        // flights.helper L71 (empty airlineCode via whitespace airline) & flights.renderer L176 (last page disabled)
        const tripUrlNoAir = flightsHelper.buildLiveTripComUrl(
            { request: { origin: 'Hà Nội', destination: 'Đà Nẵng', departDate: '2026-06-01', returnDate: '2026-06-03', adults: 2, children: 0 } },
            { airline: '   ', airlineCode: '', cabin: 'Economy', stops: 'Bay thẳng' }
        );
        assert.equal(tripUrlNoAir.includes('airline='), false);
        const manyFl = Array.from({ length: 25 }, (_, i) => ({ id: `f${i}`, airline: 'VN', flightNumber: `VN${i}`, departureTime: '08:00', arrivalTime: '09:30', duration: '1h30m', stops: 'Bay thẳng', cabin: 'Economy', estimatedPriceVnd: 1000000 }));
        const flLast = flightsRend.renderFlightsSection(
            { request: { origin: 'Hà Nội', destination: 'Đà Nẵng', departDate: '2026-06-01', returnDate: '2026-06-04', days: 4, adults: 2, children: 0 }, flights: manyFl },
            { sort: 'best', stops: 'all', airline: 'all', timeWindow: 'all' },
            { flightPage: 4, expandedFlightId: null, isFlightsLoading: false, priceMode: 'group', activeLeg: 'outbound', activeTransportMode: 'flight', focusedTrainId: null }
        );
        assert.match(flLast, /data-flight-page="5" disabled/);

        // trip-form.element L196 (curReturn >= iso)
        const tf = Object.create(tripFormMod.TripFormElement.prototype);
        tf._state = { origin: 'HN', destination: 'DN', departDate: '2026-06-01', returnDate: '2026-06-15', days: 4, adults: 2, children: 0 };
        tf._cal = { isOpen: false, picking: 'depart', viewYear: 2026, viewMonth: 5 };
        let appliedRet = '';
        tf.applyDateValues = (_d, r) => { appliedRet = r; };
        tf.renderCalendarHost = () => {};
        const mkF = (v = '') => { const ls = {}; return { value: v, disabled: false, closest: () => null, addEventListener(e, fn) { (ls[e] = ls[e] || []).push(fn); }, fire(e, ev = {}) { (ls[e] || []).forEach(fn => fn(ev)); }, nextElementSibling: null, getAttribute: () => null, removeAttribute() {}, classList: { remove() {}, toggle() {} }, querySelectorAll: () => [] }; };
        const fnodes = { '#tp-depart-display': mkF('05/06/2026'), '#tp-return': mkF('2026-06-15') };
        tf.querySelector = s => fnodes[s] || null; tf.querySelectorAll = () => [];
        tf.bindEvents();
        fnodes['#tp-depart-display'].fire('change');
        assert.equal(appliedRet, '2026-06-15');

        // history.store L33 (saveDeletedTombstones w/ localStorage undefined AND defined) & L128
        globalThis.localStorage = undefined;
        assert.deepEqual(historyStore.saveDeletedTombstones({}), {});
        const mem = new Map();
        globalThis.localStorage = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k) };
        assert.deepEqual(historyStore.saveDeletedTombstones({}), {});
        assert.deepEqual(historyStore.loadSavedTrips(), []);
        assert.deepEqual(historyStore.saveAllTrips([]), []);

        // plan.factory L18 (VI empty destination), visa-export L148 (empty title fallback), osm-normalize L37 (EN & VI with/without names)
        assert.match(planFactory.createManualTripPlan({ origin: 'HN', destination: '', departDate: '2026-06-01', returnDate: '2026-06-01', days: 1, adults: 2, children: 0, lang: 'vi' }, 'vi').headline, /Chuyến đi mới/);
        const vd = visaExport.buildVisaItineraryDoc({
            id: 'p1', request: { origin: 'HN', destination: 'DN', departDate: '2026-06-01', returnDate: '2026-06-01', days: 1, adults: 2, children: 0 },
            flights: [], hotels: [
                { id: 'h1', name: 'A', selected: true, roomType: '', stars: '', checkInTime: '' },
                { id: 'h2', name: 'B', selected: true, roomType: 'Deluxe', stars: '4★', checkInTime: '14:00' }
            ], places: [], itinerary: [{ day: 1, date: '2026-06-01', title: '', blocks: [] }]
        }, { langMode: 'bi' });
        assert.equal(vd.itineraryDays[0].activities[0], 'City sightseeing & leisure');
        assert.equal(vd.hotels[0].roomNote, 'Standard Room');
        assert.match(vd.hotels[1].roomNote, /Check-in 14:00/);
        const normEn = osmNorm.normalizeOsmDestinationElements([
            { id: 1, lat: 16.05, lon: 108.22, tags: { amenity: 'restaurant', 'name:en': 'Beach Resto', name: 'Quán Biển' } },
            { id: 2, lat: 16.05, lon: 108.22, tags: { amenity: 'restaurant' } }
        ], 'Da Nang', 2, 1, 1, 'en');
        assert.equal(normEn.places[0].name, 'Beach Resto');
        const normVi = osmNorm.normalizeOsmDestinationElements([
            { id: 3, lat: 16.05, lon: 108.22, tags: { amenity: 'restaurant' } },
            { id: 4, lat: 16.05, lon: 108.22, tags: { amenity: 'restaurant', 'name:en': 'EnOnly' } }
        ], 'Đà Nẵng', 2, 1, 1, 'vi');
        assert.equal(normVi.places[0].name, 'EnOnly');

        // filter-collapse L39 (mobile viewport + missing pane), offline-schematic L112 (activeDay>0), trip-map.renderer L166, trip-media-gallery L55 (both truthy & null newVal)
        globalThis.window = { innerWidth: 375 };
        assert.equal(filterCollapse.collapseTabFiltersAndFocus({ querySelector: () => null }, 'hotels'), false);
        assert.match(offSchem.renderOfflineRouteSchematic({ width: 400, height: 300, places: [{ id: 'p1', name: 'A', category: 'play', lat: 16.05, lng: 108.22 }], routes: [], activeDay: 2, destinationCity: 'Đà Nẵng', focusedPlace: null }), /<svg/);
        assert.match(tripMapRend.renderTripMapPopup({ id: 'p1', name: 'Cafe', category: 'food', lat: 16.05, lng: 108.22, rating: 4.5, reviewCount: 0 }, 'Đà Nẵng', false, 0), /4\.5/);
        const mg = Object.create(mediaGallery.TripMediaGalleryElement.prototype);
        const fb = { textContent: '' }; Object.defineProperty(mg, 'isMounted', { value: true }); mg.querySelector = () => fb;
        mg.attributeChangedCallback('no-photo-label', '', 'No Photo');
        assert.equal(fb.textContent, 'No Photo');
        mg.attributeChangedCallback('no-photo-label', 'No Photo', null);
        assert.equal(fb.textContent, '');

        // notebook-json.validator L50, notebook-transport.sanitizer L60 (seatOptions empty -> undefined)
        const nbRes = nbVal.validateAndSanitizeNotebookJson(JSON.stringify({ hotels: [{ id: '', name: { vi: 'Khách Sạn Biển', en: '' } }] }));
        assert.equal(nbRes.isValid, true);
        const trAmen = nbTrans.sanitizeTransportRecord({ trainCode: 'SE1', amenities: ['Wifi', 'AC'], seatOptions: [{ seatClass: '' }] }, 0, 'outbound', 'train');
        assert.equal(trAmen.seatOptions, undefined);
        const trSeats = nbTrans.sanitizeTransportRecord({ trainCode: 'SE2', seatOptions: [{ seatClass: 'soft_seat', label: 'Soft', estimatedPriceVnd: 500000 }] }, 1, 'outbound', 'train');
        assert.equal(trSeats.seatOptions.length, 1);

        // bilingual-dynamic L18 (empty dest falls back to plan.request.destination)
        assert.ok(biDyn.buildDynamicHotels('', 'dn', [], { request: { destination: 'Đà Nẵng' } }, '2026-06-01T00:00:00Z').length > 0);
    });

    it('covers async osm, place-image, map-offline-ui, bilingual-store & cloud-db remaining branches', async () => {
        // osm-places L266 & L279 (empty destination + empty display_name/address -> localizedAddr empty)
        globalThis.fetch = async () => ({ ok: true, json: async () => [{ place_id: 9, name: 'Spot', display_name: '', address: {}, lat: '16.05', lon: '108.22' }] });
        const sp = await osmPlaces.searchPlacesInCity('Spot', '', 16.05, 108.22, 'en');
        assert.equal(sp.length, 1);

        // osm-destination L162 (debouncedGeocodeDestination default debounceMs) & L259 (empty normalized -> null)
        const pDeb1 = osmDest.debouncedGeocodeDestination('DebDefaultCity');
        const pDeb2 = osmDest.debouncedGeocodeDestination('DebDefaultCity', { debounceMs: 0, fetchFn: async () => ({ ok: true, json: async () => [] }) });
        assert.equal(await pDeb1, null);
        assert.equal(await pDeb2, null);
        const ovNone = await osmDest.fetchDestinationPlacesOverpass('NoElementsCity99', {
            lang: 'en', fallbackCenter: { lat: 16.05, lng: 108.22 },
            fetchFn: async u => String(u).includes('nominatim')
                ? { ok: true, json: async () => [] }
                : { ok: true, json: async () => ({ elements: [{ id: 1, lat: 16.05, lon: 108.22, tags: {} }] }) }
        });
        assert.equal(ovNone.source, 'fallback');

        // place-image.helper L210 & L226, place-image-providers L166 (multi-word non-match), place-reconcile.merge L29/31 (empty destination)
        globalThis.fetch = async () => ({ ok: true, json: async () => ({ query: { pages: { '1': { title: 'My Khe Beach', thumbnail: { source: 'https://upload.wikimedia.org/My_Khe_Beach.jpg' }, imageinfo: [{ thumburl: 'https://upload.wikimedia.org/My_Khe_Beach.jpg' }] } } } }) });
        const enr = await placeImg.enrichPlacesWithRealImages([{ id: 'p99', name: 'My Khe Beach', category: 'play' }], 'Đà Nẵng');
        assert.equal(enr.length, 1);
        const imgProv = await load('src/services/place-image-providers.helper.ts');
        assert.deepEqual(await imgProv.searchWikidataEntityImages('Hoi An', { name: 'Hội An', category: 'play' }, async () => ({ ok: true, json: async () => ({ search: [{ id: 'Q1', label: 'Eiffel Tower', description: 'Paris' }, { id: 'Q2', label: 'Hoi An', description: 'Ancient Town' }] }) })), []);
        const recMerge = await load('src/services/place-reconcile.merge.helper.ts');
        const rEmpty = { id: 'h1', name: { vi: 'H', en: 'H' }, area: { vi: '', en: '' }, address: { vi: '', en: '' }, lat: 16, lng: 108, stars: '4★', rating: 8.5 };
        assert.equal(recMerge.mergeHotelRecord(rEmpty, { name: 'H', area: '', address: '', lat: 16, lng: 108 }, '', 'dn', '2026-06-01T00:00:00Z', 0).address.vi, '');
        assert.equal(recMerge.mergeHotelRecord(rEmpty, { name: 'H', area: '', address: '123 Le Loi', lat: 16, lng: 108 }, '', 'dn', '2026-06-01T00:00:00Z', 0).address.vi, '123 Le Loi');

        // map-offline-ui L211 (!isCurrent() after getCachedTileObjectUrl)
        let checks = 0;
        await mapOfflineUi.hydrateMapTileImages(
            { querySelectorAll: () => [{ hidden: true, dataset: { tileZ: '12', tileX: '1', tileY: '1' }, getAttribute: () => null }] },
            false, () => { checks++; return checks <= 1; }, 'vi'
        );

        // bilingual-store L47 (non-array tp_col_test_hotels_x)
        const lsMap = new Map([['tp_col_test_hotels_x', '{"bad":1}']]);
        globalThis.indexedDB = undefined;
        globalThis.localStorage = { getItem: k => lsMap.get(k) ?? null, setItem: (k, v) => lsMap.set(k, String(v)), removeItem: k => lsMap.delete(k) };
        assert.deepEqual(await biStore.readCollectionRegion('hotels', 'x'), []);

        // notebook-hydration L174 (force upsertCollectionRegion rejection via throwing indexedDB getter)
        const nbHyd = await load('src/features/notebook-bridge/infrastructure/notebook-hydration.service.ts');
        Object.defineProperty(globalThis, 'indexedDB', { configurable: true, get() { throw new Error('idb-denied'); } });
        try {
            const failStore = await nbHyd.hydrateNotebookImport(
                { id: 'p1', request: { origin: 'HN', destination: 'DN', departDate: '2026-06-01', returnDate: '2026-06-03', days: 3, adults: 2, children: 0 }, flights: [], hotels: [], places: [], itinerary: [] },
                { flights: [], returnFlights: [], trains: [], returnTrains: [], sources: [], hotels: [{ id: 'h2', name: { vi: 'KS', en: 'H' }, area: { vi: 'A', en: 'A' }, address: { vi: 'B', en: 'B' }, description: { vi: 'D', en: 'D' }, amenities: { vi: [], en: [] }, stars: '4★', rating: 8.5, estimatedNightlyVnd: 1000000, hasValidCoords: true, hasValidImage: true, lat: 16, lng: 108, imageUrl: 'https://a.test/1.jpg', images: ['https://a.test/1.jpg'] }], foods: [], activities: [] },
                { mode: 'merge', lang: 'vi' }, { fallbackCenter: { lat: 16.05, lng: 108.22 } }
            );
            assert.deepEqual(failStore.summary.storeFailures, ['hotels']);
        } finally {
            Object.defineProperty(globalThis, 'indexedDB', { configurable: true, writable: true, value: origIdb });
        }

        // cloud-db.service L77 (error object with string code)
        globalThis.fetch = async () => { throw { code: 'PERMISSION_DENIED', message: 'denied' }; };
        assert.equal(await cloudDb.pushTripsToCloud([], {}, { databaseUrl: 'https://custom.db/trips' }, { isForce: true }), false);
    });
});
