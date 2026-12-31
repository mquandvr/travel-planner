'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

function loadTs(relPath) {
    return require('../helpers/ts-resolve-hook.cjs').loadTsModule(path.resolve(__dirname, '../..', relPath));
}

let rel;
let placeImg;
let providers;
let cacheMod;
let hotelCard;
let placeCard;
let splitDrawer;

test.before(async () => {
    rel = await loadTs('src/common/ui/place-image-relevance.helper.ts');
    placeImg = await loadTs('src/services/place-image.helper.ts');
    providers = await loadTs('src/services/place-image-providers.helper.ts');
    cacheMod = await loadTs('src/services/place-image-cache.helper.ts');
    hotelCard = await loadTs('src/features/hotel/ui/hotel-card.renderer.ts');
    placeCard = await loadTs('src/common/ui/trip-place-card.ts');
    splitDrawer = await loadTs('src/features/itinerary/ui/bindings/bind-split-drawer.helper.ts');
});

test.afterEach(() => { placeImg.clearPlaceImageCache(); });

function jsonRes(body, ok = true, status = 200) {
    return { ok, status, json: async () => body, text: async () => JSON.stringify(body) };
}

test('Geo-Fence rejects > 1.2 km (Shanghai vs HCMC), > 300m geosearch, wrong-city, blacklisted/banner media & dedups canonical filenames', () => {
    assert.ok(cacheMod.CACHE_VERSION >= 6);
    const shanghaiHotel = {
        name: 'JW Marriott Hotel Shanghai at Tomorrow Square (上海明天广场JW万豪酒店)',
        destination: 'Thượng Hải', category: 'hotel',
        address: '399 West Nanjing Road, Huangpu District, Shanghai', lat: 31.2323, lng: 121.4682
    };
    const hcmcPhoto = rel.scoreImageRelevance({
        url: 'https://upload.wikimedia.org/wikipedia/commons/JW_Marriott_Saigon_Exterior.jpg',
        title: 'File:JW_Marriott_Saigon_Exterior.jpg', lat: 10.7769, lng: 106.7009
    }, shanghaiHotel);
    assert.equal(hcmcPhoto.isAccepted, false);
    assert.deepEqual(hcmcPhoto.contradictingKeywords, ['geo-fence']);
    assert.ok(rel.haversineDistanceMeters(31.2323, 121.4682, 10.7769, 106.7009) > 2_000_000);

    const farGeo = rel.scoreImageRelevance({ url: 'https://upload.wikimedia.org/Street_Shanghai.jpg', distMeters: 420, isGeosearch: true }, shanghaiHotel);
    assert.deepEqual(farGeo.contradictingKeywords, ['geo-fence']);
    const tightGeo = rel.scoreImageRelevance({ url: 'https://upload.wikimedia.org/Nanjing_West_Facade.jpg', distMeters: 85, isGeosearch: true }, shanghaiHotel);
    assert.equal(tightGeo.isAccepted, true);
    assert.ok(tightGeo.matchedKeywords.includes('geo-address'));
    const tightNoAddr = rel.scoreImageRelevance({ url: 'https://upload.wikimedia.org/Exterior_Tower.jpg', distMeters: 60, isGeosearch: true }, shanghaiHotel);
    assert.deepEqual(tightNoAddr.matchedKeywords, ['geo-tight']);

    const wrongCity = rel.scoreImageRelevance({ url: 'https://upload.wikimedia.org/The_Peninsula_Tokyo.jpg' }, { name: 'The Peninsula Shanghai', destination: 'Shanghai', category: 'hotel' });
    assert.deepEqual(wrongCity.contradictingKeywords, ['wrong-city']);

    for (const bad of [
        'https://upload.wikimedia.org/Pembroke_Welsh_Corgi.jpg',
        'https://upload.wikimedia.org/Cute_Dog_Park.jpg',
        'https://upload.wikimedia.org/Polish_Bund_logo,_1947.png',
        'https://upload.wikimedia.org/Ancient_Painting_Scroll.jpg',
        'https://upload.wikimedia.org/REGA_emblem.jpg',
        'https://upload.wikimedia.org/Truong_mam_non_Hoa_Hong.jpg',
        'https://upload.wikimedia.org/7.dil_html_m58511e1e.png',
        'https://upload.wikimedia.org/animated.gif',
        'https://upload.wikimedia.org/vector.svg'
    ]) {
        assert.equal(rel.isAcceptableRealPhotoUrl(bad), false, `Must reject ${bad}`);
    }
    assert.equal(rel.isAcceptableRealPhotoUrl('https://upload.wikimedia.org/ok.jpg', '', { width: 120, height: 100 }), false);
    assert.equal(rel.isAcceptableRealPhotoUrl('https://upload.wikimedia.org/ok.jpg', '', { width: 1200, height: 200 }), false);
    assert.equal(rel.isAcceptableRealPhotoUrl('https://upload.wikimedia.org/ok.jpg', '', { width: 200, height: 900 }), false);
    assert.equal(rel.isAcceptableRealPhotoUrl('https://upload.wikimedia.org/ok.jpg', '', { categories: ['Oil paintings of China'] }), false);

    const k1 = rel.extractCanonicalMediaFilenameKey('https://thumb.wikimedia.org/wikipedia/commons/thumb/5/52/Nanxiang_Mantou.jpg/320px-Nanxiang_Mantou.jpg?utm=1');
    const k2 = rel.extractCanonicalMediaFilenameKey('https://upload.wikimedia.org/wikipedia/commons/5/52/Nanxiang_Mantou.jpg');
    const k3 = rel.extractCanonicalMediaFilenameKey('https://upload.wikimedia.org/wikipedia/commons/thumb/5/52/Nanxiang_Mantou.jpg/640px-Nanxiang_Mantou.jpg');
    assert.equal(k1, 'nanxiang_mantou.jpg');
    assert.equal(k1, k2);
    assert.equal(k2, k3);
    assert.equal(rel.extractCanonicalMediaFilenameKey(''), '');
});

