'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..', '..');
const SW_REG_PATH = path.join(ROOT, 'src', 'sw-register.js');
const cv = require('../../scripts/cache-version');

test('sw-register.js prevents infinite reload loops on controllerchange and checks updates on online/visibility', async () => {
    const src = fs.readFileSync(SW_REG_PATH, 'utf8');
    const winListeners = new Map();
    const docListeners = new Map();
    const swListeners = new Map();
    const sessionData = new Map();
    let reloadCount = 0;
    let updateCalls = 0;
    let registerOpts = null;

    const registration = {
        installing: null,
        waiting: null,
        update() {
            updateCalls++;
            return Promise.resolve();
        },
        addEventListener() {}
    };

    const ctx = {
        Date, Number, console,
        sessionStorage: {
            getItem: k => sessionData.get(k) || null,
            setItem: (k, v) => sessionData.set(k, String(v))
        },
        navigator: {
            serviceWorker: {
                controller: {},
                addEventListener: (t, fn) => swListeners.set(t, fn),
                register: (_url, opts) => {
                    registerOpts = opts;
                    return Promise.resolve(registration);
                }
            }
        },
        window: {
            location: { reload: () => { reloadCount++; } },
            addEventListener: (t, fn) => winListeners.set(t, fn),
            setTimeout: () => 0
        },
        document: {
            visibilityState: 'visible',
            getElementById: () => null,
            addEventListener: (t, fn) => docListeners.set(t, fn)
        }
    };

    vm.runInNewContext(src, ctx, { filename: 'sw-register.js' });
    winListeners.get('load')();
    await new Promise(r => setImmediate(r));

    assert.equal(registerOpts.updateViaCache, 'none');
    assert.equal(updateCalls, 1);

    docListeners.get('visibilitychange')();
    winListeners.get('online')();
    assert.equal(updateCalls, 3);

    swListeners.get('controllerchange')();
    assert.equal(reloadCount, 1);
    assert.ok(sessionData.has('tp_sw_reloaded_at'));

    // Simulated reload within cooldown must NOT loop infinitely
    vm.runInNewContext(src, ctx, { filename: 'sw-register.js' });
    swListeners.get('controllerchange')();
    assert.equal(reloadCount, 1);
});

test('cache-version hashes sw.js changes, renders dev/prod SW, and fails fast when token is missing', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tp-sw-hash-'));
    const subDir = path.join(tmpDir, 'nested');
    try {
        fs.mkdirSync(subDir);
        fs.writeFileSync(path.join(tmpDir, 'index.html'), '<h1>hi</h1>', 'utf8');
        fs.writeFileSync(path.join(tmpDir, 'sw.js'), '// skip me', 'utf8');
        fs.writeFileSync(path.join(subDir, 'app.js'), 'export const ok = true;', 'utf8');

        const missingDev = cv.computeDevVersion(path.join(tmpDir, 'does-not-exist'));
        assert.match(missingDev, /^dev-[0-9a-f]{10}$/);
        const devV = cv.computeDevVersion(tmpDir);
        assert.match(devV, /^dev-[0-9a-f]{10}$/);
        assert.notEqual(devV, missingDev);

        const vNoSw = cv.computeProdVersion(tmpDir);
        const v1 = cv.computeProdVersion(tmpDir, 'const v = 1; // __TP_CACHE_VERSION__');
        const v2 = cv.computeProdVersion(tmpDir, 'const v = 2; // __TP_CACHE_VERSION__');
        assert.notEqual(v1, vNoSw);
        assert.notEqual(v1, v2, 'Editing sw.js alone must bump prod cache version');

        const renderedProd = cv.renderServiceWorker("const v = '__TP_CACHE_VERSION__'; const a = ['./main.css',];", v1, true);
        assert.ok(renderedProd.includes(v1));
        assert.ok(renderedProd.includes('./bundle.min.js'));
        assert.ok(renderedProd.includes('./index.min.css'));

        const renderedDev = cv.renderServiceWorker("const v = '__TP_CACHE_VERSION__'; const a = ['./main.css',];", devV, false);
        assert.ok(renderedDev.includes(devV));
        assert.ok(renderedDev.includes('./main.css'));

        assert.throws(() => cv.renderServiceWorker('const x = 1;', v1, true), /__TP_CACHE_VERSION__/);
    } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }
});
