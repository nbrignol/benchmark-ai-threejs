# Analyse — The Lost Castle (`opus-5.5-high/`)

Mini-jeu 3D en navigation « clic pour avancer » dans un donjon. JS vanilla, ES modules, aucun build.

## 1. Dépendances

| Librairie | Version | Rôle |
|---|---|---|
| `three` | 0.170.0 | Moteur 3D (WebGL). Chargé par CDN via import map |
| `three/addons/postprocessing/EffectComposer.js` | idem | Chaîne de post-traitement |
| `.../RenderPass.js` | idem | Rendu de la scène courante dans le composer |
| `.../UnrealBloomPass.js` | idem | Bloom (halo des flammes, gemmes, particules) |
| `.../OutputPass.js` | idem | Tone mapping + conversion sRGB en fin de chaîne |
| `three/addons/geometries/ConvexGeometry.js` | idem | Enveloppe convexe des pierres |
| Google Fonts : Cinzel, Cinzel Decorative | — | Typographie UI et logo |

- Aucun `package.json`, aucun bundler.
- `index.html` : script inline qui teste en `fetch HEAD` `cdn.jsdelivr.net`, puis `unpkg.com` en repli. Il injecte l'import map (`three`, `three/addons/`) puis le `<script type="module" src="js/main.js">`. Si les deux échouent, `#loader` affiche une erreur.

## 2. Architecture globale

```
index.html
  └─ script inline : choix du CDN → import map → js/main.js
js/main.js  (point d'entrée)
  ├─ WebGLRenderer unique + EffectComposer (RenderPass → UnrealBloomPass → OutputPass)
  ├─ new Menu()        → scène d'accueil
  ├─ clic « Jouer »    → fondu, new Game() (une seule fois), menu.dispose()
  │                      renderPass.scene/camera ← game.scene/camera
  └─ boucle rAF : mode==='menu' ? menu.update : game.update ; composer.render
Game ── Level (grille + décor) ── assets.js / textures.js
     ├─ Player (entrées, déplacement, picking)
     ├─ Gem ×3 (gems.js)
     ├─ fx.js (particules, poussière, ondes, rayons)
     └─ Hud (DOM)
```

- **Renderer** : `antialias:false`, `ACESFilmicToneMapping`, exposition 1.3, ombres `PCFSoftShadowMap`. Pixel ratio plafonné à 2 (1.5 sur mobile).
- **Composer** : render target `HalfFloatType`, MSAA 4 échantillons (0 sur mobile). Bloom : menu `(0.55, 0.5, 0.82)`, jeu `(0.75, 0.55, 0.78)` (force, rayon, seuil).
- **Mobile** : `matchMedia('(pointer: coarse)')` ou user-agent. Il réduit les particules, la poussière, les ombres de torches (3 au lieu de 6) et les shadow maps du menu.
- **Boucle** : `dt = min(clock.getDelta(), 1/20)`. `time` est cumulé et passé aux `update(dt, time)`.
- **États** :
  - `mode` (main.js) : `'menu' | 'game'`.
  - `Game.state` : `'idle' | 'play' | 'victory'`.
  - `Gem.state` : `'idle' | 'collecting' | 'done'`.
- **Transitions** : `#fade` (DOM, opacité), `fadeOut` attend 950 ms. La scène de jeu est construite pendant l'écran noir. `renderer.compile` + un `composer.render(0)` préchauffent les shaders.
- **Ombres statiques** : en jeu, `shadowMap.autoUpdate = false` puis `needsUpdate = true` une seule fois. Les ombres sont calculées au démarrage et ne bougent plus.
- **Debug** : `?debug` expose `window.__lostCastle.game`.
- **Redimensionnement** : `resize()` met à jour renderer, composer, bloom, `pointScale` (`h * pixelRatio / 2`, uniform partagé des points), menu et game.

## 3. Organisation des fichiers

