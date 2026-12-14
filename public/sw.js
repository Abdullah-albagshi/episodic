/*
 * Episodic service worker: makes the static web export work offline.
 *
 * - App shell (index.html): network-first, falls back to the cached copy, so
 *   a new deploy is picked up on the next online launch.
 * - Hashed build output (/_expo/static, /assets): cache-first. File names
 *   change whenever contents change, so a cached file is never stale.
 * - Everything else same-origin (icons, manifest): stale-while-revalidate.
 * - Cross-origin requests (TMDB API and images) are not touched.
 *
 * Bump VERSION only when this file's caching logic changes.
 */
const VERSION = "v1";
const SHELL_CACHE = `episodic-shell-${VERSION}`;
const RUNTIME_CACHE = `episodic-runtime-${VERSION}`;

const SHELL_URLS = [
  "/",
  "/manifest.webmanifest",
  "/favicon.png",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const shell = await caches.open(SHELL_CACHE);
      await shell.addAll(SHELL_URLS);
      // Pre-cache the JS/CSS bundles that index.html references so the very
      // first install already works offline.
      const res = await shell.match("/");
      if (res) {
        const html = await res.text();
        const runtime = await caches.open(RUNTIME_CACHE);
        await runtime.addAll(bundleUrls(html));
      }
      await self.skipWaiting();
    })()
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set([SHELL_CACHE, RUNTIME_CACHE]);
      for (const key of await caches.keys()) {
        if (key.startsWith("episodic-") && !keep.has(key)) {
          await caches.delete(key);
        }
      }
      await self.clients.claim();
    })()
  );
});

function bundleUrls(html) {
  // Deduplicated: Expo emits the CSS link twice (preload + stylesheet), and
  // Cache.addAll() rejects a list with repeated URLs.
  const urls = Array.from(
    html.matchAll(/(?:src|href)="(\/_expo\/static\/[^"]+)"/g),
    (m) => m[1]
  );
  return [...new Set(urls)];
}

// After a new deploy, drop cached bundles from older builds. Lazy chunks of
// the new build are simply fetched (and cached) again on first use.
async function pruneOldBundles(html) {
  const current = new Set(bundleUrls(html));
  const cache = await caches.open(RUNTIME_CACHE);
  for (const req of await cache.keys()) {
    const path = new URL(req.url).pathname;
    if (path.startsWith("/_expo/static/") && !current.has(path)) {
      await cache.delete(req);
    }
  }
}

function isBuildAsset(url) {
  return (
    url.origin === self.location.origin &&
    (url.pathname.startsWith("/_expo/static/") ||
      url.pathname.startsWith("/assets/"))
  );
}

// The page sends the files it loaded before this worker took control.
self.addEventListener("message", (event) => {
  const data = event.data;
  if (!data || data.type !== "cache-urls" || !Array.isArray(data.urls)) return;
  event.waitUntil(
    (async () => {
      const cache = await caches.open(RUNTIME_CACHE);
      for (const raw of data.urls) {
        const url = new URL(raw);
        if (!isBuildAsset(url) || (await cache.match(url.href))) continue;
        try {
          await cache.add(url.href);
        } catch {
          // Offline or gone: it will be cached on its next use instead.
        }
      }
    })()
  );
});

async function networkFirstShell(request) {
  const cache = await caches.open(SHELL_CACHE);
  try {
    const res = await fetch(request);
    if (res.ok) {
      const previous = await cache.match("/");
      const [prevHtml, nextHtml] = await Promise.all([
        previous ? previous.text() : "",
        res.clone().text(),
      ]);
      await cache.put("/", res.clone());
      if (prevHtml && prevHtml !== nextHtml) await pruneOldBundles(nextHtml);
    }
    return res;
  } catch (e) {
    // Any route (e.g. /show/123) is the same single-page app shell.
    const cached = await cache.match("/");
    if (cached) return cached;
    throw e;
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(RUNTIME_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const res = await fetch(request);
  if (res.ok) await cache.put(request, res.clone());
  return res;
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(SHELL_CACHE);
  const cached = await cache.match(request);
  const network = fetch(request)
    .then((res) => {
      if (res.ok) cache.put(request, res.clone());
      return res;
    })
    .catch(() => cached);
  return cached || network;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(networkFirstShell(request));
  } else if (isBuildAsset(url)) {
    event.respondWith(cacheFirst(request));
  } else {
    event.respondWith(staleWhileRevalidate(request));
  }
});
