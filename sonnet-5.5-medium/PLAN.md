# Plan – "The Lost Castle" (sous-dossier `sonnet-5.5-medium`)

## Context
Benchmark: le même prompt est lancé avec différents modèles/efforts, et les résultats sont comparés. Je construis un mini-jeu 3D Three.js (CDN) complet dans `/Users/neeko/Documents/Projets/Perso/Learn/claude-and-co/sonnet-5.5-medium/`. Je ne regarde aucun autre sous-dossier. Rien n'est supprimé, aucun commit.

## Fichiers (tous dans `sonnet-5.5-medium/`)
- `PLAN.md` – copie de ce plan
- `summary.md` – **heure de début** (relevée via `date` au démarrage de l'implémentation), **heure de fin** (relevée via `date` à la fin), durée totale, récap de consommation de tokens (chiffres réellement observables dans la session; si indisponibles, estimation clairement signalée comme telle), et bref résumé de ce qui a été livré
- `index.html` – canvas plein écran, écran d'accueil (logo SVG, bouton Jouer), HUD, écran "Bravo", import map Three.js (CDN, ES modules)
- `style.css` – mur de pierre (relief CSS), fondus, bouton, HUD, écran Bravo
- `logo.svg` (inline dans index.html aussi) – logo blanc uni "The Lost Castle" : tour/château crénelé + lune/gemme, typographie en paths/serif, ornements, une seule couleur #fff
- `js/main.js` – boot, boucle, transitions
- `js/level.js` – donjon : grille de dalles, murs, voûte, torches, autel, squelette (assets low poly procéduraux)
- `js/player.js` – caméra FPS, déplacement, input souris/tactile
- `js/gems.js` – gemmes + shaders + animations
- `js/ui.js` – accueil, HUD, Bravo

## Choix techniques
- **Rendu** : Three.js via CDN (import map), ombres PCF, tone mapping ACES, brouillard léger, `flatShading` pour le look low poly, palette bleu-nuit/violet avec lumières chaudes (lisible, pas effrayant).
- **Contrôles** : raycast sur un plan de sol → clic/tap sur une dalle; pointer events unifiés (souris + tactile). Déplacement en ligne droite vers le **centre** de la dalle cliquée (snap grille), interpolation douce avec léger head-bob; la caméra se tourne vers la destination. Glisser = regarder autour (optionnel, léger).
- **Grille** : sol 11×11 dalles; surbrillance de la dalle survolée; murs/autel/squelette bloquent (dalles non cliquables ou clamp avant obstacle).
- **Niveau** : salle de donjon avec murs en pierres (InstancedMesh/boxes irrégulières, vertex colors), piliers, 6 torches (flamme = sprite/cônes animés + PointLight vacillante, seulement quelques lumières avec ombres pour la perf), autel central avec marches, squelette au sol (os en primitives), toiles/chaînes décoratives, poussière en particules.
- **Gemmes** (3, rouges, flottantes) : octaèdre/icosaèdre low poly, `ShaderMaterial` custom (fresnel + pulsation + scintillement/bruit animé, halo additif), particules orbitales, lumière rouge ponctuelle. Collecte : clic sur dalle atteinte à proximité → burst de particules, flash, gemme qui s'envole vers le HUD / scale-out; compteur HUD `x/3`.
- **Fin** : quand 3/3, écran "Bravo" avec fondu, 3 gemmes animées (mini rendu Three.js ou canvas dédié avec le même shader), message + bouton "Rejouer".
- **Accueil** : fond mur de pierre éclairé en relief (CSS : gradients + `box-shadow` inset + pseudo-lumière radiale animée, ou normal-map procédurale canvas), logo en fondu, bouton "Jouer" stylé; clic → fondu vers le jeu.
- **Perf/mobile** : pixelRatio plafonné à 2, `touch-action: none`, resize handler.

## Étapes
1. Créer dossier + PLAN.md + summary.md (avec l'heure de début via `date`)
2. index.html/style.css/logo SVG + écran d'accueil
3. Scène, niveau, éclairage/ombres
4. Joueur + grille + inputs
5. Gemmes + shaders + collecte
6. HUD + écran Bravo
7. Tests + polish, puis relever l'heure de fin (`date`) et compléter summary.md (heures, durée, récap tokens)

## Vérification
- Servir en local (`python3 -m http.server` dans le sous-dossier) et ouvrir; vérifier absence d'erreurs console (module imports, shaders).
- Parcours complet : accueil → fondu → jeu → collecter 3 gemmes → Bravo.
- Test tactile via émulation mobile (DevTools) : tap sur dalle, resize/orientation.
- Vérifier lisibilité (luminosité), ombres actives, 60 fps raisonnable.
