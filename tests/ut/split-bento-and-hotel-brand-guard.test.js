'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const shanghaiData = require(path.join(ROOT, 'server/shanghai-data.js'));

let relMod, queryMod, hotelCard, hotelPopup, drawerMod, drawerRenderer, galleryMod, loaderMod, i18nMod, splitDrawer, origDoc;

test.before(async () => {
    origDoc = global.document;
    [relMod, queryMod, hotelCard, hotelPopup, drawerMod, drawerRenderer, galleryMod, loaderMod, i18nMod, splitDrawer] = await Promise.all([
        loadTsModule(path.join(ROOT, 'src/common/ui/place-image-relevance.helper.ts')),
        loadTsModule(path.join(ROOT, 'src/common/ui/place-image-query.helper.ts')),
        loadTsModule(path.join(ROOT, 'src/features/hotel/ui/hotel-card.renderer.ts')),
        loadTsModule(path.join(ROOT, 'src/features/hotel/ui/hotel-map-popup.renderer.ts')),
        loadTsModule(path.join(ROOT, 'src/common/ui/trip-place-detail-drawer.ts')),
        loadTsModule(path.join(ROOT, 'src/common/ui/trip-place-detail-drawer.renderer.ts')),
        loadTsModule(path.join(ROOT, 'src/common/ui/trip-media-gallery.ts')),
        loadTsModule(path.join(ROOT, 'src/common/ui/image-progressive-loader.ts')),
        loadTsModule(path.join(ROOT, 'src/core/i18n/index.ts')),
        loadTsModule(path.join(ROOT, 'src/features/itinerary/ui/bindings/bind-split-drawer.helper.ts'))
    ]);
});

test.afterEach(() => {
    global.document = origDoc;
    loaderMod.setImageQualityMode('balanced');
    loaderMod.resetProgressiveImageCache();
    i18nMod.setLanguage('vi');
});

function mkClassList(init = []) {
    const s = new Set(init);
    return {
        add: (...c) => c.forEach(x => s.add(x)),
        remove: (...c) => c.forEach(x => s.delete(x)),
        toggle: (c, f) => { const on = f === undefined ? !s.has(c) : Boolean(f); if (on) s.add(c); else s.delete(c); return on; },
        contains: c => s.has(c)
    };
}

function mkNode(tag, { attrs = {}, dataset = {}, classes = [] } = {}) {
    const attrMap = new Map(Object.entries(attrs));
    const listeners = new Map();
    return {
        tagName: tag.toUpperCase(), hidden: false, complete: false, naturalWidth: 0, textContent: '',
        className: classes.join(' '), dataset: { ...dataset }, classList: mkClassList(classes),
        get src() { return attrMap.get('src') || ''; },
        set src(v) { attrMap.set('src', String(v)); },
        getAttribute: k => (attrMap.has(k) ? attrMap.get(k) : null),
        setAttribute: (k, v) => attrMap.set(k, String(v)),
        hasAttribute: k => attrMap.has(k),
        removeAttribute: k => attrMap.delete(k),
        addEventListener: (t, fn, o) => {
            if (o?.signal?.aborted) return;
            if (!listeners.has(t)) listeners.set(t, new Set());
            listeners.get(t).add(fn);
            o?.signal?.addEventListener?.('abort', () => listeners.get(t)?.delete(fn), { once: true });
        },
        removeEventListener: (t, fn) => listeners.get(t)?.delete(fn),
        emit: (t, ev = {}) => { for (const fn of [...(listeners.get(t) || [])]) fn(ev); }
    };
}

function mkDrawerModel(images, lang = 'vi') {
    return {
        id: 'ht-sh-5', kind: 'hotel', surface: 'hotels', category: 'hotel', categoryLabel: 'Khách sạn', lang,
        place: { name: 'Shanghai Jinjiang Metropolo East Nanjing Rd', address: 'No. 98 East Nanjing Road, Huangpu District, Shanghai, China', destination: 'Shanghai' },
        stars: '4★', ratingScore: '9.4', ratingScale: '10', images, amenities: ['Wi-Fi', 'Bồn tắm'], signatureItems: [], reviews: [], nearbyPlaces: [],
        pricePrimary: '2.410.000đ', canLocateOnMap: true, locateId: 'ht-sh-5',
        labels: {
            closeAria: 'Đóng', backLabel: 'Quay lại', viewOnMapLabel: 'Xem bản đồ', shareCopyLabel: 'Sao chép',
            nearbyTitle: 'Gần đây', nearbyEmpty: 'Chưa có', reviewsTitle: 'Đánh giá', amenitiesTitle: 'Tiện ích',
            priceCaption: 'Giá', noPhotoLabel: 'Chưa có ảnh thực tế', loadingPhotoLabel: 'Đang tải',
            topicLabel: 'Khách sạn', prevPhotoLabel: 'Ảnh trước', nextPhotoLabel: 'Ảnh sau', openGoogleMapsLabel: 'Google Maps'
        }
    };
}

