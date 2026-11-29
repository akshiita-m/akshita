// This site used to host the Plant Doctor AR app, which installed a service worker.
// This replacement clears that old offline copy from any phone that opened it, then removes itself,
// so the phone shows the current website. Plant Doctor now lives at /plant-doctor/.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.map((k) => caches.delete(k)));
    await self.registration.unregister();
    const clients = await self.clients.matchAll({ type: "window" });
    clients.forEach((c) => c.navigate(c.url));
  })());
});
