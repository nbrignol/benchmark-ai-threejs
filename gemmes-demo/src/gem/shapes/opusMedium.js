import * as THREE from 'three';

// Profil de taille brillant (rayon, hauteur) tourné autour de l'axe Y (source : opus-5.5-medium).
const PROFILE = [[0, -0.42], [0.27, -0.02], [0.3, 0.04], [0.18, 0.18], [0, 0.18]];
const FACETS = 8;

/** Forme « opus-medium » : lathe à 8 facettes, non indexé pour des facettes nettes. */
export function createOpusMediumGeometry() {
  const points = PROFILE.map(([radius, y]) => new THREE.Vector2(radius, y));
  return new THREE.LatheGeometry(points, FACETS).toNonIndexed();
}
