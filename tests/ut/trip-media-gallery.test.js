'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '..', '..');

let galleryMod;
let fallbackMod;
let loaderMod;
let origTimeout;
let origQuality;

test.before(async () => {
    galleryMod = await loadTsModule(path.join(ROOT, 'src/common/ui/trip-media-gallery.ts'));
    fallbackMod = await loadTsModule(path.join(ROOT, 'src/common/ui/image-fallback.helper.ts'));
    loaderMod = await loadTsModule(path.join(ROOT, 'src/common/ui/image-progressive-loader.ts'));
    origTimeout = loaderMod.getImageLoadTimeoutMs();
    origQuality = loaderMod.getImageQualityMode();
});

test.afterEach(() => {
    loaderMod.setImageLoadTimeoutMs(origTimeout);
    loaderMod.setImageQualityMode(origQuality);
    loaderMod.resetProgressiveImageCache();
});

function createClassList(initial = []) {
    const set = new Set(initial);
    return {
        add: (...names) => names.forEach(n => set.add(n)),
        remove: (...names) => names.forEach(n => set.delete(n)),
        toggle: (name, force) => {
            const on = force === undefined ? !set.has(name) : Boolean(force);
            if (on) set.add(name); else set.delete(name);
            return on;
        },
        contains: name => set.has(name)
    };
}

function createNode(tag, { attrs = {}, dataset = {}, classes = [] } = {}) {
    const attrMap = new Map(Object.entries(attrs));
    const listeners = new Map();
    const node = {
        tagName: tag.toUpperCase(),
        hidden: false,
        complete: false,
        naturalWidth: 0,
        textContent: '',
        dataset: { ...dataset },
        classList: createClassList(classes),
        get src() { return attrMap.get('src') || ''; },
        set src(v) { attrMap.set('src', String(v)); },
        getAttribute: k => (attrMap.has(k) ? attrMap.get(k) : null),
        setAttribute: (k, v) => { attrMap.set(k, String(v)); },
        hasAttribute: k => attrMap.has(k),
        removeAttribute: k => { attrMap.delete(k); },
        addEventListener: (type, cb, opts) => {
            if (opts?.signal?.aborted) return;
            if (!listeners.has(type)) listeners.set(type, new Set());
            listeners.get(type).add(cb);
            opts?.signal?.addEventListener?.('abort', () => listeners.get(type)?.delete(cb), { once: true });
        },
        removeEventListener: (type, cb) => { listeners.get(type)?.delete(cb); },
        emit: (type, ev = {}) => {
            for (const cb of [...(listeners.get(type) || [])]) cb(ev);
        }
    };
    return node;
}

