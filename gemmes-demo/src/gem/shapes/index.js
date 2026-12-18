import { createCubeGeometry } from './cube.js';

// Une entrée par forme : id (celui du JSON) → fonction qui crée la géométrie.
const SHAPES = {
  cube: createCubeGeometry,
};

/** Dispatch : crée la géométrie de la forme `id`. */
export function createShape(id, ctx) {
  const create = SHAPES[id];
  if (!create) throw new Error(`Forme inconnue : ${id}`);
  return create(ctx);
}
