const { describe, it, before, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const load = rel => loadTsModule(path.join(ROOT, rel));

let hotelToolbar;
let docxWriter;
let weatherIcons;
let itinDays;
let setLanguage;

before(async () => {
    hotelToolbar = await load('src/features/hotel/ui/hotel-toolbar.renderer.ts');
    docxWriter = await load('src/features/itinerary/domain/docx-writer.ts');
    weatherIcons = await load('src/features/itinerary/ui/renderers/weather-icons.data.ts');
    itinDays = await load('src/features/itinerary/ui/renderers/itinerary-days.renderer.ts');
    ({ setLanguage } = await load('src/core/i18n/index.ts'));
});

afterEach(() => {
    setLanguage('vi');
});

describe('weather-icons.data.ts full emoji & SVG signature matrix', () => {
    it('resolves all emoji and SVG signatures across every weather condition', () => {
        const { WEATHER_ICON_SVGS, resolveWeatherIconSvg } = weatherIcons;
        for (const emoji of ['🌨', '🌬', '💨', '🌡', '💧', '☀️', '⛈', '🌧', '🌦', '❄', '🌫', '☁']) {
            const svg = resolveWeatherIconSvg(emoji);
            assert.match(svg, /^<svg/);
        }
        // Every legacy SVG signature branch
        const legacySignatures = [
            '<svg>#F97316</svg>',
            '<svg>M13 13l-2.5 4.5</svg>',
            '<svg stroke="#0284C7" stroke-width="2.2"></svg>',
            '<svg>M9.5 19.5l-.8 2.5</svg>',
            '<svg>M8.5 18l-1 3.5</svg>',
            '<svg>M8.5 18.5v1.5</svg>',
            '<svg>M8.5 17.5l-.8 3</svg>',
            '<svg cx="10" cy="21.5"></svg>',
            '<svg>M12 2v20M2 12h20</svg>',
            '<svg>M17.7 7.7a2.5</svg>',
            '<svg>M5 17.5h14M7 20.5h10</svg>',
            '<svg>#D97706</svg>',
            '<svg>M14 14.76V4</svg>',
            '<svg>M12 3s6 6.4</svg>',
            '<svg>M19 15h-8</svg>',
            '<svg cx="15" cy="9"></svg>',
            '<svg>M17.5 19H7.5</svg>',
            '<svg>#FBBF24</svg>',
            '<svg>fallback</svg>'
        ];
        for (const raw of legacySignatures) {
            assert.match(resolveWeatherIconSvg(raw), /^<svg/);
        }
        assert.equal(resolveWeatherIconSvg('unknown'), null);
    });
});

describe('hotel-toolbar.renderer.ts full filter & select branch matrix', () => {
    it('renders all propType, minRating, bedType, sort, rooms (VI/EN), budget & extraPerks combinations', () => {
        const allHotels = [
            { id: 'h1', name: 'A', stars: '5★', estimatedNightlyVnd: 2_500_000, ratingScore: 9.2 },
            { id: 'h2', name: 'B', stars: '', estimatedNightlyVnd: 900_000, ratingScore: 8.1 }
        ];
        const combos = [
            { lang: 'en', rooms: 1, state: { star: 'all', propType: 'hotels', budgetPreset: '1to2', minRating: 'all', bedType: 'any', sort: 'recommended', query: 'beach', quickToggles: ['pool'], extraPerks: ['spa'], extraNotes: 'quiet' } },
            { lang: 'en', rooms: 2, state: { star: '5', propType: 'homes', budgetPreset: 'all', minPriceM: '1', maxPriceM: '', minRating: '8.0', bedType: 'double', sort: 'priceAsc', quickToggles: [], extraPerks: [], extraNotes: '' } },
            { lang: 'vi', rooms: 1, state: { star: 'all', propType: 'hostels', budgetPreset: 'all', minPriceM: '', maxPriceM: '3', minRating: '8.5', bedType: 'twin', sort: 'ratingDesc', extraPerks: ['gym'] } },
            { lang: 'vi', rooms: 3, state: { star: 'all', propType: 'all', budgetPreset: 'all', minRating: '9.0', bedType: 'king_twin', sort: 'recommended', extraNotes: 'high floor' } }
        ];
        const plan = { request: { destination: 'Đà Nẵng', days: 3, adults: 2, children: 0 } };
        for (const c of combos) {
            setLanguage(c.lang);
            const html = hotelToolbar.renderHotelToolbar({
                plan,
                state: c.state,
                allHotels,
                visibleCount: allHotels.length,
                rooms: c.rooms,
                isHotelsLoading: c.rooms === 3,
                shouldShowHotelMap: c.rooms !== 2
            });
            assert.match(html, /tp-hotels-toolbar/);
        }
    });
});

describe('docx-writer.ts bilingual & EN full document generation', () => {
    it('generates valid DOCX zip bytes for both empty EN and multi-row bilingual docs', () => {
        const emptyPlan = {
            id: 'docx-1',
            request: { origin: 'Ho Chi Minh City', destination: 'Tokyo', departDate: '2026-05-01', returnDate: '2026-05-04', days: 4, adults: 2, children: 0 },
            flights: [],
            returnFlights: [],
            hotels: [],
            places: [],
            itinerary: [
                { day: 1, date: '2026-05-01', title: 'Day 1', blocks: [{ time: '09:00', place: 'Senso-ji', category: 'play' }] },
                { day: 2, date: '2026-05-02', title: 'Day 2', blocks: [{ time: '10:00', place: 'Shibuya', category: 'play' }] }
            ]
        };
        const emptyEnBytes = docxWriter.buildVisaDocxBytes(emptyPlan, 'en');
        assert.ok(emptyEnBytes instanceof Uint8Array && emptyEnBytes.length > 200);
        // PK zip magic header
        assert.equal(emptyEnBytes[0], 0x50);
        assert.equal(emptyEnBytes[1], 0x4b);

        const fullBiBytes = docxWriter.buildVisaDocxBytes({
            ...emptyPlan,
            flights: [
                { id: 'f1', airline: 'VN', flightNumber: 'VN300', departTime: '00:05', arriveTime: '08:00', cabin: 'Economy', selected: true }
            ],
            returnFlights: [
                { id: 'f2', airline: 'ANA', flightNumber: '—', departTime: '16:00', arriveTime: '20:00', cabin: 'Economy', selected: true }
            ],
            hotels: [
                { id: 'h1', name: 'Hotel 1', address: 'Addr 1', roomType: 'Twin', selected: true },
                { id: 'h2', name: 'Hotel 2', address: 'Addr 2', roomType: 'King', selected: true }
            ]
        }, 'bilingual', { fullName: 'NGUYEN A', passportNumber: 'C1234', contact: '+84900' });
        assert.ok(fullBiBytes.length > emptyEnBytes.length);
    });
});

describe('itinerary-days.renderer.ts full block, weather alert, duration & mobile pane matrix', () => {
    it('covers hours+mins duration, mobilePane map/schedule, wx alerts (rain & cold), buffer, costNote, images & source links', () => {
        const plan = {
            request: { destination: 'Đà Nẵng', days: 2, departDate: '2026-05-01' },
            weather: {
                destination: {
                    days: [
                        { date: '2026-05-01', minC: 20, maxC: 26, condition: 'Mưa rào', icon: '🌧', rainProb: 85, windSpeedKmh: 22, humidityPct: 90, hourly: [{ hour: 8, tempC: 22, rainProb: 85, icon: '🌧' }] },
                        { date: '2026-05-02', minC: -2, maxC: 4, condition: 'Tuyết rơi', icon: '❄', rainProb: 10, hourly: [{ hour: 9, tempC: 1, rainProb: 10, icon: '❄' }] }
                    ]
                }
            },
            places: [
                { id: 'pl1', name: 'Bãi biển Mỹ Khê', category: 'play', lat: 16.06, lng: 108.24, images: ['https://img.test/mk.jpg'], sourceLink: 'https://example.com/mk' }
            ],
            itinerary: [
                {
                    day: 1, date: '2026-05-01', title: 'Ngày 1',
                    blocks: [
                        { time: '08:00 - 09:30', place: 'Bãi biển Mỹ Khê', placeId: 'pl1', category: 'play', durationMin: 90, bufferMin: 15, costNote: '100k', address: 'Võ Nguyên Giáp' },
                        { time: '10:00', place: 'Quán Chè', category: 'food', lat: 16.05, lng: 108.22, durationMin: 45, costNote: 'Chưa có giá', images: ['https://img.test/che.jpg'], sourceLink: 'https://example.com/che' },
                        { time: '', place: 'Công viên', category: 'play', durationMin: 60, costNote: 'Miễn phí' }
                    ]
                },
                {
                    day: 2, date: '2026-05-02', title: 'Ngày 2',
                    blocks: [
                        { time: '09:00', place: 'Đỉnh núi', category: 'play', estimatedCostVnd: 200000, bufferMin: 20, imageUrl: 'https://img.test/peak.jpg' }
                    ]
                }
            ]
        };
        const html1 = itinDays.renderDaysTab(plan, 0, 'pl1', { routes: [], mobilePane: 'map', platform: 'mobile' });
        assert.match(html1, /is-mob-map|data-tl-pane="map"[^>]*is-active/);
        assert.match(html1, /tp-vtl-wx-alert is-rain/);
        assert.match(html1, /tp-vtl-wx-alert is-cold/);
        assert.match(html1, /tp-source-link-btn/);
        assert.match(html1, /tp-vtl-buffer/);
        assert.match(html1, /1 .* 30 /);

        // Schedule pane & empty blocks day (no timeSpan)
        const html2 = itinDays.renderDaysTab({
            ...plan,
            places: undefined,
            weather: { destination: { days: [{ date: '2026-05-01', minC: 25, maxC: 30, condition: 'Nắng', icon: '☀️', rainProb: 0 }] } },
            itinerary: [{ day: 1, date: '2026-05-01', title: 'Empty', blocks: [] }]
        }, 1, null, { routes: [], mobilePane: 'schedule', platform: 'mobile' });
        assert.match(html2, /data-tl-pane="schedule"/);

        // Desktop platform renders unified top bar & simultaneous 4:6 split-map by default
        const htmlDesktop = itinDays.renderDaysTab(plan, 0, 'pl1', { routes: [], platform: 'desktop', isSplitMap: true });
        assert.match(htmlDesktop, /tp-tl-main-pair is-desktop-split/);
        assert.match(htmlDesktop, /data-ws-top-bar="days"/);
        assert.doesNotMatch(htmlDesktop, /tp-tl-mobile-switcher/);
        const htmlDesktopList = itinDays.renderDaysTab(plan, 0, null, { routes: [], platform: 'desktop', isSplitMap: false });
        assert.match(htmlDesktopList, /tp-tl-main-pair is-desktop-list/);
    });
});
