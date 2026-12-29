'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const origFetch = global.fetch;
const origDocument = global.document;
const origWindow = global.window;

let skelMod;
let fallbackMod;

test.before(async () => {
    skelMod = await loadTsModule(path.join(ROOT, 'src/common/ui/trip-skeleton-player.ts'));
    fallbackMod = await loadTsModule(path.join(ROOT, 'src/common/ui/image-fallback.helper.ts'));
});

test.afterEach(() => {
    global.fetch = origFetch;
    global.document = origDocument;
    global.window = origWindow;
    skelMod?.resetSkeletonTimingCache?.();
});

test('offline Lottie skeleton asset exists, stays tiny, and parses all timing branches', () => {
    const assetPath = path.join(ROOT, 'src/assets/skeleton/skeleton-loading.lottie.json');
    assert.equal(fs.existsSync(assetPath), true, 'Offline Lottie JSON must exist in src/assets/skeleton/');
    const raw = fs.readFileSync(assetPath, 'utf8');
    assert.ok(Buffer.byteLength(raw, 'utf8') < 3072, 'Offline Lottie JSON must stay < 3 KB');
    const json = JSON.parse(raw);

    const spec = skelMod.parseLottieSkeletonTiming(json);
    assert.deepEqual(spec, { durationMs: 1600, aspectW: 320, aspectH: 200, minOpacity: 0.45, maxOpacity: 0.92, sweepAngleDeg: 24, emblemMinOpacity: 0.42, emblemMaxOpacity: 0.78 });
    assert.equal(skelMod.parseLottieSkeletonTiming(null).durationMs, 1600);

    const invalidSpec = skelMod.parseLottieSkeletonTiming({ fr: -5, ip: Number.NaN, op: -10, w: 0, h: -2, layers: [{ nm: 'other' }] });
    assert.deepEqual(invalidSpec, spec);

    const clampedFast = skelMod.parseLottieSkeletonTiming({
        fr: 60, ip: 0, op: 5, w: 400, h: 250,
        layers: [
            { nm: 'media-emblem', ks: { o: { a: 1, k: [{ t: 0, s: [30] }, { t: 5, s: [70] }] } } },
            { nm: 'shimmer-sweep', ks: { r: { a: 0, k: -90 }, o: { a: 1, k: [{ t: 0, s: [20] }, { t: 5, s: [90] }, { t: 6, s: [150] }] } } }
        ]
    });
    assert.deepEqual(clampedFast, { durationMs: 600, aspectW: 400, aspectH: 250, minOpacity: 0.2, maxOpacity: 0.9, sweepAngleDeg: -45, emblemMinOpacity: 0.3, emblemMaxOpacity: 0.7 });
    assert.equal(skelMod.parseLottieSkeletonTiming({ fr: 10, ip: 0, op: 100, layers: null }).durationMs, 3200);
});

test('loadOfflineSkeletonTiming handles fetch success, HTTP error, network throw, cache hit, and no-fetch env', async () => {
    const customFetch = async url => {
        assert.equal(url, skelMod.OFFLINE_SKELETON_LOTTIE_PATH);
        return { ok: true, json: async () => ({ fr: 60, ip: 0, op: 90, w: 320, h: 200 }) };
    };
    const loaded = await skelMod.loadOfflineSkeletonTiming(customFetch);
    assert.equal(loaded.durationMs, 1500);
    assert.equal(loaded.aspectH, 200);

    // Cache hit returns immediately without re-fetching
    const cached = await skelMod.loadOfflineSkeletonTiming(async () => { throw new Error('Should not re-fetch'); });
    assert.equal(cached.durationMs, 1500);

    // Non-OK response falls back cleanly
    skelMod.resetSkeletonTimingCache();
    const notFound = await skelMod.loadOfflineSkeletonTiming(async () => ({ ok: false }));
    assert.equal(notFound.durationMs, 1600);

    // Network rejection falls back cleanly
    skelMod.resetSkeletonTimingCache();
    const errored = await skelMod.loadOfflineSkeletonTiming(async () => { throw new Error('offline'); });
    assert.equal(errored.durationMs, 1600);

    // Missing global fetch falls back cleanly
    skelMod.resetSkeletonTimingCache();
    global.fetch = undefined;
    const noFetch = await skelMod.loadOfflineSkeletonTiming();
    assert.equal(noFetch.durationMs, 1600);

    // Default global fetch deduplicates concurrent in-flight promise
    skelMod.resetSkeletonTimingCache();
    let count = 0;
    global.fetch = async () => {
        count++;
        return { ok: true, json: async () => ({ fr: 60, ip: 0, op: 72, w: 320, h: 180 }) };
    };
    const [a, b] = await Promise.all([skelMod.loadOfflineSkeletonTiming(), skelMod.loadOfflineSkeletonTiming()]);
    assert.equal(count, 1);
    assert.equal(a.durationMs, 1200);
    assert.equal(b.durationMs, 1200);
});

