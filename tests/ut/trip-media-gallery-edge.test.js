'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const origDoc = global.document;
const origLs = global.localStorage;
const origMutObs = global.MutationObserver;
const origAbortController = global.AbortController;
const origCustomEvent = global.CustomEvent;
const origSetTimeout = global.setTimeout;
const origClearTimeout = global.clearTimeout;

let i18nMod;
let progLoader;
let mediaGallery;

test.before(async () => {
    // Exercise localStorage 'en' branch in core/i18n/index.ts detectInitialLang()
    global.localStorage = { getItem: k => (k === 'tp_lang_v1' ? 'en' : null), setItem() {} };
    i18nMod = await loadTsModule(path.join(ROOT, 'src/core/i18n/index.ts'));
    progLoader = await loadTsModule(path.join(ROOT, 'src/common/ui/image-progressive-loader.ts'));
    mediaGallery = await loadTsModule(path.join(ROOT, 'src/common/ui/trip-media-gallery.ts'));
});

test.afterEach(() => {
    progLoader.setImageQualityMode('balanced');
    progLoader.setImageLoadTimeoutMs(5000);
    progLoader.resetProgressiveImageCache();
    global.document = origDoc;
    global.localStorage = origLs;
    global.MutationObserver = origMutObs;
    global.AbortController = origAbortController;
    global.CustomEvent = origCustomEvent;
    global.setTimeout = origSetTimeout;
    global.clearTimeout = origClearTimeout;
    i18nMod.setLanguage('vi');
});

function mkClassList(init = []) {
    const s = new Set(init);
    return {
        add: (...c) => c.forEach(x => s.add(x)),
        remove: (...c) => c.forEach(x => s.delete(x)),
        contains: c => s.has(c),
        toggle: (c, f) => (f ? s.add(c) : s.delete(c))
    };
}

function mkImg(opts = {}) {
    const attrs = new Map(Object.entries(opts.attrs || {}));
    const listeners = new Map();
    const img = {
        dataset: { ...(opts.dataset || {}) },
        classList: mkClassList(opts.classes || []),
        complete: Boolean(opts.complete),
        naturalWidth: opts.naturalWidth ?? 0,
        getAttribute: k => (attrs.has(k) ? attrs.get(k) : null),
        setAttribute: (k, v) => attrs.set(k, String(v)),
        addEventListener: (t, fn, opts) => {
            const arr = listeners.get(t) || [];
            arr.push(fn);
            listeners.set(t, arr);
            opts?.signal?.addEventListener('abort', () => {
                const cur = listeners.get(t) || [];
                listeners.set(t, cur.filter(x => x !== fn));
            });
        },
        fire: t => (listeners.get(t) || []).forEach(fn => fn())
    };
    Object.defineProperty(img, 'src', {
        get: () => attrs.get('src') || '',
        set: v => attrs.set('src', String(v))
    });
    return img;
}

test('initProgressiveImageLoader handles missing MutationObserver and i18n detects localStorage en', () => {
    assert.equal(i18nMod.currentLang(), 'en');
    global.MutationObserver = undefined;
    global.document = { querySelectorAll: () => [] };
    progLoader.initProgressiveImageLoader();
    assert.equal(progLoader.getImageQualityMode(), 'balanced');
});

