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

const mapLinks = loadTs('src/features/map/domain/map-links.helper.ts');

test('isChinaDestination detects mainland China destinations and excludes other countries', () => {
    assert.equal(mapLinks.isChinaDestination('Thượng Hải, Trung Quốc'), true);
    assert.equal(mapLinks.isChinaDestination('Beijing'), true);
    assert.equal(mapLinks.isChinaDestination('Thành Đô'), true);
    assert.equal(mapLinks.isChinaDestination('Tokyo, Japan'), false);
    assert.equal(mapLinks.isChinaDestination('Đà Nẵng, Việt Nam'), false);
    assert.equal(mapLinks.isChinaDestination('Bangkok, Thailand'), false);
});

test('buildAmapUrl uses lng,lat order and callnative=1 when coords exist', () => {
    const url = mapLinks.buildAmapUrl('The Bund', 'Zhongshan East 1st Rd', 31.2397, 121.4908);
    assert.equal(
        url,
        'https://uri.amap.com/marker?position=121.4908,31.2397&name=The%20Bund&callnative=1'
    );
});

test('buildAmapUrl falls back to search URL when coords are missing', () => {
    const url = mapLinks.buildAmapUrl('Yu Garden', 'Shanghai');
    assert.match(url, /^https:\/\/ditu\.amap\.com\/search\?query=/);
    assert.match(url, /Yu%20Garden/);
});

test('buildAppleMapsUrl encodes query and attaches ll coords when available', () => {
    const url = mapLinks.buildAppleMapsUrl('Senso-ji', 'Asakusa, Tokyo', 35.7148, 139.7967);
    assert.equal(
        url,
        'https://maps.apple.com/?q=Senso-ji%2C%20Asakusa%2C%20Tokyo&ll=35.7148,139.7967'
    );
});

test('buildMultiMapLinks prioritizes amap for China and google for non-China', () => {
    const shanghai = mapLinks.buildMultiMapLinks({
        name: 'Oriental Pearl Tower',
        address: '1 Century Ave, Pudong',
        lat: 31.2397,
        lng: 121.4998,
        destination: 'Thượng Hải'
    });
    assert.equal(shanghai.primary, 'amap');
    assert.match(shanghai.amapUrl, /^https:\/\/uri\.amap\.com\/marker/);
    assert.match(shanghai.googleMapsUrl, /^https:\/\/www\.google\.com\/maps\/search/);
    assert.match(shanghai.appleMapsUrl, /^https:\/\/maps\.apple\.com\//);

    const tokyo = mapLinks.buildMultiMapLinks({
        name: 'Shibuya Crossing',
        address: 'Shibuya, Tokyo',
        lat: 35.6595,
        lng: 139.7005,
        destination: 'Tokyo'
    });
    assert.equal(tokyo.primary, 'google');
});
