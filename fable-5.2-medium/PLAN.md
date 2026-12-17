# The Lost Castle — plan (Fable 5.2 · effort medium)

## Fichiers
- `index.html` — page unique : CSS, HUD, écrans et tout le code du jeu (module ES inline, pour fonctionner aussi en `file://`).
- `logo.svg` — logo blanc uni, lettres dessinées en tracés (aucune police externe).
- `PLAN.md`, `summary.md`.

## Technique
- Three.js r170 via CDN (importmap jsDelivr) + EffectComposer (bloom + tone mapping ACES).
- Aucune texture ni asset externe : tout est en géométrie low poly, `flatShading`, couleurs par instance.
- Ombres : 6 torches (PointLight) + un puits de lune (SpotLight). Le décor étant statique, les shadow maps ne sont calculées qu'une fois.

## Accueil
- Scène 3D dédiée : mur de vraies pierres biseautées (InstancedMesh) en relief, deux torches animées, une lueur qui suit le pointeur.
- Logo SVG en fondu, puis bouton « Jouer ». Clic → fondu au noir → jeu.

## Jeu
- Grille 13 × 12, cases de 2 m, une dalle par case.
- Clic / tap sur une dalle visible : déplacement en ligne droite jusqu'au centre de la dalle, si la ligne est libre (sinon marqueur rouge). Glisser : regarder autour.
- Assets : murs en pierres, dalles, piliers, torches (flamme shader + braises), autel sous un puits de lumière, squelette et son épée, tonneaux, caisses, bannières.
- 3 gemmes rouges : shader à facettes (fresnel, scintillement interne), halo à rayons, cercle runique au sol, étincelles en orbite, lumière rouge.
- Collecte : la gemme vole vers le joueur, explosion d'étincelles, flash de lumière, compteur HUD animé, carillon.
- Fin : voile sombre, « Bravo ! » et les 3 gemmes en 3D qui apparaissent une à une, fontaine d'étincelles, bouton « Rejouer ».

## Vérification
- Test dans Chrome (bureau + émulation mobile) : menu, déplacement, collecte des 3 gemmes, écran de fin, console sans erreur.