```
opus-5.5-high/
├─ index.html     Structure DOM (menu, HUD, victoire, flash, fade, loader), symbole SVG de gemme, loader CDN
├─ logo.svg       Logo vectoriel (asset dessiné à la main, chargé par fetch)
├─ css/style.css  Styles et animations des écrans DOM (config / présentation)
├─ plan.md, summary.md   Notes de travail, hors implémentation (non analysées)
└─ js/
   ├─ main.js     Module de bootstrap : renderer, composer, boucle, fondus, enchaînement des écrans
   ├─ menu.js     Classe Menu : scène d'accueil
   ├─ game.js     Classe Game : scène de jeu, gemmes, victoire 3D
   ├─ level.js    Classe Level + constantes CELL, WALL_H, MAP : grille, construction du donjon, picking, collisions
   ├─ player.js   Classe Player : caméra FPS, entrées, déplacement. 2 fabriques de ShaderMaterial (tuile, ping)
   ├─ assets.js   Module de fabriques : RNG, matériaux partagés, géométrie de pierre, torche, flamme, décors
   ├─ textures.js Module de fonctions : bruit, textures canvas
   ├─ gems.js     Classe Gem + fabriques : gemme, étincelles, cercle runique, gemme trophée
   ├─ fx.js       ParticleSystem, Embers, Shockwaves, LightBeams, createDust, emitGemBurst
   └─ hud.js      Classe Hud : compteur, gemme volante, écran de victoire (DOM)
```

`css/style.css` gère : plein écran, `#vignette`, boutons ornés (`.btn`), HUD, `.flying-gem`, `#flash`, `#victory`, étincelles CSS (`.spark`, `@keyframes spark-fall`), `#fade`, `#loader`, media query ≤ 600 px.

## 4. Construction des assets (procédural)

Aucun modèle ni image importé. Seul `logo.svg` est un fichier statique, dessiné à la main. Les polices viennent de Google Fonts.

### 4.1 Utilitaires (`assets.js`, `textures.js`)
- **`makeRng(seed)`** : générateur déterministe de type mulberry32. Seeds : 99 (géométries de pierre), 2024 (`Level`), 77 (`Menu`).
- **`makeNoise(seed)`** : bruit de valeur 2D périodique. `fbm(noise, x, y, octaves, basePeriod)` en additionne les octaves.
- **`heightToNormal(height, size, strength)`** : normal map tileable par différences finies sur une carte de hauteur.

### 4.2 Textures (`textures.js`, toutes en `canvas` 2D → `CanvasTexture`)
| Fonction | Méthode | Paramètres clés |
|---|---|---|
| `createStoneTextures(256, 3)` | Pixels écrits via `ImageData` : 2 fbm (échelles 8 et 3), trous aléatoires (1,2 % des pixels), teinte chaud/froid. Fissures : 7 polylignes de 6 segments au `strokeStyle`. Normal map issue de la hauteur (`strength 3.2`) | `map` (sRGB, anisotropie 4) + `normalMap`, `RepeatWrapping` |
| `createWoodTexture(256)` | fbm étiré (4×40) + sinus pour les veines. 3 joints de planches (`fillRect`) | Seed 42 |
| `createGlowTexture(128)` | Dégradé radial blanc → transparent | Sprites de halo (flammes, gemmes, rosace) |
| `createRingTexture(256)` | Dégradé radial en anneau | Ondes de choc |
| `createBannerTexture()` | 128×256 : forme en queue d'aronde, dégradé bleu nuit, bordure dorée, losange gemme, 3 points | Utilisée avec `alphaTest 0.5` |
| `createRoseWindowTexture(256)` | 3 anneaux de secteurs (6, 12, 18), 6 couleurs bleu/violet, cercles de plomb, centre doré | Matériau `MeshBasicMaterial` (`color` × 1.5) |

La texture de pierre est bruitée avec `Math.random()` (trous, fissures) : elle n'est donc pas reproductible d'une session à l'autre.