test('UX Split View & Bento Grid: zero lightbox dialogs across hotel cards, map popup, and adaptive 0..7 photo Bento layouts', () => {
    const plan = { request: { destination: 'Thượng Hải', departDate: '2027-01-03', returnDate: '2027-01-07', days: 5, adults: 2, children: 0 } };
    const hotel = {
        id: 'ht-sh-5', name: 'Shanghai Jinjiang Metropolo East Nanjing Rd', area: 'The Bund',
        address: 'No. 98 East Nanjing Road, Huangpu District, Shanghai, China', stars: '4★', rating: '9.4/10',
        estimatedNightlyVnd: 2410000, totalEstimatedVnd: 9640000, reason: 'Near Metro Line 2',
        imageUrl: 'https://upload.wikimedia.org/Shanghai_Jinjiang_Metropolo_1.jpg',
        images: ['https://upload.wikimedia.org/Shanghai_Jinjiang_Metropolo_1.jpg', 'https://upload.wikimedia.org/Shanghai_Jinjiang_Metropolo_2.jpg']
    };
    const baseCtx = { activePhotoByHotel: {}, focusedHotelId: null, priceMode: 'group', nights: 4, rooms: 1, scaleHotelPrice: v => v, platform: 'desktop' };
    const listHtml = hotelCard.renderHotelGroupCard({ lead: hotel, siblings: [] }, plan, { ...baseCtx, shouldShowHotelMap: false });
    const splitHtml = hotelCard.renderHotelGroupCard({ lead: hotel, siblings: [] }, plan, { ...baseCtx, shouldShowHotelMap: true });
    const popupHtml = hotelPopup.renderHotelMapPopup(hotel, { isOfflineMode: false, destinationCity: 'Shanghai', priceDivisor: 1, lang: 'vi' });

    assert.ok(listHtml.includes('data-open-detail-hotel="ht-sh-5"'));
    for (const html of [listHtml, splitHtml, popupHtml]) {
        assert.equal(html.includes('data-open-gallery-id'), false);
        assert.equal(html.includes('tp-hotel-gallery-dialog'), false);
    }

    const imgList = n => Array.from({ length: n }, (_, i) => `https://upload.wikimedia.org/Shanghai_Jinjiang_Metropolo_${i + 1}.jpg`);
    const b0 = drawerRenderer.renderPlaceDetailDrawerMarkup(mkDrawerModel([]));
    assert.ok(b0.includes('tp-drawer-bento is-single is-count-1') && b0.includes('data-topic-placeholder="hotel"') && !b0.includes('tp-drawer-bento-tile'));
    const b1 = drawerRenderer.renderPlaceDetailDrawerMarkup(mkDrawerModel(imgList(1)));
    assert.ok(b1.includes('tp-drawer-bento is-single is-count-1') && !b1.includes('tp-drawer-bento-tile'));
    const b2 = drawerRenderer.renderPlaceDetailDrawerMarkup(mkDrawerModel(imgList(2)));
    assert.ok(b2.includes('tp-drawer-bento is-count-2') && b2.includes('is-tiles-1') && (b2.match(/data-drawer-bento-idx=/g) || []).length === 1);
    const b3 = drawerRenderer.renderPlaceDetailDrawerMarkup(mkDrawerModel(imgList(3)));
    assert.ok(b3.includes('tp-drawer-bento is-count-3') && b3.includes('is-tiles-2') && (b3.match(/data-drawer-bento-idx=/g) || []).length === 2);
    const b4 = drawerRenderer.renderPlaceDetailDrawerMarkup(mkDrawerModel(imgList(4)));
    assert.ok(b4.includes('tp-drawer-bento is-count-4') && b4.includes('is-span-wide') && (b4.match(/data-drawer-bento-idx=/g) || []).length === 3);
    const b5 = drawerRenderer.renderPlaceDetailDrawerMarkup(mkDrawerModel(imgList(5)));
    assert.ok(b5.includes('tp-drawer-bento is-count-5') && (b5.match(/data-drawer-bento-idx=/g) || []).length === 4 && !b5.includes('tp-drawer-bento-more'));
    const b7En = drawerRenderer.renderPlaceDetailDrawerMarkup(mkDrawerModel(imgList(7), 'en'));
    assert.ok(b7En.includes('+2 photos') && !b7En.includes('tp-hotel-gallery-dialog') && !b7En.includes('data-open-gallery-id'));
});

