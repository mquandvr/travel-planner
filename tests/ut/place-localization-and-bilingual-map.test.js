'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

let loc;
let boundsHelper;
let tileCache;
let pickerRenderer;
let core;

test.before(async () => {
    loc = await loadTsModule(path.resolve(__dirname, '../..', 'src/core/i18n/place-localization.helper.ts'));
    boundsHelper = await loadTsModule(path.resolve(__dirname, '../..', 'src/features/map/domain/map-tile-bounds.helper.ts'));
    tileCache = await loadTsModule(path.resolve(__dirname, '../..', 'src/features/map/infrastructure/map-tile-cache.service.ts'));
    pickerRenderer = await loadTsModule(path.resolve(__dirname, '../..', 'src/features/itinerary/ui/renderers/place-category-picker.renderer.ts'));
    core = await loadTsModule(path.resolve(__dirname, '../..', 'src/core/i18n/index.ts'));
});

test.afterEach(async () => {
    core.setLanguage('vi');
    await tileCache.clearMapTileCache();
});

test('place-localization transliterates exact landmarks, CJK suffixes, Hanzi stems, parenthetical names, and bilingual objects', () => {
    assert.equal(loc.hasNonLatinScript('王府半岛酒店'), true);
    assert.equal(loc.hasNonLatinScript('The Peninsula Beijing'), false);
    assert.equal(loc.hasNonLatinScript(null), false);

    // Exact dictionary matches (VI includes native in parens, EN is clean English)
    assert.equal(loc.formatLocalizedPlaceName('王府半岛酒店', 'vi'), 'Khách sạn The Peninsula Bắc Kinh (王府半岛酒店)');
    assert.equal(loc.formatLocalizedPlaceName('王府半岛酒店', 'en'), 'The Peninsula Beijing');
    assert.equal(loc.formatLocalizedPlaceName('远东国际青年旅舍', 'vi'), 'Nhà trọ Thanh niên Quốc tế Viễn Đông (远东国际青年旅舍)');
    assert.equal(loc.formatLocalizedPlaceName('远东国际青年旅舍', 'en'), 'Beijing Far East International Youth Hostel');
    assert.equal(loc.formatLocalizedPlaceName('荷花市场', 'vi'), 'Chợ Hà Hoa (荷花市场)');
    assert.equal(loc.formatLocalizedPlaceName('荷花市场', 'en'), 'Hehua Market');
    assert.equal(loc.formatLocalizedPlaceName('北京丽晶酒店', 'vi'), 'Khách sạn Regent Bắc Kinh (北京丽晶酒店)');
    assert.equal(loc.formatLocalizedPlaceName('北京丽晶酒店', 'en'), 'Regent Beijing');
    assert.equal(loc.formatLocalizedPlaceName('7天酒店', 'vi'), 'Khách sạn 7 Days Inn (7天酒店)');
    assert.equal(loc.formatLocalizedPlaceName('北京古观象台', 'vi'), 'Đài thiên văn cổ Bắc Kinh (北京古观象台)');
    assert.equal(loc.formatLocalizedPlaceName('北京古观象台', 'en'), 'Beijing Ancient Observatory');
    assert.equal(loc.formatLocalizedLocationText('建国门南大街, 站东社区, Quận Đông Thành', 'vi'), 'Đại lộ Kiến Quốc Môn Nam, Khu phố Trạm Đông, Quận Đông Thành');
    assert.equal(loc.formatLocalizedLocationText('Jinbao Street, 大雅宝社区, Quận Đông Thành', 'en'), 'Jinbao Street, Dayabao Community, Dongcheng District');

    // Suffix rules & stem transliteration (known Hanzi, Latin mixed, bare suffix, unmapped glyphs)
    assert.equal(loc.transliterateCjkSegment('金鱼胡同', 'en'), 'Jinyu Hutong');
    assert.equal(loc.transliterateCjkSegment('王府井酒店', 'vi'), 'Khách sạn Vương Phủ Tỉnh');
    assert.equal(loc.transliterateCjkSegment('王府井酒店', 'en'), 'Wangfujing Hotel');
    assert.equal(loc.transliterateCjkSegment('新华大酒店', 'vi'), 'Khách sạn Tân Hoa');
    assert.equal(loc.transliterateCjkSegment('新华大酒店', 'en'), 'Xin Hua Grand Hotel');
    assert.equal(loc.transliterateCjkSegment('酒店', 'vi'), 'Khách sạn');
    assert.equal(loc.transliterateCjkSegment('酒店', 'en'), 'Hotel');
    assert.equal(loc.transliterateCjkSegment('北A京', 'en'), 'Bei A Jing');
    assert.equal(loc.transliterateCjkSegment('饕餮', 'vi'), null);
    assert.equal(loc.transliterateCjkSegment('饕酒店', 'vi'), null);
    assert.equal(loc.transliterateCjkSegment('Latin Only', 'vi'), null);
    assert.equal(loc.transliterateCjkSegment('', 'vi'), null);

    // Parenthetical names (exact match & custom Latin lead)
    assert.equal(loc.formatLocalizedPlaceName('Hehua Market (荷花市场)', 'vi'), 'Chợ Hà Hoa (荷花市场)');
    assert.equal(loc.formatLocalizedPlaceName('Chợ Hà Hoa (荷花市场)', 'vi'), 'Chợ Hà Hoa (荷花市场)');
    assert.equal(loc.formatLocalizedPlaceName('Hehua Market (荷花市场)', 'en'), 'Hehua Market');
    assert.equal(loc.formatLocalizedPlaceName('Custom Cafe (饕餮)', 'en'), 'Custom Cafe');
    assert.equal(loc.formatLocalizedPlaceName('Custom Cafe (饕餮)', 'vi'), 'Custom Cafe (饕餮)');

    // Bilingual string/map inputs & fallbacks
    assert.equal(loc.formatLocalizedPlaceName('王府半岛酒店', 'vi', { vi: 'Peninsula Bắc Kinh', en: 'The Peninsula Beijing' }), 'Peninsula Bắc Kinh (王府半岛酒店)');
    assert.equal(loc.formatLocalizedPlaceName('Hehua Market', 'vi', { vi: 'Chợ Hà Hoa (荷花市场)', en: 'Hehua Market' }), 'Chợ Hà Hoa (荷花市场)');
    assert.equal(loc.formatLocalizedPlaceName('荷花市场', 'vi', { vi: '荷花市场', en: 'Hehua Market' }), 'Chợ Hà Hoa (荷花市场)');
    assert.equal(loc.formatLocalizedPlaceName('Peninsula', 'vi', { vi: 'Peninsula Bắc Kinh', en: 'The Peninsula Beijing' }), 'Peninsula Bắc Kinh');
    assert.equal(loc.formatLocalizedPlaceName('王府半岛酒店', 'en', { vi: 'Peninsula', en: 'The Peninsula Beijing' }), 'The Peninsula Beijing');
    assert.equal(loc.formatLocalizedPlaceName('饕餮', 'vi', { en: 'Unknown Inn' }), 'Unknown Inn (饕餮)');
    assert.equal(loc.formatLocalizedPlaceName('饕餮', 'vi', { en: '饕餮' }), '饕餮');
    assert.equal(loc.formatLocalizedPlaceName('饕餮', 'en'), '饕餮');
    assert.equal(loc.formatLocalizedPlaceName('PlainHotel', 'en', 'Plain String'), 'Plain String');
    assert.equal(loc.formatLocalizedPlaceName(undefined, 'vi'), '');
    assert.equal(loc.formatLocalizedPlaceName('PlainHotel', 'vi'), 'Plain Hotel');
    assert.equal(loc.formatLocalizedPlaceName('PlainHotel', 'en'), 'Plain Hotel');
});

