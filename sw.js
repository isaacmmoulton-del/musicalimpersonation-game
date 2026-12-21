// Keeps a copy of the game on the device so it opens without internet.
// Online, the newest files are always tried first, so updates need no change here.
const CACHE = 'musical-impersonation';
const FILES = ['./', 'data.js', 'icon.png', 'manifest.json'];
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];
const FONT_CSS = 'https://fonts.googleapis.com/css2?family=Limelight&family=Fredoka:wght@500;600&display=swap'; // same as in index.html

async function saveFonts(cache) {
  const res = await fetch(FONT_CSS);
  if (!res.ok) return;
  const urls = [...(await res.clone().text()).matchAll(/url\((https:[^)]+)\)/g)].map(m => m[1]);
  await cache.addAll([...new Set(urls)]);
  await cache.put(FONT_CSS, res);
}

self.addEventListener('install', e => e.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  await cache.addAll(FILES.map(f => new Request(f, { cache: 'no-cache' })));
  await saveFonts(cache).catch(() => {}); // the game still works in a fallback font
  await self.skipWaiting();
})()));

self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

async function newestFirst(e, key) {
  const cache = await caches.open(CACHE);
  const saved = await cache.match(key);
  const fresh = fetch(key, { cache: 'no-cache' }).then(async res => {
    if (res.ok) await cache.put(key, res.clone());
    return res;
  });
  if (!saved) return fresh;
  e.waitUntil(fresh.catch(() => {}));
  // On a missing, broken or very slow connection, use the saved copy.
  const slow = new Promise(r => setTimeout(r, 3000, saved));
  return Promise.race([fresh.then(res => res.ok ? res : saved, () => saved), slow]);
}

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (FONT_HOSTS.includes(url.hostname)) {
    e.respondWith(caches.match(url.href, { ignoreVary: true }).then(hit => hit || fetch(e.request)));
    return;
  }
  const home = new URL('./', self.location).href;
  const page = url.origin + url.pathname;
  if (page === home || page === home + 'index.html') e.respondWith(newestFirst(e, home));
  else if (FILES.some(f => new URL(f, home).href === page)) e.respondWith(newestFirst(e, page));
});
