/* BHVA : service worker.
   1) Nécessaire pour que l'application apparaisse dans Réglages iOS → Notifications.
   2) Garde une copie de l'appli sur l'appareil pour qu'elle s'ouvre même sans internet (box pas encore démarrée
      le matin, coupure). Dès qu'il y a du réseau, c'est toujours la dernière version publiée qui est servie :
      la copie ne sert que de secours.
   Quand un fichier de lib/ est remplacé par une autre version sous le même nom, changer le numéro de CACHE. */
const CACHE = 'bhva-v2';
const SOCLE = ['lib/fonts/fonts.css', 'lib/firebase/firebase-app-compat.js', 'lib/firebase/firebase-auth-compat.js', 'lib/firebase/firebase-firestore-compat.js', 'lib/html2canvas-1.4.1.min.js', 'lib/jspdf-2.5.1.umd.min.js', 'icons/bhva-180.png', 'icons/prix-180.png'];

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil((async () => { const cache = await caches.open(CACHE); await Promise.all(SOCLE.map(f => cache.add(f).catch(() => { }))); })());
});
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url); if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith('/version.json')) return;                                  // toujours demandé au réseau
  if (req.mode === 'navigate') { e.respondWith(page(req, url)); return; }
  if (/\/(lib|icons)\//.test(url.pathname) || url.pathname.endsWith('.webmanifest')) e.respondWith(fixe(req));
});

/* la page : le réseau d'abord (toujours la dernière version), la copie de l'appareil si le réseau ne répond pas */
async function page(req, url) {
  const cle = url.origin + url.pathname;   // sans « ?v=… » : une seule copie par page
  const cache = await caches.open(CACHE);
  const ctl = new AbortController(); const minuterie = setTimeout(() => ctl.abort(), 6000);
  try {
    const r = await fetch(req.url, { cache: 'no-cache', credentials: 'same-origin', signal: ctl.signal });
    clearTimeout(minuterie);
    if (r.ok) { cache.put(cle, r.clone()).catch(() => { }); return r; }
    return (await cache.match(cle)) || r;
  } catch (err) {
    clearTimeout(minuterie);
    const copie = await cache.match(cle); if (copie) return copie;
    throw err;
  }
}
/* polices, bibliothèques, icônes : elles ne changent pas, la copie de l'appareil suffit */
async function fixe(req) {
  const cache = await caches.open(CACHE);
  const copie = await cache.match(req.url); if (copie) return copie;
  const r = await fetch(req);
  if (r.ok) cache.put(req.url, r.clone()).catch(() => { });
  return r;
}

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => { if (list.length) return list[0].focus(); return self.clients.openWindow('./'); }));
});
