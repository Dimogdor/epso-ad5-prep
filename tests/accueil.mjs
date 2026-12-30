/* Accueil selon la date : carte « En attente » après la partie 1, ordre des cartes,
   examen blanc de la partie 1 replié en archive, aucun débordement à 360 px. */
import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
import { fileURLToPath, pathToFileURL } from 'url';
import path from 'path';

const APP = pathToFileURL(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'epso_ad5_prep.html')).href;
const res = []; const ok = (n, c, x) => res.push([!!c, n, x]);
const b = await chromium.launch();

async function ouvrir(jour, largeur){
  const ctx = await b.newContext({ viewport: { width: largeur, height: 800 } });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.clock.setFixedTime(new Date(jour + 'T10:00:00'));
  await p.goto(APP);
  await p.waitForFunction(() => document.querySelectorAll('#app .card').length > 2);
  return { ctx, p, errs, E: (f, a) => p.evaluate(f, a) };
}

// 3 décembre 2026 : la partie 1 est passée, les résultats ne sont pas publiés
{
  const { ctx, p, errs, E } = await ouvrir('2026-12-03', 360);
  const r = await E(() => {
    const cartes = [...document.querySelectorAll('#app > .card')];
    const idx = sel => cartes.findIndex(c => c.matches(sel) || c.querySelector(sel));
    const attente = cartes.find(c => /En attente · partie 1 terminée il y a 20 jours/.test(c.textContent));
    return {
      attente: !!attente, titre: attente ? attente.querySelector('h2').textContent : '',
      lien: !!(attente && attente.querySelector('[data-goto="concours"]')),
      bilan: /75 274 candidats/.test(cartes[0].textContent),
      iAttente: cartes.indexOf(attente), iCarnet: idx('.carnet-carte'), iP2: idx('.p2x-carte'), iP1: idx('#examP1'),
      replie: !!document.getElementById('examP1').closest('details:not([open])'),
      deb: document.documentElement.scrollWidth - innerWidth,
    };
  });
  ok('03/12 : carte « En attente » sur les résultats de la partie 1', r.attente && /Résultats de la partie 1/.test(r.titre), JSON.stringify(r));
  ok('03/12 : lien vers le calendrier et le plan', r.lien);
  ok('03/12 : participation rappelée dans l\'en-tête', r.bilan);
  ok('03/12 : ordre attente, quiz du jour, examen partie 2, puis archive partie 1', r.iAttente >= 0 && r.iAttente < r.iCarnet && r.iCarnet < r.iP2 && r.iP2 < r.iP1, JSON.stringify(r));
  ok('03/12 : examen blanc partie 1 replié', r.replie);
  ok('03/12 : 360 px sans débordement', r.deb <= 0, r.deb);
  await E(() => { const b = document.getElementById('examP1'); b.closest('details').open = true; b.click(); });
  await p.waitForFunction(() => !!document.getElementById('taoGo'));
  ok('03/12 : l\'examen de la partie 1 se lance depuis l\'archive', await E(() => /partie 1 sur 3/.test(document.querySelector('.tao-instr .eyebrow').textContent)));
  ok('03/12 : aucune erreur JS', !errs.length, errs.join(' | '));
  await ctx.close();
}
// 10 novembre 2026 : la semaine de test est en cours
{
  const { ctx, p, errs, E } = await ouvrir('2026-11-10', 390);
  const r = await E(() => ({
    etape: /Prochaine étape · en cours/.test(document.getElementById('app').textContent),
    attente: /En attente · partie 1/.test(document.getElementById('app').textContent),
    p1visible: !document.getElementById('examP1').closest('details'),
  }));
  ok('10/11 : prochaine étape « en cours », pas de carte d\'attente', r.etape && !r.attente, JSON.stringify(r));
  ok('10/11 : examen blanc partie 1 à sa place habituelle', r.p1visible);
  ok('10/11 : aucune erreur JS', !errs.length, errs.join(' | '));
  await ctx.close();
}
// Onglet Concours : calendrier à jour
{
  const { ctx, p, errs, E } = await ouvrir('2026-12-03', 390);
  await E(() => goTo('concours'));
  await p.waitForFunction(() => !!document.querySelector('.timeline-item'));
  const r = await E(() => {
    const t = [...document.querySelectorAll('.timeline-item')].map(x => ({ c: x.className, t: x.textContent }));
    const i = t.findIndex(x => /Re-tests/.test(x.t));
    return { n: t.length, retest: i >= 0 && /premier trimestre 2027/.test(t[i].t), suivante: i >= 0 && /next/.test(t[i].c),
      p1fait: t.some(x => /Partie 1 à distance/.test(x.t) && /done/.test(x.c)), printemps: t.some(x => /printemps 2027/.test(x.t)),
      plan: /Janvier-février 2027/.test(document.getElementById('app').textContent) };
  });
  ok('Concours : re-tests du premier trimestre 2027, étape suivante', r.retest && r.suivante, JSON.stringify(r));
  ok('Concours : partie 1 marquée passée, partie 2 au printemps 2027', r.p1fait && r.printemps);
  ok('Concours : plan de la partie 2 pour les mois à venir', r.plan);
  ok('Concours : aucune erreur JS', !errs.length, errs.join(' | '));
  await ctx.close();
}
await b.close();
let n = 0; res.forEach(([o, t, x]) => { if (o) n++; console.log((o ? '✓ ' : '✗ ') + t + (x !== undefined && !o ? '  → ' + x : '')); });
console.log(n + ' / ' + res.length);
process.exit(n === res.length ? 0 : 1);
