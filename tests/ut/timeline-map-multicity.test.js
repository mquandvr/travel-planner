'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const TET_JSON_PATH = path.join(ROOT, 'data/shanghai-suzhou-hangzhou-tet-2027.trip.json');

let tlMapMod;
let tzMod;

test.before(async () => {
    tlMapMod = await loadTsModule(path.join(ROOT, 'src/features/itinerary/domain/timeline-map-route.helper.ts'));
    tzMod = await loadTsModule(path.join(ROOT, 'src/features/itinerary/domain/timezone-hours.helper.ts'));
});

function loadTet2027Plan() {
    return structuredClone(JSON.parse(fs.readFileSync(TET_JSON_PATH, 'utf8')).trips[0]);
}

test('resolveCityNameCoords and Day 1..7 multi-city coordinates keep Suzhou, Hangzhou & Shanghai accurate', () => {
    assert.equal(tlMapMod.resolveCityNameCoords(''), null);
    assert.equal(tlMapMod.resolveCityNameCoords('Unknown Atlantis XYZ'), null);

    const sh = tlMapMod.resolveCityNameCoords('Thượng Hải');
    const sz = tlMapMod.resolveCityNameCoords('Thượng Hải → Tô Châu');
    const hz = tlMapMod.resolveCityNameCoords('Tô Châu -> Hàng Châu');
    assert.ok(sh && sh.lat > 31.1 && sh.lng > 121.3);
    assert.ok(sz && sz.city === 'Tô Châu' && sz.lat > 31.2 && sz.lng < 120.8);
    assert.ok(hz && hz.city === 'Hàng Châu' && hz.lat < 30.4 && hz.lng < 120.4);

    const plan = loadTet2027Plan();
    // Day 3 (Hangzhou full day) must resolve Hangzhou coords (~30.25, 120.15) and NEVER snap back to Shanghai (~31.23, 121.47)
    const day3Model = tlMapMod.buildChronologicalTimelineMapModel(plan, 3);
    assert.ok(day3Model.activeCityCoords);
    assert.ok(day3Model.activeCityCoords.lat < 30.4 && day3Model.activeCityCoords.lng < 120.4);
    assert.ok(day3Model.activeDayAreaPlaces.length > 0);
    assert.ok(day3Model.activeDayAreaPlaces.every(p => p.lat < 30.45 && /hàng châu|hangzhou/i.test(p.city || p.area || '')));

    // Day 1..7 routes all have valid finite non-zero coordinates
    const allDaysModel = tlMapMod.buildChronologicalTimelineMapModel(plan, 0);
    assert.equal(allDaysModel.routes.length, 7);
    assert.equal(allDaysModel.activeCityCoords, null);
    assert.ok(allDaysModel.activeDayAreaPlaces.length >= plan.places.length);
    for (const r of allDaysModel.routes) {
        for (const s of r.stops) {
            assert.ok(Number.isFinite(s.lat) && Number.isFinite(s.lng) && (Math.abs(s.lat) > 1 || Math.abs(s.lng) > 1));
        }
    }

    // Day 5 chronological route order: #1 Shanghai Disneyland (10:30) -> #2 Disneytown (18:00)
    const day5Route = allDaysModel.routes.find(r => r.day === 5);
    assert.ok(day5Route && day5Route.stops.length >= 2);
    assert.match(day5Route.stops[0].name, /Disneyland/i);
    assert.match(day5Route.stops[1].name, /Disneytown/i);
});

test('isTimelineTransitOrRoutineBlock classifies routines/transits vs real POIs cleanly', () => {
    const routine1 = { category: 'station', place: 'Dậy trễ nhẹ + ăn sáng + Metro Line 9 → Line 11' };
    const routine2 = { category: 'hotel', placeId: 'ht-1', place: 'Trả phòng & gửi đồ lễ tân' };
    const routine3 = { category: 'airport', placeId: 'ap-1', place: 'PVG Airport' };
    const routine4 = { place: 'Metro Line 2 thẳng tới Hồng Kiều', placeId: 'p-1', category: 'other' };
    const unlinked = { category: 'play', place: 'Free stroll without placeId' };
    const realFood = { category: 'food', placeId: 'fd-1', place: 'Jia Jia Tang Bao' };
    const linkedPlay = { place: 'West Lake', placeId: 'pl-1' };

    assert.equal(tlMapMod.isTimelineTransitOrRoutineBlock(routine1), true);
    assert.equal(tlMapMod.isTimelineTransitOrRoutineBlock(routine2), true);
    assert.equal(tlMapMod.isTimelineTransitOrRoutineBlock(routine3), true);
    assert.equal(tlMapMod.isTimelineTransitOrRoutineBlock(routine4, { id: 'p-1', category: 'other' }), true);
    assert.equal(tlMapMod.isTimelineTransitOrRoutineBlock(unlinked, null), true);
    assert.equal(tlMapMod.isTimelineTransitOrRoutineBlock(realFood), false);
    assert.equal(tlMapMod.isTimelineTransitOrRoutineBlock(linkedPlay, { id: 'pl-1', category: 'play' }), false);
    assert.equal(tlMapMod.isTimelineTransitOrRoutineBlock({ place: '' }, { id: 'x', category: 'play' }), false);
});

