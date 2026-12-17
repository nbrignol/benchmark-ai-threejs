# Plan — "The Lost Castle" (sous-dossier `opus-5.5-medium/`)

## Context
Benchmark de génération : le même prompt ([todo.md](todo.md)) est lancé avec différents modèles/efforts. Ici : créer le projet complet dans `opus-5.5-medium/` sans regarder les autres sous-dossiers. Livrer un mini-jeu web 3D Three.js (CDN), plein écran, contrôle souris/tactile, ambiance donjon médiéval cartoon low-poly, sombre mais lisible. Départ : **2026-12-17 19:00:56**.

## Fichiers à créer (tous dans `opus-5.5-medium/`)
- `plan.md` — copie de ce plan (premier fichier écrit à la sortie du plan mode).
- `index.html` — structure : écran d'accueil (logo SVG inline + bouton "Jouer"), canvas, HUD, écran "Bravo". Import map Three.js via CDN (unpkg/jsdelivr, `three@0.160` module + `addons`).
- `style.css` — plein écran, fondus (opacity transitions), bouton, HUD, overlay Bravo.
- `logo.svg` (et inline dans index) — logo blanc uni : titre "THE LOST CASTLE" en lettrage construit en paths/texte stylé (police serif médiévale via Google Fonts ex. *Cinzel Decorative*, converti/contourné en SVG), silhouette de château avec tours/créneaux au-dessus, ornements (épées/étoiles, bannière). Une seule couleur `#fff`.
- `js/main.js` — bootstrap, gestion des écrans, boucle de rendu.
- `js/menu.js` — fond d'accueil : petite scène Three.js séparée (ou shader plein écran) d'un mur de pierre en relief éclairé par une lumière chaude vacillante suivant légèrement la souris (normal map procédurale générée sur canvas).
- `js/textures.js` — textures procédurales via `CanvasTexture` (pierres, dalles, bois, + normal maps calculées à partir d'une height map).
- `js/level.js` — grille du donjon (tableau ASCII ~ 15×15 : `#` mur, `.` sol, `T` torche, `A` autel, `S` squelette, `G` gemme, `P` départ). Construit murs (box low-poly avec flatShading, pierres légèrement irrégulières), sol en dalles, plafond, piliers.
- `js/assets.js` — modèles low-poly en primitives Three.js : torche murale (support + bâton + flamme shader additive animée + PointLight vacillante avec ombres pour 2-3 d'entre elles), autel (pierre + bougies + gemme centrale/ lueur), squelette allongé (crâne, cage thoracique en torus/cylindres, os), éventuellement tonneaux/toiles d'araignée pour le décor.
- `js/gems.js` — gemme = `OctahedronGeometry`/icosaèdre étiré, `ShaderMaterial` custom : fresnel rouge, facettes internes, pulsation, scintillement ; halo sprite additif ; particules orbitales ; flottement + rotation ; PointLight rouge. Animation de collecte : envol vers la caméra + scale/flash + burst de particules + vol vers le compteur HUD.
- `js/player.js` — vue FPS : caméra à hauteur d'œil. Raycast clic/tap sur le sol → case cible = arrondi grille ; déplacement en ligne droite jusqu'au centre de la case (lerp/tween avec easing), rotation de la caméra vers la direction. Si chemin bloqué par un mur → arrêt à la dernière case libre sur la ligne (vérification DDA/échantillonnage). Regard : glisser (drag) souris/doigt pour tourner la tête (yaw, pitch limité) ; un clic court = déplacement. Indicateur de case survolée (dalle lumineuse). Collecte quand on passe à proximité d'une gemme.
- `js/fx.js` — post-processing : `EffectComposer` + `UnrealBloomPass` (gemmes/flammes qui brillent) + vignette ; poussière flottante (Points) ; brouillard exponentiel bleuté.
- `js/victory.js` — écran "Bravo" : overlay avec fondu, titre stylé, mini-renderer Three.js transparent affichant les 3 gemmes animées (rotation, orbite, pluie de particules), bouton "Rejouer".
- `summary.md` — heure de début/fin, consommation de tokens (estimation, la valeur exacte n'étant pas accessible depuis la session — l'utilisateur peut la compléter via `/cost`), choix techniques, structure.

## Rendu / ambiance
- `renderer.shadowMap` PCFSoft, `ACESFilmicToneMapping`, sRGB.
- Lumières : HemisphereLight bleu nuit faible + torches orange chaudes (castShadow sur les plus proches pour limiter le coût) + lumière rouge des gemmes + lueur de l'autel.
- Palette : pierre gris-bleu, flammes orange, gemmes rouge rubis. MeshStandardMaterial flatShading pour le low-poly.
- Pixel ratio plafonné à 2 ; perf mobile : bloom en demi-résolution.

## Contrôles
- Pointer events unifiés (souris + tactile). Seuil de distance pour distinguer tap/drag.
- `touch-action: none` sur le canvas.

## Verification
- Lancer `python3 -m http.server` dans `opus-5.5-medium/` (modules ES requièrent http) et ouvrir `http://localhost:8000`.
- Vérifier : fondu logo + bouton, fond mur en relief ; clic Jouer → fondu vers le jeu ; déplacement par clic au centre des cases, blocage par murs ; HUD 0/3 → 3/3 ; animation de collecte ; écran Bravo avec 3 gemmes animées ; test tactile via DevTools mode mobile.
- `node --check` sur chaque fichier JS pour la syntaxe.
- Noter l'heure de fin (`date`) dans `summary.md`.
