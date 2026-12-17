# Analyse — The Lost Castle (`opus-5.5-extra-high`)

Jeu FPS « point-and-click » en Three.js dans un donjon low poly. Tout est procédural. Aucun build.

## 1. Dépendances

| Librairie | Version | Rôle |
|---|---|---|
| `three` | 0.170.0 | Moteur 3D. Chargé par `import()` dynamique via une import map. |
| `three/addons/postprocessing/EffectComposer.js` | idem | Chaîne de post-traitement. |
| `.../Pass.js` (`Pass`, `FullScreenQuad`) | idem | Base de la `ScenePass` maison. |
| `.../UnrealBloomPass.js` | idem | Bloom. |
| `.../ShaderPass.js` | idem | Passe `gradePass`. |
| `.../OutputPass.js` | idem | Tone mapping + sRGB en fin de chaîne. |
| `three/addons/utils/BufferGeometryUtils.js` | idem | `mergeGeometries`, `mergeVertices`. |
| Google Fonts « Cinzel » | 500/700/900 | Police de l'UI (le logo n'en utilise pas). |
| WebAudio (natif) | — | Sons synthétisés, aucun fichier audio. |

- **CDN** : l'import map est écrite dans `index.html` à partir d'une liste jsDelivr → unpkg → esm.sh. `?cdn=N` choisit la source.
- Si l'import échoue, `main.js` `boot()` recharge la page avec la source suivante. Après la dernière, `ui.showError`.
- **Chargement** : scripts classiques (namespace global `window.LC`). Fonctionne aussi en `file://` d'après `PLAN.md` (non vérifié ici).

## 2. Architecture globale

### Flux d'exécution
1. `index.html` charge dans l'ordre : `core` → `shaders` → `level` → `assets` → `gems` → `world` → `menu` → `controls` → `audio` → `ui` → `main`.
2. Chaque script s'enregistre sur `LC` (aucun n'exécute de code Three à ce stade).
3. `main.js` : `boot()` → `LC.ui.init()` → imports Three + addons → `window.THREE`, `LC.addons` → `start()`.
4. `start()` crée le renderer, `Level`, `buildMenu()`, `buildWorld(level)`, `Victory`, la caméra de jeu, le composer et `Controls`.
5. `frame()` (`requestAnimationFrame`) tourne en continu.

### Renderer
- `WebGLRenderer` : `antialias: false` (le MSAA est dans la `ScenePass`), `ACESFilmicToneMapping` (`?neutral` → `NeutralToneMapping`).
- Ombres `PCFSoftShadowMap`, **statiques** : `autoUpdate = false`, `needsUpdate = true` à chaque `resize()` et `enterGame()`.
- Pixel ratio plafonné à 2 (1.5 sur mobile).

### Pipeline de rendu
```
ScenePass ──► UnrealBloomPass ──► ShaderPass(gradePass) ──► OutputPass
```
- `ScenePass` (classe locale à `main.js`, étend `Pass`) :
  - rend `scene`/`camera` dans une `WebGLRenderTarget` HalfFloat (4 samples, 2 sur mobile) ;
  - rend éventuellement `overlayScene` (victoire) dans une 2ᵉ cible avec fond transparent ;
  - compose via un `FullScreenQuad` : `c = base × (1 − uVeil)`, puis `c = c × (1 − o.a) + o.rgb`.
- Bloom : `UnrealBloomPass(strength 0.75, radius 0.5, threshold 0.72)`.
- `?nopost` : rendu direct sans composer.

### Machine d'état (`state` dans `start()`)
```
menu ──Jouer──► toGame ──► game ──3 gemmes──► victory ──Rejouer──► toGame ──► game
```
- `startGame` : fondu 750 ms → `enterGame()` (échange `scenePass.scene/camera`) → fondu 1000 ms → indice.
- `startVictory` : désactive les contrôles, branche `overlayScene`, affiche l'écran DOM.
- `replay` : fondu 700 ms → `world.reset()`, `controls.reset()`, compteur à 0 → fondu 900 ms.

### Boucle `frame()`
- `dt = min(clock.getDelta(), 0.05)`.
- Si la scène active est le menu : `menu.update(time, dt)`.
- Sinon : `controls.update(dt)`, `world.update(time, dt)`, `checkGems()`.
- Puis : `victory.update` (toujours), `scenePass.veil = victory.veil`, `grade.uniforms.uTime`, `render()`.

