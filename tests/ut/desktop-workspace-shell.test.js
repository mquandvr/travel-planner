'use strict';

const { describe, it, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const loadTs = rel => require('../helpers/ts-resolve-hook.cjs').loadTsModule(path.resolve(__dirname, '../..', rel));

describe('Unified Desktop Workspace Shell (5 Surfaces: Hotels, Food, Play, Step 5, #timeline)', () => {
    const origWin = globalThis.window;
    const origDoc = globalThis.document;

    afterEach(() => {
        globalThis.window = origWin;
        globalThis.document = origDoc;
    });

    it('renders shared Desktop Workspace Top Bar, Map Toggle, Filter Strip, and Toolbar Shell across open/closed states', async () => {
        const ws = await loadTs('src/common/ui/desktop-workspace-shell.helper.ts');
        assert.equal(ws.DESKTOP_WORKSPACE_CONSTANTS.sidebarWidthPx, 260);
        assert.equal(ws.DESKTOP_WORKSPACE_CONSTANTS.splitColumns, 'minmax(400px, 4fr) minmax(0, 6fr)');

        const closedBtn = ws.renderDesktopMapToggleBtn({
            surface: 'hotels', isMapOpen: false, showLabel: 'Hiện bản đồ', closeLabel: 'Đóng bản đồ',
            id: 'btn-toggle-hotel-map', extraClass: 'tp-btn-toggle-hmap'
        });
        assert.match(closedBtn, /id="btn-toggle-hotel-map"/);
        assert.match(closedBtn, /data-enter-split-map="hotels"/);
        assert.match(closedBtn, /aria-pressed="false"/);
        assert.match(closedBtn, /Hiện bản đồ/);

        const openBtn = ws.renderDesktopMapToggleBtn({
            surface: 'days', isMapOpen: true, showLabel: 'Show map', closeLabel: 'Close map'
        });
        assert.match(openBtn, /data-exit-split-map="days"/);
        assert.match(openBtn, /aria-pressed="true"/);
        assert.match(openBtn, /is-map-open/);

        const topBar = ws.renderDesktopWorkspaceTopBar({
            surface: 'food', leftHtml: '<input type="search">', rightHtml: closedBtn, extraClass: 'is-custom'
        });
        assert.match(topBar, /data-ws-top-bar="food"/);
        assert.match(topBar, /tp-ws-top-left/);
        assert.match(topBar, /tp-ws-top-right/);

        assert.equal(ws.renderDesktopFilterStrip({ surface: 'food', innerHtml: '<span>x</span>', isHidden: true }), '');
        assert.equal(ws.renderDesktopFilterStrip({ surface: 'food', innerHtml: '   ' }), '');
        const visibleStrip = ws.renderDesktopFilterStrip({ surface: 'food', innerHtml: '<button>All</button>', extraClass: 'is-strip' });
        assert.match(visibleStrip, /data-ws-filter-strip="food"/);

        const listShell = ws.renderDesktopWorkspaceToolbarShell({ surface: 'play', isSplitMap: false, topBarHtml: topBar });
        assert.match(listShell, /is-list-toolbar/);
        assert.doesNotMatch(listShell, /tp-split-top-toolbar/);

        const splitShell = ws.renderDesktopWorkspaceToolbarShell({
            surface: 'play', isSplitMap: true, topBarHtml: topBar, filterStripHtml: visibleStrip, extraClass: 'tp-place-filter-shell'
        });
        assert.match(splitShell, /tp-split-top-toolbar is-split-toolbar/);
    });

    it('renders Hotel Desktop Toolbar hiding Zone B in List Mode and exposing compact filter popover + chips in Split-Map Mode', async () => {
        const hotelDesktop = await loadTs('src/features/hotel/ui/hotel-desktop-toolbar.renderer.ts');
        const hotelList = await loadTs('src/features/hotel/ui/hotel-list.renderer.ts');
        const plan = {
            id: 'p1',
            request: { origin: 'TP.HCM', destination: 'Thượng Hải', days: 4, adults: 2, children: 0, hotelRooms: 1, hotelAmenities: 'Pool' },
            hotels: [
                { id: 'h1', name: 'JW Marriott', stars: '5★', area: 'Huangpu', address: '399 Nanjing Rd', lat: 31.23, lng: 121.47, rating: 9.5, estimatedNightlyVnd: 2200000, totalEstimatedVnd: 6600000, freeCancellation: true, breakfastIncluded: true, hasBidet: true, hasPool: true, nearBeach: false, propertyType: 'hotel', selected: true },
                { id: 'h2', name: 'Bund Hostel', stars: '3★', area: 'Bund', address: '12 Bund Rd', lat: 31.24, lng: 121.49, rating: 8.2, estimatedNightlyVnd: 600000, totalEstimatedVnd: 1800000, propertyType: 'hostel', selected: false }
            ],
            places: [], itinerary: []
        };
        const activeState = {
            query: 'Marriott', star: '5', propType: 'hotels', budgetPreset: '1to2', minPriceM: '1', maxPriceM: '3',
            minRating: '8.5', bedType: 'double', rooms: 2, sort: 'priceAsc',
            quickToggles: ['freeCancel', 'bidet'], extraPerks: ['bathtub'], extraNotes: 'Quiet'
        };
        const listToolbar = hotelDesktop.renderHotelDesktopToolbar({
            plan, state: { star: 'all', propType: 'all', quick: 'all', sort: 'recommended' },
            allHotels: plan.hotels, visibleCount: 2, rooms: 1, isHotelsLoading: true, shouldShowHotelMap: false
        });
        assert.match(listToolbar, /data-ws-top-bar="hotels"/);
        assert.match(listToolbar, /id="tp-hotel-sort"/);
        assert.match(listToolbar, /data-enter-split-map="hotels"/);
        assert.doesNotMatch(listToolbar, /data-ws-filter-strip="hotels"/);

        const splitToolbar = hotelDesktop.renderHotelDesktopToolbar({
            plan, state: activeState, allHotels: plan.hotels, visibleCount: 1, rooms: 2, isHotelsLoading: false, shouldShowHotelMap: true
        });
        assert.match(splitToolbar, /data-ws-filter-strip="hotels"/);
        assert.match(splitToolbar, /id="tp-hotel-split-filter-pop"/);
        assert.match(splitToolbar, /id="tp-hotel-extra-pop"/);
        assert.match(splitToolbar, /data-exit-split-map="hotels"/);

        const splitToolbarMinimal = hotelDesktop.renderHotelDesktopToolbar({
            plan: { ...plan, request: { ...plan.request, hotelAmenities: '' } },
            state: { star: 'all', propType: 'all', quick: 'all', sort: 'ratingDesc', budgetPreset: 'all', minRating: 'all', bedType: 'any', quickToggles: [], extraPerks: [] },
            allHotels: plan.hotels, visibleCount: 2, rooms: 1, isHotelsLoading: false, shouldShowHotelMap: true
        });
        assert.match(splitToolbarMinimal, /data-ws-filter-strip="hotels"/);

        // Cover remaining rating/bedType/budgetPreset/extraNotes fallback branches
        const splitToolbarOther = hotelDesktop.renderHotelDesktopToolbar({
            plan: { ...plan, request: undefined },
            state: { star: 'all', propType: undefined, quick: 'all', sort: 'recommended', minRating: '9.0', bedType: 'king_twin', minPriceM: '', maxPriceM: '2' },
            allHotels: plan.hotels, visibleCount: 1, rooms: 1, isHotelsLoading: false, shouldShowHotelMap: true
        });
        assert.match(splitToolbarOther, /value="9\.0" selected/);

        const sectionDesktopSplit = hotelList.renderHotelsSection(plan, activeState, { shouldShowHotelMap: true, platform: 'desktop' });
        assert.match(sectionDesktopSplit, /data-ws-top-bar="hotels"/);
        assert.doesNotMatch(sectionDesktopSplit, /tp-split-close-map-btn/);
    });

    it('renders Desktop Food, Play, Step 5 (with unassigned filter) and #timeline simultaneously without mobile 2-tab switcher', async () => {
        const picker = await loadTs('src/features/itinerary/ui/renderers/place-category-picker.renderer.ts');
        const mapTab = await loadTs('src/features/itinerary/ui/renderers/itinerary-map-tab.renderer.ts');
        const mapSec = await loadTs('src/features/itinerary/ui/renderers/itinerary-map-tab-sections.renderer.ts');
        const daysRen = await loadTs('src/features/itinerary/ui/renderers/itinerary-days.renderer.ts');
        const deskShell = await loadTs('src/app/platform/ui-desktop/desktop.shell.ts');

        const places = [
            { id: 'f1', name: 'Nanxiang', category: 'food', area: 'Yu Garden', address: '85 Yuyuan', lat: 31.22, lng: 121.49, priceVnd: 150000, rating: 4.6, openHours: '00:00-23:59', selected: true, day: 1, days: [1] },
            { id: 'f2', name: 'Unassigned Cafe', category: 'food', area: 'Bund', address: '12 Bund', lat: 31.24, lng: 121.49, priceVnd: 80000, rating: 4.2, openHours: '00:00-23:59', selected: false },
            { id: 'p1', name: 'The Bund', category: 'play', area: 'Bund', address: 'Zhongshan Rd', lat: 31.24, lng: 121.49, priceVnd: 0, priceNote: 'Miễn phí', rating: 4.8, openHours: '00:00-23:59', selected: false }
        ];
        const plan = {
            id: 'p-desk',
            request: { origin: 'TP.HCM', destination: 'Thượng Hải', departDate: '2027-01-03', returnDate: '2027-01-05', days: 2, adults: 2, children: 0 },
            hotels: [], places,
            itinerary: [
                { day: 1, date: '2027-01-03', title: 'Ngày 1', blocks: [{ time: '09:00', place: 'Nanxiang', placeId: 'f1', category: 'food', lat: 31.22, lng: 121.49, estimatedCostVnd: 150000 }] }
            ],
            budget: { totalVnd: 150000, perPersonVnd: 75000 }
        };
        const routes = [{ day: 1, stops: [places[0]], legs: [], totalDistanceKm: 0, totalDurationMin: 0 }];

        // Food & Play Desktop List (no Zone B strip) & Split-Map (with Zone B price/rating/free controls)
        const foodList = picker.renderPlaceCategoryPickerTab(plan, places, 'food', { subFilter: 'all', isSplitMap: false, platform: 'desktop' });
        assert.match(foodList, /data-ws-top-bar="food"/);
        assert.doesNotMatch(foodList, /data-ws-filter-strip="food"/);
        assert.match(foodList, /tp-list-desktop-grid/);

        const foodSplit = picker.renderPlaceCategoryPickerTab(plan, places, 'food', {
            subFilter: 'all', isSplitMap: true, platform: 'desktop', foodPriceFilter: 'mid', minRating: 4.5, hoursFilter: 'open_now', placeSort: 'ratingDesc'
        });
        assert.match(foodSplit, /data-ws-filter-strip="food"/);
        assert.match(foodSplit, /data-food-price-select="1"/);
        assert.match(foodSplit, /data-place-rating-select="1"/);

        const playSplit = picker.renderPlaceCategoryPickerTab(plan, places, 'play', {
            subFilter: 'all', isSplitMap: true, platform: 'desktop', playFreeOnly: true, minRating: 4, hoursFilter: 'late_night', placeSort: 'priceAsc'
        });
        assert.match(playSplit, /data-ws-filter-strip="play"/);
        assert.match(playSplit, /data-play-free="0"/);
        const foodSplitEdge = picker.renderPlaceCategoryPickerTab(plan, places, 'food', {
            subFilter: 'all', isSplitMap: true, platform: 'desktop', foodPriceFilter: 'budget', minRating: 3.5, hoursFilter: 'all'
        });
        assert.match(foodSplitEdge, /value="budget" selected/);
        const foodSplitPrem = picker.renderPlaceCategoryPickerTab(plan, places, 'food', {
            subFilter: 'all', isSplitMap: true, platform: 'desktop', foodPriceFilter: 'premium', minRating: 0
        });
        assert.match(foodSplitPrem, /value="premium" selected/);
        const playSplitFreeOff = picker.renderPlaceCategoryPickerTab(plan, places, 'play', {
            subFilter: 'all', isSplitMap: true, platform: 'desktop', playFreeOnly: false, minRating: 0
        });
        assert.match(playSplitFreeOff, /data-play-free="1"/);

        // Step 5 Desktop: unassigned filter + empty search + unified top bar with day pills + search + optimize + apply + map toggle
        const unassigned = mapSec.filterMapTabPlaces(places, { activeCategory: 'unassigned', hoursFilter: 'all', query: '', statusById: new Map() });
        assert.deepEqual(unassigned.map(p => p.id), ['f2', 'p1']);
        const step5Split = mapTab.renderMapPlannerTab(plan, places, routes, { activeDay: 0, activeCategory: 'unassigned', isSplitMap: true, platform: 'desktop' });
        assert.match(step5Split, /data-ws-top-bar="map"/);
        assert.match(step5Split, /data-ws-filter-strip="map"/);
        assert.match(step5Split, /data-place-cat="unassigned"/);
        assert.doesNotMatch(step5Split, /<header class="tp-atlas-bar">/);

        const step5Empty = mapTab.renderMapPlannerTab(plan, places, routes, { activeDay: 0, activeCategory: 'all', searchQuery: 'zzznomatch', isSplitMap: true, platform: 'desktop' });
        assert.match(step5Empty, /tp-place-empty/);

        const step5List = mapTab.renderMapPlannerTab(plan, places, routes, { activeDay: 1, activeCategory: 'all', isSplitMap: false, hoursFilter: 'open_now', platform: 'desktop' });
        assert.match(step5List, /is-list-single-col/);
        assert.match(step5List, /data-enter-split-map="map"/);

        const step5Mobile = mapTab.renderMapPlannerTab(plan, places, routes, { activeDay: 0, activeCategory: 'all', isSplitMap: true, platform: 'mobile' });
        assert.match(step5Mobile, /<header class="tp-atlas-bar">/);

        // #timeline Desktop simultaneous split-map
        const tlDesktop = daysRen.renderDaysTab(plan, 0, null, { routes, isSplitMap: true, platform: 'desktop' });
        assert.match(tlDesktop, /tp-tl-main-pair is-desktop-split/);
        assert.match(tlDesktop, /data-ws-top-bar="days"/);
        assert.doesNotMatch(tlDesktop, /tp-tl-mobile-switcher/);
        assert.doesNotMatch(tlDesktop, /tp-split-close-map-btn/);

        // Desktop shell contract updated to 4:6 + apply/teardown/describe/adapter
        assert.equal(deskShell.DESKTOP_SPLIT_MIN_LIST_PX, 400);
        assert.equal(deskShell.DESKTOP_SHELL_CAPABILITIES.splitListColumns, 'minmax(400px, 4fr) minmax(0, 6fr)');
        const props = new Map();
        const stubDoc = { documentElement: { dataset: {}, style: { setProperty: (k, v) => props.set(k, v), removeProperty: k => props.delete(k) } } };
        const adapter = deskShell.createDesktopShellAdapter();
        adapter.applyChrome(stubDoc);
        assert.equal(props.get('--tp-split-offset'), '230px');
        assert.equal(deskShell.describeDesktopSurfaceContract().splitColumns, 'minmax(400px, 4fr) minmax(0, 6fr)');
        adapter.teardownChrome(stubDoc);
        assert.equal(props.has('--tp-split-offset'), false);
        adapter.applyChrome({});
        adapter.teardownChrome({});
    });
});
