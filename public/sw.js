self.addEventListener('install', function () {
  self.skipWaiting();
});

self.addEventListener('activate', function (e) {
  e.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  var url;
  try {
    url = new URL(e.request.url);
  } catch (err) {
    return;
  }
  if (url.origin !== self.location.origin) return;
  if (e.request.mode !== 'navigate') return;

  e.respondWith(
    fetch(e.request).catch(function () {
      return new Response(
        '<h2 style="font-family:Arial,sans-serif;color:#5B2A86;padding:30px">You are offline. Please connect to the internet to use HakiConnect.</h2>',
        { headers: { 'Content-Type': 'text/html' } }
      );
    })
  );
});