test('Foreign destination extracts native script, blocks vi.wikipedia.org, and gathers 5 unique photos via Commons Category & zh.wikipedia', async () => {
    const profile = { name: 'Khách sạn Thượng Hải Trường (上海国际饭店)', destination: 'Thượng Hải', category: 'hotel', lat: 31.2341, lng: 121.4706 };
    assert.equal(rel.isForeignDestination(profile), true);
    assert.equal(rel.extractNativeScriptName(profile), '上海国际饭店');
    assert.equal(rel.extractEnglishQueryName(profile), '');
    assert.ok(rel.extractNativeEntityTokens(profile).includes('上海国际饭店'));
    assert.equal(rel.normalizeEnglishDestination('Thượng Hải'), 'Shanghai');
    assert.equal(rel.normalizeEnglishDestination('Kyoto'), 'Kyoto');
    assert.equal(rel.normalizeEnglishDestination(''), '');
    assert.equal(rel.extractEnglishQueryName({ name: 'Bến Thành (Ben Thanh Market)', destination: 'Tokyo', lat: 35.68, lng: 139.76 }), 'Ben Thanh Market');

    const calledUrls = [];
    const resolved = await placeImg.resolvePlaceRealImage(profile, {
        targetCount: 5,
        fetchFn: async url => {
            calledUrls.push(url);
            if (url.includes('zh.wikipedia.org') && url.includes('prop=pageimages')) {
                return jsonRes({ query: { pages: { '1': { title: '上海国际饭店', coordinates: [{ lat: 31.2342, lon: 121.4707 }], pageprops: { wikibase_item: 'Q841620' }, thumbnail: { source: 'https://upload.wikimedia.org/wikipedia/commons/thumb/e/e6/Park_Hotel_Shanghai.jpg/500px-Park_Hotel_Shanghai.jpg', width: 500, height: 350 } } } } });
            }
            if (url.includes('action=wbgetentities') && url.includes('Q841620')) {
                return jsonRes({ entities: { Q841620: { claims: { P625: [{ mainsnak: { datavalue: { value: { latitude: 31.2342, longitude: 121.4707 } } } }], P373: [{ mainsnak: { datavalue: { value: 'Park Hotel Shanghai' } } }] } } } });
            }
            if (url.includes('list=categorymembers')) {
                return jsonRes({ query: { categorymembers: ['Park_Hotel_Shanghai.jpg', 'Park_Hotel_Lobby.jpg', 'Park_Hotel_Night.jpg', 'Park_Hotel_Facade.jpg', 'Park_Logo.svg', 'Park_Hotel_Roof.jpg'].map(f => ({ title: `File:${f}` })) } });
            }
            if (url.includes('titles=File%3A')) {
                return jsonRes({
                    query: {
                        pages: Object.fromEntries(['Park_Hotel_Shanghai.jpg', 'Park_Hotel_Lobby.jpg', 'Park_Hotel_Night.jpg', 'Park_Hotel_Facade.jpg', 'Park_Hotel_Roof.jpg'].map((f, i) => [
                            String(i + 1), { title: `File:${f}`, imageinfo: [{ thumburl: `https://upload.wikimedia.org/${f}`, width: 640, height: 480 }] }
                        ]))
                    }
                });
            }
            return jsonRes({ query: { pages: {} }, search: [] });
        }
    });
    assert.equal(calledUrls.some(u => u.includes('vi.wikipedia.org')), false);
    assert.equal(resolved?.urls.length, 5);
    assert.equal(new Set(resolved.urls.map(u => rel.extractCanonicalMediaFilenameKey(u))).size, 5);

    // Native CJK Commons fallback when Wikidata & Wikipedia return empty
    const nativeCommons = await placeImg.resolvePlaceRealImage(
        { name: 'Khách sạn (外滩华尔道夫)', destination: 'Thượng Hải', category: 'hotel' },
        {
            targetCount: 2,
            fetchFn: async url => (
                url.includes('generator=search') && url.includes('commons.wikimedia.org')
                    ? jsonRes({ query: { pages: { '1': { title: 'File:上海外滩华尔道夫.jpg', imageinfo: [{ thumburl: 'https://upload.wikimedia.org/Waldorf_Bund_Shanghai.jpg', width: 640, height: 480 }] } } } })
                    : jsonRes({ query: { pages: {} }, search: [] })
            )
        }
    );
    assert.equal(nativeCommons?.source, 'wikimedia-commons');
});