test('resolveBlockMapCoords covers all 4 tiers, getTimelineBlockFocusId, getTimelineDayAreaPlaces & cacheLookup', () => {
    const basePlan = {
        id: 'p-tiers',
        request: { destination: 'Đà Nẵng' },
        hotels: [
            { id: 'ht-1', name: 'Hotel Night 1', city: 'Hàng Châu', checkInDay: 1, stayNights: 1, lat: 30.25, lng: 120.16 },
            { id: 'ht-2', name: 'Hotel City Match', city: 'Tô Châu', lat: 31.32, lng: 120.63 }
        ],
        places: [
            { id: 'pl-1', name: 'West Lake', city: 'Hàng Châu', category: 'play', lat: 30.24, lng: 120.14, day: 1, days: [1] },
            { id: 'pl-2', name: 'Fallback Place', city: 'Tô Châu', category: 'food', lat: 31.31, lng: 120.62, day: 4, days: [4], images: ['https://a.test/1.jpg'] }
        ],
        itinerary: [
            {
                day: 1,
                city: 'Hàng Châu',
                blocks: [
                    { place: 'Direct Coords', lat: 30.26, lng: 120.17, category: 'play', placeId: 'direct-1' },
                    { place: 'West Lake', category: 'play' }, // Tier 2: name match in places
                    { place: 'Hotel Night 1', placeId: 'ht-1', category: 'hotel' }, // Tier 2: hotel id match
                    { place: 'No coords night hotel', category: 'food' } // Tier 3: night hotel by checkInDay
                ]
            },
            {
                day: 2,
                city: 'Tô Châu',
                blocks: [
                    { place: 'Hotel City Match', category: 'hotel' }, // Tier 2: hotel name match
                    { place: 'No coords city hotel', category: 'food' } // Tier 3: hotel by day.city
                ]
            },
            {
                day: 3,
                city: 'Unknown Village',
                blocks: [
                    { place: 'Missing first', category: 'play' }, // Tier 3: sibling with direct lat/lng
                    { place: 'Sibling direct', lat: 31.11, lng: 121.11, category: 'play', placeId: 'sib-d' },
                    { place: 'Missing third', category: 'play' }
                ]
            },
            {
                day: 4,
                city: 'Unknown Village',
                blocks: [
                    { place: 'Missing A', category: 'play' }, // Tier 3: sibling placeId lookup
                    { place: 'Link Sibling', placeId: 'pl-2', category: 'food' }
                ]
            }
        ]
    };

    // Tier 1, 2 (place & hotel), 3 (night hotel & city hotel)
    assert.deepEqual(tlMapMod.resolveBlockMapCoords(basePlan, basePlan.itinerary[0], basePlan.itinerary[0].blocks[0], 0), { lat: 30.26, lng: 120.17 });
    assert.deepEqual(tlMapMod.resolveBlockMapCoords(basePlan, basePlan.itinerary[0], basePlan.itinerary[0].blocks[1], 1), { lat: 30.24, lng: 120.14 });
    assert.deepEqual(tlMapMod.resolveBlockMapCoords(basePlan, basePlan.itinerary[0], basePlan.itinerary[0].blocks[2], 2), { lat: 30.25, lng: 120.16 });
    assert.deepEqual(tlMapMod.resolveBlockMapCoords(basePlan, basePlan.itinerary[0], basePlan.itinerary[0].blocks[3], 3), { lat: 30.25, lng: 120.16 });
    assert.deepEqual(tlMapMod.resolveBlockMapCoords(basePlan, basePlan.itinerary[1], basePlan.itinerary[1].blocks[0], 0), { lat: 31.32, lng: 120.63 });
    assert.deepEqual(tlMapMod.resolveBlockMapCoords(basePlan, basePlan.itinerary[1], basePlan.itinerary[1].blocks[1], 1), { lat: 31.32, lng: 120.63 });

    // Tier 3 sibling direct & sibling placeId (using plan with no hotels)
    const noHotelPlan = { ...basePlan, hotels: [] };
    assert.deepEqual(tlMapMod.resolveBlockMapCoords(noHotelPlan, noHotelPlan.itinerary[2], noHotelPlan.itinerary[2].blocks[0], 0), { lat: 31.11, lng: 121.11 });
    assert.deepEqual(tlMapMod.resolveBlockMapCoords(noHotelPlan, noHotelPlan.itinerary[3], noHotelPlan.itinerary[3].blocks[0], 0), { lat: 31.31, lng: 120.62 });

    // Tier 4: block.city -> day.city -> request.destination -> null
    const emptyDay = { day: 5, city: '', blocks: [{ place: 'Only City', city: 'Tô Châu' }] };
    assert.ok(tlMapMod.resolveBlockMapCoords(noHotelPlan, emptyDay, emptyDay.blocks[0], 0).lng < 120.8);
    const destOnlyPlan = { id: 'p-dest', request: { destination: 'Đà Nẵng' }, hotels: [], places: [], itinerary: [{ day: 1, city: '', blocks: [{ place: 'Mystery' }] }] };
    assert.ok(tlMapMod.resolveBlockMapCoords(destOnlyPlan, destOnlyPlan.itinerary[0], destOnlyPlan.itinerary[0].blocks[0], 0).lat < 17);
    const nowherePlan = { id: 'p-none', request: { destination: 'NowhereZZZ' }, hotels: [], places: [], itinerary: [{ day: 1, city: 'NowhereZZZ', blocks: [{ place: 'Void' }] }] };
    assert.equal(tlMapMod.resolveBlockMapCoords(nowherePlan, nowherePlan.itinerary[0], nowherePlan.itinerary[0].blocks[0], 0), null);

    // getTimelineBlockFocusId: linked, explicit placeId, synthetic id, empty string
    assert.equal(tlMapMod.getTimelineBlockFocusId(basePlan, basePlan.itinerary[0], basePlan.itinerary[0].blocks[1], 1), 'pl-1');
    assert.equal(tlMapMod.getTimelineBlockFocusId(basePlan, basePlan.itinerary[0], basePlan.itinerary[0].blocks[0], 0), 'direct-1');
    assert.equal(tlMapMod.getTimelineBlockFocusId(destOnlyPlan, destOnlyPlan.itinerary[0], destOnlyPlan.itinerary[0].blocks[0], 0), 'tl-blk-1-0');
    assert.equal(tlMapMod.getTimelineBlockFocusId(nowherePlan, nowherePlan.itinerary[0], nowherePlan.itinerary[0].blocks[0], 0), '');

    // getTimelineDayAreaPlaces: missing day fallback & empty day blocks fallback
    assert.equal(tlMapMod.getTimelineDayAreaPlaces(basePlan, 99).length, 0);
    assert.equal(tlMapMod.getTimelineDayAreaPlaces({ ...basePlan, itinerary: [{ day: 4, blocks: [] }] }, 4).length, 1);

    // buildChronologicalTimelineMapModel: cacheLookup image hydration (including synthetic block with existing images) + activeCityCoords from first stop
    const cacheLookup = () => 'https://img.test/hydrated.jpg';
    const synthImgPlan = {
        ...noHotelPlan,
        itinerary: [
            ...noHotelPlan.itinerary,
            {
                day: 5,
                city: '',
                blocks: [
                    { place: 'Zero Lat Valid Lng', lat: 0, lng: 121.4, category: 'play', placeId: 'z-lat', images: ['https://a.test/old.jpg', 'https://img.test/hydrated.jpg'] },
                    { place: 'Null Island Unresolvable', lat: 0, lng: 0, category: 'play' }
                ]
            },
            { day: 6, city: 'Unknown' } // blocks undefined
        ]
    };
    const m3 = tlMapMod.buildChronologicalTimelineMapModel(synthImgPlan, 3, cacheLookup);
    assert.ok(m3.activeCityCoords && m3.activeCityCoords.lat === 31.11);
    assert.ok(m3.places.some(p => p.imageUrl === 'https://img.test/hydrated.jpg'));

    const m5 = tlMapMod.buildChronologicalTimelineMapModel(synthImgPlan, 5, cacheLookup);
    assert.ok(m5.activeCityCoords && m5.activeCityCoords.lng === 121.4);
    assert.equal(tlMapMod.getTimelineDayAreaPlaces(synthImgPlan, 6).length, 0);

    // Hotel stayNights default=1, day.city undefined & unmatched hotel city, undefined places/hotels/blocks
    const hotelEdgePlan = {
        id: 'he',
        request: { destination: 'NowhereZZZ' },
        hotels: [{ id: 'h-nostay', name: 'NoStay', city: 'Hàng Châu', checkInDay: 2, lat: 30.25, lng: 120.16 }],
        itinerary: [{ day: 9, blocks: [{ place: 'X' }] }, { day: 10 }]
    };
    assert.equal(tlMapMod.resolveBlockMapCoords(hotelEdgePlan, hotelEdgePlan.itinerary[0], hotelEdgePlan.itinerary[0].blocks[0], 0), null);
    assert.equal(tlMapMod.resolveBlockMapCoords({ id: 'u', request: { destination: 'NowhereZZZ' } }, { day: 1, city: 'Unknown' }, { place: 'X' }, 0), null);
    assert.equal(tlMapMod.getTimelineBlockFocusId({ id: 'u', request: { destination: 'NowhereZZZ' } }, { day: 1 }, { place: 'X' }, 0), '');
    assert.equal(tlMapMod.buildChronologicalTimelineMapModel(hotelEdgePlan, 9).activeCityCoords, null);
    const m6 = tlMapMod.buildChronologicalTimelineMapModel({ id: 'c', request: { destination: 'NowhereZZZ' }, hotels: [{ id: 'h', name: 'H', city: 'Tô Châu', lat: 31.32, lng: 120.63 }], itinerary: [{ day: 1, city: 'AtlantisZZZ', blocks: [{ place: 'B' }] }] }, 1);
    assert.equal(m6.activeCityCoords, null);

    // Synthetic block without cacheLookup (hits : b.images) & activeCityCoords fallback chain (first.city='' -> activeDayObj.city -> request.destination)
    const fallbackCityPlan = {
        id: 'fc',
        request: { destination: 'DestFallback' },
        places: [
            { id: 'nc-1', name: 'NoCity A', city: '', category: 'play', lat: 30.1, lng: 120.1, day: 1, days: [1] },
            { id: 'nc-2', name: 'NoCity B', city: '', category: 'play', lat: 30.2, lng: 120.2, day: 2, days: [2] }
        ],
        itinerary: [
            { day: 1, city: 'CustomUnknownDay', blocks: [{ place: 'NoCity A', placeId: 'nc-1', category: 'play' }, { place: 'SynthNoImg', lat: 30.15, lng: 120.15, placeId: 'syn-noimg' }] },
            { day: 2, city: '', blocks: [{ place: 'NoCity B', placeId: 'nc-2', category: 'play' }] }
        ]
    };
    assert.equal(tlMapMod.buildChronologicalTimelineMapModel(fallbackCityPlan, 1).activeCityCoords.city, 'CustomUnknownDay');
    assert.equal(tlMapMod.buildChronologicalTimelineMapModel(fallbackCityPlan, 2).activeCityCoords.city, 'DestFallback');

    // Missing itinerary / empty route activeDay
    const mEmpty = tlMapMod.buildChronologicalTimelineMapModel({ id: 'e', request: { destination: 'NowhereZZZ' } }, 1);
    assert.equal(mEmpty.activeCityCoords, null);
    assert.deepEqual(mEmpty.routes, []);
});

