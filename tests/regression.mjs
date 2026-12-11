/* Régression générale : onglets (sans erreur ni débordement), moteurs de session,
   préférences mémorisées, « prochaine étape », examen blanc TAO partie 1 et outils TAO. */
import { lancer, ouvrir, suite, essayer, dossierSortie } from './lib.mjs';

const OUT = dossierSortie('regression');
const b = await lancer();
const t = suite('régression');
const ok = t.ok;

/* ---------- 1. Chaque onglet, trois largeurs, deux thèmes ---------- */
{
  const onglets = await (async () => {
    const { ctx, E } = await ouvrir(b);
    const m = await E(() => (0, eval)('MODULES').map(x => x.id));
    await ctx.close();
    return m;
  })();
  ok('MODULES : 9 onglets', onglets.length === 9, onglets.join(','));
  for (const largeur of [360, 390, 1280]) {
    for (const theme of ['light', 'dark']) {
      const { ctx, p, errs, E, attendre } = await ouvrir(b, { viewport: { width: largeur, height: largeur > 700 ? 900 : 780 }, colorScheme: theme });
      await E(th => applyTheme(th), theme);
      const hdr = largeur + ' px · ' + (theme === 'dark' ? 'sombre' : 'clair');
      for (const id of onglets) {
        await essayer(t, hdr + ' · ' + id, async () => {
          await E(id => goTo(id), id);
          await attendre(id => CURRENT === id && document.getElementById('app').children.length > 0, id);
          const r = await E(() => ({
            debord: document.documentElement.scrollWidth - innerWidth,
            theme: document.documentElement.getAttribute('data-theme'),
            fond: getComputedStyle(document.body).backgroundColor,
            long: document.getElementById('app').textContent.length,
          }));
          ok(hdr + ' · ' + id + ' : s\'affiche, sans débordement horizontal', r.long > 200 && r.debord <= 0, JSON.stringify(r));
          ok(hdr + ' · ' + id + ' : thème appliqué', r.theme === theme, r.theme);
        });
      }
      if (largeur === 390 && theme === 'dark') await p.screenshot({ path: OUT + '/accueil_sombre_390.png' });
      ok(hdr + ' : aucune erreur JS', errs.length === 0, errs.join(' | '));
      await ctx.close();
    }
  }
}

/* ---------- 2. Moteurs de session ---------- */
/* Joue une session jusqu'à l'écran de fin : première proposition, puis « suivant ». */
async function jouer(E, attendre, max = 80) {
  let n = 0;
  for (let i = 0; i < max; i++) {
    if (await E(() => !!document.querySelector('.session-end'))) break;
    await attendre(() => document.querySelector('#app .qcm-opt:not([disabled]), #app .abs-opt:not([disabled]), .session-end'));
    if (await E(() => !!document.querySelector('.session-end'))) break;
    const sig = await E(() => document.querySelector('#app .card').innerText.slice(0, 160));
    await E(() => document.querySelector('#app .qcm-opt:not([disabled]), #app .abs-opt:not([disabled])').click());
    n++;
    await attendre(() => { const x = document.getElementById('nextBtn'); return x && !x.classList.contains('hidden') && x.offsetParent !== null; });
    await E(() => document.getElementById('nextBtn').click());
    await attendre(s => document.querySelector('.session-end') || document.querySelector('#app .card').innerText.slice(0, 160) !== s, sig);
  }
  return n;
}

