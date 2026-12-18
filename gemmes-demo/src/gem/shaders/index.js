import { createFlatMaterial } from './flat.js';

// Une entrée par shader : id (celui du JSON) → fonction qui crée le matériau.
const SHADERS = {
  flat: createFlatMaterial,
};

/** Dispatch : crée le matériau `id` ; `ctx.color` est la couleur choisie. */
export function createMaterial(id, ctx) {
  const create = SHADERS[id];
  if (!create) throw new Error(`Shader inconnu : ${id}`);
  return create(ctx);
}
