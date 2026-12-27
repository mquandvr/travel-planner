const { describe, it, before, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const load = rel => loadTsModule(path.join(ROOT, rel));

let cloudCfg, progLoader, nbHydrate, trainSecRend, appSelect, keepAlive, imgSync, imgProviders, recMerge, setLanguage;
let nbTrans, budgetDetail, routeHelper;

const origFetch = globalThis.fetch;
const origDoc = globalThis.document;
const origWin = globalThis.window;
const origCss = globalThis.CSS;
const origLs = globalThis.localStorage;
const origIdb = globalThis.indexedDB;

before(async () => {
    cloudCfg = await load('src/services/cloud-db-config.helper.ts');
    progLoader = await load('src/common/ui/image-progressive-loader.ts');
    nbHydrate = await load('src/features/notebook-bridge/infrastructure/notebook-hydration.service.ts');
    trainSecRend = await load('src/features/transport/ui/train-section.renderer.ts');
    appSelect = await load('src/components/app-select.ts');
    keepAlive = await load('src/features/itinerary/ui/controllers/keep-alive.helper.ts');
    imgSync = await load('src/features/itinerary/ui/controllers/place-image-sync.controller.ts');
    imgProviders = await load('src/services/place-image-providers.helper.ts');
    recMerge = await load('src/services/place-reconcile.merge.helper.ts');
    nbTrans = await load('src/features/notebook-bridge/domain/notebook-transport.sanitizer.ts');
    budgetDetail = await load('src/features/itinerary/domain/budget-detail.helper.ts');
    routeHelper = await load('src/features/itinerary/domain/route.helper.ts');
    ({ setLanguage } = await load('src/core/i18n/index.ts'));
});

afterEach(() => {
    globalThis.fetch = origFetch;
    globalThis.document = origDoc;
    globalThis.window = origWin;
    globalThis.CSS = origCss;
    globalThis.localStorage = origLs;
    globalThis.indexedDB = origIdb;
    setLanguage('vi');
});

describe('Batch 9a: final branch sweep (part 1)', () => {
    it('covers cloud-db-config arrays, image-progressive-loader, app-select & keep-alive false branches', () => {
        // cloud-db-config L96-100: truthy arrays
        const trips = cloudCfg.extractTripsList([{
            id: 't1', headline: 'H', request: { destination: 'DN' }, itinerary: [],
            flights: [], hotels: [], places: [], checklist: [], sources: []
        }]);
        assert.equal(trips.length, 1);

        // image-progressive-loader L52/73/75/76
        const mkImg = (attrs = {}, opts = {}) => {
            const a = { ...attrs }; const ls = {}; const cls = new Set(); let srcReads = 0;
            return {
                complete: false, naturalWidth: 0, src: a.src || '',
                dataset: { ...(a['data-orig-src'] ? { origSrc: a['data-orig-src'] } : {}) },
                getAttribute: k => {
                    if (k === 'src' && opts.nullOnSecondSrc) { srcReads++; return srcReads > 1 ? null : (a.src ?? null); }
                    return a[k] ?? null;
                },
                hasAttribute: k => k in a, setAttribute: (k, v) => { a[k] = String(v); }, removeAttribute: k => { delete a[k]; },
                closest: () => null,
                addEventListener(e, fn) { (ls[e] = ls[e] || []).push(fn); },
                fire(e) { (ls[e] || []).forEach(fn => fn()); },
                classList: { add: c => cls.add(c), remove: c => cls.delete(c), contains: c => cls.has(c), toggle: (c, f) => f ? cls.add(c) : cls.delete(c) }
            };
        };
        // L52: error fired after src removed
        const errImg = mkImg({ src: '/assets/temp-err.jpg' });
        progLoader.enhanceImageElement(errImg);
        errImg.removeAttribute('src');
        errImg.fire('error');
        assert.equal(errImg.dataset.progFailed, '1');
        // L75 & L76: non-HTTP relative URLs pre-marked as failed
        progLoader.markFailedImageUrl('/assets/fail-raw.jpg');
        progLoader.markFailedImageUrl('/assets/fail-orig.jpg');
        const failRaw = mkImg({ src: '/assets/fail-raw.jpg' });
        const failOrig = mkImg({ src: '/assets/ok-rel.jpg', 'data-orig-src': '/assets/fail-orig.jpg' });
        progLoader.enhanceImageElement(failRaw);
        progLoader.enhanceImageElement(failOrig);
        assert.equal(failRaw.dataset.progFailed, '1');
        assert.equal(failOrig.dataset.progFailed, '1');
        // L73: null src inside markImageLoading (fire error immediately so timer clears)
        const nullSecond = mkImg({ src: '/assets/null-second.jpg' }, { nullOnSecondSrc: true });
        progLoader.enhanceImageElement(nullSecond);
        nullSecond.fire('error');

        // app-select L6 (wrap === except) & L135/136 (linkedLabel textContent, empty, null)
        const mkDom = tag => {
            const ls = {}; const cls = new Set(); const a = {}; const kids = [];
            return {
                tagName: tag.toUpperCase(), id: '', className: '', hidden: false, textContent: '', innerHTML: '', style: {}, dataset: {},
                children: kids, options: [], selectedIndex: 0, value: '', disabled: false,
                classList: { add: (...c) => c.forEach(x => cls.add(x)), remove: (...c) => c.forEach(x => cls.delete(x)), toggle: (c, f) => f ? cls.add(c) : cls.delete(c), contains: c => cls.has(c) },
                setAttribute: (k, v) => { a[k] = String(v); }, getAttribute: k => a[k] ?? null, removeAttribute: k => { delete a[k]; },
                append: (...n) => kids.push(...n), appendChild: n => (kids.push(n), n), after() {}, closest: () => null,
                getBoundingClientRect: () => ({ top: 10, bottom: 40, left: 10, right: 110, width: 100, height: 30 }),
                querySelector: sel => sel.includes('trigger') ? kids.find(k => k.className.includes('trigger')) || null : kids[0] || null,
                querySelectorAll: () => [],
                addEventListener(e, fn) { (ls[e] = ls[e] || []).push(fn); }, fire(e, ev = {}) { (ls[e] || []).forEach(fn => fn(ev)); }, focus() {}
            };
        };
        const createdWraps = [];
        const labelMap = {
            s1: { querySelector: () => ({ textContent: '' }), textContent: 'Fallback Label' },
            s2: { querySelector: () => null, textContent: '' },
            s3: null
        };
        const mkSel = (id, v, txt) => Object.assign(mkDom('select'), { id, options: [{ value: v, textContent: txt, disabled: false }], value: v, parentNode: { insertBefore() {} } });
        const sel1 = mkSel('s1', 'a', 'A');
        const sel2 = mkSel('s2', 'b', 'B');
        const sel3 = mkSel('s3', 'c', 'C');
        globalThis.CSS = { escape: s => s };
        globalThis.window = { innerWidth: 1280, innerHeight: 800, addEventListener() {}, removeEventListener() {} };
        globalThis.document = {
            createElement: tag => { const el = mkDom(tag); if (tag === 'div') createdWraps.push(el); return el; },
            addEventListener() {},
            querySelector: s => {
                const m = /label\[for="([^"]+)"\]/.exec(s);
                return m ? labelMap[m[1]] : null;
            },
            querySelectorAll: s => s.includes('.tp-cselect') ? createdWraps.filter(w => w.className === 'tp-cselect-wrap') : []
        };
        appSelect.enhanceCustomSelects({ querySelectorAll: () => [sel1, sel2, sel3] });
        const wrapEl = createdWraps.find(w => w.className === 'tp-cselect-wrap');
        const trig1 = wrapEl.children.find(k => k.tagName === 'BUTTON');
        trig1.fire('click', { preventDefault() {}, stopPropagation() {} });
        assert.equal(wrapEl.classList.contains('is-open'), true);

        // keep-alive L169/206/208 false branches
        const mkEl = () => ({ attrs: {}, hidden: false, classList: { toggle() {} }, getAttribute(k) { return this.attrs[k] ?? null; }, setAttribute(k, v) { this.attrs[k] = String(v); } });
        const els = { 'trip-header-bar': mkEl(), 'trip-plan-tabs': mkEl(), 'selection-summary-strip': mkEl(), '.tp-hero-card.is-compact': mkEl(), '.tp-workspace-layout': mkEl(), '.tp-result-shell': mkEl() };
        keepAlive.syncShellChrome({
            _plan: { id: 'p1', request: { origin: 'HN', destination: 'DN', departDate: '2026-06-01', returnDate: '2026-06-03', days: 3, adults: 2, children: 0 }, flights: [], hotels: [], itinerary: [], budget: { totalVnd: 0, perPersonVnd: 0, items: [] } },
            _activeTab: 'map', _isEditingTripBar: false, _priceMode: 'group', _isBudgetRailCollapsed: false, _isBudgetDialogOpen: false, _viewMode: 'workspace',
            getPlaces: () => [],
            querySelector: s => els[s] || null
        }, 'map');
        assert.equal(els['trip-header-bar'].attrs.editing, 'false');
        assert.equal(els['selection-summary-strip'].attrs['food-ready'], 'false');
        assert.equal(els['selection-summary-strip'].attrs['play-ready'], 'false');
    });

    it('covers notebook-hydration, train-section, place-image-sync, place-image-providers & place-reconcile.merge', async () => {
        // notebook-hydration L114 (abort before 5th item starts), L127 (signatureItems.en undefined), L130 (abort during image), L174 (store failure)
        const basePlan = { id: 'p1', request: { origin: 'HN', destination: 'DN', departDate: '2026-06-01', returnDate: '2026-06-03', days: 3, adults: 2, children: 0 }, flights: [], hotels: [], places: [], itinerary: [] };
        const mkFood = i => ({
            id: `f${i}`, category: 'food', name: { vi: `Food ${i}`, en: `Food ${i}` }, area: { vi: 'A', en: 'A' }, address: { vi: 'B', en: 'B' },
            description: { vi: '', en: '' }, signatureItems: { vi: ['Phở'] }, priceVnd: 50000, openingHours: '08:00-20:00', durationMin: 60, recommendedPeriod: 'lunch',
            hasValidCoords: false, hasValidImage: false
        });
        const ac1 = new AbortController();
        let geoN = 0;
        await nbHydrate.hydrateNotebookImport(
            basePlan,
            { flights: [], returnFlights: [], trains: [], returnTrains: [], sources: [], hotels: [], foods: [1, 2, 3, 4, 5].map(mkFood), activities: [] },
            { mode: 'fill_missing', lang: 'vi', signal: ac1.signal },
            { fallbackCenter: { lat: 16.05, lng: 108.22 }, geocodeFn: async () => { geoN++; if (geoN === 1) ac1.abort(); return { lat: 16.06, lng: 108.22 }; } }
        );
        // L130: abort during resolveHotelImageFn (single-item, zero worker race) & L127 signatureItems.en undefined
        const ac2 = new AbortController();
        globalThis.fetch = async () => ({ ok: true, json: async () => ({ search: [], query: {} }) });
        await nbHydrate.hydrateNotebookImport(
            basePlan,
            {
                flights: [], returnFlights: [], trains: [], returnTrains: [], sources: [],
                hotels: [{ id: 'h1', name: { vi: 'KS', en: 'H' }, area: { vi: 'A', en: 'A' }, address: { vi: 'B', en: 'B' }, description: { vi: 'D', en: 'D' }, amenities: { vi: [], en: [] }, stars: '4★', rating: 8.5, estimatedNightlyVnd: 1000000, hasValidCoords: true, hasValidImage: false, lat: 16, lng: 108 }],
                foods: [], activities: []
            },
            { mode: 'fill_missing', lang: 'vi', signal: ac2.signal },
            { fallbackCenter: { lat: 16.05, lng: 108.22 }, resolveHotelImageFn: async () => { ac2.abort(); return ['https://img.test/h.jpg']; } }
        );
        await nbHydrate.hydrateNotebookImport(
            basePlan,
            { flights: [], returnFlights: [], trains: [], returnTrains: [], sources: [], hotels: [], foods: [{ ...mkFood(9), hasValidCoords: true, lat: 16, lng: 108 }], activities: [] },
            { mode: 'fill_missing', lang: 'vi' },
            { fallbackCenter: { lat: 16.05, lng: 108.22 } }
        );
        // L174: force store failure (persistResults rejected)
        globalThis.indexedDB = undefined;
        globalThis.localStorage = { getItem: () => null, setItem() { throw new Error('quota'); }, removeItem() {} };
        const failStore = await nbHydrate.hydrateNotebookImport(
            basePlan,
            {
                flights: [], returnFlights: [], trains: [], returnTrains: [], sources: [],
                hotels: [{ id: 'h2', name: { vi: 'KS', en: 'H' }, area: { vi: 'A', en: 'A' }, address: { vi: 'B', en: 'B' }, description: { vi: 'D', en: 'D' }, amenities: { vi: [], en: [] }, stars: '4★', rating: 8.5, estimatedNightlyVnd: 1000000, hasValidCoords: true, hasValidImage: true, lat: 16, lng: 108, imageUrl: 'https://a.test/1.jpg', images: ['https://a.test/1.jpg'] }],
                foods: [], activities: []
            },
            { mode: 'merge', lang: 'vi' },
            { fallbackCenter: { lat: 16.05, lng: 108.22 } }
        );
        assert.ok(Array.isArray(failStore.summary.storeFailures));
        globalThis.localStorage = origLs;
        globalThis.indexedDB = origIdb;

        // train-section.renderer L94-98: unknown origin/dest cities (no rail station in catalog) for outbound & return in vi & en
        const trPlan = {
            id: 'tp1', request: { origin: 'UnknownA', destination: 'UnknownB', departDate: '2026-06-01', returnDate: '2026-06-03', days: 3, adults: 2, children: 0 },
            trains: [{ id: 't1', mode: 'train', airline: 'VNR', trainCode: 'SE1', departureTime: '08:00', arrivalTime: '14:00', duration: '6h', stops: 'Direct', cabin: 'soft_seat', estimatedPriceVnd: 500000 }],
            returnTrains: [{ id: 't2', mode: 'train', airline: 'VNR', trainCode: 'SE2', departureTime: '09:00', arrivalTime: '15:00', duration: '6h', stops: 'Direct', cabin: 'soft_seat', estimatedPriceVnd: 500000 }]
        };
        for (const lang of ['vi', 'en']) {
            setLanguage(lang);
            for (const activeLeg of ['outbound', 'return']) {
                const h = trainSecRend.renderTrainsPanel({
                    plan: trPlan, trains: activeLeg === 'return' ? trPlan.returnTrains : trPlan.trains,
                    state: { sort: 'best', trainType: 'all', seatClass: 'all', timeWindow: 'all' },
                    activeLeg, hasReturnLeg: true, expandedId: null, focusedTrainId: null, isLoading: false, priceMode: 'group'
                });
                assert.match(h, /UnknownA|UnknownB/);
            }
        }
        setLanguage('vi');

        // place-image-sync L44 (itinerary day without blocks), L97 & L114 (5 places + 5 hotels, planId changes on 1st fetch)
        const manyPlaces = [1, 2, 3, 4, 5].map(i => ({ id: `pl${i}`, name: `Place ${i}`, category: 'play', lat: 16.05, lng: 108.22 }));
        const manyHotels = [1, 2, 3, 4, 5].map(i => ({ id: `ht${i}`, name: `Hotel ${i}`, lat: 16.05, lng: 108.22 }));
        const vSync = { _plan: { id: 'ps1', request: { destination: 'DN' }, hotels: manyHotels, itinerary: [{ day: 1 }] }, getPlaces: () => manyPlaces, applyPlanUpdate() {} };
        globalThis.fetch = async () => { vSync._plan = { id: 'ps2', request: { destination: 'HN' } }; return { ok: true, json: async () => ({ search: [], query: {} }) }; };
        await imgSync.enrichMissingPlanImages(vSync);
        const vApply = {
            _plan: { id: 'ps3', request: { destination: 'Đà Nẵng' }, places: [{ id: 'plx', name: 'Dragon Bridge', category: 'play', lat: 16.06, lng: 108.22 }], hotels: [], itinerary: [{ day: 1 }] },
            getPlaces() { return this._plan.places; }, persistPlan(n) { this._plan = n; }, recomputeRoutes() {}, renderView() {}
        };
        globalThis.fetch = async () => ({
            ok: true,
            json: async () => ({
                query: {
                    pages: {
                        '1': {
                            title: 'Dragon Bridge Da Nang',
                            thumbnail: { source: 'https://upload.wikimedia.org/Dragon_Bridge_Da_Nang.jpg' },
                            imageinfo: [{ thumburl: 'https://upload.wikimedia.org/Dragon_Bridge_Da_Nang.jpg' }]
                        }
                    }
                }
            })
        });
        await imgSync.enrichMissingPlanImages(vApply);
        assert.deepEqual(vApply._plan.itinerary[0].blocks, []);

        // place-image-providers L50 (empty thumburl & url), L81 (duplicate url in seen), L166 (multi-word alias match without single-word match)
        const dupRes = await imgProviders.searchWikimediaCommons('Dragon Bridge', async () => ({
            ok: true, json: async () => ({
                query: {
                    pages: {
                        '1': { title: 'File:Dragon_Bridge_Da_Nang.jpg', imageinfo: [{}] },
                        '2': { title: 'File:Dragon_Bridge_Da_Nang.jpg', imageinfo: [{ thumburl: 'https://upload.wikimedia.org/Dragon_Bridge_Da_Nang.jpg' }] },
                        '3': { title: 'File:Dragon_Bridge_Da_Nang.jpg', imageinfo: [{ thumburl: 'https://upload.wikimedia.org/Dragon_Bridge_Da_Nang.jpg' }] }
                    }
                }
            })
        }), undefined, 4, { name: 'Cầu Rồng', category: 'play' });
        assert.equal(dupRes.length, 1);
        const wdMulti = await imgProviders.searchWikidataEntityImages('Dragon Bridge', { name: 'Cầu Rồng', category: 'play' }, async u => {
            if (String(u).includes('wbsearchentities')) return { ok: true, json: async () => ({ search: [{ id: 'Q555', label: 'Dragon Bridge', description: 'steel landmark' }] }) };
            return { ok: true, json: async () => ({ claims: {}, query: {} }) };
        });
        assert.deepEqual(wdMulti, []);

        // place-reconcile.merge L29 (!c), L31 (!cur), L36 (cur===dest && c.length > cur.length)
        const rBase = { id: 'h1', name: { vi: 'H', en: 'H' }, area: { vi: 'TT', en: 'TT' }, address: { vi: 'Đà Nẵng', en: 'Đà Nẵng' }, lat: 16, lng: 108, stars: '4★', rating: 8.5 };
        assert.equal(recMerge.mergeHotelRecord(rBase, { name: 'H', address: '', lat: 16, lng: 108 }, 'Đà Nẵng', 'dn', '2026-06-01T00:00:00Z', 0).address.vi, 'Đà Nẵng');
        assert.equal(recMerge.mergeHotelRecord({ ...rBase, address: { vi: '', en: '' } }, { name: 'H', address: '123 Le Loi', lat: 16, lng: 108 }, 'Đà Nẵng', 'dn', '2026-06-01T00:00:00Z', 0).address.vi, '123 Le Loi');
        assert.equal(recMerge.mergeHotelRecord(rBase, { name: 'H', address: 'Sơn Trà, Đà Nẵng', lat: 16, lng: 108 }, 'Đà Nẵng', 'dn', '2026-06-01T00:00:00Z', 0).address.vi, 'Sơn Trà, Đà Nẵng');

        // Deterministic checks for notebook-transport L40 (lng-only), budget-detail L137 (selected w/ days:[] & day:0) & route.helper L62 (bike vi/en/intl)
        const trLngOnly = nbTrans.sanitizeTransportRecord({ trainCode: 'SE7', departureStation: '', departureStationLng: 108.22 }, 0, 'outbound', 'train');
        assert.equal(trLngOnly.departureStationLng, 108.22);
        const bd = budgetDetail.buildDetailedBudgetBreakdown({
            id: 'p1', request: { origin: 'HN', destination: 'DN', departDate: '2026-06-01', returnDate: '2026-06-02', days: 2, adults: 2, children: 0 },
            flights: [], hotels: [], places: [{ id: 'f1', name: 'Pho', category: 'food', selected: true, days: [], day: 0, priceVnd: 50000 }], itinerary: []
        });
        assert.ok(bd.totalVnd >= 100000);
        const bikeLeg = { mode: 'bike', distanceKm: 2, durationMin: 8, estimatedCostVnd: 20000 };
        assert.match(routeHelper.formatTransportLeg(bikeLeg, 'en', false), /GrabBike \/ Scooter/);
        assert.match(routeHelper.formatTransportLeg(bikeLeg, 'vi', false), /GrabBike \/ Xe máy/);
        assert.match(routeHelper.formatTransportLeg(bikeLeg, 'en', true), /Metro \/ Taxi \/ DiDi/);
    });
});
