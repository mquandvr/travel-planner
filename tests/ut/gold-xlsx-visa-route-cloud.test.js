'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');

let xlsxWriterMod;
let xlsxBudgetMod;
let xlsxSheetsMod;
let exportMod;
let visaMod;
let routeMod;
let planFactoryMod;
let weatherSimMod;
let cloudMod;

test.before(async () => {
    xlsxWriterMod = await loadTsModule(path.join(ROOT, 'src/features/itinerary/domain/xlsx-writer.ts'));
    xlsxBudgetMod = await loadTsModule(path.join(ROOT, 'src/features/itinerary/domain/xlsx-budget-sheet.helper.ts'));
    xlsxSheetsMod = await loadTsModule(path.join(ROOT, 'src/features/itinerary/domain/xlsx-sheets.helper.ts'));
    exportMod = await loadTsModule(path.join(ROOT, 'src/features/itinerary/domain/itinerary-export.ts'));
    visaMod = await loadTsModule(path.join(ROOT, 'src/features/itinerary/domain/visa-export.helper.ts'));
    routeMod = await loadTsModule(path.join(ROOT, 'src/features/itinerary/domain/route.helper.ts'));
    planFactoryMod = await loadTsModule(path.join(ROOT, 'src/features/itinerary/domain/plan.factory.ts'));
    weatherSimMod = await loadTsModule(path.join(ROOT, 'src/features/itinerary/domain/weather-simulation.helper.ts'));
    cloudMod = await loadTsModule(path.join(ROOT, 'src/services/cloud-payload.helper.ts'));
});

