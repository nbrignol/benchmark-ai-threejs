# The Lost Castle

Projet `astra-6.3-high` réalisé le 17 décembre 2026. Horaires de Paris (CET).

| Mesure | Valeur |
| --- | ---: |
| Début | 22 h 39 min 28 s |
| Fin des travaux | 23 h 23 min 02 s |
| Durée écoulée | 0:43:34 |
| Jetons en entrée | 2 366 300 |
| Dont entrées en cache | 2 305 226 |
| Jetons en sortie | 27 509 |
| Total hors entrées en cache | 88 583 |
| **Total cumulé** | **2 393 809** |

Dernier relevé disponible des compteurs de cette session Codex à 23 h 22 min 41 s, avant l’écriture du bilan et la réponse finale. Le total cumulé comprend le contexte réutilisé à chaque appel.

## Lancement

Depuis ce dossier, lancer `php -S 127.0.0.1:8000`, puis ouvrir [le jeu](http://127.0.0.1:8000/). Le navigateur doit prendre en charge WebGL 2 et pouvoir charger Three.js 0.169.0 depuis jsDelivr. Aucune compilation nécessaire.

## Jeu

Cliquer ou toucher une dalle pour rejoindre son centre en ligne droite. Un appui sur une gemme cible sa dalle. Faire glisser la scène pour tourner la caméra. Les flèches latérales permettent de regarder vers une gemme hors champ. Les piliers et l’autel bloquent les trajets qui les traversent.

Le logo blanc et l’icône du compteur sont dessinés en SVG. Le décor, les personnages au sol et les objets sont construits en JavaScript. Les shaders gèrent les reflets des rubis, les flammes et les lumières. Les ombres des torches sont calculées à la construction du décor. Les sons sont synthétisés avec Web Audio.

## Vérifications

- Contrôle syntaxique des sept modules JavaScript.
- Chromium avec Playwright à 1280 × 720 et 1440 × 900. Inspection de l’accueil, partie complète à la souris, rotation, compteur de 0 à 3, écran « Bravo », relance à 0, commande du son et retour à l’accueil. Aucune erreur ni aucun avertissement dans la console lors du parcours final.
- Chromium en émulation tactile à 390 × 844. Contrôle du déplacement sur une dalle et de la collecte d’une gemme. Aucun essai sur téléphone physique.
