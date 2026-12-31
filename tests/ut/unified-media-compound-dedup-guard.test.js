'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const loadSrc = rel => loadTsModule(path.join(ROOT, rel));
const shanghaiData = require(path.join(ROOT, 'server/shanghai-data.js'));

let entityMod, relMod, placeImg, cacheMod, hotelImg, syncMod, drawerMod, drawerRen, galleryMod, loaderMod, limiterMod;
const orig = { document: globalThis.document, fetch: globalThis.fetch, localStorage: globalThis.localStorage };

test.before(async () => {
    [entityMod, relMod, placeImg, cacheMod, hotelImg, syncMod, drawerMod, drawerRen, galleryMod, loaderMod, limiterMod] = await Promise.all([
        loadSrc('src/common/ui/place-image-entity.helper.ts'),
        loadSrc('src/common/ui/place-image-relevance.helper.ts'),
        loadSrc('src/services/place-image.helper.ts'),
        loadSrc('src/services/place-image-cache.helper.ts'),
        loadSrc('src/features/hotel/infrastructure/hotel-wikimedia-image.helper.ts'),
        loadSrc('src/features/itinerary/ui/controllers/place-image-sync.helper.ts'),
        loadSrc('src/common/ui/trip-place-detail-drawer.ts'),
        loadSrc('src/common/ui/trip-place-detail-drawer.renderer.ts'),
        loadSrc('src/common/ui/trip-media-gallery.ts'),
        loadSrc('src/common/ui/image-progressive-loader.ts'),
        loadSrc('src/services/wikimedia-rate-limiter.helper.ts')
    ]);
});

test.afterEach(() => {
    globalThis.document = orig.document;
    globalThis.fetch = orig.fetch;
    globalThis.localStorage = orig.localStorage;
    placeImg.clearPlaceImageCache();
    loaderMod.setImageQualityMode('balanced');
    loaderMod.resetProgressiveImageCache();
    limiterMod.resetWikimediaRateLimiter();
});

const jsonRes = (body, ok = true, status = 200) => ({
    ok, status, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body)
});
const pageImg = (title, thumburl, extra = {}) => ({ title, imageinfo: [{ thumburl, mime: 'image/jpeg' }], ...extra });

function mkEl(tag, { attrs = {}, dataset = {}, classes = [] } = {}) {
    const a = new Map(Object.entries(attrs)); const ls = new Map(); const cls = new Set(classes);
    return {
        tagName: tag.toUpperCase(), hidden: false, complete: false, naturalWidth: 0, textContent: '',
        className: classes.join(' '), dataset: { ...dataset },
        classList: {
            add: (...c) => c.forEach(x => cls.add(x)), remove: (...c) => c.forEach(x => cls.delete(x)),
            toggle: (c, f) => { const on = f === undefined ? !cls.has(c) : Boolean(f); if (on) cls.add(c); else cls.delete(c); return on; },
            contains: c => cls.has(c)
        },
        get src() { return a.get('src') || ''; }, set src(v) { a.set('src', String(v)); },
        getAttribute: k => (a.has(k) ? a.get(k) : null), setAttribute: (k, v) => a.set(k, String(v)), removeAttribute: k => a.delete(k),
        addEventListener: (t, fn, o) => {
            if (o?.signal?.aborted) return;
            if (!ls.has(t)) ls.set(t, new Set());
            ls.get(t).add(fn);
            o?.signal?.addEventListener?.('abort', () => ls.get(t)?.delete(fn), { once: true });
        },
        removeEventListener: (t, fn) => ls.get(t)?.delete(fn),
        emit: (t, ev = {}) => { for (const fn of [...(ls.get(t) || [])]) fn(ev); }
    };
}

function mkDrawerModel(images) {
    return {
        id: 'sh-py-11', kind: 'place', surface: 'play', category: 'play', categoryLabel: 'Play', lang: 'en',
        place: { name: 'Disneytown & Wishing Star Park', address: 'Lane 255, West Shendi Road, Shanghai', destination: 'Shanghai' },
        images, amenities: [], signatureItems: [], reviews: [], nearbyPlaces: [], canLocateOnMap: true, locateId: 'sh-py-11',
        labels: {
            closeAria: 'Close', backLabel: 'Back', viewOnMapLabel: 'Map', shareCopyLabel: 'Copy',
            nearbyTitle: 'Nearby', nearbyEmpty: 'None', reviewsTitle: 'Reviews', amenitiesTitle: 'Amenities',
            priceCaption: 'Est.', noPhotoLabel: 'No photo', loadingPhotoLabel: 'Loading',
            topicLabel: 'Play', prevPhotoLabel: 'Prev', nextPhotoLabel: 'Next', openGoogleMapsLabel: 'Maps'
        }
    };
}

