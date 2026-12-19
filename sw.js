/* Offline shell for Camera Watch NZ. Map tiles and camera data are fetched live; the app itself opens without a connection. */
const VERSION = 'cw-v3';
const SHELL = ['./', 'index.html', 'app.js', 'geo.js', 'data.js', 'cameras.js', 'radio.js', 'manifest.webmanifest', 'vendor/maplibre-gl.js', 'vendor/maplibre-gl.css', 'icons/icon-192.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // App files: network first so updates arrive, cache as fallback for offline.
  if (url.origin === location.origin) {
    e.respondWith(fetch(req).then((res) => { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); return res; }).catch(() => caches.match(req).then((r) => r || caches.match('index.html'))));
    return;
  }
  // Map style, fonts and sprites: serve cached copy, refresh in background.
  if (/tiles\.openfreemap\.org\/(styles|fonts|sprites)|fonts\.(googleapis|gstatic)\.com/.test(url.href)) {
    e.respondWith(caches.open(VERSION + '-ext').then((c) => c.match(req).then((hit) => {
      const net = fetch(req).then((res) => { if (res.ok) c.put(req, res.clone()); return res; }).catch(() => hit);
      return hit || net;
    })));
  }
});
