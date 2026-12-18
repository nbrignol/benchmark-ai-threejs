import { createOpusHighCircle } from './opusHigh.js';
import { createAstraHighSeal } from './astraHigh.js';

// Une entrée par accessoire : id → fonction qui renvoie { object, update?, dispose? }.
// 'none' ne crée rien.
const ACCESSORIES = {
  'none': () => null,
  'opus-high': createOpusHighCircle,
  'astra-high': createAstraHighSeal,
};

/** Dispatch : crée l'accessoire `id` (ou null). `ctx` = { color, shape, ... }. */
export function createAccessory(id, ctx) {
  const create = ACCESSORIES[id];
  if (!create) throw new Error(`Accessoire inconnu : ${id}`);
  return create(ctx);
}
