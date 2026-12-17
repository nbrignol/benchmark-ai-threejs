// [gemmes] shim : l'original importe getShared() depuis assets.js (matériaux du donjon) ; seule la texture de halo sert ici.
import { createGlowTexture } from './textures.js';
let shared = null;
export function getShared() { return shared || (shared = { glowTex: createGlowTexture() }); }
