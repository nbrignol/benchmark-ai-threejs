import { createAstraMediumParticles } from './astraMedium.js';
import { createFableMediumParticles } from './fableMedium.js';

// Une entrée par effet de particules : id → fonction qui renvoie { object, update?, dispose? }.
// 'none' ne crée rien.
const PARTICLES = {
  'none': () => null,
  'astra-medium': createAstraMediumParticles,
  'fable-medium': createFableMediumParticles,
};

/** Dispatch : crée l'effet de particules `id` (ou null). */
export function createParticles(id, ctx) {
  const create = PARTICLES[id];
  if (!create) throw new Error(`Particules inconnues : ${id}`);
  return create(ctx);
}
