const DEFAULT_ALLOWED_ORIGINS = [
    'https://mquandvr.github.io',
    'http://localhost:3730',
    'http://127.0.0.1:3730',
    'http://localhost:4173',
    'http://127.0.0.1:4173'
];

const LOCALHOST_ORIGIN_RE = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i;

const OAUTH_SCOPES = [
    'https://www.googleapis.com/auth/firebase.database',
    'https://www.googleapis.com/auth/userinfo.email'
].join(' ');

const cachedTokens = new Map();

function parseAllowedOrigins(raw) {
    if (!raw || typeof raw !== 'string') return DEFAULT_ALLOWED_ORIGINS;
    const list = raw
        .split(',')
        .map(item => item.trim().replace(/\/+$/, ''))
        .filter(Boolean);
    return list.length > 0 ? list : DEFAULT_ALLOWED_ORIGINS;
}

function buildCorsHeaders(origin) {
    return {
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Methods': 'GET, PUT, PATCH, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, X-Sync-Key',
        'Access-Control-Max-Age': '86400',
        'Vary': 'Origin'
    };
}

function jsonResponse(body, status, extraHeaders = {}) {
    return new Response(JSON.stringify(body), {
        status,
        headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store',
            ...extraHeaders
        }
    });
}

function base64UrlEncode(input) {
    const bytes = typeof input === 'string'
        ? new TextEncoder().encode(input)
        : new Uint8Array(input);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) {
        bin += String.fromCharCode(bytes[i]);
    }
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function pemToArrayBuffer(pem) {
    const body = String(pem || '')
        .replace(/\\n/g, '\n')
        .replace(/-----BEGIN [A-Z ]+-----/g, '')
        .replace(/-----END [A-Z ]+-----/g, '')
        .replace(/\s+/g, '');
    const bin = atob(body);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
        bytes[i] = bin.charCodeAt(i);
    }
    return bytes.buffer;
}