function mountGalleryHost({ topic, images, timeoutMs, activeIndex = 0 }) {
    const el = new galleryMod.TripMediaGalleryElement();
    const attrs = new Map([
        ['topic', topic],
        ['images-json', JSON.stringify(images)],
        ['active-index', String(activeIndex)],
        ['max-thumbs', '4'],
        ['variant', 'popup'],
        ['no-photo-label', 'Chưa có ảnh thực tế']
    ]);
    if (timeoutMs !== undefined) attrs.set('timeout-ms', String(timeoutMs));

    const stageSkel = createNode('trip-skeleton-player', { classes: ['tp-skel-player', 'is-stage'] });
    const stage = createNode('div', { classes: ['tp-mg-stage', 'tp-img-skeleton'] });
    stage.querySelector = sel => (sel === 'trip-skeleton-player' ? stageSkel : null);
    const mainImg = createNode('img', { classes: ['tp-mg-main-img', 'is-loading'] });
    const caption = createNode('div', { classes: ['tp-mg-fallback-caption'] });
    caption.hidden = true;
    const captionText = createNode('span', { classes: ['tp-mg-fallback-text'] });
    const prevBtn = createNode('button');
    const nextBtn = createNode('button');
    const countEl = createNode('span');
    const thumbsWrap = createNode('div');
    const thumbBtns = [];
    const thumbImgs = [];

    for (let i = 0; i < images.length; i++) {
        const thumbSkel = createNode('trip-skeleton-player', { classes: ['tp-skel-player', 'is-thumb'] });
        const btn = createNode('button', { dataset: { mgThumbIdx: String(i), thumbState: 'loading' }, classes: ['tp-mg-thumb', 'tp-img-skeleton'] });
        btn.querySelector = sel => (sel === 'trip-skeleton-player' ? thumbSkel : null);
        btn._skel = thumbSkel;
        const img = createNode('img', { dataset: { mgThumbImg: String(i) } });
        thumbBtns.push(btn);
        thumbImgs.push(img);
    }

    const hostListeners = new Map();
    const dispatched = [];
    Object.assign(el, {
        getAttribute: k => (attrs.has(k) ? attrs.get(k) : null),
        setAttribute: (k, v) => { attrs.set(k, String(v)); },
        removeAttribute: k => { attrs.delete(k); },
        addEventListener: (type, cb, opts) => {
            if (!hostListeners.has(type)) hostListeners.set(type, new Set());
            hostListeners.get(type).add(cb);
            opts?.signal?.addEventListener?.('abort', () => hostListeners.get(type)?.delete(cb), { once: true });
        },
        dispatchEvent: ev => { dispatched.push(ev); return true; },
        querySelector: sel => {
            if (sel === '[data-mg-stage]') return stage;
            if (sel === '[data-mg-main]') return mainImg;
            if (sel === '[data-mg-fallback-caption]') return caption;
            if (sel === '.tp-mg-fallback-text') return captionText;
            if (sel === '[data-mg-thumbs]') return thumbsWrap;
            if (sel === '[data-mg-count]') return countEl;
            const thumbBtnM = /^\[data-mg-thumb-idx="(\d+)"\]$/.exec(sel);
            if (thumbBtnM) return thumbBtns[Number(thumbBtnM[1])] || null;
            const thumbImgM = /^\[data-mg-thumb-img="(\d+)"\]$/.exec(sel);
            if (thumbImgM) return thumbImgs[Number(thumbImgM[1])] || null;
            return null;
        },
        querySelectorAll: sel => {
            if (sel.includes('[data-mg-prev]')) return [prevBtn, nextBtn, countEl];
            if (sel === '[data-mg-thumb-idx]') return thumbBtns;
            return [];
        }
    });

    el.connectedCallback();
    return { el, stage, stageSkel, mainImg, caption, prevBtn, nextBtn, countEl, thumbsWrap, thumbBtns, thumbImgs, dispatched };
}

test('4 topic inline vector placeholders stay under 10KB total and have zero external URLs', () => {
    const topics = ['hotel', 'food', 'attraction', 'transport'];
    let totalBytes = 0;
    const seen = new Set();
    for (const topic of topics) {
        const uri = fallbackMod.getTopicPlaceholderDataUri(topic);
        assert.match(uri, /^data:image\/svg\+xml;charset=utf-8,/);
        assert.ok(!/https?:\/\/(?!www\.w3\.org\/2000\/svg)/i.test(decodeURIComponent(uri)), `${topic} SVG must not call external network`);
        seen.add(uri);
        totalBytes += Buffer.byteLength(uri, 'utf8');
    }
    assert.equal(seen.size, 4, 'All 4 topic placeholders must be distinct vector illustrations');
    assert.ok(totalBytes < 10240, `Total 4-topic SVG payload (${totalBytes}B) must stay < 10KB`);
    assert.equal(fallbackMod.normalizeMediaTopic('play'), 'attraction');
    assert.equal(fallbackMod.normalizeMediaTopic('station'), 'transport');
    assert.equal(fallbackMod.normalizeMediaTopic('airport'), 'transport');
    assert.equal(fallbackMod.normalizeMediaTopic('dining'), 'food');
    assert.equal(fallbackMod.normalizeMediaTopic('stay'), 'hotel');
});

