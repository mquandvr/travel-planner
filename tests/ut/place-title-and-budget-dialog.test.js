'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const origNavigator = global.navigator;
const origDocument = global.document;

let titleHelper;
let sectionsRenderer;
let clipboardHelper;

test.before(async () => {
    titleHelper = await loadTsModule(path.join(ROOT, 'src/core/i18n/place-title.helper.ts'));
    sectionsRenderer = await loadTsModule(path.join(ROOT, 'src/features/itinerary/ui/renderers/itinerary-sections.renderer.ts'));
    clipboardHelper = await loadTsModule(path.join(ROOT, 'src/common/data/clipboard.helper.ts'));
});

test.afterEach(() => {
    Object.defineProperty(global, 'navigator', { value: origNavigator, configurable: true, writable: true });
    global.document = origDocument;
});

test('formatPlaceTitle splits concatenated PascalCase/CamelCase titles while preserving brands and acronyms', () => {
    assert.equal(titleHelper.formatPlaceTitle(''), '');
    assert.equal(titleHelper.formatPlaceTitle(null), '');
    assert.equal(
        titleHelper.formatPlaceTitle('ShanghaiJinjiangMetropoloClassiqNanjingHotel'),
        'Shanghai Jinjiang Metropolo Classiq Nanjing Hotel'
    );
    assert.equal(
        titleHelper.formatPlaceTitle('MetropoloNanjingHotelTheBund'),
        'Metropolo Nanjing Hotel The Bund'
    );
    assert.equal(titleHelper.formatPlaceTitle('VIPHotel_TheBund'), 'VIP Hotel The Bund');
    assert.equal(titleHelper.formatPlaceTitle('HotelMcDonaldCafe eSIM WiFi iPhoneStore'), 'Hotel McDonald Cafe eSIM WiFi iPhone Store');
    assert.equal(titleHelper.formatPlaceTitle('Khách sạn Mường Thanh Luxury'), 'Khách sạn Mường Thanh Luxury');
});

test('inferDestinationCountry and formatHotelFallbackAddress cover all street, district, country, and coordinate branches', () => {
    assert.equal(titleHelper.inferDestinationCountry(''), '');
    assert.equal(titleHelper.inferDestinationCountry('Thượng Hải', 'vi'), 'Trung Quốc');
    assert.equal(titleHelper.inferDestinationCountry('Shanghai', 'en'), 'China');
    assert.equal(titleHelper.inferDestinationCountry('Đà Nẵng'), 'Việt Nam');
    assert.equal(titleHelper.inferDestinationCountry('Tokyo', 'en'), 'Japan');
    assert.equal(titleHelper.inferDestinationCountry('Unknown Atlantis', 'vi'), '');

    // Street address is kept and destination appended only if not present
    assert.equal(
        titleHelper.formatHotelFallbackAddress({ address: '180 Nanjing East Road', destination: 'Shanghai', lang: 'en' }),
        '180 Nanjing East Road, Shanghai'
    );
    assert.equal(
        titleHelper.formatHotelFallbackAddress({ address: '180 Nanjing East Road, Shanghai', destination: 'Shanghai', lang: 'en' }),
        '180 Nanjing East Road, Shanghai'
    );
    assert.equal(
        titleHelper.formatHotelFallbackAddress({ address: '180 Nanjing East Road', destination: '', lang: 'en' }),
        '180 Nanjing East Road'
    );

    // Missing street assembled from district + area + destination + country
    assert.equal(
        titleHelper.formatHotelFallbackAddress({ district: 'Huangpu', area: 'The Bund', address: 'Shanghai', destination: 'Shanghai', lang: 'en' }),
        'Huangpu, The Bund, Shanghai, China'
    );
    assert.equal(
        titleHelper.formatHotelFallbackAddress({ address: 'Pudong New Area', destination: 'Shanghai', country: 'China', lang: 'en' }),
        'Pudong New Area, Shanghai, China'
    );

    // Bare single-word city gets enriched with country + coordinates (never bare "Shanghai")
    assert.equal(
        titleHelper.formatHotelFallbackAddress({ address: 'Shanghai', destination: 'Shanghai', lat: 31.2364, lng: 121.4841, lang: 'en' }),
        'Shanghai, China · 31.2364, 121.4841'
    );

    // Unknown country with bare city gets Central District + coordinates
    assert.equal(
        titleHelper.formatHotelFallbackAddress({ address: 'Atlantis', destination: 'Atlantis', lat: 10.5, lng: 20.25, lang: 'vi' }),
        'Khu vực trung tâm, Atlantis · 10.5000, 20.2500'
    );
    assert.equal(
        titleHelper.formatHotelFallbackAddress({ address: 'Atlantis', destination: 'Atlantis', lang: 'en' }),
        'Central District, Atlantis'
    );

    // Coordinates-only when destination & address are both empty, and (0,0) ignored
    assert.equal(
        titleHelper.formatHotelFallbackAddress({ lat: 31.2364, lng: 121.4841 }),
        '31.2364, 121.4841'
    );
    assert.equal(titleHelper.formatHotelFallbackAddress({ lat: 0, lng: 0 }), '');
    assert.equal(titleHelper.formatHotelFallbackAddress({}), '');
});

