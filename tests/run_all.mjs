/* Lance tous les scripts tests/*.mjs (sauf lib.mjs et run_all.mjs) l'un après l'autre. */
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import path from 'path';
import fs from 'fs';

const dossier = path.dirname(fileURLToPath(import.meta.url));
const exclus = new Set(['lib.mjs', 'run_all.mjs']);
const scripts = fs.readdirSync(dossier).filter(f => f.endsWith('.mjs') && !exclus.has(f)).sort();
const debut = Date.now();
const bilans = [];

for (const s of scripts) {
  const t0 = Date.now();
  let sortie = '';
  const code = await new Promise(res => {
    const c = spawn(process.execPath, [path.join(dossier, s)], { cwd: dossier });
    c.stdout.on('data', d => { sortie += d; });
    c.stderr.on('data', d => { sortie += d; });
    c.on('close', res);
    c.on('error', e => { sortie += e.message; res(1); });
  });
  // « 43 / 45 » en fin de ligne, ou « 43/45 vérifications passées »
  const m = sortie.match(/(\d+) ?\/ ?(\d+)(?= vérifications|\s*$)/m);
  const duree = ((Date.now() - t0) / 1000).toFixed(1);
  bilans.push({ s, code, bilan: m ? m[0].trim() : '?', duree });
  if (code !== 0) console.log('--- ' + s + ' (échec) ---\n' + sortie.trim() + '\n');
  console.log((code === 0 ? '✓' : '✗') + ' ' + s.padEnd(18) + (m ? m[0].trim() : 'pas de bilan').padEnd(12) + duree + ' s');
}
const echecs = bilans.filter(b => b.code !== 0);
console.log('\n' + (scripts.length - echecs.length) + ' / ' + scripts.length + ' scripts réussis en ' + ((Date.now() - debut) / 1000).toFixed(0) + ' s');
process.exit(echecs.length ? 1 : 0);