async function session(nom, { onglet, bouton, cle, avant, attendu }) {
  await essayer(t, nom, async () => {
    const { ctx, p, errs, E, attendre } = await ouvrir(b, { viewport: { width: 390, height: 844 } });
    await E(id => goTo(id), onglet);
    await attendre(id => CURRENT === id, onglet);
    if (avant) await avant({ p, E, attendre });
    const att0 = await E(k => PROGRESS[k].att, cle);
    await attendre(s => !!document.querySelector(s), bouton);
    await p.click(bouton);
    await attendre(() => document.querySelector('#app .qcm-opt, #app .abs-opt'));
    const total = await E(() => { const m = (document.querySelector('.q-count, #app .eyebrow') || {}).textContent || ''; return m; });
    ok(nom + ' : démarre sur une première question', total.length > 0 && await E(() => document.querySelectorAll('#app .qcm-opt, #app .abs-opt').length >= 4), total);
    const n = await jouer(E, attendre);
    const fin = await E(() => { const s = document.querySelector('.session-end .n'); return s ? s.textContent : null; });
    ok(nom + ' : se termine avec un score', /^\d+\/\d+$/.test(fin || ''), fin);
    ok(nom + ' : ' + n + ' réponses acceptées', n > 0 && (!attendu || n === attendu), n + ' (attendu ' + attendu + ')');
    const att1 = await E(k => PROGRESS[k].att, cle);
    const cor = await E(k => PROGRESS[k].cor, cle);
    ok(nom + ' : PROGRESS.' + cle + ' mis à jour (att +' + n + ')', att1 - att0 === n && cor <= att1, att0 + ' → ' + att1 + ' / cor ' + cor);
    ok(nom + ' : plus de session enregistrée après la fin', await E(() => !localStorage.getItem('epso-reprise')));
    ok(nom + ' : aucune erreur JS', errs.length === 0, errs.join(' | '));
    await ctx.close();
  });
}

await session('verbal', { onglet: 'verbal', bouton: '#startVerbal', cle: 'verbal' });
await session('numérique niveau examen', { onglet: 'numabs', bouton: '#startNum', cle: 'numeric', attendu: 10 });
await session('numérique échauffement', { onglet: 'numabs', bouton: '#startNumWarm', cle: 'numeric' });
await session('abstrait niveau examen', { onglet: 'numabs', bouton: '#startAbsExam', cle: 'abstract' });
await session('abstrait séries', { onglet: 'numabs', bouton: '#startAbs', cle: 'abstract' });
for (const [lang, nomLang] of [['en', 'anglais'], ['fr', 'français']]) {
  const avant = async ({ p, E, attendre }) => {
    await p.click('[data-p2l="' + lang + '"]').catch(() => {});
    await attendre(l => P2_LANG === l, lang);
  };
  await session('quiz UE (' + nomLang + ')', { onglet: 'euknow', bouton: '#startQuiz', cle: 'euknow', avant });
  await session('quiz numériques (' + nomLang + ')', { onglet: 'digital', bouton: '#startQuiz', cle: 'digital', avant });
}

/* La langue choisie détermine bien le texte des questions : vérifié sur les deux banques. */
await essayer(t, 'langue des questions', async () => {
  for (const [onglet, FR, EN] of [['euknow', 'EU_QUIZ', 'EU_QUIZ_EN'], ['digital', 'DIGITAL_QUIZ', 'DIGITAL_QUIZ_EN']]) {
    for (const lang of ['en', 'fr']) {
      const { ctx, p, E, attendre } = await ouvrir(b, { viewport: { width: 390, height: 844 } });
      await E(id => goTo(id), onglet);
      await attendre(id => CURRENT === id, onglet);
      await p.click('[data-p2l="' + lang + '"]'); await attendre(l => P2_LANG === l, lang);
      await p.click('#startQuiz');
      await attendre(() => document.querySelector('#app .qcm-question'));
      const r = await E(([lang, FR, EN]) => {
        const norm = s => { const d = document.createElement('div'); d.innerHTML = s; return d.textContent.replace(/\s+/g, ' ').trim(); };
        const q = norm(document.querySelector('#app .qcm-question').textContent);
        const f = (0, eval)(FR).some(x => norm(x.q) === q), e = (0, eval)(EN).some(x => norm(x[0]) === q);
        return { f, e };
      }, [lang, FR, EN]);
      ok(onglet + ' · langue ' + lang + ' : la question affichée vient de la bonne banque', lang === 'en' ? (r.e && !r.f) || (r.e && r.f) : r.f, JSON.stringify(r));
      await ctx.close();
    }
  }
});

