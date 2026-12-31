'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const origDoc = global.document;
const origLoc = global.location;
const origMutObs = global.MutationObserver;
const origHtmlImg = global.HTMLImageElement;
const origElement = global.Element;
const origAbortController = global.AbortController;
const origCustomEvent = global.CustomEvent;
const origDateNow = Date.now;
const origSetTimeout = global.setTimeout;
const origClearTimeout = global.clearTimeout;

let urlOpt;
let progState;
let progLoader;

test.before(async () => {
    urlOpt = await loadTsModule(path.join(ROOT, 'src/common/ui/image-url-optimizer.helper.ts'));
    progState = await loadTsModule(path.join(ROOT, 'src/common/ui/image-progressive-state.helper.ts'));
    progLoader = await loadTsModule(path.join(ROOT, 'src/common/ui/image-progressive-loader.ts'));
});

test.afterEach(() => {
    progLoader.setImageQualityMode('balanced');
    progLoader.setImageLoadTimeoutMs(5000);
    progLoader.resetProgressiveImageCache();
    global.document = origDoc;
    global.location = origLoc;
    global.MutationObserver = origMutObs;
    global.HTMLImageElement = origHtmlImg;
    global.Element = origElement;
    global.AbortController = origAbortController;
    global.CustomEvent = origCustomEvent;
    Date.now = origDateNow;
    global.setTimeout = origSetTimeout;
    global.clearTimeout = origClearTimeout;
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
        style: { props: new Map(), setProperty(k, v) { this.props.set(k, v); }, removeProperty(k) { this.props.delete(k); } },
        complete: Boolean(opts.complete),
        naturalWidth: opts.naturalWidth ?? 0,
        hidden: false,
        parentElement: opts.parentElement || null,
        getAttribute: k => (attrs.has(k) ? attrs.get(k) : null),
        setAttribute: (k, v) => attrs.set(k, String(v)),
        hasAttribute: k => attrs.has(k),
        removeAttribute: k => attrs.delete(k),
        closest: sel => opts.closest?.(sel) ?? null,
        addEventListener: (t, fn) => { const arr = listeners.get(t) || []; arr.push(fn); listeners.set(t, arr); },
        fire: t => (listeners.get(t) || []).forEach(fn => fn())
    };
    Object.defineProperty(img, 'src', {
        get: () => attrs.get('src') || '',
        set: v => attrs.set('src', String(v))
    });
    return img;
}

