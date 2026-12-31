'use strict';

const { describe, it, before, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');
const { DOM_CTORS, installDomCtors, captureGlobals, restoreGlobals } = require('../helpers/dom-stub.cjs');

const ROOT = path.resolve(__dirname, '../..');
const load = rel => loadTsModule(path.join(ROOT, rel));
const origGlobals = captureGlobals(DOM_CTORS);

let setLanguage, morphChildren, parseImportedTrips, upsertImportedTrips, buildItineraryFromRoutes;
let renderDaysTab, renderInterCityLegsSection, renderFlightCard, formatHeaderRouteLabel;
let buildEnrichImageTasks, TripMergeMethods;

before(async () => {
    const [i18n, morph, dt, routeMod, daysMod, icMod, flMod, kaMod, syncMod, mergeMod] = await Promise.all([
        load('src/core/i18n/index.ts'),
        load('src/common/ui/dom-morph.helper.ts'),
        load('src/features/trip-history/domain/data-transfer.ts'),
        load('src/features/itinerary/domain/route.helper.ts'),
        load('src/features/itinerary/ui/renderers/itinerary-days.renderer.ts'),
        load('src/features/transport/ui/intercity-legs.renderer.ts'),
        load('src/features/transport/domain/flight-transport.renderer.ts'),
        load('src/features/itinerary/ui/controllers/keep-alive.helper.ts'),
        load('src/features/itinerary/ui/controllers/place-image-sync.helper.ts'),
        load('src/features/itinerary/ui/controllers/trip-merge.controller.ts')
    ]);
    ({ setLanguage } = i18n);
    ({ morphChildren } = morph);
    ({ parseImportedTrips, upsertImportedTrips } = dt);
    ({ buildItineraryFromRoutes } = routeMod);
    ({ renderDaysTab } = daysMod);
    ({ renderInterCityLegsSection } = icMod);
    ({ renderFlightCard } = flMod);
    ({ formatHeaderRouteLabel } = kaMod);
    ({ buildEnrichImageTasks } = syncMod);
    ({ TripMergeMethods } = mergeMod);
});

const SHANGHAI_JSON_PATH = path.resolve(__dirname, '../../data/shanghai-suzhou-hangzhou-tet-2027.trip.json');

function loadShanghaiTrip() {
    const raw = fs.readFileSync(SHANGHAI_JSON_PATH, 'utf8');
    const parsed = parseImportedTrips(raw);
    assert.equal(parsed.isOk, true);
    return parsed.trips[0];
}

function makeFakeElement(tag, attrs = {}, text = '') {
    const map = new Map(Object.entries(attrs));
    const el = {
        nodeType: 1,
        tagName: tag.toUpperCase(),
        parentNode: null,
        childNodes: [],
        get firstChild() { return this.childNodes[0] || null; },
        get nextSibling() {
            if (!this.parentNode) return null;
            const i = this.parentNode.childNodes.indexOf(this);
            return i >= 0 ? (this.parentNode.childNodes[i + 1] || null) : null;
        },
        get attributes() { return [...map.entries()].map(([name, value]) => ({ name, value })); },
        classList: {
            contains: c => String(map.get('class') || '').split(/\s+/).includes(c),
            [Symbol.iterator]: () => String(map.get('class') || '').split(/\s+/).filter(Boolean)[Symbol.iterator]()
        },
        getAttribute: k => (map.has(k) ? map.get(k) : null),
        hasAttribute: k => map.has(k),
        setAttribute: (k, v) => { map.set(k, String(v)); },
        removeAttribute: k => { map.delete(k); },
        querySelector: () => null,
        appendChild(child) {
            if (child.parentNode) child.parentNode.removeChild(child);
            child.parentNode = this;
            this.childNodes.push(child);
            return child;
        },
        insertBefore(child, ref) {
            if (child.parentNode) child.parentNode.removeChild(child);
            child.parentNode = this;
            const idx = ref ? this.childNodes.indexOf(ref) : -1;
            if (idx >= 0) this.childNodes.splice(idx, 0, child);
            else this.childNodes.push(child);
            return child;
        },
        removeChild(child) {
            const idx = this.childNodes.indexOf(child);
            if (idx >= 0) this.childNodes.splice(idx, 1);
            child.parentNode = null;
            return child;
        },
        cloneNode() {
            const copy = makeFakeElement(tag, Object.fromEntries(map), '');
            for (const c of this.childNodes) copy.appendChild(c.cloneNode(true));
            return copy;
        }
    };
    if (text) {
        el.appendChild({
            nodeType: 3,
            textContent: text,
            parentNode: null,
            get nextSibling() {
                if (!this.parentNode) return null;
                const i = this.parentNode.childNodes.indexOf(this);
                return i >= 0 ? (this.parentNode.childNodes[i + 1] || null) : null;
            },
            cloneNode() { return { ...this, parentNode: null }; }
        });
    }
    return el;
}

describe('Session 36: JSON import fidelity, morph duplicate-key guard, HSR legs & multi-city enrichment', () => {
    afterEach(() => {
        setLanguage('vi');
        restoreGlobals(origGlobals);
    });

    it('morphChildren never collapses duplicate keyed siblings (Day 1 blocks sharing placeId)', () => {
        installDomCtors();
        const target = makeFakeElement('ol');
        target.appendChild(makeFakeElement('li', { 'data-tl-place-id': 'xl-ap-pvg' }, 'Flight HO1328'));
        target.appendChild(makeFakeElement('li', { 'data-tl-place-id': 'xl-ap-pvg' }, 'Immigration PVG'));

        const source = makeFakeElement('ol');
        source.appendChild(makeFakeElement('li', { 'data-tl-place-id': 'xl-ap-pvg' }, 'Flight HO1328'));
        source.appendChild(makeFakeElement('li', { 'data-tl-place-id': 'xl-ap-pvg' }, 'Immigration PVG'));

        morphChildren(target, source);
        assert.equal(target.childNodes.length, 2);
        assert.equal(target.childNodes[0].childNodes[0].textContent, 'Flight HO1328');
        assert.equal(target.childNodes[1].childNodes[0].textContent, 'Immigration PVG');
    });

    it('renderDaysTab emits unique data-item-id per block and preserves custom JSON schedule titles', () => {
        setLanguage('vi');
        const trip = loadShanghaiTrip();
        // Simulate catalog bilingual name attached to linked place
        trip.places = trip.places.map(p => (p.id === 'xl-st-hongqiao'
            ? { ...p, bilingual: { name: { vi: 'Ga tàu cao tốc Thượng Hải Hồng Kiều', en: 'Shanghai Hongqiao Station' } } }
            : p));
        const html = renderDaysTab(trip, 1, null, { platform: 'desktop' });
        assert.ok(html.includes('data-item-id="tl-d1-b0"'));
        assert.ok(html.includes('data-item-id="tl-d1-b1"'));
        assert.ok(html.includes('data-item-id="tl-d1-b10"'));
        assert.ok(html.includes('CÓ MẶT GA HỒNG KIỀU 12:00'));
        assert.ok(html.includes('Bay Juneyao Airlines HO1328'));
    });

    it('recalcFlightHotelBudget preserves bookedCosts & interCityLegs (0 VND delta with ledger)', () => {
        setLanguage('vi');
        const trip = loadShanghaiTrip();
        const recalculated = TripMergeMethods.prototype.recalcFlightHotelBudget.call({ _routes: [] }, trip);
        assert.equal(recalculated.budget.totalVnd, 57376405);
        assert.equal(recalculated.budget.perPersonVnd, 28688203);
        assert.ok(recalculated.budget.items.some(i => i.amountVnd === 35064035));
    });

    it('parseImportedTrips & upsertImportedTrips normalize missing fields and estimate fallback budget', () => {
        const raw = JSON.stringify({
            trips: [{
                id: 'trip-min-1',
                headline: 'Minimal Trip',
                request: { origin: 'SGN', destination: 'Tokyo', departDate: '2027-03-01', returnDate: '2027-03-03' },
                bookedCosts: [
                    { id: 'b1', label: 'Flight', status: 'booked', amount: 10000000, currency: 'VND' },
                    { id: 'b2', label: 'Ins', status: 'paid', amount: 10, currency: 'USD' },
                    { id: 'b3', label: 'Rail', status: 'pending', amount: 100, currency: 'CNY' }
                ],
                hotels: [{ id: 'h1', name: 'H1', selected: true, totalEstimatedVnd: 2000000 }],
                itinerary: [{ day: 1, date: '2027-03-01', title: 'Day 1', blocks: [{ time: '09:00', place: 'Spot', estimatedCostVnd: 100000 }] }]
            }]
        });
        const parsed = parseImportedTrips(raw);
        assert.equal(parsed.isOk, true);
        assert.equal(parsed.trips[0].request.days, 1);
        assert.equal(parsed.trips[0].request.adults, 1);
        assert.equal(parsed.trips[0].request.children, 0);
        const upserted = upsertImportedTrips([], parsed.trips, '2027-01-01T00:00:00.000Z');
        assert.ok(upserted[0].budget.totalVnd > 12_000_000);
    });

    it('buildItineraryFromRoutes preserves imported blocks when route stops are empty (no 0 activities)', () => {
        const trip = loadShanghaiTrip();
        const emptyRoutes = trip.itinerary.map(d => ({ day: d.day, stops: [], legs: [], totalDistanceKm: 0, totalDurationMin: 0 }));
        const built = buildItineraryFromRoutes(trip, emptyRoutes, 'vi');
        assert.equal(built[0].blocks.length, 11);
        assert.equal(built[6].blocks.length, 4);
    });

    it('renders all 3 inter-city HSR legs in VI & EN with group/perPerson scaling and flight numbers', () => {
        const trip = loadShanghaiTrip();
        assert.equal(renderInterCityLegsSection({ ...trip, interCityLegs: [] }, 'group'), '');

        setLanguage('vi');
        const viHtml = renderInterCityLegsSection(trip, 'group');
        assert.ok(viHtml.includes('Tàu cao tốc liên thành phố (3 chặng HSR)'));
        assert.ok(viHtml.includes('ic-sh-sz-0702'));
        assert.ok(viHtml.includes('Chờ xuất vé'));
        assert.ok(viHtml.includes('≤20kg'));

        setLanguage('en');
        const customTrip = {
            ...trip,
            interCityLegs: [
                { ...trip.interCityLegs[0], status: 'paid', durationMin: 60 },
                { ...trip.interCityLegs[1], status: 'booked', durationMin: 105 },
                { ...trip.interCityLegs[2], status: undefined, durationMin: 0, departTime: '14:53', arriveTime: '', luggageLimitKg: undefined, luggageSumCm: undefined }
            ]
        };
        const enHtml = renderInterCityLegsSection(customTrip, 'perPerson');
        assert.ok(enHtml.includes('Inter-City High-Speed Rail (3 legs)'));
        assert.ok(enHtml.includes('Paid'));
        assert.ok(enHtml.includes('Booked'));
        assert.ok(enHtml.includes('Planned'));
        assert.ok(enHtml.includes('1h'));
        assert.ok(enHtml.includes('1h 45m'));

        const flHtml = renderFlightCard(trip.flights[0], 'outbound', {
            plan: trip, priceMode: 'group', expandedId: null, isSelected: true,
            displayPriceVnd: 0, legDateLabel: '07/02/2027', legOrigLabel: 'SGN',
            legDestLabel: 'PVG', legUnitKey: 'flight.oneWayLeg',
            googleUrl: 'https://www.google.com/travel/flights', tripComUrl: 'https://www.trip.com'
        });
        assert.ok(flHtml.includes('HO1328'));
    });

    it('formatHeaderRouteLabel displays multi-city route & buildEnrichImageTasks preserves city/localName', () => {
        const trip = loadShanghaiTrip();
        assert.equal(formatHeaderRouteLabel(trip), 'TP. Hồ Chí Minh → Thượng Hải – Tô Châu – Hàng Châu');
        assert.equal(formatHeaderRouteLabel({ request: { origin: '', destination: 'Tokyo' } }), 'Tokyo');

        const tasks = buildEnrichImageTasks(trip, trip.places);
        const szHotel = tasks.find(x => x.id === 'ht-sz-gusu-plan');
        const hzPlay = tasks.find(x => x.id === 'xl-py-lingyin');
        assert.equal(szHotel.city, 'Tô Châu');
        assert.ok(szHotel.localName.includes('苏州'));
        assert.equal(hzPlay.city, 'Hàng Châu');
        assert.ok(hzPlay.localName.includes('灵隐寺'));
    });
});
