const { describe, it, before, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const load = rel => loadTsModule(path.join(ROOT, rel));

let hotelArea;
let hotelCard;
let customPlace;
let itinExport;
let tripFormMod;
let tripMapMod;
let setLanguage;

const origNav = globalThis.navigator;
const origDoc = globalThis.document;
const origWin = globalThis.window;

before(async () => {
    hotelArea = await load('src/features/hotel/infrastructure/hotel-area-source.helper.ts');
    hotelCard = await load('src/features/hotel/ui/hotel-card.renderer.ts');
    customPlace = await load('src/features/itinerary/domain/custom-place.helper.ts');
    itinExport = await load('src/features/itinerary/domain/itinerary-export.ts');
    tripFormMod = await load('src/features/trip-form/ui/trip-form.element.ts');
    tripMapMod = await load('src/features/map/ui/trip-map.element.ts');
    ({ setLanguage } = await load('src/core/i18n/index.ts'));
});

afterEach(() => {
    if (origNav === undefined) delete globalThis.navigator;
    else Object.defineProperty(globalThis, 'navigator', { value: origNav, configurable: true, writable: true });
    globalThis.document = origDoc;
    globalThis.window = origWin;
    setLanguage('vi');
});

describe('hotel-area-source.helper.ts & hotel-card.renderer.ts edge branches', () => {
    it('covers Nominatim hotel fallback normalization, offline/abort guards, and hotel card edge states', async () => {
        const bounds = { south: 16, north: 16.1, west: 108.1, east: 108.3 };
        Object.defineProperty(globalThis, 'navigator', { value: { onLine: false }, configurable: true, writable: true });
        const off = await hotelArea.fetchAreaHotelElements(bounds, 'Đà Nẵng');
        assert.equal(off.status, 'unavailable');

        Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true, writable: true });
        const ac = new AbortController();
        ac.abort();
        const ab = await hotelArea.fetchAreaHotelElements(bounds, 'Đà Nẵng', ac.signal);
        assert.equal(ab.status, 'aborted');

        // Overpass fails -> Nominatim fallback exercises non-array, invalid lat/lon, non-tourism skip, full address/names fields
        const mockFetch = async url => {
            if (url.includes('overpass')) return { ok: false, json: async () => ({}) };
            return {
                ok: true,
                json: async () => ([
                    { lat: 'bad', lon: 'bad' },
                    { lat: '16.05', lon: '108.22', class: 'amenity', name: 'Cafe' },
                    {
                        lat: '16.06', lon: '108.23', category: 'tourism', type: '', place_id: 99,
                        name: 'Fallback Inn',
                        namedetails: { 'name:vi': 'Khách sạn Mẫu', 'name:en': 'Sample Hotel' },
                        address: { neighbourhood: 'An Thuong', district: 'Ngu Hanh Son', town: 'Da Nang' },
                        extratags: { stars: '4', website: 'https://sample.test' }
                    }
                ])
            };
        };
        const origFetch = globalThis.fetch;
        globalThis.fetch = mockFetch;
        try {
            const res = await hotelArea.fetchAreaHotelElements(bounds, 'vi');
            assert.equal(res.status, 'ok');
            assert.equal(res.source, 'nominatim');
            assert.ok(res.elements.length >= 1);
            assert.deepEqual(hotelArea.nominatimToElements({ notArray: true }), []);
        } finally {
            globalThis.fetch = origFetch;
        }

        // Hotel card renderer: missing destination/name so buildLiveHotelLinks returns null -> hits safeExternalHref + zero price + sibling states
        const html = hotelCard.renderHotelGroupCard(
            {
                key: 'g1',
                lead: {
                    id: 'h1', name: '', area: '', address: '', stars: '', rating: '—',
                    estimatedNightlyVnd: 0, totalEstimatedVnd: 0, highlights: ['Pool'],
                    tripComUrl: 'javascript:alert(1)', bookingUrl: 'https://booking.example/h1',
                    imageUrl: '/assets/hotels/default.jpg'
                },
                siblings: [
                    { id: 'h2', name: 'Sub Hotel', selected: true, stars: '4★', rating: '—', address: '', area: 'Beach', estimatedNightlyVnd: 0 }
                ]
            },
            { request: { destination: '', days: 2, adults: 1, children: 0 } },
            {
                nights: 1,
                rooms: 1,
                focusedHotelId: 'h2',
                shouldShowHotelMap: false,
                priceMode: 'perPerson',
                activePhotoByHotel: {},
                scaleHotelPrice: v => v
            }
        );
        assert.match(html, /www\.google\.com\/travel\/hotels/);
        assert.match(html, /is-map-focused/);
    });
});

