/* Hors connexion : Service Worker, cache, rechargement et usage de l'app sans réseau.
   Démarre lui-même un serveur HTTP local (python3 -m http.server) sur un port libre,
   à la racine du dépôt, et l'arrête à la fin, même en cas d'échec. */
import { lancer, ouvrir, suite, RACINE } from './lib.mjs';
import { spawn } from 'child_process';
import net from 'net';

const portLibre = () => new Promise((res, rej) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => res(port)); }); s.on('error', rej); });
const port = await portLibre();
const srv = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: RACINE, stdio: 'ignore' });
const arreter = () => { try { srv.kill('SIGKILL'); } catch (e) {} };
process.on('exit', arreter);
const BASE = 'http://127.0.0.1:' + port + '/';
let b;
try {
  const prete = async () => { for (let i = 0; i < 100; i++) { try { const r = await fetch(BASE); if (r.ok) return; } catch (e) {} await new Promise(r => setTimeout(r, 100)); } throw new Error('serveur HTTP non démarré'); };
  await prete();
  b = await lancer();
  const t = suite('hors connexion');
  const ok = t.ok;
  const { ctx, p, errs, E, W } = await ouvrir(b, { device: 'Pixel 7', aller: false });
  await main(t, ok, ctx, p, errs, E, W);
  await t.finir(b);
} catch (e) {
  console.log('✗ erreur du script : ' + e.message);
  process.exitCode = 1;
  try { if (b) await b.close(); } catch (e2) {}
} finally { arreter(); }

async function main(t, ok, ctx, p, errs, E, W) {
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
await E(()=>goTo('dashboard')); await W(200); await E(()=>{ const b=document.getElementById('examP1'), d=b.closest('details'); if(d) d.open=true; b.click(); }); await W(150); await E(()=>document.getElementById('taoGo').click()); await W(150);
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
}
