// Minimal service worker for offline shell caching
const CACHE_NAME = 'kt-cache-v1';
const ASSETS = [
    '/',
    '/index.html',
    '/styles.css',
    '/main.js',
    '/ui.js',
    '/systems.js',
    '/utils.js',
    '/state.js'
];

self.addEventListener('install', (event) => {
    event.waitUntil((async () => {
        const cache = await caches.open(CACHE_NAME);
        await cache.addAll(ASSETS);
        self.skipWaiting();
    })());
});

self.addEventListener('activate', (event) => {
    event.waitUntil((async () => {
        const keys = await caches.keys();
        await Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)));
        self.clients.claim();
    })());
});

self.addEventListener('fetch', (event) => {
    const req = event.request;
    event.respondWith((async () => {
        const cache = await caches.open(CACHE_NAME);
        const cached = await cache.match(req);
        if (cached) return cached;
        try {
            const res = await fetch(req);
            // Cache only GET requests from same-origin
            if (req.method === 'GET' && new URL(req.url).origin === location.origin) {
                cache.put(req, res.clone());
            }
            return res;
        } catch (e) {
            // Fallback to index for navigation requests
            if (req.mode === 'navigate') {
                return cache.match('/index.html');
            }
            throw e;
        }
    })());
});
