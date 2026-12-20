'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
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

test('ux.service manages IntentState and reduced-motion/view-transition fallbacks safely in Node', () => {
    const ux = loadTs('src/services/ux.service.ts');
    assert.equal(typeof ux.runViewTransition, 'function');
    let ran = false;
    ux.runViewTransition(() => { ran = true; });
    assert.equal(ran, true);
    assert.equal(ux.isWakeLockSupported(), false);
    assert.equal(ux.isWakeLockActive(), false);
});

test('db.service exports IndexedDB + BroadcastChannel sync helpers safely', () => {
    const db = loadTs('src/services/db.service.ts');
    assert.equal(typeof db.loadTripsFromDb, 'function');
    assert.equal(typeof db.saveAllTripsToDb, 'function');
    assert.equal(typeof db.requestPersistentStorage, 'function');
    assert.equal(typeof db.broadcastSync, 'function');
    assert.equal(typeof db.subscribeSync, 'function');
});

test('index.html and sw.js use relative ./ paths for GitHub Pages compatibility', () => {
    const html = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'index.html'), 'utf8');
    const sw = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'sw.js'), 'utf8');
    assert.match(html, /href="\.\/assets\/logo\.svg"/);
    assert.match(html, /href="\.\/manifest\.webmanifest"/);
    assert.match(html, /src="\.\/sw-register\.js"/);
    assert.match(html, /<app-offline-banner/);
    assert.match(html, /<app-bottom-nav/);
    assert.match(html, /<app-bottom-sheet/);
    assert.match(html, /<app-intent-panel/);
    assert.match(sw, /'\.\/'/);
    assert.match(sw, /SKIP_WAITING/);
    assert.match(sw, /__TP_CACHE_VERSION__/);
    assert.match(sw, /cache:\s*'no-store'/);
    assert.match(sw, /googleapis\.com/);
    assert.match(sw, /self\.skipWaiting\(\)/);
    assert.match(sw, /self\.clients\.claim\(\)/);

    const swReg = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'sw-register.js'), 'utf8');
    assert.match(swReg, /updateViaCache:\s*'none'/);
    assert.match(swReg, /registration\.update\(\)/);
    assert.match(swReg, /controllerchange/);
});

test('cache-version helper computes automatic dev/prod hashes and injects SW cache name', () => {
    const cv = require('../../scripts/cache-version');
    const srcDir = path.join(__dirname, '..', '..', 'src');
    const devVer = cv.computeDevVersion(srcDir);
    assert.match(devVer, /^dev-[a-f0-9]{10}$/);

    const swSrc = fs.readFileSync(path.join(srcDir, 'sw.js'), 'utf8');
    const devSw = cv.renderServiceWorker(swSrc, devVer, false);
    assert.ok(devSw.includes(`tp-offline-\${CACHE_VERSION}-${devVer}`) || devSw.includes(`tp-offline-v2-${devVer}`));
    assert.ok(!devSw.includes('__TP_CACHE_VERSION__'));

    const prodSw = cv.renderServiceWorker(swSrc, 'prod-1234567890', true);
    assert.ok(prodSw.includes('prod-1234567890'));
    assert.ok(prodSw.includes('./bundle.min.js'));
    assert.ok(prodSw.includes('./index.min.css'));
});

test('app-select and app-loading-stage bundle cleanly', () => {
    const sel = loadTs('src/components/app-select.ts');
    const loader = loadTs('src/components/app-loading-stage.ts');
    assert.equal(typeof sel.enhanceCustomSelects, 'function');
    assert.equal(typeof loader.registerLoadingStage, 'function');
});