test('formatLocalizedLocationText and extractLocalizedOsmName localize districts, addresses, and OSM tags for VI/EN', () => {
    assert.equal(loc.formatLocalizedLocationText('', 'vi'), '');
    assert.equal(
        loc.formatLocalizedLocationText('Jinyu Hutong, 王府井社区, Quận Đông Thành', 'vi'),
        'Jinyu Hutong, Khu phố Vương Phủ Tỉnh, Quận Đông Thành'
    );
    assert.equal(
        loc.formatLocalizedLocationText('Jinyu Hutong, 王府井社区, Quận Đông Thành', 'en'),
        'Jinyu Hutong, Wangfujing Community, Dongcheng District'
    );
    assert.equal(
        loc.formatLocalizedLocationText('Dongcheng District, Beijing', 'vi'),
        'Quận Đông Thành, Bắc Kinh'
    );
    assert.equal(
        loc.formatLocalizedLocationText('饕餮, Tây Thành', 'en'),
        '饕餮, Xicheng'
    );
    assert.equal(
        loc.formatLocalizedLocationText('王府井社区', 'en', { vi: 'Vương Phủ Tỉnh', en: 'Wangfujing' }),
        'Wangfujing'
    );

    const pen = loc.extractLocalizedOsmName({ name: '王府半岛酒店', 'name:en': 'The Peninsula Beijing' }, 'vi');
    assert.equal(pen.name, 'Khách sạn The Peninsula Bắc Kinh (王府半岛酒店)');
    assert.equal(pen.bilingual.en, 'The Peninsula Beijing');

    const penEn = loc.extractLocalizedOsmName({ name: '王府半岛酒店', 'name:en': 'The Peninsula Beijing' }, 'en');
    assert.equal(penEn.name, 'The Peninsula Beijing');

    const viTag = loc.extractLocalizedOsmName({ name: '荷花市场', 'name:vi': 'Chợ Hà Hoa', int_name: 'Hehua Market' }, 'vi');
    assert.equal(viTag.name, 'Chợ Hà Hoa (荷花市场)');
    const viAlreadyParen = loc.extractLocalizedOsmName({ name: '荷花市场', 'alt_name:vi': 'Chợ Hà Hoa (荷花市场)', 'name:zh-Latn-pinyin': 'Hehua Shichang' }, 'vi');
    assert.equal(viAlreadyParen.name, 'Chợ Hà Hoa (荷花市场)');
    const pinyinOnly = loc.extractLocalizedOsmName({ 'name:pinyin': 'Wangfujing' }, 'en');
    assert.equal(pinyinOnly.name, 'Wangfujing');
    const altEnOnly = loc.extractLocalizedOsmName({ 'alt_name:en': 'Old Quarter' }, 'vi');
    assert.equal(altEnOnly.name, 'Old Quarter');
    const nativeOnlyVi = loc.extractLocalizedOsmName({ name: '荷花市场' }, 'vi');
    assert.equal(nativeOnlyVi.name, 'Chợ Hà Hoa (荷花市场)');
    const viOnlyTag = loc.extractLocalizedOsmName({ 'name:vi': 'Chợ Hà Hoa' }, 'en');
    assert.equal(viOnlyTag.name, 'Chợ Hà Hoa');

    const latinOsm = loc.extractLocalizedOsmName({ name: 'Grand Hotel' }, 'vi');
    assert.equal(latinOsm.name, 'Grand Hotel');
    assert.equal(loc.extractLocalizedOsmName(undefined, 'vi').name, '');
    assert.equal(loc.extractLocalizedOsmName({ name: '  ' }, 'en').name, '');
});

