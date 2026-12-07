// Fonctionnement hors connexion : pages à jour quand le réseau est là, copie locale sinon.
const CACHE = "access-ia-v2";
const CORE = ["/", "/avant-de-partager/", "/assets/style.css", "/assets/site.js", "/assets/outil.js", "/assets/logo.png", "/assets/logo-blanc.png", "/assets/favicon.png", "/manifest.webmanifest"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;
  e.respondWith(fetch(req).then(res => { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); return res; }).catch(() => caches.match(req).then(r => r || caches.match("/avant-de-partager/"))));
});