test('Split View Bento & 1/N badge sync: pre-failed exclusion, runtime tile error -> markSlideFailed, and gallery-slide-failed', () => {
    const [u1, u2, u3, uFail, uTo] = ['1', '2', '3', 'Broken', 'Timeout'].map(s => `https://upload.wikimedia.org/Disneytown_${s}.jpg`);
    loaderMod.markFailedImageUrl(uFail);
    loaderMod.markTimedOutImageUrl(uTo);
    const html = drawerRen.renderPlaceDetailDrawerMarkup(mkDrawerModel([u1, uFail, u2, uTo, u3]));
    assert.ok(html.includes('tp-drawer-bento is-count-3') && html.includes('is-tiles-2') && html.includes('>1/3<'));
    assert.equal((html.match(/data-drawer-bento-idx=/g) || []).length, 2);
    assert.equal(html.includes('Disneytown_Broken') || html.includes('Disneytown_Timeout'), false);
    assert.equal(html.includes('tp-hotel-gallery-dialog') || html.includes('data-open-gallery-id'), false);

    const gal = new galleryMod.TripMediaGalleryElement();
    const gAttrs = new Map([['topic', 'play'], ['variant', 'dialog'], ['active-index', '0'], ['max-thumbs', '3'], ['data-hide-thumbs', '1'], ['images-json', JSON.stringify([u1, u2, u3])]]);
    const [mainImg, stage, countEl, prevBtn, nextBtn] = [mkEl('img'), mkEl('div'), mkEl('span'), mkEl('button'), mkEl('button')];
    const drawerEvents = []; const drawer = new drawerMod.TripPlaceDetailDrawerElement(); const dListeners = new Map();
    Object.assign(gal, {
        getAttribute: k => (gAttrs.has(k) ? gAttrs.get(k) : null), setAttribute: (k, v) => gAttrs.set(k, String(v)), addEventListener: () => {},
        dispatchEvent: ev => { drawerEvents.push(ev); for (const fn of dListeners.get(ev.type) || []) fn(ev); return true; },
        querySelector: s => ({ '[data-mg-main]': mainImg, '[data-mg-stage]': stage, '[data-mg-count]': countEl }[s] || null),
        querySelectorAll: s => (s.includes('[data-mg-count]') ? [prevBtn, nextBtn, countEl] : [])
    });
    gal.connectedCallback(); mainImg.naturalWidth = 800; mainImg.emit('load');
    assert.equal(countEl.textContent, '1/3');

    const mkBento = () => {
        const bento = { className: 'tp-drawer-bento is-count-3' };
        const t1 = mkEl('button', { dataset: { drawerBentoIdx: '1' }, classes: ['tp-drawer-bento-tile'] });
        const t2 = mkEl('button', { dataset: { drawerBentoIdx: '2' }, classes: ['tp-drawer-bento-tile'] });
        let tiles = [t1, t2];
        t1.remove = () => { tiles = tiles.filter(x => x !== t1); }; t2.remove = () => { tiles = tiles.filter(x => x !== t2); };
        const grid = {
            className: 'tp-drawer-bento-grid is-tiles-2', removed: false, remove() { this.removed = true; },
            querySelector: sel => tiles.find(t => sel.includes(`"${t.dataset.drawerBentoIdx}"`)) || null, querySelectorAll: () => tiles
        };
        return { bento, grid, t1, t2, count: () => tiles.length };
    };
    const b1 = mkBento();
    const [img1, img2] = [mkEl('img'), mkEl('img')];
    img1.closest = s => ({ '.tp-drawer-bento-tile': b1.t1, '.tp-drawer-bento': b1.bento, '.tp-drawer-bento-grid': b1.grid }[s] || null);
    img2.closest = s => ({ '.tp-drawer-bento-tile': b1.t2, '.tp-drawer-bento': b1.bento, '.tp-drawer-bento-grid': b1.grid }[s] || null);
    Object.assign(drawer, {
        dataset: { drawerSurface: 'play' }, dispatchEvent: () => true,
        addEventListener: (t, fn, o) => {
            if (!dListeners.has(t)) dListeners.set(t, new Set());
            dListeners.get(t).add(fn);
            o?.signal?.addEventListener?.('abort', () => dListeners.get(t)?.delete(fn), { once: true });
        },
        querySelector: s => (s === 'trip-media-gallery' ? gal : (s === '.tp-drawer-bento' ? b1.bento : (s === '.tp-drawer-bento-grid' ? (b1.grid.removed ? null : b1.grid) : null))),
        querySelectorAll: s => (s === '.tp-drawer-bento-tile img' ? [img1, img2] : [])
    });
    drawer.connectedCallback();
    img2.emit('error');
    assert.equal(b1.bento.className, 'tp-drawer-bento is-count-2');
    assert.equal(b1.grid.className, 'tp-drawer-bento-grid is-tiles-1');
    assert.equal(countEl.textContent, '1/2');
    assert.equal(countEl.hidden, false);

    gal.markSlideFailed(0);
    assert.equal(b1.grid.removed, true);
    assert.equal(b1.bento.className, 'tp-drawer-bento is-single is-count-1');
    assert.equal(countEl.hidden, true);
    assert.equal(gal.getVisibleSlideCount(), 1);
    assert.ok(drawerEvents.some(e => e.type === 'tp:gallery-slide-failed' && e.detail.failedIdx === 0 && e.detail.activeIdx === 1));

    const b2 = mkBento();
    drawer.querySelector = s => (s === '.tp-drawer-bento' ? b2.bento : (s === '.tp-drawer-bento-grid' ? (b2.grid.removed ? null : b2.grid) : null));
    for (const fn of dListeners.get('tp:gallery-slide-failed')) {
        fn({}); fn({ detail: { failedIdx: 2, activeIdx: 0, validCount: 2 } });
        assert.equal(b2.count(), 1); assert.equal(b2.bento.className, 'tp-drawer-bento is-count-2');
        fn({ detail: { failedIdx: 0, activeIdx: 0, validCount: 1 } });
        assert.equal(b2.grid.removed, true);
        fn({ detail: { failedIdx: 1, activeIdx: 0, validCount: 1 } });
    }
    drawer.disconnectedCallback(); gal.disconnectedCallback();
});

