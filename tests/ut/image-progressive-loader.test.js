'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '..', '..');

let loader;
let fallbackMod;
let origTimeout;
let origQuality;

test.before(async () => {
    loader = await loadTsModule(path.join(ROOT, 'src/common/ui/image-progressive-loader.ts'));
    fallbackMod = await loadTsModule(path.join(ROOT, 'src/common/ui/image-fallback.helper.ts'));
    origTimeout = loader.getImageLoadTimeoutMs();
    origQuality = loader.getImageQualityMode();
});

test.afterEach(() => {
    loader.setImageLoadTimeoutMs(origTimeout);
    loader.setImageQualityMode(origQuality);
    loader.resetProgressiveImageCache();
});

function createClassList() {
    const set = new Set();
    return {
        add: (...names) => names.forEach(n => set.add(n)),
        remove: (...names) => names.forEach(n => set.delete(n)),
        contains: name => set.has(name),
        toArray: () => [...set]
    };
}

function createStyleMock() {
    const props = new Map();
    return {
        setProperty: (k, v) => props.set(k, v),
        removeProperty: k => props.delete(k),
        getPropertyValue: k => props.get(k) || ''
    };
}

function createMockElement({ selectorMatches = '', isHotelContext = false, childElementCount = 1, textContent = '' } = {}) {
    return {
        classList: createClassList(),
        style: createStyleMock(),
        childElementCount,
        textContent,
        matches: sel => Boolean(selectorMatches && sel.split(',').map(s => s.trim()).includes(selectorMatches)),
        closest: sel => (isHotelContext && sel.includes('.tp-hotel-card') ? {} : null)
    };
}

function createMockImage({
    src = 'https://example.com/photo.jpg',
    complete = false,
    naturalWidth = 0,
    parentElement = null,
    isHotel = false,
    alt = 'Test place',
    fetchpriority = '',
    dataset = {}
} = {}) {
    const attrs = new Map();
    if (src) attrs.set('src', src);
    if (fetchpriority) attrs.set('fetchpriority', fetchpriority);
    const listeners = new Map();
    return {
        src,
        alt,
        className: '',
        complete,
        naturalWidth,
        hidden: false,
        decoding: '',
        loading: '',
        dataset: { ...dataset },
        style: createStyleMock(),
        parentElement,
        classList: createClassList(),
        hasAttribute: name => attrs.has(name),
        getAttribute: name => (attrs.has(name) ? attrs.get(name) : null),
        setAttribute: (name, val) => { attrs.set(name, String(val)); },
        removeAttribute: name => { attrs.delete(name); },
        getBoundingClientRect: () => ({ width: 0, height: 0, top: 0 }),
        closest: sel => (isHotel && sel.includes('.tp-hotel-card') ? {} : null),
        addEventListener: (type, cb) => {
            if (!listeners.has(type)) listeners.set(type, []);
            listeners.get(type).push(cb);
        },
        emit: type => {
            for (const cb of listeners.get(type) || []) cb();
        }
    };
}

