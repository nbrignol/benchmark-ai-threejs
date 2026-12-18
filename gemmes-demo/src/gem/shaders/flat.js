import * as THREE from 'three';

/**
 * Shader « flat » : couleur unie, ombrage par facette (flatShading) pour que les facettes
 * restent lisibles. Éclairé par les lumières de la scène (config `scene.light`).
 */
export function createFlatMaterial({ color }) {
  return new THREE.MeshLambertMaterial({ color, flatShading: true });
}
