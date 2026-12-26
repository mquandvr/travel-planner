'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const origNav = globalThis.navigator;
const origBroadcast = globalThis.BroadcastChannel;

test.afterEach(() => {
    Object.defineProperty(globalThis, 'navigator', { value: origNav, configurable: true });
    globalThis.BroadcastChannel = origBroadcast;
});

test('cloud-payload sanitizeCloudUrl and stripHeavyValuesDeep handle all edge cases', async () => {
    const cp = await loadTsModule(path.join(ROOT, 'src/services/cloud-payload.helper.ts'));
    assert.equal(cp.sanitizeCloudUrl(null), undefined);
    assert.equal(cp.sanitizeCloudUrl(undefined), undefined);
    assert.equal(cp.sanitizeCloudUrl('   '), undefined);
    assert.equal(cp.sanitizeCloudUrl('data:image/png;base64,abc'), undefined);
    assert.equal(cp.sanitizeCloudUrl('blob:http://localhost/123'), undefined);
    assert.equal(cp.sanitizeCloudUrl('http://localhost:3730/img.png'), undefined);
    assert.equal(cp.sanitizeCloudUrl('http://127.0.0.1:8080/a.png'), undefined);
    assert.equal(cp.sanitizeCloudUrl('/assets/hotels/old.jpg'), undefined);
    assert.equal(cp.sanitizeCloudUrl(`https://example.com/${'a'.repeat(520)}`), undefined);
    assert.equal(cp.sanitizeCloudUrl('ftp://invalid.example/a.png'), undefined);
    assert.equal(cp.sanitizeCloudUrl('https://cdn.example.com/photo.webp'), 'https://cdn.example.com/photo.webp');
    assert.equal(cp.sanitizeCloudUrl('./assets/icons/logo.png'), './assets/icons/logo.png');

    assert.equal(cp.stripHeavyValuesDeep(null), null);
    assert.equal(cp.stripHeavyValuesDeep('data:text/plain;base64,abc'), '');
    assert.equal(cp.stripHeavyValuesDeep('hello'), 'hello');
    assert.equal(cp.stripHeavyValuesDeep(42), 42);
    assert.equal(cp.stripHeavyValuesDeep(new Uint8Array([1, 2])), undefined);
    assert.deepEqual(
        cp.stripHeavyValuesDeep(['ok', 'blob:x', new ArrayBuffer(4), { keep: 1, rawOverpass: {}, img: 'data:x' }]),
        ['ok', { keep: 1 }]
    );
});

test('db.service handles navigator.storage edge cases and BroadcastChannel pub/sub cleanup cleanly', async () => {
    const db = await loadTsModule(path.join(ROOT, 'src/services/db.service.ts'));

    Object.defineProperty(globalThis, 'navigator', { value: undefined, configurable: true });
    assert.equal(await db.requestPersistentStorage(), false);

    Object.defineProperty(globalThis, 'navigator', {
        value: { storage: { persisted: async () => true, persist: async () => true } },
        configurable: true
    });
    assert.equal(await db.requestPersistentStorage(), true);

    Object.defineProperty(globalThis, 'navigator', {
        value: { storage: { persisted: async () => false, persist: async () => false } },
        configurable: true
    });
    assert.equal(await db.requestPersistentStorage(), false);

    Object.defineProperty(globalThis, 'navigator', {
        value: { storage: { persisted: async () => { throw new Error('blocked'); }, persist: async () => false } },
        configurable: true
    });
    assert.equal(await db.requestPersistentStorage(), false);

    // Real BroadcastChannel delivery and unsubscribe assertion
    const channels = [];
    globalThis.BroadcastChannel = class FakeBroadcastChannel {
        constructor(name) {
            this.name = name;
            this.listeners = new Set();
            channels.push(this);
        }
        addEventListener(type, fn) { if (type === 'message') this.listeners.add(fn); }
        removeEventListener(type, fn) { if (type === 'message') this.listeners.delete(fn); }
        postMessage(data) {
            for (const ch of channels) {
                if (ch !== this && ch.name === this.name) {
                    for (const fn of ch.listeners) fn({ data });
                }
            }
        }
        close() { this.listeners.clear(); }
    };

    const received = [];
    const unsub = db.subscribeSync(msg => received.push(msg));
    db.broadcastSync('trips-updated');
    db.broadcastSync('prefs-updated');
    assert.ok(received.includes('trips-updated'));
    assert.ok(received.includes('prefs-updated'));

    unsub();
    const countAfterUnsub = received.length;
    db.broadcastSync('trips-updated');
    assert.equal(received.length, countAfterUnsub, 'Unsubscribed listener must not receive further events');
});

test('place-reconcile.merge.helper creates and merges hotel, dining, and attraction records', async () => {
    const m = await loadTsModule(path.join(ROOT, 'src/services/place-reconcile.merge.helper.ts'));
    const now = '2026-12-26T00:00:00.000Z';

    const hotel = m.mergeHotelRecord(null, {
        name: 'Khách sạn Sông Hàn',
        nameEn: 'Han River Hotel',
        area: 'Hải Châu',
        address: '12 Bạch Đằng, Hải Châu, Đà Nẵng',
        lat: 16.0678,
        lng: 108.2244,
        images: ['https://cdn.example.com/h1.webp']
    }, 'Đà Nẵng', 'da-nang', now, 0);
    assert.ok(hotel.id.startsWith('ht-da-nang-'));
    assert.equal(hotel.stars, '4★');

    const hotelUpdated = m.mergeHotelRecord(hotel, {
        name: 'Khách sạn Sông Hàn',
        area: 'Hải Châu',
        address: '12 Bạch Đằng, Phường Hải Châu 1, Quận Hải Châu, Đà Nẵng',
        description: 'New description',
        lat: 16.0679,
        lng: 108.2245
    }, 'Đà Nẵng', 'da-nang', now, 0);
    assert.equal(hotelUpdated.id, hotel.id);
    assert.equal(hotelUpdated.lat, 16.0679);

    const dining = m.mergeDiningRecord(null, {
        name: 'Mì Quảng Bà Mua',
        area: 'Hải Châu',
        address: 'Đà Nẵng',
        lat: 16.06,
        lng: 108.22
    }, 'Đà Nẵng', 'da-nang', now);
    assert.ok(dining.id);
    const diningUpdated = m.mergeDiningRecord(dining, {
        name: 'Mì Quảng Bà Mua',
        area: 'Hải Châu',
        address: '19 Trần Bình Trọng, Đà Nẵng',
        openHours: '06:30–21:00',
        imageUrl: 'https://cdn.example.com/d1.webp',
        lat: 16.061,
        lng: 108.221
    }, 'Đà Nẵng', 'da-nang', now);
    assert.ok(diningUpdated.address.vi.includes('19 Trần Bình Trọng'));

    const attr = m.mergeAttractionRecord(null, {
        name: 'Cầu Rồng',
        area: 'Sơn Trà',
        address: 'Nguyễn Văn Linh, Đà Nẵng',
        lat: 16.0611,
        lng: 108.2275
    }, 'Đà Nẵng', 'da-nang', now);
    assert.ok(attr.id);
    const attrUpdated = m.mergeAttractionRecord(attr, {
        name: 'Cầu Rồng',
        area: 'Sơn Trà',
        address: 'Đường Nguyễn Văn Linh, Phước Ninh, Hải Châu, Đà Nẵng',
        imageUrl: 'https://cdn.example.com/a1.webp',
        lat: 16.0612,
        lng: 108.2276
    }, 'Đà Nẵng', 'da-nang', now);
    assert.equal(attrUpdated.id, attr.id);
});
