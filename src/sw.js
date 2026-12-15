const CACHE_NAME = 'tp-offline-__TP_CACHE_VERSION__';
const CORE_ASSETS = [
    './',
    './index.html',
    './main.css',
    './core/ui/styles/theme-tokens.css',
    './themes/default-theme/theme.css',
    './assets/logo.svg',
    './manifest.webmanifest'
];

self.addEventListener('install', event => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => Promise.allSettled(CORE_ASSETS.map(url => cache.add(url))))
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

self.addEventListener('fetch', event => {
    const req = event.request;
    if (req.method !== 'GET') return;

    const url = new URL(req.url);
    if (url.origin !== self.location.origin) return;

    const isVersionedAsset = url.searchParams.has('v') && /\.(css|js|woff2?|svg|png|jpe?g|webp)$/i.test(url.pathname);
    if (isVersionedAsset || url.pathname.startsWith('/api/map-tile/') || /\.(png|jpe?g|webp|svg|ico|woff2?)$/i.test(url.pathname)) {
        event.respondWith(
            caches.match(req).then(cached => cached || fetch(req).then(res => {
                if (res && res.ok) {
                    const copy = res.clone();
                    caches.open(CACHE_NAME).then(c => c.put(req, copy));
                }
                return res;
            }).catch(() => new Response('', { status: 503 })))
        );
        return;
    }

    if (url.pathname.startsWith('/api/')) return;

    event.respondWith((async () => {
        const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer = ctrl ? setTimeout(() => ctrl.abort(), 4000) : null;
        try {
            const res = await fetch(req, ctrl ? { signal: ctrl.signal } : undefined);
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
