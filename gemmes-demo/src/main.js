import * as THREE from 'three';
import config from './config/options.json';
import { createScene } from './scene/createScene.js';
import { createGem } from './gem/createGem.js';
import { createHud } from './hud/hud.js';

// Choix courants : une valeur par catégorie, initialisée avec les défauts du JSON.
const choices = Object.fromEntries(
  Object.entries(config.categories).map(([id, category]) => [id, category.default]),
);

const stage = createScene(document.getElementById('gl'), config.scene);
const gem = createGem(config, choices, stage.pointScale);
stage.scene.add(gem.object);

createHud(document.getElementById('hud'), config.categories, (category, optionId) => {
  choices[category] = optionId;
  gem.apply(category);
});

const clock = new THREE.Clock();
stage.renderer.setAnimationLoop(() => {
  const delta = clock.getDelta();
  gem.update(clock.elapsedTime, delta);
  stage.render();
});