test('Compound POI splitter, round-robin interleave, parent-fallback skip, and Disneyland vs Disneytown cross-card dedup', async () => {
    assert.deepEqual(entityMod.splitCompoundPlaceEntities({ name: 'Disneytown & Wishing Star Park', destination: 'Shanghai', category: 'play' }), [
        { name: 'Disneytown', nativeName: '迪士尼小镇', commonsCategory: 'Category:Disneytown' },
        { name: 'Wishing Star Park', nativeName: '星愿公园' }
    ]);
    assert.deepEqual(entityMod.splitCompoundPlaceEntities({ name: 'Alpha & Beta (甲、乙)', destination: 'Shanghai', category: 'play' }), [{ name: 'Alpha', nativeName: '甲' }, { name: 'Beta', nativeName: '乙' }]);
    assert.deepEqual(entityMod.splitCompoundPlaceEntities({ name: 'Gamma + Delta (丙和丁)', destination: 'Shanghai', category: 'play' }), [{ name: 'Gamma', nativeName: '丙' }, { name: 'Delta', nativeName: '丁' }]);
    assert.deepEqual(entityMod.splitCompoundPlaceEntities({ name: 'Barbarossa Restaurant & Lounge', category: 'food' }), []);
    assert.deepEqual(entityMod.splitCompoundPlaceEntities({ name: 'Oriental Pearl Radio & TV Tower', category: 'play' }), []);
    assert.deepEqual(entityMod.splitCompoundPlaceEntities({ name: 'Disneytown & Wishing Star Park', category: 'hotel' }), []);

    const requestedUrls = [];
    const mockFetch = async url => {
        requestedUrls.push(url);
        const u = new URL(url);
        const list = u.searchParams.get('list') || ''; const cm = u.searchParams.get('cmtitle') || '';
        const gsr = u.searchParams.get('gsrsearch') || ''; const titles = u.searchParams.get('titles') || '';
        if (list === 'categorymembers' && cm === 'Category:Disneytown') {
            return jsonRes({ query: { categorymembers: [{ title: 'File:Shanghai_Disneyland_Castle.jpg' }, { title: 'File:Disneytown_Shanghai_1.jpg' }, { title: 'File:Disneytown_Shanghai_2.jpg' }, { title: 'File:Disneytown_Shanghai_3.jpg' }] } });
        }
        if (u.hostname === 'commons.wikimedia.org' && titles.includes('Disneytown_Shanghai_1')) {
            return jsonRes({ query: { pages: [
                pageImg('File:Shanghai_Disneyland_Castle.jpg', 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/aa/Shanghai_Disneyland_Castle.jpg/960px-Shanghai_Disneyland_Castle.jpg'),
                pageImg('File:Disneytown_Shanghai_1.jpg', 'https://upload.wikimedia.org/Disneytown_Shanghai_1.jpg'),
                pageImg('File:Disneytown_Shanghai_2.jpg', 'https://upload.wikimedia.org/Disneytown_Shanghai_2.jpg'),
                pageImg('File:Disneytown_Shanghai_3.jpg', 'https://upload.wikimedia.org/Disneytown_Shanghai_3.jpg')
            ] } });
        }
        if (titles.includes('Shanghai Disneyland')) {
            return jsonRes({ query: { pages: [{ title: 'Shanghai Disneyland', coordinates: [{ lat: 31.1434, lon: 121.6580 }], thumbnail: { source: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/aa/Shanghai_Disneyland_Castle.jpg/500px-Shanghai_Disneyland_Castle.jpg', width: 500, height: 350 } }] } });
        }
        if (gsr.includes('Wishing Star Park') || gsr.includes('星愿公园')) {
            return jsonRes({ query: { pages: [pageImg('File:Wishing_Star_Park_Shanghai_1.jpg', 'https://upload.wikimedia.org/Wishing_Star_Park_Shanghai_1.jpg'), pageImg('File:Wishing_Star_Park_Shanghai_2.jpg', 'https://upload.wikimedia.org/Wishing_Star_Park_Shanghai_2.jpg')] } });
        }
        if (gsr.includes('Shanghai Disneyland')) {
            return jsonRes({ query: { pages: [
                pageImg('File:Shanghai_Disneyland_Castle.jpg', 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/aa/Shanghai_Disneyland_Castle.jpg/500px-Shanghai_Disneyland_Castle.jpg'),
                pageImg('File:Shanghai_Disneyland_Park_1.jpg', 'https://upload.wikimedia.org/Shanghai_Disneyland_Park_1.jpg')
            ] } });
        }
        return jsonRes({ query: { pages: [] }, search: [] });
    };

    const disneyland = { id: 'sh-py-10', name: 'Shanghai Disneyland', category: 'play', lat: 31.1434, lng: 121.6580, images: [] };
    const disneytown = { id: 'sh-py-11', name: 'Disneytown & Wishing Star Park', category: 'play', lat: 31.1418, lng: 121.6628, images: [] };
    const enriched = await placeImg.enrichPlacesWithRealImages([disneyland, disneytown], 'Shanghai', {}, { fetchFn: mockFetch, targetCount: 5, concurrency: 1 });
    assert.deepEqual(enriched[1].images, [
        'https://upload.wikimedia.org/Disneytown_Shanghai_1.jpg', 'https://upload.wikimedia.org/Wishing_Star_Park_Shanghai_1.jpg',
        'https://upload.wikimedia.org/Disneytown_Shanghai_2.jpg', 'https://upload.wikimedia.org/Wishing_Star_Park_Shanghai_2.jpg',
        'https://upload.wikimedia.org/Disneytown_Shanghai_3.jpg'
    ]);
    const keys0 = new Set(enriched[0].images.map(relMod.extractCanonicalMediaFilenameKey));
    for (const u of enriched[1].images) assert.equal(keys0.has(relMod.extractCanonicalMediaFilenameKey(u)), false);
    assert.equal(requestedUrls.some(u => u.includes('action=wbsearchentities') && u.includes('Disneytown')), false);

    const plan = {
        places: [{ id: 'sh-py-10', name: 'Shanghai Disneyland', category: 'play', imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/aa/Shanghai_Disneyland_Castle.jpg/500px-Shanghai_Disneyland_Castle.jpg', images: [] }, { id: 'sh-py-11', name: 'Disneytown & Wishing Star Park', category: 'play', images: [] }],
        hotels: [], itinerary: []
    };
    assert.equal(syncMod.buildUsedImagePoolsFromPlan(plan).get('play').has('shanghai_disneyland_castle.jpg'), true);
    const updated = syncMod.applyResolvedPlacePhotos(plan, new Map([['sh-py-11', ['https://upload.wikimedia.org/wikipedia/commons/thumb/a/aa/Shanghai_Disneyland_Castle.jpg/960px-Shanghai_Disneyland_Castle.jpg', 'https://upload.wikimedia.org/Disneytown_Shanghai_1.jpg']]]), new Map());
    assert.deepEqual(updated.places[1].images, ['https://upload.wikimedia.org/Disneytown_Shanghai_1.jpg']);
});

test('Tab 3 Food Guards (Food Streets + Crab Roe Noodles Skyline Noise), Shanghai Seed Data, and Hotel Cross-Card Dedup', async () => {
    assert.equal(cacheMod.CACHE_VERSION, 13);
    const huanghe = { id: 'sh-fd-13', name: 'Huanghe Road Food Street', category: 'food', destination: 'Shanghai', lat: 31.2368, lng: 121.4715, signatureItems: ['Street Snacks', 'Pan-fried Dumplings', 'Braised Duck Neck'], images: [] };
    const yunnan = { id: 'sh-fd-14', name: 'Yunnan South Road Food Street', category: 'food', destination: 'Shanghai', lat: 31.2286, lng: 121.4809, signatureItems: ['Roast Meats', 'Classic Dim Sum', 'Pork Ribs & Rice Cake'], images: [] };
    assert.equal(entityMod.isFoodStreetEntity(huanghe) && entityMod.isFoodStreetEntity(yunnan), true);
    assert.deepEqual(entityMod.extractFoodStreetRootName(huanghe), { englishStreet: 'Huanghe Road', nativeStreet: '黄河路', commonsCategory: 'Category:Huanghe Road' });
    assert.deepEqual(entityMod.extractFoodStreetRootName(yunnan), { englishStreet: 'Yunnan South Road', nativeStreet: '云南南路' });

    const foodEnriched = await placeImg.enrichPlacesWithRealImages([huanghe, yunnan], 'Shanghai', {}, {
        concurrency: 1, targetCount: 3,
        fetchFn: async url => {
            const u = new URL(url);
            const gsr = u.searchParams.get('gsrsearch') || ''; const titles = u.searchParams.get('titles') || '';
            if (u.searchParams.get('cmtitle') === 'Category:Huanghe Road') return jsonRes({ query: { categorymembers: [{ title: 'File:Huanghe_Road_Shanghai_Night.jpg' }] } });
            if (titles.includes('Huanghe_Road_Shanghai_Night')) return jsonRes({ query: { pages: [pageImg('File:Huanghe_Road_Shanghai_Night.jpg', 'https://upload.wikimedia.org/Huanghe_Road_Shanghai_Night.jpg')] } });
            if (u.searchParams.get('generator') === 'geosearch') {
                assert.equal(u.searchParams.get('ggsradius'), '250');
                const f = Number(u.searchParams.get('ggscoord').split('|')[0]) > 31.23 ? 'Huanghe_Road_Street_250m.jpg' : 'Yunnan_South_Road_Street_250m.jpg';
                return jsonRes({ query: { pages: [pageImg(`File:${f}`, `https://upload.wikimedia.org/${f}`, { coordinates: [{ dist: 180 }] })] } });
            }
            if (gsr.includes('Shengjian')) return jsonRes({ query: { pages: [pageImg('File:Shared_Street_Dumpling.jpg', 'https://upload.wikimedia.org/Shared_Street_Dumpling.jpg'), pageImg('File:Shengjian_Dumpling_Dish.jpg', 'https://upload.wikimedia.org/Shengjian_Dumpling_Dish.jpg')] } });
            if (gsr.includes('siu mei') || gsr.includes('Paigu')) return jsonRes({ query: { pages: [pageImg('File:Shared_Street_Dumpling.jpg', 'https://upload.wikimedia.org/Shared_Street_Dumpling.jpg'), pageImg('File:Paigu_Dim_Sum_Dish.jpg', 'https://upload.wikimedia.org/Paigu_Dim_Sum_Dish.jpg')] } });
            return jsonRes({ query: { pages: [] }, search: [] });
        }
    });
    assert.equal(foodEnriched[0].images[0], 'https://upload.wikimedia.org/Huanghe_Road_Shanghai_Night.jpg');
    assert.equal(foodEnriched[1].images[0], 'https://upload.wikimedia.org/Yunnan_South_Road_Street_250m.jpg');
    const hKeys = new Set(foodEnriched[0].images.map(relMod.extractCanonicalMediaFilenameKey));
    for (const u of foodEnriched[1].images) assert.equal(hKeys.has(relMod.extractCanonicalMediaFilenameKey(u)), false);

    const jcx = { name: 'Jichangxing Crab Roe Noodles', category: 'food', destination: 'Shanghai', signatureItems: ['Century-Old Crab Roe Noodles (Mì gạch cua)'], lat: 31.2412, lng: 121.4895 };
    assert.equal(relMod.findMatchingDishProfile(jcx)?.id, 'crab_noodle');
    assert.ok(entityMod.extractDistinctFoodDishQueries(jcx).includes('crab roe noodles') && entityMod.extractDistinctFoodDishQueries(jcx).includes('蟹黄面'));
    for (const bad of ['Oriental_Pearl_Shanghai.jpg', '东方明珠_上海.jpg', 'Shanghai_Skyline_Night.jpg', 'Pudong_Skyscraper.jpg', 'Jin_Mao_Tower.jpg', 'Huangpu_Cruise.jpg', 'Lujiazui_Bund.jpg']) {
        const url = `https://upload.wikimedia.org/${bad}`;
        assert.equal(relMod.scoreImageRelevance({ url, title: `File:${bad}` }, jcx).isAccepted, false);
        assert.equal(relMod.isContradictingImageUrlForPlace(url, jcx), true);
    }
    assert.equal(relMod.scoreImageRelevance({ url: 'https://upload.wikimedia.org/Shanghai_蟹黄面_Bowl.jpg', title: 'File:Shanghai_蟹黄面_Bowl.jpg', isFreeSearch: true }, jcx).isAccepted, true);
    assert.equal(relMod.scoreImageRelevance({ url: 'https://upload.wikimedia.org/Shanghai_Oriental_Pearl_Tower_Restaurant_Dining.jpg', title: 'File:Shanghai_Oriental_Pearl_Tower_Restaurant_Dining.jpg', isFreeSearch: true }, { name: 'Oriental Pearl Tower Restaurant', category: 'food', destination: 'Shanghai' }).isAccepted, true);

    const shPlaces = shanghaiData.buildShanghaiPlaces({ lang: 'en' }, true, 5);
    const shHotels = shanghaiData.buildShanghaiHotels({ lang: 'en', departDate: '2027-01-03', returnDate: '2027-01-07' }, 4, 1);
    assert.equal(shPlaces.some(p => /wanmin/i.test(p.name)), false);
    assert.equal(shPlaces.find(p => p.id === 'sh-fd-11').name, 'Lao Zheng Xing Restaurant (老正兴菜馆)');
    assert.ok(shPlaces.find(p => p.id === 'sh-fd-11').addressEn.includes('556 Fuzhou Road'));
    assert.ok(shHotels.find(h => h.id === 'ht-sh-5').addressEn.includes('No. 98 East Nanjing Road'));
    const shFood = shPlaces.filter(p => p.category === 'food');
    const shPlay = shPlaces.filter(p => p.category === 'play');
    assert.equal(new Set(shFood.map(p => `${p.lat},${p.lng}`)).size, shFood.length);
    assert.equal(new Set(shPlay.map(p => `${p.lat},${p.lng}`)).size, shPlay.length);
    assert.equal(new Set(shHotels.map(h => `${h.lat},${h.lng}`)).size, shHotels.length);

    const resHotels = await hotelImg.enrichHotelsWithWikimediaImages(
        [{ id: 'ht-a', name: 'Metropolo Bund Hotel', area: 'Bund', address: '180 Jiangxi Rd', lat: 31.2371, lng: 121.4867, images: [] }, { id: 'ht-b', name: 'Metropolo Nanjing Hotel', area: 'Bund', address: '200 Shanxi Rd', lat: 31.2375, lng: 121.4823, images: [] }],
        'Shanghai', {}, {
            concurrency: 1, targetCount: 2,
            fetchFn: async url => (url.includes('generator=search') ? jsonRes({ query: { pages: [pageImg('File:Metropolo_Shanghai_Shared.jpg', 'https://upload.wikimedia.org/wikipedia/commons/thumb/1/11/Metropolo_Shanghai_Shared.jpg/500px-Metropolo_Shanghai_Shared.jpg'), pageImg('File:Metropolo_Shanghai_Unique2.jpg', 'https://upload.wikimedia.org/Metropolo_Shanghai_Unique2.jpg')] } }) : jsonRes({ query: { pages: [] }, search: [] }))
        }
    );
    const setH1 = new Set(resHotels[0].images.map(relMod.extractCanonicalMediaFilenameKey));
    for (const u of resHotels[1].images) assert.equal(setH1.has(relMod.extractCanonicalMediaFilenameKey(u)), false);
});
