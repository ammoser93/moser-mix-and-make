/* ==========================================================================
   Moser Mix & Make — Service Worker
   Enables Chrome/Safari PWA installability and offline fallback while
   keeping updates fresh (network-first with no-cache for app shell files).
   ========================================================================== */

const CACHE_NAME = "moser-mix-and-make-v60";
const APP_SHELL = [
  "./",
  "./index.html",
  "./README.md",
  "./manifest.webmanifest",
  "./version.json",
  "./css/tokens.css",
  "./css/styles.css",
  "./js/version.js",
  "./js/firebase-config.js",
  "./js/db.js",
  "./js/sample-data.js",
  "./js/dish-icons.js",
  "./js/recipe-mentions.js",
  "./js/recipe-form.js",
  "./js/pantry.js",
  "./js/lists.js",
  "./js/frameworks.js",
  "./js/importer.js",
  "./js/admin.js",
  "./js/guide.js",
  "./js/app.js",
  "./assets/icons/icon.svg",
  "./assets/icons/icon-192.png",
  "./assets/icons/icon-512.png",
  "./assets/icons/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL.map((url) => new Request(url, { cache: "no-cache" }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Network-first with no-cache so fresh updates appear immediately, falling back to cache offline
  event.respondWith(
    fetch(request, { cache: "no-cache" })
      .then((response) => {
        if (response && response.ok && response.type === "basic") {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(() => caches.match(request).then((cached) => cached || caches.match("./index.html")))
  );
});
