/* Fuzz des générateurs numériques : 200 tirages par famille de NUM_SETS,
   par mkNumericExam et par mkNumericPool. */
import { lancer, ouvrir, suite } from './lib.mjs';
const N = 200;
const b = await lancer();
const { p, E, errs } = await ouvrir(b);
const t = suite('fuzz numérique');

const r = await E(N => {
  const NUM_SETS = (0, eval)('NUM_SETS'), mkE = (0, eval)('mkNumericExam'), mkP = (0, eval)('mkNumericPool');
  const bad = {}, cnt = {};
  const note = (k, m) => { bad[k] = bad[k] || { n: 0, ex: [] }; bad[k].n++; if (bad[k].ex.length < 3) bad[k].ex.push(m); };
  const strip = h => String(h).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const verif = (k, it) => {
    cnt[k] = (cnt[k] || 0) + 1;
    if (!it || !Array.isArray(it.opts)) return note(k, 'item sans opts');
    const o = it.opts.map(String);
    if (o.length !== 5) note(k, 'opts ' + o.length + ' : ' + o.join(' | '));
    if (new Set(o.map(x => strip(x).toLowerCase())).size !== o.length) note(k, 'doublon : ' + o.join(' | '));
    if (!Number.isInteger(it.c) || it.c < 0 || it.c >= o.length) note(k, 'c invalide : ' + it.c);
    const txt = [it.q, o.join(' '), it.ex].join(' ');
    if (/NaN|undefined|Infinity|\[object/.test(txt)) note(k, 'valeur parasite : ' + strip(txt).slice(0, 160));
    if (typeof it.ex !== 'string' || strip(it.ex).length < 10) note(k, 'explication vide ou trop courte');
  };
  NUM_SETS.forEach((f, fi) => {
    const k = 'NUM_SETS[' + fi + ']';
    for (let i = 0; i < N; i++) {
      let set;
      try { set = f(); } catch (e) { note(k, 'exception ' + e.message); continue; }
      /* mêmes champs que mkNumericExam utilise pour fabriquer une question */
      const qs = (set.qs || []).filter(Boolean);
      if (qs.length < 3) note(k, 'moins de 3 questions : ' + qs.length);
      if (/NaN|undefined|Infinity|\[object/.test(String(set.html))) note(k, 'tableau/graphique parasite');
      qs.forEach(q => { try { verif(k, (0, eval)('mkNum')(q.q, q.c, q.d, q.ex, q.u, set.html, q.o)); } catch (e) { note(k, 'mkNum : ' + e.message); } });
    }
  });
  for (let i = 0; i < N; i++) {
    try { mkE(10).forEach(it => verif('mkNumericExam', it)); } catch (e) { note('mkNumericExam', 'exception ' + e.message); }
    try { mkP().forEach(it => verif('mkNumericPool', it)); } catch (e) { note('mkNumericPool', 'exception ' + e.message); }
  }
  return { bad, cnt, nFam: NUM_SETS.length };
}, N);

t.ok('NUM_SETS contient des familles', r.nFam >= 20, r.nFam);
const cles = ['mkNumericExam', 'mkNumericPool', ...Array.from({ length: r.nFam }, (_, i) => 'NUM_SETS[' + i + ']')];
for (const k of cles) {
  const m = r.bad[k];
  t.ok(k + ' : ' + (r.cnt[k] || 0) + ' questions conformes', r.cnt[k] > 0 && !m, m && m.n + ' défaut(s) : ' + m.ex.join('  ||  '));
}
t.ok('aucune erreur JS', !errs.length, errs.join(' | '));
await t.finir(b);