function makeGoldBenchmarkPlan(overrides = {}) {
    return {
        id: 'trip-gold-2027',
        mode: 'demo',
        createdAt: '2026-12-31T00:00:00Z',
        request: {
            origin: 'TP. Hồ Chí Minh',
            destination: 'Thượng Hải',
            sideCities: ['SZV', 'HGH'],
            departDate: '2027-02-07',
            returnDate: '2027-02-13',
            days: 7,
            adults: 2,
            children: 0,
            hotelRooms: 1,
            flightCabin: 'Economy',
            flightTime: 'any',
            directOnly: true,
            flightNotes: '',
            hotelStars: '4★',
            hotelArea: '',
            hotelAmenities: '',
            hotelBudget: '',
            tripStyle: 'balanced',
            extraNotes: '',
            lang: 'vi',
            ...(overrides.request || {})
        },
        headline: 'Hành trình Thượng Hải – Tô Châu – Hàng Châu Tết 2027',
        summary: 'Multi-city benchmark plan',
        flights: [{ id: 'fl-1', airline: 'China Eastern', route: 'SGN -> PVG', departureTime: '02:00', arrivalTime: '07:15', duration: '4h', stops: 'Direct', cabin: 'Economy', estimatedPriceVnd: 16000000, badge: '', reason: '', bookingUrl: 'https://www.google.com/travel/flights', selected: true }],
        returnFlights: [{ id: 'fl-2', airline: 'China Eastern', route: 'PVG -> SGN', departureTime: '19:00', arrivalTime: '22:30', duration: '4h', stops: 'Direct', cabin: 'Economy', estimatedPriceVnd: 16000000, badge: '', reason: '', bookingUrl: 'https://www.google.com/travel/flights', selected: true }],
        interCityLegs: [
            { id: 'ic-1', day: 1, fromCity: 'Shanghai', toCity: 'Suzhou', mode: 'hsr', durationMin: 26, departureHub: 'Shanghai Hongqiao', arrivalHub: 'Suzhou Station', securityBufferMin: 60, estimatedPriceVnd: 380000, status: 'estimated', luggageLimitKg: 20, luggageSumCm: 130 }
        ],
        hotels: [
            { id: 'ht-sz-1', name: 'Suzhou Pingjiang Lodge', localName: '苏州平江府酒店', city: 'Suzhou', stayNights: 1, stars: '4★', area: 'Gusu', address: '60 Baita East Rd', addressEn: '60 Baita East Rd, Suzhou, China', addressLocal: '江苏省苏州市白塔东路60号', rating: '9.4/10', estimatedNightlyVnd: 1850000, totalEstimatedVnd: 1850000, highlights: ['Courtyard'], badge: '', reason: 'Near garden', bookingUrl: 'https://www.trip.com/', selected: true },
            { id: 'ht-hz-1', name: 'JI Hotel West Lake', localName: '全季酒店', city: 'Hangzhou', stayNights: 2, stars: '4★', area: 'Longxiangqiao', address: '199 Yan\'an Rd', addressEn: '199 Yan\'an Rd, Hangzhou, China', rating: '9.5/10', estimatedNightlyVnd: 2150000, totalEstimatedVnd: 4300000, highlights: ['Metro L1'], badge: '', reason: 'Steps to West Lake', bookingUrl: 'https://www.trip.com/', selected: true }
        ],
        places: [
            { id: 'sh-fd-23', name: 'Lai Lai Xiao Long', localName: '莱莱小笼', city: 'Shanghai', category: 'food', address: '506 Tianjin Rd', addressEn: '506 Tianjin Rd, Shanghai, China', addressLocal: '上海市黄浦区天津路506号', area: 'Huangpu', lat: 31.2368, lng: 121.4775, priceVnd: 252000, priceCny: 65, priceNote: '~65 CNY', openHours: '08:00-21:30', signatureItems: ['Crab Xiaolongbao'], highlight: 'Michelin Bib Gourmand', crowdTips: 'Before 09:30', transportHint: 'Metro L2', durationMin: 60, recommendedPeriod: 'lunch', selected: true, day: 6 },
            { id: 'sh-fd-free', name: 'Tea Tasting', city: 'Shanghai', category: 'food', address: 'Nanjing Rd', area: 'Huangpu', lat: 31.23, lng: 121.48, priceVnd: 0, priceNote: 'Free', highlight: 'Free tea', transportHint: 'Walk', durationMin: 30, recommendedPeriod: 'afternoon', selected: false, day: 6 },
            { id: 'sz-py-1', name: 'Humble Administrator Garden', localName: '拙政园', city: 'Suzhou', category: 'play', address: '178 Dongbei St', addressEn: '178 Dongbei St, Suzhou, China', addressLocal: '江苏省苏州市东北街178号', area: 'Gusu', lat: 31.3242, lng: 120.6295, priceVnd: 271000, priceCny: 70, priceNote: '~70 CNY', openHours: '07:30-17:00', lastEntry: '16:30', bookingRule: 'Passport 7d prior', crowdTips: 'Go 14:30-16:30', highlight: 'UNESCO Garden', transportHint: 'Walk', durationMin: 120, recommendedPeriod: 'afternoon', selected: true, day: 1 }
        ],
        itinerary: overrides.itinerary ?? [
            {
                day: 1, date: '2027-02-07', title: 'Day 1 Suzhou', city: 'Suzhou', lunarLabel: 'Mùng 2 Tết',
                blocks: [
                    { period: 'Afternoon', time: '14:30', startTime: '14:30', endTime: '16:30', place: 'Humble Administrator Garden', localName: '拙政园', city: 'Suzhou', placeId: 'sz-py-1', category: 'play', address: '178 Dongbei St', openHours: '07:30-17:00', lastEntry: '16:30', bookingRule: 'Passport required', crowdTips: 'Go afternoon', dishOrActivity: 'Garden tour', detail: 'Garden visit', tip: 'Bring passport', estimatedCostVnd: 271000, distanceKm: 3.2, transport: 'Metro' }
                ]
            },
            {
                day: 2, date: '2027-02-08', title: 'Day 2 Hangzhou', city: 'Hangzhou',
                blocks: [
                    { period: 'Evening', time: '', place: 'West Lake', city: 'Hangzhou', category: 'play', detail: 'Sunset walk', tip: '', estimatedCostVnd: 0 }
                ]
            },
            {
                day: 3, date: '2027-02-09', title: 'Day 3 Shanghai',
                blocks: []
            }
        ],
        budget: overrides.budget ?? {
            currency: 'VND', totalVnd: 45000000, perPersonVnd: 22500000,
            items: [
                { label: 'Chặng bay', amountVnd: 32000000 },
                { label: 'Khách sạn', amountVnd: 6150000 },
                { label: 'Ăn uống', amountVnd: 2000000 },
                { label: 'Vé tham quan', amountVnd: 1500000 },
                { label: 'Di chuyển nội địa', amountVnd: 800000 }
            ]
        },
        exchangeRates: { base: 'VND', updatedAt: '2026-12-31', rates: { CNY: 3871.56, USD: 25971 } },
        bookedCosts: overrides.bookedCosts ?? [
            { id: 'bk-1', label: 'Combo Air + Visa', status: 'booked', amount: 32000000, currency: 'VND', coversCategories: ['flight'], sourceNote: 'Agency' },
            { id: 'bk-2', label: 'Travel Insurance', status: 'paid', amount: 29.88, currency: 'USD', ticketNote: 'Policy #1' },
            { id: 'bk-3', label: 'HSR Tickets', status: 'pending', amount: 350, currency: 'CNY' }
        ],
        excludeUnbookedHotelsInBudget: false,
        checklist: overrides.checklist ?? [
            { id: 'ck-no-offset', text: 'Custom check', done: true },
            { id: 'ck-no-date', text: 'Check bags', done: false, dueOffsetDays: 4, priority: 'high' }
        ],
        packingList: [{ id: 'pk-1', group: 'clothing', label: 'Coat', qty: '1', essential: 'required', luggageZone: 'either', packed: true }],
        sources: [],
        guide: overrides.guide ?? { isInternational: true },
        weather: {
            updatedAt: '2026-12-31T00:00:00Z', mode: 'seasonal',
            origin: { city: 'SGN', currentTempC: 30, currentCondition: 'Sunny', currentIcon: 'sunny', historicalNote: '', avgMinC: 25, avgMaxC: 33, rainyDaysHint: '', days: [] },
            destination: { city: 'Shanghai', currentTempC: 5, currentCondition: 'Cold', currentIcon: 'cloudy', historicalNote: '', avgMinC: 2, avgMaxC: 10, rainyDaysHint: '', days: [{ date: '2027-02-07', minC: 2, maxC: 10, rainProb: 40, condition: 'Cloudy', icon: 'cloudy', source: 'seasonal' }] }
        },
        notebookSummary: ''
    };
}

