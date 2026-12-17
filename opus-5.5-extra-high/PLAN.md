# Plan — « The Lost Castle » (sous-dossier `opus-5.5-extra-high/`)

## Contexte
Benchmark : le même prompt ([todo.md](todo.md)) est lancé avec différents modèles/efforts, puis les résultats sont comparés.
Ce run (Opus 5.5, effort extra-high) doit produire le projet complet dans `opus-5.5-extra-high/` uniquement, **sans lire les autres sous-dossiers**.
Livrables imposés : le jeu, un plan écrit dans le sous-dossier, et `summary.md` (heure de début/fin + consommation de tokens).
Début : **2026-12-17 20:25:47**.

Le [index.html](index.html) racine affiche `<dossier>/logo.svg` dans une `<img>` et ouvre `<dossier>/index.html` → le logo doit être un fichier `logo.svg` autonome (sans police externe : une `<img>` SVG ne charge rien), et le point d'entrée `index.html`. Je ne modifie pas l'index racine.

## Choix techniques
- **Three.js r170 via CDN jsDelivr** + import map (`three`, `three/addons/`). Addons : `EffectComposer`, `RenderPass`, `UnrealBloomPass`, `ShaderPass`, `OutputPass`.
- **Doit marcher en `file://` comme via un serveur** : Chrome bloque les modules ES *locaux* en `file://`. Donc les fichiers `js/*.js` sont des scripts classiques (namespace global `LC`), et `main.js` charge Three + addons par `import()` dynamique depuis le CDN (CORS ok), puis expose `THREE` et démarre. Pas de build.
- Police UI : Google Fonts « Cinzel » (repli serif). Le logo, lui, n'utilise aucune police (lettres dessinées en tracés).
- Pointer Events unifiés souris/tactile, `touch-action: none`.
- Sons synthétisés en WebAudio (aucun fichier), avec un bouton couper le son : ambiance grave, pas, carillon de collecte, fanfare de victoire. Petit ajout hors cahier des charges, désactivable.

## Arborescence à créer
```
opus-5.5-extra-high/
  PLAN.md        ← ce plan (copié au démarrage de l'implémentation)
  summary.md     ← début/fin, durée, tokens estimés, résumé
  index.html     ← canvas, accueil, HUD, écran Bravo, voile de fondu, import map, scripts
  logo.svg       ← logo blanc uni
  css/style.css
  js/core.js     ← namespace LC, RNG à graine, easings, helpers géométrie (flat shading, couleurs par sommet)
  js/shaders.js  ← GLSL : gemme, flamme, halo, étincelles, rai de lune, passe vignette/étalonnage, starburst
  js/assets.js   ← assets low poly procéduraux (voir plus bas)
  js/level.js    ← carte ASCII + grille : marchable, A*, ligne de vue, lissage du chemin
  js/gems.js     ← classe Gem : flottement, collecte, mise en scène de la victoire
  js/world.js    ← construit la scène du donjon (murs, sol, plafond, props, lumières, poussière)
  js/menu.js     ← scène d'accueil (mur de pierre en relief éclairé par 2 torches, parallaxe)
  js/controls.js ← tap vs glisser, raycast, survol de dalle, déplacement, balancement de tête
  js/audio.js    ← synthé WebAudio
  js/ui.js       ← fondus, HUD, overlay Bravo
  js/main.js     ← bootstrap, renderer, composer, boucle, machine à états menu → jeu → victoire
```

## Logo (`logo.svg`)
- Tout en `fill="#fff"`, découpes (fenêtres, porte) en `fill-rule="evenodd"` pour laisser voir le fond.
- **Lettrage original dessiné en polygones** « pierre taillée » à facettes (cohérent avec le low poly) : glyphes T, H, E, L, O, S, C, A. Pas de `<text>` → rendu identique partout.
- Composition (viewBox large ~ 800×420) : silhouette de château (donjon + 2 tours à toits pointus, fanions, porte en arc) avec croissant de lune et étincelles ; « THE » petit encadré de filets et losanges ; « LOST CASTLE » en gros ; ornement inférieur avec un losange-gemme central.
- Génération via un petit script Node dans le scratchpad (glyphes définis en polygones → SVG), puis aperçu PNG (`qlmanage -t`) pour vérifier lisibilité et équilibre.

## Page d'accueil
- Fond = **scène Three.js** : mur de pierres individuelles en relief (InstancedMesh de blocs biseautés, jitter taille/profondeur/teinte), joints sombres, 2 torches animées à gauche/droite (lumière chaude qui vacille), contre-jour froid léger, poussières, bloom. Légère parallaxe caméra selon le pointeur.
- Logo en `<img>` : fondu d'entrée (opacité + léger flou/translation, ~2 s), `drop-shadow` CSS pour la lisibilité (le SVG reste blanc pur). Halo sombre radial derrière en CSS.
- Bouton « Jouer » (Cinzel, bordure pierre/or, lueur au survol, apparaît après le logo).
- Clic → voile noir en fondu → bascule sur la scène de jeu (déjà construite et précompilée avec `renderer.compile` pour éviter un à-coup) → fondu de sortie, HUD et aide apparaissent.
- Si le CDN ne répond pas : message d'erreur lisible.

