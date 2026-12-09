const SHELL_CACHE = 'focusflow-shell-v2';
const IMG_CACHE = 'focusflow-images-v1';
const PRECACHE_ASSETS = ["/","/index.html","/manifest.webmanifest","/icon.svg","/offline-bank.json","/jee-2027-plan-review.html","/assets/index-ByYY7Rcm.css","/assets/index-CDiPOJJq.js"];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(PRECACHE_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== SHELL_CACHE && k !== IMG_CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  // Let API calls fall through cleanly so app logic manages offline bank & sync queue.
  if (url.origin === self.location.origin && url.pathname.startsWith('/api/')) return;

  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const netFetch = fetch(request)
          .then((res) => {
            if (res && res.ok) {
              const copy = res.clone();
              caches.open(SHELL_CACHE).then((cache) => cache.put(request, copy));
            }
            return res;
          })
          .catch(() => null);

        if (request.mode === 'navigate') {
          return netFetch.then((res) => res || cached || caches.match('/index.html'));
        }
        return cached || netFetch;
      })
    );
    return;
  }

  if (/examgoal\.net/i.test(url.hostname)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request)
          .then((res) => {
            if (res && (res.ok || res.type === 'opaque')) {
              const copy = res.clone();
              caches.open(IMG_CACHE).then((cache) => cache.put(request, copy));
            }
            return res;
          })
          .catch(() => cached || Response.error());
      })
    );
  }
});
