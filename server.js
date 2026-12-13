'use strict';

const fs = require('fs');
const path = require('path');
const http = require('http');
const esbuild = require('esbuild');
const { createPluginDiscoveryPlugin } = require('./scripts/plugin-discovery');
const { computeDevVersion, renderServiceWorker } = require('./scripts/cache-version');
const { loadEnv, getServerConfig } = require('./server/env');
const { collectTravelResearch, refineTripPlan } = require('./server/gemini-planner');
const { fetchFreeFlightOptions } = require('./server/flights.service');
const { scrapeFullTrip } = require('./server/scrapers/scraper.orchestrator');
const { scrapeLiveHotelsForCity } = require('./server/scrapers/hotels.scraper');
const { getTripWeather } = require('./server/weather.service');

loadEnv(__dirname);

const SRC = path.join(__dirname, 'src');
const MAX_BODY_BYTES = 256 * 1024;
const TILE_CACHE = new Map();
const MAX_TILE_CACHE = 300;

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

function sendJson(res, status, payload) {
    res.writeHead(status, { 'Content-Type': MIME['.json'] });
    res.end(JSON.stringify(payload));
}

function readJsonBody(req) {
    return new Promise((resolve, reject) => {
        let size = 0;
        const chunks = [];
        req.on('data', chunk => {
            size += chunk.length;
            if (size > MAX_BODY_BYTES) {
                reject(new Error('PAYLOAD_TOO_LARGE'));
                req.destroy();
                return;
            }
            chunks.push(chunk);
        });
        req.on('end', () => {
            try {
                const raw = Buffer.concat(chunks).toString('utf8');
                resolve(raw ? JSON.parse(raw) : {});
            } catch {
                reject(new Error('INVALID_JSON'));
            }
        });
        req.on('error', reject);
    });
}

