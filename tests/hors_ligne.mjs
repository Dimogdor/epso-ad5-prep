import { chromium, devices } from '/opt/node22/lib/node_modules/playwright/index.mjs';
const BASE = process.argv[2] || 'http://localhost:8765/';
const b = await chromium.launch();
const res = []; const ok = (n, c, x) => res.push([!!c, n, x]);
const ctx = await b.newContext({...devices['Pixel 7']});
const p = await ctx.newPage(); const errs = [];
p.on('pageerror', e=>errs.push(e.message)); p.on('console', m=>{ if(m.type()==='error') errs.push(m.text()); });
const E = (f, a) => p.evaluate(f, a);
const W = ms => p.waitForTimeout(ms);

// Première visite par l'adresse racine, comme depuis le lien GitHub Pages
await p.goto(BASE); await W(1500);
ok('la racine redirige vers l\'application', /epso_ad5_prep\.html$/.test(p.url()), p.url());
await E(()=>navigator.serviceWorker.ready); await W(1500);
ok('Service Worker actif et page contrôlée', await E(()=>!!navigator.serviceWorker.controller) || (await p.reload(), await W(800), await E(()=>!!navigator.serviceWorker.controller)));
ok('copie hors connexion enregistrée', await E(()=>horsLigneEtat())==='prete', await E(()=>horsLigneEtat()));
ok('message « fonctionne aussi sans connexion » à la première visite', await E(()=>/sans connexion/.test((document.getElementById('toast')||{}).textContent||'')) || await E(()=>localStorage.getItem('epso-hors-ligne')==='1'));
const cles = await E(async()=>{ const c = await caches.open((await caches.keys())[0]); return (await c.keys()).map(r=>new URL(r.url).pathname); });
ok('cache : racine, index et application', ['/', '/index.html', '/epso_ad5_prep.html'].every(k=>cles.some(c=>c.endsWith(k))), cles.join(', '));
await E(()=>goTo('params')); await W(400);
ok('Paramètres : « prête hors connexion »', await E(()=>/prête hors connexion/.test(document.getElementById('offEtat').textContent)), await E(()=>document.getElementById('offEtat').textContent));
// Démarrer une session en ligne, puis couper le réseau
await E(()=>goTo('numabs')); await W(200);
await p.click('#startNum'); await W(200);
const q1 = await E(()=>document.querySelector('.qcm-question').innerText);
await ctx.setOffline(true); await W(200);
ok('passage hors connexion signalé', await E(()=>/Hors connexion/.test(document.getElementById('toast').textContent)));
await p.reload(); await W(1200);
ok('hors connexion : le rafraîchissement recharge l\'app depuis l\'appareil', await E(()=>typeof goTo==='function' && !!document.getElementById('tabNav').children.length));
ok('hors connexion : la session reprend à la même question', await E(()=>document.querySelector('.qcm-question').innerText)===q1);
// Hors connexion : tout l'app fonctionne (examen blanc, figures, cours)
await E(()=>document.getElementById('exitBtn').click()); await W(150);
await E(()=>goTo('dashboard')); await W(200); await p.click('#examP1'); await W(150); await E(()=>document.getElementById('taoGo').click()); await W(150);
ok('hors connexion : examen blanc partie 1 lancé', await E(()=>!!document.getElementById('taoTmr') && !!document.getElementById('taoPassage')));
await E(()=>{ const bs=[...document.querySelectorAll('.tao-tools [data-t="calc"]')]; bs[0].click(); }); await W(100);
ok('hors connexion : calculatrice TAO', await E(()=>!!document.getElementById('taoCalc')));
await E(()=>document.getElementById('taoQuit').click()); await W(50);
await E(()=>{ const bs=document.querySelectorAll('.tao-dlg [data-b]'); bs[bs.length-1].click(); }); await W(150);
await E(()=>goTo('numabs')); await W(200); await p.click('#startAbsExam'); await W(150);
ok('hors connexion : figures abstraites dessinées', await E(()=>document.querySelectorAll('.abs-opt svg').length>=5));
await E(()=>document.getElementById('exitBtn').click()); await W(150);
await E(()=>goTo('cours')); await W(400);
ok('hors connexion : le cours s\'affiche', await E(()=>document.getElementById('app').textContent.length>100000 && CURRENT==='cours'));
// Nouvel onglet hors connexion, par l'adresse racine
const p2 = await ctx.newPage(); await p2.goto(BASE).catch(()=>{}); await p2.waitForTimeout(1500);
ok('hors connexion : un nouvel onglet ouvert sur la racine affiche l\'app', await p2.evaluate(()=>typeof goTo==='function' && document.title.includes('EPSO')).catch(()=>false), p2.url());
await p2.close();
await ctx.setOffline(false);
ok('aucune erreur JS', !errs.length, errs.join(' | '));
let n=0; res.forEach(([o,t,x])=>{ if(o) n++; console.log((o?'✓ ':'✗ ')+t+(x!==undefined&&!o?'  → '+x:'')); }); console.log(n+' / '+res.length);
await b.close();
