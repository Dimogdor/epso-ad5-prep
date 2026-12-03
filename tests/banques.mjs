/* Cohérence des banques de questions écrites : verbal, quiz UE et numériques (FR/EN),
   tâches EUFTE (FR/EN), acronymes. */
import { lancer, ouvrir, suite } from './lib.mjs';
const b = await lancer();
const { E, errs } = await ouvrir(b);
const t = suite('banques');

const r = await E(() => {
  const g = n => (0, eval)(n);
  const strip = h => String(h).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
  const out = {};
  const liste = (cle, f) => { const m = []; f(x => m.push(x)); out[cle] = m; };

  /* Verbal : 4 options distinctes, c valide, why de longueur 4 */
  const V = g('VERBAL_ALL');
  liste('verbal', add => V.forEach((it, i) => {
    const o = it.opts || [];
    if (o.length !== 4) add(i + ' : ' + o.length + ' options');
    if (new Set(o.map(strip)).size !== o.length) add(i + ' : options en doublon');
    if (!(Number.isInteger(it.c) && it.c >= 0 && it.c < o.length)) add(i + ' : c invalide ' + it.c);
    if (!Array.isArray(it.why) || it.why.length !== 4) add(i + ' : why de longueur ' + (it.why && it.why.length));
    if (!it.passage || !String(it.passage).trim()) add(i + ' : passage vide');
  }));
  out.nVerbal = V.length;

  /* Quiz : mêmes longueurs, 4 options distinctes, traduction [q, opts, ex] */
  const quiz = (FR, EN, nom) => liste(nom, add => {
    if (FR.length !== EN.length) add('longueurs différentes : ' + FR.length + ' / ' + EN.length);
    const qs = new Set();
    FR.forEach((it, i) => {
      const o = it.opts || [];
      if (o.length !== 4) add(i + ' : ' + o.length + ' options');
      if (new Set(o.map(strip)).size !== o.length) add(i + ' : options en doublon');
      if (!(Number.isInteger(it.c) && it.c >= 0 && it.c < o.length)) add(i + ' : c invalide');
      if (!it.q || !it.ex) add(i + ' : q ou ex vide');
      if (qs.has(strip(it.q))) add(i + ' : énoncé en doublon : ' + it.q.slice(0, 60)); qs.add(strip(it.q));
      const e = EN[i];
      if (!Array.isArray(e) || typeof e[0] !== 'string' || !e[0].trim()) add(i + ' : traduction de la question absente');
      else if (!Array.isArray(e[1]) || e[1].length !== 4) add(i + ' : traduction avec ' + (e[1] && e[1].length) + ' options');
      else if (new Set(e[1].map(strip)).size !== 4) add(i + ' : options traduites en doublon');
      if (e && (typeof e[2] !== 'string' || !e[2].trim())) add(i + ' : explication traduite absente');
    });
  });
  quiz(g('EU_QUIZ'), g('EU_QUIZ_EN'), 'eu');
  quiz(g('DIGITAL_QUIZ'), g('DIGITAL_QUIZ_EN'), 'digital');
  out.nEu = g('EU_QUIZ').length; out.nDig = g('DIGITAL_QUIZ').length;

  /* EUFTE : tâches alignées */
  const T = g('EUFTE_TASKS'), TE = g('EUFTE_TASKS_EN');
  liste('eufte', add => {
    if (T.length !== TE.length) add('longueurs différentes : ' + T.length + ' / ' + TE.length);
    T.forEach((x, i) => {
      const e = TE[i] || {};
      Object.keys(x).forEach(k => { if (!(k in e) && ['title', 'source', 'brief'].includes(k)) add(i + ' : champ ' + k + ' non traduit'); });
      ['title', 'source', 'brief'].forEach(k => { if (!x[k] || !String(x[k]).trim()) add(i + ' : ' + k + ' FR vide'); if (!e[k] || !String(e[k]).trim()) add(i + ' : ' + k + ' EN vide'); });
      if (Array.isArray(x.docs) !== Array.isArray(e.docs) || (x.docs && e.docs && x.docs.length !== e.docs.length)) add(i + ' : docs non alignés');
    });
  });
  out.nTasks = [T.length, TE.length];

  /* Acronymes */
  const A = g('ACRONYMS');
  liste('acronyms', add => {
    const vus = {};
    A.forEach((x, i) => {
      const k = String(x.a).trim().toLowerCase();
      if (vus[k] !== undefined) add('doublon : ' + x.a + ' (' + vus[k] + ' et ' + i + ')'); vus[k] = i;
      if (!x.f || !x.d) add(i + ' : ' + x.a + ' sans définition');
    });
  });
  out.nAcr = A.length;
  return out;
});

const sans = (nom, cle, n) => { const m = r[cle]; t.ok(nom + ' : ' + n + ' entrées conformes', m.length === 0, m.length + ' défaut(s) : ' + m.slice(0, 5).join('  ||  ')); };
t.ok('VERBAL_ALL non vide', r.nVerbal > 100, r.nVerbal);
sans('VERBAL_ALL', 'verbal', r.nVerbal);
sans('EU_QUIZ / EU_QUIZ_EN', 'eu', r.nEu);
sans('DIGITAL_QUIZ / DIGITAL_QUIZ_EN', 'digital', r.nDig);
t.ok('EUFTE_TASKS / EUFTE_TASKS_EN : ' + r.nTasks[0] + ' tâches alignées', r.eufte.length === 0 && r.nTasks[0] === r.nTasks[1] && r.nTasks[0] > 0, r.eufte.join(' || '));
sans('ACRONYMS (sans doublon)', 'acronyms', r.nAcr);
t.ok('aucune erreur JS', !errs.length, errs.join(' | '));
await t.finir(b);
