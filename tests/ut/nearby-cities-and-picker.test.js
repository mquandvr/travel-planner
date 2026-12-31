'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');
const { buildDemoPlaces } = require('../../server/demo-places');
const { buildDemoHotels } = require('../../server/demo-hotels');
const { buildShanghaiPlaces, buildShanghaiHotels } = require('../../server/shanghai-data');
const { isSuzhouKey, isHangzhouKey, buildYangtzeSideCityPlaces, buildYangtzeSideCityHotels } = require('../../server/yangtze-delta-data');

const ROOT = path.resolve(__dirname, '../..');
const origDoc = global.document;
const origWin = global.window;
const origCustomEvent = global.CustomEvent;

let nearbyMod;
let pickerMod;
let formHelperMod;
let formElementMod;
let i18nMod;

test.before(async () => {
    nearbyMod = await loadTsModule(path.join(ROOT, 'src/features/trip-form/domain/nearby-cities.helper.ts'));
    pickerMod = await loadTsModule(path.join(ROOT, 'src/features/trip-form/ui/side-cities-picker.helper.ts'));
    formHelperMod = await loadTsModule(path.join(ROOT, 'src/features/trip-form/ui/trip-form.helper.ts'));
    formElementMod = await loadTsModule(path.join(ROOT, 'src/features/trip-form/ui/trip-form.element.ts'));
    i18nMod = await loadTsModule(path.join(ROOT, 'src/core/i18n/index.ts'));
});

test.afterEach(() => {
    global.document = origDoc;
    global.window = origWin;
    global.CustomEvent = origCustomEvent;
    i18nMod.setLanguage('vi');
});