/* ---------- 3. EUFTE : chrono et brouillon conservé après rechargement ---------- */
await essayer(t, 'EUFTE', async () => {
  const { ctx, p, errs, E, attendre } = await ouvrir(b, { viewport: { width: 390, height: 844 } });
  await E(() => goTo('eufte'));
  await attendre(() => document.getElementById('essayArea') && document.getElementById('taskNum').textContent);
  const s0 = await E(() => PROGRESS.eufte.sessions);
  const texte = 'Brouillon de test : note pour le directeur général </textarea> « guillemets » & accents éèà.';
  await p.fill('#essayArea', texte);
  ok('EUFTE : compteur de mots mis à jour', await E(() => /^\d+ mots$/.test(document.getElementById('wc').textContent) && document.getElementById('wc').textContent !== '0 mots'));
  await attendre(() => window.storage.get('epso-eufte-draft').then(r => { window.__d = r && r.value; return !!window.__d; }) && window.__d);
  await p.click('#startTimer');
  await attendre(() => document.getElementById('timerDisp').textContent !== '40:00');
  const t1 = await E(() => document.getElementById('timerDisp').textContent);
  ok('EUFTE : le chrono décompte', /^39:5\d$/.test(t1), t1);
  await p.reload();
  await attendre(() => typeof goTo === 'function' && document.getElementById('tabNav').children.length > 0);
  await E(() => CURRENT !== 'eufte' && goTo('eufte'));
  await attendre(() => document.getElementById('essayArea') && document.getElementById('essayArea').value);
  ok('EUFTE : brouillon conservé après rechargement', await E(t => document.getElementById('essayArea').value === t, texte));
  ok('EUFTE : compteur de mots recalculé', await E(() => document.getElementById('wc').textContent !== '0 mots'));
  await attendre(a => document.getElementById('timerDisp').textContent < a, t1);
  ok('EUFTE : le chrono continue après rechargement', true);
  await p.click('#finishBtn');
  await attendre(() => !document.getElementById('finishBtn'));
  ok('EUFTE : fin de session comptée', await E(() => PROGRESS.eufte.sessions) === s0 + 1);
  ok('EUFTE : aucune erreur JS', errs.length === 0, errs.join(' | '));
  await ctx.close();
});

/* ---------- 4. Préférences mémorisées ---------- */
await essayer(t, 'préférences', async () => {
  const { ctx, p, errs, E, attendre } = await ouvrir(b, { viewport: { width: 390, height: 844 } });
  await E(() => goTo('euknow'));
  await attendre(() => document.querySelector('[data-p2l="fr"]'));
  await p.click('[data-p2l="fr"]');
  await E(() => goTo('params'));
  await attendre(() => document.querySelector('#app [data-th="dark"]'));
  await p.click('#app [data-th="dark"]');
  await attendre(() => document.documentElement.getAttribute('data-theme') === 'dark');
  ok('préférences : thème sombre appliqué et enregistré', await E(() => localStorage.getItem('epso-theme') === 'dark'));
  await p.reload();
  await attendre(() => typeof goTo === 'function' && document.getElementById('tabNav').children.length > 0);
  ok('préférences : thème conservé après rechargement', await E(() => document.documentElement.getAttribute('data-theme') === 'dark' && THEME === 'dark'));
  ok('préférences : langue de la partie 2 conservée (français)', await E(() => P2_LANG === 'fr' && localStorage.getItem('epso-p2-lang') === 'fr'));
  await E(() => goTo('digital'));
  await attendre(() => document.querySelector('[data-p2l="fr"]'));
  ok('préférences : le sélecteur de langue reflète le choix sur un autre onglet', await E(() => document.querySelector('[data-p2l="fr"]').classList.contains('on') && !document.querySelector('[data-p2l="en"]').classList.contains('on')));
  await E(() => goTo('params'));
  await p.click('#app [data-th="auto"]');
  ok('préférences : retour au thème automatique', await E(() => !document.documentElement.hasAttribute('data-theme') && localStorage.getItem('epso-theme') === 'auto'));
  ok('préférences : aucune erreur JS', errs.length === 0, errs.join(' | '));
  await ctx.close();
});