test('image-url-optimizer covers Wikimedia steps, CDN proxies, Cloudinary, Cloudflare, LQIP, and CSP edge cases', () => {
    global.location = { origin: 'http://localhost:3000/' };
    assert.equal(urlOpt.isExternalHttpImageUrl(''), false);
    assert.equal(urlOpt.isSameOriginHttpUrl(''), false);
    assert.equal(urlOpt.isSameOriginHttpUrl('http://localhost:3000'), true);
    assert.equal(urlOpt.isSameOriginHttpUrl('http://localhost:3000/img.png'), true);
    assert.equal(urlOpt.isSameOriginHttpUrl('https://localhost:3000/img.png'), false);
    global.location = undefined;
    assert.equal(urlOpt.isSameOriginHttpUrl('http://localhost:3000/img.png'), false);
    assert.equal(urlOpt.sanitizeCspSafeImageUrl('assets/hotels/a.jpg'), '');
    assert.equal(urlOpt.sanitizeCspSafeImageUrl('ftp://bad.test/a.jpg'), '');
    assert.equal(urlOpt.sanitizeCspSafeImageUrl('http://ok.test/a.jpg', 'http://ok.test'), 'http://ok.test/a.jpg');
    assert.equal(urlOpt.sanitizeCspSafeImageUrl('http://other.test/a.jpg', 'http://ok.test'), '');
    assert.equal(urlOpt.resolveImageTargetWidth('balanced'), 320);

    // Wikimedia > 1280 snap & query params (iiurlwidth / pithumbsize) & thumb.wikimedia.org
    assert.ok(urlOpt.optimizeWebImageUrl('https://thumb.wikimedia.org/wikipedia/commons/thumb/a/b/Pic.jpg/100px-Pic.jpg', { quality: 'hd', slot: 'detail' }).includes('upload.wikimedia.org'));
    assert.ok(urlOpt.optimizeWebImageUrl('https://example.org/api?iiurlwidth=100&pithumbsize=100', { quality: 'hd', slot: 'gallery' }).includes('iiurlwidth=1280'));
    assert.ok(urlOpt.optimizeWebImageUrl('https://commons.wikimedia.org/w/api.php?pithumbsize=100', { quality: 'saver' }).includes('pithumbsize=330'));

    // Unsplash with existing auto, wsrv.nl with avif/webp, Cloudinary with/without transforms, Cloudflare cdn-cgi
    assert.ok(urlOpt.optimizeWebImageUrl('https://images.unsplash.com/photo-1?auto=compress', { quality: 'saver', preferAvif: true }).includes('fm=avif'));
    assert.ok(urlOpt.optimizeWebImageUrl('https://wsrv.nl/?url=a.jpg', { quality: 'saver', preferAvif: true }).includes('output=avif'));
    assert.ok(urlOpt.optimizeWebImageUrl('https://res.cloudinary.com/demo/image/upload/c_fill,w_100,f_jpg,q_80/v1/a.jpg', { quality: 'balanced' }).includes('c_fill,f_webp,q_auto,w_320'));
    assert.ok(urlOpt.optimizeWebImageUrl('https://res.cloudinary.com/demo/image/upload/v1/a.jpg', { quality: 'balanced' }).includes('f_webp,q_auto,w_320/v1/'));
    assert.ok(urlOpt.optimizeWebImageUrl('https://res.cloudinary.com/demo/image/upload/a.jpg', { quality: 'balanced' }).includes('f_webp,q_auto,w_320/a.jpg'));
    assert.ok(urlOpt.optimizeWebImageUrl('https://site.test/cdn-cgi/image/fit=cover,width=100/photo.jpg', { quality: 'saver', preferAvif: true }).includes('format=avif'));
    assert.ok(urlOpt.optimizeWebImageUrl('https://site.test/cdn-cgi/image/fit=cover/photo.jpg', { quality: 'balanced' }).includes('quality=78'));
    assert.equal(urlOpt.optimizeWebImageUrl('', { quality: 'balanced' }), '');
    assert.equal(urlOpt.optimizeWebImageUrl('/local.png', { quality: 'balanced' }), '/local.png');
    assert.equal(urlOpt.optimizeWebImageUrl('https://bad url', { quality: 'balanced' }), 'https://bad url');

    // buildLqipImageUrl branches
    assert.equal(urlOpt.buildLqipImageUrl(''), null);
    assert.equal(urlOpt.buildLqipImageUrl('https://bad url'), null);
    assert.ok(urlOpt.buildLqipImageUrl('https://thumb.wikimedia.org/wikipedia/commons/thumb/a/b/Pic.jpg/400px-Pic.jpg').includes('60px-'));
    assert.ok(urlOpt.buildLqipImageUrl('https://upload.wikimedia.org/w/api.php?iiurlwidth=400').includes('iiurlwidth=60'));
    assert.equal(urlOpt.buildLqipImageUrl('https://upload.wikimedia.org/plain.jpg'), null);
    assert.ok(urlOpt.buildLqipImageUrl('https://images.unsplash.com/p').includes('q=30'));
    assert.ok(urlOpt.buildLqipImageUrl('https://wsrv.nl/?url=a').includes('q=30'));
    assert.ok(urlOpt.buildLqipImageUrl('https://res.cloudinary.com/d/image/upload/c_fill,w_200/v1/a.jpg').includes('c_fill,f_webp,q_20'));
    assert.ok(urlOpt.buildLqipImageUrl('https://res.cloudinary.com/d/image/upload/a.jpg').includes('f_webp,q_20,w_56/a.jpg'));
    assert.ok(urlOpt.buildLqipImageUrl('https://site.test/cdn-cgi/image/fit=cover,width=400/p.jpg').includes('quality=30'));
});