test('map tile URLs and per-language offline tile cache isolate VI and EN tiles cleanly', async () => {
    assert.equal(boundsHelper.buildTileKey(13, 100, 200), '13/100/200');
    assert.equal(boundsHelper.buildTileKey(13, 100, 200, 'vi'), 'vi/13/100/200');
    assert.equal(boundsHelper.buildTileKey(13, 100, 200, 'en'), 'en/13/100/200');

    assert.equal(boundsHelper.buildLocalizedTileUrl(13, 1, 2, 'vi', true), '/api/map-tile/13/1/2.png?lang=vi');
    assert.equal(boundsHelper.buildLocalizedTileUrl(13, 1, 2, 'en', true), '/api/map-tile/13/1/2.png?lang=en');
    assert.equal(boundsHelper.buildLocalizedTileUrl(13, 1, 2, 'en', false, false, 'https://proxy.example.dev/'), 'https://proxy.example.dev/api/map-tile/13/1/2.png?lang=en');
    assert.ok(boundsHelper.buildLocalizedTileUrl(13, 1, 2, 'en', false, false).includes('hl=en'));
    assert.ok(boundsHelper.buildLocalizedTileUrl(13, 1, 2, 'vi', false, false).includes('hl=vi'));
    const corsTileUrl = boundsHelper.buildLocalizedTileUrl(13, 1, 2, 'en', false, true);
    assert.ok(corsTileUrl.includes('tile.openstreetmap.org'));
    assert.ok(!corsTileUrl.includes('cartocdn.com'));

    const pts = [{ lat: 39.9042, lng: 116.4074 }];
    const fakePng = new Blob([new Uint8Array(1024)], { type: 'image/png' });
    const fetchMock = async () => ({ ok: true, status: 200, blob: async () => fakePng });

    await tileCache.precacheAreaTiles(pts, {
        tripId: 'trip-bj', lang: 'vi', zooms: [12], maxTiles: 4, batchDelayMs: 0, delayFn: async () => {}, fetchFn: fetchMock
    });
    assert.ok(await tileCache.inspectCachedArea(pts, undefined, 'vi'));
    assert.equal(await tileCache.inspectCachedArea(pts, undefined, 'en'), null);

    await tileCache.precacheAreaTiles(pts, {
        tripId: 'trip-bj', lang: 'en', zooms: [12], maxTiles: 4, batchDelayMs: 0, delayFn: async () => {}, fetchFn: fetchMock
    });
    assert.ok(await tileCache.inspectCachedArea(pts, undefined, 'en'));
    assert.ok(await tileCache.deleteCachedArea(pts, 'trip-bj', undefined, 'vi') > 0);
    assert.equal(await tileCache.inspectCachedArea(pts, undefined, 'vi'), null);
    assert.ok(await tileCache.inspectCachedArea(pts, undefined, 'en'));
});

