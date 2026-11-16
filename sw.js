// Plant Doctor offline support.
// The first visit (with internet) stores every file the app needs on the phone. After that the app
// opens and runs without internet; answers wait on the phone and upload when the internet is back.
// Each visit with internet also fetches fresh copies in the background, so updates arrive by the next visit.
// If you change a file and want phones to pick it up at once, change VERSION.
const VERSION = "plant-doctor-v4-1";
const FILES = [
  "./", "index.html", "style.css", "app.js", "config.js",
  "lib/aframe-v1.6.0.min.js", "lib/mindar-image-aframe.prod.js",
  "fonts/fonts.css",
  "fonts/noto-sans-latin-400-normal.woff2", "fonts/noto-sans-latin-600-normal.woff2", "fonts/noto-sans-latin-700-normal.woff2",
  "fonts/noto-sans-devanagari-devanagari-400-normal.woff2", "fonts/noto-sans-devanagari-devanagari-600-normal.woff2", "fonts/noto-sans-devanagari-devanagari-700-normal.woff2",
  "fonts/noto-sans-gurmukhi-gurmukhi-400-normal.woff2", "fonts/noto-sans-gurmukhi-gurmukhi-600-normal.woff2", "fonts/noto-sans-gurmukhi-gurmukhi-700-normal.woff2",
  "fonts/roboto-mono-latin-500-normal.woff2",
  "assets/marker.mind", "assets/photo-texture.jpg", "assets/height.png",
  "assets/plant-a.png", "assets/plant-b.png", "assets/plant-sick.png", "assets/plant-sick-healed.png",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Same-site files: answer from the phone's copy straight away, and refresh that copy from the internet.
// Anything else (the Google Sheet upload) goes straight to the network.
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(async (c) => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    const fresh = fetch(e.request).then((r) => { if (r.ok) c.put(e.request, r.clone()); return r; }).catch(() => null);
    return hit || (await fresh) || new Response("Offline and not saved yet", { status: 503 });
  }));
});
