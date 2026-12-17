import * as THREE from 'three';
import { createGem, animateGem, burst, Particles } from './gems.js';

const $ = (id) => document.getElementById(id);

export const dom = {
  fade: $('fade'),
  menu: $('menu'),
  game: $('game'),
  victory: $('victory'),
  count: $('count'),
  counter: $('gem-counter'),
  hint: $('hint'),
  flash: $('flash'),
};

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Fondu au noir, change l'écran au milieu, puis refait apparaître
export async function transition(swap) {
  dom.fade.classList.add('on');
  await sleep(850);
  swap();
  await sleep(120);
  dom.fade.classList.remove('on');
  await sleep(850);
}

export function setCount(n) {
  dom.count.textContent = n;
  dom.counter.classList.remove('pulse');
  void dom.counter.offsetWidth; // relance l'animation CSS
  dom.counter.classList.add('pulse');
}

export function flashScreen() {
  dom.flash.classList.add('on');
  setTimeout(() => dom.flash.classList.remove('on'), 140);
}

export function hideHint() {
  dom.hint.classList.add('gone');
}

export function showHint() {
  dom.hint.classList.remove('gone');
}

export function showVictory(show) {
  dom.victory.classList.toggle('show', show);
}

// Vue "Bravo" : les trois gemmes animées dans leur propre rendu
export function createVictoryView(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 50);
  camera.position.set(0, 0.2, 7.5);

  scene.add(new THREE.AmbientLight(0x553333, 0.9));
  const key = new THREE.PointLight(0xffd9b0, 40, 0, 2);
  key.position.set(0, 2.5, 4);
  scene.add(key);
  const rim = new THREE.PointLight(0xff3344, 25, 0, 2);
  rim.position.set(-3, 1, -2);
  scene.add(rim);

  const particles = new Particles(scene);
  const gems = [-2.3, 0, 2.3].map((x) => {
    const g = createGem(new THREE.Vector3(x, 0, 0));
    g.group.scale.setScalar(1.25);
    scene.add(g.group);
    return g;
  });

  let burstTimer = 0;
  return {
    resize() {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    },
    update(dt, t) {
      for (const g of gems) animateGem(g, t, dt);
      burstTimer -= dt;
      if (burstTimer <= 0) {
        burstTimer = 0.5;
        const g = gems[Math.floor(Math.random() * gems.length)];
        burst(particles, g.group.position, 20);
      }
      particles.update(dt);
      renderer.render(scene, camera);
    },
  };
}