async function handleApi(req, res, urlPath) {
    const config = getServerConfig();

    if (req.method === 'GET' && urlPath.startsWith('/api/map-tile/')) {
        const m = /^\/api\/map-tile\/(\d{1,2})\/(\d+)\/(\d+)\.png$/.exec(urlPath);
        if (!m) {
            res.writeHead(400);
            res.end('Invalid tile coordinates');
            return true;
        }
        const [, z, x, y] = m;
        const cacheKey = `${z}/${x}/${y}`;
        if (TILE_CACHE.has(cacheKey)) {
            res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=86400' });
            res.end(TILE_CACHE.get(cacheKey));
            return true;
        }
        try {
            let tileRes = await fetch(`https://mt1.google.com/vt/lyrs=m&x=${x}&y=${y}&z=${z}&hl=vi`, {
                headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' }
            });
            if (!tileRes.ok) {
                tileRes = await fetch(`https://tile.openstreetmap.org/${z}/${x}/${y}.png`, {
                    headers: { 'User-Agent': 'TravelPlannerLocalApp/1.0 (+https://localhost)' }
                });
            }
            if (!tileRes.ok) {
                res.writeHead(502);
                res.end('Tile unavailable');
                return true;
            }
            const buf = Buffer.from(await tileRes.arrayBuffer());
            if (TILE_CACHE.size >= MAX_TILE_CACHE) {
                const firstKey = TILE_CACHE.keys().next().value;
                if (firstKey) TILE_CACHE.delete(firstKey);
            }
            TILE_CACHE.set(cacheKey, buf);
            res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=86400' });
            res.end(buf);
        } catch {
            res.writeHead(503);
            res.end('Tile offline');
        }
        return true;
    }

    if (req.method === 'GET' && urlPath === '/api/weather') {
        const parsedUrl = new URL(req.url || '/api/weather', 'http://localhost');
        const weather = await getTripWeather({
            origin: parsedUrl.searchParams.get('origin') || '',
            destination: parsedUrl.searchParams.get('destination') || '',
            departDate: parsedUrl.searchParams.get('departDate') || '',
            returnDate: parsedUrl.searchParams.get('returnDate') || '',
            lang: parsedUrl.searchParams.get('lang') || 'vi'
        });
        sendJson(res, 200, { ok: true, weather });
        return true;
    }

    if (req.method === 'GET' && urlPath === '/api/geocode') {
        const parsedUrl = new URL(req.url || '/api/geocode', 'http://localhost');
        const q = (parsedUrl.searchParams.get('q') || '').trim();
        if (!q || q.length > 160) {
            sendJson(res, 400, { ok: false, error: 'Invalid query' });
            return true;
        }
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 3500);
        try {
            const geoRes = await fetch(
                `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`,
                {
                    headers: { 'User-Agent': 'TravelPlannerLocalApp/1.0 (+https://localhost)' },
                    signal: controller.signal
                }
            );
            if (!geoRes.ok) {
                sendJson(res, 200, { ok: true, found: false });
                return true;
            }
            const items = await geoRes.json();
            const first = Array.isArray(items) ? items[0] : null;
            if (first && Number.isFinite(Number(first.lat)) && Number.isFinite(Number(first.lon))) {
                sendJson(res, 200, { ok: true, found: true, lat: Number(first.lat), lng: Number(first.lon) });
            } else {
                sendJson(res, 200, { ok: true, found: false });
            }
        } catch {
            sendJson(res, 200, { ok: true, found: false });
        } finally {
            clearTimeout(timer);
        }
        return true;
    }

    if (req.method === 'GET' && urlPath === '/api/hotels') {
        const parsedUrl = new URL(req.url || '/api/hotels', 'http://localhost');
        const result = await scrapeLiveHotelsForCity({
            destination: parsedUrl.searchParams.get('destination') || '',
            departDate: parsedUrl.searchParams.get('departDate') || '',
            returnDate: parsedUrl.searchParams.get('returnDate') || '',
            days: Number(parsedUrl.searchParams.get('days') || 4),
            adults: Number(parsedUrl.searchParams.get('adults') || 2),
            children: Number(parsedUrl.searchParams.get('children') || 0),
            lang: parsedUrl.searchParams.get('lang') || 'vi'
        }, parsedUrl.searchParams.get('refresh') === '1');
        sendJson(res, 200, result);
        return true;
    }

    if (req.method === 'GET' && urlPath === '/api/flights') {
        const parsedUrl = new URL(req.url || '/api/flights', 'http://localhost');
        const result = await fetchFreeFlightOptions({
            origin: parsedUrl.searchParams.get('origin') || '',
            destination: parsedUrl.searchParams.get('destination') || '',
            departDate: parsedUrl.searchParams.get('departDate') || '',
            returnDate: parsedUrl.searchParams.get('returnDate') || '',
            adults: Number(parsedUrl.searchParams.get('adults') || 2),
            children: Number(parsedUrl.searchParams.get('children') || 0),
            flightCabin: parsedUrl.searchParams.get('cabin') || 'Economy',
            directOnly: parsedUrl.searchParams.get('directOnly') === 'true',
            lang: parsedUrl.searchParams.get('lang') || 'vi'
        }, [], parsedUrl.searchParams.get('refresh') === '1');
        sendJson(res, 200, { ok: true, ...result });
        return true;
    }

    if (req.method === 'GET' && urlPath === '/api/health') {
        sendJson(res, 200, {
            ok: true,
            mode: 'live',
            freeApis: ['google-flights', 'aviasales-public', 'open-meteo', 'osm-photon', 'wikipedia'],
            notebookBridgeConfigured: config.notebookBridgeConfigured
        });
        return true;
    }

    if (req.method === 'POST' && urlPath === '/api/scrape/trip') {
        const body = await readJsonBody(req);
        if (!body?.origin || !body?.destination) {
            sendJson(res, 400, { ok: false, code: 'INVALID_INPUT', error: 'Origin and destination are required.' });
            return true;
        }
        const result = await scrapeFullTrip(body);
        sendJson(res, result.ok ? 200 : 502, result);
        return true;
    }

    if (req.method === 'POST' && urlPath === '/api/plan/collect') {
        const body = await readJsonBody(req);
        if (!body?.origin || !body?.destination) {
            sendJson(res, 400, { error: 'Origin and destination are required.' });
            return true;
        }
        const research = await collectTravelResearch(body, config);
        sendJson(res, 200, { ok: true, research });
        return true;
    }

    if (req.method === 'POST' && urlPath === '/api/plan/refine') {
        const body = await readJsonBody(req);
        if (!body?.input?.destination) {
            sendJson(res, 400, { error: 'Trip input is required.' });
            return true;
        }
        const plan = await refineTripPlan(body.input, body.research, config);
        sendJson(res, 200, { ok: true, plan });
        return true;
    }

    return false;
}

const server = http.createServer(async (req, res) => {
    const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);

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
    const abs = path.join(SRC, rel);

    if (!abs.startsWith(SRC)) {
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
        res.end(renderServiceWorker(swSrc, version, false));
        return;
    }

    if (rel === 'main.ts') {
        const built = await esbuild.build({
            entryPoints: [abs],
            bundle: true,
            write: false,
            format: 'iife',
            target: 'es2021',
            define: { __TP_STATIC_MODE__: 'false' },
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

if (require.main === module) {
    const config = getServerConfig();
    server.listen(config.port, () => {
        console.log(`[travel-planner] http://localhost:${config.port} (mode: free-apis)`);
    });
}

module.exports = { server, handleApi };
