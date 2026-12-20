/* ============================================================
 * sw.js — 离线缓存（cache-first，网络不可用时回退）
 * ============================================================ */

const VERSION = 'mybench-v1.36.0';
const CORE = [
  './',
  './index.html',
  './styles.css',
  './manifest.webmanifest',
  './js/main.js',
  './js/version.js',
  './js/util.js',
  './js/icons.js',
  './js/expr.js',
  './js/routes.js',
  './js/ui/sheet.js',
  './js/ui/kit.js',
  './js/ui/search.js',
  './js/data/currencies.js',
  './js/data/snapshot.js',
  './js/data/fees.js',
  './js/data/discount.js',
  './js/data/loan.js',
  './js/data/dates.js',
  './js/data/coords.js',
  './js/data/units.js',
  './js/data/tools.js',
  './js/data/dev.js',
  './js/data/formulas.js',
  './js/data/invest.js',
  './js/views/currency.js',
  './js/views/units.js',
  './js/views/measure.js',
  './js/views/science.js',
  './js/views/invest.js',
  './js/views/dev.js',
  './js/views/discount.js',
  './js/views/loan.js',
  './js/views/dates.js',
  './js/views/coords.js',
  './js/views/home.js',
  './js/views/life.js',
  './js/views/enu3d.js',
  './vendor/three.module.min.js',
  './vendor/OrbitControls.js',
  './vendor/CSS2DRenderer.js',
  './icons/icon.svg',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(VERSION)
      .then((cache) => cache.addAll(CORE))
      .then(() => self.skipWaiting())
      .catch((err) => {
        // 预缓存不完整时不激活新版本：保留当前正在使用的旧版本，下次再安装。
        console.error('[sw] 预缓存失败，保留当前版本', err);
        throw err;
      }),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  event.respondWith(
    caches.match(req).then((hit) => {
      if (hit) return hit;
      return fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(VERSION).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => {
          if (req.mode === 'navigate') return caches.match('./index.html');
          return new Response('', { status: 504, statusText: 'offline' });
        });
    }),
  );
});