test('gold-standard XLSX workbook covers yellow FX cells, CNY formulas, Part A/B, Checklist, Packing & edge empty sheets', () => {
    const plan = makeGoldBenchmarkPlan();
    const viXml = new TextDecoder().decode(exportMod.buildGoogleSheetXlsx(plan, 'vi'));
    assert.ok(viXml.includes('state="frozen"'));
    assert.ok(viXml.includes('wrapText="1"'));
    assert.ok(viXml.includes('350*$C$2'));
    assert.ok(viXml.includes('29.88*$E$2'));
    assert.ok(viXml.includes('65*&apos;Chi phí dự kiến&apos;!$C$2'));
    assert.ok(viXml.includes('ROUND(AVERAGE(B'));
    assert.ok(viXml.includes('(+SZV, HGH)'));

    const enXml = new TextDecoder().decode(exportMod.buildGoogleSheetXlsx(plan, 'en'));
    assert.ok(enXml.includes('65*&apos;Budget&apos;!$C$2'));
    assert.ok(enXml.includes('Carry-on ONLY'));
    assert.ok(enXml.includes('GRAND TOTAL (A + B)'));

    // Empty sheets & edge branches in xlsx-sheets & xlsx-budget-sheet & xlsx-writer
    const emptyPlan = makeGoldBenchmarkPlan({
        request: { destination: 'Đà Nẵng', sideCities: [], departDate: '', returnDate: '', days: 0, adults: 0, children: 0, hotelRooms: 0 },
        itinerary: [],
        bookedCosts: [],
        budget: { currency: 'VND', totalVnd: 0, perPersonVnd: 0, items: undefined },
        checklist: [],
        guide: { isInternational: false }
    });
    emptyPlan.places = [];
    emptyPlan.interCityLegs = [];
    const emptyDays = xlsxSheetsMod.buildGoldDayByDaySheet(emptyPlan, 'Days', 'en');
    assert.equal(emptyDays.checkboxRanges, undefined);
    const bareDining = xlsxSheetsMod.buildGoldDiningSheet([{ id: 'f0', name: 'Snack', category: 'food', address: 'St', area: '', lat: 0, lng: 0, priceVnd: undefined, priceNote: '', highlight: 'Nice', transportHint: '', durationMin: 30, recommendedPeriod: 'lunch', selected: true, day: 1 }], 'Dining', 'Budget', 3871.56, 'vi');
    assert.equal(bareDining.rows.length, 3);
    const emptyDining = xlsxSheetsMod.buildGoldDiningSheet([], 'Dining', 'Budget', 3871.56, 'en');
    assert.equal(emptyDining.checkboxRanges, undefined);
    const emptyCheck = xlsxSheetsMod.buildGoldChecklistSheet(emptyPlan, 'Checklist', 'en');
    assert.equal(emptyCheck.checkboxRanges, undefined);
    const emptyPack = xlsxSheetsMod.buildGoldPackingSheet(emptyPlan, 'Packing', 'vi');
    assert.ok(emptyPack.rows.length >= 2);
    const emptyBudget = xlsxBudgetMod.buildGoldBudgetSheet(emptyPlan, 'Budget', 'vi');
    assert.ok(emptyBudget.totalRowNum > 5);
    const zeroAmtBudget = xlsxBudgetMod.buildGoldBudgetSheet({ ...emptyPlan, budget: { currency: 'VND', totalVnd: 0, perPersonVnd: 0, items: [{ label: 'Khách sạn', amountVnd: undefined }] } }, 'Budget', 'en');
    assert.ok(zeroAmtBudget.totalRowNum > 5);

    // xlsx-writer style variants (fxInput string, highlight number, non-finite number, 28 columns)
    const wideRow = Array.from({ length: 28 }, (_, i) => ({ type: 'string', value: `C${i}`, style: i === 0 ? 'fxInput' : i === 1 ? 'total' : undefined }));
    const edgeZip = xlsxWriterMod.buildXlsxWorkbook([
        { name: '///', rows: [wideRow, [{ type: 'number', value: NaN, style: 'highlight' }, { type: 'formula', formula: 'SUM(A1:A2)', style: 'total' }]] },
        { name: '', rows: [] }
    ]);
    const edgeXml = new TextDecoder().decode(edgeZip);
    assert.ok(edgeXml.includes('AB1') && edgeXml.includes('Sheet1'));
});

