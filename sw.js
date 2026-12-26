// Cache only the public app shell. Room requests always use the network.
const key = "little-arcade-v9.0.0";
const assets = [
  "index.html","sky.js","tide.js","tide.css","sky.webp","island.js","island.css","voyage.js","isles.webp","coast.js","coast.css","pier.webp","art.webp",
  "style.css",
  "arcade.css",
  "dictionary.js",
  "script.js",
  "arcade.js",
  "price.css",
  "products.js",
  "price.js",
  "market.webp",
  "goods.webp",
  "shelf0.webp",
  "shelf1.webp",
  "shelf2.webp",
  "shelf3.webp",
  "shelf4.webp",
  "shelf5.webp",
  "shelf6.webp",
  "shelf7.webp",
  "shelf8.webp",
  "shelf9.webp",
  "shelf10.webp",
  "shelf11.webp",

  "mix.js",
  "topics.js",
  "mix.css",
  "play.js",
  "play.css",
  "party.js",
  "multiplayer.js",
  "supabase-config.js",
  "favicon.svg",
  "manifest.webmanifest",
  "icon-192.png",
  "icon-512.png",
];
const files = new Set(assets.map((path) => new URL(path, self.registration.scope).href));
self.addEventListener("install", (event) =>
  event.waitUntil(caches.open(key).then((cache) => cache.addAll(assets))),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys())
        if (name.startsWith("little-arcade-") && name !== key) await caches.delete(name);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.href === self.registration.scope) url.pathname += "index.html";
  if (!files.has(url.href)) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(key);
      try {
        const response = await fetch(req);
        if (response.ok) await cache.put(url.href, response.clone());
        return response;
      } catch (err) {
        const copy = await cache.match(url.href);
        if (copy) return copy;
        throw err;
      }
    })(),
  );
});