test('Play tab selected pick button renders btn-accent + is-selected + is-picked and localizes CJK names', () => {
    const plan = {
        id: 'bj-1', mode: 'live', createdAt: '', headline: '', summary: '', notebookSummary: '',
        request: { origin: 'TP. Hồ Chí Minh', destination: 'Bắc Kinh', departDate: '2027-02-07', returnDate: '2027-02-13', days: 7, adults: 2, children: 0 },
        flights: [], hotels: [], places: [], itinerary: [],
        budget: { currency: 'VND', totalVnd: 0, perPersonVnd: 0, items: [] }, checklist: [], sources: []
    };
    const places = [
        { id: 'py-1', name: '荷花市场', category: 'play', area: '西城区', address: 'Hehua Market, 王府井社区, Quận Đông Thành', lat: 39.937, lng: 116.386, priceVnd: 0, priceNote: 'Free', highlight: '', transportHint: '', durationMin: 90, recommendedPeriod: 'morning', selected: true, day: 1 },
        { id: 'py-2', name: '故宫', category: 'play', area: '东城区', address: '东城区', lat: 39.916, lng: 116.397, priceVnd: 0, priceNote: 'Free', highlight: '', transportHint: '', durationMin: 120, recommendedPeriod: 'morning', selected: false, day: 1 }
    ];

    core.setLanguage('vi');
    const htmlVi = pickerRenderer.renderPlaceCategoryPickerTab(plan, places, 'play', { subFilter: 'all' });
    assert.ok(htmlVi.includes('Chợ Hà Hoa (荷花市场)'));
    assert.ok(htmlVi.includes('Khu phố Vương Phủ Tỉnh'));
    assert.ok(htmlVi.includes('tp-place-pick-btn btn-accent is-picked is-selected'));

    core.setLanguage('en');
    const htmlEn = pickerRenderer.renderPlaceCategoryPickerTab(plan, places, 'play', { subFilter: 'all' });
    assert.ok(htmlEn.includes('Hehua Market'));
    assert.ok(htmlEn.includes('Wangfujing Community'));
    assert.ok(htmlEn.includes('Dongcheng District'));
});
