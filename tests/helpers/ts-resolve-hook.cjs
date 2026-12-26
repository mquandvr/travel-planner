'use strict';

const fs = require('node:fs');
const moduleApi = require('node:module');
const path = require('node:path');
const { fileURLToPath, pathToFileURL } = require('node:url');

function resolveTsCandidate(absBase) {
    if (fs.existsSync(absBase) && fs.statSync(absBase).isFile()) return absBase;
    if (fs.existsSync(`${absBase}.ts`)) return `${absBase}.ts`;
    if (fs.existsSync(path.join(absBase, 'index.ts'))) return path.join(absBase, 'index.ts');
    return null;
}

function neutralizeUnbackedNodeWebStorage() {
    for (const key of ['localStorage', 'sessionStorage']) {
        const desc = Object.getOwnPropertyDescriptor(globalThis, key);
        if (desc && desc.configurable && typeof desc.get === 'function') {
            Object.defineProperty(globalThis, key, {
                value: undefined,
                writable: true,
                configurable: true
            });
        }
    }
}

function ensureDomGlobals() {
    neutralizeUnbackedNodeWebStorage();
    if (typeof globalThis.HTMLElement === 'undefined') {
        globalThis.HTMLElement = class {};
    }
    if (typeof globalThis.customElements === 'undefined') {
        globalThis.customElements = { get: () => undefined, define: () => {} };
    }
    const buildGlobals = {
        __TP_STATIC_MODE__: false,
        __TP_PROD_BUILD__: false,
        __TP_CLOUD_PROXY_URL__: '',
        __TP_CLOUD_PROXY_URL_TEST__: '',
        __TP_CLOUD_SYNC_KEY__: '',
        __TP_FIREBASE_CONFIG_PROD__: '',
        __TP_FIREBASE_CONFIG_TEST__: '',
        __TP_MAPILLARY_TOKEN__: ''
    };
    for (const [key, val] of Object.entries(buildGlobals)) {
        if (typeof globalThis[key] === 'undefined') globalThis[key] = val;
    }
}

let isRegistered = false;
function registerTsResolveHook() {
    if (isRegistered || typeof moduleApi.registerHooks !== 'function') return;
    isRegistered = true;
    ensureDomGlobals();
    moduleApi.registerHooks({
        resolve(specifier, context, nextResolve) {
            if (specifier.startsWith('.') && context.parentURL && context.parentURL.startsWith('file:')) {
                const parentDir = path.dirname(fileURLToPath(context.parentURL));
                const hit = resolveTsCandidate(path.resolve(parentDir, specifier));
                if (hit) {
                    const url = pathToFileURL(hit).href;
                    return hit.endsWith('.ts')
                        ? { url, format: 'module-typescript', shortCircuit: true }
                        : { url, shortCircuit: true };
                }
            }
            if (specifier.startsWith('file:') && specifier.endsWith('.ts')) {
                return { url: specifier, format: 'module-typescript', shortCircuit: true };
            }
            return nextResolve(specifier, context);
        }
    });
}

function loadTsDirect(absPath) {
    registerTsResolveHook();
    return require(absPath);
}

async function loadTsModule(absPath) {
    registerTsResolveHook();
    const target = resolveTsCandidate(absPath) || absPath;
    return import(pathToFileURL(target).href);
}

async function loadTsBundle(entryCode, rootDir) {
    registerTsResolveHook();
    const merged = {};
    const re = /export\s*\{([^}]+)\}\s*from\s*['"]([^'"]+)['"]/g;
    for (const m of entryCode.matchAll(re)) {
        const target = resolveTsCandidate(path.resolve(rootDir, m[2])) || path.resolve(rootDir, m[2]);
        const mod = await import(pathToFileURL(target).href);
        for (const part of m[1].split(',')) {
            const cleaned = part.trim();
            if (!cleaned) continue;
            const [srcName, alias] = cleaned.split(/\s+as\s+/);
            const key = (alias || srcName).trim();
            merged[key] = mod[srcName.trim()];
        }
    }
    return merged;
}

neutralizeUnbackedNodeWebStorage();

module.exports = { registerTsResolveHook, loadTsDirect, loadTsModule, loadTsBundle };
