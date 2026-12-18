import * as THREE from 'three';

// Profil (rayon, hauteur) tourné autour de l'axe Y (source : fable-5.2-medium).
const PROFILE = [[0.001, -0.42], [0.27, 0.06], [0.17, 0.24], [0.001, 0.24]];
const FACETS = 6;

/** Forme « fable-medium » : lathe à 6 facettes. */
export function createFableMediumGeometry() {
  const points = PROFILE.map(([radius, y]) => new THREE.Vector2(radius, y));
  return new THREE.LatheGeometry(points, FACETS);
}