test('TripPlaceDetailDrawerElement Bento sync, TripMediaGalleryElement touch swipe & card photo cycle edges', async () => {
    const drawer = new drawerMod.TripPlaceDetailDrawerElement();
    const dListeners = new Map();
    const selectedSlides = [];
    const bentoEl = { className: 'tp-drawer-bento is-count-3' };
    const tile1 = mkNode('button', { dataset: { drawerBentoIdx: '1' }, classes: ['tp-drawer-bento-tile'] });
    const tile2 = mkNode('button', { dataset: { drawerBentoIdx: '2' }, classes: ['tp-drawer-bento-tile'] });
    const tileEmpty = mkNode('button', { classes: ['tp-drawer-bento-tile'] });
    const tiles = [tile1, tile2, tileEmpty];
    const gridEl = { className: 'tp-drawer-bento-grid is-tiles-2', removed: false, remove() { this.removed = true; }, querySelectorAll: () => tiles };
    tile1.remove = () => { tiles.splice(tiles.indexOf(tile1), 1); };
    tile2.remove = () => { tiles.splice(tiles.indexOf(tile2), 1); tiles.length = 0; };
    const img1 = mkNode('img');
    const img2 = mkNode('img');
    img1.closest = sel => (sel === '.tp-drawer-bento-tile' ? tile1 : (sel === '.tp-drawer-bento' ? bentoEl : (sel === '.tp-drawer-bento-grid' ? gridEl : null)));
    img2.closest = sel => (sel === '.tp-drawer-bento-tile' ? tile2 : (sel === '.tp-drawer-bento' ? bentoEl : (sel === '.tp-drawer-bento-grid' ? gridEl : null)));
    const galleryStub = { selectSlide: idx => selectedSlides.push(idx) };

    Object.assign(drawer, {
        dataset: { drawerSurface: 'hotels' },
        addEventListener: (t, fn, o) => {
            if (!dListeners.has(t)) dListeners.set(t, new Set());
            dListeners.get(t).add(fn);
            o?.signal?.addEventListener?.('abort', () => dListeners.get(t)?.delete(fn), { once: true });
        },
        dispatchEvent: () => true,
        querySelector: sel => (sel === 'trip-media-gallery' ? galleryStub : null),
        querySelectorAll: sel => (sel === '.tp-drawer-bento-tile img' ? [img1, img2] : (sel === '[data-drawer-bento-idx]' ? tiles : []))
    });
    drawer.connectedCallback();
    for (const fn of dListeners.get('click')) fn({ target: { closest: sel => (sel === '[data-drawer-bento-idx]' ? tile2 : null) }, stopPropagation: () => {} });
    assert.deepEqual(selectedSlides, [2]);
    assert.equal(tile2.classList.contains('is-active'), true);
    assert.equal(tile2.getAttribute('aria-pressed'), 'true');
    for (const fn of dListeners.get('tp:gallery-index')) { fn({ detail: 1 }); fn({}); }
    assert.equal(tile1.classList.contains('is-active'), false);
    const savedQsa = drawer.querySelectorAll;
    drawer.querySelectorAll = undefined;
    for (const fn of dListeners.get('tp:gallery-index')) fn({ detail: 0 });
    drawer.querySelectorAll = savedQsa;
    img1.emit('error'); assert.equal(bentoEl.className, 'tp-drawer-bento is-count-3');
    img2.emit('error'); assert.equal(gridEl.removed, true); assert.equal(bentoEl.className, 'tp-drawer-bento is-single is-count-1');
    drawer.disconnectedCallback();

    const gal = new galleryMod.TripMediaGalleryElement();
    const gListeners = new Map();
    const gAttrs = new Map([
        ['topic', 'hotel'], ['variant', 'dialog'], ['active-index', '0'], ['max-thumbs', '3'], ['data-hide-thumbs', '1'], ['timeout-ms', '20'],
        ['images-json', JSON.stringify(['https://img.test/a.jpg', 'https://img.test/b.jpg', 'https://img.test/c.jpg'])]
    ]);
    const mainImg = mkNode('img'), stage = mkNode('div'), thumbs = mkNode('div'), countEl = mkNode('span');
    const indices = [];
    Object.assign(gal, {
        getAttribute: k => (gAttrs.has(k) ? gAttrs.get(k) : null), setAttribute: (k, v) => gAttrs.set(k, String(v)),
        addEventListener: (t, fn, o) => {
            if (!gListeners.has(t)) gListeners.set(t, new Set());
            gListeners.get(t).add(fn);
            o?.signal?.addEventListener?.('abort', () => gListeners.get(t)?.delete(fn), { once: true });
        },
        dispatchEvent: ev => { indices.push(ev.detail); return true; },
        querySelector: sel => (sel === '[data-mg-main]' ? mainImg : (sel === '[data-mg-stage]' ? stage : (sel === '[data-mg-thumbs]' ? thumbs : (sel === '[data-mg-count]' ? countEl : null)))),
        querySelectorAll: () => []
    });
    gal.connectedCallback();
    mainImg.naturalWidth = 640; mainImg.emit('load');
    await new Promise(r => setTimeout(r, 35));
    assert.equal(gal.getVisibleSlideCount(), 3, 'Unselected Bento slides must not false-timeout behind data-hide-thumbs="1"');
    assert.equal(thumbs.hidden, true);
    const fire = (t, ev) => { for (const fn of gListeners.get(t) || []) fn(ev); };
    fire('touchend', { changedTouches: [{ clientX: 50 }] });
    fire('touchstart', { touches: [] });
    fire('touchstart', { touches: [{ clientX: 200 }] }); fire('touchend', { changedTouches: [] });
    fire('touchstart', { touches: [{ clientX: 200 }] }); fire('touchend', { changedTouches: [{ clientX: 180 }] });
    mainImg.complete = true; mainImg.naturalWidth = 640;
    fire('touchstart', { touches: [{ clientX: 200 }] }); fire('touchend', { changedTouches: [{ clientX: 140 }] });
    mainImg.complete = false;
    fire('touchstart', { touches: [{ clientX: 200 }] }); fire('touchend', { changedTouches: [{ clientX: 140 }] });
    fire('touchstart', { touches: [{ clientX: 100 }] }); fire('touchend', { changedTouches: [{ clientX: 160 }] });
    assert.deepEqual(indices, [1, 2, 1]);
    gal.disconnectedCallback();

    // handleCardPhotoCycleClick edge branches: missing wrap, single photo, invalid JSON, prev button, missing img/badge/hotelKey
    const vStub = { _activePhotoByHotel: {} };
    splitDrawer.handleCardPhotoCycleClick(vStub, { dataset: {}, hasAttribute: () => false, closest: () => null });
    splitDrawer.handleCardPhotoCycleClick(vStub, { dataset: {}, hasAttribute: () => false, closest: () => ({ dataset: { cardPhotos: '["only.jpg"]' } }) });
    splitDrawer.handleCardPhotoCycleClick(vStub, { dataset: {}, hasAttribute: () => false, closest: () => ({ dataset: { cardPhotos: '{bad' } }) });
    const prevWrap = { dataset: { cardPhotos: JSON.stringify(['', 'https://img.test/p2.jpg']), cardPhotoIdx: '' }, querySelector: () => null };
    splitDrawer.handleCardPhotoCycleClick(vStub, { dataset: { cardPhotoPrev: 'place:pl-1' }, hasAttribute: () => false, closest: () => prevWrap });
    assert.equal(prevWrap.dataset.cardPhotoIdx, '1');
    splitDrawer.handleCardPhotoCycleClick(vStub, { dataset: {}, hasAttribute: () => true, closest: () => prevWrap });
    assert.equal(prevWrap.dataset.cardPhotoIdx, '0');
    assert.deepEqual(vStub._activePhotoByHotel, {});
});