test('nearby-cities.helper resolves hubs, filters self, formats rail duration, and allocates multi-city stays & HSR legs', () => {
    // Shanghai hub returns SZV, HGH, NKG, WUX; Tokyo returns HKJ, UKY, KIX; unknown returns []
    const shSide = nearbyMod.getNearbySideCitiesForDestination('Thượng Hải');
    assert.deepEqual(shSide.map(s => s.cityCode), ['SZV', 'HGH', 'NKG', 'WUX']);

    const tokyoSide = nearbyMod.getNearbySideCitiesForDestination('Tokyo');
    assert.deepEqual(tokyoSide.map(s => s.cityCode), ['HKJ', 'UKY', 'KIX']);

    // nearestAirportIata fallback: Tô Châu -> PVG hub (filters self SZV); Gyeongju -> PUS (not a hub -> null)
    const suzhouHub = nearbyMod.resolveGatewayHubForDestination('Tô Châu');
    assert.equal(suzhouHub?.hubCode, 'PVG');
    const fromSuzhouSide = nearbyMod.getNearbySideCitiesForDestination('Tô Châu');
    assert.equal(fromSuzhouSide.some(s => s.cityCode === 'SZV'), false);
    assert.ok(fromSuzhouSide.some(s => s.cityCode === 'HGH'));
    assert.equal(nearbyMod.resolveGatewayHubForDestination('Gyeongju'), null);
    assert.equal(nearbyMod.resolveGatewayHubForDestination('Phú Quốc'), null);
    assert.equal(nearbyMod.resolveGatewayHubForDestination('Atlantis'), null);
    assert.deepEqual(nearbyMod.getNearbySideCitiesForDestination('Atlantis'), []);

    // matchSelectedSideCities by code, VI name, EN name, and empty/unknown guards
    assert.deepEqual(nearbyMod.matchSelectedSideCities('Thượng Hải', undefined), []);
    assert.deepEqual(nearbyMod.matchSelectedSideCities('Atlantis', ['SZV']), []);
    const matchedByMix = nearbyMod.matchSelectedSideCities('Thượng Hải', ['SZV', 'Hàng Châu', 'Nanjing', 'NOPE']);
    assert.deepEqual(matchedByMix.map(m => m.cityCode), ['SZV', 'HGH', 'NKG']);

    // formatRailDurationCompact across minutes, exact hours, hours+mins, VI & EN
    assert.equal(nearbyMod.formatRailDurationCompact(5, 'vi'), '10p');
    assert.equal(nearbyMod.formatRailDurationCompact(26, 'en'), '26m');
    assert.equal(nearbyMod.formatRailDurationCompact(60, 'vi'), '1g');
    assert.equal(nearbyMod.formatRailDurationCompact(120, 'en'), '2h');
    assert.equal(nearbyMod.formatRailDurationCompact(63, 'vi'), '1g3p');
    assert.equal(nearbyMod.formatRailDurationCompact(63, 'en'), '1h3m');

    // buildCityStayLegs: single city (known/unknown) and multi-city benchmark (7 days, 6 nights)
    const singleKnown = nearbyMod.buildCityStayLegs('Thượng Hải', [], 5, 'en');
    assert.deepEqual(singleKnown, [{ city: 'Shanghai', cityCode: 'PVG', nights: 4, transitMode: 'flight' }]);
    const singleUnknown = nearbyMod.buildCityStayLegs('MysteryTown', [], 3, 'vi');
    assert.equal(singleUnknown[0].city, 'MysteryTown');

    const benchLegsVi = nearbyMod.buildCityStayLegs('Thượng Hải', ['SZV', 'HGH'], 7, 'vi');
    assert.deepEqual(benchLegsVi.map(l => [l.city, l.nights]), [['Tô Châu', 1], ['Hàng Châu', 2], ['Thượng Hải', 3]]);

    const benchLegsEn = nearbyMod.buildCityStayLegs('Thượng Hải', ['SZV', 'HGH'], 7, 'en');
    assert.deepEqual(benchLegsEn.map(l => [l.city, l.nights]), [['Suzhou', 1], ['Hangzhou', 2], ['Shanghai', 3]]);

    // Short trip remaining <= 1 breaks loop cleanly
    const shortLegs = nearbyMod.buildCityStayLegs('Thượng Hải', ['SZV', 'HGH'], 2, 'vi');
    assert.equal(shortLegs.length, 1);
    assert.equal(shortLegs[0].city, 'Thượng Hải');

    // allocateMultiCityDayMap: single city & 7-day benchmark with transition arrows
    const singleMap = nearbyMod.allocateMultiCityDayMap('Thượng Hải', [], 3, 'vi');
    assert.deepEqual(singleMap, { 1: 'Thượng Hải', 2: 'Thượng Hải', 3: 'Thượng Hải' });
    const unknownMap = nearbyMod.allocateMultiCityDayMap('Unknownia', [], 2, 'en');
    assert.deepEqual(unknownMap, { 1: 'Unknownia', 2: 'Unknownia' });

    const multiMap = nearbyMod.allocateMultiCityDayMap('Thượng Hải', ['SZV', 'HGH'], 7, 'vi');
    assert.equal(multiMap[1], 'Thượng Hải → Tô Châu');
    assert.equal(multiMap[2], 'Tô Châu → Hàng Châu');
    assert.equal(multiMap[3], 'Hàng Châu');
    assert.equal(multiMap[4], 'Hàng Châu → Thượng Hải');
    assert.equal(multiMap[7], 'Thượng Hải');

    // buildInterCityTransitLegs: China HSR with luggage limits & Japan Shinkansen without weight caps
    assert.deepEqual(nearbyMod.buildInterCityTransitLegs('Atlantis', ['SZV'], 7, 2, 'vi'), []);
    assert.deepEqual(nearbyMod.buildInterCityTransitLegs('Thượng Hải', [], 7, 2, 'vi'), []);

    const hsrLegsVi = nearbyMod.buildInterCityTransitLegs('Thượng Hải', ['SZV', 'HGH'], 7, 2, 'vi');
    assert.equal(hsrLegsVi.length, 3);
    assert.equal(hsrLegsVi[0].securityBufferMin, 60);
    assert.equal(hsrLegsVi[0].luggageLimitKg, 20);
    assert.equal(hsrLegsVi[0].luggageSumCm, 130);
    assert.equal(hsrLegsVi[0].estimatedPriceVnd, 190000 * 2);
    assert.equal(hsrLegsVi[2].id, 'ic-leg-return');
    assert.equal(hsrLegsVi[2].toCity, 'Thượng Hải');

    const jpLegsEn = nearbyMod.buildInterCityTransitLegs('Tokyo', ['HKJ'], 5, 2, 'en');
    assert.equal(jpLegsEn.length, 2);
    assert.equal(jpLegsEn[0].luggageLimitKg, undefined);
    assert.equal(jpLegsEn[0].luggageSumCm, undefined);
    assert.equal(jpLegsEn[1].toCity, 'Tokyo');

    // Short trip with 2 side cities exercises stayLegs[i]?.nights ?? 1 fallback
    const shortHsr = nearbyMod.buildInterCityTransitLegs('Thượng Hải', ['SZV', 'HGH'], 2, 1, 'vi');
    assert.equal(shortHsr.length, 3);
    assert.equal(shortHsr[2].day, 2);
});