describe('custom-place.helper.ts & itinerary-export.ts edge branches', () => {
    it('covers custom hotel/food/play validation & EN/VI defaults plus export edge fallbacks', () => {
        assert.ok(customPlace.validateCustomPlace({ name: '   ' }));
        const pFoodEn = customPlace.createCustomPlace({ name: 'Pho', category: 'food', area: '', address: '', highlight: '', priceVnd: 0, lat: 16.05, lng: 108.22 }, [], 'en');
        assert.match(pFoodEn.highlight, /Custom dining/);
        const pPlayEn = customPlace.createCustomPlace({ name: 'Peak', category: 'play', area: '', address: '', highlight: '', priceVnd: 0 }, [], 'en');
        assert.match(pPlayEn.highlight, /Custom stop/);

        const hotelEn = customPlace.createCustomHotelOption(
            { ...pPlayEn, priceVnd: 0, imageUrl: 'https://img.test/h.jpg', images: ['https://img.test/h.jpg', 'bad-url'] },
            { name: 'Boutique', category: 'hotel', area: 'Center', address: '1 Main', highlight: '', priceVnd: 0, hasBidet: true, stars: '' },
            { request: { days: 0 } },
            'en'
        );
        assert.equal(hotelEn.stars, '4★');
        assert.match(hotelEn.bidetNote, /Marked as having/);

        const hotelViNoBidet = customPlace.createCustomHotelOption(
            { ...pPlayEn, priceVnd: 900000, imageUrl: 'not-a-url', images: undefined },
            { name: 'KS', category: 'hotel', area: 'TT', address: '1', highlight: '', priceVnd: 900000, hasBidet: false, stars: '3★' },
            { request: { days: 3 } },
            'vi'
        );
        assert.match(hotelViNoBidet.bidetNote, /không có vòi xịt/);

        // itinerary-export TSV + XLSX with minimal/sparse plan fields
        const sparsePlan = {
            id: 'exp-1',
            headline: 'Sparse Trip',
            request: { origin: 'Hanoi', destination: 'Hue', departDate: '2026-06-01', returnDate: '2026-06-02', days: 2, adults: 0, children: 0 },
            flights: [],
            hotels: [{ id: 'h1', name: 'H1', selected: true, highlights: ['WiFi'] }],
            places: [{ id: 'p1', name: 'P1', category: 'play', selected: true }],
            itinerary: [{ day: 1, date: '', title: 'D1', blocks: [{ time: '', period: 'morning', place: '', detail: 'Walk\tfast' }] }],
            budget: { currency: 'VND', totalVnd: 0, perPersonVnd: 0, items: [] },
            checklist: [{ id: 'c1', text: 'Pack', done: false }]
        };
        const tsv = itinExport.buildGoogleSheetsTsv(sparsePlan);
        assert.match(tsv, /Walk fast/);
        const xlsx = itinExport.buildGoogleSheetXlsx({ ...sparsePlan, places: undefined });
        assert.ok(xlsx instanceof Uint8Array && xlsx.length > 100);
    });
});

