// 電波がないときも遊べるようにする。つながっている間は、いつも最新のファイルを使う
// FILES は npm run check で、実際のファイルとそろっているか確かめる
const NAME = 'shasho-4';
const FILES = ['./', 'style.css', 'manifest.webmanifest', 'icon.svg', 'img/icon-192.png', 'vendor/three.module.min.js', 'vendor/three.core.min.js',
  ...'ads ads-config audio build-info config faces i18n i18n2 i18n3 i18n4 i18n5 main native people sim view'.split(' ').map((n) => `src/${n}.js`),
  ...'ballast.jpg ballast_n.jpg boss.webp city.jpg concrete.jpg concrete_n.jpg deck.jpg deck_n.jpg edge.jpg elder.webp face_middleage_asian_male.webp face_small.webp face_young_asian_female.webp face_young_asian_male.webp faces.bin floor.jpg floor_n.jpg lady.webp light.jpg lino.jpg long.webp paint.jpg people.bin pony.webp ribs.jpg ribs_n.jpg rush.bin rush.jpg seat.jpg signs.jpg stair.jpg station.bin steel.jpg steel_n.jpg suit.webp tactile.jpg tactile_n.jpg tee.webp vest.webp'.split(' ').map((n) => `assets/${n}`)];
self.addEventListener('install', (e) => e.waitUntil(caches.open(NAME).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'no-cache' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('shasho-') && k !== NAME).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const cache = await caches.open(NAME);
    try {
      const res = await fetch(e.request.url, { cache: 'no-cache' }); // 変わっていなければ中身は送られてこない
      if (res.ok) e.waitUntil(cache.put(e.request, res.clone()));
      return res;
    } catch (err) {
      const hit = await cache.match(e.request, { ignoreSearch: true });
      if (hit) return hit;
      throw err;
    }
  })());
});
