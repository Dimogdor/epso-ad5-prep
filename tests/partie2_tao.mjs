/* Examen blanc partie 2 en mode TAO : node tests/partie2_tao.mjs (code de sortie 1 en cas d'échec). */
import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
import { fileURLToPath, pathToFileURL } from 'url';
import path from 'path';

const URL_APP = pathToFileURL(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'epso_ad5_prep.html')).href;
let ok = 0, total = 0;
const echecs = [];
function check(nom, cond, detail) {
  total++;
  if (cond) ok++; else { echecs.push(nom + (detail !== undefined ? ' -> ' + JSON.stringify(detail) : '')); console.log('  ECHEC', nom, detail !== undefined ? JSON.stringify(detail) : ''); }
}

const browser = await chromium.launch();

async function ouvrir(viewport = { width: 1280, height: 800 }, sem = null) {
  const ctx = await browser.newContext({ viewport });
  if (sem) await ctx.addInitScript(sem);
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(URL_APP);
  await p.waitForFunction(() => typeof goTo === 'function' && document.getElementById('tabNav') && document.getElementById('tabNav').children.length > 0);
  return { ctx, p, errs };
}
/* Fige l'état en mémoire (sinon pagehide le réécrirait), modifie epso-reprise, recharge.
   La nouvelle valeur est réinjectée au démarrage du document (une seule fois) : une écriture
   suivie d'un rechargement immédiat peut être perdue par le navigateur de test. */
let jeton = 0;
async function forcer(p, f) {
  const j = await p.evaluate(src => {
    clearInterval(ACTIVE_TIMER); REPRISE_SAUVER = null; ONGLET_SAUVER = null;
    const r = JSON.parse(localStorage.getItem('epso-reprise'));
    (new Function('r', src))(r);
    return JSON.stringify(r);
  }, f);
  const tok = 'forcer' + (++jeton);
  await p.context().addInitScript(({ j, tok }) => { try { if (!sessionStorage.getItem(tok)) { sessionStorage.setItem(tok, '1'); localStorage.setItem('epso-reprise', j); } } catch (e) {} }, { j, tok });
  await p.reload();
  await p.waitForFunction(() => typeof goTo === 'function' && document.querySelector('#taoRoot, #app'));
}
const lire = (p, k) => p.evaluate(k => JSON.parse(localStorage.getItem(k) || 'null'), k);
const txt = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); return e ? e.textContent : null; }, sel);
const n = (p, sel) => p.evaluate(s => document.querySelectorAll(s).length, sel);
const dernierHisto = async p => { const h = await lire(p, 'epso-examens') || []; return h[h.length - 1]; };
async function sansErreur(nom, c) { check('aucune erreur JS : ' + nom, c.errs.length === 0, c.errs); await c.ctx.close(); }
async function lancerDepuis(p, onglet, quoi) {
  await p.evaluate(o => goTo(o), onglet);
  await p.waitForSelector('[data-p2exam="' + quoi + '"]');
  await p.click('[data-p2exam="' + quoi + '"]');
  await p.waitForSelector('#taoGo');
}
const motsDe = k => Array.from({ length: k }, (_, i) => 'mot' + i).join(' ');

