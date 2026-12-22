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

function createMockElement({ selectorMatches = '', isHotelContext = false, childElementCount = 1, textContent = '' } = {}) {
    return {
        classList: createClassList(),
        childElementCount,
        textContent,
        matches: sel => Boolean(selectorMatches && sel.split(',').map(s => s.trim()).includes(selectorMatches)),
        closest: sel => (isHotelContext && sel.includes('.tp-hotel-card') ? {} : null)
    };
}

function createMockImage({ src = 'https://example.com/photo.jpg', complete = false, naturalWidth = 0, parentElement = null, isHotel = false, alt = 'Test place' } = {}) {
    const attrs = new Map();
    if (src) attrs.set('src', src);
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
        parentElement,
        classList: createClassList(),
        hasAttribute: name => attrs.has(name),
        getAttribute: name => (attrs.has(name) ? attrs.get(name) : null),
        setAttribute: (name, val) => { attrs.set(name, String(val)); },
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

    const placeImg = createMockImage({ parentElement: null, isHotel: false, complete: false, naturalWidth: 0 });
    loader.enhanceImageElement(placeImg);
    assert.equal(placeImg.classList.contains('is-standalone'), true);
    placeImg.emit('error');
    assert.equal(placeImg.classList.contains('is-fallback'), true);
    assert.equal(placeImg.classList.contains('is-loaded'), true);
    assert.equal(placeImg.src, loader.getFallbackImageDataUri('place'));
});

test('image-progressive-loader cancels hung images after timeout and displays default SVG fallback', async () => {
    const loader = loadLoaderModule();
    assert.equal(loader.DEFAULT_IMAGE_LOAD_TIMEOUT_MS, 6000);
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
