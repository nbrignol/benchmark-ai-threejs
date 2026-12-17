# The Lost Castle — opus-5.5-high

- Modèle : Claude Opus 5.5 (`claude-opus-5-5`), effort : high
- Début : 2026-12-17 19:15:12
- Fin : 2026-12-17 19:48:42
- Durée : ~33 min 30 s

## Consommation de tokens

Je n'ai pas accès au compteur exact depuis la session : ce qui suit est une **estimation**. Le chiffre exact se lit avec `/cost` (ou dans la console / facturation).

| Poste | Estimation |
|---|---|
| Tokens de sortie (code, édits, réflexion, messages) | ~60 000 |
| Taille du contexte en fin de session | ~130 000 |
| Tokens d'entrée cumulés (la plupart servis par le cache) | ~2,5 à 3,5 M |
| Code produit | 123 Ko, 3 411 lignes (HTML + SVG + CSS + 10 modules JS) |

## Lancer le jeu

Les modules ES locaux ne se chargent pas en `file://`. Il faut un serveur statique :

```bash
cd opus-5.5-high
python3 -m http.server 8000
# puis ouvrir http://localhost:8000
```

Three.js 0.170 et les polices Google (Cinzel / Cinzel Decorative) viennent de CDN : il faut une connexion Internet.
Three.js est chargé depuis jsdelivr, puis depuis unpkg si jsdelivr est bloqué. Un bloqueur de contenu peut renvoyer `ERR_BLOCKED_BY_CLIENT`. Si les deux CDN sont bloqués, un message à l'écran explique quel domaine autoriser.

## Contenu

| Fichier | Rôle |
|---|---|
| `index.html` | écrans accueil / HUD / victoire, import map Three.js |
| `logo.svg` | logo blanc uni : château avec tourelles et drapeaux, lune, étoiles, « THE LOST CASTLE », séparateur avec une gemme au centre |
| `css/style.css` | fondus, bouton « Jouer », HUD, écran « Bravo » |
| `js/main.js` | renderer, bloom (UnrealBloomPass), enchaînement des écrans, fondus |
| `js/menu.js` | mur de pierre 3D en relief, lumière chaude qui suit la souris ou le doigt, 2 torches, braises |
| `js/game.js` | partie : collecte, victoire avec 3 gemmes en orbite devant la caméra |
| `js/level.js` | carte ASCII 21×17, murs en pierres instanciées, dalles, plafond à poutres, décor |
| `js/player.js` | vue FPS, glisser pour regarder, clic ou tap pour aller en ligne droite au centre d'une case |
| `js/gems.js` | gemme facettée en ShaderMaterial (nuage interne animé, fresnel, éclats, runes), étincelles et cercle runique en shader |
| `js/fx.js` | particules (explosion, braises), poussière, onde de choc, colonne de lumière |
| `js/assets.js` | modèles procéduraux : pierres chanfreinées, torche, autel, rosace, squelette assis avec épée, piliers, tonneaux, caisses, sarcophage, bannières, lustre |
| `js/textures.js` | textures canvas : pierre + normal map, bois, halo, bannière, vitrail |

## Gameplay

- Il faut ramasser 3 gemmes : dans la chapelle (devant l'autel), dans la crypte (à côté du squelette) et dans la réserve (au milieu des tonneaux).
- Un clic ou un tap sur une dalle fait avancer en ligne droite jusqu'au centre de la case. Si un mur ou un objet coupe la trajectoire, le repère s'affiche en rouge et le joueur ne bouge pas.
- Sur ordinateur, la dalle survolée est mise en évidence (dorée si on peut y aller, rouge sinon).
- Collecte : la gemme vient flotter devant le joueur, tourne de plus en plus vite et brille, puis implose et explose. L'explosion déclenche des particules, une onde de choc, une colonne de lumière et un flash. Une icône part ensuite vers le compteur du HUD.
- Victoire : « Bravo ! » doré, les 3 gemmes en orbite devant un cercle de runes, des étincelles, puis le bouton « Rejouer ».

## Vérification effectuée

- `node --check` passe sur les 10 modules.
- Test automatisé dans Chromium headless (puppeteer-core), sur un écran de bureau 1280×760 et un mobile tactile 390×844 :
  - accueil ;
  - fondu ;
  - déplacements par vrais clics et taps, y compris des refus corrects à travers les murs ;
  - collecte des 3 gemmes : HUD à 3/3 ;
  - écran de victoire ;
  - « Rejouer » : état remis à zéro.
- Aucune erreur dans la console.
- Bugs corrigés pendant les tests :
  - le z-buffer n'était pas vidé pour les gemmes de victoire ;
  - la caméra traversait la gemme pendant la collecte ;
  - la gemme paraissait trop blanche ;
  - le « B » de Bravo était rogné ;
  - les gemmes de victoire étaient trop grandes en portrait.
- `index.html?debug` expose `window.__lostCastle` (utilisé uniquement par les tests).
