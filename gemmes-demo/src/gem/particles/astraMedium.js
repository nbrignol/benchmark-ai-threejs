import * as THREE from 'three';

/**
 * Particules « astra-medium » : petits octaèdres qui tournent autour de la gemme en montant,
 * puis reviennent en bas (colonne en spirale). Source : astra-6.3-medium.
 *
 * `color` : couleur choisie pour la gemme ; `shape` : { height, radius } de la forme courante.
 * Renvoie { object, update(time), dispose() }.
 */
export function createAstraMediumParticles({ color, shape }) {
  const params = {
    particleCount: 24,        // nombre de débris
    particleSize: 0.02,       // rayon d'un débris (la forme fait 1 de haut)
    orbitRadiusFactor: 1.13,  // rayon d'orbite = rayon de la forme × ce facteur
    orbitRadiusJitter: 0.1,   // variation de rayon d'un débris à l'autre
    heightFactor: 1.32,       // hauteur de la colonne = hauteur de la forme × ce facteur
    orbitSpeed: 1,            // vitesse de rotation autour de la gemme (rad/s)
    risingSpeed: 0.45,        // vitesse de montée (colonnes parcourues par seconde)
    angleStep: 2.4,           // décalage d'angle entre deux débris consécutifs (rad)
    colorLightness: 0.45,     // 0 = couleur de la gemme, 1 = blanc
  };

  const geometry = new THREE.OctahedronGeometry(params.particleSize);
  const material = new THREE.MeshBasicMaterial({
    color: color.clone().lerp(new THREE.Color(1, 1, 1), params.colorLightness),
  });
  const debris = new THREE.InstancedMesh(geometry, material, params.particleCount);
  debris.frustumCulled = false; // les instances bougent : la boîte englobante initiale ne vaut plus

  const placeholder = new THREE.Object3D();

  /** Place chaque débris sur sa spirale à l'instant `time`. */
  function update(time) {
    for (let k = 0; k < params.particleCount; k++) {
      const angle = k * params.angleStep + time * params.orbitSpeed;
      const radius = shape.radius * params.orbitRadiusFactor + params.orbitRadiusJitter * Math.sin(k);
      const rise = (k / params.particleCount + time * params.risingSpeed) % 1;

      placeholder.position.set(
        Math.sin(angle) * radius,
        (rise - 0.5) * shape.height * params.heightFactor,
        Math.cos(angle) * radius,
      );
      placeholder.updateMatrix();
      debris.setMatrixAt(k, placeholder.matrix);
    }
    debris.instanceMatrix.needsUpdate = true;
  }
  update(0);

  const dispose = () => {
    geometry.dispose();
    material.dispose();
    debris.dispose();
  };

  return { object: debris, update, dispose };
}
