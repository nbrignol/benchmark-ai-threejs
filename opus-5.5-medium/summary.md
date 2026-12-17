# The Lost Castle — summary (opus-5.5-medium)

| | |
|---|---|
| Modèle | Claude Opus 5.5 (`claude-opus-5-5`), effort medium |
| Début | 2026-12-17 19:00:56 |
| Fin | 2026-12-17 19:11:52 |
| Durée | ~11 min |
| Tokens (estimation) | ~35 k tokens en sortie, ~1,2 M tokens en entrée cumulés sur ~35 appels d'outils (majoritairement en cache). Valeur exacte non accessible depuis la session : à vérifier avec `/cost`. |

## Lancer
```
cd opus-5.5-medium && python3 -m http.server 8000
# puis http://localhost:8000
```
Raccourcis de debug : `?play` (passe l'accueil), `?play&at=x,z,yaw` (place le joueur), `?play&win` (écran Bravo).

## Structure
- `index.html` — écrans (accueil, jeu, HUD, Bravo), import map Three.js r160 (jsDelivr), logo SVG inline.
- `logo.svg` — logo blanc uni : château à 3 tours, fanion, lune, étoiles, « THE LOST » + « CASTLE » (Cinzel / Cinzel Decorative), ornement en forme de gemme.
- `style.css` — fondus, bouton médiéval, HUD avec emplacements de gemmes, écran Bravo.
- `js/textures.js` — textures procédurales sur canvas (pierres, dalles, bois) + normal maps calculées à partir d'une height map.
- `js/menu.js` — fond d'accueil : mur de pierre en relief (displacement + normal map) éclairé par une lumière chaude vacillante qui suit la souris.
- `js/level.js` — donjon 15×13 en grille ASCII : murs instanciés, sol, plafond, poutres, torches, bannières, piliers, gravats, autel, squelettes, gemmes.
- `js/assets.js` — modèles low-poly en primitives : torche murale + flamme animée, autel avec bougies, squelette, pilier, bannière, gravats.
- `js/gems.js` — gemme taillée (lathe à 8 facettes) avec ShaderMaterial (facettes par dérivées, fresnel, bandes magiques, scintillement), halo, étincelles en orbite, lumière ; animation de collecte (montée, rotation, gonflement, implosion, gerbe de particules).
- `js/player.js` — vue FPS, clic/tap sur une dalle → déplacement en ligne droite jusqu'au centre de la case (arrêt à la dernière case libre si un obstacle coupe la ligne), glisser pour regarder, marqueur de case survolée.
- `js/fx.js` — bloom (UnrealBloomPass), vignette, poussière flottante.
- `js/victory.js` — écran Bravo : 3 gemmes qui apparaissent avec rebond et dansent en orbite, gerbes, braises.

## Choix techniques
- Ombres PCF soft sur l'autel et 3 torches ; les lumières et les objets étant statiques, les shadow maps sont calculées une seule fois (`shadowMap.autoUpdate = false`) pour rester fluide sur mobile.
- Lueur « lanterne » froide autour du joueur + hémisphère bleuté : sombre mais lisible, en contraste avec les torches orangées.
- Collecte d'une gemme quand le joueur arrive à une case (ou adjacent pour celle de l'autel) ; une icône vole jusqu'au compteur du HUD.
- Vérifié par captures headless (Chromium/SwiftShader) : accueil, couloir de départ, autel, squelette, écran Bravo. Le parcours complet à la souris/au doigt n'a pas été joué dans un vrai navigateur.
