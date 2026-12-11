/* Reprise après rafraîchissement : sessions, examen blanc TAO, bandeau « Reprendre », geste retour.
   L'app est servie en HTTP par un serveur local, comme sur GitHub Pages : en file://, Chromium
   perd parfois au rechargement une écriture récente du localStorage (environ un passage sur
   trois dans ce scénario), ce qui ne se produit pas en http(s). Une URL passée en argument
   remplace le serveur local. */
import { lancer, ouvrir, suite, dossierSortie, RACINE } from './lib.mjs';
import { spawn } from 'child_process';
import net from 'net';
const OUT = dossierSortie('reprise');
const portLibre = () => new Promise((res, rej) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => res(port)); }); s.on('error', rej); });
let srv = null, URL = process.argv[2];
if (!URL) {
  const port = await portLibre();
  srv = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: RACINE, stdio: 'ignore' });
  srv.unref();  // le serveur ne doit pas retenir Node à la fin du test
  URL = 'http://127.0.0.1:' + port + '/epso_ad5_prep.html';
  for (let i = 0; i < 50; i++) { try { const r = await fetch(URL, { method: 'HEAD' }); if (r.ok) break; } catch (e) {} await new Promise(r => setTimeout(r, 100)); }
}
const arreterServeur = () => { try { if (srv) srv.kill('SIGKILL'); } catch (e) {} };
process.on('exit', arreterServeur);
const b = await lancer();
const t = suite('reprise');
const ok = t.ok;
const { ctx, p, errs, E, W } = await ouvrir(b, { device: 'Pixel 7', aller: false });
const recharger = async () => { await p.reload(); await p.waitForFunction(()=>typeof goTo==='function' && document.getElementById('tabNav').children.length>0, null, {timeout:10000}); await W(500); };
const etatQ = () => E(()=>({
  q: (document.querySelector('.qcm-question, .passage-box')||{}).innerText,
  opts: [...document.querySelectorAll('#opts .qcm-opt, #absOpts .abs-opt')].map(b=>b.innerHTML).join('|'),
  cnt: (document.querySelector('.q-count')||{}).textContent,
  sc: (document.getElementById('sc')||{}).textContent,
  tmr: (document.getElementById('tmr')||{}).textContent,
  fb: (document.getElementById('fb')||{}).innerText || '',
  next: !!document.querySelector('#nextBtn:not(.hidden)'),
  dis: [...document.querySelectorAll('#opts .qcm-opt, #absOpts .abs-opt')].filter(b=>b.disabled).length,
}));
const sec = t => { const [m,s] = String(t).split(':').map(Number); return m*60+s; };
const att = k => E(k=>PROGRESS[k].att, k);

await p.goto(URL); await W(400);
await E(()=>localStorage.clear()); await recharger();