test('renderTripSkeletonPlayer, setHostSkeletonVisible, and <trip-skeleton-player> mount/attributes work cleanly', async () => {
    const stageHtml = skelMod.renderTripSkeletonPlayer({ aspect: '16/10', variant: 'image', label: 'Đang tải…' });
    assert.ok(stageHtml.includes('<trip-skeleton-player') && stageHtml.includes('is-stage') && stageHtml.includes('aria-hidden="true"') && !stageHtml.includes('aria-label=') && !stageHtml.includes(' hidden'));

    const hiddenThumb = skelMod.renderTripSkeletonPlayer({ variant: 'media-thumb', isHidden: true });
    assert.ok(hiddenThumb.includes('is-thumb') && hiddenThumb.includes(' hidden'));

    // setHostSkeletonVisible covers null host, create, show, hide
    skelMod.setHostSkeletonVisible(null, true);
    let appended = null;
    global.document = {
        createElement: tag => {
            const attrs = new Map();
            return {
                tagName: tag.toUpperCase(),
                className: '',
                hidden: false,
                setAttribute: (k, v) => attrs.set(k, v),
                getAttribute: k => attrs.get(k) || null
            };
        }
    };
    const host = {
        querySelector: () => appended,
        appendChild: node => { appended = node; return node; }
    };
    skelMod.setHostSkeletonVisible(host, true, 'stage');
    assert.ok(appended);
    assert.equal(appended.hidden, false);
    skelMod.setHostSkeletonVisible(host, false);
    assert.equal(appended.hidden, true);
    skelMod.setHostSkeletonVisible(host, true);
    assert.equal(appended.hidden, false);
    skelMod.setHostSkeletonVisible({ querySelector: () => null }, false);

    // Without document.createElement, showing on empty host is a safe no-op
    global.document = undefined;
    skelMod.setHostSkeletonVisible({ querySelector: () => null }, true);

    // TripSkeletonPlayerElement lifecycle + prefers-reduced-motion cleanup
    let motionListener = null;
    let removedMotion = false;
    global.window = {
        matchMedia: () => ({
            matches: true,
            addEventListener: (_ev, fn) => { motionListener = fn; },
            removeEventListener: (_ev, fn) => { if (fn === motionListener) removedMotion = true; }
        })
    };
    global.fetch = async () => ({ ok: true, json: async () => ({ fr: 60, ip: 0, op: 96, w: 320, h: 200 }) });
    const player = new skelMod.TripSkeletonPlayerElement();
    const attrs = new Map([['aspect', '16/10'], ['variant', 'image']]);
    const props = new Map();
    const cls = new Set();
    Object.assign(player, {
        innerHTML: '',
        classList: { toggle: (c, on) => (on ? cls.add(c) : cls.delete(c)) },
        style: { setProperty: (k, v) => props.set(k, v) },
        getAttribute: k => (attrs.has(k) ? attrs.get(k) : null)
    });
    // attributeChangedCallback before mount is a no-op
    player.attributeChangedCallback();
    assert.equal(player.innerHTML, '');

    player.connectedCallback();
    await new Promise(r => setTimeout(r, 15));
    assert.ok(player.innerHTML.includes('tp-skel-sweep') && player.innerHTML.includes('tp-skel-mountain') && player.innerHTML.includes('tp-skel-sun'));
    assert.equal(props.get('--tp-skel-dur'), '1600ms');
    assert.equal(props.get('--tp-skel-angle'), '24deg');
    assert.equal(props.get('--tp-skel-aspect'), '16/10');
    assert.equal(cls.has('is-reduced-motion'), true);
    motionListener({ matches: false });
    assert.equal(cls.has('is-reduced-motion'), false);

    // Switch to thumb variant with no explicit aspect and cleared cache
    attrs.set('variant', 'media-thumb');
    attrs.delete('aspect');
    skelMod.resetSkeletonTimingCache();
    player.attributeChangedCallback();
    assert.ok(player.innerHTML.includes('viewBox="0 0 64 64"') && cls.has('is-thumb'));
    assert.equal(props.get('--tp-skel-aspect'), '320/200');
    player.disconnectedCallback();
    assert.equal(removedMotion, true);

    // Unmount before async timing finishes (no matchMedia) does not throw
    global.window = undefined;
    const player2 = new skelMod.TripSkeletonPlayerElement();
    Object.assign(player2, { innerHTML: '', style: { setProperty: () => {} }, getAttribute: () => null });
    skelMod.resetSkeletonTimingCache();
    player2.connectedCallback();
    player2.disconnectedCallback();
    await new Promise(r => setTimeout(r, 15));

    // registerTripSkeletonPlayer safe call
    skelMod.registerTripSkeletonPlayer();
});

