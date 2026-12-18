import * as THREE from 'three';
import { createCubeGeometry } from './cube.js';
import { createLowPolySphereGeometry } from './lowPolySphere.js';
import { createAstraMediumGeometry } from './astraMedium.js';
import { createAstraHighGeometry } from './astraHigh.js';
import { createFableMediumGeometry } from './fableMedium.js';
import { createOpusMediumGeometry } from './opusMedium.js';
import { createOpusMediumBisGeometry } from './opusMediumBis.js';
import { createOpusExtraHighGeometry } from './opusExtraHigh.js';

// Une entrée par forme : id (celui du JSON) → fonction qui crée la géométrie.
const SHAPES = {
  'cube': createCubeGeometry,
  'low-poly-sphere': createLowPolySphereGeometry,
  'astra-medium': createAstraMediumGeometry,
  'astra-high': createAstraHighGeometry,
  'fable-medium': createFableMediumGeometry,
  'opus-medium': createOpusMediumGeometry,
  'opus-medium-bis': createOpusMediumBisGeometry,
  'opus-extra-high': createOpusExtraHighGeometry,
};

// Taille commune : la plus grande dimension de chaque forme vaut 1 (les sources ont des tailles très différentes).
const SHAPE_SIZE = 1;

/** Centre la géométrie sur l'origine et l'agrandit/réduit pour que sa plus grande dimension vaille SHAPE_SIZE. */
function normalizeGeometry(geometry) {
  geometry.computeBoundingBox();
  const size = geometry.boundingBox.getSize(new THREE.Vector3());
  geometry.center();
  geometry.scale(...Array(3).fill(SHAPE_SIZE / Math.max(size.x, size.y, size.z)));
  return geometry;
}

/** Dispatch : crée la géométrie de la forme `id`, normalisée. */
export function createShape(id, ctx) {
  const create = SHAPES[id];
  if (!create) throw new Error(`Forme inconnue : ${id}`);
  return normalizeGeometry(create(ctx));
}
