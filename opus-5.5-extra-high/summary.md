# The Lost Castle — résumé du run

| | |
|---|---|
| Modèle / effort | Claude Opus 5.5 — extra-high |
| Début | 2026-12-17 20:25:47 |
| Fin | 2026-12-17 21:26:34 (correctif CDN inclus) |
| Durée | 1 h 00 min 47 s (première livraison à 21:17:45, soit 51 min 58 s, puis 8 min 49 s pour le correctif CDN) |
| Tokens (estimation) | ~85 k tokens générés (code, logo, plan, éditions, correctif CDN compris) ; contexte saturé une fois (une compaction), donc plusieurs millions de tokens d'entrée cumulés, cache compris. Chiffre exact : `/cost` dans la session. |
| Taille du projet | 183 Ko de sources, 4 047 lignes (HTML, CSS, JS) |

L'estimation de tokens est approximative : elle vient de la taille des fichiers produits et du volume des échanges. Seul `/cost` donne la valeur réelle.

## Lancer le jeu
- Ouvrir `index.html` (via un serveur local ou en `file://`). Three.js r170 est chargé depuis un CDN, donc il faut une connexion internet. Le jeu essaie jsDelivr, puis unpkg, puis esm.sh si un bloqueur de contenu ou une panne empêche le chargement.
- Aucune étape de build. Les scripts `js/*.js` sont des scripts classiques, et Three est chargé par `import()` dynamique.

## Contenu
- **Logo** (`logo.svg`) : lettrage original en polygones à facettes, silhouette de château, lune, étoiles et gemme. Entièrement en blanc `#fff`, sans police ni `<text>`.
- **Accueil** : mur de pierres en relief en 3D, éclairé par deux torches vacillantes, avec poussière et parallaxe au pointeur. Le logo apparaît en fondu, puis le bouton « Jouer ». Au clic, fondu vers le jeu.
- **Jeu** : vue FPS dans le donjon (carte 21×17, 1 case = 2 m).
  - Tap ou clic sur une dalle : déplacement en ligne droite jusqu'au centre de la case. Si un coin bloque, repli sur A* avec segments droits.
  - Glisser : regarder, avec inertie.
  - Survol de dalle, marqueur de destination, balancement de tête, sons de pas.
- **Assets low poly faits main** : murs en blocs biseautés, dalles, plafond à poutres, arches, torches (flamme en shader), autel avec nappe et bougies, deux squelettes cartoon (casque, épée), piliers, bannières, tonneaux, caisses, gravats, porte, rai de lune.
- **Lumière** : PointLights des torches, dont 6 avec ombres ; spot lunaire avec ombre. Ombres statiques (calculées une fois). Brouillard, tone mapping ACES, bloom, vignette et grain.
- **Gemmes** :
  - Rendu : shader à facettes, Fresnel, scintillement, bande lumineuse qui balaie la gemme, pulsation ; halo, étincelles en orbite, cercle runique au sol, colonne de lumière.
  - Collecte : la gemme est aspirée en spirale, puis flash, gerbe d'étincelles, onde de choc, carillon, et « pop » du compteur HUD.
- **Fin** : écran « Bravo ! » avec les 3 gemmes qui dansent devant un starburst et une pluie d'étincelles, et un bouton « Rejouer ».
- **Bonus** : sons synthétisés en WebAudio (ambiance, gouttes, pas, carillons, fanfare), avec un bouton pour couper le son (mémorisé).

## Paramètres de debug (URL)
`?play` (saute l'accueil), `?win` (victoire immédiate), `?at=x,z` (case de départ), `?yaw=deg`, `?pitch=deg`, `?noshadow`, `?nopost`, `?neutral` (tone mapping Neutral), `?cdn=0|1|2` (force la source de Three.js : jsDelivr, unpkg, esm.sh).

## Vérifications faites
- `node --check` sur tous les fichiers JS et validation de la carte (chemins, objets) avec Node.
- Captures WebGL en headless (Firefox) relues une à une : accueil, salles, autel, gemme en gros plan, écran de victoire.
- Partie complète scriptée : 3 gemmes ramassées, HUD à « 3 / 3 », écran Bravo affiché, aucune erreur JS.
- Test du tap simulé : la cible est posée, le joueur avance et arrive au centre de la case.

## Non vérifié visuellement
- Les deux derniers réglages n'ont pas été recapturés (l'outil de capture a été arrêté à la demande de l'utilisateur) :
  - voile de la victoire passé de 0.72 à 0.8 ;
  - contour de survol des dalles adouci (×0.85 au lieu de ×1.4).
- Affichage portrait/mobile et ouverture en `file://` : prévus dans le code, mais pas testés dans un navigateur.

## Correctif CDN (21:18 → 21:26, demandé par l'utilisateur, compté dans la durée)
- **Problème** : dans le navigateur de l'utilisateur, une extension bloquait `three.module.js` sur jsDelivr (`ERR_BLOCKED_BY_CLIENT`), et le jeu ne démarrait pas.
- **Correctif** :
  - l'import map est maintenant écrite au chargement à partir d'une liste de sources (jsDelivr, unpkg en version minifiée, esm.sh) ;
  - si Three ne se charge pas, la page se recharge avec la source suivante ;
  - le message d'erreur final cite tous les CDN et l'hypothèse d'un bloqueur.
- **Vérifié** :
  - présence et en-têtes CORS de tous les modules sur unpkg et esm.sh (curl) ;
  - avec esm.sh, le cœur et les addons partagent la même instance de Three ;
  - choix de la source selon `?cdn` et URL de rechargement (tests Node).
- **Pas encore vérifié** : la bascule dans un vrai navigateur avec le bloqueur.
