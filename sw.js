const CACHE = 'tasaeera-v6';
const FILES = ['./', 'index.html', 'style.css?v=6', 'app.js?v=6', 'products.js?v=6', 'lists.js?v=6', 'img/items.webp?v=6', 'manifest.webmanifest',
  'vendor/zxing.min.js', 'icons/icon-192.png?v=6', 'icons/icon-512.png?v=6', 'icons/icon-maskable-512.png?v=6',
  'fonts/cairo-arabic-400-normal.woff2', 'fonts/cairo-arabic-700-normal.woff2',
  'fonts/cairo-latin-400-normal.woff2', 'fonts/cairo-latin-700-normal.woff2',
  'fonts/aref-ruqaa-arabic-700-normal.woff2'];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// الشبكة الأول (عشان الأسعار الجديدة توصل)، ولو مفيش نت نستخدم النسخة المحفوظة
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request.url, { cache: 'no-cache', credentials: 'same-origin' }).then((r) => {
      if (r && r.ok) { const cp = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, cp)); }
      return r;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('index.html')))
  );
});
