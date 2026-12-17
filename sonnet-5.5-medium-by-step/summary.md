# Summary – The Lost Castle (Sonnet 5.5, medium, par étapes)

## Chronométrage
- Départ (implémentation étape 1) : 2026-12-17 21:45:28
- Fin étape 1 : 2026-12-17 21:47:14
- Fin étape 6 (projet complet) : 2026-12-17 22:04:20

## Consommation de tokens (mesurée)
Source : champs `usage` du transcript de la session (61 appels API, dédoublonnés), de 21:42:44 à 22:05:53 (heure locale, incluant la phase de plan).

| Type | Tokens |
|---|---|
| Input (non cachés) | 136 |
| Cache écrit (cache creation) | 162 882 |
| Cache lu (cache read) | 7 191 407 |
| Output | 93 864 |
| **Total input (136 + cache écrit + cache lu)** | **7 354 425** |
| **Total input + output** | **7 448 289** |

Note : le cache lu domine car chaque appel relit le contexte accumulé ; les tokens « frais » réels sont ~163 k en entrée + ~94 k en sortie.

## Avancement
- [x] Étape 1 – Page d'accueil (logo SVG blanc, mur de pierre 3D en relief, torches, bouton Jouer, fondu vers l'écran de jeu placeholder)
- [x] Étape 2 – Moteur : vue FPS, grille 15x15 de dalles, clic/toucher bref = déplacement en ligne droite vers le centre de la dalle (borné à la salle), glisser = regarder autour, surbrillance de dalle (souris), marqueur de destination. Salle provisoire. Raccourci dev : /#game saute l'accueil.
- [x] Étape 3 – Donjon (js/dungeon.js) : murs de pierre, piliers, poutres, 6 torches vacillantes (4 avec ombres), autel + bougies + bannières, squelette low poly + épée, barils/caisses/gravats, poussières, obstacles (cases bloquées, le trajet s'arrête avant).
- [x] Étape 4 – Gemmes (js/gems.js) : 3 gemmes rouges flottantes (shader : facettes, tourbillon interne, éclats, fresnel), halo, étincelles orbitales, lumière rouge ; collecte par proximité (1,4) avec envol + flash + explosion de particules + onde de choc ; HUD (3 icônes + compteur). Événement `lostcastle:win` à la 3e gemme. Raccourci dev : /#game@x,z.
- [x] Étape 5 – Fin (js/victory.js) : 1,6 s après la 3e gemme, écran « Bravo ! » (titre animé), 3 gemmes à shader qui rebondissent à l'apparition puis flottent/tournent, rayons de lumière, étincelles, confettis lumineux, bouton « Rejouer » (redémarre le donjon). Raccourci dev : /#win.
- [x] Étape 6 – Polish : js/quality.js (mobile/tactile : DPR ≤ 1,5, 2 torches avec ombres 256px, pas de lumière par bougie, ombres PCF simples), indice de départ qui disparaît seul, résolution des obstacles, nettoyage des ressources (dispose) à chaque rejeu. Bloom post-process volontairement non ajouté (coût mobile) : halos additifs + sprites à la place.

## Notes
- Vérifié en capture headless (desktop 1280x800 + mobile 390x800) : rendu OK, pas d'erreur console. Transition « Jouer » non testée visuellement.
- Lancer : `python3 -m http.server` dans ce dossier, puis ouvrir http://localhost:8000.

## Tests réalisés (Chromium headless, rendu logiciel)
- Test de bout en bout piloté par DevTools : clic sur une dalle -> destination = centre de dalle, arrivée exacte ; collecte des 3 gemmes (compteur 1, 2, 3) ; écran « Bravo » affiché ; « Rejouer » remet compteur et position à zéro ; aucune exception JS.
- Captures desktop (1280x800) et mobile (390x800) pour accueil, jeu, collecte, Bravo.
- Non testé : appareil tactile réel, performances sur GPU mobile réel.

## Fichiers
index.html, css/style.css, assets/logo.svg, js/{main,home,textures,game,dungeon,gems,victory,quality}.js
Raccourcis dev : /#game, /#game@x,z, /#win ; window.__lc expose la caméra pour les tests.
