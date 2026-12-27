/* Service worker Buku Kas: menyimpan seluruh aplikasi di perangkat supaya bisa dibuka tanpa internet.
   Setiap kali ada berkas yang berubah, naikkan VERSION di sini bersamaan dengan APP_VERSION di js/env.js.
   Tanpa itu, pengguna yang sudah memasang aplikasi tidak akan menerima pembaruan. */
const VERSION = 'bukukas-1.4.0';

const SHELL = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/retro.css',
  'css/app.css',
  'fonts/unifont.woff',
  'fonts/dejavu-cond.woff',
  'fonts/dejavu-cond-bold.woff',
  'fonts/LICENSE.txt',
  'icons/favicon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/maskable-512.png',
  'icons/apple-touch-icon.png',
  'js/app.js',
  'js/apps.js',
  'js/calc.js',
  'js/demo.js',
  'js/env.js',
  'js/io.js',
  'js/lcd.js',
  'js/native.js',
  'js/parse.js',
  'js/reconcile.js',
  'js/notify.js',
  'js/widget.js',
  'js/sheets-core.js',
  'js/sheets-plan.js',
  'js/store.js',
  'js/ui.js',
  'js/util.js',
  'js/view-hist.js',
  'js/view-home.js',
  'js/view-pages.js',
  'js/view-plan.js',
  'js/view-report.js',
  'js/view-settings.js'
];

// Semua berkas diunduh sekaligus. Kalau satu saja gagal, pemasangan dibatalkan dan versi lama tetap dipakai.
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(VERSION).then(cache => cache.addAll(SHELL.map(url => new Request(url, { cache: 'reload' }))))
  );
});

// Versi lama dibuang setelah versi baru aktif.
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('bukukas-') && key !== VERSION) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

// Pembaruan menunggu sampai pengguna menekan "Muat ulang", supaya layar yang sedang dipakai tidak berganti tiba-tiba.
self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

// Cache lebih dulu. Hanya berkas milik aplikasi ini yang ditangani.
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    if (req.mode === 'navigate') {
      const shell = await cache.match('index.html');
      if (shell) return shell;
    }
    try { return await fetch(req); }
    catch (err) { return new Response('Tidak ada koneksi dan berkas ini belum tersimpan.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }); }
  })());
});