test('side-cities-picker.helper & trip-form integrate side-city chip rendering, toggle, and form value reading', () => {
    i18nMod.setLanguage('vi');
    assert.equal(pickerMod.renderSideCitiesPicker('Atlantis'), '');
    const shHtmlVi = pickerMod.renderSideCitiesPicker('Thượng Hải', ['SZV'], 'vi');
    assert.ok(shHtmlVi.includes('data-side-city-code="SZV"'));
    assert.ok(shHtmlVi.includes('aria-pressed="true"'));
    assert.ok(shHtmlVi.includes('26p HSR'));

    i18nMod.setLanguage('en');
    const hnHtmlEn = pickerMod.renderSideCitiesPicker('Hà Nội', ['NBH'], 'en');
    assert.ok(hnHtmlEn.includes('2h10m Rail'));
    const hnHtmlVi = pickerMod.renderSideCitiesPicker('Hà Nội', [], 'vi');
    assert.ok(hnHtmlVi.includes('Tàu'));

    // readSelectedSideCitiesFromDom guards & deduplication
    assert.deepEqual(pickerMod.readSelectedSideCitiesFromDom(null), []);
    const activeChip1 = { dataset: { sideCityCode: 'SZV' } };
    const activeChipDup = { dataset: { sideCityCode: 'SZV' } };
    const emptyCodeChip = { dataset: { sideCityCode: '' } };
    const fakeRoot = { querySelectorAll: () => [activeChip1, activeChipDup, emptyCodeChip] };
    assert.deepEqual(pickerMod.readSelectedSideCitiesFromDom(fakeRoot), ['SZV']);

    // syncSideCitiesHost: missing host no-op + interactive toggle updating aria-pressed & mark
    const changes = [];
    pickerMod.syncSideCitiesHost({ querySelector: () => null }, 'Thượng Hải', [], v => changes.push(v));
    assert.equal(changes.length, 0);

    const makeChip = (code, pressed, hasMark = true) => {
        const listeners = new Map();
        const classes = new Set(pressed ? ['is-active'] : []);
        const mark = hasMark ? { textContent: pressed ? '✓' : '+' } : null;
        let ariaPressed = pressed ? 'true' : 'false';
        return {
            dataset: { sideCityCode: code },
            getAttribute: k => (k === 'aria-pressed' ? ariaPressed : null),
            setAttribute: (k, v) => { if (k === 'aria-pressed') ariaPressed = String(v); },
            classList: { toggle: (c, f) => (f ? classes.add(c) : classes.delete(c)), contains: c => classes.has(c) },
            querySelector: sel => (sel === '.tp-side-city-mark' ? mark : null),
            addEventListener: (t, fn) => listeners.set(t, fn),
            click: () => listeners.get('click')?.(),
            get markText() { return mark?.textContent; }
        };
    };
    const chipSzv = makeChip('SZV', false, true);
    const chipHgh = makeChip('HGH', true, false);
    const hostEl = {
        innerHTML: '',
        querySelectorAll: sel => (sel.includes('aria-pressed="true"')
            ? [chipSzv, chipHgh].filter(c => c.getAttribute('aria-pressed') === 'true')
            : [chipSzv, chipHgh])
    };
    pickerMod.syncSideCitiesHost({ querySelector: sel => (sel === '#tp-side-cities-host' ? hostEl : null) }, 'Thượng Hải', ['HGH'], v => changes.push(v));
    chipSzv.click();
    assert.equal(chipSzv.getAttribute('aria-pressed'), 'true');
    assert.equal(chipSzv.markText, '✓');
    assert.deepEqual(changes.at(-1), ['SZV', 'HGH']);
    chipHgh.click();
    assert.equal(chipHgh.getAttribute('aria-pressed'), 'false');
    assert.deepEqual(changes.at(-1), ['SZV']);
    chipSzv.click();
    assert.equal(chipSzv.markText, '+');

    // trip-form.helper readTripFormValues populates sideCities & cityLegs
    const formFields = {
        '#tp-origin': { value: 'TP. Hồ Chí Minh' },
        '#tp-destination': { value: 'Thượng Hải' },
        '#tp-depart': { value: '2027-02-07' },
        '#tp-return': { value: '2027-02-13' },
        '#tp-days': { value: '7' },
        '#tp-adults': { value: '2' },
        '#tp-children': { value: '0' },
        '#tp-trip-style': { value: 'balanced' },
        '#tp-extra-notes': { value: '' }
    };
    const formRoot = {
        querySelector: sel => formFields[sel] || null,
        querySelectorAll: sel => (sel.includes('aria-pressed="true"') ? [{ dataset: { sideCityCode: 'SZV' } }, { dataset: { sideCityCode: 'HGH' } }] : [])
    };
    const parsedReq = formHelperMod.readTripFormValues(formRoot, { lang: 'vi' });
    assert.deepEqual(parsedReq.sideCities, ['SZV', 'HGH']);
    assert.equal(parsedReq.cityLegs?.length, 3);

    // TripFormElement wires sideCities click callback into internal _state.sideCities
    global.document = {
        createElement: () => ({ classList: { add() {}, remove() {}, toggle() {} }, setAttribute() {}, removeAttribute() {}, appendChild() {}, addEventListener() {}, querySelectorAll: () => [] }),
        getElementById: () => null,
        addEventListener() {},
        querySelector: () => null,
        querySelectorAll: () => []
    };
    global.CustomEvent = class { constructor(type, init) { this.type = type; this.detail = init?.detail; } };
    const elemHost = {
        innerHTML: '',
        querySelectorAll: sel => (sel.includes('aria-pressed="true"')
            ? [chipSzv].filter(c => c.getAttribute('aria-pressed') === 'true')
            : [chipSzv])
    };
    const destListeners = new Map();
    const destInput = {
        value: 'Thượng Hải',
        addEventListener: (t, fn) => destListeners.set(t, fn),
        dispatchEvent: ev => destListeners.get(ev.type)?.(ev),
        closest: () => null
    };
    const origInput = { value: 'TP. Hồ Chí Minh', addEventListener() {}, closest: () => null };
    const subBtn = { disabled: false };
    class SideCityFormTest extends formElementMod.TripFormElement {
        dataset = {};
        innerHTML = '';
        querySelector(sel) {
            if (sel === '#tp-side-cities-host') return elemHost;
            if (sel === '#tp-destination') return destInput;
            if (sel === '#tp-origin') return origInput;
            if (sel === '#btn-submit-trip') return subBtn;
            return null;
        }
        querySelectorAll() { return []; }
    }
    const formEl = new SideCityFormTest();
    formEl.connectedCallback();
    destInput.dispatchEvent({ type: 'input' });
    chipSzv.click();
    assert.equal(chipSzv.getAttribute('aria-pressed'), 'true');
});