test('Wikidata P625 Geo-Fence, Mapillary angles, multi-P18/article gallery, zh batch, Split-Map thumbnails & carousel arrows', async () => {
    const geoRejected = await providers.fetchWikidataCategoryAndGeo(
        'Q99999',
        async () => jsonRes({ entities: { Q99999: { claims: { P625: [{ mainsnak: { datavalue: { value: { latitude: 10.77, longitude: 106.70 } } } }] } } } }),
        undefined,
        { name: 'Bund Hotel', destination: 'Shanghai', lat: 31.23, lng: 121.47 }
    );
    assert.equal(geoRejected.isGeoRejected, true);

    const streetUrls = await providers.fetchMapillaryStreetPhoto(31.23, 121.47, 'MLY|tok', async () => jsonRes({
        data: [
            { id: '1', thumb_1024_url: 'https://cdn.test/street_a.jpg', compass_angle: 10 },
            { id: '2', thumb_1024_url: 'https://cdn.test/street_b.jpg', compass_angle: 25 },
            { id: '3', thumb_1024_url: 'https://cdn.test/street_c.jpg', compass_angle: 110 },
            { id: '4', thumb_1024_url: 'https://cdn.test/street_d.jpg', compass_angle: 220 }
        ]
    }), undefined, 4);
    assert.deepEqual(streetUrls, ['https://cdn.test/street_a.jpg', 'https://cdn.test/street_c.jpg', 'https://cdn.test/street_d.jpg']);

    const multiP18 = await providers.fetchWikidataP18Image('Q12345', async url => (
        url.includes('action=wbgetclaims')
            ? jsonRes({ claims: { P18: [{ mainsnak: { datavalue: { value: 'A.jpg' } } }, { mainsnak: { datavalue: { value: 'B.jpg' } } }] } })
            : jsonRes({ query: { pages: { '1': { title: 'File:A.jpg', imageinfo: [{ thumburl: 'https://img.test/A.jpg' }] }, '2': { title: 'File:B.jpg', imageinfo: [{ thumburl: 'https://img.test/B.jpg' }] } } } })
    ));
    assert.equal(multiP18.length, 2);

    assert.deepEqual(await providers.fetchWikipediaArticleGallery('en', '', async () => jsonRes({})), []);
    const artGallery = await providers.fetchWikipediaArticleGallery('en', 'JW Marriott Shanghai', async url => (
        url.includes('prop=images')
            ? jsonRes({ query: { pages: { '1': { images: [{ title: 'File:JW_Marriott_Lobby.jpg' }, { title: 'File:Logo.svg' }] } } } })
            : jsonRes({ query: { pages: { '2': { title: 'File:JW_Marriott_Lobby.jpg', imageinfo: [{ thumburl: 'https://img.test/JW_Marriott_Lobby.jpg', width: 640, height: 480 }] } } } })
    ), undefined, 5, { name: 'JW Marriott Shanghai', destination: 'Shanghai', category: 'hotel' });
    assert.deepEqual(artGallery, ['https://img.test/JW_Marriott_Lobby.jpg']);

    const zhBatch = await placeImg.batchPreResolveWikipediaImages(
        [{ name: 'JW Marriott (上海明天广场JW万豪酒店)', destination: 'Shanghai', category: 'hotel', lat: 31.2323, lng: 121.4682 }],
        'Shanghai',
        {
            fetchFn: async url => (
                url.includes('zh.wikipedia.org')
                    ? jsonRes({ query: { pages: { '1': { title: '上海明天广场JW万豪酒店', coordinates: [{ lat: 31.2324, lon: 121.4683 }], thumbnail: { source: 'https://img.test/JW_ZH.jpg', width: 500, height: 350 } } } } })
                    : jsonRes({ query: { pages: { '2': { title: 'JW Marriott', coordinates: [{ lat: 10.77, lon: 106.70 }], thumbnail: { source: 'https://img.test/JW_Far.jpg', width: 500, height: 350 } } } } })
            )
        }
    );
    assert.equal(zhBatch.size, 1);

    const plan = { request: { destination: 'Thượng Hải', departDate: '2027-01-03', returnDate: '2027-01-07', days: 5, adults: 2, children: 0 } };
    const lead = {
        id: 'ht-1', name: 'JW Marriott Shanghai', area: "People's Square", address: '399 West Nanjing Rd',
        stars: '5★', rating: '9.5/10', estimatedNightlyVnd: 3500000, totalEstimatedVnd: 14000000, reason: 'Tower',
        imageUrl: 'https://img.test/jw1.jpg',
        images: ['https://img.test/jw1.jpg', 'https://img.test/jw2.jpg', 'https://img.test/jw3.jpg', 'https://img.test/jw4.jpg', 'https://img.test/jw5.jpg']
    };
    const splitHtml = hotelCard.renderHotelGroupCard({ lead, siblings: [] }, plan, {
        activePhotoByHotel: {}, focusedHotelId: null, shouldShowHotelMap: true,
        priceMode: 'group', nights: 4, rooms: 1, scaleHotelPrice: v => v, platform: 'desktop'
    });
    assert.match(splitHtml, /tp-hotel-compact-media/);
    assert.match(splitHtml, /5 ảnh/);

    const listHtml = hotelCard.renderHotelGroupCard({ lead, siblings: [] }, plan, {
        activePhotoByHotel: {}, focusedHotelId: null, shouldShowHotelMap: false,
        priceMode: 'group', nights: 4, rooms: 1, scaleHotelPrice: v => v, platform: 'desktop'
    });
    assert.match(listHtml, /data-card-photo-prev="hotel:ht-1"/);
    assert.match(listHtml, /1\/5/);

    const placeCompact = placeCard.renderTripPlaceCard({
        id: 'pl-1', kind: 'food', category: 'food', place: { name: 'Nanxiang', address: '85 Yuyuan Rd' },
        layout: 'compact', isSelected: false, isFocused: false,
        coverUrl: 'https://img.test/n1.jpg', images: ['https://img.test/n1.jpg', 'https://img.test/n2.jpg', 'https://img.test/n3.jpg'],
        categoryBadgeLabel: 'Quán ăn', actions: { variant: 'compact' }
    });
    assert.match(placeCompact, /width="96" height="84"/);
    assert.match(placeCompact, /3 ảnh/);

    const placeRich = placeCard.renderTripPlaceCard({
        id: 'pl-1', kind: 'food', category: 'food', place: { name: 'Nanxiang', address: '85 Yuyuan Rd' },
        layout: 'rich', isSelected: false, isFocused: false,
        coverUrl: 'https://img.test/n1.jpg', images: ['https://img.test/n1.jpg', 'https://img.test/n2.jpg'],
        categoryBadgeLabel: 'Quán ăn', actions: { variant: 'compact' }
    });
    assert.match(placeRich, /data-card-photo-prev="place:pl-1"/);

    const fakeImg = { src: 'https://img.test/jw1.jpg' };
    const fakeBadge = { textContent: '1/2' };
    const fakeOpenBtn = { dataset: { galleryIdx: '0' } };
    const fakeWrap = {
        dataset: { cardPhotos: JSON.stringify(['https://img.test/jw1.jpg', 'https://img.test/jw2.jpg']), cardPhotoIdx: '0' },
        querySelector: sel => (sel.includes('img') ? fakeImg : (sel.includes('badge') ? fakeBadge : fakeOpenBtn))
    };
    const viewStub = { _activePhotoByHotel: {} };
    splitDrawer.handleCardPhotoCycleClick(viewStub, {
        dataset: { cardPhotoNext: 'hotel:ht-1' }, hasAttribute: a => a === 'data-card-photo-next', closest: () => fakeWrap
    });
    assert.equal(fakeImg.src, 'https://img.test/jw2.jpg');
    assert.equal(fakeBadge.textContent, '2/2');
    assert.equal(viewStub._activePhotoByHotel['ht-1'], 1);
});
