import * as THREE from 'three';
import config from './config/options.json';
import { createScene } from './scene/createScene.js';
import { createGem } from './gem/createGem.js';
import { createBloom } from './bloom/index.js';
import { createHud } from './hud/hud.js';
import { readUrlState, writeUrlState } from './state/urlState.js';

// Choix courants : une valeur par catégorie, lue dans l'URL (sinon défauts du JSON).
// `overrides` : paramètres de l'URL (`p.<catégorie>.<param>`), utilisés par le HUD de paramètres.
const { choices, overrides } = readUrlState(config.categories);

const stage = createScene(document.getElementById('gl'), config.scene);
const gem = createGem(config, choices, stage.pointScale);
stage.scene.add(gem.object);

// Le bloom est un post-traitement de toute la scène, pas un élément de la gemme : il a son propre cycle de vie.
let bloom = createBloom(choices.bloom, stage);

createHud(document.getElementById('hud'), config.categories, choices, (category, optionId) => {
  choices[category] = optionId;
  writeUrlState(config.categories, choices, overrides);
  if (category === 'bloom') {
    bloom?.dispose();
    bloom = createBloom(optionId, stage);
  } else {
    gem.apply(category);
  }
});

// Un clic n'importe où sur la scène (le HUD est un autre élément : ses clics ne passent pas ici) lance la collecte.
document.getElementById('gl').addEventListener('pointerdown', () => gem.triggerCollect());

const clock = new THREE.Clock();
stage.renderer.setAnimationLoop(() => {
  const delta = clock.getDelta();
  gem.update(clock.elapsedTime, delta);
  if (bloom) bloom.render(delta, clock.elapsedTime);
  else stage.render();
});
