'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const origDoc = global.document;
const origWin = global.window;
const origLs = global.localStorage;
const origPerf = global.performance;
const origBc = global.BroadcastChannel;
const origFetch = global.fetch;

let i18nMod;
let appRouter;
let guideHint;
let dataTransfer;
let historyStore;

test.before(async () => {
    // Hit catch branch in core/i18n/index.ts detectInitialLang()
    global.localStorage = { getItem() { throw new Error('restricted'); }, setItem() {} };
    i18nMod = await loadTsModule(path.join(ROOT, 'src/core/i18n/index.ts'));
    appRouter = await loadTsModule(path.join(ROOT, 'src/app/pages/app-router.element.ts'));
    guideHint = await loadTsModule(path.join(ROOT, 'src/app/guide-hint.ts'));
    dataTransfer = await loadTsModule(path.join(ROOT, 'src/features/trip-history/domain/data-transfer.ts'));
    historyStore = await loadTsModule(path.join(ROOT, 'src/features/trip-history/infrastructure/history.store.ts'));
});

test.afterEach(() => {
    guideHint.resetGuideLoaderForTests();
    appRouter.resetActiveItineraryIdScope();
    global.document = origDoc;
    global.window = origWin;
    global.localStorage = origLs;
    global.performance = origPerf;
    global.BroadcastChannel = origBc;
    global.fetch = origFetch;
    i18nMod.setLanguage('vi');
});

test('AppRouterElement and syncActiveItineraryIds cover all page switches, ID scoping, and fallback branches', () => {
    assert.equal(i18nMod.currentLang(), 'vi');
    global.document = undefined;
    appRouter.syncActiveItineraryIds('timeline');

    const mkIdEl = (id, canon) => ({ id, dataset: canon ? { pageCanonId: canon } : {} });
    const plannerNodes = [mkIdEl('el-itinerary'), mkIdEl('btn-a'), mkIdEl('', ''), mkIdEl('btn-b--bg-planner', 'btn-b')];
    const timelineNodes = [mkIdEl('tp-page-itinerary'), mkIdEl('btn-a--bg-timeline', 'btn-a'), mkIdEl('btn-c')];
    const plannerView = { querySelectorAll: () => plannerNodes };
    const timelineView = { querySelectorAll: () => timelineNodes };
    global.document = {
        getElementById: id => (id === 'el-itinerary' ? plannerView : (id === 'el-itinerary-timeline' ? timelineView : null))
    };

    const entered = [];
    const left = [];
    const mkPage = name => {
        const cls = new Set(['tp-view-enter']);
        return {
            hidden: name !== 'home',
            attrs: new Map(),
            classList: { remove: c => cls.delete(c), contains: c => cls.has(c) },
            setAttribute(k, v) { this.attrs.set(k, v); },
            onPageEnter() { entered.push(name); },
            onPageLeave() { left.push(name); }
        };
    };
    const pages = { 'page-trips': mkPage('home'), 'page-planner': mkPage('planner'), 'page-itinerary': mkPage('timeline') };
    class TestRouter extends appRouter.AppRouterElement {
        attrs = new Map();
        setAttribute(k, v) { this.attrs.set(k, v); }
        querySelector(sel) { return pages[sel] || null; }
    }
    const router = new TestRouter();
    router.connectedCallback();
    assert.equal(router.attrs.get('data-router-ready'), '1');
    assert.equal(router.activePage, 'home');

    global.performance = undefined;
    const tl = router.activate('timeline');
    assert.equal(tl, pages['page-itinerary']);
    assert.deepEqual(left, ['home']);
    assert.deepEqual(entered, ['timeline']);
    assert.equal(plannerNodes[1].id, 'btn-a--bg-planner');
    assert.equal(timelineNodes[1].id, 'btn-a');

    // Re-activating same page skips onPageLeave & syncActiveItineraryIds cache hit
    router.activate('timeline');
    assert.deepEqual(left, ['home']);
    // Switch to missing page ('tools') & back to planner
    assert.equal(router.activate('tools'), null);
    router.activate('planner');
    assert.equal(plannerNodes[1].id, 'btn-a');
    assert.equal(timelineNodes[2].id, 'btn-c--bg-timeline');
    appRouter.registerAppRouter();
    router.disconnectedCallback();
});

