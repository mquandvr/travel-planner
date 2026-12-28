'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '..', '..');
const loadTs = rel => require('../helpers/ts-resolve-hook.cjs').loadTsModule(path.join(ROOT, rel));

let hotelListMod;
let hotelCardMod;
let placePickerMod;
let placeCardMod;
let popoverMod;
let splitHelperMod;

test.before(async () => {
    hotelListMod = await loadTs('src/features/hotel/ui/hotel-list.renderer.ts');
    hotelCardMod = await loadTs('src/features/hotel/ui/hotel-card.renderer.ts');
    placePickerMod = await loadTs('src/features/itinerary/ui/renderers/place-category-picker.renderer.ts');
    placeCardMod = await loadTs('src/common/ui/trip-place-card.ts');
    popoverMod = await loadTs('src/common/ui/popover-menu.ts');
    splitHelperMod = await loadTs('src/features/itinerary/ui/bindings/bind-split-drawer.helper.ts');
});

function makeSamplePlan() {
    return {
        id: 'trip-platform-1',
        updatedAt: '2026-12-28T00:00:00Z',
        request: {
            origin: 'TP. Hồ Chí Minh',
            destination: 'Thượng Hải',
            departDate: '2027-01-03',
            returnDate: '2027-01-06',
            days: 4,
            adults: 2,
            children: 0,
            hotelRooms: 1
        },
        budget: { totalVnd: 12000000, perPersonVnd: 6000000, breakdown: [] },
        flights: [],
        returnFlights: [],
        hotels: [
            {
                id: 'ht-1',
                name: 'JI Hotel People Square',
                stars: '4★',
                rating: '8.9',
                area: 'Huangpu',
                address: '100 Nanjing Rd, Shanghai',
                estimatedNightlyVnd: 1640000,
                totalEstimatedVnd: 4920000,
                amenities: ['Free cancellation', 'Breakfast included', 'Free parking'],
                reason: 'Near People Square metro',
                selected: true,
                lat: 31.2304,
                lng: 121.4737,
                imageUrl: 'https://upload.wikimedia.org/hotel.jpg'
            }
        ],
        places: [
            {
                id: 'fd-1',
                name: 'Jia Jia Tang Bao',
                category: 'food',
                subCategory: 'specialty',
                area: 'Huangpu',
                address: '90 Huanghe Rd, Shanghai',
                lat: 31.233,
                lng: 121.471,
                day: 1,
                days: [1],
                selected: true,
                rating: 4.7,
                priceVnd: 150000,
                priceNote: '150.000 ₫',
                highlight: 'Famous soup dumplings near People Square',
                openHours: '00:00-24:00',
                imageUrl: 'https://upload.wikimedia.org/food.jpg'
            },
            {
                id: 'pl-1',
                name: 'The Bund Promenade',
                category: 'play',
                subCategory: 'sightseeing',
                area: 'Waitan',
                address: 'Zhongshan East 1st Rd, Shanghai',
                lat: 31.240,
                lng: 121.490,
                day: 1,
                days: [1],
                selected: false,
                rating: 4.8,
                priceVnd: 0,
                priceNote: 'Miễn phí',
                highlight: 'Iconic riverside skyline walk',
                openHours: '00:00-24:00',
                imageUrl: 'https://upload.wikimedia.org/bund.jpg'
            }
        ],
        itinerary: [],
        checklist: []
    };
}

