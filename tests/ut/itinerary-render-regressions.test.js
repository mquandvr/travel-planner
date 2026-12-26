'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '..', '..');
let optimizer;
let planFactory;
let daysRenderer;

test.before(async () => {
    optimizer = await loadTsModule(path.join(ROOT, 'src/features/itinerary/domain/route-optimizer.ts'));
    planFactory = await loadTsModule(path.join(ROOT, 'src/features/itinerary/domain/plan.factory.ts'));
    daysRenderer = await loadTsModule(path.join(ROOT, 'src/features/itinerary/ui/renderers/itinerary-days.renderer.ts'));
});

function makeBaseDaNangPlan(days = 2) {
    return planFactory.createServerlessTripPlan({
        origin: 'TP. Hồ Chí Minh',
        destination: 'Đà Nẵng',
        departDate: '2026-08-01',
        returnDate: days === 1 ? '2026-08-01' : `2026-08-0${days}`,
        days,
        adults: 2,
        children: 0,
        flightCabin: '',
        flightTime: 'any',
        directOnly: false,
        flightNotes: '',
        hotelStars: 'any',
        hotelRooms: 1,
        tripStyle: 'balanced',
        extraNotes: '',
        lang: 'vi'
    }, 'vi');
}

test('buildItineraryFromRoutes preserves NotebookLM metadata and scheduled times', () => {
    const base = makeBaseDaNangPlan(2);
    const stop = {
        ...base.places[0],
        id: 'nb-stop-1',
        name: 'Bà Nà Hills',
        selected: true,
        day: 1,
        days: [1],
        durationMin: 180,
        sourceLink: 'https://example.com/bana',
        dataOrigin: 'tier1_notebook',
        verifiedSource: 'NotebookLM'
    };
    const planWithRichBlock = {
        ...base,
        places: [stop],
        itinerary: [{
            day: 1, date: '2026-08-01', title: 'Ngày 1',
            blocks: [{
                period: 'Sáng', time: '09:15', startTime: '09:15', endTime: '12:15',
                durationMin: 180, bufferMin: 20, place: 'Bà Nà Hills', placeId: 'nb-stop-1',
                category: stop.category, sourceLink: 'https://example.com/bana',
                dataOrigin: 'tier1_notebook', verifiedSource: 'NotebookLM',
                travelNote: 'Đi cáp treo sớm', dishOrActivity: 'Cầu Vàng',
                estimatedCostVnd: 900000, detail: 'Cầu Vàng'
            }]
        }]
    };

    const { routes } = optimizer.optimizeTripRoutes([stop], 2, {});
    const rebuilt = optimizer.buildItineraryFromRoutes(planWithRichBlock, routes, 'en');
    const blk = rebuilt[0].blocks.find(b => b.placeId === 'nb-stop-1');
    assert.ok(blk, 'Expected stop block to remain after route rebuild');
    assert.equal(blk.startTime, '09:15');
    assert.equal(blk.endTime, '12:15');
    assert.equal(blk.durationMin, 180);
    assert.equal(blk.bufferMin, 20);
    assert.equal(blk.sourceLink, 'https://example.com/bana');
    assert.equal(blk.dataOrigin, 'tier1_notebook');
    assert.equal(blk.verifiedSource, 'NotebookLM');
    assert.equal(blk.travelNote, 'Đi cáp treo sớm');
});

test('renderDaysTab displays opening-hours warning badge when stop is outside openHours and escapes startTime XSS', () => {
    const base = makeBaseDaNangPlan(1);
    const html = daysRenderer.renderDaysTab({
        ...base,
        places: [],
        itinerary: [{
            day: 1, date: '2026-08-01', title: 'Ngày 1',
            blocks: [
                {
                    period: 'Sáng', time: '07:00', startTime: '07:00',
                    place: 'Bảo tàng Mở Muộn', category: 'play', openHours: '09:00-17:00',
                    address: '123 Lê Duẩn, Đà Nẵng', dishOrActivity: 'Tham quan',
                    estimatedCostVnd: 50000, detail: 'Tham quan'
                },
                {
                    period: 'Trưa', time: '12:00', startTime: '12:00',
                    place: 'Quán Đang Mở', category: 'food', openHours: '09:00-21:00',
                    address: '456 Bạch Đằng, Đà Nẵng', dishOrActivity: 'Ăn trưa',
                    estimatedCostVnd: 100000, detail: 'Ăn trưa'
                },
                {
                    period: 'Chiều', time: '15:00', startTime: '<img src=x onerror=alert(1)>', endTime: '16:30',
                    place: 'XSS Stop', category: 'play', address: '123 Street',
                    dishOrActivity: 'Visit', estimatedCostVnd: 0, detail: 'Visit'
                }
            ]
        }]
    }, 0, null, {});

    const warnMatches = html.match(/tp-vtl-hours-warn/g) || [];
    assert.equal(warnMatches.length, 1, 'Only the closed scheduled block should show opening-hours warning');
    assert.ok(html.includes('09:00–17:00') || html.includes('09:00-17:00'));
    assert.equal(html.includes('<img src=x onerror=alert(1)>'), false, 'startTime must be HTML-escaped');
    assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'));
});

test('legacy ui-preferences-boot.js is deleted and dom-morph syncs textarea textContent + value', () => {
    assert.equal(fs.existsSync(path.join(ROOT, 'src/ui-preferences-boot.js')), false);
    const morphSrc = fs.readFileSync(path.join(ROOT, 'src/common/ui/dom-morph.helper.ts'), 'utf8');
    assert.ok(morphSrc.includes('existing.textContent !== nextVal'));
    assert.ok(morphSrc.includes('existing.textContent = nextVal'));
});
