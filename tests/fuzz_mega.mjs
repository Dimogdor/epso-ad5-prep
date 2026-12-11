/* Fuzz de la méga-révision : 400 tirages par variante de chaque compétence de MEGA. */
import { lancer, ouvrir, suite } from './lib.mjs';
const b = await lancer();
const { E, errs } = await ouvrir(b);
const t = suite('fuzz méga-révision');
const r = await E(() => {
  const M = (0,eval)('MEGA'), IMP = (0,eval)('IMPOSSIBLE_OPT'), NONE = (0,eval)('NONE_OPT');
  const bad = {}, note = (k,m)=>{ bad[k]=bad[k]||{n:0,ex:[]}; bad[k].n++; if(bad[k].ex.length<2) bad[k].ex.push(m); };
  const val = o => { const m = String(o).replace(/[  ]/g,' ').match(/^[−-]?\s?[\d ]+(,\d+)?/); return m ? parseFloat(m[0].replace(/[ \s]/g,'').replace('−','-').replace(',','.')) : null; };
  const strip = h => String(h).replace(/<[^>]+>/g,' ').replace(/[  ]/g,' ');
  let total = 0; const stats = {};
  M.forEach(B => B.v.forEach((g, vi) => {
    const k = B.id+'.'+(vi+1); stats[k] = {imp:0, none:0};
    for(let t=0; t<400; t++){
      let it; try{ it = g(); }catch(e){ note(k,'throw '+e.message); continue; }
      total++;
      const o = it.opts.map(String);
      if(o.length!==5) note(k,'n opts '+o.length+' : '+o.join(' | '));
      if(new Set(o.map(x=>x.trim().toLowerCase())).size!==o.length) note(k,'doublon : '+o.join(' | '));
      if(!(it.c>=0 && it.c<o.length)) note(k,'c invalide');
      if(/NaN|undefined|Infinity|null|\[object/.test(it.q+o.join('')+it.ex)) note(k,'NaN : '+o.join(' | ')+' :: '+strip(it.ex).slice(0,80));
      if(!it.ex || it.ex.length<30) note(k,'explication courte');
      const bonne = o[it.c];
      if(bonne===IMP) stats[k].imp++;
      if(bonne===NONE) stats[k].none++;
      const vc = val(bonne);
      if(vc!==null && bonne!==NONE){
        o.forEach((x,i)=>{ const v = val(x); if(i!==it.c && v!==null && vc>0 && v<0 && !/vari|bais/i.test(it.q)) note(k,'négatif : '+o.join(' | ')); });
        const nb = bonne.replace(/\s?(%|k€|€|CHF|GWh|m\/s|km\/h|min|jours|ans|Mt|dossiers|projets|personnes|habitants|demandes|hab\.\/km²|points)$/,'').trim();
        if(!strip(it.ex).includes(nb) && !strip(it.ex).includes(nb.replace(/,0+$/,''))) note(k,'réponse absente de l\'explication : '+bonne+' :: '+strip(it.ex).slice(0,110));
      }
    }
  }));
  return {bad, total, stats, n: M.length, variantes: M.reduce((s,B)=>s+B.v.length,0)};
});
t.ok('MEGA : 15 compétences', r.n === 15, r.n);
t.ok('MEGA : des variantes et des questions tirées', r.variantes >= 15 && r.total >= 400 * r.variantes, r.variantes + ' variantes / ' + r.total + ' questions');
for (const [k, v] of Object.entries(r.stats)) {
  const m = r.bad[k];
  t.ok('variante ' + k + ' : 400 questions conformes', !m, m && m.n + ' défaut(s) : ' + m.ex.join('  ||  ').slice(0, 500));
}
t.ok('aucune erreur JS', !errs.length, errs.join(' | '));
console.log(r.n + ' compétences, ' + r.variantes + ' variantes, ' + r.total + ' questions tirées');
await t.finir(b);