test('Hotels List Mode isolates Desktop sidebar + full price vs Tablet compact filter drawer + minimal price aside', () => {
    const plan = makeSamplePlan();
    const baseFilter = {
        star: '4', propType: 'hotels', quick: 'all', quickToggles: ['freeCancel'],
        extraPerks: ['parking'], extraNotes: 'quiet', budgetPreset: '1to2',
        minPriceM: '1', maxPriceM: '2', minRating: '8.5', bedType: 'double', rooms: 2, sort: 'priceAsc'
    };
    const emptyFilter = { star: 'all', propType: 'all', quick: 'all', quickToggles: [], extraPerks: [], budgetPreset: 'all', minRating: 'all', bedType: 'any', rooms: 1, sort: 'recommended' };

    const desktopHtml = hotelListMod.renderHotelsSection(plan, emptyFilter, { shouldShowHotelMap: false, platform: 'desktop' });
    assert.ok(desktopHtml.includes('tp-list-desktop-grid'));
    assert.ok(desktopHtml.includes('tp-list-sidebar'));
    assert.ok(desktopHtml.includes('tp-hotel-total-note'));
    assert.ok(desktopHtml.includes('tp-hotel-ota-links'));

    const tabletHtml = hotelListMod.renderHotelsSection(plan, emptyFilter, { shouldShowHotelMap: false, platform: 'tablet' });
    assert.equal(tabletHtml.includes('tp-list-sidebar'), false, 'Tablet List Mode must NOT render 260px left sidebar');
    assert.ok(tabletHtml.includes('tp-tablet-filter-bar'));
    assert.ok(tabletHtml.includes('tp-tablet-filter-drawer'));
    assert.ok(tabletHtml.includes('is-tablet-minimal'));
    assert.equal(tabletHtml.includes('tp-hotel-total-note'), false, 'Tablet hotel card must omit verbose totalStay line');
    assert.equal(tabletHtml.includes('tp-hotel-ota-links'), false, 'Tablet hotel card must omit OTA link row');

    const tabletFilteredHtml = hotelListMod.renderHotelsSection(plan, baseFilter, { shouldShowHotelMap: false, isHotelsLoading: true, platform: 'tablet' });
    assert.ok(tabletFilteredHtml.includes('tp-tablet-filter-trigger is-active'));
    assert.ok(tabletFilteredHtml.includes('disabled'));

    const tabletMinimalFilter = hotelListMod.renderHotelsSection(plan, { star: '3', minRating: '9.0', bedType: 'king_twin', sort: 'ratingDesc' }, { shouldShowHotelMap: false, activeArea: 'huangpu', platform: 'tablet' });
    assert.ok(tabletMinimalFilter.includes('tp-tablet-filter-bar'));

    const tabletNoAreas = hotelListMod.renderHotelsSection({ ...plan, hotels: [] }, { star: '5', propType: 'hostels', budgetPreset: 'over35', minRating: '8.0', bedType: 'twin', rooms: 1, sort: 'recommended' }, { shouldShowHotelMap: false, platform: 'tablet' });
    assert.ok(tabletNoAreas.includes('tp-tablet-filter-bar'));

    const mobileHtml = hotelListMod.renderHotelsSection(plan, baseFilter, { shouldShowHotelMap: false, platform: 'mobile' });
    assert.equal(mobileHtml.includes('tp-list-sidebar'), false, 'Mobile List Mode must NOT render 260px left sidebar');
    assert.ok(mobileHtml.includes('tp-hotel-filters'));

    // Direct card unit check for perPerson tablet pricing
    const cardHtml = hotelCardMod.renderHotelGroupCard(
        { lead: plan.hotels[0], siblings: [], areaLabel: 'Huangpu' },
        plan,
        { activePhotoByHotel: {}, focusedHotelId: null, shouldShowHotelMap: false, priceMode: 'perPerson', nights: 3, rooms: 1, scaleHotelPrice: v => Math.round(v / 2), platform: 'tablet' }
    );
    assert.ok(cardHtml.includes('is-tablet-minimal'));
});

test('Food & Play List Mode isolates Desktop sidebar vs Tablet compact filter drawer + minimal price aside', () => {
    const plan = makeSamplePlan();

    const foodDesktop = placePickerMod.renderPlaceCategoryPickerTab(plan, plan.places, 'food', { subFilter: 'all', isSplitMap: false, platform: 'desktop' });
    assert.ok(foodDesktop.includes('tp-list-sidebar'));
    assert.ok(foodDesktop.includes('tp-place-row-hl'));

    const foodTablet = placePickerMod.renderPlaceCategoryPickerTab(plan, plan.places, 'food', {
        subFilter: 'specialty', hoursFilter: 'open_now', foodPriceFilter: 'mid',
        minRating: 4.5, placeSort: 'ratingDesc', priceMode: 'perPerson', isSplitMap: false, platform: 'tablet'
    });
    assert.equal(foodTablet.includes('tp-list-sidebar'), false, 'Tablet Food must NOT render 260px left sidebar');
    assert.ok(foodTablet.includes('tp-tablet-filter-bar'));
    assert.ok(foodTablet.includes('tp-place-tablet-filter-drawer-food'));
    assert.ok(foodTablet.includes('tp-place-tablet-aside'));
    assert.equal(foodTablet.includes('tp-place-row-hl'), false, 'Tablet place card hides verbose highlight');

    const playTablet = placePickerMod.renderPlaceCategoryPickerTab(plan, plan.places, 'play', {
        subFilter: 'all', hoursFilter: 'late_night', playFreeOnly: true, minRating: 4.0, placeSort: 'priceAsc', isSplitMap: false, platform: 'tablet'
    });
    assert.equal(playTablet.includes('tp-list-sidebar'), false);
    assert.ok(playTablet.includes('tp-place-tablet-filter-drawer-play'));
    assert.ok(playTablet.includes('data-play-free="1"'));

    const playTabletEmpty = placePickerMod.renderPlaceCategoryPickerTab(plan, [], 'play', {
        subFilter: 'all', playFreeOnly: false, isSplitMap: false, platform: 'tablet'
    });
    assert.ok(playTabletEmpty.includes('tp-tablet-filter-bar'));

    const foodTabletArea = placePickerMod.renderPlaceCategoryPickerTab(plan, plan.places, 'food', {
        subFilter: 'all', activeArea: 'huangpu', foodPriceFilter: 'budget', isSplitMap: false, platform: 'tablet'
    });
    assert.ok(foodTabletArea.includes('tp-tablet-filter-trigger is-active'));

    const foodMobile = placePickerMod.renderPlaceCategoryPickerTab(plan, plan.places, 'food', { subFilter: 'all', isSplitMap: false, platform: 'mobile' });
    assert.equal(foodMobile.includes('tp-list-sidebar'), false);

    // Direct TripPlaceCard check
    const cardTablet = placeCardMod.renderTripPlaceCard({
        id: 'fd-1', kind: 'food', category: 'food', platform: 'tablet', layout: 'rich',
        place: { name: 'Jia Jia Tang Bao', address: '90 Huanghe Rd', destination: 'Shanghai' },
        isSelected: true, isFocused: false, categoryBadgeLabel: 'Đặc sản',
        priceNote: '120.000 ₫', priceUnitLabel: '/người', highlightText: 'Long note',
        actions: { variant: 'compact' }
    });
    assert.ok(cardTablet.includes('tp-place-tablet-aside'));
    assert.ok(cardTablet.includes('/người'));
    assert.equal(cardTablet.includes('Long note'), false);
});