test('Case 6 (Shanghai Jinjiang Metropolo East Nanjing Rd): unique data, brand extraction, retail/street rejections & strict no-GPS gate', () => {
    const hotels = shanghaiData.buildShanghaiHotels({ departDate: '2027-01-03', returnDate: '2027-01-07', lang: 'vi' }, 4, 1);
    assert.equal(hotels.length, 13);
    const ht5 = hotels.find(h => h.id === 'ht-sh-5');
    assert.equal(ht5.name, 'Shanghai Jinjiang Metropolo East Nanjing Rd');
    assert.equal(ht5.addressEn, 'No. 98 East Nanjing Road, Huangpu District, Shanghai, China');
    assert.ok(ht5.addressLocal.includes('上海外滩南京路步行街锦江都城酒店'));
    assert.equal(ht5.lat, 31.2389);
    assert.equal(ht5.lng, 121.4883);
    assert.equal(new Set(hotels.map(h => `${h.lat},${h.lng}`)).size, 13);

    const profile = {
        name: 'Shanghai Jinjiang Metropolo East Nanjing Rd', nativeName: '上海外滩南京路步行街锦江都城酒店',
        destination: 'Shanghai', category: 'hotel', lat: 31.2389, lng: 121.4883
    };
    assert.deepEqual(relMod.extractEntityTokens(profile), ['jinjiang', 'metropolo']);
    const nativeToks = queryMod.extractNativeEntityTokens(profile);
    assert.ok(nativeToks.includes('锦江都城') && !nativeToks.includes('外滩') && !nativeToks.includes('南京路步行街'));
    assert.deepEqual(queryMod.extractNativeEntityTokens({ name: '上海外滩南京路酒店', category: 'hotel' }), []);

    for (const meta of [
        { url: 'https://upload.wikimedia.org/上海百联世茂国际广场.jpg', title: 'File:上海百联世茂国际广场.jpg', distMeters: 30, isGeosearch: true },
        { url: 'https://upload.wikimedia.org/Nanjing_Road_Pedestrian_Street_Shanghai.jpg', title: 'File:Nanjing_Road_Pedestrian_Street_Shanghai.jpg' },
        { url: 'https://upload.wikimedia.org/Optical_Watch_Shop_East_Nanjing_Rd.jpg', title: 'File:Optical_Watch_Shop_East_Nanjing_Rd.jpg' },
        { url: 'https://upload.wikimedia.org/南京路步行街_眼镜_钟表.jpg', title: 'File:南京路步行街_眼镜_钟表.jpg' },
        { url: 'https://upload.wikimedia.org/20191112_Bund_walkway-2.jpg', title: 'File:20191112_Bund_walkway-2.jpg' }
    ]) {
        assert.equal(relMod.scoreImageRelevance(meta, profile).isAccepted, false, `Must reject ${meta.title}`);
    }
    for (const badUrl of [
        'https://upload.wikimedia.org/上海百联世茂国际广场.jpg',
        'https://upload.wikimedia.org/Nanjing_Road_Pedestrian_Street_Shanghai.jpg',
        'https://upload.wikimedia.org/Optical_Watch_Shop_East_Nanjing_Rd.jpg',
        'https://upload.wikimedia.org/南京路步行街_眼镜_钟表.jpg'
    ]) {
        assert.equal(relMod.isContradictingImageUrlForPlace(badUrl, profile), true, `Must contradict ${badUrl}`);
    }

    assert.equal(relMod.scoreImageRelevance({ url: 'https://upload.wikimedia.org/Shanghai_Jinjiang_Metropolo_Hotel_Exterior.jpg', title: 'File:Shanghai_Jinjiang_Metropolo_Hotel_Exterior.jpg', lat: 31.2389, lng: 121.4883 }, profile).isAccepted, true);
    assert.equal(relMod.scoreImageRelevance({ url: 'https://upload.wikimedia.org/Shanghai_Jinjiang_Metropolo_Hotel_Exterior.jpg', title: 'File:Shanghai_Jinjiang_Metropolo_Hotel_Exterior.jpg', isFreeSearch: true }, profile).isAccepted, true);
    assert.equal(relMod.scoreImageRelevance({ url: 'https://upload.wikimedia.org/上海外滩南京路步行街锦江都城酒店.jpg', title: 'File:上海外滩南京路步行街锦江都城酒店.jpg', isFreeSearch: true }, profile).isAccepted, true);

    // Hotel whose own English name includes a retail/street term AND photo matches its brand is accepted
    const pedHotel = { name: 'Metropolo Pedestrian Street Hotel', destination: 'Shanghai', category: 'hotel' };
    assert.equal(relMod.scoreImageRelevance({ url: 'https://upload.wikimedia.org/Shanghai_Metropolo_Pedestrian_Street_Hotel.jpg', title: 'File:Shanghai_Metropolo_Pedestrian_Street_Hotel.jpg', isFreeSearch: true }, pedHotel).isAccepted, true);

    // Strict Chốt 2: brand match WITHOUT destination city on no-GPS free search rejected
    const noDestFree = relMod.scoreImageRelevance({ url: 'https://upload.wikimedia.org/Jinjiang_Metropolo_Exterior.jpg', title: 'File:Jinjiang_Metropolo_Exterior.jpg', isFreeSearch: true }, profile);
    assert.equal(noDestFree.isAccepted, false);
    assert.deepEqual(noDestFree.contradictingKeywords, ['unverified-no-gps']);

    // 广场 is no longer whitelisted in hotel geosearch at 80m
    for (const sq of ['File:某商业广场.jpg', 'File:人民广场夜景.jpg']) {
        assert.equal(relMod.scoreImageRelevance({ url: `https://upload.wikimedia.org/${sq.slice(5)}`, title: sq, distMeters: 80, isGeosearch: true }, profile).isAccepted, false);
    }
});
