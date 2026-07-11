// BEACON service worker v2 — cache app shell, map tiles, region packs,
// and API responses so the cockpit works during blackouts / Beacon Wi-Fi.
const CACHE = "beacon-v2";
const API_CACHE = "beacon-api-v1";

const SHELL = ["/", "/manifest.webmanifest"];

self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE && k !== API_CACHE).map((k) => caches.delete(k))),
    ),
  );
  self.clients.claim();
});

function isTile(url: URL) {
  return url.hostname.includes("arcgisonline") || url.hostname.includes("basemaps.cartocdn");
}

function isOfflineApi(url: URL) {
  return (
    url.pathname.startsWith("/api/region-pack") ||
    url.pathname.startsWith("/api/status") ||
    url.pathname.startsWith("/api/alerts/nina")
  );
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  if (isTile(url)) {
    e.respondWith(
      caches.open(CACHE).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        try {
          const res = await fetch(req);
          cache.put(req, res.clone());
          return res;
        } catch {
          return hit || Response.error();
        }
      }),
    );
    return;
  }

  if (isOfflineApi(url)) {
    e.respondWith(
      caches.open(API_CACHE).then(async (cache) => {
        try {
          const res = await fetch(req);
          if (res.ok) cache.put(req, res.clone());
          return res;
        } catch {
          const hit = await cache.match(req);
          if (hit) return hit;
          if (url.pathname.startsWith("/api/region-pack")) {
            return new Response(JSON.stringify({ ok: false, offline: true }), {
              status: 503,
              headers: { "content-type": "application/json" },
            });
          }
          return Response.error();
        }
      }),
    );
    return;
  }

  e.respondWith(
    fetch(req)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy));
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || caches.match("/"))),
  );
});

// Allow the app to push a region pack blob into the API cache
self.addEventListener("message", (e) => {
  if (e.data?.type === "CACHE_REGION_PACK" && e.data.url && e.data.body) {
    caches.open(API_CACHE).then((cache) => {
      cache.put(
        e.data.url,
        new Response(JSON.stringify(e.data.body), {
          headers: { "content-type": "application/json" },
        }),
      );
    });
  }
});
