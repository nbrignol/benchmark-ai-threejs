import * as THREE from 'three';
import { MenuBackground } from './menubg.js';
import { Level } from './level.js';
import { GemManager } from './gems.js';
import { Player } from './player.js';
import { WinScene } from './win.js';
import { initAudio, chime, fanfare, whoosh } from './audio.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);

// ------------------------------------------------------------------ renderer
const canvas = $('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.25;

const timeU = { value: 0 };               // temps partagé par tous les shaders
const sharedU = { uTime: timeU };

// ------------------------------------------------------------------ menu
const menuBg = new MenuBackground();

// ------------------------------------------------------------------ jeu
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x07060d);
scene.fog = new THREE.Fog(0x0b0916, 16, 40);

const camera = new THREE.PerspectiveCamera(72, 1, 0.1, 80);
const level = new Level(sharedU);
scene.add(level.group);
const gems = new GemManager(scene, timeU);
const player = new Player(camera, canvas, gems);
player.addToScene(scene);

// post-traitement : bloom (halo des flammes et des gemmes). Facultatif : retombe sur le rendu direct.
let composer = null;
async function setupComposer() {
  try {
    const [{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }] = await Promise.all([
      import('three/addons/postprocessing/EffectComposer.js'),
      import('three/addons/postprocessing/RenderPass.js'),
      import('three/addons/postprocessing/UnrealBloomPass.js'),
      import('three/addons/postprocessing/OutputPass.js'),
    ]);
    const size = renderer.getSize(new THREE.Vector2());
    composer = new EffectComposer(renderer);
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(size.x, size.y);
    composer.addPass(new RenderPass(scene, camera));
    composer.bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.55, 0.7, 0.82);
    composer.addPass(composer.bloom);
    composer.addPass(new OutputPass());
  } catch (e) {
    console.warn('Bloom indisponible, rendu direct', e);
    composer = null;
  }
}

// ------------------------------------------------------------------ interface
let state = 'menu';       // menu | transition | game | win
let winScene = null;

// logo en ligne (pour hériter de la police du site), repli en <img>
fetch('logo.svg').then((r) => r.text()).then((svg) => { $('logo').innerHTML = svg; })
  .catch(() => { $('logo').innerHTML = '<img src="logo.svg" alt="The Lost Castle">'; });

const fade = $('fade');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  // sur écrans étroits (portrait) on élargit le champ de vision
  camera.fov = w / h < 1 ? 86 : 72; camera.updateProjectionMatrix();
  menuBg.resize(w, h);
  if (composer) { composer.setSize(w, h); }
}
addEventListener('resize', resize);
addEventListener('orientationchange', resize);
resize();

function updateHud(count, index) {
  $('count').textContent = count;
  $('count').classList.remove('bump'); void $('count').offsetWidth; $('count').classList.add('bump');
  const icons = document.querySelectorAll('.gem-ico');
  for (let i = 0; i < icons.length; i++) icons[i].classList.toggle('on', i < count);
  void icons[0]; // eslint
}

function toast(msg, ms = 2200) {
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), ms);
}

gems.onCollect = (gem, count) => {
  chime(count - 1);
  updateHud(count, gem.index);
  const f = $('flash'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go');
  if (count < 3) toast(`Gemme ${count} / 3`);
  else finishGame();
};

player.onFirstMove = () => $('hint').classList.add('off');

async function finishGame() {
  state = 'win';
  player.enabled = false;
  toast('Les trois gemmes sont réunies…', 2600);
  await wait(2300);
  whoosh();
  if (!winScene) winScene = new WinScene($('win-gl'));
  const win = $('win');
  win.classList.remove('hidden', 'show'); void win.offsetWidth;
  win.classList.add('show');
  winScene.start();
  fanfare();
}

async function startGame() {
  if (state !== 'menu') return;
  state = 'transition';
  initAudio();
  fade.classList.remove('clear');
  await wait(950);
  $('menu').classList.add('hidden');
  $('hud').classList.remove('hidden');
  resetGame();
  state = 'game';
  player.enabled = true;
  fade.classList.add('clear');
  await wait(900);
  toast('Trouvez les trois gemmes', 3200);
}

function resetGame() {
  gems.reset(); player.reset();
  $('count').textContent = '0';
  document.querySelectorAll('.gem-ico').forEach((e) => e.classList.remove('on'));
  $('hint').classList.remove('off');
}

async function replay() {
  fade.classList.remove('clear');
  await wait(950);
  winScene && winScene.stop();
  $('win').classList.add('hidden'); $('win').classList.remove('show');
  resetGame();
  state = 'game'; player.enabled = true;
  fade.classList.add('clear');
}

$('play').addEventListener('click', startGame);
$('replay').addEventListener('click', replay);

// ------------------------------------------------------------------ boucle
const clock = new THREE.Clock();
function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, clock.getDelta());
  timeU.value += dt;
  const t = timeU.value;

  if (state === 'menu') {
    menuBg.update(t);
    renderer.render(menuBg.scene, menuBg.camera);
    return;
  }
  level.update(t);
  gems.update(dt, t, camera);
  player.update(dt, t);
  if (composer) composer.render(dt); else renderer.render(scene, camera);
}

// démarrage : fondu d'entrée de la page
await setupComposer();
resize();
requestAnimationFrame(() => fade.classList.add('clear'));
frame();

// utilitaires de test : ?auto=1 lance directement le jeu ; ?cam=x,z,yaw positionne la caméra
if (params.get('auto')) {
  $('menu').classList.add('hidden'); $('hud').classList.remove('hidden');
  state = 'game'; player.enabled = true; initAudio();
  const cam = params.get('cam');
  if (cam) { const [x, z, yaw] = cam.split(',').map(Number); player.pos.set(x, 0, z); player.yaw = player.targetYaw = yaw || 0; }
  const col = parseInt(params.get('collect') || '0', 10);
  if (col) for (let i = 0; i < col; i++) { gems.gems[i].state = 'done'; gems.gems[i].obj.group.visible = false; gems.collectedCount++; updateHud(gems.collectedCount, i); }
  if (params.get('win')) finishGame();
}
window.__game = { gems, player, level, camera, scene, renderer };
