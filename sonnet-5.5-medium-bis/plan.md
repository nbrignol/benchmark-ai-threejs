# Plan — "The Lost Castle" (sonnet-5.5-medium-bis)

## Context
todo.md demande un mini-jeu web 3D (Three.js via CDN) à générer dans `sonnet-5.5-medium-bis/`. Le résultat sera comparé à d'autres runs (autres modèles/efforts). Je ne lis aucun autre sous-dossier. Livrables : projet complet, `plan.md` (ce plan), `summary.md` (heures début/fin + consommation de tokens).

## Fichiers (dans `sonnet-5.5-medium-bis/`)
- `index.html` : canvas plein écran, écran d'accueil (logo SVG, bouton Jouer), HUD, écran « Bravo ».
- `style.css` : fonds, fondus (opacity transitions), bouton stylé, HUD.
- `logo.svg` : logo « The Lost Castle » blanc uni (tour/créneaux + lune/étoiles, typo en tracés SVG), également inliné dans index.html.
- `main.js` (module ES, Three.js via CDN importmap) : scène, niveau, gemmes, input, boucle.
- `plan.md`, `summary.md`.
Pas de build : ouvrable via un petit serveur statique (`python3 -m http.server`).

## Accueil
- Fond : mur de pierre éclairé en relief = second rendu Three.js (ou canvas CSS) : briques low poly avec normal/bump procédural (CanvasTexture), PointLight vacillante qui bouge doucement.
- Logo SVG blanc en fondu (animation CSS), bouton « Jouer » dessous (bordure dorée discrète, glow au hover).
- Clic → fondu au noir, bascule vers la scène de jeu, fondu d'entrée.

## Jeu
- Caméra FPS à hauteur d'yeux ; rotation de la vue par drag souris / touch (Pointer Events) ; **tap/clic court** (déplacement < seuil) sur le sol = déplacement.
- Sol en grille (cases 2 m) : raycast sur plan Y=0 → snap au centre de la case ; déplacement en ligne droite (lerp avec ease + léger head-bob), collision simple (bornes de la salle + piliers/autel bloquants, clamp).
- Marqueur de dalle survolée/ciblée (anneau lumineux).
- Donjon (salle ~ 20×20) : murs en briques low poly (flatShading, InstancedMesh + variation de couleur), sol dalles, voûte/plafond sombre, piliers, torches murales (manche + flamme animée, PointLight vacillante avec ombres, particules d'étincelles), autel (marches + table + bougies), squelette au sol (os en primitives : crâne, côtes, membres), toiles/crates/tonneaux en déco, brume légère (FogExp2) et ambiance cartoon sombre mais lisible (hemisphere light bleutée + ambient).
- Ombres : PCFSoftShadowMap sur 2–3 torches max (perf) + directional faible.
- 3 gemmes rouges flottantes (octaèdre/icosaèdre low poly) : ShaderMaterial custom (fresnel, pulsation, scintillement bruité, noyau emissif), halo sprite additif, particules orbitales, PointLight rouge, rotation + flottement.
- Collecte : approcher/arriver sur la case de la gemme → burst de particules, flash de lumière, gemme qui s'envole vers le HUD (scale down + spin), compteur HUD « 0/3 » avec pop.
- Fin : 3 gemmes → overlay « Bravo » (fondu), 3 gemmes animées (SVG/CSS ou mini-rendu Three.js avec le même shader), confettis lumineux, bouton « Rejouer ».
- Post-traitement optionnel léger (vignette via CSS, pas d'EffectComposer pour rester simple/CDN-stable).

## Étapes
1. Créer dossier, écrire plan.md et ouvrir summary.md avec l'heure de départ.
2. HTML/CSS + logo SVG + accueil.
3. Moteur : scène, caméra, input, grille/déplacement.
4. Assets procéduraux (murs, torches, autel, squelette, déco).
5. Gemmes (shader), collecte, HUD, écran Bravo.
6. Passe de polish (lumières, perf mobile, resize, pixel ratio plafonné).
7. Vérifier, compléter summary.md (heure de fin + tokens estimés à partir de l'usage rapporté).

## Vérification
- Serveur statique local, ouverture dans le navigateur : pas d'erreur console, fondus OK, déplacement par clic, drag pour regarder, collecte des 3 gemmes → Bravo.
- Test responsive/tactile via émulation mobile (si outil de navigateur disponible), sinon revue de code des Pointer Events.
- Contraintes CLAUDE.md respectées : aucun commit, aucune suppression de fichier.

## Note
Les tokens exacts ne sont pas directement lisibles par moi ; summary.md indiquera une estimation clairement étiquetée comme telle (ou la valeur fournie par l'outil /cost si l'utilisateur la communique).
