import { createFixedBloom } from './fixed.js';
import { createPulsedBloom } from './pulsed.js';

// Une entrée par bloom : id (celui du JSON) → fonction qui renvoie { render(delta, time), dispose() }.
// 'none' ne crée rien : la scène est alors rendue directement, sans post-traitement.
const BLOOMS = {
  'none': () => null,
  'fixed': createFixedBloom,
  'pulsed': createPulsedBloom,
};

/** Dispatch : crée le bloom `id` (ou null). `stage` = { renderer, scene, camera }. */
export function createBloom(id, stage) {
  const create = BLOOMS[id];
  if (!create) throw new Error(`Bloom inconnu : ${id}`);
  return create(stage);
}
