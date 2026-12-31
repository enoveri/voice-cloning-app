// Keeps the app opening on a weak connection. Only this site's own pages and files are cached:
// sign-in, recordings and voiceovers always go straight to the network and are never stored here.
const PAGES = "pages-v1", FILES = "files-v1";
self.addEventListener("install", (e) => { e.waitUntil(caches.open(PAGES).then((c) => c.add("/offline")).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((all) => Promise.all(all.filter((k) => /^(pages|files)-v[0-9]+$/.test(k) && k !== PAGES && k !== FILES).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", (e) => {
  const { request: q } = e, url = new URL(q.url);
  if (q.method !== "GET" || url.origin !== location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/brief/")) return;
  if (url.pathname.startsWith("/_next/static/")) {
    e.respondWith(caches.open(FILES).then(async (c) => (await c.match(q)) || fetch(q).then((r) => { if (r.ok) c.put(q, r.clone()); return r; })));
  } else if (q.mode === "navigate") {
    e.respondWith(fetch(q).then((r) => {
      if (r.ok && !r.redirected && !url.search) { const copy = r.clone(); e.waitUntil(caches.open(PAGES).then((c) => c.put(url.pathname, copy))); }
      return r;
    }).catch(async () => (await caches.match(url.pathname)) || caches.match("/offline")));
  }
});
