# Plan – "The Lost Castle" (dossier `sonnet-5.5-medium-by-step`)

## Context
Benchmark de modèles : même prompt (todo.md) lancé avec différents paramètres. Ici : Sonnet 5.5, effort medium, développement **par étapes**. On prépare le plan complet puis on n'implémente que l'étape 1 (Page d'accueil). Je ne touche qu'au sous-dossier `sonnet-5.5-medium-by-step/` (aucun autre dossier de premier niveau n'est lu). Aucun commit, aucune suppression.

## Structure cible (statique, sans build, ouvrable via un petit serveur local)
```
sonnet-5.5-medium-by-step/
  plan.md            # copie de ce plan
  summary.md         # heure début/fin + consommation de tokens
  index.html         # écrans: #home, #game, fondu entre les deux; importmap Three.js (CDN)
  css/style.css
  assets/logo.svg    # logo blanc, uni
  js/main.js         # routeur d'écrans + fondus
  js/home.js         # scène Three.js du mur de pierre
  js/textures.js     # textures procédurales (canvas) pierre: couleur + bump
  js/game.js         # (étapes 2+)
```

## Étapes
1. **Page d'accueil** (maintenant)
2. Moteur du jeu : scène plein écran, caméra FPS, sol en grille, déplacement par clic/toucher vers le centre de la dalle (tween en ligne droite), collision/limites.
3. Donjon : murs de pierre, voûtes, torches (PointLight vacillantes + ombres), autel, squelette (assets low poly en géométries Three.js), brume, ambiance cartoon sombre mais lisible.
4. Gemmes : 3 gemmes rouges flottantes, shader personnalisé (fresnel + scintillement + noise), particules, collecte avec animation, compteur HUD.
5. Fin : message « Bravo » + 3 gemmes animées, bouton rejouer.
6. Polish : post-process léger (bloom si perf OK), perf mobile, tests tactiles, summary.md final.

## Étape 1 – détail
- **Logo SVG** (`assets/logo.svg`, aussi inliné dans index.html pour animer) : tout en `#fff`. Emblème : silhouette de château à tour brisée sous un croissant de lune, arche en ogive, petites étoiles, filets ornementaux ; titre « THE LOST CASTLE » en lettres capitales. Pour ne pas dépendre d'une police, le texte sera dessiné en `<path>` géométriques (lettres construites à la main, style médiéval anguleux). Une seule couleur : blanc.
- **Fond** : canvas Three.js plein écran (`home.js`). Mur de pierre en relief = plan subdivisé avec `MeshStandardMaterial` + `map` + `bumpMap`/`displacementMap` générés par `textures.js` (briques/pierres irrégulières, mortier, bruit). Éclairage : 1–2 `PointLight` chaudes type torche avec vacillement (bruit) + lumière ambiante bleutée faible ; la lumière suit légèrement la souris/le doigt (parallaxe) pour faire ressortir le relief. Vignettage CSS en overlay. Ambiance sombre mais lisible.
- **UI** : logo qui apparaît en fondu (CSS opacity, ~2 s), bouton « Jouer » juste dessous (style pierre/or sobre, hover lumineux, apparaît après le logo), responsive mobile (clic + touch).
- **Transition** : clic sur « Jouer » → overlay noir en fondu, on masque #home, on stoppe/libère la scène d'accueil (dispose), on affiche #game (écran placeholder en attendant l'étape 2), fondu retour.
- Three.js via CDN (jsDelivr, version épinglée) avec `<script type="importmap">` + modules ES.
- Gestion resize + `devicePixelRatio` plafonné à 2 ; respect `prefers-reduced-motion`.

## Vérification
- Servir le dossier (`python3 -m http.server` dans le sous-dossier) et ouvrir dans le navigateur : logo en fondu, bouton, mur éclairé en relief réagissant à la souris, clic « Jouer » → fondu vers l'écran de jeu, sans erreur console.
- Test viewport mobile (émulation tactile) ; logo lisible, une seule couleur blanche.
- Écrire `plan.md` et `summary.md` (heure de départ/fin, tokens estimés à partir de ce que l'outil rapporte).

## Fichiers à créer à l'exécution
Tous dans `sonnet-5.5-medium-by-step/` : plan.md, summary.md, index.html, css/style.css, assets/logo.svg, js/main.js, js/home.js, js/textures.js.