test('<trip-media-gallery> covers loading->loaded and prunes failed/excess thumbnails cleanly', () => {
    const urls = [
        'https://img.example.com/a1.jpg',
        'https://img.example.com/a2.jpg',
        'https://img.example.com/a3.jpg',
        'https://img.example.com/a4.jpg'
    ];
    const h = mountGalleryHost({ topic: 'attraction', images: urls, timeoutMs: 200 });
    assert.equal(h.el.getState(), 'loading');
    assert.equal(h.el.getAttribute('aria-busy'), 'true');
    assert.equal(h.stage.classList.contains('tp-img-skeleton'), true);

    // Slide 0 loads -> transitions to loaded state with crossfade
    h.mainImg.naturalWidth = 800;
    h.mainImg.emit('load');
    assert.equal(h.el.getState(), 'loaded');
    assert.equal(h.el.getAttribute('aria-busy'), 'false');
    assert.equal(h.stage.classList.contains('tp-img-skeleton'), false);
    assert.equal(h.stageSkel.hidden, true, 'Stage skeleton player hides when loaded');
    assert.equal(h.mainImg.classList.contains('is-loaded'), true);

    // Slides 1, 2, 3 fail -> pruned; only 1 valid slide remains -> entire thumb strip & nav hidden
    h.thumbImgs[1].emit('error');
    h.thumbImgs[2].emit('error');
    assert.equal(h.countEl.textContent, '1/2');
    assert.equal(h.thumbsWrap.hidden, false);
    h.thumbImgs[3].emit('error');
    assert.equal(h.el.getVisibleSlideCount(), 1);
    assert.equal(h.thumbBtns[1].hidden, true);
    assert.equal(h.thumbBtns[2].hidden, true);
    assert.equal(h.thumbBtns[3].hidden, true);
    assert.equal(h.thumbsWrap.hidden, true, 'Thumbnail strip must hide when <= 1 valid photo remains');
    assert.equal(h.prevBtn.hidden, true);
    assert.equal(h.nextBtn.hidden, true);
    h.el.disconnectedCallback();
});

test('<trip-media-gallery> transitions loading -> timeout -> topic placeholder for all 4 topics', async () => {
    loaderMod.setImageLoadTimeoutMs(30);
    const topics = ['hotel', 'food', 'attraction', 'transport'];

    for (const topic of topics) {
        const h = mountGalleryHost({
            topic,
            images: [`https://hang.example.com/${topic}-1.jpg`, `https://hang.example.com/${topic}-2.jpg`]
        });
        assert.equal(h.el.getState(), 'loading', `${topic}: starts in loading`);
        assert.equal(h.el.getAttribute('aria-busy'), 'true');

        await new Promise(resolve => setTimeout(resolve, 60));

        assert.equal(h.el.getState(), 'fallback', `${topic}: times out into fallback`);
        assert.equal(h.el.getAttribute('aria-busy'), 'false');
        assert.equal(h.stage.classList.contains('tp-img-skeleton'), false);
        assert.equal(h.stageSkel.hidden, true, `${topic}: skeleton hides when switching to placeholder`);
        assert.equal(h.stage.classList.contains('is-fallback'), true);
        assert.equal(h.mainImg.src, fallbackMod.getTopicPlaceholderDataUri(topic));
        assert.equal(h.mainImg.dataset.topicPlaceholder, topic);
        assert.equal(h.caption.hidden, false, `${topic}: shows subtle no-real-photo caption`);
        assert.equal(h.thumbsWrap.hidden, true, `${topic}: hides broken thumbnail strip in fallback`);
        assert.equal(h.prevBtn.hidden, true);
        assert.equal(h.nextBtn.hidden, true);
        h.el.disconnectedCallback();
    }
});