test('Trip Isolation Guard: plain Shanghai omits Suzhou/Hangzhou data while multi-city sideCities loads both cleanly', () => {
    assert.equal(isSuzhouKey('SZV'), true);
    assert.equal(isSuzhouKey('Tô Châu'), true);
    assert.equal(isHangzhouKey('HGH'), true);
    assert.equal(isHangzhouKey('Hàng Châu'), true);

    // 1. Plain Shanghai WITHOUT sideCities MUST NOT include Suzhou or Hangzhou
    const plainPlaces = buildDemoPlaces({ destination: 'Thượng Hải', days: 7, lang: 'vi' }, 2000000);
    const plainHotels = buildDemoHotels({ destination: 'Thượng Hải', lang: 'vi' }, 6, 1);
    assert.equal(plainPlaces.some(p => p.id.startsWith('sz-') || p.id.startsWith('hz-')), false);
    assert.equal(plainHotels.some(h => h.id.startsWith('ht-sz-') || h.id.startsWith('ht-hz-')), false);
    assert.ok(plainPlaces.some(p => p.id === 'sh-fd-23' && p.localName === '莱莱小笼'));
    assert.ok(plainPlaces.some(p => p.id === 'sh-py-21' && p.lastEntry === '16:00'));

    // 2. Multi-city Shanghai + [SZV, HGH] loads Suzhou & Hangzhou places & hotels with stayNights
    const multiPlacesEn = buildDemoPlaces({ destination: 'Thượng Hải', sideCities: ['SZV', 'HGH'], days: 7, lang: 'en' }, 2000000);
    const multiHotelsVi = buildDemoHotels({ destination: 'Thượng Hải', sideCities: ['SZV', 'HGH'], lang: 'vi' }, 6, 1);
    assert.ok(multiPlacesEn.some(p => p.id === 'sz-py-1' && p.localName === '拙政园' && p.lastEntry === '16:30'));
    assert.ok(multiPlacesEn.some(p => p.id === 'hz-py-3' && p.bookingRule && p.bookingRule.includes('FREE')));
    assert.ok(multiHotelsVi.some(h => h.id === 'ht-sz-1' && h.city === 'Suzhou' && h.stayNights === 1));
    assert.ok(multiHotelsVi.some(h => h.id === 'ht-hz-1' && h.city === 'Hangzhou' && h.stayNights === 2));

    // 3. Direct Suzhou / Hangzhou destination loads only that city
    const szOnlyPlaces = buildDemoPlaces({ destination: 'Tô Châu', days: 3, lang: 'vi' }, 1800000);
    const hzOnlyHotels = buildDemoHotels({ destination: 'Hangzhou', lang: 'en' }, 3, 1);
    assert.ok(szOnlyPlaces.length > 0 && szOnlyPlaces.every(p => p.city === 'Suzhou'));
    assert.ok(hzOnlyHotels.length === 1 && hzOnlyHotels[0].city === 'Hangzhou');

    // Direct helper exports sanity
    assert.equal(buildYangtzeSideCityPlaces({ destination: 'Tokyo' }, false, 4).length, 0);
    assert.equal(buildYangtzeSideCityHotels({ destination: 'Tokyo' }, 3, 1, false).length, 0);
    assert.ok(buildShanghaiPlaces({ destination: 'Shanghai', lang: 'en' }, true, 6).some(p => p.id === 'sh-py-10' && p.crowdTips));
    assert.equal(buildShanghaiHotels({ destination: 'Shanghai', lang: 'en' }, 3, 1).length, 13);
});
