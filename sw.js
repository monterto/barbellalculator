// Increment for each release so the HTML and scripts update as a single set.
const cacheName = 'barcalc-v9';
const assets = [
    './', './index.html', './style.css', './calculator.js', './app.js',
    './manifest.json', './icon-192.png', './icon-512.png'
];

self.addEventListener('install', event => {
    event.waitUntil((async () => {
        const cache = await caches.open(cacheName);
        await cache.addAll(assets.map(path => new Request(path, { cache: 'reload' })));
        await self.skipWaiting();
    })());
});

self.addEventListener('activate', event => {
    event.waitUntil((async () => {
        const keys = await caches.keys();
        await Promise.all(keys.filter(key => /^barcalc-v\d+$/.test(key) && key !== cacheName)
            .map(key => caches.delete(key)));
        await self.clients.claim();
    })());
});

self.addEventListener('fetch', event => {
    const request = event.request;
    if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
    event.respondWith((async () => {
        const cache = await caches.open(cacheName);
        const cached = await cache.match(request, { ignoreSearch: true });
        return cached || fetch(request);
    })());
});