### Gestion d'état
- Variables locales de `start()` : `state`, `collected`, `hasMoved`.
- Gemmes : machine d'état par instance (`Gem.state` : `idle` → `collecting` → `gone`).
- UI : classes CSS pilotées par `LC.ui`.
- Persistance : `localStorage['lostcastle-muted']`.

### Debug (URL)
`?play`, `?win`, `?at=x,z`, `?yaw=deg`, `?pitch=deg`, `?noshadow`, `?nopost`, `?neutral`, `?cdn=0|1|2`. `LC.debug` expose renderer, world, controls, etc.

## 3. Organisation des fichiers

```
opus-5.5-extra-high/
├── index.html        # Page : canvas, menu, HUD, victoire, import map CDN, ordre des scripts
├── logo.svg          # Logo blanc (tracés + masques), sans police
├── css/style.css     # Styles UI et animations CSS (menu, HUD, Bravo)
├── js/
│   ├── core.js       # Module de helpers, namespace LC
│   ├── shaders.js    # Module : fabriques de matériaux GLSL + gradePass
│   ├── level.js      # Classe Level + LC.MAP
│   ├── assets.js     # Module LC.assets : fabriques de géométries
│   ├── gems.js       # LC.gemGeometry, SparkPool, Gem, Victory
│   ├── world.js      # LC.buildWorld : scène du jeu
│   ├── menu.js       # LC.buildMenu : scène d'accueil
│   ├── controls.js   # Classe Controls
│   ├── audio.js      # Objet LC.audio
│   ├── ui.js         # Objet LC.ui (DOM)
│   └── main.js       # Bootstrap, ScenePass, machine d'état, boucle
├── PLAN.md           # Doc de run (hors implémentation)
└── summary.md        # Doc de run (hors implémentation)
```

| Fichier | Nature | Contenu |
|---|---|---|
| `core.js` | Module de fonctions | Constantes (`CELL=2`, `WALL_H=4`, `EYE=1.6`), `params`, `isTouch`/`isMobile`, `rng` (mulberry32), `clamp/lerp/smooth/damp/angleDiff`, `ease.*`, `noise1`, `geo.part/merge/place`, `glowTexture`, `additiveBlend`, `makeGlow`. |
| `shaders.js` | Module de fabriques | Voir section 7. |
| `level.js` | Classe | `Level` : parsing de la carte, grille, A*, picking. `LC.MAP`. |
| `assets.js` | Module de fabriques | Pierre, dalles, torche, flamme, braises, autel, squelette, pilier, tonneaux, caisses, gravats, bannière, porte, arche. |
| `gems.js` | Fonctions + 3 classes | `gemGeometry`, `SparkPool`, `Gem`, `Victory`. |
| `world.js` | Fonction | `buildWorld(level)` → `{ scene, level, gems, sparks, hover, dest, lights, update, reset }`. |
| `menu.js` | Fonction | `buildMenu()` → `{ scene, camera, resize, update }`. |
| `controls.js` | Classe | `Controls` : entrées, déplacement, bob de tête, survol. |
| `audio.js` | Objet | Synthé WebAudio. |
| `ui.js` | Objet | Fondus, menu, HUD, indice, victoire, erreur. |
| `main.js` | Script IIFE | `boot`, `makeScenePass`, `start`. |

## 4. Construction des assets (procédural)

Aucun modèle ni texture importés. Aucune `DataTexture`. Seule texture : le canvas du halo (`LC.glowTexture`). Les `uv` sont supprimés des géométries baked.

### 4.1 Helpers de base (`core.js`)
- **`LC.rng(seed)`** : mulberry32, avec `range`, `int`, `pick`, `sign`. Rend les assets identiques à chaque exécution.
- **`LC.geo.part(geo, color, opts)`** : primitive → géométrie « baked » :
  1. option `jitter` : suppression de `normal`/`uv`, `mergeVertices(1e-4)`, déplacement aléatoire de chaque sommet (watertight) ;
  2. passage en non-indexé, seul `position` est conservé ;
  3. matrice `pos`/`rot`/`quat`/`scale` appliquée ;
  4. `computeVertexNormals()` (normales de face) ;
  5. attribut `color` : couleur de base × `1 ± vary` (défaut 0.06), **une valeur par triangle**.