/* 1. Numérique, session niveau examen */
await E(()=>goTo('numabs')); await W(200);
await p.click('#startNum'); await W(150);
await E(()=>document.querySelector('.qcm-opt').click()); await W(50);
await p.click('#nextBtn'); await W(2300);
const avant = await etatQ(), attAvant = await att('numeric');
await recharger();
const apres = await etatQ();
ok('numérique : la session reprend à la même question après rafraîchissement', apres.cnt==='2 / 10' && apres.q===avant.q, apres.cnt);
ok('numérique : mêmes options dans le même ordre', apres.opts===avant.opts);
ok('numérique : score conservé', apres.sc===avant.sc, apres.sc);
ok('numérique : temps restant conservé (à 5 s près)', Math.abs(sec(apres.tmr)-sec(avant.tmr))<=5, avant.tmr+' → '+apres.tmr);
ok('numérique : un message confirme la reprise', await E(()=>document.getElementById('toast').classList.contains('on') && /reprise/.test(document.getElementById('toast').textContent)));
await p.screenshot({path:OUT+'/num_reprise.png'});
// réponse donnée puis rafraîchissement : correction réaffichée, rien recompté
await E(()=>document.querySelectorAll('.qcm-opt')[1].click()); await W(50);
const corrige = await etatQ(), attRep = await att('numeric');
await recharger();
const corrige2 = await etatQ();
ok('numérique : correction réaffichée après rafraîchissement', corrige2.fb===corrige.fb && corrige2.next && corrige2.dis===5, corrige2.fb.slice(0,60));
ok('numérique : la réponse n\'est pas comptée deux fois', await att('numeric')===attRep && attRep===attAvant+1, attAvant+' / '+attRep);
/* 2. Geste retour pendant la session */
await E(()=>history.back()); await W(400);
ok('retour arrière : la session reste à l\'écran', await E(()=>!!document.getElementById('exitBtn') && /2 \/ 10/.test(document.querySelector('.q-count').textContent)));
ok('retour arrière : message explicatif', await E(()=>/Retour ignoré/.test(document.getElementById('toast').textContent)));
await p.screenshot({path:OUT+'/retour.png'});
await E(()=>history.back()); await W(300);
ok('retour arrière répété : toujours dans la session', await E(()=>!!document.getElementById('exitBtn')));
/* 3. Changer d'onglet suspend la session */
await E(()=>document.querySelector('.tab-btn[data-m="cours"]').click()); await W(300);
ok('changement d\'onglet : bandeau « Reprendre »', await E(()=>!!document.getElementById('repGo') && /Session interrompue/.test(document.getElementById('repriseBar').innerText)));
await p.screenshot({path:OUT+'/bandeau.png'});
ok('bandeau : pas de débordement horizontal', await E(()=>document.documentElement.scrollWidth<=innerWidth));
await recharger();
ok('session suspendue : pas de reprise automatique, bandeau affiché', await E(()=>CURRENT==='cours' && !!document.getElementById('repGo') && !document.getElementById('exitBtn')));
await p.click('#repGo'); await W(200);
const rep3 = await etatQ();
ok('« Reprendre » rouvre la session à la même question', rep3.cnt==='2 / 10' && rep3.q===avant.q && rep3.next, rep3.cnt);
ok('pendant la session, le bandeau disparaît', await E(()=>!document.getElementById('repriseBar')));
await p.click('#nextBtn'); await W(100);
ok('la session reprise continue normalement', (await etatQ()).cnt==='3 / 10');
await E(()=>document.getElementById('exitBtn').click()); await W(200);
ok('« Quitter » efface la session enregistrée', await E(()=>!localStorage.getItem('epso-reprise') && !document.getElementById('repriseBar') && CURRENT==='numabs'));
/* 4. Abandonner depuis le bandeau */
await p.click('#startNumWarm'); await W(100);
await E(()=>goTo('dashboard')); await W(200);
await p.click('#repStop'); await W(100);
ok('« Abandonner » efface la session et le bandeau', await E(()=>!localStorage.getItem('epso-reprise') && !document.getElementById('repriseBar')));
/* 5. Verbal */
await E(()=>goTo('verbal')); await W(150);
await p.click('#startVerbal'); await W(100);
await E(()=>document.querySelector('.qcm-opt').click()); await W(50); await p.click('#nextBtn'); await W(100);
await E(()=>document.querySelector('.qcm-opt').click()); await W(50);
const v1 = await etatQ(), attV = await att('verbal');
await recharger();
const v2 = await etatQ();
ok('verbal : même texte, mêmes affirmations, correction réaffichée', v2.q===v1.q && v2.opts===v1.opts && v2.fb===v1.fb && /2 \/ /.test((await E(()=>document.querySelector('#app .eyebrow').textContent))));
ok('verbal : rien recompté', await att('verbal')===attV);
await p.click('#nextBtn'); await W(60);
ok('verbal : on enchaîne sur le texte 3', /Texte 3/.test(await E(()=>document.querySelector('#app .eyebrow').textContent)));
/* 6. Abstrait */
await E(()=>goTo('numabs')); await W(150);
await p.click('#startAbsExam'); await W(150);
await E(()=>document.querySelector('.abs-opt').click()); await W(50); await p.click('#nextBtn'); await W(80);
const a1 = await E(()=>({s:document.querySelector('.abs-sequence').innerHTML, o:document.getElementById('absOpts').innerHTML, e:document.querySelector('#app .eyebrow').textContent}));
await recharger();
const a2 = await E(()=>({s:document.querySelector('.abs-sequence').innerHTML, o:document.getElementById('absOpts').innerHTML.replace(/ disabled=""/g,''), e:document.querySelector('#app .eyebrow').textContent}));
ok('abstrait : mêmes figures et mêmes propositions après rafraîchissement', a1.s===a2.s && a1.o===a2.o && a1.e===a2.e, a2.e);
await E(()=>document.querySelectorAll('.abs-opt')[2].click()); await W(50);
const a3 = await E(()=>document.getElementById('fb').innerHTML);
await recharger();
ok('abstrait : correction détaillée identique après rafraîchissement', await E(()=>document.getElementById('fb').innerHTML)===a3);
await E(()=>document.getElementById('exitBtn').click()); await W(100);
/* 7. Méga-révision */
await p.click('#megaFull'); await W(100);
await recharger();
ok('méga : l\'écran de rappel est restauré', await E(()=>!!document.getElementById('megaGo') && /compétence 1 sur 15/.test(document.querySelector('#app .eyebrow').textContent)));
await p.click('#megaGo'); await W(60);
for(let k=0;k<2;k++){ await E(()=>document.querySelector('.qcm-opt').click()); await W(30); await p.click('#nextBtn'); await W(40); }
await E(()=>document.querySelectorAll('.qcm-opt')[1].click()); await W(30);
const m1 = await etatQ(), attM = await att('numeric');
await recharger();
const m2 = await etatQ();
ok('méga : même question, correction réaffichée', m2.cnt==='3 / 45' && m2.q===m1.q && m2.opts===m1.opts && m2.fb===m1.fb, m2.cnt);
ok('méga : rien recompté', await att('numeric')===attM);
await p.click('#nextBtn'); await W(60);
ok('méga : la compétence suivante commence par sa fiche', await E(()=>!!document.getElementById('megaGo') && /compétence 2 sur 15/.test(document.querySelector('#app .eyebrow').textContent)));
await E(()=>document.getElementById('megaQuit').click()); await W(100);
/* 8. Examen blanc TAO, partie 1 complète */
await E(()=>goTo('dashboard')); await W(150);
await E(()=>{ const b=document.getElementById('examP1'), d=b.closest('details'); if(d) d.open=true; b.click(); });
await p.waitForFunction(()=>!!document.getElementById('taoGo')); await W(600);  // délai humain avant le rechargement
const avantTao = await E(()=>{ let tot=0; const cles=[]; for(let i=0;i<localStorage.length;i++){ const k=localStorage.key(i), v=localStorage.getItem(k)||''; tot+=k.length+v.length; cles.push(k+':'+v.length); }
  return JSON.stringify({reprise:(localStorage.getItem('epso-reprise')||'').length, total:tot, cles}); });
