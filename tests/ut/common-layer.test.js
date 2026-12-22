'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const esbuild = require('esbuild');

function loadTs(relPath) {
    const abs = path.join(__dirname, '..', '..', relPath);
    const out = esbuild.buildSync({
        entryPoints: [abs],
        bundle: true,
        write: false,
        format: 'cjs',
        platform: 'node'
    });
    const mod = { exports: {} };
    const fn = new Function('exports', 'require', 'module', out.outputFiles[0].text);
    fn(mod.exports, require, mod);
    return mod.exports;
}

const common = loadTs('src/common/index.ts');

function createMemStorage() {
    const map = new Map();
    return {
        getItem: (k) => (map.has(k) ? map.get(k) : null),
        setItem: (k, v) => map.set(k, String(v)),
        removeItem: (k) => map.delete(k)
    };
}

test('storage.helper safely reads, writes, removes JSON and TTL bag entries', () => {
    const store = createMemStorage();
    assert.equal(common.lsSet('k1', 'v1', store), true);
    assert.equal(common.lsGet('k1', store), 'v1');
    assert.equal(common.lsRemove('k1', store), true);
    assert.equal(common.lsGet('k1', store), null);

    common.lsSetJson('obj', { a: 1, b: 'ok' }, store);
    assert.deepEqual(common.lsGetJson('obj', null, store), { a: 1, b: 'ok' });
    store.setItem('broken', '{invalid');
    assert.deepEqual(common.lsGetJson('broken', { fallback: true }, store), { fallback: true });

    common.lsWriteTtlBagEntry('bag', 'e1', { ts: 1000, v: 'old' }, 2, store);
    common.lsWriteTtlBagEntry('bag', 'e2', { ts: 2000, v: 'mid' }, 2, store);
    common.lsWriteTtlBagEntry('bag', 'e3', { ts: 3000, v: 'new' }, 2, store);
    assert.equal(common.lsReadTtlBagEntry('bag', 'e1', 5000, 3500, store), null);
    assert.equal(common.lsReadTtlBagEntry('bag', 'e2', 2000, 3500, store)?.v, 'mid');
    assert.equal(common.lsReadTtlBagEntry('bag', 'e2', 1000, 3500, store), null);
});

test('network.helper enforces timeout abort and rotates mirror fallback', async () => {
    let aborted = false;
    await assert.rejects(
        common.fetchWithTimeout(
            'https://example.com/slow',
            {},
            100,
            (_url, init) => new Promise((_res, rej) => {
                init.signal.addEventListener('abort', () => {
                    aborted = true;
                    rej(new Error('TIMED_OUT'));
                });
            })
        ),
        /TIMED_OUT/
    );
    assert.equal(aborted, true);

    const seen = [];
    const hit = await common.fetchWithMirrorFallback(
        ['https://m1.test', 'https://m2.test', 'https://m3.test'],
        async (url) => {
            seen.push(url);
            if (url === 'https://m1.test') throw new Error('502');
            if (url === 'https://m2.test') return null;
            return { ok: true, from: url };
        }
    );
    assert.deepEqual(seen, ['https://m1.test', 'https://m2.test', 'https://m3.test']);
    assert.deepEqual(hit, { ok: true, from: 'https://m3.test' });
});

test('currency, datetime, address, and map-links formatters work consistently', () => {
    assert.match(common.formatVnd(1250000), /1\.250\.000/);
    assert.equal(common.formatCompactVnd(1500000, 'vi'), '1,5M đ');
    assert.equal(common.formatCompactVnd(1500000, 'en'), '1.5M VND');
    assert.equal(common.formatCompactVnd(250000, 'vi'), '250K đ');
    assert.equal(common.formatShortPrice(0, 'Check live'), 'Check live');
    assert.equal(common.formatShortPrice(2500000), '2.5tr ₫');
    assert.equal(common.formatShortPrice(850000), '850k ₫');
    assert.equal(common.scalePriceByMode(1000000, 4, 'group'), 1000000);
    assert.equal(common.scalePriceByMode(1000000, 4, 'perPerson'), 250000);

    assert.equal(common.formatDateRangeDdMmYyyy('2026-07-01', '2026-07-04'), '01/07/2026 – 04/07/2026');
    assert.equal(common.formatGmtOffset(480), 'GMT+8');
    assert.equal(common.parseTimeToMinutes('09:30'), 570);
    assert.equal(common.formatMinutesToHHmm(570), '09:30');

    const fullAddr = common.formatFullAddress({
        address: '12 Nanjing East Rd, Huangpu, Shanghai',
        destination: 'Thượng Hải'
    });
    assert.equal(fullAddr, '12 Nanjing East Rd, Huangpu, Shanghai');
    assert.equal(common.buildCopyAddressText('The Bund', 'Shanghai'), 'The Bund - Shanghai');

    const cnLinks = common.buildMapLinks({
        name: 'The Bund',
        address: 'Zhongshan East 1st Rd',
        lat: 31.2397,
        lng: 121.4908,
        destination: 'Thượng Hải'
    });
    assert.equal(cnLinks.primary, 'amap');
    assert.match(cnLinks.amapUrl, /^https:\/\/uri\.amap\.com\/marker/);
    assert.match(cnLinks.geoUri, /^geo:31\.2397,121\.4908/);
});

