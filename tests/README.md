# Tests de l'application

Suite Playwright (Chromium) qui charge `epso_ad5_prep.html` directement depuis le disque.
Aucune installation : Playwright est pris dans `/opt/node22/lib/node_modules/playwright`.

## Lancer

```
node tests/run_all.mjs        # tous les scripts, en séquence, bilan et code de sortie global
node tests/regression.mjs     # un seul script
```

Chaque script affiche les vérifications en échec, puis un bilan « N / M », et sort avec un code non nul en cas d'échec.
Les captures d'écran vont dans `tests/out/` (ignoré par git). Environ 90 s pour la suite complète.

## Scripts

- `lib.mjs` : utilitaires communs (URL de l'app, lancement, collecte des erreurs JS, `suite`/`ok`/`finir`). Non lancé seul.
- `regression.mjs` : chaque onglet à 360, 390 et 1280 px, thèmes clair et sombre, sans erreur JS ni débordement ; moteurs de session (verbal, numérique examen et échauffement, abstrait examen et séries, quiz UE et numériques en anglais et français, EUFTE) ; PROGRESS ; langue et thème mémorisés ; `prochaineEtape()` selon la date ; examen blanc TAO partie 1 et ses outils (calculatrice, surligneur, guide de lecture, élimination/masquage, accessibilité, bloc-notes, zoom).
- `fuzz_num.mjs` : 200 tirages par famille de `NUM_SETS`, `mkNumericExam`, `mkNumericPool` (5 options distinctes, `c` valide, pas de NaN ni `[object`, explication).
- `fuzz_abs.mjs` : générateurs abstraits (`AX_FAMILLES`, `mkAbsExam`, `mkAbsSeries`) : options au rendu distinct, `c` valide, explication.
- `fuzz_mega.mjs` : 400 tirages par variante de la méga-révision (`MEGA`).
- `banques.mjs` : cohérence des banques écrites (verbal, quiz UE et numériques FR/EN, tâches EUFTE FR/EN, acronymes).
- `reprise.mjs` : reprise après rafraîchissement (sessions, examen TAO, bandeau, geste retour, EUFTE).
- `hors_ligne.mjs` : Service Worker et usage sans réseau ; démarre son propre serveur `python3 -m http.server` sur un port libre.
- `mega_ui.mjs` : interface de la méga-révision (express, bilan, reprise, version complète).