/* 1 à 3 : connaissances UE */
{
  const c = await ouvrir(); const p = c.p;
  await lancerDepuis(p, 'euknow', 'euknow');
  const ins = await txt(p, '.tao-instr');
  check('1. instructions UE : 30, 40:00, quatre propositions', /30/.test(ins) && /40:00/.test(ins) && /quatre propositions/.test(ins), ins.slice(0, 200));
  await p.click('#taoGo');
  await p.waitForSelector('.tao-n');
  check('1. 30 pastilles', await n(p, '.tao-n') === 30);
  check('1. 4 propositions', await n(p, '.tao-opt') === 4);
  check('1. lang=en sur le texte', await p.evaluate(() => document.getElementById('taoTexte').lang) === 'en');
  check('1. lang=en sur les propositions', await p.evaluate(() => document.querySelector('.tao-opt').parentElement.parentElement.lang) === 'en');
  /* 2 : reprise */
  await p.click('.tao-opt >> nth=2');
  await p.click('.tao-n[data-q="1"]');
  await p.click('#taoFlag');
  const avant = await p.evaluate(() => ({ q: document.getElementById('taoTexte').textContent, o: [...document.querySelectorAll('.tao-opt')].map(b => b.textContent), t: document.getElementById('taoTmr').textContent }));
  await p.reload();
  await p.waitForSelector('.tao-n');
  const apres = await p.evaluate(() => ({ q: document.getElementById('taoTexte').textContent, o: [...document.querySelectorAll('.tao-opt')].map(b => b.textContent), t: document.getElementById('taoTmr').textContent, flag: document.getElementById('taoFlag').getAttribute('aria-pressed'), cur: document.querySelector('.tao-n.cur').dataset.q }));
  const sec = s => +s.split(':')[0] * 60 + +s.split(':')[1];
  check('2. même question', apres.q === avant.q && apres.cur === '1');
  check('2. mêmes options dans le même ordre', JSON.stringify(apres.o) === JSON.stringify(avant.o));
  check('2. signet conservé', apres.flag === 'true');
  check('2. chrono à ±5 s', Math.abs(sec(apres.t) - sec(avant.t)) <= 5, [avant.t, apres.t]);
  await p.click('.tao-n[data-q="0"]');
  check('2. réponse de Q1 conservée', await p.evaluate(() => document.querySelectorAll('.tao-opt')[2].getAttribute('aria-pressed')) === 'true');
  /* 3 : soumission avec trous */
  await p.click('#taoSub');
  check('3. dialogue Questions sans réponse', /Questions sans réponse/.test(await txt(p, '.tao-dlg')));
  check('3. 29 sans réponse annoncées', /29<\/b> question|29/.test(await txt(p, '.tao-dlg')));
  await p.click('.tao-dlg [data-b="1"]');
  await p.waitForSelector('.tao-res');
  const bil = await txt(p, '.tao-bilan');
  check('3. bilan /30 avec seuil 15/30', /\/30/.test(bil) && /15\/30/.test(bil), bil);
  check('3. 30 corrections', await n(p, '.tao-rev') === 30);
  check('3. explication en anglais balisée', await p.evaluate(() => !!document.querySelector('.tao-rev .qcm-question[lang="en"]')));
  const pr = await lire(p, 'epso-progress');
  check('3. epso-progress : seules les 2 questions vues comptent (euknow.att = 2)', pr && pr.euknow.att === 2, pr && pr.euknow);
  const h = await dernierHisto(p);
  check('3. historique euknow', h && h.q === 'euknow' && h.r.length === 1 && h.r[0][0] === 'euknow' && h.r[0][2] === 30 && Number.isInteger(h.r[0][1]), h);
  await sansErreur('UE', c);
}
/* 4 : numériques */
{
  const c = await ouvrir(); const p = c.p;
  await lancerDepuis(p, 'digital', 'digital');
  const ins = await txt(p, '.tao-instr');
  check('4. instructions numériques : 30:00 et 40', /30:00/.test(ins) && /40/.test(ins));
  await p.click('#taoGo'); await p.waitForSelector('.tao-n');
  check('4. 40 pastilles', await n(p, '.tao-n') === 40);
  await p.click('#taoSub'); await p.click('.tao-dlg [data-b="1"]'); await p.waitForSelector('.tao-res');
  const bil = await txt(p, '.tao-bilan');
  check('4. seuil 20/40', /\/40/.test(bil) && /20\/40/.test(bil), bil);
  const pr = await lire(p, 'epso-progress');
  check('4. soumission immédiate : seule la question affichée compte (digital.att = 1)', pr.digital.att === 1, pr.digital);
  await sansErreur('numériques', c);
}
/* 5 : EUFTE */
let phrase = motsDe(47) + ' </textarea> & <b>x</b>';
{
  const c = await ouvrir(); const p = c.p;
  await p.evaluate(() => goTo('eufte'));
  await p.waitForSelector('[data-p2exam="eufte"]');
  await p.click('[data-p2exam="eufte"]'); await p.waitForSelector('#taoGo');
  const ins = await txt(p, '.tao-instr');
  check('5. instructions EUFTE', /40:00/.test(ins) && /texte libre/.test(ins) && /5\/10/.test(ins), ins.slice(0, 200));
  await p.click('#taoGo'); await p.waitForSelector('#taoEssai');
  const at = await p.evaluate(() => { const t = document.getElementById('taoEssai'); return [t.getAttribute('spellcheck'), t.getAttribute('autocorrect'), t.getAttribute('lang'), t.getAttribute('aria-describedby')]; });
  check('5. attributs de la zone', at[0] === 'false' && at[1] === 'off' && at[2] === 'en' && at[3] === 'taoMots', at);
  check('5. consigne et sources visibles', await p.evaluate(() => { const z = document.getElementById('taoTexte'); return !!z.querySelector('.essay-prompt') && z.querySelectorAll('.passage-box').length > 0 && z.querySelector('.essay-prompt').offsetHeight > 0; }));
  check('5. ni calculatrice ni élimination', await n(p, '[data-t="calc"], [data-t="rep"]') === 0);
  await p.click('[data-t="docs"]');
  check('5. pièces jointes : consigne et sources', await p.evaluate(() => { const d = document.getElementById('taoDocs'); return !!d && !!d.querySelector('.essay-prompt') && d.querySelectorAll('.passage-box').length > 0; }));
  await p.evaluate(() => { const d = document.getElementById('taoDocs'); if (d) d.remove(); });
  await p.fill('#taoEssai', phrase);
  check('5. compteur 50 mots', await txt(p, '#taoMots') === '50 mots', await txt(p, '#taoMots'));
  await p.reload(); await p.waitForSelector('#taoEssai');
  check('5. rechargement immédiat : texte identique', await p.inputValue('#taoEssai') === phrase);
  check('5. compteur après reprise', await txt(p, '#taoMots') === '50 mots');
  await p.waitForTimeout(1000);
  await p.reload(); await p.waitForSelector('#taoEssai');
  check('5. rechargement après 1 s : texte identique', await p.inputValue('#taoEssai') === phrase);
  /* le focus survit à un nouveau rendu (signet) */
  await p.click('#taoEssai'); await p.click('#taoFlag');
  check('5. texte gardé après un nouveau rendu', await p.inputValue('#taoEssai') === phrase);
  await p.click('#taoSub');
  check('5. confirmation avec nombre de mots', /Soumettre ton essai/.test(await txt(p, '.tao-dlg')) && /50/.test(await txt(p, '.tao-dlg')));
  await p.click('.tao-dlg [data-b="1"]'); await p.waitForSelector('.tao-res');
  check('5. bilan : copie de 50 mots', /50 mots/.test(await txt(p, '.tao-bilan')), await txt(p, '.tao-bilan'));
  const rev = await p.evaluate(() => { const b = document.querySelector('.tao-eufte-rev .passage-box'); return { t: b.textContent, h: b.innerHTML, enfants: b.children.length }; });
  check('5. Ta copie montre le <b> littéral', rev.t.includes('<b>x</b>') && rev.t.includes('</textarea>') && rev.enfants === 0, rev.h.slice(-80));
  check('5. copie modèle ouverte, critères, 10 cases', await p.evaluate(() => { const d = document.querySelector('.tao-eufte-rev details'); return d.open && d.querySelector('.passage-box').textContent.length > 100 && d.querySelectorAll('li').length >= 3 && document.querySelectorAll('[data-tchk]').length === 10; }));
  check('5. aucun id chk*', await n(p, '[id^="chk"]') === 0);
  await p.check('[data-tchk="0"]'); await p.check('[data-tchk="3"]');
  check('5. compteur de critères', /2 critères sur 10/.test(await txt(p, '#taoChkN')), await txt(p, '#taoChkN'));
  await p.reload(); await p.waitForSelector('.tao-res');
  check('5. cases cochées après rechargement', await p.evaluate(() => [...document.querySelectorAll('[data-tchk]')].map(c => c.checked).join()) === 'true,false,false,true,false,false,false,false,false,false');
  const pr = await lire(p, 'epso-progress');
  check('5. eufte.sessions = 1', pr.eufte.sessions === 1, pr.eufte);
  const h = await dernierHisto(p);
  check('5. historique : mots et q', h && h.q === 'eufte' && h.mots === 50 && Array.isArray(h.r) && h.r.length === 0, h);
  /* retour : la reprise disparaît, pas de ressuscitation */
  await p.click('#taoBack'); await p.waitForTimeout(1200);
  check('5. reprise effacée après Retour', await p.evaluate(() => localStorage.getItem('epso-reprise')) === null);
  await sansErreur('EUFTE', c);
}
/* 6 : partie 2 complète depuis l'accueil, accélérée */
{
  const sem = () => { try { if (!localStorage.getItem('epso-examens')) localStorage.setItem('epso-examens', JSON.stringify([{ d: '2026-12-01', t: 'Examen blanc · partie 1 complète', r: [['verbal', 14, 20], ['numeric', 6, 10], ['abstract', 5, 10]] }])); } catch (e) {} };
  const c = await ouvrir({ width: 1280, height: 800 }, sem); const p = c.p;
  check('6. la carte P1 affiche l\'examen semé', /Dernier examen blanc complet \(01\/12\/2026\) : verbal 14\/20, numérique \+ abstrait 11\/20/.test(await txt(p, '#app')));
  check('6. carte P2 sans historique : pas de dernier examen', !/Dernier examen blanc partie 2/.test(await txt(p, '#app')));
  await p.click('[data-p2exam="partie2"]'); await p.waitForSelector('#taoGo');
  check('6. instructions : partie 1 sur 3', /partie 1 sur 3/.test(await txt(p, '.tao-instr')));
  await p.click('#taoGo'); await p.waitForSelector('.tao-n');
  await forcer(p, 'r.parts[r.ip].reste = 3');
  await p.waitForSelector('#taoSuite', { timeout: 8000 });
  check('6. écran Temps écoulé', /Temps écoulé/.test(await txt(p, '.tao-instr')));
  await p.click('#taoSuite'); await p.waitForSelector('#taoGo');
  check('6. partie suivante : numériques', /partie 2 sur 3/.test(await txt(p, '.tao-instr')) && /numériques/.test(await txt(p, '.tao-instr')));
  await p.click('#taoGo'); await p.waitForSelector('.tao-n');
  await forcer(p, 'r.parts[r.ip].reste = 3');
  await p.waitForSelector('#taoSuite', { timeout: 8000 });
  await p.click('#taoSuite'); await p.waitForSelector('#taoGo');
  check('6. troisième partie : EUFTE', /partie 3 sur 3/.test(await txt(p, '.tao-instr')));
  await p.click('#taoGo'); await p.waitForSelector('#taoEssai');
  await p.fill('#taoEssai', motsDe(12));
  await p.click('#taoSub'); await p.click('.tao-dlg [data-b="1"]'); await p.waitForSelector('.tao-res');
  check('6. trois lignes de bilan', await n(p, '.tao-bilan li') === 3, await txt(p, '.tao-bilan'));
  const h = await dernierHisto(p);
  check('6. historique partie 2', h && h.q === 'partie2' && h.r.length === 2 && h.mots === 12, h);
  await p.click('#taoBack');
  await p.waitForSelector('.p2x-carte');
  const acc = await txt(p, '#app');
  check('6. accueil : P1 toujours affichée', /Dernier examen blanc complet \(01\/12\/2026\)/.test(acc));
  check('6. accueil : dernier examen partie 2', /Dernier examen blanc partie 2 \(\d\d\/\d\d\/\d{4}\) : UE \d+\/30, numériques \d+\/40, EUFTE 12 mots/.test(acc), acc.slice(acc.indexOf('Dernier examen blanc partie 2'), acc.indexOf('Dernier examen blanc partie 2') + 120));
  await sansErreur('partie 2 complète', c);
}
/* 7 : l'onglet EUFTE garde sa grille et son chrono semés */
{
  const c = await ouvrir(); const p = c.p;
  await p.evaluate(() => { localStorage.setItem('epso-eufte-etat', JSON.stringify({ taskIdx: 0, seconds: 1500, running: true, chk: [true, false, true, true, false, false, false, false, false, false] })); goTo('eufte'); });
  await p.waitForSelector('[data-p2exam="eufte"]');
  await p.click('[data-p2exam="eufte"]'); await p.waitForSelector('#taoGo');
  await p.click('#taoQuit');
  await p.waitForSelector('[data-p2exam="eufte"]');
  await p.waitForFunction(() => document.querySelectorAll('#app input[id^="chk"]').length === 10);
  const etat = await p.evaluate(() => ({ chk: [...document.querySelectorAll('#app input[id^="chk"]')].map(c => c.checked).join(), st: JSON.parse(localStorage.getItem('epso-eufte-etat')) }));
  check('7. grille de l\'onglet intacte', etat.chk === 'true,false,true,true,false,false,false,false,false,false', etat);
  check('7. chrono de l\'onglet repris sans remise à zéro', etat.st.seconds <= 1500 && etat.st.seconds > 1400, etat.st);
  await sansErreur('onglet EUFTE', c);
}
/* 8 : non-régression, numérique de la partie 1 */
{
  const c = await ouvrir(); const p = c.p;
  await p.evaluate(() => runTAO(examenTAO('numeric', 'dashboard')));
  await p.waitForSelector('#taoGo');
  check('8. instructions numérique : cinq propositions', /cinq propositions/.test(await txt(p, '.tao-instr')));
  await p.click('#taoGo'); await p.waitForSelector('.tao-n');
  check('8. 5 options', await n(p, '.tao-opt') === 5);
  check('8. calculatrice présente', await n(p, '[data-t="calc"]') === 1);
  await p.click('#taoSub'); await p.click('.tao-dlg [data-b="1"]'); await p.waitForSelector('.tao-res');
  check('8. bilan Numérique', /Numérique/.test(await txt(p, '.tao-bilan')));
  const h = await dernierHisto(p);
  check('8. historique numérique', h && h.r[0][0] === 'numeric', h);
  await sansErreur('numérique P1', c);
}
/* 9 : français */
{
  const c = await ouvrir(); const p = c.p;
  await p.evaluate(() => localStorage.setItem('epso-p2-lang', 'fr'));
  await p.reload(); await p.waitForFunction(() => typeof goTo === 'function' && document.getElementById('tabNav').children.length > 0);
  await lancerDepuis(p, 'euknow', 'euknow');
  await p.click('#taoGo'); await p.waitForSelector('.tao-n');
  const r = await p.evaluate(() => ({ lang: document.getElementById('taoTexte').lang, q: document.querySelector('#taoTexte .qcm-question').textContent, fr: EU_QUIZ.some(it => it.q === document.querySelector('#taoTexte .qcm-question').textContent), en: EU_QUIZ_EN.some(it => it[0] === document.querySelector('#taoTexte .qcm-question').textContent) }));
  check('9. lang=fr et texte de EU_QUIZ', r.lang === 'fr' && r.fr && !r.en, r);
  await sansErreur('français', c);
}
/* 10 : carnet (seulement s'il existe) */
{
  const c = await ouvrir(); const p = c.p;
  if (await p.evaluate(() => typeof carnetNoter === 'function')) {
    await lancerDepuis(p, 'euknow', 'euknow');
    await p.click('#taoGo'); await p.waitForSelector('.tao-n');
    await p.click('.tao-opt >> nth=0');
    await p.click('#taoSub'); await p.click('.tao-dlg [data-b="1"]'); await p.waitForSelector('.tao-res');
    const carnet = await lire(p, 'epso-carnet');
    check('10. epso-carnet alimenté', carnet && Object.keys(carnet.items || carnet).length > 0, carnet && Object.keys(carnet).slice(0, 3));
  } else console.log('  10. carnetNoter absent : vérification ignorée');
  await sansErreur('carnet', c);
}
/* 11 : mobile 360 px */
{
  const c = await ouvrir({ width: 360, height: 740 }); const p = c.p;
  await p.evaluate(() => goTo('eufte')); await p.waitForSelector('[data-p2exam="eufte"]');
  const w0 = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
  check('11. onglet EUFTE sans défilement horizontal', w0[0] <= w0[1] + 1, w0);
  await p.click('[data-p2exam="eufte"]'); await p.waitForSelector('#taoGo');
  const w1 = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
  check('11. instructions sans défilement horizontal', w1[0] <= w1[1] + 1, w1);
  await p.click('#taoGo'); await p.waitForSelector('#taoEssai');
  const w2 = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
  check('11. écran EUFTE sans défilement horizontal', w2[0] <= w2[1] + 1, w2);
  check('11. zone de saisie assez haute', await p.evaluate(() => document.getElementById('taoEssai').offsetHeight >= 250));
  check('11. police de saisie ≥ 16 px', await p.evaluate(() => parseFloat(getComputedStyle(document.getElementById('taoEssai')).fontSize) >= 16));
  await p.fill('#taoEssai', motsDe(30));
  await p.click('#taoSub'); await p.click('.tao-dlg [data-b="1"]'); await p.waitForSelector('.tao-res');
  const w3 = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
  check('11. correction sans défilement horizontal', w3[0] <= w3[1] + 1, w3);
  /* accueil et UE à 360 px */
  await p.click('#taoBack'); await p.waitForSelector('[data-p2exam="eufte"]');
  const w4 = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
  check('11. onglet EUFTE après examen sans défilement horizontal', w4[0] <= w4[1] + 1, w4);
  await sansErreur('360 px', c);
}
/* Temps écoulé sur l'EUFTE seul : le texte est conservé */
{
  const c = await ouvrir(); const p = c.p;
  await lancerDepuis(p, 'eufte', 'eufte');
  await p.click('#taoGo'); await p.waitForSelector('#taoEssai');
  await p.fill('#taoEssai', motsDe(8));
  await p.waitForTimeout(1000);
  await forcer(p, 'r.parts[r.ip].reste = 3');
  await p.waitForSelector('.tao-res', { timeout: 8000 });
  check('12. temps écoulé : texte conservé dans la correction', /8 mots/.test(await txt(p, '.tao-bilan')) && /temps écoulé/.test(await txt(p, '.tao-res + .card')), await txt(p, '.tao-bilan'));
  /* copie vide */
  await p.click('#taoBack'); await p.waitForSelector('[data-p2exam="eufte"]');
  await sansErreur('temps écoulé', c);
}
{
  const c = await ouvrir(); const p = c.p;
  await lancerDepuis(p, 'eufte', 'eufte');
  await p.click('#taoGo'); await p.waitForSelector('#taoEssai');
  await p.click('#taoSub');
  check('12. copie vide : dialogue dédié', /Ta copie est vide/.test(await txt(p, '.tao-dlg')));
  await p.click('.tao-dlg [data-b="1"]'); await p.waitForSelector('.tao-res');
  const pr = await lire(p, 'epso-progress');
  check('12. copie vide : sessions inchangées, pas de NaN', pr.eufte.sessions === 0, pr.eufte);
  check('12. copie vide signalée', /Copie vide/.test(await txt(p, '.tao-eufte-rev')));
  await sansErreur('copie vide', c);
}
await browser.close();
console.log(ok + '/' + total + ' vérifications passées');
if (ok !== total) { console.log('Échecs :\n- ' + echecs.join('\n- ')); process.exit(1); }
