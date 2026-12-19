'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const esbuild = require('esbuild');

function loadTs(relPath) {
    const abs = path.join(__dirname, '..', '..', relPath);
    const out = esbuild.buildSync({ entryPoints: [abs], bundle: true, write: false, format: 'cjs', platform: 'node' });
    const mod = { exports: {} };
    new Function('exports', 'require', 'module', out.outputFiles[0].text)(mod.exports, require, mod);
    return mod.exports;
}

const src = loadTs('src/features/itinerary/infrastructure/hotel-area-source.helper.ts');
const BOUNDS = { south: 35.65, west: 139.68, north: 35.72, east: 139.78 };

function reply(status, body, contentType = 'application/json') {
    const text = typeof body === 'string' ? body : JSON.stringify(body);
    return new Response(text, { status, headers: { 'Content-Type': contentType } });
}

const overpassOk = { elements: [{ id: 1, type: 'node', lat: 35.7, lon: 139.7, tags: { tourism: 'hotel', name: 'Shiba Park Hotel' } }] };
const nominatimRows = [{
    osm_id: 42, osm_type: 'way', lat: '35.66', lon: '139.74', category: 'tourism', type: 'hotel', name: 'The Ritz-Carlton',
    namedetails: { name: 'The Ritz-Carlton', 'name:en': 'The Ritz-Carlton Tokyo' }, extratags: { stars: '5' },
    address: { road: 'Akasaka', house_number: '9-7-1', suburb: 'Minato' }
}];

test('rotates to the next Overpass mirror when the primary returns 502', async () => {
    const calls = [];
    const res = await src.fetchAreaHotelElements(BOUNDS, 'vi', undefined, async (url) => {
        calls.push(url);
        return calls.length === 1 ? reply(502, '# 502 Gateway Timeout', 'text/plain') : reply(200, overpassOk);
    });
    assert.equal(res.status, 'ok');
    assert.equal(res.source, 'overpass');
    assert.equal(res.elements[0].tags.name, 'Shiba Park Hotel');
    assert.equal(calls[0], src.OVERPASS_ENDPOINTS[0]);
    assert.equal(calls[1], src.OVERPASS_ENDPOINTS[1]);
});

test('treats HTTP 200 HTML/remark error bodies as failures and falls back to Nominatim', async () => {
    const html = '<html><body><strong>Error</strong>: runtime error: open64</body></html>';
    const res = await src.fetchAreaHotelElements(BOUNDS, 'en', undefined, async (url) => {
        if (url.includes('nominatim')) {
            assert.match(url, /bounded=1/);
            assert.match(url, /viewbox=139\.68000%2C35\.72000%2C139\.78000%2C35\.65000/);
            return reply(200, nominatimRows);
        }
        if (url.includes('private.coffee')) return reply(200, html, 'text/html');
        if (url.includes('mail.ru')) return reply(200, { elements: [], remark: 'runtime error: Query timed out' });
        return reply(502, 'busy', 'text/plain');
    });
    assert.equal(res.status, 'ok');
    assert.equal(res.source, 'nominatim');
    const el = res.elements[0];
    assert.equal(el.lat, 35.66);
    assert.equal(el.tags['name:en'], 'The Ritz-Carlton Tokyo');
    assert.equal(el.tags.stars, '5');
    assert.equal(el.tags['addr:suburb'], 'Minato');
});

test('reports unavailable when every source fails, and aborted when the caller cancels', async () => {
    const down = await src.fetchAreaHotelElements(BOUNDS, 'vi', undefined, async () => { throw new TypeError('Failed to fetch'); });
    assert.deepEqual(down, { status: 'unavailable' });

    const ctrl = new AbortController();
    ctrl.abort();
    const aborted = await src.fetchAreaHotelElements(BOUNDS, 'vi', ctrl.signal, async () => reply(200, overpassOk));
    assert.deepEqual(aborted, { status: 'aborted' });
});

test('parseOverpassPayload keeps valid empty results but rejects malformed bodies', () => {
    assert.deepEqual(src.parseOverpassPayload('{"elements":[]}'), []);
    assert.equal(src.parseOverpassPayload('<?xml version="1.0"?><html/>'), null);
    assert.equal(src.parseOverpassPayload('{"remark":"x"}'), null);
});
