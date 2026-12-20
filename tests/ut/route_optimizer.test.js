'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const esbuild = require('esbuild');
const { buildDemoPlan, buildDemoResearch } = require('../../server/demo-data');

function loadTs(relPath) {
    const abs = path.join(__dirname, '..', '..', relPath);
    const out = esbuild.buildSync({
        entryPoints: [abs],
        bundle: true,
        write: false,
        format: 'cjs',
        platform: 'node'
    });
    const mod = { exports: {} };
    const fn = new Function('exports', 'require', 'module', out.outputFiles[0].text);
    fn(mod.exports, require, mod);
    return mod.exports;
}

const optimizer = loadTs('src/features/itinerary/domain/route-optimizer.ts');

test('demo plan generates rich places (airport, hotel, food, play) and detailed itinerary blocks', () => {
    const input = {
        origin: 'TP. Hồ Chí Minh',
        destination: 'Đà Nẵng',
        departDate: '2026-12-22',
        returnDate: '2026-12-24',
        days: 3,
        adults: 2,
        children: 0,
        flightCabin: 'Phổ thông',
        flightTime: 'morning',
        directOnly: true,
        flightNotes: '',
        hotelStars: '4★',
        hotelArea: 'Biển Mỹ Khê',
        hotelAmenities: '',
        hotelBudget: '',
        tripStyle: 'balanced',
        extraNotes: '',
        notebookNotes: '',
        lang: 'vi'
    };

    const plan = buildDemoPlan(input, buildDemoResearch(input));
    assert.ok(Array.isArray(plan.places) && plan.places.length >= 12);
    assert.ok(plan.places.some(p => p.category === 'airport'));
    assert.ok(plan.places.some(p => p.category === 'hotel'));
    assert.ok(plan.places.some(p => p.category === 'food'));
    assert.ok(plan.places.some(p => p.category === 'play'));

    const day1 = plan.itinerary[0];
    assert.ok(day1.blocks.length >= 1);
    assert.ok(day1.blocks.every(b => Boolean(b.address && b.transport && b.dishOrActivity)));
    assert.ok(plan.places.some(p => p.category === 'airport' && p.selected && p.day === input.days));
    assert.ok(plan.places.some(p => p.category === 'hotel' && p.selected && p.day === 1));
    assert.ok(plan.places.filter(p => p.category === 'food' || p.category === 'play').every(p => !p.selected));
});

test('optimizeTripRoutes orders stops from airport on Day 1 and hotel on Day 2+, reducing backtracking', () => {
    const places = [
        { id: 'ap', name: 'Airport', category: 'airport', address: 'A', area: 'A', lat: 16.0539, lng: 108.1995, priceVnd: 100000, priceNote: '100k', highlight: 'Arrive', transportHint: 'Taxi', durationMin: 40, recommendedPeriod: 'morning', selected: true, day: 1 },
        { id: 'ht', name: 'Hotel', category: 'hotel', address: 'H', area: 'H', lat: 16.0618, lng: 108.2454, priceVnd: 1900000, priceNote: '1.9M', highlight: 'Stay', transportHint: 'Taxi', durationMin: 60, recommendedPeriod: 'afternoon', selected: true, day: 1 },
        { id: 'p1', name: 'Far North', category: 'play', address: 'N', area: 'N', lat: 16.1003, lng: 108.2775, priceVnd: 0, priceNote: 'Free', highlight: 'Pagoda', transportHint: 'Taxi', durationMin: 120, recommendedPeriod: 'morning', selected: true, day: 1 },
        { id: 'p2', name: 'Near Beach', category: 'food', address: 'B', area: 'B', lat: 16.0642, lng: 108.2431, priceVnd: 300000, priceNote: '300k', highlight: 'Seafood', transportHint: 'Walk', durationMin: 90, recommendedPeriod: 'evening', selected: true, day: 1 },
        { id: 'p3', name: 'City Center', category: 'food', address: 'C', area: 'C', lat: 16.0689, lng: 108.2194, priceVnd: 80000, priceNote: '80k', highlight: 'Noodles', transportHint: 'Bike', durationMin: 60, recommendedPeriod: 'lunch', selected: true, day: 2 },
        { id: 'p4', name: 'South Cave', category: 'play', address: 'S', area: 'S', lat: 16.0029, lng: 108.2634, priceVnd: 70000, priceNote: '70k', highlight: 'Cave', transportHint: 'Taxi', durationMin: 120, recommendedPeriod: 'morning', selected: true, day: 2 }
    ];

    const { routes, updatedPlaces } = optimizer.optimizeTripRoutes(places, 2);
    assert.equal(routes.length, 2);
    assert.equal(routes[0].stops[0].id, 'ap');
    assert.equal(routes[1].stops[0].id, 'ht');
    assert.ok(routes[0].totalDistanceKm > 0);
    assert.equal(updatedPlaces.length, places.length);

    const mockPlan = {
        request: { departDate: '2026-12-22', days: 2 },
        itinerary: [{ day: 1, date: '2026-12-22', title: 'Day 1', blocks: [] }, { day: 2, date: '2026-12-23', title: 'Day 2', blocks: [] }]
    };
    const rebuilt = optimizer.buildItineraryFromRoutes(mockPlan, routes, 'vi');
    assert.equal(rebuilt.length, 2);
    assert.ok(rebuilt[0].blocks.length >= 2);
    assert.ok(rebuilt[0].blocks[1].transport.length > 0);
});