test('image-progressive-state and image-progressive-loader cover LQIP, error fallbacks, remainingMs=0, and MutationObserver', () => {
    // State helper edge branches
    assert.equal(progState.isFailedImageUrl(''), false);
    progState.markFailedImageUrl('');
    assert.equal(progState.isTimedOutImageUrl(''), false);
    progState.markTimedOutImageUrl('');
    progState.setImageLoadTimeoutMs(-10);
    assert.equal(progState.getImageLoadTimeoutMs(), 5000);

    const galleryImg = mkImg({ closest: sel => (sel.includes('tp-gallery-stage') ? {} : null) });
    assert.equal(progState.resolveDisplaySlot(galleryImg), 'gallery');
    const bentoHeroImg = mkImg({ closest: sel => (sel.includes('tp-drawer-bento-hero') ? {} : null) });
    assert.equal(progState.resolveDisplaySlot(bentoHeroImg), 'gallery');
    const detailImg = mkImg({ closest: sel => (sel === '.tp-gallery-stage, .tp-drawer-bento-hero' ? null : {}) });
    assert.equal(progState.resolveDisplaySlot(detailImg), 'detail');
    const listImg = mkImg({ closest: () => null });
    assert.equal(progState.resolveDisplaySlot(listImg), 'list');

    const emptyParent = { matches: () => false, classList: mkClassList(), childElementCount: 1, textContent: '   ', style: { setProperty() {}, removeProperty() {} }, setAttribute() {}, querySelectorAll: () => [] };
    const textParent = { matches: () => false, classList: mkClassList(), childElementCount: 1, textContent: 'caption' };
    assert.equal(progState.findMediaHost(mkImg({ parentElement: emptyParent })), emptyParent);
    assert.equal(progState.findMediaHost(mkImg({ parentElement: textParent })), null);
    progState.clearLqipState(mkImg({ parentElement: null }), null);
    progState.clearLqipState(mkImg({ parentElement: emptyParent }), emptyParent);
    const lqipTarget = mkImg();
    progState.applyLqipBackdrop(lqipTarget, null, 'https://images.unsplash.com/photo-1');
    assert.equal(lqipTarget.classList.contains('has-lqip'), true);
    const lcpImg = mkImg({ attrs: { fetchpriority: 'high', loading: 'lazy', decoding: 'sync' } });
    assert.equal(progState.applyImageLoadingAttributes(lcpImg), true);
    assert.equal(lcpImg.hasAttribute('loading'), false);
    const nonLcpImg = mkImg({ attrs: { loading: 'lazy', decoding: 'async' } });
    assert.equal(progState.applyImageLoadingAttributes(nonLcpImg), false);

    // Loader: custom fallbackSrc, timedOut error, repeated error after fallbackApplied, remainingMs=0, pre-failed origSrc, reapply default root
    global.document = undefined;
    progLoader.reapplyImagePreferences();
    progLoader.reapplyImagePreferences(null);
    const timedOutErrImg = mkImg({ attrs: { src: '' }, dataset: { progTimedOut: '1' } });
    progLoader.enhanceImageElement(timedOutErrImg);
    delete timedOutErrImg.dataset.progFallbackApplied;
    timedOutErrImg.fire('error');
    assert.equal(timedOutErrImg.dataset.progTimedOut, '1');
    const imgWithFb = mkImg({ attrs: { src: 'https://site.test/bad.jpg' }, dataset: { fallbackSrc: 'https://site.test/custom-fb.jpg' } });
    progLoader.enhanceImageElement(imgWithFb);
    imgWithFb.fire('error');
    assert.equal(imgWithFb.src, 'https://site.test/custom-fb.jpg');
    imgWithFb.fire('error'); // custom-fb fails -> immediate SVG fallback
    assert.equal(imgWithFb.dataset.progFallbackApplied, '1');
    imgWithFb.fire('error'); // already fallbackApplied -> markImageLoaded early return
    assert.equal(imgWithFb.classList.contains('is-loaded'), true);

    // Pre-failed origSrc, pre-timed-out rawSrc, contradicting food image & remainingMs=0 timeout
    progLoader.markFailedImageUrl('https://site.test/orig-bad.jpg');
    const preFailedOrig = mkImg({ attrs: { src: '/local-proxy.jpg' }, dataset: { origSrc: 'https://site.test/orig-bad.jpg' } });
    progLoader.enhanceImageElement(preFailedOrig);
    assert.equal(preFailedOrig.dataset.progFailed, '1');
    progLoader.markTimedOutImageUrl('/pre-timed.jpg');
    const preTimed = mkImg({ attrs: { src: '/pre-timed.jpg' } });
    progLoader.enhanceImageElement(preTimed);
    assert.equal(preTimed.dataset.progTimedOut, '1');
    const badFoodImg = mkImg({ attrs: { src: 'https://site.test/traffic-sign.jpg', alt: 'Phở Bò' }, dataset: { topic: 'food' } });
    progLoader.enhanceImageElement(badFoodImg);
    assert.equal(badFoodImg.dataset.progFailed, '1');

    let fakeNow = 1000;
    Date.now = () => fakeNow;
    const timers = [];
    global.setTimeout = fn => { timers.push(fn); return timers.length; };
    global.clearTimeout = () => {};
    const slowA = mkImg({ attrs: { src: '/slow.jpg' } });
    progLoader.enhanceImageElement(slowA);
    fakeNow = 7000;
    const slowB = mkImg({ attrs: { src: '/slow.jpg' } });
    progLoader.enhanceImageElement(slowB);
    assert.equal(slowB.dataset.progTimedOut, '1');
    // Already-loaded guard inside timer callback & no-src with data-src skip
    slowA.classList.add('is-loaded');
    timers.forEach(fn => fn());
    const deferredImg = mkImg({ attrs: { 'data-src': 'https://site.test/lazy.jpg' } });
    progLoader.enhanceImageElement(deferredImg);
    assert.equal(deferredImg.dataset.progFailed, undefined);
    // Complete broken image triggers handleImageError, load with naturalWidth=0 ignored
    const brokenComplete = mkImg({ attrs: { src: '/broken.jpg' }, complete: true, naturalWidth: 0 });
    progLoader.enhanceImageElement(brokenComplete);
    brokenComplete.fire('load');
    assert.equal(brokenComplete.dataset.progFailed, '1');

    // initProgressiveImageLoader & MutationObserver childList + attributes
    class FakeImgCls {}
    class FakeElCls {}
    global.HTMLImageElement = FakeImgCls;
    global.Element = FakeElCls;
    let observerCb = null;
    global.MutationObserver = class { constructor(cb) { observerCb = cb; } observe() {} };
    const obsImg = Object.assign(new FakeImgCls(), mkImg({ attrs: { src: 'https://images.unsplash.com/photo-2' }, dataset: { origSrc: 'https://images.unsplash.com/photo-1' } }));
    const skippedImg = Object.assign(new FakeImgCls(), mkImg({ attrs: { src: 'https://site.test/skip.jpg', 'data-no-progressive-img': '1' } }));
    const subContainer = Object.assign(new FakeElCls(), { matches: () => false, querySelectorAll: () => [obsImg] });
    global.document = { documentElement: {}, querySelectorAll: () => [obsImg, skippedImg] };
    progLoader.initProgressiveImageLoader();
    progLoader.initProgressiveImageLoader(); // already initialized
    observerCb([
        { type: 'childList', addedNodes: [obsImg, skippedImg, subContainer, {}] },
        { type: 'attributes', target: skippedImg },
        { type: 'attributes', target: obsImg },
        { type: 'attributes', target: Object.assign(new FakeImgCls(), mkImg({ attrs: { src: '/relative.jpg' } })) },
        { type: 'attributes', target: Object.assign(new FakeImgCls(), mkImg({ attrs: { src: '' } })) }
    ]);
    assert.equal(obsImg.dataset.origSrc, 'https://images.unsplash.com/photo-2');
    progLoader.reapplyImagePreferences();
    // reapplyImagePreferences skips data-no-progressive-img and calls gallery reload
    let reloaded = false;
    progLoader.reapplyImagePreferences({
        querySelectorAll: sel => (sel === 'trip-media-gallery' ? [{ reloadFromPreferences: () => { reloaded = true; } }] : [skippedImg, obsImg])
    });
    assert.equal(reloaded, true);
});
