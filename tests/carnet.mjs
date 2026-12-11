// Carnet d'erreurs, révision espacée et quiz du jour. Autonome : node tests/carnet.mjs
import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const URL_APP = new URL('../epso_ad5_prep.html', import.meta.url).href;
let total = 0, echecs = 0;
const verif = (nom, ok, detail) => { total++; if (!ok) { echecs++; console.log('ECHEC  ' + nom + (detail !== undefined ? ' -> ' + JSON.stringify(detail) : '')); } else console.log('ok     ' + nom); };
const erreursJs = [];
const surveiller = (page, etiquette) => { page.on('pageerror', e => erreursJs.push(etiquette + ' : ' + e.message)); };
const carnet = page => page.evaluate(() => JSON.parse(localStorage.getItem('epso-carnet') || '{"q":{}}').q);
const attendreApp = page => page.waitForSelector('#app .card', { timeout: 15000 });
const plus = (j, n) => { const d = new Date(j + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

async function neuve(browser, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 900 }, ...opts });
  const page = await ctx.newPage();
  surveiller(page, 'page');
  return { ctx, page };
}
async function ouvrir(page, url = URL_APP) { await page.goto(url); await attendreApp(page); }
const onglet = async (page, id) => { await page.evaluate(i => goTo(i), id); await page.waitForTimeout(150); };

