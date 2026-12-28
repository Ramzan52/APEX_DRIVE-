const CACHE = "apex-drive-v31";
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
  "./icons/apple-touch-icon.png",
  "./icons/favicon-32.png",
  "./icons/favicon-48.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/og-cover.png",
  "./404.html",
  "./robots.txt",
  "./sitemap.xml",
  "./assets/preview/hot-hatchback.webp",
  "./assets/preview/muscle-coupe.webp",
  "./assets/preview/executive-sedan.webp",
  "./assets/preview/grand-tourer.webp",
  "./assets/preview/mid-engine-supercar.webp",
  "./assets/preview/ferrari.webp",
  "./icons/apex-drive-logo.svg",
  "./assets/cars/hero/ferrari.glb",
  "./assets/vendor/draco/draco_decoder.js",
  "./assets/vendor/draco/draco_decoder.wasm",
  "./assets/vendor/draco/draco_wasm_wrapper.js",
  "./assets/vendor/draco/draco_decoder.js",
  "./assets/vendor/draco/draco_decoder.wasm",
  "./assets/vendor/draco/draco_wasm_wrapper.js",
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
