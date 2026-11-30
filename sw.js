// tektaksi34 - once internetten alir (fiyatlar hep guncel), internet yoksa son kaydedileni gosterir
var ONBELLEK = "tektaksi34-v4";
self.addEventListener("install", function () { self.skipWaiting(); });
self.addEventListener("activate", function (e) { e.waitUntil(self.clients.claim()); });
self.addEventListener("fetch", function (e) {
  var istek = e.request;
  var u = new URL(istek.url);
  if (istek.method !== "GET" || u.origin !== self.location.origin) return;
  if (u.pathname.indexOf("/s/") === 0 || u.searchParams.has("sayac")) return; // sayaç her zaman canlı
  e.respondWith(
    fetch(istek).then(function (cevap) {
      var kopya = cevap.clone();
      caches.open(ONBELLEK).then(function (c) { c.put(istek, kopya); });
      return cevap;
    }).catch(function () { return caches.match(istek); })
  );
});