test('timezone-hours.helper produces zero false warnings on operational notes & handles 24h all-day text', () => {
    const operationalNotes = [
        'Tàu cuối rời Disney ~22:25–22:30',
        'Chuyến cuối lên đảo ~16:00–16:30',
        'Slot chiều 12:00–17:00 (vào từ 11:00)',
        'Check-in tiêu chuẩn sau 14:00',
        'Miễn phí gửi đồ',
        'Hành lý: 5kg',
        '~22:25–22:30'
    ];
    for (const note of operationalNotes) {
        const parsed = tzMod.parseOpeningShifts(note);
        assert.equal(parsed.shifts.length, 0, `Unexpected shift parsed from: ${note}`);
        assert.equal(parsed.is24h, false, `Unexpected 24h from: ${note}`);
        const status = tzMod.checkOpeningStatus(note, 'Asia/Shanghai', '10:30', 'vi');
        assert.equal(status.code, 'unknown');
        assert.equal(status.isOpen, true);
        assert.equal(status.warningBadge, undefined);
    }

    // "Mở tự do cả ngày" & "Open all day" -> is24h: true
    assert.equal(tzMod.parseOpeningShifts('Mở tự do cả ngày').is24h, true);
    assert.equal(tzMod.parseOpeningShifts('Open all day').is24h, true);
    const open24 = tzMod.checkOpeningStatus('Mở tự do cả ngày', 'Asia/Shanghai', '23:00', 'vi');
    assert.equal(open24.code, 'open_24h');
    assert.equal(open24.isOpen, true);

    // Genuine opening hours still trigger warning when scheduled outside hours
    const closedStatus = tzMod.checkOpeningStatus('07:30–17:00', 'Asia/Shanghai', '19:00', 'vi');
    assert.equal(closedStatus.code, 'closed');
    assert.equal(closedStatus.isOpen, false);
    assert.match(closedStatus.warningBadge, /07:30–17:00/);
});