test('Skeleton & Topic Placeholder: verifies loading->loaded, loading->error->fallback, and loading->timeout->fallback for all 4 topics (hotel, food, attraction, transport)', async () => {
    const topics = [
        { topic: 'hotel', dataset: { category: 'hotel' }, expectedKind: 'hotel', hostSel: '.tp-hotel-media' },
        { topic: 'food', dataset: { placeCat: 'food' }, expectedKind: 'food', hostSel: '.tp-map-popup-cover' },
        { topic: 'attraction', dataset: { category: 'attraction' }, expectedKind: 'play', hostSel: '.tp-map-popup-cover' },
        { topic: 'transport', dataset: { category: 'transport' }, expectedKind: 'flight', hostSel: '.tp-image-frame' }
    ];

    loader.setImageLoadTimeoutMs(35);

    for (const { topic, dataset, expectedKind, hostSel } of topics) {
        const expectedSvg = loader.getFallbackImageDataUri(expectedKind);
        assert.match(expectedSvg, /^data:image\/svg\+xml;charset=utf-8,/, `${topic}: valid SVG fallback URI`);
        assert.equal(fallbackMod.isFallbackDataUri(expectedSvg), true);

        // 1. loading -> loaded
        const loadedHost = createMockElement({ selectorMatches: hostSel });
        const loadedImg = createMockImage({
            src: `https://example.com/${topic}-ok.jpg`,
            parentElement: loadedHost,
            dataset
        });
        loader.enhanceImageElement(loadedImg);
        assert.equal(loadedImg.classList.contains('is-loading'), true, `${topic}: starts loading`);
        assert.equal(loadedHost.classList.contains('tp-img-skeleton'), true, `${topic}: shows skeleton`);
        loadedImg.naturalWidth = 640;
        loadedImg.complete = true;
        loadedImg.emit('load');
        assert.equal(loadedImg.classList.contains('is-loaded'), true, `${topic}: marks loaded`);
        assert.equal(loadedImg.classList.contains('is-loading'), false, `${topic}: clears loading`);
        assert.equal(loadedHost.classList.contains('tp-img-skeleton'), false, `${topic}: clears skeleton`);

        // 2. loading -> error -> topic fallback
        const errHost = createMockElement({ selectorMatches: hostSel });
        const errImg = createMockImage({
            src: `https://example.com/${topic}-broken.jpg`,
            parentElement: errHost,
            dataset
        });
        loader.enhanceImageElement(errImg);
        errImg.emit('error');
        assert.equal(errImg.classList.contains('is-fallback'), true, `${topic}: error triggers fallback`);
        assert.equal(errImg.classList.contains('is-loaded'), true);
        assert.equal(errHost.classList.contains('tp-img-skeleton'), false);
        assert.equal(errImg.src, expectedSvg, `${topic}: uses topic-specific fallback SVG`);

        // 3. loading -> timeout -> topic fallback
        const toHost = createMockElement({ selectorMatches: hostSel });
        const toImg = createMockImage({
            src: `https://slow.example.com/${topic}-hang.jpg`,
            parentElement: toHost,
            dataset
        });
        loader.enhanceImageElement(toImg);
        assert.equal(toImg.classList.contains('is-loading'), true);
        assert.equal(toHost.classList.contains('tp-img-skeleton'), true);
        await new Promise(resolve => setTimeout(resolve, 65));
        assert.equal(toImg.dataset.progTimedOut, '1', `${topic}: timeout recorded`);
        assert.equal(toImg.classList.contains('is-loading'), false);
        assert.equal(toHost.classList.contains('tp-img-skeleton'), false);
        assert.equal(toImg.classList.contains('is-fallback'), true);
        assert.equal(toImg.classList.contains('is-loaded'), true);
        assert.equal(toImg.src, expectedSvg, `${topic}: timeout renders topic-specific fallback SVG`);

        // 4. empty / missing src -> immediate topic fallback
        const emptyImg = createMockImage({ src: '', parentElement: createMockElement({ selectorMatches: hostSel }), dataset });
        loader.enhanceImageElement(emptyImg);
        assert.equal(emptyImg.classList.contains('is-fallback'), true, `${topic}: empty src falls back immediately`);
        assert.equal(emptyImg.src, expectedSvg);
    }
});

