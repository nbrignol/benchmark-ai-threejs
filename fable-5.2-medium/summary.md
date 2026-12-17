# The Lost Castle — résumé (Fable 5.2 · effort medium)

| | |
|---|---|
| Modèle | Claude Fable 5.2 (`claude-fable-5-2`) |
| Effort | medium |
| Début | 2026-12-17 21:42:51 |
| Fin | 2026-12-17 21:57 |
| Durée | ≈ 14 min |

## Consommation de tokens (estimation)
Je n'ai pas accès au compteur exact de la session ; les chiffres ci-dessous sont estimés à partir de la taille des fichiers produits et du nombre d'appels d'outils (≈ 25).

- Sortie : ≈ 35 000 tokens (dont ≈ 16 000 pour `index.html` et `logo.svg`, le reste en réflexion, script de test et réglages).
- Entrée cumulée : ≈ 1,5 à 2 M tokens, en très grande majorité relus depuis le cache.

Le chiffre exact est visible avec `/cost` dans la session.

## Livrables
- `index.html` (777 lignes) — jeu complet, Three.js r170 par CDN, module inline.
- `logo.svg` — logo blanc uni, lettres en tracés.
- `PLAN.md` — plan.

## Vérification effectuée
Parcours automatisé dans Chromium (Playwright, headless) en 1280 × 720 et 390 × 844 :
accueil → « Jouer » → survol et clic sur une dalle (le joueur passe bien du centre d'une dalle au centre d'une autre) → glisser pour regarder → collecte des 3 gemmes → écran « Bravo » → « Rejouer ». ≈ 60 i/s, aucune erreur JavaScript (seul un 404 sur `favicon.ico`).

Limites du test : les gemmes ont été collectées en téléportant le joueur sur leur case (pas en enchaînant les clics), le son n'a pas été écouté, et rien n'a été essayé sur un vrai téléphone ni dans Safari/Firefox.

## Écarts par rapport à la consigne
- Le sous-dossier n'était pas précisé : j'ai suivi la convention existante (`fable-5.2-medium`).
- Ajouts non demandés : glisser pour regarder autour, petits sons WebAudio, bouton « Rejouer », décor supplémentaire (piliers, bannières, tonneaux, puits de lune).
- Un clic sur une dalle dont la ligne droite est bloquée est refusé (marqueur rouge) plutôt que de contourner l'obstacle.
