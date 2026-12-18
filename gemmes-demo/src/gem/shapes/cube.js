import * as THREE from 'three';

/** Forme « cube » : renvoie la géométrie, le matériau est choisi ailleurs (shaders/). */
export function createCubeGeometry() {
  return new THREE.BoxGeometry(1, 1, 1);
}