### 4.3 Matériaux partagés — `getShared()` (`assets.js`)
Singleton créé à la première utilisation. Il contient :
- `stoneMat`, `floorMat` : `MeshStandardMaterial` avec `map` + `normalMap` de pierre, `flatShading`. `normalScale` 0.9 (murs) et 0.7 (sol).
- `mortarMat` (0x15110f), `woodMat` (0x9a6a42), `darkWoodMat` (0x4a3324), `ironMat` (métal 0.75), `boneMat`, `clothRedMat` (double face), `goldMat`, `candleMat` (émissif), `holeMat` et `charMat`.
- `glowTex` : texture de halo.
- `stoneGeos[0..3]` : les 4 variantes de géométrie de pierre.

### 4.4 Pierre — `makeStoneGeometry(rng, chamfer=0.13, jitter=0.045)`
- 24 points : pour chaque signe (±x, ±y, ±z), 3 sommets décalés de `chamfer`, avec bruit ±`jitter`.
- `ConvexGeometry` de ces points : cube chanfreiné irrégulier (non indexé, normales plates).
- `addBoxUV` : UV par projection boîte, selon l'axe dominant de la normale, avec un décalage aléatoire.
- Taille unitaire. Chaque usage la met à l'échelle (`scale`).
- **`stoneColor(rng, target, base)`** : couleur HSL par instance.
  - Mur : 7 % de mousse (teinte ~0.3), 13 % d'ocre (~0.08), le reste gris bleuté (~0.66–0.74).
  - Sol : teinte chaude désaturée.
- Les couleurs sont appliquées via `InstancedMesh.setColorAt`.