test('visa-export, route.helper, plan.factory & weather-simulation handle multi-city benchmark flows', () => {
    const plan = makeGoldBenchmarkPlan();
    const visaBi = visaMod.buildVisaItineraryDoc(plan, 'bilingual');
    assert.equal(visaBi.itineraryDays[0].city, 'Suzhou');
    assert.ok(visaBi.itineraryDays[0].accommodation.includes('Suzhou Pingjiang Lodge'));
    assert.equal(visaBi.itineraryDays[1].city, 'Hangzhou');
    assert.ok(visaBi.itineraryDays[1].accommodation.includes('JI Hotel West Lake'));
    assert.ok(visaBi.itineraryDays[2].accommodation.includes('Return Flight'));

    const visaEn = visaMod.buildVisaItineraryDoc(plan, 'en');
    assert.equal(visaEn.itineraryDays[0].city, 'Suzhou');

    // route.helper: metro & hsr leg labels, early arrival / post checkout / station tips, holidayAdvisory
    assert.ok(routeMod.formatTransportLeg({ mode: 'metro', distanceKm: 5, durationMin: 18, estimatedCostVnd: 19000 }, 'vi', true).includes('Metro'));
    assert.ok(routeMod.formatTransportLeg({ mode: 'metro', distanceKm: 5, durationMin: 18, estimatedCostVnd: 19000 }, 'en', true).includes('Transit'));
    assert.ok(routeMod.formatTransportLeg({ mode: 'hsr', distanceKm: 90, durationMin: 28, estimatedCostVnd: 190000 }, 'vi', true).includes('Tàu cao tốc'));
    assert.ok(routeMod.formatTransportLeg({ mode: 'hsr', distanceKm: 90, durationMin: 28, estimatedCostVnd: 190000 }, 'en', true).includes('High-Speed Rail'));

    const routes = [
        {
            day: 1, totalDistanceKm: 12,
            stops: [
                { id: 'ht-sz-1', name: 'Suzhou Lodge', localName: '苏州平江府', city: 'Suzhou', category: 'hotel', address: 'Gusu', area: 'Gusu', lat: 31.32, lng: 120.63, priceVnd: 0, priceNote: '', highlight: '', transportHint: '', durationMin: 20, recommendedPeriod: 'morning', selected: true, day: 1 },
                { id: 'st-1', name: 'Suzhou Station', category: 'station', address: 'Suzhou', area: 'Gusu', lat: 31.33, lng: 120.61, priceVnd: 0, priceNote: '', highlight: '', transportHint: '', durationMin: 30, recommendedPeriod: 'afternoon', selected: true, day: 1 }
            ],
            legs: [{ fromId: 'ht-sz-1', toId: 'st-1', mode: 'metro', distanceKm: 4, durationMin: 15, estimatedCostVnd: 19000 }]
        },
        {
            day: 2, totalDistanceKm: 5,
            stops: [
                { id: 'ht-hz-1', name: 'JI Hotel', category: 'hotel', address: 'Hangzhou', area: 'Xihu', lat: 30.25, lng: 120.16, priceVnd: 0, priceNote: '', highlight: '', transportHint: '', durationMin: 15, recommendedPeriod: 'morning', selected: true, day: 2 },
                { id: 'hz-py-3', name: 'Lingyin Temple', category: 'play', address: 'Xihu', area: 'Xihu', lat: 30.24, lng: 120.10, priceVnd: 0, priceNote: '', highlight: '', transportHint: '', durationMin: 90, recommendedPeriod: 'afternoon', selected: true, day: 2, lastEntry: '17:00', bookingRule: 'Book 7d', crowdTips: 'Afternoon' }
            ],
            legs: [{ fromId: 'ht-hz-1', toId: 'hz-py-3', mode: 'metro', distanceKm: 5, durationMin: 18, estimatedCostVnd: 19000 }]
        }
    ];
    const rebuilt = routeMod.buildItineraryFromRoutes({ ...plan, itinerary: [] }, routes, 'vi');
    assert.equal(rebuilt[0].holidayAdvisory, 'Cao điểm Tết Nguyên Đán');
    assert.ok(rebuilt[0].blocks[0].tip.includes('小铁/丰巢'));
    assert.ok(rebuilt[0].blocks[1].tip.includes('60 phút'));
    assert.ok(rebuilt[1].blocks[0].tip.includes('12:00'));
    assert.equal(rebuilt[1].blocks[1].lastEntry, '17:00');
    const rebuiltEn = routeMod.buildItineraryFromRoutes({
        ...plan,
        itinerary: [{ day: 1, date: '2027-02-07', title: 'D1', blocks: [{ period: 'Morning', time: '08:30', place: 'Suzhou Lodge', placeId: 'ht-sz-1', localName: 'prevLocal', city: 'Suzhou', lastEntry: '16:00', bookingRule: 'Rule', crowdTips: 'Tip', detail: '', tip: '' }] }]
    }, [{ ...routes[0], stops: [{ ...routes[0].stops[0], name: '', localName: undefined, city: undefined }] }], 'en');
    assert.equal(rebuiltEn[0].holidayAdvisory, 'Lunar New Year Peak');
    assert.equal(rebuiltEn[0].blocks[0].lastEntry, '16:00');

    // plan.factory: sideCities generates interCityLegs; plain omits them (also cover adults/children falsy fallback)
    const multiFactoryPlan = planFactoryMod.createServerlessTripPlan({
        origin: 'TP. Hồ Chí Minh', destination: 'Thượng Hải', sideCities: ['SZV', 'HGH'],
        departDate: '2027-02-07', returnDate: '2027-02-13', days: 7, adults: 0, children: 0, lang: 'vi'
    }, 'vi');
    assert.equal(multiFactoryPlan.interCityLegs?.length, 3);

    const plainFactoryPlan = planFactoryMod.createServerlessTripPlan({
        origin: 'TP. Hồ Chí Minh', destination: 'Thượng Hải',
        departDate: '2027-02-07', returnDate: '2027-02-13', days: 7, adults: 2, children: 0, lang: 'en'
    }, 'en');
    assert.equal(plainFactoryPlan.interCityLegs, undefined);

    // weather-simulation: East China cold winter & Northeast Asia freeze
    const shWx = weatherSimMod.generateSimulatedTripWeather({
        origin: 'TP. Hồ Chí Minh', destination: 'Thượng Hải',
        departDate: '2027-02-07', returnDate: '2027-02-13', destLat: 31.23, originLat: 10.77, lang: 'vi'
    });
    assert.ok(shWx.destination.avgMinC <= 5 && shWx.destination.avgMaxC <= 13);

    const bjWx = weatherSimMod.generateSimulatedTripWeather({
        origin: 'TP. Hồ Chí Minh', destination: 'Bắc Kinh',
        departDate: '2027-01-15', returnDate: '2027-01-18', destLat: 39.9, originLat: 10.77, lang: 'en'
    });
    assert.ok(bjWx.destination.avgMinC <= 0);
});