async function getGoogleAccessToken(serviceAccountJson, cacheKey = 'prod') {
    const now = Math.floor(Date.now() / 1000);
    const prev = cachedTokens.get(cacheKey);
    if (prev && prev.value && prev.expiresAt - 120 > now) {
        return prev.value;
    }

    const sa = typeof serviceAccountJson === 'string'
        ? JSON.parse(serviceAccountJson)
        : serviceAccountJson;

    if (!sa?.client_email || !sa?.private_key) {
        throw new Error('Invalid FIREBASE_SERVICE_ACCOUNT JSON');
    }

    const tokenUri = sa.token_uri || 'https://oauth2.googleapis.com/token';
    const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
    const payload = base64UrlEncode(JSON.stringify({
        iss: sa.client_email,
        scope: OAUTH_SCOPES,
        aud: tokenUri,
        iat: now,
        exp: now + 3600
    }));
    const signingInput = `${header}.${payload}`;

    const key = await crypto.subtle.importKey(
        'pkcs8',
        pemToArrayBuffer(sa.private_key),
        { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
        false,
        ['sign']
    );

    const sig = await crypto.subtle.sign(
        'RSASSA-PKCS1-v1_5',
        key,
        new TextEncoder().encode(signingInput)
    );

    const assertion = `${signingInput}.${base64UrlEncode(sig)}`;
    const tokenRes = await fetch(tokenUri, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${encodeURIComponent(assertion)}`
    });

    if (!tokenRes.ok) {
        throw new Error(`OAuth2 token exchange failed (${tokenRes.status})`);
    }

    const data = await tokenRes.json();
    if (!data?.access_token) {
        throw new Error('OAuth2 response missing access_token');
    }

    cachedTokens.set(cacheKey, {
        value: data.access_token,
        expiresAt: now + Number(data.expires_in || 3600)
    });
    return data.access_token;
}

function timingSafeEqualStr(a, b) {
    const enc = new TextEncoder();
    const ba = enc.encode(String(a || ''));
    const bb = enc.encode(String(b || ''));
    const len = Math.max(ba.length, bb.length);
    let diff = ba.length ^ bb.length;
    for (let i = 0; i < len; i++) {
        diff |= (ba[i] || 0) ^ (bb[i] || 0);
    }
    return diff === 0;
}

function isValidPutPayload(parsed, collection = 'trips', tripId = '') {
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return false;
    if (tripId) {
        return typeof parsed.id === 'string' && parsed.id.trim().length > 0 && Array.isArray(parsed.itinerary);
    }
    if (collection === 'trips' || collection === 'test_trips') {
        if (parsed.trips !== undefined && !Array.isArray(parsed.trips) && typeof parsed.trips !== 'object') return false;
        if (parsed.tombstones !== undefined) {
            if (!parsed.tombstones || typeof parsed.tombstones !== 'object' || Array.isArray(parsed.tombstones)) {
                return false;
            }
        }
        return parsed.trips !== undefined || parsed.tombstones !== undefined || parsed.updatedAt !== undefined;
    }
    return true;
}

const ALLOWED_COLLECTIONS = new Set([
    'trips',
    'test_trips',
    'hotels',
    'test_hotels',
    'dining',
    'test_dining',
    'attractions',
    'test_attractions',
    'reviews',
    'test_reviews'
]);

function buildFirebaseUrl(dbUrl, collection = 'trips', tripId = '') {
    const clean = String(dbUrl || '').trim().replace(/\/+$/, '');
    if (!clean) return '';
    const base = clean.replace(/\/[^/]+\.json(\?.*)?$/i, '');
    if (tripId) {
        const safeKey = encodeURIComponent(String(tripId).replace(/[.#$[\]/]/g, '_'));
        return `${base}/${collection}/trips/${safeKey}.json`;
    }
    return `${base}/${collection}.json`;
}

async function handleMapTileProxy(request, env, url, origin, isWhitelisted, isLocalOrigin) {
    const m = /^\/api\/map-tile\/(\d{1,2})\/(\d+)\/(\d+)\.png$/.exec(url.pathname);
    if (!m) {
        return jsonResponse({ error: 'Invalid tile coordinates' }, 400);
    }
    const z = Number(m[1]);
    const x = m[2];
    const y = m[3];
    if (!Number.isInteger(z) || z < 0 || z > 22) {
        return jsonResponse({ error: 'Invalid zoom level' }, 400);
    }
    const extraHeaders = origin && (isWhitelisted || isLocalOrigin) ? buildCorsHeaders(origin) : {};
    if (request.method === 'OPTIONS') {
        return new Response(null, { status: 204, headers: extraHeaders });
    }
    const cartoKey = typeof env.CARTO_API_KEY === 'string' ? env.CARTO_API_KEY.trim() : '';
    const fetchHeaders = { 'User-Agent': 'TravelPlannerMapProxy/1.0 (+https://mquandvr.github.io)' };
    let upstream = null;
    try {
        if (cartoKey) {
            upstream = await fetch(`https://a.basemaps.cartocdn.com/rastertiles/voyager/${z}/${x}/${y}.png?key=${encodeURIComponent(cartoKey)}`, {
                headers: fetchHeaders
            });
        }
        if (!upstream || !upstream.ok) {
            upstream = await fetch(`https://tile.openstreetmap.org/${z}/${x}/${y}.png`, {
                headers: fetchHeaders
            });
        }
        if (!upstream.ok) {
            return new Response('Tile unavailable', { status: 502, headers: extraHeaders });
        }
        const buf = await upstream.arrayBuffer();
        return new Response(buf, {
            status: 200,
            headers: {
                'Content-Type': upstream.headers.get('Content-Type') || 'image/png',
                'Cache-Control': 'public, max-age=86400',
                ...extraHeaders
            }
        });
    } catch {
        return new Response('Tile offline', { status: 503, headers: extraHeaders });
    }
}

