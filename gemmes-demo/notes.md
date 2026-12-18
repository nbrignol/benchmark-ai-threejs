# Notes — gemmes-demo

## Doublons assumés
Chaque implémentation (forme, particules, halo, shader) est **indépendante** : pas de code partagé entre effets, même si certains morceaux se ressemblent. On les note ici pour pouvoir les retrouver si on décide un jour de factoriser.

### Particules
- **`createSeededPoints(count)`** : crée une géométrie de points avec une graine aléatoire par point (`aSeed`).
  - [fableMedium.js](src/gem/particles/fableMedium.js) : 1 graine par point (float).
  - [opusExtraHigh.js](src/gem/particles/opusExtraHigh.js) : 4 graines par point (vec4).
- **Couleur éclaircie** : `color.clone().lerp(blanc, colorLightness)` (+ `brightness` pour les shaders additifs), dans les trois effets de particules et dans le halo astra-high (par couche).
- **Fin du fragment shader** : `#include <colorspace_fragment>` (conversion de couleur en sortie, sans `OutputPass`), dans fableMedium.js, opusExtraHigh.js et le halo [astraHigh.js](src/gem/halos/astraHigh.js). À reprendre dans tout futur `ShaderMaterial`.
- **Mise en place commune** : `sparks.frustumCulled = false`, `update(time)` et `dispose()`, dans les trois effets.
- **Disque/étoile flou en fragment shader** : `smoothstep` en disque (fableMedium.js) et `starShape` (opusExtraHigh.js), deux variantes d'un même sprite de point lumineux.

### Halos
- **Billboard reculé derrière la gemme** (vertex shader : centre projeté, coins déplacés dans le plan écran, recul de `uPushBack` le long du rayon de vue + compensation de perspective) : [astraHigh.js](src/gem/halos/astraHigh.js) et [fableMedium.js](src/gem/halos/fableMedium.js). Évite le scintillement d'un plan qui couperait la gemme.
- **Couleur, `#include <colorspace_fragment>`, `dispose()`** : mêmes motifs que dans les particules.

### Shaders
- **Normale de facette par dérivées d'écran** (`normalize(cross(dFdx(vView), dFdy(vView)))`) : facettes nettes quelle que soit la forme, dans [astraMedium.js](src/gem/shaders/astraMedium.js), [astraHigh.js](src/gem/shaders/astraHigh.js) et [fableMedium.js](src/gem/shaders/fableMedium.js).
- **Bord clair (fresnel), reflet net (`pow(dot(reflected, lumière), 14)`), voile `pow(facette, n)`, `update(time)` qui pousse `uTime`** : répétés dans les trois shaders.
- **Couleur éclaircie, `#include <colorspace_fragment>`, objet `params`** : mêmes motifs que dans les particules et les halos.
- **Normale de facette par dérivées** aussi dans [opusHigh.js](src/gem/shaders/opusHigh.js) (en plus, version dans le repère de la forme pour l'identifiant de facette), avec fresnel, reflets et `update(time)` comme ci-dessus.
- **[opusHighVolume.js](src/gem/shaders/opusHighVolume.js) est une variante de [opusHigh.js](src/gem/shaders/opusHigh.js)** : bruit (`hash13`, `vnoise`, `fbm`, 3 octaves au lieu de 4), reflets, scintillement, bord clair, anneaux et `params` sont dupliqués ; seule change la lecture du nuage (marche dans un ellipsoïde au lieu de la surface).
- **[opusMedium.js](src/gem/shaders/opusMedium.js)** : normale de facette par dérivées, fresnel, étincelles, `hash` par facette, `update(time)` et `params`, dans le même esprit que les autres shaders.
- **[opusExtraHigh.js](src/gem/shaders/opusExtraHigh.js)** : mêmes motifs (normale de facette par dérivées, `hash` par facette, scintillement, bande, bord clair, respiration, `update(time)`, `params`) que opusMedium.js et opusHigh.js.

### Accessoires
- **Inclinaison vers la caméra (`viewTilt`), `update(time)`, `dispose()`, couleur choisie, objet `params`** : mêmes motifs dans [opusHigh.js](src/gem/accessories/opusHigh.js) et [astraHigh.js](src/gem/accessories/astraHigh.js) (conventions d'axe différentes : le plan d'opus fait face à +Z, les anneaux d'astra sont couchés).
- **`#include <colorspace_fragment>`** dans le fragment shader d'opusHigh.js : même motif que les shaders et les halos.

### Collectes
- **Fonctions d'adoucissement** (`easeOutCubic`, `easeInBack`, `easeOutBack`) : redéfinies dans [scale.js](src/gem/collects/scale.js) et [explosion.js](src/gem/collects/explosion.js).
- **Remise à l'échelle 1 (`dispose`), `minScale`, temps écoulé `elapsed`, recherche de la racine de la scène (`sceneRoot`), retrait des objets créés à la fin** : même mécanique dans [scale.js](src/gem/collects/scale.js), [explosion.js](src/gem/collects/explosion.js) et [fableMedium.js](src/gem/collects/fableMedium.js) (qui redéfinit aussi `easeOutBack`).
- **Étincelles** : le disque flou en fragment shader et `#include <colorspace_fragment>` se retrouvent dans fableMedium.js (collecte) et les particules de [fableMedium.js](src/gem/particles/fableMedium.js).
- **Particules calculées sur le CPU** (vertex/fragment shader de points, `#include <colorspace_fragment>`, calcul de la durée de vie) : proches de celles de [opusExtraHigh.js](src/gem/particles/opusExtraHigh.js) et [fableMedium.js](src/gem/particles/fableMedium.js), mais avec un système différent (CPU, au lieu du calcul dans le vertex shader).

### Bloom
- **Chaîne de post-traitement complète** (`WebGLRenderTarget` HalfFloat avec MSAA, `EffectComposer`, `RenderPass`, `UnrealBloomPass`, `OutputPass`, écouteur `resize`, `dispose`) : [fixed.js](src/bloom/fixed.js) et [pulsed.js](src/bloom/pulsed.js). Seule la force du bloom change entre les deux.

### Formes
- **Profil tourné (`LatheGeometry`)** : tableau de `[rayon, hauteur]` converti en `Vector2`.
  - [fableMedium.js](src/gem/shapes/fableMedium.js), [opusMedium.js](src/gem/shapes/opusMedium.js), [opusMediumBis.js](src/gem/shapes/opusMediumBis.js).
- **Anneau de points autour de l'axe Y** : `ringPoint` dans [astraHigh.js](src/gem/shapes/astraHigh.js) et `ring` dans [opusExtraHigh.js](src/gem/shapes/opusExtraHigh.js) (même idée, signatures différentes).

