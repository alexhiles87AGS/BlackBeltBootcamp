// Cache immutable same-origin assets only. Never cache identity, API responses or athlete records.
const cacheName = "bbb-assets-5";
self.addEventListener("fetch", (event) => {
  const req = event.request,
    url = new URL(req.url);
  if (
    req.method !== "GET" ||
    url.origin !== location.origin ||
    !/^\/assets\/[\w.-]+\.(js|css|woff2)$/.test(url.pathname)
  )
    return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(cacheName);
      const cached = await cache.match(req);
      if (cached) return cached;
      const response = await fetch(req);
      if (
        response.ok &&
        !response.headers.get("content-type")?.includes("text/html")
      )
        await cache.put(req, response.clone());
      return response;
    })(),
  );
});