test('TripMediaGalleryElement covers all slide load, error, timeout, navigation, and fallback branches', () => {
    const timers = [];
    global.setTimeout = fn => { timers.push(fn); return timers.length; };
    global.clearTimeout = () => {};
    global.CustomEvent = class { constructor(type, init) { this.type = type; this.detail = init?.detail; } };

    const mainImg = mkImg({ complete: true, naturalWidth: 0, attrs: { src: 'https://site.test/u1.jpg' } });
    const thumb0Img = mkImg({ complete: true, naturalWidth: 100, attrs: { src: 'https://site.test/u1.jpg' } });
    const thumb1Img = mkImg({ complete: false, naturalWidth: 0, attrs: { src: '' } });
    const mkThumbBtn = idx => ({ dataset: { mgThumbIdx: String(idx) }, hidden: false, classList: mkClassList(['tp-img-skeleton']), attrs: new Map(), setAttribute(k, v) { this.attrs.set(k, v); }, querySelectorAll: () => [] });
    const t0 = mkThumbBtn(0);
    const t1 = mkThumbBtn(1);
    const stage = { classList: mkClassList(['tp-img-skeleton']), attrs: new Map(), setAttribute(k, v) { this.attrs.set(k, v); }, querySelectorAll: () => [] };
    const countEl = { textContent: '', attrs: new Map([['data-open-gallery-id', 'h1']]), hasAttribute: k => k === 'data-open-gallery-id', setAttribute(k, v) { this.attrs.set(k, v); } };
    const caption = { hidden: true };
    const fallbackText = { textContent: '' };
    const thumbsWrap = { hidden: false };
    const listeners = new Map();
    const dispatched = [];
    let omitMain = false;

    class TestGallery extends mediaGallery.TripMediaGalleryElement {
        attrs = new Map([
            ['images-json', JSON.stringify(['https://site.test/u1.jpg', 'https://site.test/u2.jpg'])],
            ['topic', 'hotel'], ['timeout-ms', '2000'], ['active-index', '0']
        ]);
        getAttribute(k) { return this.attrs.get(k) ?? null; }
        setAttribute(k, v) { this.attrs.set(k, String(v)); }
        addEventListener(t, fn) { listeners.set(t, fn); }
        dispatchEvent(ev) { dispatched.push(ev); return true; }
        querySelector(sel) {
            if (sel === '[data-mg-main]') return omitMain ? null : mainImg;
            if (sel === '[data-mg-stage]') return stage;
            if (sel === '[data-mg-count]') return countEl;
            if (sel === '[data-mg-fallback-caption]') return caption;
            if (sel === '.tp-mg-fallback-text') return fallbackText;
            if (sel === '[data-mg-thumbs]') return thumbsWrap;
            if (sel === '[data-mg-thumb-idx="0"]') return t0;
            if (sel === '[data-mg-thumb-idx="1"]') return t1;
            if (sel === '[data-mg-thumb-img="0"]') return thumb0Img;
            if (sel === '[data-mg-thumb-img="1"]') return thumb1Img;
            return null;
        }
        querySelectorAll(sel) {
            if (sel.includes('data-mg-thumb-idx')) return [t0, t1];
            return [countEl];
        }
    }

    const gal = new TestGallery();
    gal.reloadFromPreferences(); // unmounted no-op
    gal.attributeChangedCallback('active-index', '0', '0');
    gal.connectedCallback(); // mainImg complete naturalWidth=0 -> slide 0 fails, slide 1 active
    assert.equal(gal.getVisibleSlideCount(), 1);
    // Load slide 1 with naturalWidth=0 -> fails -> triggers all fallback; wait: first test load with valid width
    thumb1Img.naturalWidth = 200;
    thumb1Img.fire('load');
    assert.equal(gal.getState(), 'loaded');
    // Stale timer callback after loaded is a no-op
    timers.forEach(fn => fn());

    // Click handlers: null target, prev/next with 1 slide (no-op), thumb button with empty dataset, unrecognized target
    const onClick = listeners.get('click');
    onClick({ target: null });
    onClick({ target: { closest: () => null }, stopPropagation() {} });
    onClick({ target: { closest: s => (s === '[data-mg-prev]' ? {} : null) }, stopPropagation() {} });
    onClick({ target: { closest: s => (s === '[data-mg-next]' ? {} : null) }, stopPropagation() {} });
    onClick({ target: { closest: s => (s === '[data-mg-thumb-idx]' ? { dataset: { mgThumbIdx: '' } } : null) }, stopPropagation() {} });
    onClick({ target: { closest: s => (s === '[data-mg-thumb-idx]' ? { dataset: { mgThumbIdx: '1' } } : null) }, stopPropagation() {} });
    assert.equal(dispatched.filter(ev => ev.type === 'tp:gallery-slide-failed').length, 1);
    assert.equal(dispatched.filter(ev => ev.type === 'tp:gallery-index').length, 2);

    // 2 fresh slides: test attributeChangedCallback for topic/timeout-ms/no-photo-label/other, mainImg error & load with naturalWidth=0 & fallback URI
    progLoader.resetProgressiveImageCache();
    mainImg.complete = false; mainImg.naturalWidth = 0;
    gal.attrs.set('images-json', JSON.stringify(['https://site.test/a.jpg', 'https://site.test/b.jpg']));
    gal.attributeChangedCallback('topic', 'hotel', 'food');
    gal.attributeChangedCallback('timeout-ms', '2000', '3000');
    gal.attributeChangedCallback('no-photo-label', null, null);
    gal.attributeChangedCallback('unknown-attr', '1', '2');
    gal.attributeChangedCallback('active-index', '0', null);
    mainImg.src = '';
    mainImg.fire('load'); // empty src -> ignored
    mainImg.src = 'https://site.test/a.jpg';
    mainImg.naturalWidth = 0;
    mainImg.fire('load'); // naturalWidth=0 -> handleSlideFailure(0)
    assert.equal(gal.getVisibleSlideCount(), 1);
    mainImg.fire('error'); // fails slide 1 -> all fallback
    assert.equal(gal.getState(), 'fallback');
    // Repeat fallback when mainImg already has placeholder src; selectSlide in fallback is no-op
    gal.selectSlide(0);
    gal.reloadFromPreferences();

    // 2 valid slides again: stepSlide next/prev, mainImg error when aliveLoaded >= 0, missing mainImg branch
    progLoader.resetProgressiveImageCache();
    gal.attrs.set('images-json', JSON.stringify(['https://site.test/x.jpg', 'https://site.test/y.jpg']));
    thumb0Img.src = 'https://site.test/x.jpg'; thumb0Img.complete = true; thumb0Img.naturalWidth = 100;
    thumb1Img.src = 'https://site.test/y.jpg'; thumb1Img.complete = false;
    mainImg.complete = false; mainImg.naturalWidth = 100;
    gal.reloadFromPreferences();
    onClick({ target: { closest: s => (s === '[data-mg-next]' ? {} : null) }, stopPropagation() {} });
    onClick({ target: { closest: s => (s === '[data-mg-prev]' ? {} : null) }, stopPropagation() {} });
    // Fail slide 1 while slide 0 is loaded -> aliveLoaded >= 0 branch
    thumb1Img.fire('error');
    thumb1Img.fire('load'); // already fallback -> ignored
    thumb1Img.fire('error'); // already fallback -> ignored
    assert.equal(gal.getState(), 'loaded');

    // Missing mainImg & missing AbortController & pre-failed slide 0 + invalid/missing images-json
    omitMain = true;
    global.AbortController = undefined;
    progLoader.markFailedImageUrl('https://site.test/x.jpg');
    gal.reloadFromPreferences();
    gal.selectSlide(1);
    global.AbortController = origAbortController;
    gal.attrs.delete('images-json');
    gal.reloadFromPreferences();
    gal.attrs.set('images-json', '123');
    gal.reloadFromPreferences();
    gal.attrs.set('images-json', '{bad');
    gal.reloadFromPreferences();
    assert.equal(gal.getState(), 'fallback');
    mediaGallery.registerTripMediaGallery();
    gal.disconnectedCallback();
});
