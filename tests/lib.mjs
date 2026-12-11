/* Utilitaires communs aux tests Playwright de l'application. */
import { chromium, devices } from '/opt/node22/lib/node_modules/playwright/index.mjs';
import { fileURLToPath, pathToFileURL } from 'url';
import path from 'path';
import fs from 'fs';

export { chromium, devices };
export const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const APP_FICHIER = path.join(RACINE, 'epso_ad5_prep.html');
export const APP_URL = pathToFileURL(APP_FICHIER).href;
export const SORTIE = path.join(RACINE, 'tests', 'out');

/* Dossier de captures d'écran (créé à la demande, ignoré par git). */
export function dossierSortie(sous) {
  const d = sous ? path.join(SORTIE, sous) : SORTIE;
  fs.mkdirSync(d, { recursive: true });
  return d;
}

export const lancer = () => chromium.launch();

/* Ouvre une page dans un contexte neuf et collecte les erreurs JS
   (pageerror et console.error). Retourne des raccourcis :
   E(f, arg) = page.evaluate ; W(ms) = délai (à éviter) ;
   attendre(f, arg, timeout) = waitForFunction. */
export async function ouvrir(browser, { url = APP_URL, viewport, colorScheme, device, contexte = {}, aller = true } = {}) {
  const ctx = await browser.newContext({ ...(device ? devices[device] : {}), ...(viewport ? { viewport } : {}), ...(colorScheme ? { colorScheme } : {}), ...contexte });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  const E = (f, a) => p.evaluate(f, a);
  const W = ms => p.waitForTimeout(ms);
  const attendre = (f, a, timeout = 8000) => p.waitForFunction(f, a, { timeout });
  if (aller) {
    await p.goto(url);
    await attendre(() => typeof goTo === 'function' && document.getElementById('tabNav') && document.getElementById('tabNav').children.length > 0);
  }
  return { ctx, p, errs, E, W, attendre };
}

/* Série de vérifications : ok(nom, condition, détail), puis finir(). */
export function suite(titre) {
  const res = [];
  const ok = (nom, cond, detail) => { res.push([!!cond, nom, detail]); return !!cond; };
  const finir = async (...aFermer) => {
    for (const x of aFermer) { try { await x.close(); } catch (e) {} }
    let n = 0;
    res.forEach(([o, t, x]) => {
      if (o) n++;
      else console.log('✗ ' + t + (x !== undefined && x !== '' ? '  → ' + String(x).slice(0, 600) : ''));
    });
    console.log((titre ? titre + ' : ' : '') + n + ' / ' + res.length);
    if (n !== res.length) process.exitCode = 1;
    return n === res.length;
  };
  return { ok, finir, res };
}

/* Exécute une étape ; une exception compte comme un échec au lieu d'arrêter le script. */
export async function essayer(t, nom, f) {
  try { await f(); } catch (e) { const l = (String(e.stack).match(/tests\/[\w.]+:\d+/g) || []).find(x => !x.startsWith('tests/lib.mjs')) || '';
    t.ok(nom + ' (exception)', false, e.message.split('\n')[0] + ' @ ' + l); }
}
