import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

/**
 * Bloom « pulsé » : comme le bloom fixe, mais l'intensité de la lueur oscille dans le temps,
 * comme une respiration. Seule la force change ; le rayon et le seuil restent fixes. Réglages par défaut plus marqués que le bloom fixe, pour que la pulsation se voie.
 *
 * `{ renderer, scene, camera }` : la scène à rendre. Renvoie { render(delta, time), dispose() }.
 */
export function createPulsedBloom({ renderer, scene, camera }) {
  const params = {
    strength: 1.0,       // intensité moyenne de la lueur
    pulseAmplitude: 0.9, // écart d'intensité autour de la moyenne (la force varie de strength ± amplitude)
    pulseSpeed: 2.5,     // vitesse de la pulsation (rad/s)
    radius: 0.8,         // distance sur laquelle la lueur s'étale
    threshold: 0.2,      // luminosité à partir de laquelle un pixel brille (bas : la gemme elle-même pulse)
    antialiasSamples: 4, // anticrénelage (MSAA) : le rendu hors écran n'en a pas par défaut
  };

  // Chaîne : rendu de la scène → bloom → conversion finale vers l'écran (tone mapping + sRGB).
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: params.antialiasSamples });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  const bloomPass = new UnrealBloomPass(new THREE.Vector2(256, 256), params.strength, params.radius, params.threshold);
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());

  function resize() {
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(window.innerWidth, window.innerHeight);
  }
  window.addEventListener('resize', resize);
  resize();

  const render = (delta, time) => {
    bloomPass.strength = params.strength + params.pulseAmplitude * Math.sin(time * params.pulseSpeed);
    composer.render(delta);
  };
  const dispose = () => {
    window.removeEventListener('resize', resize);
    composer.dispose();
  };

  return { render, dispose };
}