export default {
    async fetch(request, env) {
        const origin = (request.headers.get('Origin') || '').trim().replace(/\/+$/, '');
        const allowed = parseAllowedOrigins(env.ALLOWED_ORIGINS);

        const isLocalOrigin = env.ALLOW_LOCALHOST !== 'false' && LOCALHOST_ORIGIN_RE.test(origin);
        const isWhitelisted = allowed.includes(origin);
        const url = new URL(request.url);
        if (url.pathname.startsWith('/api/map-tile/') && (request.method === 'GET' || request.method === 'OPTIONS')) {
            return handleMapTileProxy(request, env, url, origin, isWhitelisted, isLocalOrigin);
        }
        if (!origin || (!isWhitelisted && !isLocalOrigin)) {
            return jsonResponse({ error: 'Forbidden: origin not whitelisted' }, 403);
        }

        const cors = buildCorsHeaders(origin);

        if (request.method === 'OPTIONS') {
            return new Response(null, { status: 204, headers: cors });
        }

        const segments = url.pathname.replace(/^\/+|\/+$/g, '').split('/').filter(Boolean);
        const collection = segments[0] || 'trips';
        const tripId = segments.length === 2 ? decodeURIComponent(segments[1]) : '';
        if (segments.length > 2 || !ALLOWED_COLLECTIONS.has(collection)) {
            return jsonResponse({ error: 'Not found' }, 404, cors);
        }

        const isTestCollection = collection.startsWith('test_');
        if (isLocalOrigin && !isWhitelisted && !isTestCollection) {
            return jsonResponse({ error: 'Forbidden: localhost can only access test_ collections' }, 403, cors);
        }

        if (env.SYNC_API_KEY) {
            const provided = request.headers.get('X-Sync-Key') || '';
            if (!timingSafeEqualStr(provided, env.SYNC_API_KEY)) {
                return jsonResponse({ error: 'Unauthorized' }, 401, cors);
            }
        }

        const useDedicatedTestProject = isTestCollection
            && Boolean(env.FIREBASE_DB_URL_TEST)
            && Boolean(env.FIREBASE_SERVICE_ACCOUNT_TEST);
        const dbUrl = useDedicatedTestProject
            ? env.FIREBASE_DB_URL_TEST
            : env.FIREBASE_DB_URL;
        const targetUrl = buildFirebaseUrl(dbUrl, collection, tripId);
        if (!targetUrl) {
            return jsonResponse({ error: 'Worker missing FIREBASE_DB_URL secret' }, 500, cors);
        }

        const serviceAccount = useDedicatedTestProject
            ? env.FIREBASE_SERVICE_ACCOUNT_TEST
            : env.FIREBASE_SERVICE_ACCOUNT;
        const tokenCacheKey = useDedicatedTestProject ? 'test' : 'prod';

        if (!serviceAccount) {
            return jsonResponse({ error: 'Worker missing FIREBASE_SERVICE_ACCOUNT secret' }, 500, cors);
        }

        const upstreamHeaders = {};
        try {
            const token = await getGoogleAccessToken(serviceAccount, tokenCacheKey);
            upstreamHeaders['Authorization'] = `Bearer ${token}`;
        } catch (err) {
            const msg = err instanceof Error ? err.message : 'OAuth2 error';
            return jsonResponse({ error: msg }, 500, cors);
        }

        if (request.method === 'GET') {
            const upstream = await fetch(targetUrl, {
                method: 'GET',
                headers: upstreamHeaders
            });
            if (upstream.status === 401) {
                cachedTokens.delete(tokenCacheKey);
            }
            const text = await upstream.text();
            return new Response(text || 'null', {
                status: upstream.status,
                headers: {
                    'Content-Type': 'application/json; charset=utf-8',
                    'Cache-Control': 'no-store',
                    ...cors
                }
            });
        }

        if (request.method === 'PUT' || request.method === 'PATCH') {
            const rawBody = await request.text();
            const payloadBytes = new TextEncoder().encode(rawBody).length;
            if (payloadBytes > 2 * 1024 * 1024) {
                return jsonResponse({ error: 'Payload too large', bytes: payloadBytes }, 413, cors);
            }
            let parsedBody;
            try {
                parsedBody = JSON.parse(rawBody);
            } catch {
                return jsonResponse({ error: 'Invalid JSON body' }, 400, cors);
            }
            if (!isValidPutPayload(parsedBody, collection, tripId)) {
                return jsonResponse({ error: 'Invalid payload schema' }, 400, cors);
            }
            const upstream = await fetch(targetUrl, {
                method: request.method,
                headers: { 'Content-Type': 'application/json', ...upstreamHeaders },
                body: rawBody
            });
            if (upstream.status === 401) {
                cachedTokens.delete(tokenCacheKey);
            }
            const text = await upstream.text();
            return new Response(text || '{}', {
                status: upstream.status,
                headers: {
                    'Content-Type': 'application/json; charset=utf-8',
                    'Cache-Control': 'no-store',
                    ...cors
                }
            });
        }

        return jsonResponse({ error: 'Method not allowed' }, 405, cors);
    }
};
