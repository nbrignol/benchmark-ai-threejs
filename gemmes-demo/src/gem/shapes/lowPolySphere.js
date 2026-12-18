import * as THREE from 'three';

/** Forme « sphère low poly » : icosaèdre subdivisé une fois (80 faces), non indexé pour des facettes nettes. */
export function createLowPolySphereGeometry() {
  return new THREE.IcosahedronGeometry(0.5, 1);
}