test('common UI primitives escape dynamic HTML and render expected structure', () => {
    const chipsHtml = common.renderFilterChipGroup({
        items: [{ key: 'food', label: 'Ẩm thực <script>', count: 5 }],
        dataAttr: 'data-place-cat',
        activeValue: 'food',
        ariaLabel: 'Category filter',
        groupLabel: 'Danh mục',
        isPressable: true
    });
    assert.ok(chipsHtml.includes('Danh mục'));
    assert.ok(chipsHtml.includes('Ẩm thực &lt;script&gt;'));
    assert.ok(chipsHtml.includes('is-active'));
    assert.ok(chipsHtml.includes('aria-pressed="true"'));

    const dayPillsHtml = common.renderDaySelectorPills({
        placeId: 'p1',
        placeName: 'The Bund',
        totalDays: 3,
        assignedDays: [2],
        dayColors: ['#0f766e', '#2563eb'],
        dayShort: 'N',
        label: 'Ngày:',
        ariaLabel: 'Assign day',
        dayTitlePrefix: 'Ngày'
    });
    assert.ok(dayPillsHtml.includes('tp-day-chips-label'));
    assert.ok(dayPillsHtml.includes('Ngày:'));
    assert.ok(dayPillsHtml.includes('>N1<'));
    assert.ok(dayPillsHtml.includes('>N2<'));
    assert.ok(dayPillsHtml.includes('>N3<'));

    const clusterHtml = common.renderMapLinkCluster({
        name: 'Yu Garden',
        address: 'Shanghai',
        lat: 31.227,
        lng: 121.492,
        destination: 'Thượng Hải',
        copyText: 'Yu Garden - Shanghai',
        labels: {
            openMap: 'Mở bản đồ',
            amap: 'Amap ↗',
            amapShort: 'Amap ↗',
            googleMaps: 'Google Maps ↗',
            appleMaps: 'Apple Maps ↗',
            moreMaps: 'More',
            copyBtn: 'Copy',
            copyTip: 'Copy address'
        }
    });
    assert.ok(clusterHtml.includes('tp-action-cluster'));
    assert.ok(clusterHtml.includes('tp-btn-map-open'));
    assert.ok(clusterHtml.includes('Mở bản đồ'));
    assert.ok(clusterHtml.includes('Amap ↗'));
    assert.ok(clusterHtml.includes('Google Maps ↗'));
    assert.ok(clusterHtml.includes('data-copy-addr="Yu Garden - Shanghai"'));
    assert.ok(clusterHtml.includes('is-icon-only'));
    assert.ok(!clusterHtml.includes('Cao Đức'));

    const inlineDirHtml = common.renderMapLinkCluster({
        name: 'Yu Garden',
        address: 'Shanghai',
        lat: 31.227,
        lng: 121.492,
        destination: 'Thượng Hải',
        copyText: 'Yu Garden - Shanghai',
        variant: 'inline-link',
        labels: {
            openMap: 'Mở bản đồ',
            amap: 'Amap ↗',
            amapShort: 'Amap ↗',
            googleMaps: 'Google Maps ↗',
            appleMaps: 'Apple Maps ↗',
            moreMaps: 'More',
            copyBtn: 'Copy',
            copyTip: 'Copy address'
        }
    });
    assert.ok(inlineDirHtml.includes('tp-dir-link-trigger'));
    assert.ok(inlineDirHtml.includes('Mở bản đồ'));
    assert.ok(inlineDirHtml.includes('Google Maps ↗'));

    const popHtml = common.renderPopoverMenu({
        id: 'test-pop',
        triggerHtml: '<span>Tùy chỉnh</span>',
        contentHtml: '<p>Body</p>'
    });
    assert.ok(popHtml.includes('<details class="tp-pop-menu" id="test-pop">'));
    assert.ok(popHtml.includes('tp-pop-menu-body'));

    const imgHtml = common.renderSafeImage({
        src: 'https://example.com/a.jpg',
        alt: 'Photo "1"',
        className: 'tp-place-thumb',
        fallbackSrc: './assets/fallback.svg'
    });
    assert.ok(imgHtml.includes('data-safe-img="1"'));
    assert.ok(imgHtml.includes('alt="Photo &quot;1&quot;"'));
    assert.ok(imgHtml.includes('data-fallback-src="./assets/fallback.svg"'));

    const emptyImgHtml = common.renderSafeImage({
        src: '',
        alt: 'Empty',
        className: 'tp-place-thumb',
        emptyHtml: '<span class="empty-fb">no-img</span>'
    });
    assert.equal(emptyImgHtml, '<span class="empty-fb">no-img</span>');
});
