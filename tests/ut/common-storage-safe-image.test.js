'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const origIdb = global.indexedDB;
const origLs = global.localStorage;
let storage;
let safeImage;

test.before(async () => {
    storage = await loadTsModule(path.join(ROOT, 'src/common/data/storage.helper.ts'));
    safeImage = await loadTsModule(path.join(ROOT, 'src/common/ui/safe-image.ts'));
});

test.afterEach(() => {
    global.indexedDB = origIdb;
    global.localStorage = origLs;
});

test('storage.helper & safe-image cover 100% of localStorage, TTL bag, IndexedDB, and safe-image branches', async () => {
    const map = new Map();
    const fakeLs = {
        getItem: k => (map.has(k) ? map.get(k) : null),
        setItem: (k, v) => map.set(k, v),
        removeItem: k => map.delete(k)
    };
    const throwingLs = {
        getItem: () => { throw new Error('err'); },
        setItem: () => { throw new Error('err'); },
        removeItem: () => { throw new Error('err'); }
    };
    global.localStorage = undefined;
    assert.equal(storage.lsGet('k'), null);
    global.localStorage = fakeLs;
    assert.equal(storage.lsSet('k', 'v'), true);
    assert.equal(storage.lsGet('k'), 'v');
    assert.equal(storage.lsRemove('k'), true);
    assert.equal(storage.lsGet('k', null), null);
    assert.equal(storage.lsSet('k', 'v', null), false);
    assert.equal(storage.lsRemove('k', null), false);
    assert.equal(storage.lsGet('k', throwingLs), null);
    assert.equal(storage.lsSet('k', 'v', throwingLs), false);
    assert.equal(storage.lsRemove('k', throwingLs), false);

    assert.equal(storage.lsSet('badjson', '{bad'), true);
    assert.equal(storage.lsGetJson('badjson', 'fb'), 'fb');
    assert.equal(storage.lsSet('prim', '123'), true);
    assert.equal(storage.lsReadTtlBagEntry('prim', 'a', 1000, 100), null);
    const cyclic = {}; cyclic.self = cyclic;
    assert.equal(storage.lsSetJson('cyc', cyclic), false);

    assert.equal(storage.lsReadTtlBagEntry('bag', 'a', 1000, 100), null);
    assert.equal(storage.lsWriteTtlBagEntry('bag', 'a', { ts: 0 }, 2), true);
    assert.equal(storage.lsWriteTtlBagEntry('bag', 'b', { ts: 0 }, 2), true);
    assert.equal(storage.lsWriteTtlBagEntry('bag', 'c', { ts: 30 }, 2), true);
    assert.equal(storage.lsReadTtlBagEntry('bag', 'a', 1000, 50), null);
    assert.equal(storage.lsReadTtlBagEntry('bag', 'c', 1000, 50).ts, 30);
    assert.equal(storage.lsReadTtlBagEntry('bag', 'c', 10, 50), null);
    assert.equal(storage.lsWriteTtlBagEntry('bag2', 'x', { ts: 10 }, 0), true);

    global.indexedDB = undefined;
    assert.equal(await storage.openIndexedDb('db', 1, () => {}), null);
    let upgraded = false;
    global.indexedDB = {
        open: () => {
            const req = { result: { id: 1 } };
            queueMicrotask(() => { req.onupgradeneeded?.(); req.onsuccess?.(); });
            return req;
        }
    };
    assert.equal((await storage.openIndexedDb('db', 1, () => { upgraded = true; })).id, 1);
    assert.equal(upgraded, true);
    global.indexedDB = { open: () => { const req = {}; queueMicrotask(() => req.onerror?.()); return req; } };
    assert.equal(await storage.openIndexedDb('db', 1, () => {}), null);
    global.indexedDB = { open: () => { throw new Error('idb'); } };
    assert.equal(await storage.openIndexedDb('db', 1, () => {}), null);

    const makeMockDb = (mode) => ({
        close() { if (mode === 'close-throw') throw new Error('closed'); },
        transaction: () => {
            if (mode === 'tx-throw') throw new Error('tx');
            const tx = {
                objectStore: () => ({
                    get: () => {
                        const r = { result: 'val' };
                        queueMicrotask(() => {
                            if (mode === 'ok' || mode === 'close-throw') r.onsuccess?.();
                            else if (mode === 'err') r.onerror?.();
                            else tx.onabort?.();
                            r.onerror?.();
                        });
                        return r;
                    },
                    openCursor: () => {
                        let i = 0;
                        const rows = ['r1', 'r2'];
                        const r = { result: null };
                        const step = () => {
                            if (mode === 'err') { r.onerror?.(); tx.onabort?.(); return; }
                            if (mode === 'abort') { tx.onabort?.(); r.onerror?.(); return; }
                            if (i < rows.length) { r.result = { value: rows[i++], continue: () => queueMicrotask(step) }; r.onsuccess?.(); }
                            else { r.result = null; r.onsuccess?.(); r.onerror?.(); }
                        };
                        queueMicrotask(step);
                        return r;
                    }
                })
            };
            queueMicrotask(() => {
                if (mode === 'write-ok') { tx.oncomplete?.(); tx.onerror?.(); }
                else if (mode === 'write-err') { tx.onerror?.(); tx.onabort?.(); }
                else if (mode === 'write-abort') { tx.onabort?.(); tx.oncomplete?.(); }
            });
            return tx;
        }
    });
    assert.equal(await storage.runIndexedDbRead(makeMockDb('ok'), 's', st => st.get('k'), 'fb'), 'val');
    assert.equal(await storage.runIndexedDbRead(makeMockDb('close-throw'), 's', st => st.get('k'), 'fb'), 'val');
    assert.equal(await storage.runIndexedDbRead(makeMockDb('err'), 's', st => st.get('k'), 'fb'), 'fb');
    assert.equal(await storage.runIndexedDbRead(makeMockDb('abort'), 's', st => st.get('k'), 'fb'), 'fb');
    assert.equal(await storage.runIndexedDbRead(makeMockDb('tx-throw'), 's', st => st.get('k'), 'fb'), 'fb');

    const seenRows = [];
    await storage.runIndexedDbCursor(makeMockDb('ok'), 's', v => seenRows.push(v));
    assert.deepEqual(seenRows, ['r1', 'r2']);
    await storage.runIndexedDbCursor(makeMockDb('err'), 's', () => {});
    await storage.runIndexedDbCursor(makeMockDb('abort'), 's', () => {});
    await storage.runIndexedDbCursor(makeMockDb('tx-throw'), 's', () => {});

    assert.equal(await storage.runIndexedDbWrite(makeMockDb('write-ok'), 's', () => {}), true);
    assert.equal(await storage.runIndexedDbWrite(makeMockDb('write-err'), 's', () => {}), false);
    assert.equal(await storage.runIndexedDbWrite(makeMockDb('write-abort'), 's', () => {}), false);
    assert.equal(await storage.runIndexedDbWrite(makeMockDb('tx-throw'), 's', () => {}), false);

    assert.equal(safeImage.renderSafeImage({ src: '', alt: 'x', className: 'c', emptyHtml: '<span>empty</span>' }), '<span>empty</span>');
    assert.equal(safeImage.renderSafeImage({ src: '', alt: 'x', className: 'c' }), '');
    const imgHtml = safeImage.renderSafeImage({
        src: 'https://example.com/a.jpg', alt: 'A', className: 'img', fallbackSrc: 'https://example.com/fb.jpg',
        width: 100, height: 80, loading: 'eager', topic: 'food', placeName: 'Pho'
    });
    assert.ok(imgHtml.includes('data-fallback-src="https://example.com/fb.jpg"') && imgHtml.includes('loading="eager"'));
    const minImgHtml = safeImage.renderSafeImage({ src: 'https://example.com/min.jpg', alt: 'M', className: 'm' });
    assert.ok(minImgHtml.includes('loading="lazy"') && !minImgHtml.includes('data-fallback-src'));
    const badFbImg = safeImage.renderSafeImage({ src: 'https://example.com/min.jpg', alt: 'M', className: 'm', fallbackSrc: 'javascript:alert(1)' });
    assert.ok(!badFbImg.includes('data-fallback-src'));

    const mkImg = (dataset = {}) => {
        const listeners = [];
        return { dataset, src: '', hidden: false, addEventListener: (_t, fn) => listeners.push(fn), fireError: () => listeners.forEach(f => f()) };
    };
    const img1 = mkImg({ fallbackSrc: 'https://example.com/fb.jpg' });
    const img2 = mkImg({ progImgBound: '1' });
    const img3 = mkImg({ safeImgBound: '1' });
    safeImage.bindSafeImages({ querySelectorAll: () => [img1, img2, img3] });
    img1.fireError();
    assert.equal(img1.src, 'https://example.com/fb.jpg');
    img1.fireError();
    assert.equal(img1.hidden, true);
    img2.fireError();
    assert.equal(img2.hidden, false);
});
