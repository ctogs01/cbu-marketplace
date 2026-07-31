// Caches only the site's own "shell" (HTML/CSS/JS/icons) so the app
// opens instantly on repeat visits. It deliberately does NOT intercept
// anything else — Firestore's live connections, Google Fonts, and the
// Firebase SDK imports all pass straight through to the network as
// normal, untouched. Product data always comes from Firestore live;
// this only speeds up loading the app's shell around that data.

const CACHE_NAME = 'cbu-marketplace-shell-v1';

const SHELL_FILES = [
  '/',
  '/index.html',
  '/styles.css',
  '/manifest.json',
  '/js/main.js',
  '/js/firebase-config.js',
  '/js/state.js',
  '/js/ui-helpers.js',
  '/js/auth.js',
  '/js/products.js',
  '/js/dashboard.js',
  '/js/sellform.js',
  '/js/install-prompt.js',
  '/js/discount.js',
  '/js/bump.js',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_FILES))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((names) =>
      Promise.all(
        names.filter((n) => n !== CACHE_NAME).map((n) => caches.delete(n))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);

  // Only handle GET requests to our own site. Everything else (Firestore,
  // Firebase Auth, gstatic.com imports, Google Fonts, WhatsApp links, etc.)
  // is left completely alone — no respondWith() means the browser just
  // handles it normally, exactly as if this service worker didn't exist.
  if (req.method !== 'GET' || url.origin !== self.location.origin) {
    return;
  }

  event.respondWith(
    caches.match(req).then((cached) => {
      const network = fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => cached); // offline fallback to cache if network fails

      // Cache-first for instant loads; falls back to network if not cached yet.
      return cached || network;
    })
  );
});
