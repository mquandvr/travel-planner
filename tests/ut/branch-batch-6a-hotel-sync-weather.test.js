const { describe, it, before, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const load = rel => loadTsModule(path.join(ROOT, rel));

let hotelCard;
let hotelCardDetails;
let hotelArea;
let hotelMapMod;
let hotelPopup;
let hotelList;
let hotelCache;
let hotelToolbar;
let hotelFilters;
let hotelWiki;
let setLanguage;

const origFetch = globalThis.fetch;
const origNav = globalThis.navigator;
const origDoc = globalThis.document;
let activeHotelMap = null;

before(async () => {
    hotelCard = await load('src/features/hotel/ui/hotel-card.renderer.ts');
    hotelCardDetails = await load('src/features/hotel/ui/hotel-card-details.renderer.ts');
    hotelArea = await load('src/features/hotel/infrastructure/hotel-area-source.helper.ts');
    hotelMapMod = await load('src/features/hotel/ui/hotel-map.element.ts');
    hotelPopup = await load('src/features/hotel/ui/hotel-map-popup.renderer.ts');
    hotelList = await load('src/features/hotel/ui/hotel-list.renderer.ts');
    hotelCache = await load('src/features/hotel/domain/hotel-bounds-cache.helper.ts');
    hotelToolbar = await load('src/features/hotel/ui/hotel-toolbar.renderer.ts');
    hotelFilters = await load('src/features/hotel/ui/hotel-filters.helper.ts');
    hotelWiki = await load('src/features/hotel/infrastructure/hotel-wikimedia-image.helper.ts');
    ({ setLanguage } = await load('src/core/i18n/index.ts'));
});

afterEach(() => {
    activeHotelMap?._precacheAbort?.abort();
    activeHotelMap = null;
    globalThis.fetch = origFetch;
    if (origNav === undefined) delete globalThis.navigator;
    else Object.defineProperty(globalThis, 'navigator', { value: origNav, configurable: true, writable: true });
    globalThis.document = origDoc;
    setLanguage('vi');
});

describe('hotel UI renderers & filters remaining branches', () => {
    it('covers hotel-card, hotel-card-details, hotel-popup, hotel-list, hotel-toolbar, hotel-filters & hotel-bounds-cache', () => {
        // hotel-card: amenities present, unselected/unfocused sibling, shouldShowHotelMap: true, group priceMode, stars+rating+dist-only
        const cardHtml = hotelCard.renderHotelGroupCard(
            {
                key: 'g2',
                lead: {
                    id: 'h1', name: 'Sea Hotel', area: '', address: '', distanceNote: '200m to beach',
                    stars: '5★', rating: '9.2', estimatedNightlyVnd: 2_000_000, totalEstimatedVnd: 4_000_000,
                    amenities: ['Pool', 'Spa']
                },
                siblings: [
                    { id: 'h2', name: 'Sub', selected: false, stars: '4★', rating: '8.5', address: '1 Main', area: 'Beach', estimatedNightlyVnd: 1_500_000 }
                ]
            },
            { request: { destination: '', days: 3, adults: 2, children: 0 } },
            { nights: 2, rooms: 1, focusedHotelId: null, shouldShowHotelMap: true, priceMode: 'group', activePhotoByHotel: {}, scaleHotelPrice: v => v }
        );
        assert.match(cardHtml, /200m to beach/);
        assert.match(cardHtml, /data-focus-hotel-map="h2"/);
        assert.doesNotMatch(cardHtml, /<details class="tp-hotel-sublist" open>/);

        // hotel-card-details: isOpenByDefault=false, non-array reviews, no reviewCountLabel
        const revClosed = hotelCardDetails.renderReviews({ id: 'h1', name: 'H', reviews: undefined });
        assert.doesNotMatch(revClosed, /open/);

        // hotel-map-popup: EN View label, highlights fallback, otaLinks.googleHotels, empty addr
        setLanguage('en');
        const popEn = hotelPopup.renderHotelMapPopup(
            { id: 'h1', name: 'Stay', area: '', address: '', highlights: ['WiFi'], otaLinks: { googleHotels: 'https://g.test' }, estimatedNightlyVnd: 0 },
            { isOfflineMode: false, destinationCity: '', priceDivisor: 1, lang: 'en' }
        );
        assert.match(popEn, /https:\/\/g\.test/);
        const popEmpty = hotelPopup.renderHotelMapPopup(
            { id: 'h2', name: 'Stay2', area: '', address: '', amenities: [], highlights: [], estimatedNightlyVnd: 0 },
            { isOfflineMode: false, destinationCity: '', priceDivisor: 1, lang: 'vi' }
        );
        assert.doesNotMatch(popEmpty, /tp-map-popup-addr-row/);

        // hotel-list: fallback plan.hotels, missing adults, pinned hotel without finite lat
        setLanguage('vi');
        const listHtml = hotelList.renderHotelsSection(
            { request: { destination: 'Đà Nẵng', days: 2, adults: 0, children: 0 }, hotels: [{ id: 'hp1', name: 'Pinned', selected: true, lat: Number.NaN, lng: Number.NaN }] },
            { star: 'all', sort: 'recommended', quick: 'all' },
            1,
            { activePhotoByHotel: {}, focusedHotelId: null, shouldShowHotelMap: true, priceMode: 'group', isHotelsLoading: false }
        );
        assert.doesNotMatch(listHtml, /data-focus-pinned-hotel="hp1"/);

        // hotel-toolbar: extraPerks checked
        const tbHtml = hotelToolbar.renderHotelToolbar({
            plan: { request: { destination: 'Đà Nẵng', days: 2, adults: 2, children: 0 } },
            state: { star: 'all', sort: 'recommended', extraPerks: ['free_wifi', 'pool', 'parking', 'breakfast', 'gym', 'spa', 'airport_shuttle', 'family'] },
            allHotels: [], visibleCount: 0, rooms: 1, isHotelsLoading: false, shouldShowHotelMap: false
        });
        assert.match(tbHtml, /checked/);

        // hotel-filters: bedType without roomType/reason, minRating pass, groupHotelsByAddress missing id fallback
        const filt = hotelFilters.filterAndSortHotels([
            { id: '', name: 'Unnamed Stay', stars: '4★', rating: '9.0', address: '', area: '' }
        ], { star: 'all', minRating: '8.5', bedType: 'double', sort: 'recommended', quick: 'all' });
        assert.equal(filt.length, 0);
        const grp = hotelFilters.groupHotelsByAddress([{ id: '', name: 'Solo Hotel', address: '', area: '' }]);
        assert.equal(grp.length, 1);

        // hotel-bounds-cache: no activeSearchBounds branches
        const cache = new hotelCache.HotelBoundsCache();
        cache.resetForDestination('dn', [{ id: 'h1', name: 'A', lat: 16.05, lng: 108.22 }]);
        assert.equal(cache.getHotelsInActiveBounds().length, 1);
        assert.equal(cache.getSelectedOutsideActiveBounds().length, 0);
    });
});

describe('hotel-area-source, hotel-map.element & hotel-wikimedia-image remaining branches', () => {
    it('covers nominatim sparse rows, abort mid-overpass/nominatim, hotel-map page-planner/events & wikimedia empty images', async () => {
        // nominatimToElements: class fallback, missing address/namedetails/extratags, osm_id & out.length fallbacks
        const els = hotelArea.nominatimToElements([
            { lat: '16.05', lon: '108.22', class: 'tourism', osm_id: 123, osm_type: 'way', name: 'A' },
            { lat: '16.06', lon: '108.23', name: 'B' }
        ]);
        assert.equal(els.length, 2);
        assert.equal(els[0].id, '123');
        assert.equal(els[1].id, '1');

        // Abort right after overpass finishes & abort inside nominatim catch
        Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true, writable: true });
        const ac1 = new AbortController();
        const bounds = { south: 16, north: 16.1, west: 108.1, east: 108.3 };
        const r1 = await hotelArea.fetchAreaHotelElements(bounds, 'vi', ac1.signal, async () => {
            ac1.abort();
            return { ok: false, json: async () => ({}) };
        });
        assert.equal(r1.status, 'aborted');

        const ac2 = new AbortController();
        let calls = 0;
        const r2 = await hotelArea.fetchAreaHotelElements(bounds, 'vi', ac2.signal, async url => {
            calls++;
            if (url.includes('nominatim')) { ac2.abort(); throw new Error('aborted'); }
            return { ok: false, json: async () => ({}) };
        });
        assert.equal(r2.status, 'aborted');
        assert.ok(calls >= 1);

        // hotel-map.element: page-planner suffix, _precacheAbort.abort(), hotel images array, drag-moved skip, missing stage
        const hm = Object.create(hotelMapMod.HotelMapElement.prototype);
        hm._hotels = [{ id: 'h1', name: 'H1', lat: 16.05, lng: 108.22, imageUrl: 'https://img.test/a.jpg', images: undefined }];
        hm._focusedId = null; hm._centerLat = 16.05; hm._centerLng = 108.22; hm._zoom = 13; hm._width = 600; hm._height = 400;
        hm._destLat = 16.05; hm._destLng = 108.22; hm._destinationKey = 'dn'; hm._destinationCity = 'Đà Nẵng';
        hm._priceDivisor = 1; hm._renderSeq = 0; hm._isDragging = false; hm._hasDragMoved = false;
        hm._offlineState = { cachedRange: null, isCacheChecked: false, isDownloading: false, percent: 0, completed: 0, total: 0, savedBytes: 0 };
        hm._precacheAbort = new AbortController();
        const bgNode = { id: 'hm1', dataset: {} };
        const listeners = {};
        const mkBtn = key => ({ dataset: { hmapPin: 'h1' }, addEventListener(_e, fn) { listeners[key] = fn; } });
        const dlBtn = mkBtn('dl');
        const pinBtn = mkBtn('pin');
        hm.innerHTML = '';
        hm.closest = sel => sel.includes('page-planner') ? { tagName: 'PAGE-PLANNER' } : null;
        hm.querySelectorAll = sel => sel === '[id]' ? [bgNode] : (sel === '[data-hmap-pin]' ? [pinBtn] : []);
        hm.querySelector = sel => sel.includes('btn-map-offline-dl') ? dlBtn : null;
        globalThis.document = { getElementById: () => null };
        globalThis.fetch = async () => ({ ok: false, status: 503 });
        activeHotelMap = hm;
        hm.renderView();
        assert.equal(bgNode.id, 'hm1--bg-planner');
        hm._hasDragMoved = true;
        listeners.pin({ stopPropagation() {} });
        listeners.dl({ stopPropagation() {} });
        hm._precacheAbort?.abort();
        await new Promise(r => setTimeout(r, 20));

        // hotel-wikimedia-image: hotel without images array
        const enriched = await hotelWiki.enrichHotelsWithWikimediaImages(
            [{ id: 'hw1', name: 'Sala Hotel', lat: 16.05, lng: 108.24, imageUrl: '', images: undefined }],
            'Đà Nẵng', {}, { fetchFn: async () => ({ ok: true, json: async () => ({ query: { pages: {} }, search: [] }) }) }
        );
        assert.equal(enriched.length, 1);
    });
});
