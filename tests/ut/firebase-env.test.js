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

test('firebase-env detects test environment on localhost, 127.0.0.1, preview domains, and ?env=test', () => {
    const envMod = loadTs('src/services/firebase-env.ts');

    assert.equal(envMod.detectAppEnv({ hostname: 'localhost', search: '' }), 'test');
    assert.equal(envMod.detectAppEnv({ hostname: '127.0.0.1', search: '' }), 'test');
    assert.equal(envMod.detectAppEnv({ hostname: 'du-hi-preview.pages.dev', search: '' }), 'test');
    assert.equal(envMod.detectAppEnv({ hostname: 'staging.example.com', search: '?env=test' }), 'test');

    const testCollections = envMod.getFirebaseCollections({ hostname: 'localhost', search: '' });
    assert.deepEqual(testCollections, {
        trips: 'test_trips',
        hotels: 'test_hotels',
        dining: 'test_dining',
        attractions: 'test_attractions',
        reviews: 'test_reviews'
    });
    assert.equal(
        envMod.getActiveFirebaseConfig({ hostname: 'localhost', search: '' }).projectId,
        envMod.firebaseConfigTest.projectId
    );
});

test('firebase-env uses production ONLY on mquandvr.github.io and disables ?env=test there', () => {
    const envMod = loadTs('src/services/firebase-env.ts');

    assert.equal(envMod.detectAppEnv({ hostname: 'mquandvr.github.io', search: '' }), 'production');
    // ?env=test MUST be disabled on live production domain
    assert.equal(envMod.detectAppEnv({ hostname: 'mquandvr.github.io', search: '?env=test' }), 'production');
    assert.equal(envMod.isTestEnvironment({ hostname: 'mquandvr.github.io', search: '?env=test' }), false);

    const prodCollections = envMod.getFirebaseCollections({ hostname: 'mquandvr.github.io', search: '?env=test' });
    assert.deepEqual(prodCollections, {
        trips: 'trips',
        hotels: 'hotels',
        dining: 'dining',
        attractions: 'attractions',
        reviews: 'reviews'
    });
    assert.equal(
        envMod.getActiveFirebaseConfig({ hostname: 'mquandvr.github.io', search: '?env=test' }).projectId,
        envMod.firebaseConfigProd.projectId
    );
});

test('initFirebaseApp configures persistentLocalCache immediately after initializeApp', async () => {
    const envMod = loadTs('src/services/firebase-env.ts');
    envMod.resetFirebaseInitForTests();

    const callOrder = [];
    const state = await envMod.initFirebaseApp(
        { hostname: 'localhost', search: '' },
        {
            initializeApp: cfg => {
                callOrder.push(`init:${cfg.projectId}`);
                return { name: 'mock-app' };
            },
            persistentMultipleTabManager: () => {
                callOrder.push('tabManager');
                return { multiTab: true };
            },
            persistentLocalCache: opts => {
                callOrder.push('persistentLocalCache');
                return { opts };
            },
            initializeFirestore: (_app, settings) => {
                callOrder.push('initializeFirestore');
                return { settings };
            }
        }
    );

    assert.equal(state.isInitialized, true);
    assert.equal(state.env, 'test');
    assert.equal(state.isTestEnv, true);
    assert.equal(state.persistenceMode, 'persistentLocalCache');
    assert.equal(state.isPersistenceReady, true);
    assert.equal(state.persistenceError, '');
    assert.deepEqual(callOrder, [
        `init:${envMod.firebaseConfigTest.projectId}`,
        'tabManager',
        'persistentLocalCache',
        'initializeFirestore'
    ]);
});

test('firebase-env reuses prod config when test overrides are absent while preserving test_ prefix', () => {
    const envMod = loadTs('src/services/firebase-env.ts');
    assert.equal(envMod.hasDedicatedTestFirebaseConfig({}, envMod.firebaseConfigProd), false);
    assert.equal(
        envMod.hasDedicatedTestFirebaseConfig(
            { projectId: 'qa-proj', databaseUrl: 'https://qa.example.com' },
            envMod.firebaseConfigProd
        ),
        true
    );
    assert.equal(envMod.firebaseConfigTest.projectId, envMod.firebaseConfigProd.projectId);
    assert.equal(envMod.firebaseConfigTest.databaseUrl, envMod.firebaseConfigProd.databaseUrl);
    assert.equal(envMod.getCollectionName('trips', { hostname: 'localhost', search: '' }), 'test_trips');
    assert.equal(envMod.getCollectionName('hotels', { hostname: 'localhost', search: '' }), 'test_hotels');
});

test('initFirebaseApp wraps enablePersistence errors safely in try/catch and logs diagnostics', async () => {
    const envMod = loadTs('src/services/firebase-env.ts');
    envMod.resetFirebaseInitForTests();

    const origErr = console.error;
    const logs = [];
    console.error = (...args) => { logs.push(args); };
    try {
        const state = await envMod.initFirebaseApp(
            { hostname: 'mquandvr.github.io', search: '' },
            {
                initializeApp: () => ({ name: 'prod-app' }),
                getFirestore: () => ({
                    enablePersistence: async () => {
                        const e = new Error('failed-precondition-tabs');
                        e.code = 'failed-precondition';
                        throw e;
                    }
                })
            }
        );

        assert.equal(state.isInitialized, true);
        assert.equal(state.env, 'production');
        assert.equal(state.isPersistenceReady, false);
        assert.equal(state.persistenceError, 'failed-precondition-tabs');
        assert.ok(logs.length >= 1, 'Expected diagnostic console.error log');
        assert.equal(logs[0][1].code, 'failed-precondition');
    } finally {
        console.error = origErr;
    }
});

test('cloud-db normalizeCloudEndpoint prefixes test_trips in test env and trips in production', () => {
    const cloud = loadTs('src/services/cloud-db.service.ts');

    assert.equal(
        cloud.normalizeCloudEndpoint('https://du-hi-cloud-proxy.mquandvr.workers.dev', 'test_trips'),
        'https://du-hi-cloud-proxy.mquandvr.workers.dev/test_trips'
    );
    assert.equal(
        cloud.normalizeCloudEndpoint('https://demo.firebaseio.com', 'test_trips'),
        'https://demo.firebaseio.com/test_trips.json'
    );
    assert.equal(
        cloud.normalizeCloudEndpoint('https://du-hi-cloud-proxy.mquandvr.workers.dev', 'trips'),
        'https://du-hi-cloud-proxy.mquandvr.workers.dev/trips'
    );
});