test('image-progressive-loader remembers timed-out URLs immediately on remount and falls back in text_only mode', async () => {
    assert.equal(loader.DEFAULT_IMAGE_LOAD_TIMEOUT_MS, 5000);
    loader.setImageLoadTimeoutMs(30);

    const hangingImg = createMockImage({
        src: 'https://slow.example.com/never-responds.jpg',
        parentElement: createMockElement({ selectorMatches: '.tp-map-popup-cover' })
    });
    hangingImg.dataset.fallbackSrc = 'https://slow.example.com/also-hung.jpg';
    loader.enhanceImageElement(hangingImg);
    await new Promise(resolve => setTimeout(resolve, 65));
    assert.equal(hangingImg.dataset.progTimedOut, '1');

    const remountedImg = createMockImage({
        src: 'https://slow.example.com/never-responds.jpg',
        parentElement: createMockElement({ selectorMatches: '.tp-map-popup-cover' })
    });
    loader.enhanceImageElement(remountedImg);
    assert.equal(remountedImg.dataset.progTimedOut, '1');
    assert.equal(remountedImg.classList.contains('is-fallback'), true);
    assert.equal(remountedImg.src, loader.getFallbackImageDataUri('place'));

    // text_only skips external fetch and restores on balanced
    loader.setImageQualityMode('text_only');
    const img = createMockImage({
        src: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Bridge.jpg/1280px-Bridge.jpg',
        parentElement: createMockElement({ selectorMatches: '.tp-map-popup-cover' })
    });
    loader.enhanceImageElement(img);
    assert.equal(img.dataset.progTextOnly, '1');
    assert.equal(img.src, loader.getFallbackImageDataUri('place'));
    assert.equal(img.dataset.origSrc, 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Bridge.jpg/1280px-Bridge.jpg');

    loader.setImageQualityMode('balanced');
    loader.reapplyImagePreferences({ querySelectorAll: () => [img] });
    assert.equal(img.dataset.progTextOnly, undefined);
    assert.equal(img.src, 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Bridge.jpg/330px-Bridge.jpg');

    const detailImg = createMockImage({
        src: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Detail.jpg/1280px-Detail.jpg'
    });
    detailImg.closest = sel => (sel.includes('.tp-map-popup-cover') ? {} : null);
    loader.enhanceImageElement(detailImg);
    assert.equal(detailImg.src, 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Detail.jpg/960px-Detail.jpg');
});

test('image-progressive-loader skips fade-in for cached images, protects LCP, applies LQIP, and excludes map tiles/tiny icons', () => {
    const cachedImg = createMockImage({ src: 'https://static.example.com/cached.jpg', complete: true, naturalWidth: 640 });
    loader.enhanceImageElement(cachedImg);
    assert.equal(cachedImg.classList.contains('is-loaded'), true);
    assert.equal(cachedImg.classList.contains('is-instant'), true);
    assert.equal(cachedImg.classList.contains('is-loading'), false);

    const heroImg = createMockImage({ src: 'https://static.example.com/hero.jpg', fetchpriority: 'high' });
    heroImg.setAttribute('loading', 'lazy');
    loader.enhanceImageElement(heroImg);
    assert.equal(heroImg.classList.contains('is-lcp-priority'), true);
    assert.equal(heroImg.getAttribute('loading'), null);
    assert.equal(heroImg.decoding, 'sync');

    // 2-layer LQIP backdrop
    const host = createMockElement({ selectorMatches: '.tp-map-popup-cover' });
    const lqipImg = createMockImage({
        src: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Pagoda.jpg/640px-Pagoda.jpg',
        parentElement: host
    });
    lqipImg.closest = sel => (sel.includes('.tp-map-popup-cover') ? {} : null);
    loader.enhanceImageElement(lqipImg);
    assert.equal(host.classList.contains('has-lqip'), true);
    assert.match(host.style.getPropertyValue('--tp-lqip-url'), /60px-Pagoda\.jpg/);
    lqipImg.naturalWidth = 640;
    lqipImg.complete = true;
    lqipImg.emit('load');
    assert.equal(host.classList.contains('has-lqip'), false);
    assert.equal(host.style.getPropertyValue('--tp-lqip-url'), '');

    // 404 blacklist prevents redundant re-fetches
    const brokenImg = createMockImage({ src: 'https://static.example.com/broken-404.jpg', alt: 'Quán bún bò' });
    loader.enhanceImageElement(brokenImg);
    brokenImg.emit('error');
    assert.equal(loader.isFailedImageUrl('https://static.example.com/broken-404.jpg'), true);
    assert.equal(brokenImg.src, loader.getFallbackImageDataUri('food'));

    const retryImg = createMockImage({ src: 'https://static.example.com/broken-404.jpg', alt: 'Sân bay Nội Bài' });
    loader.enhanceImageElement(retryImg);
    assert.equal(retryImg.dataset.progFailed, '1');
    assert.equal(retryImg.src, loader.getFallbackImageDataUri('flight'));

    // Map tiles and tiny icons excluded
    const tileImg = createMockImage({ src: 'https://tile.openstreetmap.org/12/1/1.png' });
    tileImg.classList.add('leaflet-tile');
    loader.enhanceImageElement(tileImg);
    assert.equal(tileImg.classList.contains('tp-prog-img'), false);

    const tinyIcon = createMockImage({ src: 'https://example.com/icon.png' });
    tinyIcon.setAttribute('width', '16');
    assert.equal(fallbackMod.shouldSkipProgressiveImage(tinyIcon), true);

    // Destination cover SVG variants
    assert.match(fallbackMod.getDestinationCoverDataUri('shanghai'), /^data:image\/svg\+xml/);
    assert.match(fallbackMod.getDestinationCoverDataUri('danang'), /^data:image\/svg\+xml/);
    assert.match(fallbackMod.getDestinationCoverDataUri('default'), /^data:image\/svg\+xml/);
    assert.equal(fallbackMod.isFallbackDataUri(''), false);
});
