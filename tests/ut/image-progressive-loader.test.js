const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const esbuild = require('esbuild');

const ROOT = path.resolve(__dirname, '..', '..');

function loadLoaderModule() {
    const abs = path.join(ROOT, 'src/common/ui/image-progressive-loader.ts');
    const out = esbuild.buildSync({
        entryPoints: [abs],
        bundle: true,
        platform: 'node',
        format: 'cjs',
        write: false
    });
    const mod = { exports: {} };
    const fn = new Function('require', 'module', 'exports', out.outputFiles[0].text);
    fn(require, mod, mod.exports);
    return mod.exports;
}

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

function createMockImage({ src = 'https://example.com/photo.jpg', complete = false, naturalWidth = 0, parentElement = null, isHotel = false, alt = 'Test place', fetchpriority = '' } = {}) {
    const attrs = new Map();
    if (src) attrs.set('src', src);
    if (fetchpriority) attrs.set('fetchpriority', fetchpriority);
    const listeners = new Map();
    const img = {
        src,
        alt,
        className: '',
        complete,
        naturalWidth,
        hidden: false,
        decoding: '',
        loading: '',
        dataset: {},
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
    return img;
}

test('image-progressive-loader applies blur/shimmer loading state and transitions to .is-loaded on load', () => {
    const loader = loadLoaderModule();
    const host = createMockElement({ selectorMatches: '.tp-map-popup-cover' });
    const img = createMockImage({ parentElement: host, complete: false, naturalWidth: 0 });

    loader.enhanceImageElement(img);
    assert.equal(img.classList.contains('tp-prog-img'), true);
    assert.equal(img.classList.contains('is-loading'), true);
    assert.equal(img.classList.contains('is-loaded'), false);
    assert.equal(host.classList.contains('tp-img-skeleton'), true);
    assert.equal(img.decoding, 'async');
    assert.equal(img.loading, 'lazy');

    img.naturalWidth = 640;
    img.complete = true;
    img.emit('load');
    assert.equal(img.classList.contains('is-loaded'), true);
    assert.equal(img.classList.contains('is-loading'), false);
    assert.equal(host.classList.contains('tp-img-skeleton'), false);
});

test('image-progressive-loader switches to place/hotel SVG fallback immediately on error', () => {
    const loader = loadLoaderModule();
    const host = createMockElement({ selectorMatches: '.tp-hotel-media' });
    const hotelImg = createMockImage({ parentElement: host, isHotel: true, complete: false, naturalWidth: 0 });

    loader.enhanceImageElement(hotelImg);
    hotelImg.emit('error');
    assert.equal(hotelImg.classList.contains('is-fallback'), true);
    assert.equal(hotelImg.classList.contains('is-loaded'), true);
    assert.equal(hotelImg.classList.contains('is-loading'), false);
    assert.equal(host.classList.contains('tp-img-skeleton'), false);
    assert.equal(hotelImg.src, loader.getFallbackImageDataUri('hotel'));

    const placeImg = createMockImage({ src: 'https://example.com/place-photo.jpg', parentElement: null, isHotel: false, complete: false, naturalWidth: 0 });
    loader.enhanceImageElement(placeImg);
    assert.equal(placeImg.classList.contains('is-standalone'), true);
    placeImg.emit('error');
    assert.equal(placeImg.classList.contains('is-fallback'), true);
    assert.equal(placeImg.classList.contains('is-loaded'), true);
    assert.equal(placeImg.src, loader.getFallbackImageDataUri('place'));
});

test('image-progressive-loader cancels hung images after timeout and displays default SVG fallback', async () => {
    const loader = loadLoaderModule();
    assert.equal(loader.DEFAULT_IMAGE_LOAD_TIMEOUT_MS, 5000);
    const prevTimeout = loader.getImageLoadTimeoutMs();
    loader.setImageLoadTimeoutMs(40);
    try {
        const host = createMockElement({ selectorMatches: '.tp-map-popup-cover' });
        const hangingImg = createMockImage({
            src: 'https://slow.example.com/never-responds.jpg',
            parentElement: host,
            complete: false,
            naturalWidth: 0
        });
        hangingImg.dataset.fallbackSrc = 'https://slow.example.com/also-hung.jpg';

        loader.enhanceImageElement(hangingImg);
        assert.equal(hangingImg.classList.contains('is-loading'), true);
        assert.equal(host.classList.contains('tp-img-skeleton'), true);

        await new Promise(resolve => setTimeout(resolve, 90));

        assert.equal(hangingImg.dataset.progTimedOut, '1');
        assert.equal(hangingImg.classList.contains('is-loading'), false);
        assert.equal(host.classList.contains('tp-img-skeleton'), false);
        assert.equal(hangingImg.classList.contains('is-fallback'), true);
        assert.equal(hangingImg.classList.contains('is-loaded'), true);
        assert.match(hangingImg.src, /^data:image\/svg\+xml;charset=utf-8,/);
        assert.equal(hangingImg.src, loader.getFallbackImageDataUri('place'));

        // Re-mounted <img> with the same timed-out URL immediately falls back without waiting again.
        const remountedImg = createMockImage({
            src: 'https://slow.example.com/never-responds.jpg',
            parentElement: createMockElement({ selectorMatches: '.tp-map-popup-cover' }),
            complete: false,
            naturalWidth: 0
        });
        loader.enhanceImageElement(remountedImg);
        assert.equal(remountedImg.dataset.progTimedOut, '1');
        assert.equal(remountedImg.classList.contains('is-loading'), false);
        assert.equal(remountedImg.classList.contains('is-fallback'), true);
        assert.equal(remountedImg.classList.contains('is-loaded'), true);
        assert.equal(remountedImg.src, loader.getFallbackImageDataUri('place'));
    } finally {
        loader.setImageLoadTimeoutMs(prevTimeout);
    }
});

test('image-progressive-loader skips external fetch in text_only mode and restores on balanced', () => {
    const loader = loadLoaderModule();
    const prevQuality = loader.getImageQualityMode();
    try {
        loader.setImageQualityMode('text_only');
        const img = createMockImage({
            src: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Bridge.jpg/1280px-Bridge.jpg',
            parentElement: createMockElement({ selectorMatches: '.tp-map-popup-cover' }),
            complete: false,
            naturalWidth: 0
        });
        loader.enhanceImageElement(img);
        assert.equal(img.dataset.progTextOnly, '1');
        assert.equal(img.classList.contains('is-fallback'), true);
        assert.equal(img.classList.contains('is-loaded'), true);
        assert.equal(img.src, loader.getFallbackImageDataUri('place'));
        assert.equal(img.dataset.origSrc, 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Bridge.jpg/1280px-Bridge.jpg');

        loader.setImageQualityMode('balanced');
        loader.reapplyImagePreferences({ querySelectorAll: () => [img] });
        assert.equal(img.dataset.progTextOnly, undefined);
        assert.equal(img.src, 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Bridge.jpg/320px-Bridge.jpg');

        const detailImg = createMockImage({
            src: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Detail.jpg/1280px-Detail.jpg',
            complete: false,
            naturalWidth: 0
        });
        detailImg.closest = sel => (sel.includes('.tp-map-popup-cover') ? {} : null);
        loader.enhanceImageElement(detailImg);
        assert.equal(detailImg.src, 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Detail.jpg/640px-Detail.jpg');
    } finally {
        loader.setImageQualityMode(prevQuality);
    }
});

test('image-progressive-loader skips fade-in for cached images and protects above-the-fold LCP', () => {
    const loader = loadLoaderModule();
    const cachedImg = createMockImage({ src: 'https://static.example.com/cached.jpg', complete: true, naturalWidth: 640 });
    loader.enhanceImageElement(cachedImg);
    assert.equal(cachedImg.classList.contains('is-loaded'), true);
    assert.equal(cachedImg.classList.contains('is-instant'), true);
    assert.equal(cachedImg.classList.contains('is-loading'), false);
    assert.equal(cachedImg.classList.contains('has-lqip'), false);

    const heroImg = createMockImage({ src: 'https://static.example.com/hero.jpg', complete: false, naturalWidth: 0, fetchpriority: 'high' });
    heroImg.setAttribute('loading', 'lazy');
    loader.enhanceImageElement(heroImg);
    assert.equal(heroImg.classList.contains('is-lcp-priority'), true);
    assert.equal(heroImg.getAttribute('loading'), null);
    assert.equal(heroImg.decoding, 'sync');
});

test('image-progressive-loader applies 2-layer LQIP backdrop while loading and blacklists failed 404 URLs', () => {
    const loader = loadLoaderModule();
    loader.resetProgressiveImageCache();
    const host = createMockElement({ selectorMatches: '.tp-map-popup-cover' });
    const lqipImg = createMockImage({
        src: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Pagoda.jpg/640px-Pagoda.jpg',
        parentElement: host,
        complete: false,
        naturalWidth: 0
    });
    lqipImg.closest = sel => (sel.includes('.tp-map-popup-cover') ? {} : null);
    loader.enhanceImageElement(lqipImg);
    assert.equal(host.classList.contains('has-lqip'), true);
    assert.match(host.style.getPropertyValue('--tp-lqip-url'), /56px-Pagoda\.jpg/);

    lqipImg.naturalWidth = 640;
    lqipImg.complete = true;
    lqipImg.emit('load');
    assert.equal(host.classList.contains('has-lqip'), false);
    assert.equal(host.style.getPropertyValue('--tp-lqip-url'), '');

    // 404 blacklist + category SVG fallback (food / flight / play)
    const foodImg = createMockImage({ src: 'https://static.example.com/broken-404.jpg', alt: 'Quán bún bò', complete: false });
    foodImg.dataset.placeCat = 'food';
    loader.enhanceImageElement(foodImg);
    foodImg.emit('error');
    assert.equal(loader.isFailedImageUrl('https://static.example.com/broken-404.jpg'), true);
    assert.equal(foodImg.src, loader.getFallbackImageDataUri('food'));

    const retryImg = createMockImage({ src: 'https://static.example.com/broken-404.jpg', alt: 'Chuyến bay', complete: false });
    retryImg.dataset.placeCat = 'flight';
    loader.enhanceImageElement(retryImg);
    assert.equal(retryImg.dataset.progFailed, '1');
    assert.equal(retryImg.classList.contains('is-loading'), false);
    assert.equal(retryImg.src, loader.getFallbackImageDataUri('flight'));

    // Map tiles excluded
    const tileImg = createMockImage({ src: 'https://tile.openstreetmap.org/12/1/1.png', complete: false });
    tileImg.classList.add('leaflet-tile');
    loader.enhanceImageElement(tileImg);
    assert.equal(tileImg.classList.contains('tp-prog-img'), false);
    const glCanvas = createMockImage({ src: 'https://tile.example.com/x.png', complete: false });
    glCanvas.classList.add('maplibregl-canvas');
    loader.enhanceImageElement(glCanvas);
    assert.equal(glCanvas.classList.contains('tp-prog-img'), false);
});