test('guide-hint covers first-visit hint, dismiss, language refresh, fallback dialog, and lazy loader', async () => {
    const winListeners = new Map();
    global.window = {
        addEventListener: (t, fn) => winListeners.set(t, fn),
        removeEventListener: (t) => winListeners.delete(t)
    };
    const domById = new Map();
    const mkEl = (id = '') => {
        const listeners = new Map();
        const attrs = new Map();
        const el = {
            id, className: '', innerHTML: '', removed: false, focused: false,
            setAttribute: (k, v) => attrs.set(k, v),
            addEventListener: (t, fn) => listeners.set(t, fn),
            fire: (t, ev) => listeners.get(t)?.(ev),
            focus() { this.focused = true; },
            remove() { this.removed = true; domById.delete(this.id); },
            _children: new Map(),
            querySelector(sel) { return this._children.get(sel) || null; }
        };
        return el;
    };
    let createdHint = null;
    let createdRoot = null;
    global.document = {
        getElementById: id => domById.get(id) || null,
        body: { appendChild: el => { domById.set(el.id, el); } },
        createElement: tag => {
            const el = mkEl();
            if (tag === 'aside') {
                createdHint = el;
                el._children.set('#btn-guide-hint-later', mkEl('later'));
                el._children.set('#btn-guide-hint-start', mkEl('start'));
            } else {
                createdRoot = el;
                el._children.set('#tp-guide-card', mkEl('card'));
            }
            return el;
        }
    };

    // Undefined localStorage -> isGuideDismissed() returns true -> no hint shown
    global.localStorage = undefined;
    guideHint.maybeShowFirstVisitGuideHint();
    assert.equal(createdHint, null);

    // Writable localStorage -> show hint, idempotent second call, refreshGuideUiLanguage, later & start clicks
    const lsMap = new Map();
    global.localStorage = { getItem: k => lsMap.get(k) ?? null, setItem: (k, v) => lsMap.set(k, v) };
    guideHint.maybeShowFirstVisitGuideHint();
    guideHint.maybeShowFirstVisitGuideHint();
    assert.ok(domById.has('tp-guide-hint'));
    guideHint.refreshGuideUiLanguage();
    createdHint.querySelector('#btn-guide-hint-later').fire('click');
    assert.equal(lsMap.get(guideHint.GUIDE_DISMISSED_KEY), '1');

    // openUserGuideLazy: success with mock loader, cached reuse, refreshGuideLanguage, and failure -> fallback dialog
    let openedTab = '';
    let refreshed = 0;
    const mockMod = { openUserGuide: tab => { openedTab = tab; }, refreshGuideLanguage: () => { refreshed++; } };
    global.performance = undefined;
    assert.equal(await guideHint.openUserGuideLazy('tour', async () => mockMod), true);
    assert.equal(openedTab, 'tour');
    assert.equal(await guideHint.openUserGuideLazy('screens'), true);
    assert.equal(openedTab, 'screens');
    guideHint.refreshGuideUiLanguage();
    assert.equal(refreshed, 1);

    // Click start button on recreated hint -> triggers openUserGuideLazy('tour')
    lsMap.clear();
    guideHint.maybeShowFirstVisitGuideHint();
    createdHint.querySelector('#btn-guide-hint-start').fire('click');

    // Failure opens fallback dialog; test Escape & close click & non-close click & no-document guard
    global.fetch = async () => ({ ok: false, status: 404 });
    guideHint.resetGuideLoaderForTests();
    assert.equal(await guideHint.openUserGuideLazy('screens', async () => { throw new Error('chunk 503'); }), false);
    assert.ok(domById.has('tp-guide-root'));
    winListeners.get('keydown')?.({ key: 'Enter' });
    assert.ok(domById.has('tp-guide-root'));
    createdRoot.fire('click', { target: { closest: () => null } });
    assert.ok(domById.has('tp-guide-root'));
    createdRoot.fire('click', { target: { closest: () => ({}) } });
    assert.equal(domById.has('tp-guide-root'), false);
    guideHint.openFallbackGuideDialog();
    winListeners.get('keydown')?.({ key: 'Escape' });
    assert.equal(domById.has('tp-guide-root'), false);
    guideHint.dismissGuideHint(false);
    global.document = undefined;
    guideHint.openFallbackGuideDialog();
    guideHint.maybeShowFirstVisitGuideHint();
});

