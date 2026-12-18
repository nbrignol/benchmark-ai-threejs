import * as THREE from 'three';

/** Shader « flat » : couleur unie, sans éclairage. */
export function createFlatMaterial({ color }) {
  return new THREE.MeshBasicMaterial({ color });
}
