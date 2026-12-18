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

### Formes
- **Profil tourné (`LatheGeometry`)** : tableau de `[rayon, hauteur]` converti en `Vector2`.
  - [fableMedium.js](src/gem/shapes/fableMedium.js), [opusMedium.js](src/gem/shapes/opusMedium.js), [opusMediumBis.js](src/gem/shapes/opusMediumBis.js).
- **Anneau de points autour de l'axe Y** : `ringPoint` dans [astraHigh.js](src/gem/shapes/astraHigh.js) et `ring` dans [opusExtraHigh.js](src/gem/shapes/opusExtraHigh.js) (même idée, signatures différentes).

## Fichier orphelin
- [seededPoints.js](src/gem/particles/seededPoints.js) : créé pour factoriser `createSeededPoints`, puis abandonné. Plus aucun import ne le référence. À supprimer à la main (les suppressions de fichiers sont interdites à Claude).