## Le jeu
### Niveau (`level.js`)
Carte ASCII ~21×17 cases, 1 case = 1 dalle = 2 m, plafond à 4 m, œil à 1,6 m. Légende : `#` mur, `.` sol, `@` départ, `G` gemme, `A` autel (+ gemme au-dessus), `P` pilier, `S` squelette, `B`/`C` tonneau/caisse, `t` mur portant une torche (orientée vers la case de sol voisine), `r` gravats.
Pièces : salle de garde (départ, tonneaux, caisses) → couloir avec niche (squelette + gemme 1) → salle à piliers avec bannières (gemme 2) → crypte de l'autel éclairée par un rai de lune (gemme 3 au-dessus de l'autel).

### Déplacement (`controls.js`)
- Tap/clic court (< 6 px, < 350 ms) = déplacement ; glisser = regarder (lacet libre, tangage limité ±35°).
- Raycast sur les dalles → case cible. Le joueur va **en ligne droite** au **centre de la case**. Si la ligne droite traverse un coin de mur (test ligne de vue sur la grille avec rayon du joueur), repli A* + lissage → toujours des segments droits.
- Clic sur une case bloquée (autel, pilier…) ou sur une gemme → case marchable la plus proche.
- Survol de dalle à la souris (contour lumineux), marqueur animé sur la destination, rotation douce vers la direction de marche, balancement de tête, bruit de pas.
- FOV adapté au portrait mobile (FOV horizontal minimum).

### Assets low poly procéduraux (`assets.js`) — flat shading, couleurs par sommet
- **Mur de pierre** : blocs biseautés instanciés sur chaque face de mur, rangées décalées, teintes variées, base un peu plus sombre.
- **Sol** : une dalle biseautée par case (légères variations de hauteur/rotation/teinte, quelques fissures), joints visibles = la grille de jeu.
- **Plafond** : pierre sombre + poutres en bois.
- **Torche** : support en fer, manche bois, chiffon, flamme en couches avec shader animé (additif), braises, PointLight qui vacille.
- **Autel** : socle à marches, dalle sculptée, nappe rouge, bougies allumées.
- **Squelette au sol** : crâne arrondi « cartoon » (orbites, mâchoire), colonne, cage thoracique, bassin, membres ; un casque cabossé et une épée à côté — pas effrayant.
- Bonus décor : piliers, tonneaux, caisses, bannières déchirées, gravats, toiles d'araignée discrètes.

### Lumières, ombres, post-process
- `ACESFilmicToneMapping`, sRGB, `FogExp2` bleu-violet, HemisphereLight froide/chaude pour une ambiance sombre mais lisible.
- Torches : ~8–10 PointLights (distance limitée) ; 4–5 avec ombres. **Shadow maps statiques** (`shadowMap.autoUpdate = false`, un seul rendu après construction) : la géométrie ne bouge pas, seul l'intensité vacille → ombres riches à faible coût.
- SpotLight lunaire avec ombre dans la crypte + cône volumétrique (shader additif dégradé) + poussières dans le faisceau.
- Composer : RenderPass → UnrealBloomPass (seuil haut : flammes et gemmes seulement) → passe vignette/étalonnage léger → OutputPass. Pixel ratio plafonné (1,5 sur mobile), bloom demi-résolution.

### Gemmes (`gems.js` + `shaders.js`)
- Géométrie taille brillant low poly (couronne + pavillon), facettes plates.
- **ShaderMaterial** : couleur rubis profonde selon la normale de facette, reflets scintillants dépendants de la vue, liseré de Fresnel magenta/or, bande de lumière qui balaie la gemme, pulsation émissive (→ bloom).
- Halo billboard additif, particules d'étincelles en orbite (shader de points), PointLight rouge qui teinte le sol, cercle runique lumineux au sol sous la gemme.
- Animation idle : flottement + rotation.
- **Collecte** (rayon par gemme, plus grand pour celle de l'autel) : la gemme est aspirée vers le joueur en tournoyant, flash, explosion d'étincelles, onde de choc au sol, puis l'icône du HUD « pop » ; carillon.

### HUD & Bravo (`ui.js`)
- HUD : 3 emplacements de gemme (SVG) vides/pleins + « 0 / 3 », bouton son. Aide « Touchez une dalle pour avancer · glissez pour regarder » qui disparaît après le premier déplacement.
- Fin : voile sombre (quad attaché à la caméra), les **3 gemmes** reviennent devant la caméra et dansent (rotation, flottement déphasé, orbite), starburst animé derrière, pluie d'étincelles ; texte « Bravo ! » (Cinzel, dégradé or/blanc, lueur) + sous-titre + bouton « Rejouer » (réinitialise le niveau avec fondu). Disposition adaptée au portrait.

### Debug (pour mes vérifications)
Paramètres d'URL `?play` (saute l'accueil) et `?win` (déclenche la victoire) pour les captures d'écran.

## Vérification
1. `node --check` sur chaque fichier `js/*.js`.
2. Aperçu du logo en PNG (`qlmanage -t -s 1200`) et relecture visuelle.
3. Serveur local (`python3 -m http.server` dans le dossier) + captures Firefox headless (`--screenshot`, profil temporaire) de l'accueil, du jeu (`?play`) et de la victoire (`?win`) ; relecture des images. Vérifier aussi l'ouverture en `file://`.
4. Relecture : déplacement (centre de case, ligne droite, repli A*), collecte des 3 gemmes, compteur HUD, Bravo, Rejouer, comportement tactile (tap vs glisser).
5. Fin : `date` pour l'heure de fin, puis `summary.md` (durée, tokens estimés : taille des fichiers produits + lectures/échanges, en précisant que c'est une estimation ; `/cost` donne le chiffre exact).

Contraintes respectées : aucun commit, aucune suppression, rien hors de `opus-5.5-extra-high/` (le scratchpad sert aux scripts temporaires).