### 4.5 Flamme
- `flameGeo` : `LatheGeometry` de 6 points de profil (hauteur 0.44), 7 segments.
- `createFlameMaterial(edge, core, intensity)` : `ShaderMaterial` additif sans `depthWrite` (voir section 7).
- `createFlame(scale, withGlow)` : groupe de deux flammes (externe `0xff4a12→0xffa040`, interne à l'échelle 0.6 `0xffa040→0xfff4c8`) et d'un `Sprite` de halo. `userData.update(t)` anime les uniforms et la taille du halo.

### 4.6 Objets du décor (`assets.js`)
Tous sont des groupes de primitives, sauf mention contraire. Les paramètres exacts sont dans le code.
- **`createTorch({lightIntensity, distance})`** : plaque (Box), bras (Box), coupe (Cylinder 7 segments), manche (Cylinder 6), tête charbonneuse, flamme. Inclinée de 0.28 rad. `PointLight` `0xff9448` (décay 2) placée près de la flamme. `userData` : `light`, `flameLocal`, `baseIntensity`, `update(t)` qui fait vaciller l'intensité avec 3 sinus.
- **`createCandle`** : cylindre 7 segments + petite flamme.
- **`createAltar(rng)`** : 4 pierres `stoneGeos` mises à l'échelle et teintées (clones du matériau), nappe rouge (Box), liseré doré, emblème (`OctahedronGeometry`), 5 bougies, calice (3 cylindres).
- **`createRoseWindow`** : `CircleGeometry(0.72, 24)` texturée, cadre `TorusGeometry`, halo bleu additif. Posée au-dessus de l'autel.
- **`createSkeleton`** : tout est construit à la main en repère local.
  - `bone(a, b, r)` : cylindre 5 segments orienté par `setFromUnitVectors` entre deux points, avec un nœud `Icosahedron` à chaque bout.
  - Colonne : 10 vertèbres (Box) interpolées. Côtes : 5 `TorusGeometry` partiels. Crâne : sphère + boîtes + cônes pour les orbites et le nez.
  - Plus des mains, des pieds, une épée rouillée (boîtes, cône, matériau local) et des os épars.
- **`createPillar(height, rng)`** : socles/chapiteaux en `stoneGeos`, fût `CylinderGeometry(0.34, 0.38, h-1, 8, 4)`. Les sommets sont déformés par `1 + 0.035·sin(3·atan2(z,x) + 4y + phase)`, puis `computeVertexNormals`.
- **`createBarrel`** : `LatheGeometry` (profil de 7 points, 12 segments) + 2 cercles `Torus` en fer.
- **`createCrate(size)`** : cube de bois + 4 montants et 8 barres en bois sombre.
- **`createSarcophagus`** : corps et couvercle en `stoneGeos` mis à l'échelle, croix dorée (2 boîtes).
- **`createBanner`** : `PlaneGeometry(0.85, 1.7, 1, 8)` ondulée par `z = 0.03·sin(3.2·y)`, texture de bannière, tringle (Cylinder), 2 pommeaux.
- **`createChain(from, to)`** : maillons `TorusGeometry` alternés à 90°, un tous les ~0.06.
- **`createChandelier(ceilingY)`** : anneau `Torus`, 6 bougies, 3 chaînes obliques + 1 verticale, `PointLight` 0xffb066 intensité 7 qui vacille.

### 4.7 Gemme et effets (`gems.js`, `fx.js`)
- **Géométrie de gemme** : `LatheGeometry` de 5 points `(rayon, y)`, 8 segments, convertie en `toNonIndexed` puis `computeVertexNormals` pour des facettes plates. Échelle 0.62. Matériau `createGemMaterial` (shader, section 7).
- **`Gem`** : groupe `root` > `float` (flottement) > `spin` > mesh. Il contient aussi un halo (Sprite `0xff2550`), des étincelles en orbite (`createSparkles`, 28 points calculés en vertex shader), un cercle runique au sol (`createRuneCircle`, un `PlaneGeometry(2.1, 2.1)` avec fragment shader) et une `PointLight` `0xff2a55` intensité 3.
- **`createTrophyGem()`** : `Gem` sans lumière ni anneau, transparent, `hover` 0 (écran de victoire).
- **`ParticleSystem(max)`** : tableaux typés CPU (position, vitesse, couleur, taille, alpha, vie, traînée, portance). Un seul `Points` avec attributs dynamiques. Buffer circulaire (`cursor`). `update` applique traînée exponentielle, portance et fondu.
- **`emitGemBurst`** : 170 particules sphériques + 60 en spirale (couleurs HDR > 1 pour le bloom).
- **`Embers`** : émet des braises depuis les positions monde des flammes (~5/s/source).
- **`createDust(count, min, max)`** : `Points` aléatoires dans une boîte, animés par vertex shader.
- **`Shockwaves`** : `Sprite` avec texture d'anneau, qui s'agrandit et s'efface.
- **`LightBeams`** : `CylinderGeometry(0.28, 0.28, 6, 16, 1, true)` ouvert, translaté de 3 sur Y.

### 4.8 Logo (`logo.svg`)
SVG dessiné à la main, viewBox `0 -8 800 376`. Masques (`lc-castle-mask`, `lc-moon-mask`) pour les fenêtres, la porte et le croissant de lune. Silhouette de château en `<path>`, étoiles à 4 branches, ligne « THE » encadrée de filets et de losanges, titre en `<text>` (Cinzel Decorative 900, `textLength 660`), séparateur à gemme, volutes. `main.js` supprime son `<style>@import` avant l'injection dans `#logo`.

### 4.9 Partagé accueil / jeu
- `getShared()` : matériaux, `stoneGeos`, `glowTex`.
- `makeRng`, `stoneColor`, `createTorch` (et donc `createFlame`).
- `ParticleSystem`, `Embers`, `createDust`.
- Le singleton `pointScale` (`gems.js`), uniform de taille des points.
- Le menu n'utilise que ces éléments (pierres, torches, particules, poussière). Le reste (décors, gemmes, rayons, ondes) n'est utilisé qu'en jeu.

## 5. Page d'accueil (`menu.js`, classe `Menu`)

- **Scène** : fond `0x060509`. Un `PlaneGeometry(40, 24)` en `mortarMat` à z = −0.12 sert de joint. Le mur de pierres est fait de 4 `InstancedMesh`, un par variante de `stoneGeos` (`stoneMat`).
  - 33 rangées (`r` de −16 à 16, `rowH` 0.46) sur x ∈ [−15, 15].
  - Longueur de pierre 0.75–1.3, profondeur 0.34, léger bruit de rotation et de profondeur (seed 77).
  - Rangées alternées décalées. Variante et couleur tirées au hasard par pierre.
- **Caméra** : `PerspectiveCamera(45°, near 0.1, far 50)` en `(0, 0, 7)`, regardant l'origine.
- **Lumières** :
  - `HemisphereLight(0x5664a8, 0x1a120e, 0.25)`.
  - `DirectionalLight` « lune » `0x8090d8`, intensité 0.5, en `(-6, 8, 6)`. Ombre 1024², frustum ±12 × ±9, biais −0.0015.
  - `PointLight` `glow` `0xffa860`, intensité 22, distance 14, décay 2. Ombre (1024², 512² sur mobile), biais −0.003. Elle suit le pointeur.
  - 2 torches (`createTorch({lightIntensity: 12, distance: 8})`, z = 0.2). Elles sont placées symétriquement dans `resize()` : x = ±clamp(0.8·demi-largeur visible, 1, 5.2) ; y = −0.25 (ou −0.62·demi-hauteur en portrait).
- **Animations** :
  - Le `glow` suit `pointer` (lerp exponentiel, taux 2.5). Position = pointeur × 0.85 × demi-champ visible, z = 2.3. Scintillement : `0.9 + 0.05·sin(9.1t) + 0.04·sin(17.3t)`.
  - Après 4 s sans entrée, `target` flâne selon deux sinus.
  - Légère parallaxe : caméra ±0.25 en x, ±0.15 en y, `lookAt(0,0,0)`.
  - Braises (`ParticleSystem(260)` + `Embers` sur la position de flamme de chaque torche), poussière (240 points, 120 sur mobile).
  - Séquence DOM dans `boot()` : fondu d'entrée, apparition du logo (`.show`, ~2.4 s), puis le bouton « Jouer » s'active après 1.5 s.
- **Interactions** : `pointermove` et `pointerdown` sur `window` déplacent la lumière. Le bouton « Jouer » lance la transition vers le jeu. `dispose()` retire les écouteurs.

## 6. Jeu

### 6.1 Scène et caméra (`game.js`)
- Fond `0x07060c`, `FogExp2(0x0b0914, 0.038)`.
- `PerspectiveCamera(70°, near 0.05, far 80)`. Le FOV passe à 78° si `aspect < 0.8` (`Game.resize`).
- **Lumières globales** : `HemisphereLight(0x7084d8, 0x2a1a14, 0.85)`. `PointLight` chaude `0xffd6a8` (intensité 1.6, distance 7, décay 2) enfant de la caméra, en `(0, 0.35, 0.2)`.
- **Lumières du donjon** (`level.js`) : une `PointLight` par torche murale (intensité 14, distance 9, `0xff9448`), les bougies de l'autel, le lustre (intensité 7, distance 9, `0xffb066`) et une lumière par gemme (3). Seules les `maxShadows` torches prioritaires projettent des ombres (6 desktop / 3 mobile ; map 512², biais −0.004, `normalBias` 0.03, rayon 3). Ordre : `SHADOW_PRIORITY` (`'2,5'`, `'8,1'`, ...).

### 6.2 Grille et construction (`level.js`)
- `MAP` : tableau de 17 chaînes de 21 caractères (`w = 21`, `h = 17`). Un `console.warn` signale une ligne de longueur différente.
- `CELL = 2` (m), `WALL_H = 3.6`. Case `(i, j)` → monde `(i·2, 0, j·2)`. Inverse : `cellOf(x, z) = (round(x/2), round(z/2))`. Hors carte = mur.
- Légende : `#` mur, `.` sol, `P` départ (10, 15), `G` gemme, `t` torche (sur le mur voisin), `b` bannière, `A` autel, `S` squelette, `C` pilier, `B` tonneaux, `K` caisses, `X` sarcophage, `h` lustre.
- **Cases bloquantes** : `BLOCKING = {# A S C B K X}`. `t`, `b`, `P`, `G`, `h` sont franchissables. `wallDir` donne la direction du mur voisin (ordre N, E, S, O).
- **Gemmes** : 3 cases `G` → (10, 2), (2, 6), (18, 10).
- **Murs** (`build`) :
  - Pour chaque mur adjacent (8-voisinage) à une case ouverte : un cube de mortier `BoxGeometry(2, 3.6, 2)` instancié.
  - Sur chaque face donnant sur une case ouverte : 8 rangées (`rowH = 0.45`) de pierres. Longueur 0.5–0.95 (0.3–0.8 pour la première), `DEPTH 0.3`, saillie `OUT 0.06`. Les coins saillants sont prolongés de `EXT 0.21`.
  - Bruit sur position, rotation et échelle. 4 `InstancedMesh` (par variante), couleurs par instance.
- **Sol** : 4 dalles par case ouverte (échelle 0.95 × 0.16 × 0.95, y ≈ −0.075, bruit de pose), `floorMat`. Plan de mortier sous le sol (y = −0.1).
- **Plafond** : `PlaneGeometry` à `y = WALL_H`, clone de `stoneMat` (teinte 0x3a3444, `map` et `normalMap` clonées avec `repeat = (w, h)`). Poutres : `BoxGeometry(W, 0.32, 0.36)` en bois sombre, une rangée sur deux.
- **Décor** : boucle sur la carte, `switch` par caractère.
  - Les objets ancrés (bannière, autel, squelette, rosace) sont orientés vers l'intérieur par un `holder` tourné de `atan2(-dx, -dz)`.
  - Les torches sont à y = 1.95, décalées de `CELL/2 − 0.2` vers le mur.
  - Tonneaux : 2 à 3, dont un couché. Caisses : 1 à 2, empilées.
  - Les éléments animés (`torch`, `altar`, `chandelier`) sont dans `this.animated`, mis à jour par `Level.update(t)`.
- `flameWorld` : positions monde des flammes (pour les braises). `bounds` : boîte de la poussière.

### 6.3 Contrôles (`player.js`, classe `Player`)
Entrées sur le canvas, par Pointer Events. Il n'y a **pas de clavier**.

| Entrée | Action |
|---|---|
| Glisser (> 6 px souris, > 12 px tactile) | Orienter la vue : yaw += dx·sens, pitch += dy·sens (sens 0.0034 souris / 0.0052 tactile), pitch borné à [−1.15, 0.65] |
| Clic / tap sans glisser | `tap` : picking, validation, déplacement ou rejet |
| Survol souris | Surligne la dalle visée (`hover`), curseur `pointer` ou `not-allowed` |
| Clic droit | Menu contextuel bloqué |

- **Caméra** : `rotation.order = 'YXZ'`, hauteur d'yeux `EYE = 1.62`, pitch initial −0.12. `applyCamera` ajoute un balancement (`bob`, amplitude liée à la vitesse) et une légère respiration.
- **Déplacement** : en ligne droite de la position courante au centre de la case cible. Durée `max(0.45, dist/3.4 + 0.25)` (`SPEED = 3.4`), interpolation easeInOutQuad. Pendant le trajet, la caméra s'oriente vers la direction (`lerpAngle`, taux 3.2) sauf si l'utilisateur glisse. Un nouveau tap redirige depuis la position courante. `onFirstMove` masque l'indice après 2.5 s.
- **Marqueurs au sol** : 2 `PlaneGeometry(1.92)` en `ShaderMaterial` additif : `hover` (`makeTileMaterial`) et `ping` (`makePingMaterial`, anneau convergent + losange pendant le trajet ; rouge si invalide).

### 6.4 Collisions
Pas de physique continue : on valide le trajet avant de partir.
- **`pickCell(ray)`** : ray-marching pas 0.05 le long du rayon jusqu'au sol. Retourne `null` si le rayon traverse un mur (`#`). Si le rayon traverse un obstacle sous 1.1 m (`A S C B K X`), la case est renvoyée avec `walkable:false`. Sinon renvoie la case du sol (`walkable` selon `isWalkable`). Rayons trop horizontaux (`d.y > −0.02`) ignorés.
- **`lineClear(a, b, radius = 0.32)`** : échantillonne le segment tous les ~0.1 m, avec 3 lignes parallèles (décalage −r, 0, +r). Chaque échantillon doit tomber sur une case marchable.
- **Cas gérés** : clic sur mur (ignoré), sur obstacle ou chemin bloqué (ping rouge `flashInvalid`), sur la case courante ou déjà ciblée (ignoré). Il n'y a pas de pathfinding : un trajet non rectiligne doit se faire en plusieurs clics.
- Le ramassage des gemmes est un test de distance (6.5), pas une collision.

### 6.5 Boucle de jeu, score, fin (`Game`)
- **`update(dt, time)`** : `level.update`, `gem.update` ×3, `player.update`, `embers.update`, `ps.update`, uniform `uTime` de la poussière, `shock.update`, `beams.update`, puis `updateVictory` si `state === 'victory'`.
- **Départ** (`start`) : réinitialise gemmes, HUD, joueur (`level.start`, yaw 0), `state = 'play'`. Sert aussi pour « Rejouer ».
- **Collecte** : `Player.onMove` → `checkGems`. Une gemme `idle` à moins de `PICK_RADIUS = 1.25` (distance en XZ) déclenche `collect`.
  - `Gem.collect` : montée 0.8 s vers un point devant la caméra (1.45 m), rotation accélérée, flash. Implosion 0.22 s (`easeInBack`). Puis burst : particules `emitGemBurst`, 2 `Shockwaves`, 1 `LightBeam`, `flashScreen`, gemme volante DOM (`Hud.flyGem`) vers son slot. Fondu de la lumière puis `state = 'done'`, le nœud est masqué.
- **Fin de partie** : quand la 3ᵉ gemme est ramassée, `startVictory` démarre 650 ms après la fin de l'animation `flyGem`.
  - `buildVictory` (créée une fois) est attachée à la caméra : voile sombre, avec `onAfterRender` qui appelle `clearDepth` pour dessiner les gemmes par-dessus le décor. Cercle runique (`uOpacity` en fondu), 3 `createTrophyGem` en orbite elliptique (rayon adapté à l'aspect), apparition avec ressort élastique, pluie d'étincelles (`ParticleSystem(300)` sans test de profondeur).
  - Le DOM `#victory` affiche « Bravo ! », des étincelles CSS (`.spark`, 46, ou 26 si largeur < 600) et le bouton « Rejouer » qui relance la partie via `fadeOut` → `game.start()` → `fadeIn`.
- Pas de défaite, pas de minuteur, pas de score chiffré : le « score » est le compteur 0 → 3 du HUD.

### 6.6 HUD (`hud.js`, DOM)
Compteur de 3 emplacements SVG (`<use href="#gem-icon">`, dégradé `#gem-grad`) + `X / 3`. Indice textuel qui se masque. Flash blanc de 90 ms (`#flash`). La gemme volante est un élément DOM animé par transition CSS (sécurité par `setTimeout` de 1.2 s).

## 7. Effets (shaders)

Tous les shaders sont des `ShaderMaterial` écrits en GLSL dans des template strings. Seul le bloom utilise les passes de `three/addons`.

| Effet | Type | Uniforms principaux | Fichier / usage |
|---|---|---|---|
| Flamme | Vertex + fragment | `uTime`, `uSeed`, `uEdge`, `uCore`, `uIntensity` | `assets.js` `createFlameMaterial` ; torches, bougies, lustre. Le vertex déforme (sinus selon la hauteur, étirement) ; le fragment colore via fresnel (`dot(N,V)`), additif. |
| Gemme | Fragment (vertex minimal) | `uTime`, `uGlow`, `uFlash`, `uOpacity`, `uSeed` | `gems.js` `createGemMaterial` ; `Gem`. Bruit 3D fbm sur le vecteur réfracté (tourbillon + veines), reflets spéculaires, scintillement par facette (`hash13`), fresnel, bandes de runes montantes. Contient une copie GLSL de `hash13`/`vnoise`/`fbm`. |
| Étincelles en orbite | Vertex + fragment (points) | `uTime`, `uSize`, `uScale` (= `pointScale`), `uOpacity`, attribut `aSeed` | `gems.js` `createSparkles` ; positions entièrement calculées dans le vertex shader, sprite en étoile dans le fragment. |
| Cercle runique | Fragment | `uTime`, `uOpacity` | `gems.js` `createRuneCircle` ; sol des gemmes et scène de victoire. Anneaux, runes pseudo-aléatoires (`h11`) tournantes, étoile à 6 branches, halo. |
| Particules | Vertex + fragment (points) | `uScale` ; attributs `aSize`, `aAlpha`, `aColor` | `fx.js` `ParticleSystem` ; explosions, braises, victoire. Taille atténuée par la distance, disque doux. |
| Poussière | Vertex + fragment (points) | `uTime`, `uScale` ; attribut `aSeed` | `fx.js` `createDust` ; menu et jeu. Dérive sinusoïdale dans le vertex shader, fondu avec la distance. |
| Rayon de lumière | Vertex + fragment | `uTime`, `uOpacity` | `fx.js` `LightBeams.spawn` ; collecte. Dégradé vertical, bandes animées, additif, double face. |
| Tuile de survol | Vertex + fragment | `uColor`, `uOpacity`, `uTime` | `player.js` `makeTileMaterial` ; dalle visée. Bords et coins en SDF carré, pulsation. |
| Ping de destination | Vertex + fragment | `uColor`, `uProgress`, `uTime`, `uHold` | `player.js` `makePingMaterial` ; anneau convergent, losange. |
| Bloom | Post-processing | `strength`, `radius`, `threshold` | `main.js` `UnrealBloomPass`, puis `OutputPass`. Réglé par `setBloom`. |
| Tone mapping | Renderer | — | `ACESFilmicToneMapping`, exposition 1.3 (appliqué par `OutputPass`). |

Toutes les couleurs HDR (valeurs > 1 pour particules et shaders additifs) alimentent le bloom.

## Points ambigus et limites constatées
- **Non déterministe** : `Math.random()` est utilisé pour les trous et fissures de `createStoneTextures`, les phases des flammes (`uSeed`, `seed` de `createTorch`), la phase des gemmes, les étincelles et les particules. Seules les géométries et couleurs du donjon et du menu viennent de `makeRng`.
- `plan.md` indique un logo « inline » dans `index.html` ; le code charge en réalité `logo.svg` par `fetch` (`loadLogo`). Seule l'icône de gemme du HUD est inline (`<symbol id="gem-icon">`).
- `createChain` n'est utilisée que par `createChandelier`.
- Le fond de la victoire repose sur `onAfterRender` + `clearDepth` : mécanisme spécifique à three.js, dépendant de l'état interne du renderer (`state.buffers.depth.setMask(true)`).
- Aucun test, aucun linter, aucune configuration de build n'existe dans le dossier.
