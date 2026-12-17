/* Service worker: app shell precache + on-demand content cache.
   VERSION is rewritten by tools/build.py whenever content or code changes. */
const VERSION = "d6add31578";
const SHELL = `e5k-shell-${VERSION}`;
const DATA = `e5k-data-${VERSION}`;
const SHELL_FILES = [
  "./",
  "index.html",
  "manifest.webmanifest",
  "assets/app.css",
  "assets/app.js",
  "assets/fonts/fraunces-latin-wght-normal.woff2",
  "assets/fonts/fraunces-latin-wght-italic.woff2",
  "assets/fonts/plus-jakarta-sans-latin-wght-normal.woff2",
  "assets/fonts/plus-jakarta-sans-latin-ext-wght-normal.woff2",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon-maskable-512.png",
  "icons/apple-touch-icon.png",
  "icons/favicon.svg"
];
const DATA_FILES = [
  "data/meta.json",
  "data/index/ch1.json",
  "data/index/ch2.json",
  "data/index/ch3.json",
  "data/index/ch4.json",
  "data/index/ch5.json"
];

const url = (p) => new URL(p, self.registration.scope).href;

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const shell = await caches.open(SHELL);
    await shell.addAll(SHELL_FILES.map(url));
    const data = await caches.open(DATA);
    await data.addAll(DATA_FILES.map((p) => url(p) + `?v=${VERSION}`));
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith("e5k-") && k !== SHELL && k !== DATA).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener("message", (event) => {
  if (event.data === "skipWaiting") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const u = new URL(req.url);
  if (u.origin !== self.location.origin) return;

  if (req.mode === "navigate") {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(req);
        const c = await caches.open(SHELL);
        c.put(url("index.html"), fresh.clone());
        return fresh;
      } catch (e) {
        return (await caches.match(url("index.html"))) || Response.error();
      }
    })());
    return;
  }

  if (u.pathname.endsWith("/data/meta.json")) {
    event.respondWith((async () => {
      const c = await caches.open(DATA);
      try {
        const fresh = await fetch(req, { cache: "no-store" });
        if (fresh.ok) c.put(url("data/meta.json") + `?v=${VERSION}`, fresh.clone());
        return fresh;
      } catch (e) {
        return (await c.match(req, { ignoreSearch: true })) || Response.error();
      }
    })());
    return;
  }

  if (u.pathname.includes("/data/")) {
    event.respondWith((async () => {
      const c = await caches.open(DATA);
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) c.put(req, res.clone());
      return res;
    })());
    return;
  }

  event.respondWith((async () => {
    const hit = await caches.match(req, { ignoreSearch: true });
    if (hit) return hit;
    const res = await fetch(req);
    if (res.ok) (await caches.open(SHELL)).put(req, res.clone());
    return res;
  })());
});
