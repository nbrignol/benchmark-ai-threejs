import { createScaleCollect } from './scale.js';
import { createExplosionCollect } from './explosion.js';
import { createFableMediumCollect } from './fableMedium.js';

// Une entrée par collecte (animation de disparition puis de réapparition, déclenchée par un clic) :
// id → fonction qui renvoie { start(), update?(time, delta), dispose?() }.
const COLLECTS = {
  'scale': createScaleCollect,
  'explosion': createExplosionCollect,
  'fable-medium': createFableMediumCollect,
};

/** Dispatch : crée la collecte `id`. `ctx` = { target, color, shape, pointScale } : le groupe à faire disparaître puis revenir, la couleur choisie,
 * les dimensions de la forme et le pointScale de la scène. */
export function createCollect(id, ctx) {
  const create = COLLECTS[id];
  if (!create) throw new Error(`Collecte inconnue : ${id}`);
  return create(ctx);
}
