import * as THREE from 'three';
import { buildLevel } from './level.js';
import { GemSystem, Particles } from './gems.js';
import { FPSController } from './controls.js';
import { makeStoneCanvas } from './assets.js';
import {
  dom,
  transition,
  setCount,
  flashScreen,
  hideHint,
  showHint,
  showVictory,
  createVictoryView,
} from './ui.js';

// ---------- fond de l'accueil : mur de pierre en relief ----------
const menuStone = makeStoneCanvas({ size: 1024, rows: 9, cols: 6, base: [78, 76, 88], seed: 3 });
dom.menu.style.backgroundImage = `url(${menuStone.toDataURL('image/jpeg', 0.9)})`;

// ---------- rendu 3D ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
renderer.outputColorSpace = THREE.SRGBColorSpace;
dom.game.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x07070d);
scene.fog = new THREE.Fog(0x07070d, 9, 30);

const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.05, 60);

const particles = new Particles(scene);
const level = buildLevel({ scene, particles });
const gems = new GemSystem({ scene, camera, particles });
const controls = new FPSController({
  camera,
  dom: renderer.domElement,
  onArrive: (i, j) => onArrive(i, j),
});

const victoryView = createVictoryView(document.getElementById('bravo-canvas'));

// ---------- état du jeu ----------
let state = 'menu'; // 'menu' | 'game' | 'victory'
let busy = false;

function onArrive(i, j) {
  hideHint();
  const gem = gems.find(i, j);
  if (!gem) return;
  gems.collect(gem);
  setCount(gems.count);
  flashScreen();
  if (gems.count === gems.total) {
    setTimeout(() => {
      state = 'victory';
      showVictory(true);
      victoryView.resize();
    }, 1800);
  }
}

// ---------- boutons ----------
document.getElementById('play-btn').addEventListener('click', async () => {
  if (state !== 'menu' || busy) return;
  busy = true;
  await transition(() => {
    dom.menu.classList.add('hidden');
    dom.game.classList.remove('hidden');
    state = 'game';
    setCount(0);
    showHint();
  });
  busy = false;
});

document.getElementById('replay-btn').addEventListener('click', async () => {
  if (state !== 'victory' || busy) return;
  busy = true;
  await transition(() => {
    showVictory(false);
    gems.reset();
    controls.reset();
    setCount(0);
    showHint();
    state = 'game';
  });
  busy = false;
});

// ---------- redimensionnement ----------
window.addEventListener('resize', () => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  victoryView.resize();
});

// ---------- boucle ----------
const clock = new THREE.Clock();
let elapsed = 0;

function loop() {
  const dt = Math.min(clock.getDelta(), 0.05);
  elapsed += dt;

  if (state !== 'menu') {
    controls.update(dt);
    level.update(elapsed, dt);
    gems.update(dt, elapsed);
    particles.update(dt);
    renderer.render(scene, camera);
  }
  if (state === 'victory') victoryView.update(dt, elapsed);

  requestAnimationFrame(loop);
}

// Le joueur démarre au bon endroit, face à la salle
controls.reset();
loop();