test('data-transfer and history.store cover all import shapes, tombstones, duplicates, and storage errors', () => {
    const baseTrip = {
        id: 't1', headline: 'Da Nang 3N2D', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-02T00:00:00Z',
        request: { origin: 'Hà Nội', destination: 'Đà Nẵng', departDate: '2026-05-01', returnDate: '2026-05-03', days: 3, adults: 2, children: 0 },
        flights: [{ id: 'f1', bookingUrl: 'https://ok.test/f' }],
        returnFlights: [{ id: 'rf1', bookingUrl: 'javascript:bad' }],
        trains: [{ id: 'tr1', bookingUrl: 'https://dsvn.vn' }],
        returnTrains: [{ id: 'rtr1', bookingUrl: 'bad' }],
        hotels: [{ id: 'h1', bookingUrl: 'https://ok.test', tripComUrl: 'https://trip.com', imageUrls: ['https://img.test/1.jpg', 123, 'https://img.test/1.jpg'], images: ['./assets/a.jpg'] }],
        places: [{ id: 'p1', sourceLink: 'https://osm.org', images: ['https://img.test/p.jpg'], imageUrl: 'bad' }],
        itinerary: [{ day: 1, blocks: [{ place: 'A', sourceLink: 'https://wiki.org', imageUrl: 'https://img.test/b.jpg' }] }, { day: 2 }],
        checklist: ['ID'],
        sources: [{ title: 'S', url: 'https://s.test' }, { title: 'Bad', url: 'ftp://bad' }]
    };
    // Oversize, binary control chars, fenced single trip, wrapped { trip }, invalid root, non-array fields
    assert.equal(dataTransfer.parseImportedTrips('x'.repeat(2_000_001)).errorKey, 'io.errFileTooLarge');
    assert.equal(dataTransfer.parseImportedTrips('\x01\x02\x03\x04\x05abc').errorKey, 'io.errInvalidFileType');
    assert.equal(dataTransfer.parseImportedTrips('```json\n' + JSON.stringify({ trip: baseTrip }) + '\n```').isOk, true);
    assert.equal(dataTransfer.parseImportedTrips(JSON.stringify(baseTrip)).isOk, true);
    assert.equal(dataTransfer.parseImportedTrips(JSON.stringify([{ id: 't2', headline: 'Min', request: { destination: 'Hue' }, itinerary: [] }])).isOk, true);
    assert.equal(dataTransfer.parseImportedTrips('123').errorKey, 'io.errNoTrips');
    assert.equal(dataTransfer.parseImportedTrips(JSON.stringify([null, { id: '' }])).errorKey, 'io.errNoTrips');
    // mergeTrips with tombstones and missing dates
    const tOld = { ...baseTrip, id: 't1', updatedAt: '', createdAt: '' };
    const tNew = { ...baseTrip, id: 't1', updatedAt: '2026-06-01T00:00:00Z' };
    assert.equal(dataTransfer.mergeTrips([tOld], [tNew], { t1: '2026-07-01T00:00:00Z' }).length, 0);
    assert.equal(dataTransfer.mergeTrips([tNew], [tOld], { t1: '2025-01-01T00:00:00Z' }).length, 1);

    // history.store: null storage, bad JSON, array tombstones, expired tombstones, mergeDeletedTombstones, saveAllTrips, throwing storage, duplicates
    global.localStorage = undefined;
    assert.deepEqual(historyStore.loadDeletedTombstones(), {});
    assert.deepEqual(historyStore.loadSavedTrips(), []);
    const map = new Map();
    const fakeLs = { getItem: k => map.get(k) ?? null, setItem: (k, v) => map.set(k, v) };
    const badLs = { getItem: () => { throw new Error('e'); }, setItem: () => { throw new Error('e'); } };
    map.set('tp_deleted_trips_v1', '[1,2]');
    assert.deepEqual(historyStore.loadDeletedTombstones(fakeLs), {});
    map.set('tp_deleted_trips_v1', JSON.stringify({ old: '2020-01-01T00:00:00Z', fresh: new Date().toISOString(), bad: 123 }));
    assert.ok(historyStore.loadDeletedTombstones(fakeLs).fresh);
    assert.equal(historyStore.loadDeletedTombstones(fakeLs).old, undefined);
    assert.deepEqual(historyStore.loadDeletedTombstones(badLs), {});
    const nowIso = new Date().toISOString();
    const mergedT = historyStore.mergeDeletedTombstones({ a: '2025-01-01T00:00:00Z' }, { a: nowIso, b: '' }, fakeLs);
    assert.equal(mergedT.a, nowIso);
    historyStore.saveDeletedTombstones({ a: nowIso }, badLs);
    historyStore.saveDeletedTombstones(null, null);

    map.set('tp_saved_trips_v1', '{}');
    assert.deepEqual(historyStore.loadSavedTrips(fakeLs), []);
    assert.deepEqual(historyStore.loadSavedTrips(badLs), []);
    assert.equal(historyStore.saveAllTrips([baseTrip], fakeLs).length, 1);
    assert.equal(historyStore.saveAllTrips([baseTrip], badLs).length, 1);
    assert.equal(historyStore.saveAllTrips([baseTrip], null).length, 1);
    // Resaving a previously deleted trip clears its tombstone
    historyStore.deleteTripPlan('t1', fakeLs);
    assert.equal(historyStore.saveTripPlan(baseTrip, fakeLs).length, 1);
    historyStore.saveTripPlan(baseTrip, badLs);
    historyStore.deleteTripPlan('t1', badLs);
    historyStore.deleteTripPlan('t1', null);
    assert.equal(historyStore.findDuplicateTrip({ ...baseTrip, id: 't9', request: { ...baseTrip.request, destination: '' } }, [baseTrip]), null);
    assert.ok(historyStore.findDuplicateTrip({ ...baseTrip, id: 't9', request: { ...baseTrip.request, returnDate: '' } }, [baseTrip]));
    assert.equal(historyStore.filterSavedTrips([baseTrip], '').length, 1);
});
