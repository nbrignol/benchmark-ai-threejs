import * as THREE from 'three';

// Profil (rayon, hauteur) tourné autour de l'axe Y (source : opus-5.5-medium-bis).
const PROFILE = [[0, -0.46], [0.17, -0.2], [0.31, 0.04], [0.24, 0.17], [0, 0.2]];
const FACETS = 8;

/** Forme « opus-medium-bis » : lathe à 8 facettes, pavillon plus effilé, non indexé. */
export function createOpusMediumBisGeometry() {
  const points = PROFILE.map(([radius, y]) => new THREE.Vector2(radius, y));
  return new THREE.LatheGeometry(points, FACETS).toNonIndexed();
}
