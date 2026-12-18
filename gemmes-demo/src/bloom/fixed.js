import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

/**
 * Bloom « fixe » : les zones très lumineuses de l'image bavent en une lueur douce, d'intensité constante.
 * Source : gemmes/js/main.js (UnrealBloomPass). Post-traitement global : il s'applique à toute la scène
 * (gemme, particules, halo), donc se cumule avec n'importe quel autre effet.
 *
 * `{ renderer, scene, camera }` : la scène à rendre. Renvoie { render(delta, time), dispose() }.
 */
export function createFixedBloom({ renderer, scene, camera }) {
  const params = {
    strength: 0.7,       // intensité de la lueur
    radius: 0.55,        // distance sur laquelle la lueur s'étale
    threshold: 0.85,     // luminosité à partir de laquelle un pixel brille
    antialiasSamples: 4, // anticrénelage (MSAA) : le rendu hors écran n'en a pas par défaut
  };

  // Chaîne : rendu de la scène → bloom → conversion finale vers l'écran (tone mapping + sRGB).
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: params.antialiasSamples });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), params.strength, params.radius, params.threshold));
  composer.addPass(new OutputPass());

  function resize() {
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(window.innerWidth, window.innerHeight);
  }
  window.addEventListener('resize', resize);
  resize();

  const render = (delta) => composer.render(delta);
  const dispose = () => {
    window.removeEventListener('resize', resize);
    composer.dispose();
  };

  return { render, dispose };
}
