import * as THREE from 'three';

/** Forme « astra-medium » : octaèdre étiré en hauteur (source : astra-6.3-medium). */
export function createAstraMediumGeometry() {
  const geometry = new THREE.OctahedronGeometry(0.46);
  geometry.scale(1, 1.48, 1);
  return geometry;
}
