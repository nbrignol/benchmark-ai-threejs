import * as THREE from 'three';

const SIDES = 8;
const TABLE_TOP = [0, 0.15, 0];
const CULET = [0, -0.4, 0];
const GEM_CENTER = new THREE.Vector3(0, -0.05, 0);

/** Anneau de SIDES points à la hauteur `y` ; `angleOffset` le fait tourner. */
function ring(y, radius, angleOffset) {
  return Array.from({ length: SIDES }, (_, i) => {
    const angle = (i / SIDES) * Math.PI * 2 + angleOffset;
    return [Math.cos(angle) * radius, y, Math.sin(angle) * radius];
  });
}

/** Liste des triangles de la taille brillant (table, couronne, ceinture, pavillon, culasse). */
function buildTriangles() {
  const halfStep = Math.PI / SIDES;
  const table = ring(0.15, 0.14, 0);
  const crown = ring(0.085, 0.235, halfStep);
  const girdle = ring(0, 0.285, 0);
  const pavilion = ring(-0.15, 0.16, halfStep);

  const triangles = [];
  for (let i = 0; i < SIDES; i++) {
    const n = (i + 1) % SIDES;
    triangles.push([TABLE_TOP, table[i], table[n]]);
    triangles.push([table[i], crown[i], table[n]], [crown[i], crown[n], table[n]]);
    triangles.push([girdle[i], crown[i], girdle[n]], [crown[i], girdle[n], crown[n]]);
    triangles.push([girdle[i], pavilion[i], girdle[n]], [pavilion[i], pavilion[n], girdle[n]]);
    triangles.push([pavilion[i], CULET, pavilion[n]]);
  }
  return triangles;
}

/** Oriente le triangle pour que sa normale pointe vers l'extérieur de la gemme. */
function orientOutward([a, b, c]) {
  const va = new THREE.Vector3(...a);
  const vb = new THREE.Vector3(...b);
  const vc = new THREE.Vector3(...c);
  const normal = vb.clone().sub(va).cross(vc.clone().sub(va));
  const centroid = va.clone().add(vb).add(vc).multiplyScalar(1 / 3).sub(GEM_CENTER);
  return normal.dot(centroid) < 0 ? [a, c, b] : [a, b, c];
}

/** Forme « opus-extra-high » : taille brillant low poly dessinée à la main (source : opus-5.5-extra-high). */
export function createOpusExtraHighGeometry() {
  const positions = buildTriangles().map(orientOutward).flat(2);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}
