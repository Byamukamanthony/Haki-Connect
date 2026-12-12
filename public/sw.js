self.addEventListener('install', function (e) { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', function (e) {
  e.respondWith(fetch(e.request).catch(function () {
    return new Response('<h2 style="font-family:Arial;color:#5B2A86;padding:30px">You are offline. Please connect to the internet to use HakiConnect.</h2>', {headers: {'Content-Type': 'text/html'}});
  }));
});
