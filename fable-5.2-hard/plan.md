# The Lost Castle — plan

Modèle : Fable 5.2 · effort : high · dossier : `fable-5.2-hard/`

## 1. Objectif

Mini-jeu web 3D (Three.js via CDN, canvas plein écran, souris + tactile) :
écran d'accueil (logo SVG blanc + bouton « Jouer » sur un mur de pierre en relief éclairé),
puis un donjon low poly en vue FPS où l'on collecte 3 gemmes rouges magiques.
Ambiance : dessin animé médiéval-fantastique, sombre mais lisible.

## 2. Choix techniques

| Sujet | Choix | Pourquoi |
|---|---|---|
| Three.js | r170 en modules ES depuis jsDelivr (import map) | version récente, post-traitement disponible |
| Code du jeu | scripts classiques (`js/*.js`, espace de noms `LC`) chargés après le module d'amorçage | le jeu marche aussi en double-cliquant `index.html` (`file://` interdit les modules locaux) |
| Rendu | `EffectComposer` : rendu HDR → bloom → vignette/grain/flash → tone mapping ACES | lueur des gemmes et des flammes |
| Matériaux | `MeshLambertMaterial` à facettes + couleurs par sommet/instance, aucune image | style low poly, léger sur le GPU |
| Murs / dalles | `InstancedMesh` de vraies pierres taillées (relief géométrique) | relief réel sous les torches, peu de draw calls |
| Ombres | 3 lumières ponctuelles à ombres réaffectées aux torches les plus proches + spot « lune » avec cookie de vitrail | ombres partout où l'on regarde, coût fixe, aucun recompilage de shader |
| Sons | WebAudio procédural (ambiance, pas, gemmes, fanfare), bouton muet | aucun fichier externe |
| Polices | lettrage du logo et de « Bravo » tracé en chemins SVG (généré par script) ; Cinzel (Google Fonts) pour l'interface, avec repli serif | le logo reste autonome et identique partout |

## 3. Structure

```
fable-5.2-hard/
├── index.html        écrans (accueil, HUD, Bravo) + amorçage Three.js
├── logo.svg          logo blanc, une seule couleur
├── css/style.css
├── js/
│   ├── core.js       espace de noms, utilitaires, bruit, easing
│   ├── shaders.js    GLSL : gemme, aura, runes, flammes, poussière, post-traitement
│   ├── geometry.js   générateurs low poly (pierre taillée, fusion, couleurs)
│   ├── assets.js     torche, autel, squelette, piliers, arches, tonneaux, coffre…
│   ├── level.js      carte ASCII → monde, collisions, lumières
│   ├── gems.js       gemmes magiques, collecte, gemmes de victoire
│   ├── player.js     caméra FPS, clic sur dalle, déplacement en ligne droite
│   ├── menu.js       mur de pierre de l'accueil
│   ├── audio.js      sons procéduraux
│   ├── ui.js         HUD, écran Bravo, fondus
│   └── main.js       boucle, états, qualité adaptative
├── plan.md
└── summary.md
```

## 4. Accueil

- Scène 3D dédiée : mur de pierres taillées instanciées, deux torches qui vacillent (ombres),
  une lueur qui suit le pointeur pour faire vivre le relief, léger parallaxe de caméra.
- Logo affiché en fondu, bouton « Jouer » dessous.
- Clic sur « Jouer » : fondu au noir → scène du jeu → fondu d'ouverture. Le son démarre sur ce geste.

## 5. Jeu

**Déplacement.** Grille de cellules de 2 m, une dalle par cellule. Le pointeur vise une dalle
(rayon → plan du sol → cellule). Un repère lumineux indique la dalle visée : doré si on peut la
rejoindre en ligne droite, gris sinon. Au clic, le joueur glisse en ligne droite jusqu'au **centre**
de la dalle (accélération, freinage, balancement de tête). Glisser le pointeur ou le doigt fait
tourner le regard ; un clic sans glissement déplace.

**Niveau.** Carte ASCII d'un seul donjon, quatre espaces :
cachot de départ → couloir → salle des gardes (squelette, tonneaux, gemme 1) →
grande salle à piliers (autel sous un vitrail éclairé par la lune, gemme 2) →
galerie effondrée → salle du trésor (coffre, gemme 3).

**Assets faits main.** Murs de pierre, dalles, plafond à poutres, piliers, arches, torches murales
(flamme en shader, braises), autel sur estrade avec chandeliers, squelette au sol avec épée et bouclier,
tonneaux, caisses, gravats, chaînes, bannières, grille de cachot, coffre, toiles d'araignée.

**Lumière.** Hémisphère bleu nuit pour la lisibilité, torches chaudes vacillantes, rayon de lune
froid avec volume lumineux, halo rouge des gemmes, brouillard, poussières en suspension.

**Gemmes.** Cristal facetté à deux passes (faces arrière puis avant translucides) :
réfraction simulée, feu intérieur en bruit animé, scintillement par facette, Fresnel.
Autour : aura à rayons, étincelles en orbite, cercle runique au sol, colonne de lumière.

**Collecte.** La gemme se charge, s'élève, explose en étincelles avec onde de choc et flash,
puis file vers son emplacement dans le compteur du HUD, qui s'allume.

**Fin.** À la troisième gemme : le monde s'assombrit, les trois gemmes repartent du HUD,
dansent et se posent en arc au-dessus d'un grand « Bravo » ; pluie d'étincelles, fanfare, bouton « Rejouer ».

## 6. Étapes

1. Logo (script générateur → `logo.svg`), contrôle visuel.
2. Socle : page, amorçage, rendu, post-traitement.
3. Géométries et assets, niveau, lumières.
4. Joueur et contrôles souris/tactile.
5. Gemmes, collecte, HUD, écran Bravo.
6. Accueil, transitions, sons.
7. Tests dans Chrome (bureau + émulation mobile), réglages de lumière, performance.
8. `summary.md` (heures, tokens).