/* ---------- 5. prochaineEtape() selon la date ---------- */
await essayer(t, 'prochaine étape', async () => {
  const { ctx, E, errs } = await ouvrir(b, { viewport: { width: 390, height: 844 } });
  const cas = [
    ['2026-03-01', /Prochaine étape · dans 9 jours/, /Candidature/],
    ['2026-03-10', /Prochaine étape · aujourd'hui/, /Candidature/],
    ['2026-03-11', /Prochaine étape · dans 203 jours/, /Diplôme délivré/],
    ['2026-10-19', /Prochaine étape · aujourd'hui/, /Lettre d'invitation/],
    ['2026-10-20', /Prochaine étape · en cours · se termine dans 17 jours/, /Vérification technique/],
    ['2026-11-06', /Prochaine étape · en cours · dernier jour/, /Vérification technique/],
    ['2026-11-07', /Prochaine étape · dans 2 jours/, /Partie 1 à distance/],
    ['2026-11-08', /Prochaine étape · demain/, /Partie 1 à distance/],
    ['2026-11-10', /Prochaine étape · en cours · se termine dans 3 jours/, /Partie 1 à distance/],
    ['2026-11-13', /Prochaine étape · en cours · dernier jour/, /Partie 1 à distance/],
    ['2026-11-14', null, null],
    ['2027-06-01', null, null],
  ];
  for (const [date, rQuand, rTitre] of cas) {
    const h = await E(d => {
      window.jourLocal = () => d;
      document.getElementById('app').innerHTML = '';
      renderDashboard();
      return prochaineEtape();
    }, date);
    const txt = h.replace(/<[^>]+>/g, '|');
    if (!rQuand) ok('prochaineEtape(' + date + ') : aucune carte après la dernière étape datée', h === '', txt);
    else ok('prochaineEtape(' + date + ')', rQuand.test(txt) && rTitre.test(txt), txt.slice(0, 160));
    if (rQuand) ok('accueil au ' + date + ' : la carte est rendue', await E(() => /Prochaine étape/.test(document.getElementById('app').innerText)));
    else ok('accueil au ' + date + ' : pas de carte « Prochaine étape »', await E(() => !/Prochaine étape/.test(document.getElementById('app').innerText)));
  }
  ok('prochaine étape : aucune erreur JS', errs.length === 0, errs.join(' | '));
  await ctx.close();
});

/* ---------- 6. Examen blanc TAO, partie 1, et outils ---------- */
await essayer(t, 'examen TAO', async () => {
  const { ctx, p, errs, E, W, attendre } = await ouvrir(b, { viewport: { width: 1280, height: 900 } });
  const clic = sel => E(s => document.querySelector(s).click(), sel);
  const dlgFin = () => E(() => { const bs = document.querySelectorAll('.tao-dlg [data-b]'); bs[bs.length - 1].click(); });
  const att0 = await E(() => ['verbal', 'numeric', 'abstract'].map(k => PROGRESS[k].att));
  const nEx0 = await E(() => JSON.parse(localStorage.getItem('epso-examens') || '[]').length);

  await E(() => goTo('dashboard'));
  await attendre(() => document.getElementById('examP1'));
  await p.click('#examP1');
  await attendre(() => document.getElementById('taoGo'));
  ok('TAO : page d\'instructions de la partie 1', await E(() => /partie 1 sur 3/.test(document.querySelector('.tao-instr .eyebrow').textContent) && !!document.getElementById('taoCd') && document.querySelector('.tao-instr').innerText.length > 300));
  await p.screenshot({ path: OUT + '/tao_instructions.png' });
  await p.click('#taoGo');
  await attendre(() => document.getElementById('taoTmr') && document.getElementById('taoPassage'));
  ok('TAO : démarrage, minuteur de 35:00 et texte affiché', await E(() => /^3[45]:\d\d$/.test(document.getElementById('taoTmr').textContent) && document.querySelectorAll('.tao-opt').length === 4 && document.querySelectorAll('.tao-nav .tao-n').length === 20));
  ok('TAO : aucun défilement horizontal', await E(() => document.documentElement.scrollWidth <= innerWidth));

  // navigation, réponse, signet, vue d'ensemble
  await clic('.tao-opt');
  await attendre(() => document.querySelector('.tao-n.cur.rep'));
  ok('TAO : réponse enregistrée (case de navigation « répondue »)', true);
  await clic('#taoNext');
  await attendre(() => document.querySelector('.tao-id span').textContent.includes('question 2'));
  ok('TAO : « Suivante » passe à la question 2', true);
  await clic('#taoFlag');
  await attendre(() => document.querySelector('.tao-n.flag') && document.getElementById('taoFlag').getAttribute('aria-pressed') === 'true');
  ok('TAO : signet posé', await E(() => document.querySelectorAll('.tao-n.flag').length === 1 && /Marquée/.test(document.getElementById('taoFlag').textContent)));
  await clic('#taoPrev');
  await attendre(() => document.querySelector('.tao-id span').textContent.includes('question 1 sur'));
  ok('TAO : « Précédente » revient à la question 1', await E(() => document.getElementById('taoPrev').disabled));
  await clic('#taoOv');
  await attendre(() => document.querySelector('.tao-dlg .tao-ov-grid'));
  const ov = await E(() => document.querySelector('.tao-dlg').innerText);
  ok('TAO : vue d\'ensemble (1 réponse, 1 marquée)', /1 réponse sur 20/.test(ov) && /Marquées\D*\(1\)/.test(ov) && /Q2/.test(ov), ov.slice(0, 200));
  await clic('.tao-dlg .tao-ov-grid [data-q="4"]');
  await attendre(() => document.querySelector('.tao-id span').textContent.includes('question 5 sur') && !document.querySelector('.tao-dlg'));
  ok('TAO : la vue d\'ensemble mène à la question choisie', true);
  await clic('.tao-n[data-q="0"]');
  await attendre(() => document.querySelector('.tao-id span').textContent.includes('question 1 sur'));

  // --- outils ---
  const outil = d => E(d => document.querySelector('.tao-tools [data-t="' + d + '"]').click(), d);
  // calculatrice
  await outil('calc');
  await attendre(() => document.getElementById('calcIn'));
  await p.fill('#calcIn', '0.1+0.2'); await p.press('#calcIn', 'Enter');
  ok('calculatrice : 0.1+0.2 = 0.3', await E(() => document.getElementById('calcIn').value === '0.3' && document.querySelectorAll('.calc-h').length === 1), await E(() => document.getElementById('calcIn').value));
  await p.fill('#calcIn', '0,5+1'); await p.press('#calcIn', 'Enter');
  ok('calculatrice : la virgule est refusée avec un message', await E(() => /point/.test(document.getElementById('calcMsg').textContent) && document.getElementById('calcIn').value === '0,5+1'));
  await p.fill('#calcIn', ''); await p.press('#calcIn', ',');
  ok('calculatrice : la touche virgule est bloquée', await E(() => document.getElementById('calcIn').value === '' && /point/.test(document.getElementById('calcMsg').textContent)));
  await clic('.calc-keys [data-k="C"]');
  for (const k of ['7', '×', '6', '=']) await E(k => document.querySelector('.calc-keys [data-k="' + k + '"]').click(), k);
  ok('calculatrice : touches 7 × 6 = 42', await E(() => document.getElementById('calcIn').value === '42'), await E(() => document.getElementById('calcIn').value));
  await clic('#taoCalc .tao-x');
  ok('calculatrice : la fenêtre se ferme', await E(() => document.getElementById('taoCalc').classList.contains('hidden')));

  // surligneur
  await outil('hl');
  await attendre(() => document.querySelector('.tao-hlbar'));
  await E(() => {
    const z = document.getElementById('taoPassage'), tw = document.createTreeWalker(z, NodeFilter.SHOW_TEXT);
    let n; while ((n = tw.nextNode())) if (n.nodeValue.trim().length > 30) break;
    const r = document.createRange(); r.setStart(n, 0); r.setEnd(n, 20);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
  });
  await clic('.tao-hlbar [data-c="jaune"]');
  await attendre(() => document.querySelector('#taoTexte mark.tao-hl.hl-jaune'));
  ok('surligneur : le texte sélectionné est surligné en jaune', await E(() => document.querySelector('#taoTexte mark.hl-jaune').textContent.length > 5));
  await clic('.tao-hlbar [data-c="gomme"]');
  await attendre(() => document.getElementById('taoTexte').classList.contains('gomme'));
  await clic('#taoTexte mark.tao-hl');
  await attendre(() => !document.querySelector('#taoTexte mark.tao-hl'));
  ok('surligneur : la gomme retire le surlignage', true);
  await E(() => {
    const z = document.getElementById('taoPassage'), tw = document.createTreeWalker(z, NodeFilter.SHOW_TEXT);
    let n; while ((n = tw.nextNode())) if (n.nodeValue.trim().length > 30) break;
    const r = document.createRange(); r.setStart(n, 0); r.setEnd(n, 15);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
  });
  await clic('.tao-hlbar [data-c="rose"]');
  await attendre(() => document.querySelector('#taoTexte mark.hl-rose'));
  await clic('.tao-hlbar [data-c="tout"]');
  await attendre(() => !document.querySelector('#taoTexte mark.tao-hl'));
  ok('surligneur : couleur rose puis « Tout effacer »', true);
  await outil('hl');
  await attendre(() => !document.querySelector('.tao-hlbar'));
  ok('surligneur : la barre se referme', true);

  // guide de lecture
  await outil('lr');
  await attendre(() => document.getElementById('taoLR'));
  ok('guide de lecture : bande affichée, reste de l\'écran grisé', await E(() => document.body.classList.contains('tao-lr') && !!document.querySelector('#taoLR .lr-bande') && document.querySelector('#taoLR .lr-haut').offsetHeight > 0));
  const y0 = await E(() => document.querySelector('#taoLR .lr-bande').offsetTop);
  const bx = await p.locator('#taoLR .lr-depl').boundingBox();
  await p.mouse.move(bx.x + bx.width / 2, bx.y + bx.height / 2); await p.mouse.down(); await p.mouse.move(bx.x + bx.width / 2, bx.y + 120, { steps: 4 }); await p.mouse.up();
  ok('guide de lecture : la bande se déplace', await E(() => document.querySelector('#taoLR .lr-bande').offsetTop) > y0 + 50);
  await outil('lr');
  await attendre(() => !document.getElementById('taoLR'));
  ok('guide de lecture : se retire', await E(() => !document.body.classList.contains('tao-lr')));

  // élimination et masquage
  await outil('rep');
  await attendre(() => document.getElementById('optElim'));
  await E(() => { const c = document.getElementById('optElim'); c.checked = true; c.dispatchEvent(new Event('change')); });
  await attendre(() => document.querySelectorAll('.tao-ob[data-e]').length === 4);
  await clic('.tao-ob[data-e="2"]');
  await attendre(() => document.querySelectorAll('.tao-opt.elim').length === 1);
  ok('élimination : une proposition barrée', true);
  await E(() => { const c = document.getElementById('optMasq'); c.checked = true; c.dispatchEvent(new Event('change')); });
  await attendre(() => document.querySelectorAll('.tao-ob[data-m]').length === 4);
  await clic('.tao-ob[data-m="3"]');
  await attendre(() => document.querySelectorAll('.tao-opt.masq').length === 1);
  ok('masquage : une proposition grisée', true);
  await clic('.tao-ob[data-m="3"]'); await clic('.tao-ob[data-e="2"]');
  await attendre(() => !document.querySelector('.tao-opt.masq') && !document.querySelector('.tao-opt.elim'));
  ok('élimination et masquage : un second clic rétablit', true);
  await E(() => { const d = document.querySelector('.tao-dlg [data-b]'); if (d) d.click(); });

  // accessibilité
  await outil('acc');
  await attendre(() => document.getElementById('taoAcc') && document.querySelector('#accCorps [data-th]'));
  await clic('#accCorps [data-th="sombre"]');
  await attendre(() => document.body.classList.contains('tao-th-sombre'));
  ok('accessibilité : thème « fond sombre » appliqué', true);
  await clic('#accCorps [data-r="fs"][data-d="1"]');
  await attendre(() => /font-size/.test(document.getElementById('taoAccStyle').textContent));
  ok('accessibilité : taille de police', true);
  await clic('#accCorps [data-cur="1"]');
  await attendre(() => /cursor/.test(document.getElementById('taoAccStyle').textContent));
  ok('accessibilité : curseur agrandi', true);
  await clic('#accReset');
  await attendre(() => !document.body.classList.contains('tao-th-sombre') && !document.getElementById('taoAccStyle').textContent);
  ok('accessibilité : « Tout rétablir »', true);
  await clic('#taoAcc .tao-x');

  // bloc-notes
  await outil('notes');
  await attendre(() => document.getElementById('spZone'));
  await clic('.sp-outils [data-o="forme"]');
  let z = await p.locator('#spZone').boundingBox();
  await p.mouse.move(z.x + 20, z.y + 20); await p.mouse.down(); await p.mouse.move(z.x + 120, z.y + 90, { steps: 4 }); await p.mouse.up();
  ok('bloc-notes : un rectangle tracé', await E(() => document.querySelectorAll('#spZone svg g.sp-it rect.sp-vis').length === 1 && +document.querySelector('#spZone rect.sp-vis').getAttribute('width') > 50));
  await clic('.sp-outils [data-o="pin"]');
  await p.mouse.move(z.x + 30, z.y + 120); await p.mouse.down(); await p.mouse.move(z.x + 90, z.y + 140, { steps: 5 }); await p.mouse.up();
  ok('bloc-notes : un tracé au pinceau', await E(() => document.querySelectorAll('#spZone svg g.sp-it path.sp-vis').length === 1));
  await clic('.sp-outils [data-o="txt"]');
  await p.mouse.click(z.x + 150, z.y + 40);
  await attendre(() => document.querySelector('#spZone .sp-txt'));
  await attendre(() => document.activeElement && document.activeElement.classList.contains('sp-txt'));
  await p.keyboard.type('memo');
  ok('bloc-notes : un texte saisi', await E(() => document.querySelector('#spZone .sp-txt').textContent === 'memo'), await E(() => document.querySelector('#spZone .sp-txt').textContent));
  await clic('.sp-outils [data-o="eff"]');
  await p.mouse.click(z.x + 70, z.y + 20);
  await attendre(() => document.querySelectorAll('#spZone svg g.sp-it rect').length === 0);
  ok('bloc-notes : la gomme efface un tracé', true);
  await clic('#taoNotes .tao-x');

  // zoom
  await outil('zp'); await outil('zp');
  await attendre(() => document.getElementById('taoQ').style.zoom === '1.2');
  ok('zoom : + + = 1,2', true);
  await outil('zm'); await outil('zm'); await outil('zm'); await outil('zm');
  await attendre(() => document.getElementById('taoQ').style.zoom === '0.8');
  ok('zoom : − − − − = 0,8 (minimum)', true);
  await outil('zm');
  ok('zoom : borné à 0,8', await E(() => document.getElementById('taoQ').style.zoom === '0.8'));
  await outil('zp'); await outil('zp');

  // partie 1 : réponses à quelques questions, puis soumission
  for (let i = 0; i < 3; i++) { await clic('.tao-opt'); await clic('#taoNext'); await attendre(i => document.querySelector('.tao-n.cur').dataset.q == i + 1, i); }
  await clic('#taoSub');
  await attendre(() => document.querySelector('.tao-dlg'));
  ok('TAO : soumission → avertissement avec le bon nombre de questions sans réponse', await E(() => {
    const manque = 20 - document.querySelectorAll('.tao-nav .tao-n.rep').length;
    return manque > 0 && /Questions sans réponse/.test(document.querySelector('.tao-dlg h3').textContent) && new RegExp('\\b' + manque + '\\b').test(document.querySelector('.tao-dlg').innerText);
  }), await E(() => document.querySelector('.tao-dlg').innerText));
  await p.screenshot({ path: OUT + '/tao_soumission.png' });
  await clic('.tao-dlg [data-b="0"]');
  await attendre(() => !document.querySelector('.tao-dlg'));
  await clic('#taoSub'); await attendre(() => document.querySelector('.tao-dlg')); await dlgFin();
  await attendre(() => document.getElementById('taoGo') && /partie 2 sur 3/.test(document.querySelector('.tao-instr .eyebrow').textContent));
  ok('TAO : partie 2 (numérique) proposée après la soumission', true);
  await clic('#taoGo');
  await attendre(() => document.getElementById('taoTmr') && document.querySelectorAll('.tao-nav .tao-n').length === 10);
  ok('TAO : partie 2 de 10 questions', await E(() => /^(19|20):\d\d$/.test(document.getElementById('taoTmr').textContent) && !!document.querySelector('.qcm-question')));
  await outil('calc'); await attendre(() => document.getElementById('taoCalc') && !document.getElementById('taoCalc').classList.contains('hidden'));
  ok('TAO : calculatrice disponible en partie numérique', true);
  await clic('#taoCalc .tao-x');
  for (let i = 0; i < 2; i++) { await clic('.tao-opt'); await clic('#taoNext'); await attendre(i => document.querySelector('.tao-n.cur').dataset.q == i + 1, i); }
  await clic('#taoSub'); await attendre(() => document.querySelector('.tao-dlg')); await dlgFin();
  await attendre(() => document.getElementById('taoGo') && /partie 3 sur 3/.test(document.querySelector('.tao-instr .eyebrow').textContent));
  await clic('#taoGo');
  await attendre(() => document.getElementById('taoTmr') && document.querySelectorAll('.abs-opt').length >= 5);
  ok('TAO : partie 3 (abstrait) : figures dessinées', await E(() => document.querySelectorAll('.abs-opt svg').length >= 5 && document.querySelectorAll('.tao-nav .tao-n').length === 10));
  await clic('.abs-opt');
  await clic('#taoSub'); await attendre(() => document.querySelector('.tao-dlg')); await dlgFin();
  await attendre(() => document.querySelector('.tao-res'));
  const bilan = await E(() => document.querySelector('.tao-bilan').innerText);
  ok('TAO : correction affichée avec le bilan des trois parties', /Verbal : \d+\/20/.test(bilan) && /Numérique : \d+\/10/.test(bilan) && /abstrait : \d+\/10/.test(bilan), bilan);
  await E(() => { document.querySelector('details.tao-rev').open = true; });
  ok('TAO : correction détaillée dépliable', await E(() => document.querySelector('details.tao-rev').innerText.length > 500));
  await p.screenshot({ path: OUT + '/tao_correction.png', fullPage: true });
  const att1 = await E(() => ['verbal', 'numeric', 'abstract'].map(k => PROGRESS[k].att));
  ok('TAO : PROGRESS mis à jour (20 + 10 + 10 questions)', att1[0] - att0[0] === 20 && att1[1] - att0[1] === 10 && att1[2] - att0[2] === 10, att0 + ' → ' + att1);
  ok('TAO : l\'examen est ajouté à l\'historique', await E(() => JSON.parse(localStorage.getItem('epso-examens') || '[]').length) === nEx0 + 1);
  ok('TAO : plus aucune fenêtre d\'outil après la correction', await E(() => !document.querySelector('.tao-win') && !document.getElementById('taoLR') && !document.body.classList.contains('tao-on')));
  await clic('#taoBack');
  await attendre(() => CURRENT === 'dashboard' && !document.querySelector('.tao-res'));
  ok('TAO : « Retour » ramène à l\'accueil', true);
  ok('TAO : aucune erreur JS', errs.length === 0, errs.join(' | '));
  await ctx.close();
});

await t.finir(b);
