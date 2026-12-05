const prefix = "agenda-claire:" + self.registration.scope + ":";
const version = prefix + "2";
const assets = ["./", "./claire.css", "./claire.js", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(version).then((cache) => cache.addAll(assets)));
});
self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys
    .filter((key) => key.startsWith(prefix) && key !== version)
    .map((key) => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || !url.href.startsWith(self.registration.scope)) return;
  url.search = "";
  url.pathname = url.pathname.replace(/index\.html$/, "");
  event.respondWith(caches.open(version).then(async (cache) => (await cache.match(url.href)) || fetch(event.request)));
});
