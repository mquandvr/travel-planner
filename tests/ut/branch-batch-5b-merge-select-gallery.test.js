const { describe, it, before, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const load = rel => loadTsModule(path.join(ROOT, rel));

let tripMerge;
let appSelect;
let mediaGallery;
let imgProg;
let setLanguage;

const origDoc = globalThis.document;
const origWin = globalThis.window;
const origCss = globalThis.CSS;

before(async () => {
    tripMerge = await load('src/features/itinerary/ui/controllers/trip-merge.controller.ts');
    appSelect = await load('src/components/app-select.ts');
    mediaGallery = await load('src/common/ui/trip-media-gallery.ts');
    imgProg = await load('src/common/ui/image-progressive-loader.ts');
    ({ setLanguage } = await load('src/core/i18n/index.ts'));
});

afterEach(() => {
    globalThis.document = origDoc;
    globalThis.window = origWin;
    globalThis.CSS = origCss;
    setLanguage('vi');
});

describe('trip-merge.controller.ts remaining branches', () => {
    it('covers flight sums, zero days/adults, undefined returnFlights/trains/budget.items, airport days & invalid startMs', () => {
        const ctx = { _routes: [] };
        const p = tripMerge.TripMergeMethods.prototype.recalcFlightHotelBudget.call(ctx, {
            request: { days: 0, adults: 0, children: 0, hotelRooms: 1 },
            flights: [{ id: 'f1', airline: 'VN', flightNumber: 'VN1', estimatedPriceVnd: 0, selected: true }],
            returnFlights: [{ id: 'rf1', airline: 'VN', flightNumber: 'VN2', estimatedPriceVnd: 0, selected: true }],
            hotels: [],
            places: [{ id: 'p1', name: 'P', category: 'food', selected: true, priceVnd: 0 }],
            budget: { currency: 'VND', totalVnd: 0, perPersonVnd: 0, items: [] }
        });
        assert.equal(p.budget.totalVnd, 0);
        assert.match(tripMerge.TripMergeMethods.prototype.buildTripSummary.call(ctx, { origin: 'A', destination: 'B', departDate: '2026-06-01', returnDate: '2026-06-02', days: 2, adults: 0, children: 0 }), /1/);

        // mergeInlineInputsIntoPlan: guest change with undefined arrays, invalid departDate -> NaN startMs, airport days array match
        const base = {
            id: 'tm1',
            request: { origin: 'Hà Nội', destination: 'Đà Nẵng', departDate: 'bad-date', returnDate: 'bad-date', days: 0, adults: 0, children: 0, hotelRooms: 0 },
            flights: [{ id: 'f1', estimatedPriceVnd: 1_000_000 }],
            returnFlights: undefined, trains: undefined, returnTrains: undefined,
            hotels: [{ id: 'h1', estimatedNightlyVnd: 1_000_000, totalEstimatedVnd: 1_000_000 }],
            places: [
                { id: 'ap-a', name: 'AP', category: 'airport', day: 1, days: [1], selected: true },
                { id: 'pl-u', name: 'U', category: 'play', day: 0, selected: false },
                { id: 'pl-s', name: 'S', category: 'play', day: 2, days: [2], selected: true }
            ],
            itinerary: [{ day: 1, date: 'bad-date', title: 'D1', blocks: [] }],
            budget: { currency: 'VND', totalVnd: 0, perPersonVnd: 0, items: undefined }
        };
        const mCtx = {
            _routes: [],
            querySelector(sel) {
                if (sel === '#tp-inline-origin') return { value: '' };
                if (sel === '#tp-inline-dest') return { value: 'Đà Nẵng' };
                if (sel === '#tp-inline-adults') return { value: '3' };
                if (sel === '#tp-inline-children') return { value: '1' };
                return null;
            },
            getPlaces: () => base.places,
            buildTripHeadline: tripMerge.TripMergeMethods.prototype.buildTripHeadline,
            buildTripSummary: tripMerge.TripMergeMethods.prototype.buildTripSummary,
            recalcFlightHotelBudget: tripMerge.TripMergeMethods.prototype.recalcFlightHotelBudget
        };
        const merged = tripMerge.TripMergeMethods.prototype.mergeInlineInputsIntoPlan.call(mCtx, base);
        assert.equal(merged.request.adults, 3);
        assert.equal(merged.returnFlights.length, 0);
        assert.equal(merged.trains.length, 0);
        assert.equal(merged.returnTrains.length, 0);
    });
});

describe('app-select.ts, trip-media-gallery.ts & image-progressive-loader.ts remaining branches', () => {
    it('covers app-select empty textContent, label fallback, keyboard open/select & closeAllSelects except', () => {
        const created = [];
        const makeEl = tag => {
            const ls = {};
            const attrs = {};
            const el = {
                tagName: tag.toUpperCase(),
                className: '',
                innerHTML: '',
                textContent: '',
                dataset: {},
                style: {},
                getBoundingClientRect: () => ({ left: 10, right: 110, top: 10, bottom: 40, width: 100, height: 30 }),
                hidden: false,
                type: '',
                disabled: false,
                classList: {
                    _s: new Set(),
                    add(c) { this._s.add(c); },
                    remove(c) { this._s.delete(c); },
                    toggle(c, f) { if (f === undefined) { if (this._s.has(c)) this._s.delete(c); else this._s.add(c); } else if (f) this._s.add(c); else this._s.delete(c); },
                    contains(c) { return this._s.has(c); }
                },
                setAttribute(k, v) { attrs[k] = String(v); },
                getAttribute(k) { return attrs[k] ?? null; },
                addEventListener(ev, fn) { (ls[ev] = ls[ev] || []).push(fn); },
                fire(ev, e = {}) { (ls[ev] || []).forEach(fn => fn(e)); },
                focus() {},
                appendChild(c) { (this.children = this.children || []).push(c); return c; },
                append(...c) { (this.children = this.children || []).push(...c); },
                after() {},
                querySelector(sel) {
                    if (sel === '.tp-cselect-btn') return this._btn || null;
                    if (sel === '.tp-cselect-menu') return this._menu || null;
                    if (sel === '.tp-cselect-opt.is-selected') return null;
                    if (sel === '.tp-cselect-opt') return this._firstOpt || null;
                    return null;
                },
                querySelectorAll: () => [],
                closest: () => null,
                parentNode: { insertBefore() {} }
            };
            created.push(el);
            return el;
        };
        const labelEl = { querySelector: () => null, textContent: '  Sort By  ' };
        globalThis.CSS = { escape: s => s };
        globalThis.document = {
            createElement: makeEl,
            querySelector: sel => sel.includes('label[for=') ? labelEl : null,
            querySelectorAll: sel => sel === '.tp-cselect.is-open' ? created.filter(e => e.classList.contains('is-open')) : [],
            addEventListener() {}
        };
        const sel = {
            id: 'sort-1',
            value: 'v1',
            disabled: false,
            dataset: {},
            options: [{ value: 'v1', textContent: '' }, { value: 'v2', textContent: 'Two' }],
            selectedIndex: 0,
            classList: { add() {}, contains: () => false },
            setAttribute() {},
            getAttribute: () => null,
            addEventListener() {},
            dispatchEvent() {},
            after() {},
            parentNode: { insertBefore() {} }
        };
        appSelect.enhanceCustomSelects({ querySelectorAll: () => [sel] });
        const wrap = created[0];
        const btn = created.find(e => e.className.includes('tp-cselect-trigger'));
        const menu = created.find(e => e.className.includes('tp-cselect-menu'));
        wrap._btn = btn; wrap._menu = menu;
        const optBtn = { dataset: {}, closest: s => s === '.tp-cselect-opt' ? optBtn : null, focus() {} };
        menu._firstOpt = optBtn;
        wrap.classList.add('is-open');
        btn.fire('keydown', { key: 'Enter', preventDefault() {} });
        btn.fire('keydown', { key: ' ', preventDefault() {} });
        menu.fire('click', { target: optBtn });
        assert.equal(sel.value, '');
    });

    it('covers trip-media-gallery & image-progressive-loader remaining branches', () => {
        // trip-media-gallery: no-photo-label empty, active-index empty, missing mainImg, fallback state skip, empty thumbIdx, no signal listeners
        const g = Object.create(mediaGallery.TripMediaGalleryElement.prototype);
        g._slides = [
            { rawUrl: 'https://img.test/1.jpg', optimizedUrl: 'https://img.test/1.jpg', status: 'loading', timer: null },
            { rawUrl: 'https://img.test/2.jpg', optimizedUrl: 'https://img.test/2.jpg', status: 'loaded', timer: null }
        ];
        g._activeIdx = 0;
        g._state = 'loading';
        g._boundSlidesAbort = null;
        g.getAttribute = () => null;
        g.setAttribute = () => {};
        g.querySelector = () => null;
        g.querySelectorAll = () => [];
        g.attributeChangedCallback('no-photo-label', 'old', null);
        g.handleSlideFailure(0, false);
        assert.equal(g._activeIdx, 1);
        g._state = 'fallback';
        g.handleSlideLoad(1, { naturalWidth: 200, naturalHeight: 200, getAttribute: () => 'https://img.test/2.jpg' });

        // image-progressive-loader: empty src, FAILED_IMAGE_URLS hit on origSrc & rawSrc, shouldSkipProgressiveImage true
        const failedUrl = 'https://broken.example/img.jpg';
        const mkImg = (attrs = {}) => {
            const ls = {};
            const cls = new Set();
            return {
                tagName: 'IMG',
                dataset: {},
                complete: false,
                naturalWidth: 0,
                classList: { _s: cls, add(...c) { c.forEach(x => cls.add(x)); }, remove(...c) { c.forEach(x => cls.delete(x)); }, contains: c => cls.has(c) },
                getAttribute: k => attrs[k] ?? null,
                hasAttribute: k => k in attrs,
                setAttribute(k, v) { attrs[k] = v; },
                removeAttribute(k) { delete attrs[k]; },
                addEventListener(ev, fn) { (ls[ev] = ls[ev] || []).push(fn); },
                fire(ev) { (ls[ev] || []).forEach(fn => fn()); },
                closest: () => null
            };
        };
        const imgFail = mkImg({ src: failedUrl });
        imgProg.enhanceImageElement(imgFail);
        imgFail.fire('error');
        // Second image with same failedUrl in rawSrc and another in origSrc
        const imgRawFail = mkImg({ src: failedUrl });
        imgProg.enhanceImageElement(imgRawFail);
        assert.ok(imgRawFail.dataset.tpImgState === 'failed' || imgRawFail.classList._s.size > 0);
        const imgOrigFail = mkImg({ src: '' });
        imgOrigFail.dataset.origSrc = failedUrl;
        imgProg.enhanceImageElement(imgOrigFail);
        assert.ok(imgOrigFail.dataset.tpImgState === 'failed' || imgOrigFail.classList._s.size > 0);
        // Skipped image (tp-map-tile)
        const imgSkip = mkImg({ src: 'https://ok.test/a.jpg' });
        imgSkip.classList.add('tp-map-tile');
        imgProg.enhanceImageElement(imgSkip);
        assert.equal(imgSkip.classList.contains('tp-prog-img'), false);
    });
});
