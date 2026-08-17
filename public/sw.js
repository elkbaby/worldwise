const STATIC_CACHE = "worldwise-static-v1";
const RUNTIME_CACHE = "worldwise-runtime-v1";
const APP_SHELL = ["/", "/index.html", "/icon.png", "/logo.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) => cache.addAll(APP_SHELL)),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => ![STATIC_CACHE, RUNTIME_CACHE].includes(key))
            .map((key) => caches.delete(key)),
        ),
      ),
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(RUNTIME_CACHE).then((cache) => cache.put(request, copy));
          return response;
        })
        .catch(() => caches.match(request).then((cached) => cached ?? caches.match("/index.html"))),
    );
    return;
  }

  const isStaticAsset =
    url.origin === self.location.origin &&
    ["script", "style", "image", "font", "worker"].includes(
      request.destination,
    );
  const isViewedMapTile = url.hostname === "a.tile.openstreetmap.fr" ||
    url.hostname === "b.tile.openstreetmap.fr" ||
    url.hostname === "c.tile.openstreetmap.fr";

  if (!isStaticAsset && !isViewedMapTile) return;

  event.respondWith(
    caches.match(request).then((cached) => {
      const networkRequest = fetch(request)
        .then((response) => {
          if (response.ok || response.type === "opaque") {
            const copy = response.clone();
            caches.open(RUNTIME_CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached);
      return cached ?? networkRequest;
    }),
  );
});
