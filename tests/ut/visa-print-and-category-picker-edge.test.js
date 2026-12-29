const { describe, it, before, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const load = rel => loadTsModule(path.join(ROOT, rel));

let fbBad;
let setLanguage;
let renderVisaSheetMarkup;
let renderVisaPreviewDialogMarkup;
let classifyFoodSubCategory;
let classifyPlaySubCategory;
let renderPlaceCategoryPickerTab;
let syncDynamicBilingualCatalog;
let patchCachedCatalogRegion;
let clearBilingualCatalogCache;

before(async () => {
    // Exercise malformed/empty JSON build-time config branches in firebase-env.ts
    globalThis.__TP_FIREBASE_CONFIG_PROD__ = '{invalid-json';
    globalThis.__TP_FIREBASE_CONFIG_TEST__ = '';
    fbBad = await load('src/services/firebase-env.ts');
    ({ setLanguage } = await load('src/core/i18n/index.ts'));
    ({ renderVisaSheetMarkup, renderVisaPreviewDialogMarkup } = await load('src/features/itinerary/ui/renderers/visa-print.renderer.ts'));
    ({
        classifyFoodSubCategory,
        classifyPlaySubCategory,
        renderPlaceCategoryPickerTab
    } = await load('src/features/itinerary/ui/renderers/place-category-picker.renderer.ts'));
    ({
        syncDynamicBilingualCatalog,
        patchCachedCatalogRegion,
        clearBilingualCatalogCache
    } = await load('src/services/bilingual-catalog.service.ts'));
});

function makeVisaDoc(overrides = {}) {
    return {
        langMode: 'en',
        title: 'TRAVEL ITINERARY',
        subtitle: 'Visa Support Document',
        destination: 'Tokyo',
        origin: 'Ho Chi Minh City',
        departDate: '2026-05-01',
        returnDate: '2026-05-04',
        days: 4,
        nights: 3,
        travelersLabel: '2 Adults',
        purposeLabel: 'Tourism',
        generatedDate: '2026-04-01',
        applicant: { fullName: '', passportNumber: 'C123', contact: 'a@b.com' },
        flights: [],
        hotels: [],
        itineraryDays: [
            { dateLabel: 'Day 1', city: 'Tokyo', activities: ['Visit Senso-ji'], transportation: 'Subway', accommodation: 'Shinjuku Hotel' }
        ],
        declaration: 'I declare this itinerary is accurate.',
        signatureLabel: 'Applicant Signature',
        dateSignedLabel: 'Date Signed',
        ...overrides
    };
}

function makePlan() {
    return {
        request: { destination: 'Đà Nẵng', days: 3 }
    };
}

function makePlaces() {
    return [
        { id: 'f1', category: 'food', subCategory: 'specialty', name: 'Mì Quảng Bà Mua', area: 'Hải Châu', address: '19 Trần Bình Trọng', highlight: 'Đặc sản', openHours: '00:00 - 24:00', selected: true, priceNote: '50k' },
        { id: 'f2', category: 'food', name: 'Highlands Coffee', area: 'Sơn Trà', address: '10 Võ Nguyên Giáp', highlight: 'Cà phê view biển', openHours: '22:00 - 02:00', selected: false },
        { id: 'f3', category: 'food', name: 'Quán Đặc Sản Phở Gia Truyền', area: 'Hải Châu', address: '20 Lê Duẩn', highlight: 'Local dish', openHours: '00:01 - 00:02', selected: false },
        { id: 'f4', category: 'food', name: 'Bếp Nhà Xưa', area: 'Ngũ Hành Sơn', address: '55 Lê Văn Hiến', highlight: 'Cơm niêu', openHours: '', selected: false, dayIndices: [1] },
        { id: 'p1', category: 'play', subCategory: 'culture', name: 'Bảo tàng Chăm', area: 'Hải Châu', address: '02 2/9', highlight: 'Di tích', openHours: '00:00 - 24:00', selected: true },
        { id: 'p2', category: 'play', name: 'Chùa Linh Ứng', area: 'Sơn Trà', address: 'Bãi Bụt', highlight: 'Pagoda', openHours: '21:00 - 03:00', selected: false },
        { id: 'p3', category: 'play', name: 'Công viên Châu Á', area: 'Hải Châu', address: '01 Phan Đăng Lưu', highlight: 'Theme park', openHours: '', selected: false },
        { id: 'p4', category: 'play', name: 'Đỉnh Bàn Cờ', area: 'Sơn Trà', address: 'Bán đảo Sơn Trà', highlight: 'View toàn cảnh', openHours: '00:00 - 24:00', selected: false }
    ];
}

describe('visa-print.renderer.ts & firebase-env malformed config fallback', () => {
    afterEach(() => {
        setLanguage('vi');
    });

    it('falls back safely when build-time JSON config is malformed or empty', () => {
        assert.equal(fbBad.firebaseConfigProd.projectId, 'du-hi-prod');
        assert.equal(fbBad.firebaseConfigTest.projectId, 'du-hi-prod');
    });

    it('renders empty and populated visa sheets in both en and bilingual modes plus preview dialog', () => {
        const emptyEn = renderVisaSheetMarkup(makeVisaDoc({ langMode: 'en' }));
        assert.match(emptyEn, /Flight details to be confirmed/);
        assert.match(emptyEn, /Accommodation details to be confirmed/);
        assert.match(emptyEn, /\(Sign &amp; Print Full Name\)/);

        const fullBi = renderVisaSheetMarkup(makeVisaDoc({
            langMode: 'bilingual',
            applicant: { fullName: 'NGUYEN VAN A', passportNumber: 'B999', contact: '+84 900' },
            flights: [
                { legLabel: 'Outbound', airline: 'VN Airlines', flightNumber: 'VN300', route: 'SGN-NRT', date: '2026-05-01', schedule: '00:05-08:00', cabinStops: 'Direct' },
                { legLabel: 'Return', airline: 'ANA', flightNumber: '—', route: 'NRT-SGN', date: '2026-05-04', schedule: '16:00-20:00', cabinStops: 'Direct' }
            ],
            hotels: [
                { name: 'Shinjuku Prince', address: '1-30-1 Kabukicho', checkIn: '2026-05-01', checkOut: '2026-05-04', roomNote: 'Twin' }
            ]
        }));
        assert.match(fullBi, /THÔNG TIN CHUYẾN ĐI/);
        assert.match(fullBi, /\(VN300\)/);
        assert.doesNotMatch(fullBi, /\(—\)/);
        assert.match(fullBi, /Shinjuku Prince/);
        assert.match(fullBi, /NGUYEN VAN A/);

        const dlgBi = renderVisaPreviewDialogMarkup(makeVisaDoc({ langMode: 'bilingual' }));
        assert.match(dlgBi, /data-visa-lang="bilingual"/);
        assert.match(dlgBi, /btn-visa-print-now/);

        const dlgEn = renderVisaPreviewDialogMarkup(makeVisaDoc({ langMode: 'en' }));
        assert.match(dlgEn, /class="btn btn-sm btn-accent" data-visa-lang="en"/);
    });
});

describe('place-category-picker.renderer.ts classification & rendering', () => {
    afterEach(() => {
        setLanguage('vi');
        clearBilingualCatalogCache();
    });

    it('classifies explicit and heuristic food/play subcategories', () => {
        assert.equal(classifyFoodSubCategory({ name: 'X', subCategory: 'cafe' }), 'cafe');
        assert.equal(classifyFoodSubCategory({ name: 'X', subCategory: 'specialty' }), 'specialty');
        assert.equal(classifyFoodSubCategory({ name: 'X', subCategory: 'restaurant' }), 'restaurant');
        assert.equal(classifyFoodSubCategory({ name: 'Matcha Tea House', highlight: '' }), 'cafe');
        assert.equal(classifyFoodSubCategory({ name: 'Quán Phở Gia Truyền', highlight: '' }), 'specialty');
        assert.equal(classifyFoodSubCategory({ name: 'Bistro X', highlight: 'Dinner' }), 'restaurant');

        assert.equal(classifyPlaySubCategory({ name: 'X', subCategory: 'sightseeing' }), 'sightseeing');
        assert.equal(classifyPlaySubCategory({ name: 'X', subCategory: 'entertainment' }), 'entertainment');
        assert.equal(classifyPlaySubCategory({ name: 'X', subCategory: 'culture' }), 'culture');
        assert.equal(classifyPlaySubCategory({ name: 'City Museum', highlight: '' }), 'culture');
        assert.equal(classifyPlaySubCategory({ name: 'Water Park', highlight: '' }), 'entertainment');
        assert.equal(classifyPlaySubCategory({ name: 'Sunrise Peak', highlight: 'View' }), 'sightseeing');
    });

    it('renders food and play tabs across subfilters, hours filters, bilingual search, focused/empty states', async () => {
        const plan = makePlan();
        const places = makePlaces();

        // Food default render with focused place & closing_soon/closed/unknown statuses
        const foodHtml = renderPlaceCategoryPickerTab(plan, places, 'food', {
            subFilter: '',
            focusedPlaceId: 'f1'
        });
        assert.match(foodHtml, /data-place-row-id="f1"/);
        assert.match(foodHtml, /is-focused/);
        assert.match(foodHtml, /data-next-tab="play"/);

        // Food open_now + search using cached bilingual catalog
        const cat = await syncDynamicBilingualCatalog('Đà Nẵng');
        patchCachedCatalogRegion('dining', cat.destinationKey, [
            { id: 'f1', name: { vi: 'Mì Quảng', en: 'Quang Noodles' }, area: { vi: '', en: '' }, address: { vi: '', en: '' }, description: { vi: '', en: '' }, tags: { vi: [], en: [] } }
        ]);
        patchCachedCatalogRegion('attractions', cat.destinationKey, [
            { id: 'p1', name: { vi: 'Bảo tàng', en: 'Cham Museum' }, area: { vi: '', en: '' }, address: { vi: '', en: '' }, description: { vi: '', en: '' }, tags: { vi: [], en: [] } }
        ]);
        const foodFiltered = renderPlaceCategoryPickerTab(plan, places, 'food', {
            subFilter: 'specialty',
            hoursFilter: 'open_now',
            searchQuery: 'Quang Noodles'
        });
        assert.match(foodFiltered, /data-place-row-id="f1"/);
        assert.doesNotMatch(foodFiltered, /data-place-row-id="f2"/);

        // Food late_night + unknown subFilter fallback + empty result (mobile summary bar displays active subFilter)
        const foodEmpty = renderPlaceCategoryPickerTab(plan, places, 'food', {
            subFilter: 'custom_unknown',
            hoursFilter: 'late_night',
            searchQuery: 'zzznomatch',
            platform: 'mobile'
        });
        assert.match(foodEmpty, /tp-place-empty/);
        assert.match(foodEmpty, /custom_unknown/);

        // Play tab with all subcategories + late_night filter + bilingual catalog search
        const playAll = renderPlaceCategoryPickerTab(plan, places, 'play', {
            subFilter: 'all',
            focusedPlaceId: 'p4'
        });
        assert.match(playAll, /data-place-row-id="p1"/);
        assert.match(playAll, /data-place-row-id="p3"/);
        assert.match(playAll, /data-next-tab="map"/);

        const playLate = renderPlaceCategoryPickerTab(plan, places, 'play', {
            subFilter: 'culture',
            hoursFilter: 'late_night',
            searchQuery: 'Linh'
        });
        assert.match(playLate, /data-place-row-id="p2"/);
        assert.doesNotMatch(playLate, /data-place-row-id="p1"/);

        // Play search matching catalog record + plan.request.days = 0 fallback
        const playCatalog = renderPlaceCategoryPickerTab({ request: { destination: 'Đà Nẵng', days: 0 } }, places, 'play', {
            subFilter: 'all',
            hoursFilter: 'open_now',
            searchQuery: 'Cham Museum'
        });
        assert.match(playCatalog, /data-place-row-id="p1"/);
    });
});
