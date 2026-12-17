# Plan — "The Lost Castle" (sous-dossier `opus-5.5-high/`)

## Contexte
Benchmark : le même prompt ([todo.md](todo.md)) est lancé avec différents modèles/efforts. Je dois créer un mini-jeu web 3D complet (Three.js via CDN) dans `opus-5.5-high/` uniquement, sans regarder les autres sous-dossiers. Le plan est aussi recopié dans le sous-dossier, et un `summary.md` trace heure de début/fin et consommation de tokens.

- Heure de départ : **2026-12-17 19:15:12**
- Le dossier `opus-5.5-high/` n'existe pas encore → à créer.

## Livrables (tous dans `opus-5.5-high/`)
```
plan.md            copie de ce plan
summary.md         début/fin, tokens, résumé, comment lancer
index.html         écrans (accueil / jeu / HUD / Bravo), import map Three.js (jsdelivr, three@0.170 + addons)
logo.svg           logo seul (même SVG que celui inline dans index.html)
css/style.css      plein écran, fondus, bouton, HUD, overlay Bravo
js/main.js         bootstrap renderer unique, machine d'états menu → jeu → victoire, fondus
js/menu.js         scène d'accueil : mur de pierre 3D en relief + lumière de torche qui suit la souris
js/textures.js     textures générées en canvas (pierre, dalles, bois, tissu) + normal maps
js/assets.js       modèles low poly procéduraux : blocs de mur, dalles, torche, autel, squelette, piliers, tonneaux, chaînes
js/level.js        carte ASCII → grille, construction du donjon, lumières
js/gems.js         gemme facettée + ShaderMaterial (fresnel, cœur animé, pulsation) + halo + étincelles
js/fx.js           particules (braises, poussière, explosion de collecte)
js/player.js       caméra FPS, regard au drag, déplacement en ligne droite case à case
js/hud.js          compteur 3 gemmes, gemme qui « vole » vers le HUD, écran Bravo
```
Lancement : serveur statique (`python3 -m http.server` dans le dossier) — les modules ES locaux ne passent pas en `file://`. Noté dans summary.md.

## Page d'accueil
- **Logo SVG blanc uni** : "THE LOST CASTLE" (police Google Fonts type *Cinzel Decorative* pour lisibilité médiévale), silhouette de château à tourelles et drapeau au-dessus du texte, arabesques/épées croisées et lune en ornement, filet décoratif sous le titre. Uniquement `fill="#fff"`.
- Fond : scène Three.js — mur de briques en blocs instanciés légèrement irréguliers (vrai relief → ombres), lumière chaude vacillante qui suit doucement la souris/le doigt, vignette sombre.
- Logo en fondu doux (opacity + léger translate), bouton "Jouer" stylé (bordure gravée, glow chaud au hover) apparaît juste après.
- Clic "Jouer" → fondu au noir → bascule scène jeu → fondu entrant.

## Le jeu
- **Contrôles unifiés (Pointer Events)** : glisser = tourner la tête (yaw/pitch limité) ; tap/clic court sans glisser = se déplacer. Survol desktop : marqueur lumineux sur la dalle visée.
- **Grille** : cases de 2 m. Raycast sur le sol → case cible → déplacement en ligne droite jusqu'au **centre** de la case (easing, léger head-bob). Validation par traversée de grille (supercover) : si un mur coupe la ligne, marqueur rouge et refus. Rotation douce automatique vers la direction de marche.
- **Niveau unique** (carte ASCII ~15×15) : couloir d'entrée, grande salle à piliers, chapelle avec autel (gemme 1 au-dessus), crypte avec squelette au sol (gemme 2), réserve avec tonneaux/chaînes (gemme 3). Plafond sombre à poutres.
- **Ambiance** : fog exp2 bleu-violet, hémisphère très faible bleutée (lisibilité), torches chaudes vacillantes (PointLight), ~4 torches avec ombres (2 sur mobile), shadow maps PCFSoft, ACES tone mapping, **UnrealBloomPass** pour flammes et gemmes. Style cartoon : flatShading, couleurs saturées douces.
- **Assets procéduraux** : mur = blocs instanciés à couleurs variées ; sol = dalles biseautées ; torche = support métal + bâton + flamme shader additive + braises ; autel = pierre étagée + nappe rouge + bougies ; squelette = crâne (sphère déformée + mâchoire, orbites), colonne, côtes en arcs de tore, os longs à épiphyses, couché/adossé.
- **Gemmes** : géométrie facettée (lathe low-segments), ShaderMaterial (fresnel rose/rouge, motif de bruit animé interne, scintillement des facettes, pulsation), halo sprite additif, étincelles orbitantes, PointLight rouge, flottement + rotation.
- **Collecte** (en entrant dans la case) : la gemme monte, tourne vite, s'illumine, implose puis explose en particules + flash lumineux ; une icône gemme part de sa position écran vers son slot du HUD (CSS), le slot se remplit avec un pulse.
- **Victoire** : overlay assombri, "Bravo !" en grand (doré/blanc, glow), 3 gemmes 3D en shader devant la caméra qui tournent en orbite avec pluie d'étincelles, bouton "Rejouer".

## Exécution
1. Créer `opus-5.5-high/`, y copier ce plan (`plan.md`) et un `summary.md` avec l'heure de départ.
2. Écrire les fichiers ci-dessus.
3. Vérifier (ci-dessous), corriger.
4. Compléter `summary.md` : heure de fin (`date`), consommation de tokens. Je n'ai pas accès au compteur exact de tokens : j'indiquerai une estimation (taille des fichiers produits + échanges) et le préciserai clairement ; la valeur exacte est à relever via `/cost` ou la session.

## Vérification
- `node --check` sur chaque fichier JS (syntaxe).
- Lancer `python3 -m http.server` dans `opus-5.5-high/` et vérifier que la page répond (curl 200 sur index.html et les modules).
- Test manuel à faire par l'utilisateur dans le navigateur (desktop + mobile via DevTools touch) : fondu logo, bouton Jouer, déplacement par clic, refus à travers mur, collecte des 3 gemmes, écran Bravo, Rejouer.