test('supports unlimited stops per manual day and mid-trip hotel switch across days', () => {
    const mk = (id, category, day, lat, lng) => ({
        id, name: id, category, address: id, area: id, lat, lng,
        priceVnd: 100000, priceNote: '100k', highlight: id, transportHint: 'Taxi',
        durationMin: 60, recommendedPeriod: 'morning', selected: true, day
    });

    const places = [
        mk('ht-1', 'hotel', 1, 16.060, 108.245),
        mk('ht-2', 'hotel', 2, 16.010, 108.260),
        mk('s1', 'food', 1, 16.062, 108.240),
        mk('s2', 'play', 1, 16.065, 108.235),
        mk('s3', 'food', 1, 16.068, 108.230),
        mk('s4', 'play', 1, 16.070, 108.225),
        mk('s5', 'food', 1, 16.072, 108.220),
        mk('s6', 'play', 1, 16.074, 108.215),
        mk('d2-stop', 'play', 2, 16.030, 108.250),
        mk('d3-stop', 'food', 3, 16.015, 108.262)
    ];

    const { routes } = optimizer.optimizeTripRoutes(places, 3);
    assert.equal(routes.length, 3);
    // Day 1 keeps Hotel 1 + all 6 manual stops = 7 stops (not capped at 4!)
    assert.equal(routes[0].stops.length, 7);
    assert.equal(routes[0].stops[0].id, 'ht-1');
    // Day 2 starts from Hotel 1 and includes Hotel 2 (mid-trip hotel switch) + d2-stop
    assert.equal(routes[1].stops[0].id, 'ht-1');
    assert.ok(routes[1].stops.some(s => s.id === 'ht-2'));
    assert.ok(routes[1].stops.some(s => s.id === 'd2-stop'));
    // Day 3 starts from the new Hotel 2!
    assert.equal(routes[2].stops[0].id, 'ht-2');
    assert.ok(routes[2].stops.some(s => s.id === 'd3-stop'));
});

test('supports custom startPlaceId, end-of-day returnToHotel, and preserves manual block time', () => {
    const mk = (id, category, day, lat, lng) => ({
        id, name: id, category, address: id, area: id, lat, lng,
        priceVnd: 80000, priceNote: '80k', highlight: id, transportHint: 'Taxi',
        durationMin: 60, recommendedPeriod: 'morning', selected: true, day
    });

    const places = [
        mk('ht-1', 'hotel', 1, 16.060, 108.245),
        mk('s1', 'food', 1, 16.062, 108.240),
        mk('s2', 'play', 1, 16.070, 108.220)
    ];

    const { routes } = optimizer.optimizeTripRoutes(places, 1, {
        1: { startPlaceId: 's2', returnToHotel: true }
    });
    assert.equal(routes[0].stops[0].id, 's2');
    assert.equal(routes[0].stops[routes[0].stops.length - 1].id, 'ht-1');

    const mockPlan = {
        request: { departDate: '2026-12-22', days: 1 },
        dayRoutePrefs: { 1: { startPlaceId: 's2', returnToHotel: true } },
        itinerary: [{ day: 1, date: '2026-12-22', title: 'Day 1', blocks: [{ placeId: 's2', time: '07:15' }] }]
    };
    const rebuilt = optimizer.buildItineraryFromRoutes(mockPlan, routes, 'vi');
    assert.equal(rebuilt[0].blocks[0].time, '07:15');
    assert.match(rebuilt[0].blocks[rebuilt[0].blocks.length - 1].place, /Quay về ht-1/);
});

test('schedules Day 1 after selected afternoon/evening flight arrival and caps Last Day before return flight', () => {
    const mk = (id, category, day, lat, lng) => ({
        id, name: id, category, address: id, area: id, lat, lng,
        priceVnd: 100000, priceNote: '100k', highlight: id, transportHint: 'Metro',
        durationMin: 60, recommendedPeriod: 'evening', selected: true, day, days: [day]
    });

    const places = [
        mk('ht-1', 'hotel', 1, 31.233, 121.474),
        mk('d1-food', 'food', 1, 31.236, 121.471),
        mk('d1-walk', 'play', 1, 31.236, 121.479),
        mk('d2-park', 'play', 2, 31.215, 121.553),
        mk('pvg', 'airport', 2, 31.144, 121.808)
    ];
    const { routes } = optimizer.optimizeTripRoutes(places, 2, {});
    const mockPlan = {
        request: { departDate: '2027-02-06', days: 2 },
        guide: { isInternational: true },
        flights: [{ id: 'fl-out', selected: true, departureTime: '13:15', arrivalTime: '18:20' }],
        returnFlights: [{ id: 'fl-ret', selected: true, departureTime: '20:15', arrivalTime: '00:05' }],
        itinerary: []
    };
    const rebuilt = optimizer.buildItineraryFromRoutes(mockPlan, routes, 'vi');
    assert.equal(rebuilt[0].blocks[0].time, '19:50');
    assert.ok(rebuilt[0].blocks[1].time >= '20:20');
    assert.ok(rebuilt[1].blocks[rebuilt[1].blocks.length - 1].time <= '17:45');
});
