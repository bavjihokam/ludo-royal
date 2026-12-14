const CACHE_NAME = "ludo-royal-static-v2";
const STATIC_ASSETS = [
  "/offline",
  "/manifest.json",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/crown.svg",
  "/sounds/dice.wav",
  "/sounds/move.wav",
  "/sounds/capture.wav",
  "/sounds/safe.wav",
  "/sounds/win.wav",
  "/sounds/click.wav",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // Never intercept Socket.IO or API/Server Action POST traffic
  if (url.pathname.startsWith("/socket.io") || url.pathname.startsWith("/api/")) {
    return;
  }

  // Cache-first for static sounds, icons & immutable Next.js static bundles
  if (
    url.pathname.startsWith("/sounds/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname.startsWith("/_next/static/")
  ) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => {});
          return res;
        });
      })
    );
    return;
  }

  // Network-first for HTML pages; cache /offline and fall back to /offline when offline
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (url.pathname === "/offline" && res.ok) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => {});
        }
        return res;
      })
      .catch(async () => {
        const direct = await caches.match(req);
        if (direct) return direct;
        if (req.mode === "navigate") {
          return caches.match("/offline");
        }
        return undefined;
      })
  );
});
