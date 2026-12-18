import * as THREE from 'three';

const SIDES = 6;
const POINT_BOTTOM = [0, -0.58, 0];
const POINT_TOP = [0, 0.56, 0];

/** Point d'un anneau de facettes : `index` peut être fractionnaire pour décaler l'anneau. */
function ringPoint(index, radius, y) {
  const angle = (index * Math.PI * 2) / SIDES;
  return [radius * Math.cos(angle), y, radius * Math.sin(angle)];
}

/**
 * Forme « astra-high » : rubis à 3 anneaux de facettes décalés (source : astra-6.3-high).
 * L'attribut `edge` (coordonnées barycentriques) sert aux shaders qui dessinent les arêtes.
 */
export function createAstraHighGeometry() {
  const positions = [];
  const edges = [];

  const addFace = (a, b, c) => {
    positions.push(...a, ...b, ...c);
    edges.push(1, 0, 0, 0, 1, 0, 0, 0, 1);
  };

  for (let i = 0; i < SIDES; i++) {
    const lowA = ringPoint(i, 0.36, -0.09);
    const lowB = ringPoint(i + 1, 0.36, -0.09);
    const highA = ringPoint(i + 0.5, 0.355, 0.19);
    const highB = ringPoint(i + 1.5, 0.355, 0.19);
    addFace(POINT_BOTTOM, lowA, lowB);
    addFace(lowA, highA, lowB);
    addFace(highA, highB, lowB);
    addFace(highA, POINT_TOP, highB);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('edge', new THREE.Float32BufferAttribute(edges, 3));
  geometry.computeVertexNormals();
  return geometry;
}
