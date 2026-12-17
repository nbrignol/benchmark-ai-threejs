# Plan — "The Lost Castle"

## Fichiers
- `index.html` — canvas plein écran, accueil (logo SVG, bouton Jouer), HUD, écran Bravo, import map Three.js (CDN).
- `style.css` — fondus, bouton, HUD, fond mur de pierre de l'accueil.
- `logo.svg` — logo blanc uni "The Lost Castle".
- `js/main.js` — boucle, états (menu → jeu → victoire), transitions.
- `js/level.js` — donjon : grille de dalles, murs, piliers, autel, squelette, torches.
- `js/assets.js` — génération procédurale low poly (mur de pierre, torche, autel, squelette).
- `js/gems.js` — gemmes, shader custom, particules, animation de collecte.
- `js/controls.js` — contrôle FPS : clic/tap sur dalle, déplacement en ligne droite, regard par glisser.
- `js/ui.js` — fondus, compteur HUD, écran Bravo.

## Conception
- Accueil : mur de pierre éclairé en relief, logo en fondu, bouton Jouer. Clic → fondu → jeu.
- Grille de dalles ; déplacement vers le centre de la dalle cliquée ; murs non franchissables.
- Ambiance sombre, brouillard bleuté, torches chaudes avec ombres, tone mapping ACES.
- 3 gemmes rouges flottantes, shader (fresnel, pulsation), collecte avec particules, HUD `n/3`.
- Victoire : overlay "Bravo" avec les 3 gemmes animées.

## Étapes
1. Dossier, summary, plan.
2. Accueil + logo.
3. Assets + niveau + lumières.
4. Contrôles grille + caméra.
5. Gemmes + HUD + Bravo.
6. Vérification et summary final.

## Vérification
- Serveur local statique, contrôle syntaxe JS (`node --check`), parcours complet accueil → jeu → 3 gemmes → Bravo.
- Tactile émulé.
