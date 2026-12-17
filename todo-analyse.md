# Analyse d'une implémentation

## Objectif
Analyser l'implémentation du sous-dossier que je précise, et générer un `analyse.md` à sa racine.
Chaque sous-dossier est indépendant des autres : ne compare pas, ne sors pas du dossier.
L'analyse porte uniquement sur l'implémentation (pas sur le produit ou le design).
Tous les assets sont procéduraux (générés en code) : explique comment ils sont construits.

## Public et ton
Un développeur qui découvre le projet doit en comprendre le fonctionnement technique.
Sois bref mais précis : phrases courtes, listes, noms exacts de fichiers, classes, fonctions et uniformes.
Pas de paraphrase du code, pas de remplissage.

## Structure de `analyse.md`
1. **Dépendances** : librairies, versions, rôle de chacune en une ligne.
2. **Architecture globale** : flux d'exécution (point d'entrée, boucle de rendu, gestion d'état), schéma textuel si utile.
3. **Organisation des fichiers** : arborescence commentée, et pour chaque fichier son rôle et sa nature (classe, module de fonctions, config).
4. **Construction des assets (procédural)** : tout est généré en code, aucun modèle ou texture importé. Pour chaque asset : la fonction ou classe qui le construit, la méthode (primitives assemblées, géométrie générée vertex par vertex, extrusion, bruit, canvas / DataTexture, etc.), les paramètres clés (dimensions, nombre de segments, couleurs, seed) et la création des matériaux. Indiquer ce qui est partagé entre l'accueil et le jeu.
5. **Page d'accueil** : scène, caméra, lumières (type, position, intensité), assets utilisés (renvoi vers la section 4), animations, interactions.
6. **Jeu** : scène, caméra, lumières, assets utilisés (renvoi vers la section 4), contrôles (entrées → actions), grille (dimensions, coordonnées, représentation), collisions (méthode, cas gérés), boucle de jeu, score / fin de partie, et tout autre mécanisme notable.
7. **Effets (shaders)** : pour chaque effet, son but, son type (vertex / fragment / post-processing), les uniforms principaux, le fichier et l'endroit où il est utilisé. Si aucun shader n'existe, l'indiquer.

## Règles
- Ne lis que ce qui est dans le sous-dossier indiqué.
- Si une section ne s'applique pas, écris "Non applicable" plutôt que de l'omettre.
- Ne modifie aucun fichier existant : seul `analyse.md` est créé.
- Si une information est ambiguë ou introuvable, signale-le au lieu de supposer.