describe('trip-form.element.ts & trip-map.base.ts remaining functions & branches', () => {
    it('covers trip-form calendar/swap/date/days/error branches and trip-map base helpers', () => {
        const tf = Object.create(tripFormMod.TripFormElement.prototype);
        tf._state = { origin: 'Hà Nội', destination: 'Đà Nẵng', departDate: '2026-06-01', returnDate: '2026-06-04', days: 4, adults: 2, children: 0 };
        tf._cal = { isOpen: false, month: 5, year: 2026, activeField: 'depart', hoverDate: null };
        tf.render = () => {};
        tf.querySelector = () => null;
        tf.querySelectorAll = () => [];
        tf.addEventListener = () => {};
        // Guard returns when DOM nodes absent
        tf.renderCalendarHost();
        tf.bindEvents();

        // Populate inputs & wire bindEvents + bindCalendarEvents to exercise all callbacks & guards
        const mkNode = (val = '') => {
            const ls = {};
            return {
                value: val, textContent: '', innerHTML: '', hidden: true, disabled: false,
                classList: { toggle() {}, add() {}, remove() {} },
                closest: () => ({ querySelector: () => badge }),
                querySelectorAll: () => [],
                addEventListener(ev, fn) { (ls[ev] = ls[ev] || []).push(fn); },
                fire(ev, e = {}) { (ls[ev] || []).forEach(fn => fn(e)); },
                setAttribute() {}, getAttribute: () => null, removeAttribute() {}, nextElementSibling: null,
                ownerDocument: { createElement: () => ({ className: '', setAttribute() {}, textContent: '' }) },
                insertAdjacentElement() {}, focus() {}, scrollIntoView() {}
            };
        };
        const badge = { textContent: '', hidden: true, classList: { toggle() {} } };
        const els = {
            '#tp-trip-form': mkNode(),
            '#tp-origin': mkNode('Hà Nội'),
            '#tp-destination': mkNode('UnknownCity'),
            '#tp-depart': mkNode(''),
            '#tp-return': mkNode(''),
            '#tp-depart-display': mkNode('invalid'),
            '#tp-return-display': mkNode('invalid'),
            '#tp-days': mkNode('0'),
            '#btn-submit-trip': mkNode(),
            '#btn-swap-route': mkNode(),
            '#tp-form-error': mkNode(),
            '#tp-cal-host': mkNode()
        };
        tf.querySelector = sel => els[sel] || null;
        tf.bindEvents();
        els['#tp-origin'].fire('input');
        els['#btn-swap-route'].fire('click');
        assert.equal(els['#tp-origin'].value, 'UnknownCity');
        els['#tp-depart-display'].fire('change');
        els['#tp-return-display'].fire('change');
        els['#tp-days'].fire('change');
        tf.renderCalendarHost();
        tf.openCalendar('return');
        assert.equal(tf._cal.picking, 'return');

        // trip-map.base helpers: precache fallback points, zoom limits, focus dismissal, getVisiblePlaces fallback
        const tm = Object.create(tripMapMod.TripMapElement.prototype);
        tm._data = {
            places: [{ id: 'p1', name: 'P1', category: 'play', lat: 16.05, lng: 108.22, selected: true, days: [2] }],
            routes: [{ day: 1, stops: [{ id: 'stop-only', name: 'S1', lat: 16.06, lng: 108.23 }], legs: [], totalDistanceKm: 0, totalDurationMin: 0 }],
            activeDay: 2,
            focusedPlaceId: 'stop-only'
        };
        tm._destLat = 16.05; tm._destLng = 108.22; tm._centerLat = 16.05; tm._centerLng = 108.22; tm._zoom = 13;
        tm._offlineState = { cachedRange: { minZoom: 11, maxZoom: 14, count: 1, totalBytes: 100 }, isCacheChecked: true, isDownloading: false, percent: 0, completed: 0, total: 0, savedBytes: 0 };
        assert.deepEqual(tm.getZoomLimits(true), { min: 11, max: 18 });
        assert.equal(tm.findFocusedPlace().id, 'stop-only');
        tm._data.focusedPlaceId = 'missing';
        assert.equal(tm.findFocusedPlace(), null);
        assert.equal(tm.visibleSelectedPlaces().length, 1);

        // Precache points fallback chain: destLat/Lng, then centerLat/Lng
        tm._data.places = [];
        assert.equal(tm.getPrecachePoints().length, 1);
        tm._destLat = null; tm._destLng = null;
        assert.equal(tm.getPrecachePoints().length, 1);

        // measureViewport guard when stage missing
        tm.querySelector = () => null;
        tm.measureViewport();

        // Outside click handler via onMount listener
        let ptrHandler = null;
        globalThis.document = { addEventListener(_ev, fn) { ptrHandler = fn; }, removeEventListener() {} };
        tm.renderView = () => {};
        tm.refreshCachedAreaStatus = () => {};
        tm.closePopup = () => { tm._data.focusedPlaceId = null; };
        tm.onMount();
        tm._data.focusedPlaceId = 'stop-only';
        ptrHandler({ target: { closest: () => ({}) } });
        assert.equal(tm._data.focusedPlaceId, 'stop-only');
        ptrHandler({ target: { closest: () => null } });
        assert.equal(tm._data.focusedPlaceId, null);
        ptrHandler({ target: { closest: () => null } });
    });
});
