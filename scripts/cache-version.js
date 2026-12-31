'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const CACHE_TOKEN = '__TP_CACHE_VERSION__';
const CHUNK_MANIFEST_TOKEN = '__TP_CHUNK_MANIFEST__';

function walkFiles(dir, out = []) {
    if (!fs.existsSync(dir)) return out;
    const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walkFiles(full, out);
        else out.push(full);
    }
    return out;
}

function computeDevVersion(srcDir) {
    const hash = crypto.createHash('sha256');
    for (const file of walkFiles(srcDir)) {
        const stat = fs.statSync(file);
        hash.update(path.relative(srcDir, file));
        hash.update(String(stat.mtimeMs));
        hash.update(String(stat.size));
    }
    return `dev-${hash.digest('hex').slice(0, 10)}`;
}

function computeProdVersion(outDir, swSource = '') {
    const hash = crypto.createHash('sha256');
    for (const file of walkFiles(outDir)) {
        if (path.basename(file) === 'sw.js') continue;
        hash.update(path.relative(outDir, file));
        hash.update(fs.readFileSync(file));
    }
    if (swSource) {
        hash.update('sw.js');
        hash.update(swSource);
    }
    return `prod-${hash.digest('hex').slice(0, 10)}`;
}

function renderServiceWorker(swSource, version, isProd, chunkManifest = null) {
    if (!swSource.includes(CACHE_TOKEN)) {
        throw new Error(`Service worker template is missing required token: ${CACHE_TOKEN}`);
    }
    let out = swSource.replace(CACHE_TOKEN, version);
    const manifestMap = chunkManifest && typeof chunkManifest === 'object' ? chunkManifest : {};
    const manifestJson = JSON.stringify(manifestMap);
    if (out.includes(CHUNK_MANIFEST_TOKEN)) {
        out = out.replace(CHUNK_MANIFEST_TOKEN, manifestJson);
    }
    if (isProd) {
        const chunkEntries = Object.values(manifestMap)
            .filter(entry => typeof entry === 'string' && entry.startsWith('./chunks/'))
            .sort();
        const extraCssAssets = [
            './itinerary.min.css',
            './trip-form.min.css'
        ].map(entry => `    '${entry}',`).join('\n');
        const extraChunkLines = chunkEntries.map(entry => `    '${entry}',`).join('\n');
        const replacement = extraChunkLines
            ? `'./index.min.css',\n${extraCssAssets}\n    './bundle.min.js',\n${extraChunkLines}`
            : `'./index.min.css',\n${extraCssAssets}\n    './bundle.min.js',`;
        out = out.replace("'./main.css',", replacement);
    }
    return out;
}

module.exports = {
    CACHE_TOKEN,
    CHUNK_MANIFEST_TOKEN,
    computeDevVersion,
    computeProdVersion,
    renderServiceWorker
};
