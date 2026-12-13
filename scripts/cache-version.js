'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const CACHE_TOKEN = '__TP_CACHE_VERSION__';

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
        if (path.basename(file) === 'sw.js') continue;
        const stat = fs.statSync(file);
        hash.update(path.relative(srcDir, file));
        hash.update(String(stat.mtimeMs));
        hash.update(String(stat.size));
    }
    return `dev-${hash.digest('hex').slice(0, 10)}`;
}

function computeProdVersion(outDir) {
    const hash = crypto.createHash('sha256');
    for (const file of walkFiles(outDir)) {
        if (path.basename(file) === 'sw.js') continue;
        hash.update(path.relative(outDir, file));
        hash.update(fs.readFileSync(file));
    }
    return `prod-${hash.digest('hex').slice(0, 10)}`;
}

function renderServiceWorker(swSource, version, isProd) {
    let out = swSource.replace(CACHE_TOKEN, version);
    if (isProd) {
        out = out.replace("'./main.css',", "'./index.min.css',\n    './bundle.min.js',");
    }
    return out;
}

module.exports = {
    CACHE_TOKEN,
    computeDevVersion,
    computeProdVersion,
    renderServiceWorker
};
