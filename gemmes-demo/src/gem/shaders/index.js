import { createFlatMaterial } from './flat.js';
import { createAstraMediumShader } from './astraMedium.js';
import { createAstraHighShader } from './astraHigh.js';
import { createFableMediumShader } from './fableMedium.js';
import { createOpusHighShader } from './opusHigh.js';
import { createOpusHighVolumeShader } from './opusHighVolume.js';
import { createOpusMediumShader } from './opusMedium.js';
import { createOpusExtraHighShader } from './opusExtraHigh.js';

// Une entrée par shader : id (celui du JSON) → fonction qui renvoie { material, update?(time) }.
const SHADERS = {
  'flat': createFlatMaterial,
  'astra-medium': createAstraMediumShader,
  'astra-high': createAstraHighShader,
  'fable-medium': createFableMediumShader,
  'opus-high': createOpusHighShader,
  'opus-high-volume': createOpusHighVolumeShader,
  'opus-medium': createOpusMediumShader,
  'opus-extra-high': createOpusExtraHighShader,
};

/** Dispatch : crée le shader `id` ; `ctx` = { color, shape } (couleur choisie, dimensions de la forme). */
export function createShader(id, ctx) {
  const create = SHADERS[id];
  if (!create) throw new Error(`Shader inconnu : ${id}`);
  return create(ctx);
}
