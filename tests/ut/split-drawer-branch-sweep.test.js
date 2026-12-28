'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const loadSrc = rel => loadTsModule(path.join(ROOT, rel));

test('full branch sweep: split-map-shell, sidebars, nearby-places, place-detail, drawer renderer & element', async () => {
    const shell = await loadSrc('src/common/ui/split-map-shell.helper.ts');
    const nearby = await loadSrc('src/features/itinerary/domain/nearby-places.helper.ts');
    const detail = await loadSrc('src/features/itinerary/domain/place-detail.helper.ts');
    const drawerRen = await loadSrc('src/common/ui/trip-place-detail-drawer.renderer.ts');
    const drawerElMod = await loadSrc('src/common/ui/trip-place-detail-drawer.ts');
    const hotelSidebar = await loadSrc('src/features/hotel/ui/hotel-sidebar.renderer.ts');
    const surfaceSidebar = await loadSrc('src/features/itinerary/ui/renderers/surface-sidebar.renderer.ts');
    const mapTabRen = await loadSrc('src/features/itinerary/ui/renderers/itinerary-map-tab.renderer.ts');
    const pickerRen = await loadSrc('src/features/itinerary/ui/renderers/place-category-picker.renderer.ts');
    const tripMapMod = await loadSrc('src/features/map/ui/trip-map.element.ts');
    const bindSplit = await loadSrc('src/features/itinerary/ui/bindings/bind-split-drawer.helper.ts');
    const i18n = await loadSrc('src/core/i18n/index.ts');

    // 1. split-map-shell tie-break, no-coord items, empty area pills, active/inactive
    const pillsNoCoords = shell.extractQuickAreaPills(
        [{ area: 'Beta' }, { area: 'Alpha' }, { area: 'Alpha', lat: 10, lng: 106 }, { area: undefined }],
        '',
        'en'
    );
    assert.equal(pillsNoCoords[0].label, 'Alpha');
    assert.equal(pillsNoCoords[1].lat, undefined);
    const pillsTie = shell.extractQuickAreaPills([{ area: 'Zeta' }, { area: 'Alpha' }], '', 'en');
    assert.equal(pillsTie[0].label, 'Alpha');
    assert.equal(shell.matchesSelectedAreaKey(undefined, 'alpha'), false);
    assert.ok(shell.renderSplitMapOverlayChrome({
        surface: 'map', closeLabel: 'X', collapseLabel: 'C', expandLabel: 'E',
        isListCollapsed: false, areaPills: pillsNoCoords, areaAriaLabel: 'A', allAreasLabel: 'All'
    }).includes('data-map-area-pill="beta"'));
    assert.ok(shell.renderMobileMapSheetDialog({
        isOpen: true, surface: 'map', title: 'M', backLabel: 'B',
        areaPills: [], areaAriaLabel: 'A', allAreasLabel: 'All'
    }).includes('tp-mobile-map-sheet-stage'));
    assert.ok(shell.renderMobileMapSheetDialog({
        isOpen: true, surface: 'map', title: 'M', backLabel: 'B',
        areaPills: pillsNoCoords, areaAriaLabel: 'A', allAreasLabel: 'All'
    }).includes('data-map-area-pill="beta"'));

    // 2. hotel-sidebar & surface-sidebar active + no-coord area branches
    const hsHtml = hotelSidebar.renderHotelListSidebar({
        destination: 'Da Nang',
        allHotels: [
            { id: 'h1', name: 'A', stars: '', area: 'Beach', freeCancellation: true, propertyType: 'Apartment', estimatedNightlyVnd: 1000000 },
            { id: 'h2', name: 'B', stars: '5★', area: 'City', estimatedNightlyVnd: 2000000 }
        ],
        visibleCount: 2,
        state: { star: 'all', propType: 'homes', minRating: '8.5', quick: 'all', quickToggles: ['freeCancel'], sort: 'recommended' },
        areaPills: [
            { key: 'beach', label: 'Beach', count: 1, lat: 16.05, lng: 108.24, isActive: true },
            { key: 'city', label: 'City', count: 1, isActive: false }
        ]
    });
    assert.ok(hsHtml.includes('data-area-lat="16.05"') && hsHtml.includes('is-active'));
    assert.ok(surfaceSidebar.renderSurfaceListSidebar({
        surface: 'play', destination: 'Da Nang', countLabel: '1/1',
        popularItems: [{ label: 'Open', dataAttr: 'data-x', value: '1', isActive: true }],
        categoryItems: [{ label: 'All', count: 1, dataAttr: 'data-y', value: 'all', isActive: false }],
        ratingItems: [{ label: '4.5+', dataAttr: 'data-r', value: '4.5', isActive: false }],
        areaPills: [{ key: 'city', label: 'City', count: 1, isActive: true }]
    }).includes('tp-sidebar-filter-btn is-active'));

    // 3. nearby-places edge cases (undefined lists, empty name, no coords, dupes, same name anchor)
    assert.deepEqual(nearby.findNearbyPlanPlaces({ lat: 16.05, lng: 108.22 }, { places: undefined, hotels: undefined }), []);
    const nearbyEdge = nearby.findNearbyPlanPlaces(
        { name: 'Self Place', lat: 16.05, lng: 108.22 },
        {
            places: [
                { id: 'p-bad', name: 'Bad', lat: NaN, lng: 108.22 },
                { id: 'p-empty', name: '   ', lat: 16.06, lng: 108.22 },
                { id: 'p-self', name: 'Self Place', lat: 16.06, lng: 108.22 },
                { id: 'p-ok', name: 'Near Spot', category: '', lat: 16.055, lng: 108.225, bilingual: { name: { vi: 'Near Spot', en: 'Near Spot' } } },
                { id: 'p-dup', name: 'Near Spot', category: 'food', lat: 16.056, lng: 108.226 }
            ],
            hotels: [
                { id: 'h-no-coord', name: 'No Coord Hotel' },
                { id: 'h-ok', name: 'Hotel Near', lat: 16.054, lng: 108.224, bilingual: { name: { vi: 'Hotel Near', en: 'Hotel Near' } } }
            ]
        }
    );
    assert.equal(nearbyEdge.length, 2);

    // 4. place-detail.helper & drawer renderer edge cases
    const edgePlan = {
        id: 'p-edge',
        request: { origin: 'HN', destination: '', departDate: '2027-02-01', returnDate: '2027-02-03', days: 0, adults: 0, children: 0, hotelRooms: 0 },
        budget: { totalVnd: 0, perPersonVnd: 0, currency: 'VND' },
        flights: [], returnFlights: [],
        hotels: [
            { id: 'h-bare', name: 'Bare Hotel', stars: '', area: '', rating: '—', estimatedNightlyVnd: 0, totalEstimatedVnd: 0, selected: false, highlights: ['Pool'], amenities: ['Wifi'], otaLinks: { googleHotels: 'javascript:alert(1)', trip: 'ftp://bad' }, reviews: [{ author: 'G', comment: 'Good' }, { author: 'Empty' }] },
            { id: 'h-bare2', name: 'Bare Hotel 2', stars: '3★', area: 'City', rating: '8.4', estimatedNightlyVnd: 0, totalEstimatedVnd: 1500000, selected: false, lat: 16.051, lng: 108.221 }
        ],
        places: [
            { id: 'pl-ht', name: 'Hotel Place', category: 'hotel', area: 'City', lat: 16.05, lng: 108.22, priceVnd: 0, priceNote: '', rating: 4.8, openHours: '00:00 - 24:00', selected: false, day: 1, days: [] },
            { id: 'pl-closed', name: 'Closed Play', category: 'play', area: 'City', lat: 16.052, lng: 108.222, priceVnd: 50000, priceNote: '50k', openHours: '03:00 - 03:01', selected: false, day: 1, days: [] },
            { id: 'pl-soon', name: 'Unknown Food', category: 'food', area: 'City', lat: 16.053, lng: 108.223, priceVnd: 0, priceNote: 'Free', openHours: '', selected: false, day: 1, days: [] }
        ],
        itinerary: [{
            day: 1, date: '2027-02-01', title: 'Day 1',
            blocks: [
                { time: '09:00', place: 'Bare Hotel', category: '', estimatedCostVnd: 0 },
                { time: '11:00', place: 'Standalone Spot', category: '', detail: 'Nice view', estimatedCostVnd: 0 },
                { time: '14:00', place: 'Coord Only Spot', category: 'food', lat: 16.055, lng: 108.225, estimatedCostVnd: 80000 },
                { time: '16:00', place: 'Bare Hotel 2', category: 'hotel', estimatedCostVnd: 0 }
            ]
        }],
        checklist: [], sources: []
    };
    const bareHotelVm = detail.buildPlaceDetailViewModel({ kind: 'hotel', id: 'h-bare', surface: 'hotels' }, edgePlan, [], 'group', 'en', () => 'https://upload.wikimedia.org/c.jpg');
    assert.equal(bareHotelVm.canLocateOnMap, false);
    assert.equal(bareHotelVm.images.length, 1);
    const groupPriceHotel = detail.buildPlaceDetailViewModel(
        { kind: 'hotel', id: 'h-bare2', surface: 'hotels' },
        { ...edgePlan, hotels: [{ ...edgePlan.hotels[1], estimatedNightlyVnd: 1200000, rating: '' }] },
        [], 'group', 'vi'
    );
    assert.ok(groupPriceHotel.pricePrimary.includes('1.200.000'));
    const bareHotel2Vm = detail.buildPlaceDetailViewModel({ kind: 'hotel', id: 'h-bare2', surface: 'hotels' }, edgePlan, [], 'group', 'vi');
    assert.equal(bareHotel2Vm.images.length, 0);
    assert.equal(detail.buildPlaceDetailViewModel({ kind: 'hotel', id: 'x', surface: 'hotels' }, { ...edgePlan, hotels: undefined }, [], 'group', 'vi'), null);
    assert.equal(detail.buildPlaceDetailViewModel({ kind: 'place', id: 'missing', surface: 'food' }, { ...edgePlan, places: undefined }, [], 'group', 'vi'), null);
    const htPlaceVm = detail.buildPlaceDetailViewModel({ kind: 'place', id: 'pl-ht', surface: 'map' }, edgePlan, [], 'perPerson', 'vi');
    assert.equal(htPlaceVm.primaryCta, undefined);
    const playPlaceVm = detail.buildPlaceDetailViewModel({ kind: 'place', id: 'pl-closed', surface: 'play' }, edgePlan, [], 'perPerson', 'vi');
    assert.equal(playPlaceVm.primaryCta.isSelected, false);
    const unknownFoodVm = detail.buildPlaceDetailViewModel({ kind: 'place', id: 'pl-soon', surface: 'food' }, edgePlan, [], 'group', 'vi');
    assert.equal(unknownFoodVm.openStatusLabel, undefined);
    // Test closing_soon openHours branch dynamically based on current UTC+7 time
    const nowVn = new Date(Date.now() + 7 * 3600 * 1000);
    const pad = n => String(n).padStart(2, '0');
    const endDt = new Date(nowVn.getTime() + 15 * 60 * 1000);
    const startDt = new Date(nowVn.getTime() - 60 * 60 * 1000);
    const closingSoonHours = `${pad(startDt.getUTCHours())}:${pad(startDt.getUTCMinutes())} - ${pad(endDt.getUTCHours())}:${pad(endDt.getUTCMinutes())}`;
    const closingPlan = { ...edgePlan, request: { ...edgePlan.request, adults: 2, children: 1 }, places: [
        { ...edgePlan.places[2], openHours: closingSoonHours, priceVnd: 120000, rating: 4.8 },
        { ...edgePlan.places[2], id: 'pl-open', openHours: '00:00 - 23:59', priceVnd: 0 },
        { ...edgePlan.places[2], id: 'pl-24h', openHours: '00:00 - 24:00', priceVnd: 80000 },
        { ...edgePlan.places[2], id: 'pl-day', openHours: '09:00 - 17:00', priceVnd: 60000 }
    ] };
    const soonVm = detail.buildPlaceDetailViewModel({ kind: 'place', id: 'pl-soon', surface: 'food' }, closingPlan, [], 'group', 'vi');
    assert.ok(soonVm.pricePrimary);
    const openVm = detail.buildPlaceDetailViewModel({ kind: 'place', id: 'pl-open', surface: 'food' }, closingPlan, [], 'group', 'vi');
    assert.ok(['is-open', 'is-closing'].includes(openVm.openStatusClass));
    const tlBareHotel = detail.buildPlaceDetailViewModel({ kind: 'timeline-block', dayNum: 1, blockIdx: 0, surface: 'days' }, edgePlan, [], 'group', 'vi');
    assert.ok(tlBareHotel);
    const tlStandalone = detail.buildPlaceDetailViewModel({ kind: 'timeline-block', dayNum: 1, blockIdx: 1, surface: 'days' }, edgePlan, [], 'perPerson', 'vi');
    assert.equal(tlStandalone.canLocateOnMap, false);
    const tlCoordOnly = detail.buildPlaceDetailViewModel({ kind: 'timeline-block', dayNum: 1, blockIdx: 2, surface: 'days' }, { ...edgePlan, places: undefined, hotels: undefined }, [], 'perPerson', 'vi');
    assert.equal(tlCoordOnly.locateId, 'tl-blk-1-2');
    const tlHotelCoords = detail.buildPlaceDetailViewModel({ kind: 'timeline-block', dayNum: 1, blockIdx: 3, surface: 'days' }, edgePlan, [], 'group', 'vi');
    assert.ok(tlHotelCoords.priceInclusionBadge);
    assert.equal(detail.buildPlaceDetailViewModel({ kind: 'timeline-block', dayNum: 1, blockIdx: 0, surface: 'days' }, { ...edgePlan, itinerary: undefined }, [], 'group', 'vi'), null);

    // Drawer renderer minimal model (no rating + description, no rating + no description, inclusion badge, unselected CTA)
    assert.ok(drawerRen.renderPlaceDetailDrawerMarkup(tlHotelCoords).includes('tp-drawer-inclusion-badge'));
    assert.ok(drawerRen.renderPlaceDetailDrawerMarkup(playPlaceVm).includes('aria-pressed="false"'));
    const minHtml = drawerRen.renderPlaceDetailDrawerMarkup({
        ...tlStandalone,
        place: { name: 'Minimal', destination: '' },
        description: 'Plain desc',
        amenities: [], signatureItems: [], reviews: [], nearbyPlaces: [],
        pricePrimary: undefined, priceSecondary: undefined, priceInclusionBadge: undefined,
        primaryCta: undefined, externalLinks: [], openStatusLabel: 'Open', openStatusClass: ''
    });
    assert.ok(minHtml.includes('is-single') && minHtml.includes('Plain desc'));
    const noDescHtml = drawerRen.renderPlaceDetailDrawerMarkup({
        ...tlStandalone,
        place: { name: 'Minimal2', destination: '' },
        ratingScore: undefined,
        description: '', amenities: [], signatureItems: [],
        reviews: [{ author: 'A', comment: 'Nice' }], nearbyPlaces: [],
        pricePrimary: undefined, priceSecondary: undefined, priceInclusionBadge: undefined,
        primaryCta: undefined, externalLinks: undefined
    });
    assert.ok(noDescHtml.includes('tp-drawer-empty'));

    // Drawer element edge branches: null dialog, non-matching click, fallback dataset surface
    const emptyDrawer = new drawerElMod.TripPlaceDetailDrawerElement();
    emptyDrawer.dataset = {};
    emptyDrawer._qMap = {};
    emptyDrawer.querySelector = () => null;
    emptyDrawer.listen = (target, type, fn) => { emptyDrawer._fn = fn; };
    emptyDrawer.dispatchEvent = () => true;
    emptyDrawer.onMount();
    emptyDrawer._fn({ target: { closest: () => null }, stopPropagation() {} });
    const mapBtnNoSurf = { dataset: { drawerViewMap: '' }, closest: s => (s === '[data-drawer-view-map]' ? mapBtnNoSurf : null) };
    emptyDrawer._fn({ target: mapBtnNoSurf, stopPropagation() {} });
    const bentoEmpty = { dataset: {}, closest: s => (s === '[data-drawer-bento-idx]' ? bentoEmpty : null) };
    emptyDrawer._fn({ target: bentoEmpty, stopPropagation() {} });
    emptyDrawer.closeDrawer();
    emptyDrawer.onUnmount();

    // 5. Renderers & map element remaining branches
    i18n.setLanguage('en');
    assert.ok(mapTabRen.renderMapPlannerTab(edgePlan, edgePlan.places, [], { activeDay: 0, activeCategory: 'all', isSplitMap: false, isSplitCollapsed: true, hoursFilter: 'open_now', activeArea: 'city' }).includes('is-list-single-col'));
    assert.ok(mapTabRen.renderMapPlannerTab(edgePlan, edgePlan.places, [], { activeDay: 0, activeCategory: 'all', isSplitMap: false, hoursFilter: 'late_night' }).includes('is-list-single-col'));
    assert.ok(mapTabRen.renderMapPlannerTab(edgePlan, edgePlan.places, [], { activeDay: 0, activeCategory: 'all', isSplitMap: false, hoursFilter: 'all' }).includes('is-list-single-col'));
    assert.ok(pickerRen.renderPlaceCategoryPickerTab(closingPlan, closingPlan.places, 'food', { subFilter: 'all', isSplitMap: true, isSplitCollapsed: false, hoursFilter: 'open_now', priceMode: 'group' }).includes('tp-split-grid'));
    assert.ok(pickerRen.renderPlaceCategoryPickerTab(closingPlan, closingPlan.places, 'food', { subFilter: 'all', isSplitMap: true, isSplitCollapsed: false, hoursFilter: 'all', priceMode: 'perPerson', minRating: 4.5 }).includes('tp-split-grid'));
    assert.ok(pickerRen.renderPlaceCategoryPickerTab(closingPlan, closingPlan.places, 'food', { subFilter: 'all', isSplitMap: false, hoursFilter: 'late_night', priceMode: 'group' }).includes('tp-list-desktop-grid'));
    assert.ok(pickerRen.renderPlaceCategoryPickerTab(edgePlan, edgePlan.places, 'play', { subFilter: 'unknown_sub', isSplitMap: false, isSplitCollapsed: true, hoursFilter: 'all' }).includes('tp-list-desktop-grid'));
    assert.ok(pickerRen.renderPlaceCategoryPickerTab(edgePlan, edgePlan.places, 'play', { subFilter: 'all', isSplitMap: false, isSplitCollapsed: true, hoursFilter: 'all' }).includes('tp-list-desktop-grid'));
    assert.ok(pickerRen.renderPlaceCategoryPickerTab(edgePlan, edgePlan.places, 'food', { subFilter: 'all', isSplitMap: true, isSplitCollapsed: false, priceMode: 'group' }).includes('tp-split-grid'));
    assert.ok(pickerRen.renderPlaceCategoryPickerTab(edgePlan, edgePlan.places, 'play', { subFilter: 'all', isSplitMap: false, hoursFilter: 'late_night', minRating: 4.5, activeArea: 'other' }).includes('tp-list-desktop-grid'));
    assert.ok(pickerRen.renderPlaceCategoryPickerTab(edgePlan, edgePlan.places, 'play', { subFilter: 'all', isSplitMap: false, hoursFilter: 'open_now', minRating: 4.0 }).includes('tp-list-desktop-grid'));
    i18n.setLanguage('vi');

    const tInst = Object.create(tripMapMod.TripMapElement.prototype);
    tInst._zoom = 13; tInst._width = 400; tInst._height = 400; tInst._centerLat = 16.05; tInst._centerLng = 108.22;
    tInst._offlineState = { isCacheChecked: true, cachedRange: { minZoom: 10, maxZoom: 16 }, isDownloading: false };
    tInst._data = { places: edgePlan.places, routes: [], activeDay: 0, focusedPlaceId: 'pl-closed', pinMode: 'price', destinationCity: 'Da Nang' };
    assert.ok(tInst.buildMarkup().includes('is-focused'));

    // 6. bind-split-drawer.helper null/missing guards
    bindSplit.openPlaceDetailDrawer({ _plan: null }, { kind: 'hotel', id: 'x', surface: 'hotels' });
    bindSplit.openMobileMapSheet({ _plan: null, querySelector: () => null }, 'map');
    const origDoc = globalThis.document;
    try {
        globalThis.document = { createElement: () => ({ innerHTML: '', firstElementChild: null }) };
        bindSplit.openMobileMapSheet({
            _plan: edgePlan, _activeAreaBySurface: { map: '' }, getPlaces: () => edgePlan.places,
            querySelector: sel => (sel.includes('data-keep-alive-tab') ? {} : (sel === '#el-trip-map' ? { parentElement: {} } : null))
        }, 'map');
        bindSplit.exitSplitMapSurface({ _mobileMapSheetSurface: null, _splitMapOpen: { map: true }, _splitListCollapsed: { map: false }, renderView() {} }, 'map');
    } finally {
        globalThis.document = origDoc;
    }
});