test('renderBudgetFullscreenDialog renders <trip-fullscreen-view> modal with detailed budget breakdown and checklist', () => {
    const plan = {
        id: 't-1',
        mode: 'live',
        createdAt: '2026-12-20T00:00:00Z',
        updatedAt: '2026-12-20T00:00:00Z',
        headline: 'HCM -> Shanghai',
        summary: '',
        request: {
            origin: 'TP.HCM', destination: 'Thượng Hải', departDate: '2026-12-21', returnDate: '2026-12-24',
            days: 4, adults: 2, children: 0, flightCabin: 'Economy', flightTime: 'any', directOnly: false,
            flightNotes: '', hotelStars: '4★', hotelArea: '', hotelAmenities: '', hotelBudget: '',
            tripStyle: 'balanced', extraNotes: '', lang: 'vi'
        },
        flights: [],
        hotels: [],
        places: [],
        itinerary: [],
        budget: { currency: 'VND', totalVnd: 12000000, perPersonVnd: 6000000, items: [] },
        checklist: [{ id: 'c1', text: 'Passport', done: false }],
        sources: []
    };
    assert.equal(sectionsRenderer.renderBudgetFullscreenDialog(false, plan, [], 'group'), '');
    const html = sectionsRenderer.renderBudgetFullscreenDialog(true, plan, [], 'group');
    assert.ok(html.includes('id="tp-budget-fs-dialog"'));
    assert.ok(html.includes('<trip-fullscreen-view'));
    assert.ok(html.includes('id="btn-budget-fs-close"'));
    assert.ok(html.includes('tp-budget-detail-card'));
    assert.ok(html.includes('tp-checklist-card'));
});

test('copyToClipboard falls back to execCommand when clipboard API fails or is unavailable', async () => {
    const notices = [];
    const onNotify = (msg, level) => notices.push({ msg, level });

    Object.defineProperty(global, 'navigator', {
        value: { clipboard: { writeText: async () => { throw new Error('blocked'); } } },
        configurable: true,
        writable: true
    });
    let selectedVal = '';
    global.document = {
        body: { appendChild: () => {} },
        createElement: () => ({
            value: '',
            style: {},
            setAttribute: () => {},
            select() { selectedVal = this.value; },
            remove: () => {}
        }),
        execCommand: cmd => cmd === 'copy'
    };

    const ok = await clipboardHelper.copyToClipboard('Metropolo Nanjing Hotel - 180 Nanjing Rd, Shanghai', {
        successMsg: 'Copied!',
        onNotify
    });
    assert.equal(ok, true);
    assert.equal(selectedVal, 'Metropolo Nanjing Hotel - 180 Nanjing Rd, Shanghai');
    assert.equal(notices[0]?.level, 'success');
});