test('cloud-payload.helper preserves multi-city, FX, bookedCosts, packingList & operational entity fields', () => {
    const plan = makeGoldBenchmarkPlan();
    const clean = cloudMod.sanitizeTripForCloud(plan);

    assert.deepEqual(clean.request.sideCities, ['SZV', 'HGH']);
    assert.equal(clean.interCityLegs?.length, 1);
    assert.equal(clean.exchangeRates?.rates.CNY, 3871.56);
    assert.equal(clean.bookedCosts?.length, 3);
    assert.equal(clean.excludeUnbookedHotelsInBudget, false);
    assert.equal(clean.packingList?.length, 1);

    const szPlace = clean.places.find(p => p.id === 'sz-py-1');
    assert.equal(szPlace.localName, '拙政园');
    assert.equal(szPlace.city, 'Suzhou');
    assert.equal(szPlace.lastEntry, '16:30');
    assert.equal(szPlace.bookingRule, 'Passport 7d prior');
    assert.equal(szPlace.crowdTips, 'Go 14:30-16:30');
    assert.equal(szPlace.priceCny, 70);

    const szHotel = clean.hotels.find(h => h.id === 'ht-sz-1');
    assert.equal(szHotel.localName, '苏州平江府酒店');
    assert.equal(szHotel.city, 'Suzhou');
    assert.equal(szHotel.stayNights, 1);

    const blk = clean.itinerary[0].blocks[0];
    assert.equal(blk.localName, '拙政园');
    assert.equal(blk.city, 'Suzhou');
});