- **`LC.geo.merge(parts)`** : `mergeGeometries` puis `dispose` des parties.
- **`LC.geo.place`** : clone + transformation (non utilisé dans le code lu).
- `geoRng = LC.rng(9001)` : variation de couleur et jitter par défaut.

### 4.2 Matériaux (`assets.js` `A.makeMaterials`)
Un jeu **par scène** (menu et monde appellent chacun la fonction) pour garder les programmes compilés séparés.

| Clé | Type | Réglages |
|---|---|---|
| `base` | `MeshStandardMaterial` | `vertexColors`, `flatShading`, roughness 0.9, metalness 0 |
| `metal` | idem | roughness 0.5, metalness 0.3 |
| `cloth` | idem | roughness 1, `DoubleSide` |
| `inst` | idem | `color 0xffffff` (couleur par instance), roughness 0.94 |

Palette : objet `COL` (`stones[6]`, `slab[4]`, `ceiling`, `mortar`, `bone`, `iron`, `gold`, `wood*`, `clothRed/Blue`, `ruby`…).

### 4.3 Pierres et murs — partagés accueil et jeu
- **`A.stoneGeometry(seed, opts)`** : bloc unitaire construit **triangle par triangle** à partir de 4 quadruplets de sommets (face avant `F` réduite de `bevel` 0.15, anneau intermédiaire `M` à `bevelDepth` 0.24, fond `B`, sommet central `C` bombé de `dome` 0.07). Sommets perturbés par `jitter` 0.05. Orientation des triangles corrigée par produit scalaire avec le centroïde. `computeVertexNormals`.
- **`A.layoutStones(W, H, r, opts)`** : appareil à joints décalés. Rangées de hauteur `minH`–`maxH` (0.4–0.66 par défaut), largeurs `minW`–`maxW` (0.55–1.25), profondeur 0.22–0.36.
- **`A.buildStoneWalls(runs, mat, seed, opts)`** :
  - 4 variantes de `stoneGeometry` (`seed*7 + i*13 + 1`) ;
  - un `InstancedMesh` par variante, matrice = base (tangent, Y, normal) + jitter de rotation ±0.03 ;
  - couleur par instance : palette `COL.stones`, 7 % de `moss`, AO factice (assombrissement au pied et sous le plafond) ;
  - `castShadow` et `receiveShadow`.
  - Entrée : `run = { origin, tangent, normal, length, height }`.

### 4.4 Dalles — jeu uniquement
- **`A.buildSlabs(cells, mat, seed, o)`** : 3 variantes de `stoneGeometry` tournées (`rotateX ±π/2`, `bevel 0.07`, `dome 0.12`, `jitter 0.025`), instanciées.
- Sol : seed 11, `y = -0.15`, taille `CELL − 0.07`, épaisseur 0.3, `COL.slab`.
- Plafond : seed 23, `down`, `y = WALL_H + 0.15`, `COL.ceiling` + 2 teintes, `castShadow`.

### 4.5 Torche — partagée accueil et jeu
- **`torchGeometries()`** (mise en cache) : `metal` = plaque `BoxGeometry`, bras, coupelle `CylinderGeometry(7)`, boucle `TorusGeometry`, bille `IcosahedronGeometry` ; `wood` = bâton `CylinderGeometry(6)` incliné de 0.32 rad + chiffon de poix (`jitter 0.012`).
- **`flameGeometry()`** : `LatheGeometry` de 7 points de profil, 8 segments.
- **`A.flame(scale, seed, glowSize)`** : 2 meshes (extérieur `#ff7a1a→#d6241a`, intérieur `#fff4c2→#ffb02e`, échelle 0.58) avec `flameMaterial`, plus un sprite `makeGlow`. `update(t, flicker)`.
- **`A.embers(count, seed, size, rise, spread, color)`** : `Points` avec attributs `position` et `aSeed` (vec4), animés dans `emberMaterial` (torche : 12 braises, taille 0.05, montée 0.9).
- **`A.torch(mats, seed)`** : assemble le tout. `flicker = 0.65·noise1(t·7+…) + 0.35·noise1(t·17+…)`.

