// Service Worker: приложение открывается мгновенно и без интернета.
// Сайт, шрифты и Tailwind отдаются из сохранённой копии сразу, а свежая версия скачивается в фоне
// (при следующем запуске вы увидите обновление). Запросы к API (workers.dev) никогда не кэшируются.
 
const CACHE = 'cards-v2';
const SHELL = ['./', './index.html'];
const EXTRA = [
  'https://cdn.tailwindcss.com',
  'https://fonts.googleapis.com/css2?family=Onest:wght@400;500;700&family=Playfair+Display:ital,wght@0,600;0,700;1,700&display=swap'
];
 
self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(SHELL).catch(() => {});
    // Внешние файлы кладём по одному: если один недоступен, остальные всё равно сохранятся
    await Promise.all(EXTRA.map(u =>
      fetch(new Request(u, { mode: 'no-cors' })).then(r => cache.put(u, r)).catch(() => {})));
    await self.skipWaiting();
  })());
});
 
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});
 
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  if (new URL(req.url).hostname.endsWith('workers.dev')) return;   // API: напрямую, без кэша
  e.respondWith(handle(e));
});
 
/** Сначала сохранённая копия (быстро), параллельно обновляем её из сети */
async function handle(e) {
  const req = e.request, isPage = req.mode === 'navigate';
  const cache = await caches.open(CACHE);
  const cached = await cache.match(req, { ignoreSearch: isPage });
 
  const update = fetch(req).then(async res => {
    if (res && (res.ok || res.type === 'opaque')) {
      if (isPage && res.ok) {
        if (cached) {                                   // страница изменилась — предупредим приложение
          const [a, b] = await Promise.all([cached.clone().text(), res.clone().text()]);
          if (a !== b) notify();
        }
        await cache.put(new URL('index.html', self.registration.scope).href, res.clone());
      }
      await cache.put(req, res.clone());
    }
    return res;
  }).catch(() => null);
 
  if (cached) { e.waitUntil(update); return cached; }
  const res = await update;                              // копии ещё нет: ждём сеть
  return res || (isPage ? await cache.match('./index.html') : Response.error());
}
 
async function notify() {
  for (const c of await self.clients.matchAll()) c.postMessage({ type: 'update' });
}
 
