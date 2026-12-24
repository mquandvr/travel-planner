const CACHE_VERSION = 'v2';
const CACHE_NAME = `tp-offline-${CACHE_VERSION}-__TP_CACHE_VERSION__`;
const CORE_ASSETS = [
    './',
    './index.html',
    './main.css',
    './sw-register.js',
    './ui-preferences-boot.js',
    './core/ui/styles/theme-tokens.css',
    './themes/default-theme/theme.css',
    './assets/logo.svg',
    './manifest.webmanifest'
];

function isFirebaseStorageImage(req, url) {
    if (url.hostname !== 'googleapis.com' && !url.hostname.endsWith('.googleapis.com')) return false;
    return (
        req.destination === 'image'
        || url.hostname.includes('firebasestorage')
        || url.hostname.includes('storage.googleapis.com')
        || /\.(png|jpe?g|webp|gif|avif|svg)(\?|$)/i.test(url.pathname)
    );
}

function isSourceAsset(req, url) {
    return (
        req.mode === 'navigate'
        || url.pathname.endsWith('/')
        || /\.(html|js|ts|css|json|webmanifest)$/i.test(url.pathname)
    );
}

self.addEventListener('install', event => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => Promise.allSettled(
                CORE_ASSETS.map(async assetUrl => {
                    const res = await fetch(assetUrl, { cache: 'no-store' });
                    if (res && res.ok) {
                        await cache.put(assetUrl, res.clone());
                    }
                })
            ))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('message', event => {
    if (event.data && event.data.type === 'SKIP_WAITING') {
        self.skipWaiting();
    }
});

self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys()
            .then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
            .then(() => self.clients.claim())
    );
});

function safeCachePut(req, res) {
    caches.open(CACHE_NAME)
        .then(cache => cache.put(req, res))
        .catch(() => { /* Ignore transient Cache API abort on WebKit context teardown. */ });
}

self.addEventListener('fetch', event => {
    const req = event.request;
    if (req.method !== 'GET') return;

    const url = new URL(req.url);

    // Cache-First for Firebase Storage images (googleapis.com) for instant loading
    if (isFirebaseStorageImage(req, url)) {
        event.respondWith(
            caches.match(req).then(cached => cached || fetch(req).then(res => {
                if (res && (res.ok || res.type === 'opaque')) {
                    safeCachePut(req, res.clone());
                }
                return res;
            }).catch(() => new Response('', { status: 503 })))
        );
        return;
    }

    if (url.origin !== self.location.origin) return;

    // Cache-First for local static images, fonts, and map tiles (never .html/.js/.css/.json)
    if (url.pathname.startsWith('/api/map-tile/') || /\.(png|jpe?g|webp|svg|ico|woff2?)$/i.test(url.pathname)) {
        event.respondWith(
            caches.match(req).then(cached => cached || fetch(req).then(res => {
                if (res && res.ok) {
                    safeCachePut(req, res.clone());
                }
                return res;
            }).catch(() => new Response('', { status: 503 })))
        );
        return;
    }

    if (url.pathname.startsWith('/api/')) return;

    // Network-First (cache: 'no-store') for source files (.html, .js, .css, .json)
    const networkFirstOpts = isSourceAsset(req, url) ? { cache: 'no-store' } : {};
    event.respondWith((async () => {
        const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer = ctrl ? setTimeout(() => ctrl.abort(), 5000) : null;
        try {
            const opts = ctrl ? { ...networkFirstOpts, signal: ctrl.signal } : networkFirstOpts;
            const res = await fetch(req, opts);
            if (timer) clearTimeout(timer);
            if (res && res.ok) {
                const copy = res.clone();
                caches.open(CACHE_NAME).then(c => c.put(req, copy));
            }
            return res;
        } catch {
            if (timer) clearTimeout(timer);
            const cached = await caches.match(req, { ignoreSearch: true });
            if (cached) return cached;
            if (req.mode === 'navigate') {
                return (await caches.match('./index.html', { ignoreSearch: true })) || new Response('', { status: 503 });
            }
            return new Response('', { status: 503 });
        }
    })());
});
