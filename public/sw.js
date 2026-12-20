// Episodic service worker: makes the app installable and opens it fast (and offline) from the
// phone's own copy.
//
// - Pages (HTML): served from the saved copy at once, refreshed in the background for next time.
//   Pages are saved by path only, so /show (any ?id=) works offline once any show was opened.
//   After a deploy the old page opens once and the "New version available" toast offers the
//   update (UpdateNotice clears the "pages" cache before reloading so the update loads fresh).
// - /_next/static, icons, splash: file names change with every deploy, so the saved copy is kept.
// - API routes, RSC requests, TMDB and Supabase: always network. The library itself lives in
//   localStorage, so it is there without a connection anyway.
const PAGES = "pages";
const ASSETS = "assets-v1";
const KEEP = [PAGES, ASSETS];

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) =>
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) if (!KEEP.includes(key)) await caches.delete(key);
      await self.clients.claim();
    })(),
  ),
);

const isAsset = (url) =>
  url.pathname.startsWith("/_next/static/") ||
  url.pathname.startsWith("/splash/") ||
  url.pathname.startsWith("/icons/") ||
  url.pathname === "/favicon.png";

async function fromCacheOrNetwork(request) {
  const cache = await caches.open(ASSETS);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) await cache.put(request, res.clone());
  // A missing file means the saved pages point at a deploy that is gone: load pages fresh next time.
  else if (res.status === 404) await caches.delete(PAGES);
  return res;
}

async function page(event) {
  const url = new URL(event.request.url);
  const key = url.origin + url.pathname;
  const cache = await caches.open(PAGES);
  const network = fetch(event.request).then(async (res) => {
    // Only plain pages: never cache a redirect or an error.
    if (res.ok && res.type === "basic" && !res.redirected) await cache.put(key, res.clone());
    return res;
  });
  const hit = await cache.match(key);
  if (hit) {
    event.waitUntil(network.catch(() => {}));
    return hit;
  }
  try {
    return await network;
  } catch (e) {
    // Offline on a page never opened before: any saved page boots the app.
    const any = (await cache.match(url.origin + "/")) || (await cache.keys().then((k) => k[0] && cache.match(k[0])));
    if (any) return any;
    throw e;
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;
  if (request.mode === "navigate") return event.respondWith(page(event));
  if (isAsset(url)) return event.respondWith(fromCacheOrNetwork(request));
});
