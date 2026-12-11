// One cache per release: the page registers /sw.js?v=<release>, so each deployment
// installs a new worker and "activate" deletes every older cache (AUDIT P1-11).
const RELEASE = (new URL(self.location.href).searchParams.get("v") || "dev").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40) || "dev";
const CACHE = `baara-${RELEASE}`;
const PRECACHE = ["/", "/manifest.webmanifest", "/favicon.svg", "/og-baara.png"];
// Pages kept for offline opening. The shop page holds no business data: the data
// itself stays in this device's storage and is never stored by the service worker.
const SHELLS = ["/", "/boutique"];

self.addEventListener("install", (e) =>
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(PRECACHE))
      // The new release's pages are kept right away, so the shop still opens offline
      // after the old cache is deleted. Best effort: a failure never blocks the update.
      .then(() => Promise.all(SHELLS.map((path) => fetch(path, { credentials: "same-origin" })
        .then((response) => response.ok && !response.redirected && response.type === "basic" ? keepShell(path, response) : undefined)
        .catch(() => undefined))))
      .then(() => self.skipWaiting())
  )
);

self.addEventListener("activate", (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  )
);

// Keep a page and the scripts and styles it needs, so it opens without network.
async function keepShell(path, response) {
  const cache = await caches.open(CACHE);
  await cache.put(path, response.clone());
  const html = await response.text();
  const assets = [...new Set(html.match(/\/_next\/static\/[^"'\s)\\]+/g) || [])];
  await Promise.all(assets.map((asset) => cache.match(asset).then((hit) => hit || cache.add(asset).catch(() => undefined))));
}

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;

  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return;

  // Never cache authenticated API responses. This prevents one account's
  // business data from being exposed to another account on a shared device.
  if (url.pathname.startsWith("/api/")) return;

  // Navigations: network first. The landing page and the shop page are kept for
  // offline use; any other page falls back to them without being stored.
  if (e.request.mode === "navigate") {
    const shell = SHELLS.includes(url.pathname) ? url.pathname : null;
    e.respondWith(
      fetch(e.request)
        .then((response) => {
          if (shell && response.ok && !response.redirected && response.type === "basic") {
            e.waitUntil(keepShell(shell, response.clone()).catch(() => undefined));
          }
          return response;
        })
        .catch(async () =>
          (shell && (await caches.match(shell))) ||
          (url.pathname.startsWith("/boutique") && (await caches.match("/boutique"))) ||
          (await caches.match("/")) ||
          Response.error()
        )
    );
    return;
  }

  // Build assets carry a content hash in their name: cache first is safe.
  const immutable = url.pathname.startsWith("/_next/static/") || PRECACHE.includes(url.pathname);
  if (!immutable) return;
  e.respondWith(
    caches.match(e.request).then((hit) => {
      if (hit) return hit;
      return fetch(e.request).then((r) => {
        if (r.ok && r.type === "basic") {
          const copy = r.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy));
        }
        return r;
      });
    })
  );
});
