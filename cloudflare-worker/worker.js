const DEFAULT_ALLOWED_ORIGINS = [
    'https://mquandvr.github.io',
    'http://localhost:3730'
];

const OAUTH_SCOPES = [
    'https://www.googleapis.com/auth/firebase.database',
    'https://www.googleapis.com/auth/userinfo.email'
].join(' ');

let cachedToken = { value: '', expiresAt: 0 };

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
        'Access-Control-Allow-Methods': 'GET, PUT, OPTIONS',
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

async function getGoogleAccessToken(serviceAccountJson) {
    const now = Math.floor(Date.now() / 1000);
    if (cachedToken.value && cachedToken.expiresAt - 120 > now) {
        return cachedToken.value;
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

    cachedToken = {
        value: data.access_token,
        expiresAt: now + Number(data.expires_in || 3600)
    };
    return cachedToken.value;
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

function isValidPutPayload(parsed) {
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return false;
    if (!Array.isArray(parsed.trips)) return false;
    if (parsed.tombstones !== undefined) {
        if (!parsed.tombstones || typeof parsed.tombstones !== 'object' || Array.isArray(parsed.tombstones)) {
            return false;
        }
    }
    return true;
}

function buildFirebaseUrl(dbUrl) {
    const clean = String(dbUrl || '').trim().replace(/\/+$/, '');
    if (!clean) return '';
    return /\.json(\?|$)/i.test(clean) ? clean : `${clean}/trips.json`;
}

export default {
    async fetch(request, env) {
        const origin = (request.headers.get('Origin') || '').trim().replace(/\/+$/, '');
        const allowed = parseAllowedOrigins(env.ALLOWED_ORIGINS);

        if (!origin || !allowed.includes(origin)) {
            return jsonResponse({ error: 'Forbidden: origin not whitelisted' }, 403);
        }

        const cors = buildCorsHeaders(origin);

        if (request.method === 'OPTIONS') {
            return new Response(null, { status: 204, headers: cors });
        }

        const url = new URL(request.url);
        if (url.pathname !== '/trips' && url.pathname !== '/') {
            return jsonResponse({ error: 'Not found' }, 404, cors);
        }

        if (env.SYNC_API_KEY) {
            const provided = request.headers.get('X-Sync-Key') || '';
            if (!timingSafeEqualStr(provided, env.SYNC_API_KEY)) {
                return jsonResponse({ error: 'Unauthorized' }, 401, cors);
            }
        }

        const targetUrl = buildFirebaseUrl(env.FIREBASE_DB_URL);
        if (!targetUrl) {
            return jsonResponse({ error: 'Worker missing FIREBASE_DB_URL secret' }, 500, cors);
        }

        if (!env.FIREBASE_SERVICE_ACCOUNT) {
            return jsonResponse({ error: 'Worker missing FIREBASE_SERVICE_ACCOUNT secret' }, 500, cors);
        }

        const upstreamHeaders = {};
        try {
            const token = await getGoogleAccessToken(env.FIREBASE_SERVICE_ACCOUNT);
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
                cachedToken = { value: '', expiresAt: 0 };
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

        if (request.method === 'PUT') {
            const rawBody = await request.text();
            if (new TextEncoder().encode(rawBody).length > 2 * 1024 * 1024) {
                return jsonResponse({ error: 'Payload too large' }, 413, cors);
            }
            let parsedBody;
            try {
                parsedBody = JSON.parse(rawBody);
            } catch {
                return jsonResponse({ error: 'Invalid JSON body' }, 400, cors);
            }
            if (!isValidPutPayload(parsedBody)) {
                return jsonResponse({ error: 'Invalid payload schema: expected { trips: [] }' }, 400, cors);
            }
            const upstream = await fetch(targetUrl, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', ...upstreamHeaders },
                body: rawBody
            });
            if (upstream.status === 401) {
                cachedToken = { value: '', expiresAt: 0 };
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