### 4.6 Props — jeu uniquement
| Asset | Fonction | Méthode |
|---|---|---|
| Autel | `A.altar` | `BoxGeometry` empilées (socle, corps, dalle), pilastres, panneau + octaèdre rubis ; nappe en `cloth` (boîtes + `CircleGeometry(3)`) ; filets dorés `metal` ; 6 bougies (`CylinderGeometry(7)`) avec 6 `A.flame(0.32)`. |
| Squelette | `A.skeleton(mats, seed, withHelmet)` | Crâne (icosaèdre détail 1 + mâchoire + orbites), 8 vertèbres, 4 côtes (`TorusGeometry` demi-arc), bassin (tore), os via `bone()` (cylindre à 5 côtés + 2 icosaèdres aux extrémités). Casque (`SphereGeometry` demi-sphère) **ou** épée. Rotation Y aléatoire. |
| Pilier | `A.pillar` | Cylindres 8 côtés (base, fût 3 m avec `jitter 0.035`, chapiteau), boîte 1.32, 2 tores. |
| Tonneaux | `A.barrels` | `LatheGeometry` (profil 7 points, 10 segments) + 3 cerclages `CylinderGeometry` ouverts. Géométrie en cache. 2 à 3 tonneaux, le 3ᵉ couché. |
| Caisses | `A.crates` | Boîte 0.94 + 12 arêtes + 4 croix. 3 caisses (taille 0.8, 0.7, 0.62). Géométrie en cache. |
| Gravats | `A.rubble` | 16 dodécaèdres/icosaèdres (`jitter = 25 %` du rayon), un tambour de colonne, une poutre. |
| Bannière | `A.banner` | `PlaneGeometry(1, 2, 4, 8)` déformé sommet par sommet (ondulation, queue d'aronde, bas déchiré) ; tringle + embouts ; bordures et emblème (`CircleGeometry(4)` = losange). Rouge ou bleu en alternance. |
| Porte | `A.door` | 5 planches `BoxGeometry` + demi-disque `CircleGeometry(10)` ; ferrures ; encadrement en voussoirs (9, `rot z`). |
| Arche | `A.arch` | Piédroits en blocs empilés (hauteurs 0.45–0.65), 5 claveaux en linteau. Posée sur les cellules de passage entre salles. |

Tous les props sont des `Mesh` fusionnés (1 par matériau). Les murs et dalles sont instanciés.

### 4.7 Éléments propres à `world.js`
- **Sol de fond** : `PlaneGeometry` `#100d13`.
- **Dos du plafond** : plans fusionnés `#0c0a0f`.
- **Poutres** : `BoxGeometry(len, 0.34, 0.38)` + sabots, 2 salles (`beamRooms`).
- **Noyaux de mortier** : `BoxGeometry(C, H+0.6, C)` `#17141b` pour chaque mur adjacent à un sol.
- **Trou de lune** (`MOON_HOLE = {16, 3}`) : cellule de plafond omise, puits de 4 plans (`jitter 0.12`), ciel (`PlaneGeometry` + `skyMaterial`), 9 + 5 éclats (`DodecahedronGeometry`), 90 poussières lumineuses.
- **Poussière globale** : 320 points.
- **Marqueurs** : `hover` (`PlaneGeometry` 1.92² + `tileMaterial`) et `dest` (1.8² + `destMaterial`).

### 4.8 Gemme — jeu et victoire (`gems.js`)
- **`LC.gemGeometry()`** (cache) : taille brillant, `N = 8`, anneaux `table` (y 0.15, r 0.14), `crown` (0.085, 0.235, décalé d'un demi-pas), `girdle` (0, 0.285), `pav` (−0.15, 0.16), sommet `[0, 0.15, 0]`, culasse `[0, −0.4, 0]`. 40 triangles, orientés vers l'extérieur par produit scalaire.
- **`gemVisual(seed, scale)`** : `root` > `spin` > `Mesh(gemGeometry, gemMaterial)` + halo `makeGlow(0xff1030)` + 26 `Points` orbitaux (`sparkleMaterial`).
- **`Gem`** ajoute : `PointLight(0xff1838, 4.5, 7.5)`, cercle runique `PlaneGeometry(1.9)` + `runeMaterial`, colonne `CylinderGeometry(0.26, 0.5, bh, 14, open)` + `beamMaterial`, onde `PlaneGeometry(5)` + `shockMaterial`.
- **`SparkPool(scene, max)`** : `Points` à attributs dynamiques (`position`, `aVel`, `aColor`, `aInfo` = naissance/durée/taille). Le CPU écrit à l'émission (buffer circulaire), le GPU anime (`burstMaterial`). `emit(pos, count, opts)`, `clear()`.

### 4.9 Halo, logo
- **`LC.glowTexture()`** : canvas 128×128, `createRadialGradient` (4 arrêts), `CanvasTexture` sRGB, mise en cache.
- **`LC.makeGlow`** : `Sprite` additif (`additiveBlend`, `depthWrite: false`, `fog: false`, `renderOrder 2`).
- **`additiveBlend`** : `CustomBlending` `SrcAlpha`/`One`, alpha **inchangé** (`ZeroFactor`/`OneFactor`). Sert au composite de victoire : seuls les meshes opaques (gemmes) marquent la couverture.
- **`logo.svg`** : chemins blancs (lettres en polygones, château, lune, étoiles, gemme), 2 `mask` pour les découpes. Pas de `<text>`.

### 4.10 Partage accueil / jeu
- Partagés : `LC.rng`, `LC.geo`, `makeMaterials` (instanciée 2 fois), `A.buildStoneWalls`/`stoneGeometry`/`layoutStones`, `A.torch` (+ flamme, braises), `dustMaterial`, `LC.makeGlow`.
- Jeu seul : slabs, props, gemmes, ciel, décalques, victoire.
- Accueil seul : le mur unique et le fond.

## 5. Page d'accueil (`menu.js`, `LC.buildMenu`)

### Scène
- Fond `#050407`, `Fog(#050407, 14, 32)`.
- Mur : un seul `run` de 34 × 22 (origine `[-17, -11, 0]`), `buildStoneWalls` seed 99, options `minH 0.52`, `maxH 0.86`, `minW 0.8`, `maxW 1.75`, `depthScale 1.35`, `gap 0.07`, `brightness 1.05`.
- Fond derrière le mur : `PlaneGeometry(38, 26)` `#0e0b10`, `z = -0.12`.

### Caméra
- `PerspectiveCamera(45, aspect, 0.1, 60)` en `(0, 0, 10)`. FOV 55 si `aspect < 1`.
- Mise à jour chaque frame : position décalée par la souris (±0.55 / ±0.32, amortie `LC.damp(…, 2.2)`) + dérive sinusoïdale ; `lookAt(0, 0, 0)`.

### Lumières
| Type | Couleur | Intensité | Position / remarque |
|---|---|---|---|
| `HemisphereLight` | `#7884b4` / `#2a1d18` | 0.4 | — |
| `DirectionalLight` | `#7d8cd8` | 0.18 | `(-4, 7, 6)` |
| `PointLight` ×2 (torches) | `0xff9548` | base 22 × (0.78 + 0.34·flicker), portée 16 | au bout de chaque torche ; ombre 1024² (512² mobile), bias −0.003, radius 3 |
| `PointLight` « under » | `0xff8a50` | 2.6 + 1.2·`noise1` | `(0, −5.2, 2.4)`, portée 10 |

### Assets (renvoi section 4)
- Mur de pierres (4.3), 2 torches (4.5, échelle 1.35), poussière : 220 `Points` (`dustMaterial('#ffd2a8', 0.05, 0.7)`).
- Position des torches par `placeTorches(aspect)` : paysage `x = ±clamp(halfW·0.74, 3.2, 7.2)`, `y = −0.7` ; portrait `x = ±halfW·0.58`, `y = halfH·0.52`.

### Animations
- Torches : flamme, braises, intensité de lumière (`noise1`).
- Poussière : shader (`uTime`).
- Parallaxe pointeur.
- DOM/CSS : le logo (`logo.svg`, `<img>`) apparaît en fondu, puis le bouton « Jouer » (classes `show` posées par `ui.showMenu()` 500 ms après `ui.ready()`).

### Interactions
- `pointermove` (fenêtre) → parallaxe.
- Clic sur `#play-btn` → `startGame()` : `audio.init()` + `audio.click()` (geste utilisateur requis).

## 6. Jeu (`world.js`, `controls.js`, `level.js`, `gems.js`, `main.js`)

### Scène (`buildWorld`)
- Fond `#07060b`, `FogExp2('#0b0a14', 0.052)`.
- Construction : slabs sol/plafond, mortier, murs en `runs` (`computeRuns` regroupe les faces de mur en segments droits dans 4 directions), arches, décors muraux, props, lune, poussière, gemmes, marqueurs. Détails en section 4.

### Caméra
- `PerspectiveCamera(70, aspect, 0.05, 90)`. En portrait : FOV vertical déduit d'un FOV horizontal minimal de 62°, borné à 70–96°.
- `rotation.order = 'YXZ'`. Hauteur de l'œil `LC.EYE = 1.6`.

### Lumières
| Type | Couleur | Intensité | Position / remarque |
|---|---|---|---|
| `HemisphereLight` | `#7884b4` / `#3b2c25` | 0.95 | ambiance |
| `PointLight` par torche | `0xff9548` | `base × (0.8 + 0.32·flicker)`, `base = 17 + (x·13 + z·7) % 4`, distance 13 | devant la flamme, hauteur du support 2.2 m |
| — dont 6 avec ombre | | | `SHADOW_TORCHES` : `3,1` `7,1` `14,1` `1,13` `8,12` `13,10` ; mapSize 512 (256 mobile), near 0.15, far 16 |
| `PointLight` autel | `0xffb066` | 4.2 + 1.6·`noise1` | `y = 1.75` |
| `SpotLight` lune | `0xa9bdff` | 7, angle 0.13, pénombre 0.5, decay 0 | `(16·2, 13, 3·2+5)` vers le sol, ombre 1024², near 4, far 24 |
| `PointLight` par gemme | `0xff1838` | 4.5 × (0.8 + 0.35·pulsation), distance 7.5 | suit la gemme |

### Assets (renvoi section 4)
Slabs (4.4), murs (4.3), arches/porte/bannières/torches (4.5, 4.6), props (4.6), gemmes (4.8), éléments du trou de lune (4.7).

### Grille (`level.js`)
- **`LC.MAP`** : 17 lignes × 21 colonnes. 1 caractère = 1 cellule = une dalle de 2 m.
- **Coordonnées** : cellule `(x, z)` centrée en monde `(2x, 2z)` (`toWorld`), inverse `toCell` (arrondi).
- **Légende** : `#` mur, `.` sol, `@` départ, `t` mur + torche, `f` mur + bannière, `D` mur + porte, `G` gemme flottante, `A` autel (+ gemme), `P` pilier, `S` squelette, `B` tonneaux, `C` caisses, `r` gravats.
- **Représentation** : `rows` (tableau de chaînes). `isFloor` = pas dans `#tfD`. `isWalkable` = sol et pas dans `APSBCr`. Hors carte = mur.
- `Level` extrait `start`, `gems`, `props`, `wallDecor` (avec `facing` : direction vers la cellule de sol la plus « salle »).
- Gemmes triées par distance au départ (graines stables).

### Contrôles (`Controls`, Pointer Events)
| Entrée | Action |
|---|---|
| Clic / tap court (< 650 ms, déplacement < 6 px souris, 12 px tactile) | `targetAt()` → `go(cell)` : marche vers la dalle |
| Clic sur une gemme (sphère de rayon 0.7, non masquée par un mur via `rayBlocked`) | Marche vers la cellule d'approche de la gemme |
| Clic sur prop ou mur | `nearestWalkable` (rayon ≤ 3 cellules, préfère orthogonal puis proche du joueur) |
| Glisser (souris bouton gauche / doigt) | Rotation « attrape le monde » : `yaw += dx·k`, `pitch` borné à −0.75…0.6, `k = (0.0036 souris / 0.0048 tactile) × fov/70` |
| Relâchement après glisser | Inertie de `yaw` (`exp(−6·dt)`) |
| Survol souris | Dalle `hover` + curseur `can-move` |
| Bouton son (DOM) | `audio.setMuted`, sauvé en `localStorage` |

- Pendant la marche, `autoYaw` oriente la vue vers la direction (`1 − exp(−3.4·dt)`), sauf si le joueur glisse.

### Déplacement
- Vitesse max 3.4 m/s, accélération 7.5, décélération 6. Plafond de vitesse : `√(2·DECEL·restant) + 0.3`.
- Parcours des `path` (liste de points monde) par pas de `speed·dt`. Arrivée : position forcée au centre de la dalle.
- Balancement : `bobY`, oscillation latérale et roulis, proportionnels à `amp`. Pas sonores tous les 0.78 m (`phase`).

### Collisions et chemin
- **Pas de moteur physique.** Tout passe par la grille.
- **`segmentClear(a, b, r=0.32)`** : échantillonne tous les ≤ 0.1 m, vérifie que les 4 coins `±r` du joueur sont sur des cellules marchables. Gère murs et props bloquants.
- **`findPath`** : A* 8 directions, heuristique octile, coût diagonale √2, pas de coupe de coin. File ouverte en tableau (recherche linéaire du min).
- **`route`** : ligne droite si `segmentClear`, sinon A* puis « string pulling » (on garde le point le plus loin visible depuis le courant). Retourne `null` si inaccessible.
- **`pick(origin, dir)`** : ray-marching pas 0.04, jusqu'à 45 m. Retourne la dalle touchée (`y ≤ 0.02`) ou la dernière cellule avant un mur (`wall: true`). Ignore les rayons orientés vers le haut.
- **`rayBlocked`** : pas 0.05, teste les murs.

### Gemmes et collecte
- 3 gemmes : 2 `G` (`y = 1.3`, `radius 1.05`) + 1 sur autel `A` (`y = 2.0`, `radius 2.35`). Seeds `i·2.37 + 0.5`.
- `checkGems()` (chaque frame, état `game`) : distance horizontale `home ↔ controls.pos < radius` → `audio.chime(n)` + `gem.collect(camera, { onBurst })`.
- `Gem.update` : `idle` (flottement `sin`, rotation, halo/lumière pulsés) → `collecting` en 3 phases :
  1. 0–0.32 s : montée, montée en charge (rotation, halo, flash, runes) ;
  2. 0.32–0.9 s : aspirée vers la caméra en spirale (cible = 0.75 m devant, 0.18 m en dessous) ;
  3. > 0.9 s : `onBurst` (HUD `setGems`, 3 émissions de `SparkPool` 70 + 60 + 40), onde de choc `shock` sur 0.9 s, puis `gone`.
- `Gem.reset()` remet tout à l'état initial.

### Score / fin de partie
- Score : `collected` (0–3), affiché dans le HUD (`#gem-count`, 3 icônes SVG).
- À 3 : `setTimeout(startVictory, 1100)`.
- **`Victory`** : scène et caméra (FOV 40) séparées, rendues en overlay.
  - Starburst `PlaneGeometry` à `z = −14` (`starburstMaterial`, rotation lente, opacité 0.55 max).
  - 3 `gemVisual` (échelle 1.35) entrant à `0.5 + i·0.28` s, scale `outElastic`, orbite, vague verticale.
  - Pluie d'étincelles toutes les 0.07 s (`SparkPool` 700).
  - `veil` monte à 0.8 en 1 s (assombrit le donjon dans la `ScenePass`).
- DOM : titre « Bravo ! » (lettres animées en CSS), sous-titre, bouton « Rejouer ».
- Rejouer : voir section 2.

### Autres mécanismes
- **Audio** (`LC.audio`, créé au premier geste) : `master` (0.9) → `destination`. Bus `sfx` + réverbération `ConvolverNode` (impulsion = bruit à décroissance, 2.8 s). Ambiance : bruit filtré passe-bas modulé par LFO + 3 oscillateurs triangle (55, 82.6, 110.3 Hz) + gouttes aléatoires (2.5–7.5 s). `step`, `chime(n)` (arpège transposé de `n`), `victory`, `click`.
- **HUD / UI** : `LC.ui`, fondu noir `#fade`, indice (`#hint`, texte différent tactile/souris), `#loader`, `#error`.
- **Resize** : `resize()` recalcule renderer, composer, FOV, `LC.pointScale` (taille des points), `grade.uniforms.uAspect`.
- **Warm-up** : `renderer.compile()` des 3 scènes au démarrage.

## 7. Effets (shaders)

Tous dans `js/shaders.js` (`LC.shaders.*`), sauf mention. Les particules utilisent `pointsMaterial()` (additif, `transparent`, `depthWrite: false`, uniform partagé `uScale = LC.pointScale`).

| Effet | Fonction | Type | Uniforms principaux | Utilisé dans |
|---|---|---|---|---|
| Gemme à facettes (Fresnel, scintillement par facette via `hash(floor(normale·9))`, bande lumineuse, flash) | `gemMaterial(seed)` | vertex + fragment | `uTime`, `uSeed`, `uFlash`, `uGlow` | `gems.js` `gemVisual` (jeu + victoire) |
| Flamme (lathe ondulant, dégradé en hauteur, additif) | `flameMaterial(colA, colB, intensity, height, seed)` | vertex (déformation) + fragment | `uTime`, `uSeed`, `uHeight`, `uColA`, `uColB`, `uIntensity` | `assets.js` `A.flame` (torches accueil + jeu, bougies) |
| Étincelles orbitales (étoile 4 rayons) | `sparkleMaterial(color, size)` | vertex + fragment (points) | `uTime`, `uSize`, `uRadius`, `uColor`, `uOpacity`, `uScale` | `gemVisual` |
| Braises montantes | `emberMaterial(color, size, rise, spread)` | idem | `uTime`, `uSize`, `uRise`, `uSpread`, `uColor` | `A.embers` (torches) |
| Gerbes ponctuelles (vitesse, traînée `drag`, gravité) | `burstMaterial()` | idem | `uTime`, `uGravity` 1.2, `uDrag` 2.2 ; attributs `aVel`, `aColor`, `aInfo` | `SparkPool` |
| Poussière | `dustMaterial(color, size, opacity)` | idem | `uTime`, `uSize`, `uColor`, `uOpacity` | `menu.js` (220), `world.js` (320 + 90 dans le rayon) |
| Rayon lumineux (cylindre ouvert, bord adouci par `dot(N,V)²`, stries) | `beamMaterial(color, opacity, height, fadeBottom, fadeTop)` | vertex + fragment, `DoubleSide` | `uTime`, `uColor`, `uOpacity`, `uHeight`, `uFadeBottom`, `uFadeTop` | `world.js` (rayon de lune), `Gem` (colonne) |
| Cercle runique au sol | `runeMaterial(color)` | fragment (décalque) | `uTime`, `uOpacity`, `uColor` | `Gem.rune` |
| Cadre de dalle survolée | `tileMaterial(color)` | fragment | idem | `world.hover` |
| Marqueur de destination | `destMaterial(color)` | fragment | idem | `world.dest` |
| Onde de choc | `shockMaterial(color)` | fragment | + `uProgress` | `Gem.shock` |
| Rayons de la victoire | `starburstMaterial()` | fragment, sans `polygonOffset` | `uTime`, `uOpacity` | `Victory.burst` |
| Ciel étoilé | `skyMaterial()` | vertex + fragment, avec `tonemapping_fragment` et `colorspace_fragment` | `uTime` | `world.js` (trou de lune) |
| Composite scène + overlay + voile | `ScenePass` (`main.js`) | fragment plein écran | `tBase`, `tOver`, `uVeil`, `uOver` | première passe du composer |
| Bloom | `UnrealBloomPass` (three) | post-processing | strength 0.75, radius 0.5, threshold 0.72 | composer |
| Vignette + étalonnage froid + grain | `gradePass` (`ShaderPass`) | post-processing fragment | `tDiffuse`, `uTime`, `uVignette` 0.42, `uAspect` | composer |
| Tone mapping + sRGB | `OutputPass` (three) | post-processing | — | fin du composer |

- Les décalques (`runeMaterial`, `tileMaterial`, `destMaterial`, `shockMaterial`, `starburstMaterial`) passent par `decal()` : additif, `polygonOffset −2` pour éviter le z-fighting avec le sol.
- Les valeurs de couleur > 1 (multiplicateurs) alimentent le bloom (seuil 0.72).

## Points ambigus / à vérifier
- `summary.md` annonce « 4 047 lignes » ; le décompte de `index.html` + `css/style.css` + `js/*.js` est de **4 069**. Écart non expliqué (le résumé précède le correctif CDN ajouté ensuite).
- `controls.js` appelle `hooks.onArrive` mais `main.js` ne fournit pas ce hook (appel conditionnel, sans effet).
- `LC.pointMaterials` (`core.js`) est déclaré mais jamais lu ailleurs.
- `LC.geo.place` n'est appelé nulle part dans les fichiers lus.
- `PLAN.md` cite `RenderPass` ; le code utilise la `ScenePass` maison (pas de `RenderPass`).
- Fonctionnement en `file://`, mobile/portrait et bascule CDN : annoncés dans `PLAN.md`/`summary.md` comme non testés, non vérifiés ici.
