const CACHE = "apex-drive-v10";
const SHELL = [
  "./",
  "./index.html",
  "./css/style.css",
  "./js/assets.js",
  "./js/save.js",
  "./js/levels.js",
  "./js/audio.js",
  "./js/car.js",
  "./js/world.js",
  "./js/vfx.js",
  "./js/game.js",
  "./js/ui.js",
  "./js/main.js",
  "./manifest.webmanifest",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  event.respondWith(
    fetch(req).then((res) => {
      if (res && res.ok && (req.url.startsWith(self.location.origin) || req.url.includes("cdn.jsdelivr.net") || req.url.includes("fonts.g"))) {
        const copy = res.clone();
        caches.open(CACHE).then((cache) => cache.put(req, copy));
      }
      return res;
    }).catch(() => caches.match(req))
  );
});