test('popover-menu skips clamping for Tablet slide-over filter drawer and mobile platform', () => {
    const bodyEl = {
        classList: { contains: c => c === 'tp-filter-pop-body', remove: () => undefined, add: () => undefined },
        style: {},
        dataset: {}
    };
    const tabletDrawer = {
        open: true,
        ownerDocument: { documentElement: { dataset: { platform: 'tablet' } } },
        classList: { contains: c => c === 'tp-filter-pop' || c === 'tp-tablet-filter-drawer' },
        querySelector: () => bodyEl
    };
    assert.equal(popoverMod.positionAnchoredPopover(tabletDrawer, { innerWidth: 834, innerHeight: 1194 }), null);

    const mobileLandscapePop = {
        open: true,
        ownerDocument: { documentElement: { dataset: { platform: 'mobile' } } },
        classList: { contains: c => c === 'tp-filter-pop' },
        querySelector: () => bodyEl
    };
    assert.equal(popoverMod.positionAnchoredPopover(mobileLandscapePop, { innerWidth: 812, innerHeight: 375 }), null);
});

test('handlePlatformShellSwap preserves Headless state in RAM and re-renders active pane without reload', () => {
    const prevDoc = globalThis.document;
    const prevRaf = globalThis.requestAnimationFrame;
    globalThis.document = { documentElement: { dataset: { platform: 'tablet' } }, querySelectorAll: () => [] };
    globalThis.requestAnimationFrame = fn => { fn(); return 1; };

    try {
        const calls = [];
        const fakeView = {
            _plan: makeSamplePlan(),
            isConnected: true,
            _activeTab: 'food',
            _placeSearch: 'Tang Bao',
            _mobileMapSheetSurface: 'food',
            _isMobileMapMode: true,
            _dirtyTabs: new Set(),
            _lastRailHash: 'x',
            _lastDialogsHash: 'y',
            querySelector: () => null,
            captureActiveMapViewports: () => calls.push('capture'),
            renderView: (_f, _s, scope) => calls.push(`render:${scope}`),
            invalidateVisibleMaps: () => calls.push('invalidate')
        };

        splitHelperMod.handlePlatformShellSwap(fakeView);
        assert.equal(fakeView._activeTab, 'food');
        assert.equal(fakeView._placeSearch, 'Tang Bao');
        assert.equal(fakeView._mobileMapSheetSurface, null);
        assert.deepEqual(calls, ['capture', 'render:all', 'invalidate']);

        // Swapping into mobile resets _isMobileMapMode cleanly
        globalThis.document = { documentElement: { dataset: { platform: 'mobile' } }, querySelectorAll: () => [] };
        fakeView._isMobileMapMode = true;
        splitHelperMod.handlePlatformShellSwap(fakeView);
        assert.equal(fakeView._isMobileMapMode, false);

        // Disconnected view or missing plan safely no-ops
        calls.length = 0;
        splitHelperMod.handlePlatformShellSwap({ ...fakeView, isConnected: false });
        assert.deepEqual(calls, []);
    } finally {
        globalThis.document = prevDoc;
        globalThis.requestAnimationFrame = prevRaf;
    }
});
