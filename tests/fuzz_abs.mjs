/* Fuzz des générateurs abstraits : AX_FAMILLES, mkAbsExam, mkAbsSeries. */
import { lancer, ouvrir, suite } from './lib.mjs';
const N = 150;
const b = await lancer();
const { E, errs } = await ouvrir(b);
const t = suite('fuzz abstrait');

const r = await E(N => {
  const g = n => (0, eval)(n);
  const AX = g('AX_FAMILLES'), genEx = g('genAbstractExam'), mkEx = g('mkAbsExam'), mkSe = g('mkAbsSeries'), shapeSVG = g('shapeSVG');
  const bad = {}, cnt = {};
  const note = (k, m) => { bad[k] = bad[k] || { n: 0, ex: [] }; bad[k].n++; if (bad[k].ex.length < 3) bad[k].ex.push(m); };
  const strip = h => String(h).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  /* rendu d'une option : objet → shapeSVG ; chaîne → SVG déjà dessiné.
     Les identifiants de motifs (pattern id) sont normalisés pour ne comparer que le dessin. */
  const rendu = o => {
    const s = typeof o === 'string' ? o : shapeSVG(o);
    const ids = []; s.replace(/id="([^"]+)"/g, (_, i) => ids.push(i));
    let r = s; ids.forEach((id, j) => { r = r.split(id).join('#' + j); });
    return r;
  };
  const verif = (k, it) => {
    cnt[k] = (cnt[k] || 0) + 1;
    if (!it || !Array.isArray(it.opts)) return note(k, 'item sans opts');
    if (it.opts.length !== 5) note(k, 'opts ' + it.opts.length);
    if (!Number.isInteger(it.c) || it.c < 0 || it.c >= it.opts.length) note(k, 'c invalide : ' + it.c);
    let rs; try { rs = it.opts.map(rendu); } catch (e) { return note(k, 'rendu : ' + e.message); }
    if (new Set(rs).size !== rs.length) note(k, 'deux options au rendu identique (' + (it.title || '') + ')');
    if (rs.some(s => /NaN|undefined|Infinity|\[object/.test(s))) note(k, 'rendu parasite');
    if (typeof it.ex !== 'string' || strip(it.ex).length < 10) note(k, 'explication vide');
  };
  AX.forEach((fam, i) => {
    const k = 'AX_FAMILLES[' + i + ']';
    for (let j = 0; j < N; j++) {
      try { verif(k, genEx(fam)); } catch (e) { note(k, 'exception ' + e.message); }
    }
  });
  for (let j = 0; j < N; j++) {
    try { mkEx(10).forEach(it => verif('mkAbsExam', it)); } catch (e) { note('mkAbsExam', 'exception ' + e.message); }
    try { mkSe(10).forEach(it => verif('mkAbsSeries', it)); } catch (e) { note('mkAbsSeries', 'exception ' + e.message); }
  }
  return { bad, cnt, nFam: AX.length };
}, N);

t.ok('AX_FAMILLES contient des familles', r.nFam >= 15, r.nFam);
const cles = ['mkAbsExam', 'mkAbsSeries', ...Array.from({ length: r.nFam }, (_, i) => 'AX_FAMILLES[' + i + ']')];
for (const k of cles) {
  const m = r.bad[k];
  t.ok(k + ' : ' + (r.cnt[k] || 0) + ' items conformes', r.cnt[k] > 0 && !m, m && m.n + ' défaut(s) : ' + m.ex.join('  ||  '));
}
t.ok('aucune erreur JS', !errs.length, errs.join(' | '));
await t.finir(b);