const browser = await chromium.launch();
let serveur = null;
try {
  // 1. Clés
  {
    const { ctx, page } = await neuve(browser); await ouvrir(page);
    const r = await page.evaluate(() => ({
      eu: EU_QUIZ.every((it, i) => it.k === 'eu:' + i), dg: DIGITAL_QUIZ.every((it, i) => it.k === 'dg:' + i),
      ne: EU_QUIZ.length, nd: DIGITAL_QUIZ.length,
      en: p2Bank(EU_QUIZ, EU_QUIZ_EN).every((it, i) => it.k === 'eu:' + i),
    }));
    verif('1. clés eu: égales au rang', r.eu); verif('1. clés dg: égales au rang', r.dg); verif('1. clés conservées dans la version anglaise', r.en);

    // 2. Accueil
    await onglet(page, 'dashboard');
    const txt = await page.locator('.carnet-carte').innerText();
    verif('2. accueil : 0 à revoir', /0\s+à revoir/.test(txt), txt);
    verif('2. accueil : jamais vues = total', new RegExp(r.ne + r.nd + '\\s+jamais vues').test(txt), txt);

    // 3. Règles de Leitner
    const J = await page.evaluate(() => jourLocal());
    await page.evaluate(() => { carnetNoter('eu:1', true); carnetNoter('eu:2', false); carnetNoter('dg:3', true); carnetNoter('dg:3', true); carnetNoter('eu:2', true); });
    let c = await carnet(page);
    verif('3. inconnue + bonne : boîte 2 à J+3', c['eu:1'] && c['eu:1'].b === 2 && c['eu:1'].d === plus(J, 3), c['eu:1']);
    verif('3. erreur : boîte 1 à J+1, e=1, l=0', c['eu:2'] && c['eu:2'].b === 1 && c['eu:2'].e === 1 && c['eu:2'].d === plus(J, 1) && c['eu:2'].l === 1, c['eu:2']);
    verif('3. pas de double promotion le même jour', c['dg:3'].b === 2 && c['dg:3'].d === plus(J, 3) && c['dg:3'].n === 2, c['dg:3']);
    verif('3. erreur corrigée le jour même reste due demain', c['eu:2'].b === 1 && c['eu:2'].d === plus(J, 1) && c['eu:2'].n === 2);
    await page.evaluate(() => localStorage.removeItem('epso-carnet'));
    const ign = await page.evaluate(() => { try { carnetNoter('xx:1', true); carnetNoter('eu:99999', false); carnetNoter(undefined, true); carnetNoter(null, false); carnetNoter({}, true); carnetNoter('eu:-1', true); return Object.keys(JSON.parse(localStorage.getItem('epso-carnet') || '{"q":{}}').q).length; } catch (e) { return 'exception ' + e.message; } });
    verif('3. clés invalides ignorées sans exception', ign === 0, ign);
    for (const mauvais of ['{pas du json', '[]', '"x"', '{"q":[1,2]}', '{"v":1,"q":null}']) {
      const r2 = await page.evaluate(m => { try { localStorage.setItem('epso-carnet', m); carnetNoter('eu:5', false); const e = carnetEtat(); carteCarnet(); return Object.keys(JSON.parse(localStorage.getItem('epso-carnet')).q).join(',') + '|' + e.dues; } catch (e) { return 'exception ' + e.message; } }, mauvais);
      verif('3. carnet corrompu toléré : ' + mauvais, r2 === 'eu:5|0', r2);
    }
    await ctx.close();
  }

  // 4. Calendrier des boîtes, jour après jour
  {
    const { ctx, page } = await neuve(browser);
    const base = '2027-01-10';
    await page.clock.setFixedTime(new Date(base + 'T10:00:00'));
    await ouvrir(page);
    const etapes = [['ok', 2, 3], ['ok', 3, 7], ['ok', 4, 14], ['ok', 5, 30], ['ok', 5, 30], ['ko', 1, 1]];
    let jour = base, bon = true, detail = [];
    for (const [res, b, d] of etapes) {
      await page.clock.setFixedTime(new Date(jour + 'T10:00:00'));
      await page.evaluate(r => carnetNoter('eu:7', r === 'ok'), res);
      const e = (await carnet(page))['eu:7'];
      const attendu = plus(jour, d);
      if (!(e.b === b && e.d === attendu)) { bon = false; detail.push({ jour, res, e, attendu }); }
      jour = plus(jour, d);
    }
    verif('4. boîtes 2, 3, 4, 5, 5 puis erreur en boîte 1 (+3, +7, +14, +30, +30, +1)', bon, detail);
    await ctx.close();
  }

  // 5 et 6. Semis, quiz du jour, reprise
  {
    const { ctx, page } = await neuve(browser); await ouvrir(page);
    const J = await page.evaluate(() => jourLocal());
    const dues = ['eu:3', 'eu:10', 'eu:20', 'dg:2', 'dg:9'];
    await page.evaluate(([J, dues]) => {
      const q = {};
      const p = (j, n) => { const d = new Date(j + 'T12:00:00'); d.setDate(d.getDate() + n); return jourLocal(d); };
      dues.forEach((k, i) => { q[k] = { b: 2, d: i < 2 ? p(J, -2) : J, t: p(J, -5), n: 1, e: 0, l: 1 }; });
      q['eu:30'] = { b: 3, d: p(J, 4), t: p(J, -3), n: 1, e: 0, l: 1 };
      localStorage.setItem('epso-carnet', JSON.stringify({ v: 1, q }));
    }, [J, dues]);
    await onglet(page, 'dashboard');
    const txt = await page.locator('.carnet-carte').innerText();
    verif('5. accueil : 5 à revoir', /5\s+à revoir/.test(txt), txt);
    await page.click('[data-carnet="jour"]');
    await page.waitForSelector('.qcm-opt');
    const rep = await page.evaluate(() => JSON.parse(localStorage.getItem('epso-reprise')));
    const cles = rep.items.map(i => i.k);
    verif('5. quiz du jour : 15 questions', cles.length === 15, cles.length);
    verif('5. les 5 premières sont les dues', JSON.stringify([...cles.slice(0, 5)].sort()) === JSON.stringify([...dues].sort()), cles.slice(0, 5));
    verif('5. le reste mêle eu: et dg: et exclut la question non due', cles.slice(5).some(k => k.startsWith('eu:')) && cles.slice(5).some(k => k.startsWith('dg:')) && !cles.includes('eu:30'), cles.slice(5));
    verif('5. aucune clé en double', new Set(cles).size === 15);
    // répondre à la première (UE) et à la quatrième (numérique)
    const avant = await page.evaluate(() => JSON.stringify({ e: PROGRESS.euknow, d: PROGRESS.digital }));
    const k0 = cles[0];
    await page.click('.qcm-opt >> nth=0');
    await page.waitForSelector('#nextBtn:not(.hidden)');
    const apres = await page.evaluate(() => ({ e: PROGRESS.euknow.att, d: PROGRESS.digital.att }));
    const av = JSON.parse(avant);
    const prefixe = k0.slice(0, 2);
    verif('5. réponse comptée dans le bon test selon le préfixe', prefixe === 'eu' ? (apres.e === av.e.att + 1 && apres.d === av.d.att) : (apres.d === av.d.att + 1 && apres.e === av.e.att), { k0, av, apres });
    let c = await carnet(page);
    verif('5. n incrémenté pour la clé répondue', c[k0].n === 2, c[k0]);
    // 6. recharge en pleine session
    const enonce = await page.locator('.qcm-question').innerText();
    await page.reload(); await attendreApp(page);
    await page.waitForSelector('.qcm-opt');
    verif('6. rechargement : même question', (await page.locator('.qcm-question').innerText()) === enonce);
    verif('6. correction réaffichée', await page.locator('.feedback').count() === 1);
    c = await carnet(page);
    verif('6. n inchangé après rechargement', c[k0].n === 2, c[k0]);
    // changer d'onglet : bandeau
    await onglet(page, 'euknow');
    const bandeau = await page.locator('#repriseBar').innerText();
    verif('6. bandeau « Partie 2 · Quiz du jour · question »', /Partie 2 · Quiz du jour · question \d+ sur 15/.test(bandeau), bandeau);
    await page.click('#repGo');
    await page.waitForSelector('.qcm-opt, .feedback');
    const ent = await page.locator('#app .eyebrow').first().innerText();
    verif('6. Reprendre relance la session', (await page.locator('.session-prog').count()) === 1 && /Quiz du jour/.test(ent), ent);
    await ctx.close();
  }

  // 7. Revoir mes erreurs
  {
    const { ctx, page } = await neuve(browser); await ouvrir(page);
    await page.evaluate(() => { carnetNoter('eu:4', false); carnetNoter('eu:8', false); });
    await onglet(page, 'euknow');
    const b = page.locator('button[data-carnet="eu"]');
    verif('7. bouton UE affiche (2)', /\(2\)/.test(await b.innerText()), await b.innerText());
    await b.click();
    await page.waitForSelector('.qcm-opt');
    const items = await page.evaluate(() => JSON.parse(localStorage.getItem('epso-reprise')).items.map(i => i.k));
    verif('7. la session contient exactement les 2 erreurs', JSON.stringify([...items].sort()) === JSON.stringify(['eu:4', 'eu:8']), items);
    for (let i = 0; i < 2; i++) {
      // clique la bonne option : on la déduit de la vue courante
      await page.evaluate(() => { const o = document.querySelectorAll('.qcm-opt'); const q = document.querySelector('.qcm-question').textContent; const it = p2Bank(EU_QUIZ, EU_QUIZ_EN).find(x => x.q === q); const bonne = it.opts[it.c]; [...o].find(x => x.innerHTML === bonne).click(); });
      await page.waitForSelector('#nextBtn:not(.hidden)');
      await page.click('#nextBtn');
    }
    await page.waitForSelector('.session-end');
    const c = await carnet(page);
    verif('7. erreurs corrigées : l=1 pour les deux', c['eu:4'].l === 1 && c['eu:8'].l === 1, c);
    await page.click('#againBtn');
    await page.waitForSelector('.qcm-opt');
    verif('7. « Refaire » donne une liste non vide', (await page.evaluate(() => JSON.parse(localStorage.getItem('epso-reprise')).items.length)) > 0);
    await page.click('#exitBtn');
    await onglet(page, 'euknow');
    const b2 = page.locator('button[data-carnet="eu"]');
    verif('7. bouton UE désactivé quand N = 0', (await b2.isDisabled()) && /aucune erreur enregistrée/.test(await b2.innerText()), await b2.innerText());
    await onglet(page, 'digital');
    verif('7. bouton numériques désactivé', await page.locator('button[data-carnet="dg"]').isDisabled());
    await ctx.close();
  }

  // 8. Non-régression : l'échauffement numérique n'écrit pas dans le carnet
  {
    const { ctx, page } = await neuve(browser); await ouvrir(page);
    await page.evaluate(() => { const b = mkNumericPool(); runQCMSession(b, 'numeric', 60, 'Échauffement', 'Test 2', 'numabs', 3, {source:'numWarm'}); });
    await page.waitForSelector('.qcm-opt');
    for (let i = 0; i < 3; i++) {
      await page.click('.qcm-opt >> nth=0');
      await page.waitForSelector('#nextBtn:not(.hidden)');
      await page.click('#nextBtn');
    }
    const ok = await page.evaluate(() => ({ c: localStorage.getItem('epso-carnet'), n: PROGRESS.numeric.att }));
    verif('8. session numérique : aucune entrée dans le carnet', !ok.c || Object.keys(JSON.parse(ok.c).q).length === 0, ok);
    verif('8. session numérique : statistique numeric comptée', ok.n === 3, ok);
    await ctx.close();
  }

  // 9. Hors ligne
  {
    const types = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript' };
    serveur = http.createServer((req, res) => {
      const f = path.join(RACINE, decodeURIComponent(req.url.split('?')[0]).replace(/^\/+$/, 'index.html'));
      if (!f.startsWith(RACINE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
    });
    await new Promise(r => serveur.listen(0, '127.0.0.1', r));
    const base = 'http://127.0.0.1:' + serveur.address().port + '/epso_ad5_prep.html';
    const { ctx, page } = await neuve(browser);
    await ouvrir(page, base);
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.waitForFunction(async () => { const c = await caches.keys(); for (const k of c) { const r = await (await caches.open(k)).keys(); if (r.some(x => /epso_ad5_prep\.html$/.test(x.url))) return true; } return false; }, null, { timeout: 15000 });
    await page.reload(); await attendreApp(page);
    await ctx.setOffline(true);
    await page.reload(); await attendreApp(page);
    await onglet(page, 'dashboard');
    await page.click('[data-carnet="jour"]');
    await page.waitForSelector('.qcm-opt');
    await page.click('.qcm-opt >> nth=0');
    await page.waitForSelector('#nextBtn:not(.hidden)');
    const c = await carnet(page);
    verif('9. hors ligne : quiz du jour joué, carnet mis à jour', Object.keys(c).length === 1, c);
    await ctx.setOffline(false);
    await ctx.close();
  }

  // 10. Mobile 360 px
  {
    const { ctx, page } = await neuve(browser, { viewport: { width: 360, height: 740 } }); await ouvrir(page);
    const deborde = () => page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
    await onglet(page, 'dashboard');
    verif('10. 360 px : accueil sans débordement', !(await deborde()));
    const h = await page.locator('.carnet-btn').first().evaluate(e => e.getBoundingClientRect().height);
    verif('10. bouton du quiz du jour d\'au moins 44 px', h >= 44, h);
    await onglet(page, 'euknow');
    verif('10. 360 px : onglet UE sans débordement', !(await deborde()));
    await onglet(page, 'digital');
    verif('10. 360 px : onglet numériques sans débordement', !(await deborde()));
    await onglet(page, 'params');
    verif('10. rangée « Effacer le carnet » présente', await page.locator('[data-carnet-raz]').count() === 1);
    await ctx.close();
  }

  verif('aucune erreur JS (pageerror)', erreursJs.length === 0, erreursJs);
} catch (e) {
  echecs++; total++;
  console.log('ECHEC  exception du test : ' + (e && e.stack || e));
} finally {
  await browser.close().catch(() => {});
  if (serveur) serveur.close();
}
console.log('\n' + (total - echecs) + '/' + total + ' vérifications passées');
process.exit(echecs ? 1 : 0);