test('<trip-media-gallery> enters immediate topic fallback when images are empty or text_only mode is enabled', () => {
    const topics = ['hotel', 'food', 'attraction', 'transport'];
    for (const topic of topics) {
        const emptyHost = mountGalleryHost({ topic, images: [] });
        assert.equal(emptyHost.el.getState(), 'fallback');
        assert.equal(emptyHost.el.getAttribute('aria-busy'), 'false');
        assert.equal(emptyHost.mainImg.src, fallbackMod.getTopicPlaceholderDataUri(topic));
        assert.equal(emptyHost.caption.hidden, false);
        assert.equal(emptyHost.thumbsWrap.hidden, true);
        emptyHost.el.disconnectedCallback();
    }

    loaderMod.setImageQualityMode('text_only');
    const textOnlyHost = mountGalleryHost({ topic: 'food', images: ['https://img.example.com/pho.jpg'] });
    assert.equal(textOnlyHost.el.getState(), 'fallback');
    assert.equal(textOnlyHost.mainImg.src, fallbackMod.getTopicPlaceholderDataUri('food'));
    textOnlyHost.el.disconnectedCallback();

    const ssrHtml = galleryMod.renderTripMediaGallery({
        topic: 'hotel', images: [], alt: 'Grand Hotel', aspect: '16/10',
        noPhotoLabel: 'Chưa có ảnh thực tế', topicLabel: 'Lưu trú', prevLabel: 'Trước', nextLabel: 'Sau'
    });
    assert.ok(ssrHtml.includes('<trip-media-gallery') && ssrHtml.includes('state="fallback"') && ssrHtml.includes('Chưa có ảnh thực tế') && ssrHtml.includes('data-topic-placeholder="hotel"'));

    const popupFallbackHtml = galleryMod.renderTripMediaGallery({
        topic: 'food', images: ['/local/a.jpg', 'https://img.example.com/b.jpg'],
        alt: 'Bún bò', noPhotoLabel: 'Chưa có ảnh thực tế', prevLabel: 'Trước', nextLabel: 'Sau'
    });
    assert.ok(popupFallbackHtml.includes('state="fallback"') && popupFallbackHtml.includes('data-popup-thumb-idx="0"'));

    loaderMod.setImageQualityMode('balanced');
    const dialogHtml = galleryMod.renderTripMediaGallery({
        topic: 'hotel', images: ['', 'https://img.example.com/h1.jpg', 'https://img.example.com/h1.jpg', 'https://img.example.com/h2.jpg', 'https://img.example.com/h3.jpg'],
        alt: 'Grand Hotel', aspect: '16/10', variant: 'dialog', thumbLabels: ['Lobby', 'Room'], maxThumbs: 2,
        openGalleryHotelId: 'ht-1', prevButtonId: 'btn-gallery-prev', nextButtonId: 'btn-gallery-next',
        noPhotoLabel: 'Chưa có ảnh thực tế', loadingLabel: 'Đang tải…', prevLabel: 'Trước', nextLabel: 'Sau'
    });
    assert.ok(dialogHtml.includes('<trip-skeleton-player') && dialogHtml.includes('id="btn-gallery-prev"') && dialogHtml.includes('data-open-gallery-id="ht-1"') && dialogHtml.includes('tp-gallery-thumb-lbl'));

    const popupLoadingHtml = galleryMod.renderTripMediaGallery({
        topic: 'attraction', images: ['/local/c.jpg', 'https://img.example.com/d.jpg'],
        alt: 'Cầu Rồng', openGalleryHotelId: 'ht-2', photoCountLabel: 'ảnh', thumbsAriaLabel: 'Thư viện ảnh',
        noPhotoLabel: 'Chưa có ảnh thực tế', prevLabel: 'Trước', nextLabel: 'Sau'
    });
    assert.ok(popupLoadingHtml.includes('state="loading"') && popupLoadingHtml.includes('2 ảnh'));
    assert.ok(galleryMod.renderTripMediaGallery({
        topic: 'attraction', images: ['/local/c.jpg', 'https://img.example.com/d.jpg'],
        alt: 'Cầu Rồng', noPhotoLabel: 'Chưa có ảnh thực tế', prevLabel: 'Trước', nextLabel: 'Sau'
    }).includes('1/2'));
    assert.ok(galleryMod.renderTripMediaGallery({ topic: 'food', images: null, alt: 'Empty', openGalleryHotelId: 'ht-0', noPhotoLabel: 'No', prevLabel: 'P', nextLabel: 'N' }).includes('state="fallback"'));
    const navHost = mountGalleryHost({ topic: 'hotel', images: ['https://img.example.com/n1.jpg', 'https://img.example.com/n2.jpg'], timeoutMs: 300 });
    navHost.mainImg.naturalWidth = 640; navHost.mainImg.emit('load');
    navHost.thumbImgs[1].naturalWidth = 640; navHost.thumbImgs[1].emit('load');
    navHost.el.selectSlide(1);
    assert.equal(navHost.countEl.textContent, '2/2');
    assert.equal(navHost.dispatched.length, 1);
    navHost.el.attributeChangedCallback('no-photo-label', 'old', 'No photo');
    navHost.el.attributeChangedCallback('active-index', '1', '0');
    assert.equal(navHost.countEl.textContent, '1/2');
    navHost.el.reloadFromPreferences();
    navHost.el.disconnectedCallback();
});
