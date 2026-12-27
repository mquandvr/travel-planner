'use strict';

const fs = require('fs');
const path = require('path');
const http = require('http');
const esbuild = require('esbuild');
const { createPluginDiscoveryPlugin } = require('./scripts/plugin-discovery');
const { computeDevVersion, renderServiceWorker } = require('./scripts/cache-version');
const { loadEnv, getServerConfig } = require('./server/env');
const { handleApi, sendJson } = require('./server/api-router');

loadEnv(__dirname);

const SRC = path.join(__dirname, 'src');
const DIST_WEB = path.join(__dirname, 'dist-web');

function buildDevDefines() {
    return {
        __TP_STATIC_MODE__: 'false',
        __TP_PROD_BUILD__: 'false',
        __TP_CLOUD_PROXY_URL__: JSON.stringify(process.env.CLOUD_PROXY_URL || ''),
        __TP_CLOUD_PROXY_URL_TEST__: JSON.stringify(process.env.CLOUD_PROXY_URL_TEST || ''),
        __TP_CLOUD_SYNC_KEY__: JSON.stringify(process.env.CLOUD_SYNC_KEY || ''),
        __TP_FIREBASE_CONFIG_PROD__: JSON.stringify(process.env.FIREBASE_CONFIG_PROD || ''),
        __TP_FIREBASE_CONFIG_TEST__: JSON.stringify(process.env.FIREBASE_CONFIG_TEST || ''),
        __TP_MAPILLARY_TOKEN__: JSON.stringify(process.env.VITE_MAPILLARY_TOKEN || '')
    };
}

function resolveDistChunkFile(rel) {
    const exact = path.resolve(DIST_WEB, rel);
    if (exact.startsWith(DIST_WEB + path.sep) && fs.existsSync(exact) && fs.statSync(exact).isFile()) {
        return exact;
    }
    const prefixMatch = rel.match(/^chunks\/([a-z0-9._-]+)-[A-Z0-9]{6,12}\.js$/i);
    if (!prefixMatch) return null;
    const chunksDir = path.join(DIST_WEB, 'chunks');
    if (!fs.existsSync(chunksDir)) return null;
    const prefix = `${prefixMatch[1]}-`;
    const candidate = fs.readdirSync(chunksDir).find(name => name.startsWith(prefix) && name.endsWith('.js'));
    return candidate ? path.join(chunksDir, candidate) : null;
}

const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.json': 'application/json; charset=utf-8',
    '.webmanifest': 'application/manifest+json; charset=utf-8'
};

const server = http.createServer(async (req, res) => {
    let urlPath = '/';
    try {
        urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
    } catch {
        res.writeHead(400);
        res.end('Bad Request');
        return;
    }

    if (urlPath.startsWith('/api/')) {
        try {
            const handled = await handleApi(req, res, urlPath);
            if (!handled) sendJson(res, 404, { error: 'API route not found' });
        } catch (err) {
            const msg = err instanceof Error ? err.message : 'Internal server error';
            const status = msg === 'INVALID_JSON' ? 400 : msg === 'PAYLOAD_TOO_LARGE' ? 413 : 500;
            sendJson(res, status, { error: msg });
        }
        return;
    }

    const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
    const abs = path.resolve(SRC, rel);

    if (abs !== SRC && !abs.startsWith(SRC + path.sep)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
    }

    if (rel === 'sw.js') {
        const swSrc = fs.readFileSync(abs, 'utf8');
        const version = computeDevVersion(SRC);
        res.writeHead(200, {
            'Content-Type': MIME['.js'],
            'Cache-Control': 'no-cache, no-store, must-revalidate'
        });
        res.end(renderServiceWorker(swSrc, version, false, { guide: './chunks/guide-dev.js' }));
        return;
    }

    if (rel === 'chunk-manifest.json') {
        const version = computeDevVersion(SRC);
        res.writeHead(200, {
            'Content-Type': MIME['.json'],
            'Cache-Control': 'no-cache, no-store, must-revalidate'
        });
        res.end(JSON.stringify({ version, chunks: { guide: './chunks/guide-dev.js' }, files: ['./chunks/guide-dev.js'] }));
        return;
    }

    if (/^chunks\/guide-[^/]+\.js$/i.test(rel)) {
        const builtGuide = await esbuild.build({
            entryPoints: [path.join(SRC, 'features', 'guide', 'index.ts')],
            bundle: true,
            write: false,
            format: 'esm',
            target: 'es2021',
            define: buildDevDefines(),
            plugins: [createPluginDiscoveryPlugin(SRC)]
        });
        res.writeHead(200, {
            'Content-Type': MIME['.js'],
            'Cache-Control': 'no-cache, no-store, must-revalidate'
        });
        res.end(builtGuide.outputFiles[0].text);
        return;
    }

    if (rel.startsWith('chunks/') && rel.endsWith('.js')) {
        const distChunk = resolveDistChunkFile(rel);
        if (distChunk) {
            res.writeHead(200, {
                'Content-Type': MIME['.js'],
                'Cache-Control': 'no-cache'
            });
            fs.createReadStream(distChunk).pipe(res);
            return;
        }
    }

    if (rel === 'main.ts') {
        const built = await esbuild.build({
            entryPoints: [abs],
            bundle: true,
            write: false,
            format: 'esm',
            target: 'es2021',
            define: buildDevDefines(),
            plugins: [createPluginDiscoveryPlugin(SRC)]
        });
        res.writeHead(200, {
            'Content-Type': MIME['.js'],
            'Cache-Control': 'no-cache, no-store, must-revalidate'
        });
        res.end(built.outputFiles[0].text);
        return;
    }

    if (!fs.existsSync(abs) || fs.statSync(abs).isDirectory()) {
        res.writeHead(404);
        res.end('Not Found');
        return;
    }

    const ext = path.extname(abs).toLowerCase();
    const headers = { 'Content-Type': MIME[ext] || 'application/octet-stream' };
    if (ext === '.html' || ext === '.css' || ext === '.js') {
        headers['Cache-Control'] = 'no-cache';
    } else if (ext === '.webp' || ext === '.svg' || ext === '.png' || ext === '.jpg' || ext === '.woff2') {
        headers['Cache-Control'] = 'public, max-age=86400';
    }
    res.writeHead(200, headers);
    fs.createReadStream(abs).pipe(res);
});

server.keepAliveTimeout = 2000;
server.headersTimeout = 5000;

async function stopEsbuild() {
    if (typeof esbuild.stop === 'function') {
        try { await esbuild.stop(); } catch { /* ignore */ }
    }
}

let isShuttingDown = false;
function shutdownServer() {
    if (isShuttingDown) return;
    isShuttingDown = true;
    const forceExit = setTimeout(() => process.exit(0), 500);
    forceExit.unref?.();
    void stopEsbuild();
    server.closeAllConnections?.();
    server.close(() => process.exit(0));
}

if (require.main === module) {
    const config = getServerConfig();
    server.listen(config.port, () => {
        console.log(`[travel-planner] http://localhost:${config.port}`);
    });
    process.on('SIGINT', shutdownServer);
    process.on('SIGTERM', shutdownServer);
}

module.exports = { server, handleApi, stopEsbuild };
