/* Interface de la méga-révision (onglet Num + Abstrait) : express, bilan, reprise des points faibles, version complète. */
import { lancer, ouvrir, suite, dossierSortie } from './lib.mjs';
const OUT = dossierSortie('mega');
const b = await lancer();
const t = suite('méga-révision (interface)');
const ok = t.ok;
for (const [nom, vp, sombre] of [['mobile', {width:390, height:844}, false], ['bureau', {width:1280, height:900}, false], ['mobile-sombre', {width:360, height:740}, true]]) {
  const { ctx, p, errs, E } = await ouvrir(b, { viewport: vp, colorScheme: sombre ? 'dark' : 'light' });
  await E(()=>goTo('numabs')); await p.waitForTimeout(200);
  ok(nom+' : carte de méga-révision en tête de l\'onglet', await E(()=>{ const c=document.querySelector('#app .card'); return c.classList.contains('mega-carte') && c.querySelectorAll('.mega-chip').length===15; }));
  await p.screenshot({path:`${OUT}/${nom}_carte.png`});
  // Express : 15 questions, une par compétence, sans écran d'introduction
  await p.click('#megaExpress'); await p.waitForTimeout(150);
  ok(nom+' : express commence directement par une question avec rappel repliable', await E(()=>!!document.querySelector('.qcm-opt') && !!document.querySelector('details.mth') && /1 \/ 15/.test(document.querySelector('.q-count').textContent)));
  await p.screenshot({path:`${OUT}/${nom}_question.png`, fullPage:true});
  for (let q=0; q<15; q++) {
    // une réponse juste sur deux, pour obtenir des compétences à revoir
    await E(q=>{ const btns=[...document.querySelectorAll('.qcm-opt')]; const view=btns.length; btns[q%2===0 ? 0 : 1].click(); }, q);
    await p.waitForTimeout(30);
    if (q===0) ok(nom+' : correction affichée avec explication', await E(()=>/Correct|Incorrect/.test(document.getElementById('fb').innerText) && document.getElementById('fb').innerText.length>60));
    await p.click('#nextBtn'); await p.waitForTimeout(30);
  }
  const bil = await E(()=>({rows:document.querySelectorAll('.mega-bilan tr').length-1, n:document.querySelector('.session-end .n')?.textContent, re:!!document.getElementById('megaRe')}));
  ok(nom+' : bilan par compétence (15 lignes)', bil.rows===15 && /\/15$/.test(bil.n), JSON.stringify(bil));
  await p.screenshot({path:`${OUT}/${nom}_bilan.png`, fullPage:true});
  const st = await E(()=>JSON.parse(localStorage.getItem('epso-mega')||'null'));
  ok(nom+' : résultat mémorisé', st && st.n===15 && Array.isArray(st.faibles));
  // Refaire les compétences à revoir : intro puis 3 questions
  if (bil.re) {
    await p.click('#megaRe'); await p.waitForTimeout(100);
    ok(nom+' : reprise des compétences faibles avec fiche de rappel', await E(()=>!!document.getElementById('megaGo') && !!document.querySelector('.mega-rappel li')));
    await p.screenshot({path:`${OUT}/${nom}_intro.png`, fullPage:true});
    await p.click('#megaGo'); await p.waitForTimeout(60);
    ok(nom+' : trois questions par compétence', await E(()=>/question 1 sur 3/.test(document.querySelector('#app .eyebrow').textContent)));
    await p.click('.tao-tools [data-t="calc"]'); await p.waitForTimeout(60);
    ok(nom+' : calculatrice disponible', await E(()=>!!document.getElementById('taoCalc')));
    await E(()=>document.getElementById('megaQuit').click()); await p.waitForTimeout(150);
    ok(nom+' : quitter ramène à l\'onglet et ferme les outils', await E(()=>!!document.getElementById('megaFull') && !document.querySelector('.tao-win') && /Dernier passage/.test(document.querySelector('.mega-carte').innerText)));
  }
  // Complète : la première compétence montre son intro, puis la 4e question montre l'intro suivante
  await p.click('#megaFull'); await p.waitForTimeout(80);
  ok(nom+' : version complète (45 questions) avec intro', await E(()=>!!document.getElementById('megaGo') && /0 \/ 45/.test(document.querySelector('.q-count').textContent)));
  await p.click('#megaGo'); await p.waitForTimeout(40);
  for (let q=0; q<3; q++) { await E(()=>document.querySelector('.qcm-opt').click()); await p.waitForTimeout(20); await p.click('#nextBtn'); await p.waitForTimeout(30); }
  ok(nom+' : changement de compétence → nouvelle fiche', await E(()=>!!document.getElementById('megaGo') && /compétence 2 sur 15/.test(document.querySelector('#app .eyebrow').textContent)));
  const deb = await E(()=>document.documentElement.scrollWidth - innerWidth);
  ok(nom+' : aucun débordement', deb<=0, deb);
  ok(nom+' : aucune erreur JS', !errs.length, errs.join(' | '));
  await ctx.close();
}
await t.finir(b);