await recharger();
await p.waitForFunction(()=>!!document.getElementById('taoGo'), null, {timeout:10000}).catch(()=>{});
const diagTao = await E(()=>{ let r=null; try{ r=JSON.parse(localStorage.getItem('epso-reprise')||'null'); }catch(e){}
  return JSON.stringify({courant:CURRENT, reprise:r?{type:r.type,phase:r.phase,susp:!!r.suspendue,age:Date.now()-r.t,onglet:r.onglet}:null,
    bandeau:(document.getElementById('repriseBar')||{}).innerText||'', toast:(document.getElementById('toast')||{}).textContent||'', etat:history.state}); });
const taoOk = await E(()=>!!document.getElementById('taoGo') && /partie 1 sur 3/.test(document.querySelector('.tao-instr .eyebrow').textContent));
ok('TAO : page d\'instructions restaurée', taoOk, diagTao);
if(!taoOk) console.log('DIAG', diagTao, 'AVANT', avantTao, 'erreurs:', errs.join(' | '));
await p.click('#taoGo'); await W(80);
await E(()=>document.querySelector('.tao-opt').click()); await W(30);
await E(()=>document.getElementById('taoNext').click()); await W(30);
await E(()=>document.getElementById('taoFlag').click()); await W(30);
await E(()=>document.getElementById('taoNext').click()); await W(30);
await E(()=>{ const b=[...document.querySelectorAll('.tao-tools [data-t="rep"]')][0]; b.click(); }); await W(30);
await E(()=>{ const c=document.getElementById('optElim'); c.checked=true; c.dispatchEvent(new Event('change')); }); await W(30);
await E(()=>document.querySelector('.tao-dlg [data-b]').click()); await W(30);
await E(()=>document.querySelector('.tao-ob[data-e="3"]').click()); await W(30);
await E(()=>document.querySelector('.tao-tools [data-t="zp"]').click()); await W(2200);
const t1 = await E(()=>({id:document.querySelector('.tao-id span').textContent, nav:[...document.querySelectorAll('.tao-nav .tao-n')].slice(0,3).map(b=>b.className).join('|'), tmr:document.getElementById('taoTmr').textContent, el:document.querySelectorAll('.tao-opt.elim').length, p:document.getElementById('taoPassage').innerText}));
await recharger();
const t2 = await E(()=>({id:document.querySelector('.tao-id span').textContent, nav:[...document.querySelectorAll('.tao-nav .tao-n')].slice(0,3).map(b=>b.className).join('|'), tmr:document.getElementById('taoTmr').textContent, el:document.querySelectorAll('.tao-opt.elim').length, p:document.getElementById('taoPassage').innerText, z:document.getElementById('taoQ').style.zoom}));
ok('TAO : même partie et même question après rafraîchissement', t2.id===t1.id && t2.p===t1.p, t2.id);
ok('TAO : réponses, signets et propositions barrées conservés', t2.nav===t1.nav && t2.el===1, t2.nav);
ok('TAO : temps de la partie conservé (à 5 s près)', Math.abs(sec(t2.tmr)-sec(t1.tmr))<=5, t1.tmr+' → '+t2.tmr);
ok('TAO : zoom conservé', t2.z==='1.1', t2.z);
await E(()=>history.back()); await W(300);
ok('TAO : le geste retour ne quitte pas l\'examen', await E(()=>!!document.getElementById('taoTmr')));
// soumettre la partie verbale, puis rafraîchir sur les instructions de la partie 2
await E(()=>document.getElementById('taoSub').click()); await W(30);
await E(()=>{ const bs=document.querySelectorAll('.tao-dlg [data-b]'); bs[bs.length-1].click(); }); await W(80);
const attTv = await att('verbal');
await recharger();
ok('TAO : partie 2 (numérique) après rafraîchissement, sans recompter la partie 1', await E(()=>/partie 2 sur 3/.test(document.querySelector('.tao-instr .eyebrow').textContent)) && await att('verbal')===attTv);
for(let k=0;k<2;k++){
  await E(()=>document.getElementById('taoGo').click()); await W(60);
  await E(()=>document.getElementById('taoSub').click()); await W(30);
  await E(()=>{ const bs=document.querySelectorAll('.tao-dlg [data-b]'); bs[bs.length-1].click(); }); await W(100);
}
const nEx = await E(()=>JSON.parse(localStorage.getItem('epso-examens')||'[]').length);
await E(()=>document.querySelector('details.tao-rev').open = true);
const r1 = await E(()=>document.querySelector('.tao-bilan').innerText);
await recharger();
ok('TAO : la correction est rouverte après rafraîchissement', await E(()=>!!document.querySelector('.tao-res')) && await E(()=>document.querySelector('.tao-bilan').innerText)===r1, r1);
ok('TAO : l\'examen n\'est pas enregistré deux fois dans l\'historique', await E(()=>JSON.parse(localStorage.getItem('epso-examens')||'[]').length)===nEx);
ok('TAO : sur la correction, le retour arrière ramène à l\'onglet', (await E(()=>history.back()), await W(300), await E(()=>!document.querySelector('.tao-res'))));
ok('TAO : bandeau « Revoir la correction »', await E(()=>/Revoir la correction/.test((document.getElementById('repriseBar')||{}).innerText||'')));
await p.click('#repGo'); await W(200);
ok('TAO : « Revoir la correction » rouvre les résultats', await E(()=>!!document.querySelector('.tao-res')));
await E(()=>document.getElementById('taoBack').click()); await W(150);
ok('TAO : « Retour » efface la correction gardée', await E(()=>!localStorage.getItem('epso-reprise') && !document.getElementById('repriseBar')));
/* 9. EUFTE */
await E(()=>goTo('eufte')); await W(400);
await p.click('#newTask'); await W(50);
const sujet = await E(()=>document.getElementById('taskNum').textContent);
await E(()=>{ const c=document.getElementById('chk0'); c.click(); });
await p.click('#startTimer'); await W(2300);
await recharger(); await W(300);
const eu = await E(()=>({onglet:CURRENT, sujet:document.getElementById('taskNum').textContent, chk:document.getElementById('chk0').checked, t:document.getElementById('timerDisp').textContent}));
await W(1200);
const t3 = await E(()=>document.getElementById('timerDisp').textContent);
ok('EUFTE : onglet, sujet et grille conservés après rafraîchissement', eu.onglet==='eufte' && eu.sujet===sujet && eu.chk, JSON.stringify(eu));
ok('EUFTE : le chrono reprend où il en était', sec(eu.t)<40*60 && sec(eu.t)>=40*60-8 && sec(t3)<sec(eu.t), eu.t+' → '+t3);
/* 10. Dernier onglet et position dans la page */
await E(()=>goTo('cours')); await W(400);
await W(800); await E(()=>scrollTo(0, 1800)); await W(150);
const yAvant = await E(()=>scrollY);
await recharger(); await W(400);
ok('dernier onglet rouvert à la même hauteur', await E(y=>CURRENT==='cours' && Math.abs(scrollY-y)<5 && y>1500, yAvant), yAvant+' → '+await E(()=>CURRENT+' '+scrollY));
/* 11. Retour arrière hors session : onglet précédent */
await E(()=>document.querySelector('.tab-btn[data-m="verbal"]').click()); await W(200);
await E(()=>history.back()); await W(300);
ok('hors session, le retour ramène à l\'onglet précédent', await E(()=>CURRENT==='cours'));
/* 12. Fin de session : plus rien d'enregistré */
await E(()=>goTo('euknow')); await W(150);
await p.click('#startQuiz'); await W(100);
ok('quiz UE : enregistré dès le départ', await E(()=>JSON.parse(localStorage.getItem('epso-reprise')).type==='qcm'));
const nq = await E(()=>document.querySelectorAll('.qcm-opt').length && +document.querySelector('.q-count').textContent.split('/')[1]);
for(let k=0;k<nq;k++){ await E(()=>document.querySelector('.qcm-opt').click()); await W(15); await E(()=>document.getElementById('nextBtn').click()); await W(15); }
ok('quiz UE : la fin de session efface l\'enregistrement', await E(()=>!!document.querySelector('.session-end') && !localStorage.getItem('epso-reprise')));
await recharger();
ok('après une session terminée, le rafraîchissement ne relance rien', await E(()=>!document.getElementById('exitBtn') && !document.getElementById('repriseBar')));
/* 13. Taille de l'enregistrement le plus lourd */
await E(()=>goTo('dashboard')); await W(100); await E(()=>{ const b=document.getElementById('examP1'), d=b.closest('details'); if(d) d.open=true; b.click(); }); await W(100); await E(()=>document.getElementById('taoGo').click()); await W(100);
const taille = await E(()=>localStorage.getItem('epso-reprise').length);
ok('taille de l\'enregistrement d\'un examen complet raisonnable (< 1 Mo)', taille < 1e6, Math.round(taille/1024)+' Ko');
console.log('taille examen partie 1 :', Math.round(taille/1024)+' Ko');
ok('aucune erreur JS', !errs.length, errs.join(' | '));
await t.finir(ctx, b);
arreterServeur();
