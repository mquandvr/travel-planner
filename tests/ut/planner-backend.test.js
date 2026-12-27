'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { collectTravelResearch, refineTripPlan } = require('../../server/gemini-planner');
const { getServerConfig } = require('../../server/env');
const origFetch = globalThis.fetch;

test.beforeEach(() => {
    globalThis.fetch = async () => { throw new Error('offline-test'); };
});

test.afterEach(() => {
    globalThis.fetch = origFetch;
});

test('free-API pipeline collects Google Flights & Trip.com citations, merges NotebookLM notes, and builds exact-day plan', async () => {
    const input = {
        origin: 'Hà Nội',
        destination: 'Phú Quốc',
        departDate: '2026-12-20',
        returnDate: '2026-12-23',
        days: 4,
        adults: 2,
        children: 1,
        flightCabin: 'Phổ thông',
        flightTime: 'morning',
        directOnly: true,
        flightNotes: '',
        hotelStars: '4★',
        hotelArea: 'Bãi Trường',
        hotelAmenities: 'Hồ bơi',
        hotelBudget: '2.000.000đ',
        tripStyle: 'relax',
        extraNotes: '',
        notebookNotes: 'Ưu tiên quán bún quậy Kiến Xây và ngắm hoàng hôn Sunset Sanato.',
        lang: 'vi'
    };

    const research = await collectTravelResearch(input);
    assert.equal(research.mode, 'live');
    assert.equal(research.notebookUsed, true);
    assert.match(research.notebookSummary, /Kiến Xây/);
    assert.ok(research.citations.some(c => c.url.includes('google.com/travel/flights')));
    assert.ok(research.citations.some(c => c.url.includes('trip.com/hotels')));

    const plan = await refineTripPlan(input, research);
    assert.equal(plan.mode, 'live');
    assert.equal(plan.itinerary.length, 4);
    assert.equal(plan.itinerary[0].date, '2026-12-20');
    assert.equal(plan.itinerary[3].date, '2026-12-23');
    assert.ok(plan.flights.length >= 2);
    assert.ok(plan.flights[0].bookingUrl.includes('google.com/travel/flights'));
    assert.ok(plan.hotels.length >= 2);
    assert.ok(plan.budget.totalVnd > 0);
    assert.equal(plan.notebookSummary, research.notebookSummary);
});

test('getServerConfig runs cleanly without any API key', () => {
    const cfg = getServerConfig();
    assert.equal(typeof cfg.port, 'number');
    assert.equal('apiKey' in cfg, false);
});
