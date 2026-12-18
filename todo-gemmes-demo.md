# Plan — « gemmes-demo » : une seule gemme, options cumulables

## Contexte pour un nouveau chat
Le dépôt `claude-and-co` contient plusieurs sous-projets (`astra-6.3-*`, `fable-5.2-*`, `haiku-5.5-medium`, `opus-5.5-*`, `sonnet-5.5-*`), qui sont chacun une version du même mini-jeu 3D « The Lost Castle » (Three.js) générée avec un modèle/effort différent. Chaque version a ses propres gemmes rouges magiques : forme, shader, halo, particules, effet de collecte et écran « Bravo ».
Dans une session précédente, on a extrait ces gemmes dans le dossier `gemmes/` : une galerie (`gemmes/index.html`, `gemmes/js/variants/<nom>/`) qui montre les 12 gemmes, avec l'effet de collecte et le « Bravo » de chacune. Ce code est un port fidèle (souvent copié tel quel), pas du code propre.
**Le travail de ce plan consiste à réimplémenter proprement certaines de ces gemmes et de ces effets** (formes, particules, halos, shaders) dans un nouveau projet autonome `gemmes-demo/`, en les rendant combinables et indépendants de la forme et de la couleur. Les sources de référence sont `gemmes/js/variants/` (version déjà isolée de chaque effet) et, au besoin, les sous-projets d'origine.

