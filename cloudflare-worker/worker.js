const DEFAULT_ALLOWED_ORIGINS = [
    'https://mquandvr.github.io',
    'http://localhost:3730'
];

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

function buildFirebaseUrl(dbUrl, authSecret) {
    const clean = String(dbUrl || '').trim().replace(/\/+$/, '');
    if (!clean) return '';
    const base = /\.json(\?|$)/i.test(clean) ? clean : `${clean}/trips.json`;
    if (!authSecret) return base;
    const sep = base.includes('?') ? '&' : '?';
    return `${base}${sep}auth=${encodeURIComponent(authSecret)}`;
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
            if (provided !== env.SYNC_API_KEY) {
                return jsonResponse({ error: 'Unauthorized' }, 401, cors);
            }
        }

        const targetUrl = buildFirebaseUrl(env.FIREBASE_DB_URL, env.FIREBASE_AUTH_SECRET);
        if (!targetUrl) {
            return jsonResponse({ error: 'Worker missing FIREBASE_DB_URL secret' }, 500, cors);
        }

        if (request.method === 'GET') {
            const upstream = await fetch(targetUrl, { method: 'GET' });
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
            if (rawBody.length > 2 * 1024 * 1024) {
                return jsonResponse({ error: 'Payload too large' }, 413, cors);
            }
            try {
                JSON.parse(rawBody);
            } catch {
                return jsonResponse({ error: 'Invalid JSON body' }, 400, cors);
            }
            const upstream = await fetch(targetUrl, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: rawBody
            });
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
