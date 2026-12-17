# The Lost Castle — plan (opus-5.5-medium-2)

## Stack
- `index.html` + `style.css` + modules ES dans `js/`, Three.js r170 via CDN (import map jsdelivr).
- Un seul `WebGLRenderer` plein écran, partagé entre la scène du menu et la scène du jeu.
- Post-process : `EffectComposer` → `RenderPass` → `UnrealBloomPass` → `OutputPass` (tone mapping ACES).

## Fichiers
| fichier | rôle |
|---|---|
| `logo.svg` | logo blanc uni (silhouette de château + lune + titre), aussi inliné dans la page |
| `js/main.js` | renderer, boucle, transitions menu → jeu, HUD, fin de partie |
| `js/stone.js` | génération low-poly des murs de pierre en relief et des dalles (géométries fusionnées, couleurs par sommet, jitter déterministe) |
| `js/effects.js` | shaders : flamme, gemme, cercle runique, halo ; système de particules |
| `js/props.js` | assets : torche, autel, squelette, pilier, tonneau |
| `js/level.js` | carte en grille, construction du donjon, lumières, collisions, ligne droite |
| `js/gems.js` | gemmes flottantes (shader facetté + halo + étincelles + lumière), animation de collecte |
| `js/menu.js` | scène d'accueil : mur de pierre en relief éclairé par deux torches + lumière qui suit la souris |

## Gameplay
- Grille de cases de 2 m. Clic / tap sur une dalle → déplacement en ligne droite vers le **centre** de la case.
- Le trajet est validé (échantillonnage du segment avec rayon du joueur) : si un mur ou un objet bloque, le marqueur devient rouge et on ne bouge pas.
- Glisser (souris ou doigt) = tourner la tête ; clic court = se déplacer. Marqueur de case au survol.
- 3 gemmes : une dans chaque aile, une au-dessus de l'autel. Ramassage par proximité.
- HUD : 3 icônes de gemme + compteur. Fin : message « Bravo ! » + 3 gemmes 3D qui tournent devant la caméra, bouton « Rejouer ».

## Ambiance
- Fog exponentiel bleu nuit, hémisphère bleuté faible (lisibilité), torches chaudes qui scintillent avec ombres (cube shadow maps), lueurs rouges des gemmes, poussière en suspension, bloom.