## Context
La galerie `gemmes/` (12 variantes) existe déjà. On crée un nouveau projet à la racine, `gemmes-demo/` : une seule gemme, un HUD HTML à plusieurs niveaux, un choix (bouton radio) par catégorie, les catégories se cumulent. Tout ce dont le projet a besoin vit dans ce dossier. Build avec **Vite**, **Three.js importé via npm** (plus de CDN ni d'import map).

Catégories : forme (cube, sphère low poly, astra-medium, astra-high, fable-medium, opus-medium, opus-medium-bis, opus-extra-high) · couleur (rouge, vert, bleu, blanc ; teinte gemme, particules, halo et shader) · particules (aucun, astra-medium, fable-medium, opus-extra-high) · halo (aucun, astra-high, rayons fable-medium) · bloom (aucun, fixe, pulsé ; cumulable avec n'importe quel halo) · shader/texture (flat = couleur unie, astra-medium, astra-high, fable-medium, opus-high, opus-medium, opus-extra-high).
Défaut : cube, rouge, aucun (particules), aucun (halo), aucun (bloom), flat. L'effet au clic viendra plus tard.

Décisions : code en **JavaScript** (pas de TypeScript) ; `gemmes-demo/` ne contient **que la page « une gemme »** (la galerie reste dans `gemmes/`) ; les effets des variantes sont réécrits proprement, un par un, à partir de `gemmes/` et des sous-projets.

## Règles générales (toutes les étapes)
- Code propre, destiné à être relu par un humain : fonctions courtes, noms de variables et de fonctions parlants.
- Quand il y a plusieurs implémentations complexes (chaque forme, chaque effet, chaque shader) : **un fichier par implémentation**, importées dans une **fonction de dispatch** (ex. `createShape(id, ctx)` qui choisit le bon fichier).
- **Un JSON général configure l'ensemble des options** (catégories, options de chaque catégorie, libellés, valeurs par défaut, palette de couleurs, **et réglages de scène** : vitesse de rotation, inclinaison de l'axe, caméra). Le HUD et les dispatchs lisent ce JSON : ajouter une option = ajouter une entrée dans le JSON + un fichier d'implémentation.
- Règles du CLAUDE.md : aucun commit, aucune suppression de fichier, aucune écriture en base.
- Pas de test sur Firefox.
- Rien n'est exécuté tant que l'utilisateur ne le demande pas ; une étape n'est terminée que quand il le dit.

## Étapes (dans l'ordre, une à la fois)
1. **Mise en place de `gemmes-demo/`** : projet Vite + Three.js (npm), page avec canvas + HUD HTML (une section repliable par catégorie, radios), seules les valeurs par défaut implémentées, terrain préparé pour les options futures (catalogue d'options + dispatchs par catégorie). Gemme en rotation légère, axe un peu décalé (valable pour toutes les formes).
2. **Toutes les formes listées** : cube, sphère low poly, astra-medium, astra-high, fable-medium, opus-medium, opus-medium-bis, opus-extra-high. Un fichier par forme, importées dans la fonction de dispatch des formes ; les huit options deviennent sélectionnables dans le HUD (déclarées dans le JSON général). Le shader reste « flat » et la couleur rouge/vert/bleu/blanc pour l'instant ; les géométries sont reprises des variantes correspondantes (`gemmes/js/variants/` et sous-projets).
3. **Particules** : astra-medium, fable-medium, opus-extra-high (+ « aucun »).
4. **Halo** : astra-high, rayons fable-medium (+ « aucun »).
4 bis. **Bloom** : catégorie dédiée, distincte du halo pour pouvoir se cumuler avec lui. Options : aucun (défaut), fixe, pulsé (la force oscille dans le temps ; seuil et rayon fixes). Post-traitement global : un `EffectComposer` (RenderPass + UnrealBloomPass + OutputPass) n'est créé que si une option autre que « aucun » est choisie. Réglages de départ : strength 0.7, radius 0.55, threshold 0.85, comme dans `gemmes/js/main.js`. Intensité et seuil seront réglables à l'étape 6. Même méthode que les étapes 3 à 5 (une implémentation par fichier, `params` en tête, code commenté, validation une par une).
5. **Shader / texture** : astra-medium, astra-high, fable-medium, opus-high, opus-medium, opus-extra-high (+ « flat » déjà fait).

   Méthode commune aux étapes 3, 4, 4 bis et 5 :
   - **Chaque implémentation est traitée séparément**, l'une après l'autre. Elle devra s'appliquer à **n'importe quelle forme et n'importe quelle couleur** : avant d'écrire, on lit l'implémentation existante (dans `gemmes/js/variants/` et les sous-projets) et on identifie ce qui est lié à sa gemme d'origine (géométrie, taille, couleur rouge codée en dur, position, échelle des points) pour le **généraliser** (dimensions tirées de la forme courante, couleur reçue en paramètre, etc.).
   - **Validation une par une** : après chaque implémentation, on s'arrête et l'utilisateur valide avant de passer à la suivante, sauf s'il dit le contraire.
   - Code **commenté** (rôle de chaque fonction, du shader, des paramètres).
   - **Objet clé/valeur de paramètres en début de chaque fonction d'implémentation** (ex. `const params = { particleCount: 60, size: 0.05 }`, `haloSize`, intensités, vitesses…), avec un commentaire par paramètre. Ces valeurs initiales sont aussi déclarées de façon à être reprises à l'étape 6.
5 ter. **Accessoire** : nouvelle catégorie (aucun par défaut, cercle magique autour d'opus-high avec le texte « lorem ipsum dolor sit amet », cercle magique base d'astra-high), une seule couleur, inclinés vers la caméra (`viewTilt`).
5 quater. **Collecte (clic)** : nouvelle catégorie « collecte » (défaut « scale »). Un clic sur la scène (hors HUD) lance l'animation de disparition puis de retour (2 s) sur tout le groupe. Options : scale (fait), explosion (opus-high, fait), d'autres ensuite.
5 bis. **URL partageable** : chaque choix du HUD met à jour la query string (`?shape=astra-high&color=blue`, seuls les écarts aux défauts, `history.replaceState`) ; ouvrir l'URL restaure la configuration. Module unique `src/state/urlState.js`, implémentations inchangées. Les futurs paramètres utilisent les clés `p.<catégorie>.<param>`.
6. **HUD des paramètres** : transformer tous ces paramètres en contrôles HUD pour les modifier dynamiquement (les objets clé/valeur des étapes 3 à 5, dont le bloom — intensité, seuil, rayon — en sont la source). Chaque paramètre est aussi lu/écrit dans l'URL (clés `p.<catégorie>.<param>`, via `urlState.js`).
7. à définir par l'utilisateur.

## Notes
- Le contenu de `gemmes/` (galerie, `vendor/three`) reste intact ; les effets des variantes serviront de source pour les étapes suivantes.