test('image-fallback.helper has MIT Ikonate attribution, sprite, 4 topic variants, and 100% branch coverage', () => {
    const src = fs.readFileSync(path.join(ROOT, 'src/common/ui/image-fallback.helper.ts'), 'utf8');
    assert.ok(src.includes('Placeholder icon by Mikolaj Dobrucki (Ikonate) - MIT License - svgrepo.com/svg/347901/placeholder'));
    assert.ok(fallbackMod.IKONATE_PLACEHOLDER_PATH.includes('M3 3h18v18H3V3'));
    assert.ok(fallbackMod.PLACEHOLDER_SVG_SPRITE.includes('id="tp-ikonate-placeholder"'));

    // Topic & fallback accessors (including unknown default fallback)
    assert.equal(fallbackMod.getTopicPlaceholderDataUri(), fallbackMod.PLAY_FALLBACK_DATA_URI);
    assert.equal(fallbackMod.getTopicPlaceholderDataUri('unknown'), fallbackMod.PLAY_FALLBACK_DATA_URI);
    assert.equal(fallbackMod.getFallbackImageDataUri(), fallbackMod.PLACE_FALLBACK_DATA_URI);
    assert.equal(fallbackMod.getFallbackImageDataUri('unknown'), fallbackMod.PLACE_FALLBACK_DATA_URI);
    assert.equal(fallbackMod.normalizeMediaTopic(''), 'attraction');
    assert.equal(fallbackMod.normalizeMediaTopic('resort'), 'hotel');
    assert.equal(fallbackMod.normalizeMediaTopic('cafe'), 'food');
    assert.equal(fallbackMod.normalizeMediaTopic('bus'), 'transport');
    assert.equal(fallbackMod.isFallbackDataUri(fallbackMod.HOTEL_FALLBACK_DATA_URI), true);
    assert.equal(fallbackMod.isFallbackDataUri('https://example.com/a.jpg'), false);

    // resolveFallbackKind branches: dataset, closest, hint, default
    const mkImg = (over = {}) => ({
        dataset: over.dataset || {},
        className: over.className || '',
        alt: over.alt || '',
        classList: { contains: c => (over.classes || []).includes(c) },
        closest: sel => (over.closestMatch && sel.includes(over.closestMatch) ? {} : null),
        getAttribute: k => (over.attrs ? (over.attrs[k] ?? null) : null),
        getBoundingClientRect: () => over.rect || { top: 0, height: 0 }
    });
    assert.equal(fallbackMod.resolveFallbackKind(mkImg({ dataset: { topic: 'hotel' } })), 'hotel');
    assert.equal(fallbackMod.resolveFallbackKind(mkImg({ dataset: { placeCat: 'food' } })), 'food');
    assert.equal(fallbackMod.resolveFallbackKind(mkImg({ dataset: { category: 'play' } })), 'play');
    assert.equal(fallbackMod.resolveFallbackKind(mkImg({ dataset: { category: 'transport' } })), 'flight');
    assert.equal(fallbackMod.resolveFallbackKind(mkImg({ closestMatch: '.tp-hotel-card' })), 'hotel');
    assert.equal(fallbackMod.resolveFallbackKind(mkImg({ closestMatch: '.tp-flight-card' })), 'flight');
    assert.equal(fallbackMod.resolveFallbackKind(mkImg({ closestMatch: '.tp-food-list' })), 'food');
    assert.equal(fallbackMod.resolveFallbackKind(mkImg({ closestMatch: '.tp-play-list' })), 'play');
    assert.equal(fallbackMod.resolveFallbackKind(mkImg({ alt: 'Sân bay' })), 'flight');
    assert.equal(fallbackMod.resolveFallbackKind(mkImg({ alt: 'Khách sạn' })), 'hotel');
    assert.equal(fallbackMod.resolveFallbackKind(mkImg({ alt: 'Quán phở' })), 'food');
    assert.equal(fallbackMod.resolveFallbackKind(mkImg({ alt: 'Bảo tàng' })), 'play');
    assert.equal(fallbackMod.resolveFallbackKind(mkImg({ className: 'tp-card', alt: '' })), 'place');
    assert.equal(fallbackMod.resolveFallbackKind(mkImg({ alt: 'Generic' })), 'place');

    // shouldSkipProgressiveImage branches
    assert.equal(fallbackMod.shouldSkipProgressiveImage(mkImg({ classes: ['tp-map-tile'] })), true);
    assert.equal(fallbackMod.shouldSkipProgressiveImage(mkImg({ dataset: { noProgressiveImg: '1' } })), true);
    assert.equal(fallbackMod.shouldSkipProgressiveImage(mkImg({ closestMatch: '.leaflet-tile-pane' })), true);
    assert.equal(fallbackMod.shouldSkipProgressiveImage(mkImg({ attrs: { width: '16' } })), true);
    assert.equal(fallbackMod.shouldSkipProgressiveImage(mkImg({ attrs: { height: '20' } })), true);
    assert.equal(fallbackMod.shouldSkipProgressiveImage(mkImg({ attrs: { width: '320', height: '180' } })), false);

    // isAboveTheFoldLcpImage branches
    assert.equal(fallbackMod.isAboveTheFoldLcpImage(mkImg({ closestMatch: '.tp-mg-stage' })), false);
    assert.equal(fallbackMod.isAboveTheFoldLcpImage(mkImg({ attrs: { fetchpriority: 'high' } })), true);
    assert.equal(fallbackMod.isAboveTheFoldLcpImage(mkImg({ attrs: { loading: 'eager' } })), true);
    global.window = undefined;
    assert.equal(fallbackMod.isAboveTheFoldLcpImage(mkImg()), false);
    global.window = { innerHeight: 800 };
    assert.equal(fallbackMod.isAboveTheFoldLcpImage(mkImg({ rect: { top: 100, height: 240 } })), true);
    assert.equal(fallbackMod.isAboveTheFoldLcpImage(mkImg({ rect: { top: 1200, height: 240 } })), false);
    global.window = { innerHeight: 0 };
    assert.equal(fallbackMod.isAboveTheFoldLcpImage(mkImg({ rect: { top: 100, height: 240 } })), true);

    // getDestinationCoverDataUri
    assert.match(fallbackMod.getDestinationCoverDataUri(), /^data:image\/svg\+xml/);
    assert.match(fallbackMod.getDestinationCoverDataUri('unknown'), /^data:image\/svg\+xml/);
});
