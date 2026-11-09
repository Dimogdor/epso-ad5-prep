/* Service Worker de la préparation EPSO/AD/427/26.
   Toute l'application tient dans epso_ad5_prep.html (textes, figures SVG,
   tableaux, questions générées, outils TAO) : en garder une copie sur l'appareil
   suffit pour qu'elle s'ouvre et fonctionne sans réseau, en avion par exemple.
   Stratégie : le réseau d'abord, pour recevoir les mises à jour ; la copie locale
   dès que le réseau échoue, ou s'il tarde plus de quelques secondes (wifi
   d'aéroport). La copie est rafraîchie à chaque chargement réussi. */
const CACHE = 'epso-ad5-v1';
const FICHIERS = ['./', './index.html', './epso_ad5_prep.html'];
const PAGE = './epso_ad5_prep.html';
const DELAI_MS = 3500;

// Clé de cache sans paramètres ni ancre : une seule copie par fichier.
const cle = u => { const x = new URL(u, self.location.href); return x.origin + x.pathname; };
// Une réponse issue d'une redirection ne peut pas servir une navigation : on la recopie.
const nette = r => r.redirected ? new Response(r.body, {status:r.status, statusText:r.statusText, headers:r.headers}) : r;

self.addEventListener('install', e=>{
  e.waitUntil((async ()=>{
    const c = await caches.open(CACHE);
    const charger = async f => { const r = await fetch(f, {cache:'reload'}); if(!r.ok) throw new Error(f+' : '+r.status); await c.put(cle(f), nette(r)); };
    await charger(PAGE);                                   // indispensable
    await Promise.allSettled(FICHIERS.filter(f=>f!==PAGE).map(charger));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e=>{
  e.waitUntil((async ()=>{
    const cles = await caches.keys();
    await Promise.all(cles.filter(k=>k.startsWith('epso-ad5-') && k!==CACHE).map(k=>caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e=>{
  const req = e.request;
  if(req.method!=='GET') return;
  const url = new URL(req.url);
  if(url.origin!==self.location.origin) return;
  const k = cle(req.url), nav = req.mode==='navigate';
  // Une navigation ne se rejoue pas avec des options : on refait la requête par son adresse.
  const reseau = fetch(nav ? url.href : req, {cache:'no-cache', credentials:'same-origin'}).then(async r=>{
    r = nette(r);
    if(r.ok && (r.type==='basic' || r.type==='default')){ const c = await caches.open(CACHE); await c.put(k, r.clone()); }
    return r;
  });
  e.waitUntil(reseau.catch(()=>{}));
  e.respondWith((async ()=>{
    const copie = await caches.match(k) || (nav ? await caches.match(cle(PAGE)) : null);
    if(!copie) return reseau;
    const repli = reseau.then(r=>r.ok ? r : copie, ()=>copie);
    return Promise.race([repli, new Promise(ok=>setTimeout(()=>ok(copie), DELAI_MS))]);
  })());
});
