// Point d'entrée : renderer unique, post-traitement (bloom), enchaînement accueil -> jeu -> victoire.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Menu } from './menu.js';
import { Game } from './game.js';
import { pointScale } from './gems.js';

const mobile = matchMedia('(pointer: coarse)').matches || /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
const $ = (s) => document.querySelector(s);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));

// Textes d'aide adaptés au type d'écran
$('.menu-hint').textContent = mobile
  ? 'Touchez une dalle pour avancer · Glissez pour regarder'
  : 'Cliquez sur une dalle pour avancer · Glissez pour regarder';
$('#hint').textContent = mobile
  ? 'Touchez une dalle pour avancer · Glissez pour regarder autour'
  : 'Cliquez sur une dalle pour avancer · Glissez pour regarder autour';

// ---------- Renderer ----------
const canvas = $('#scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
const pixelRatio = Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 2);
renderer.setPixelRatio(pixelRatio);
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.3;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const rt = new THREE.WebGLRenderTarget(innerWidth * pixelRatio, innerHeight * pixelRatio, {
  type: THREE.HalfFloatType,
  samples: mobile ? 0 : 4,
});
const composer = new EffectComposer(renderer, rt);
composer.setPixelRatio(pixelRatio);
composer.setSize(innerWidth, innerHeight);

// ---------- Scènes ----------
const menu = new Menu({ mobile });
let game = null;
let mode = 'menu';

const renderPass = new RenderPass(menu.scene, menu.camera);
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.55, 0.5, 0.82);
composer.addPass(renderPass);
composer.addPass(bloom);
composer.addPass(new OutputPass());

function setBloom(strength, radius, threshold) {
  bloom.strength = strength;
  bloom.radius = radius;
  bloom.threshold = threshold;
}

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h);
  composer.setSize(w, h);
  bloom.resolution.set(w, h);
  pointScale.value = (h * pixelRatio) / 2;
  menu.resize(w, h);
  if (game) game.resize(w, h);
}
window.addEventListener('resize', resize);
resize();

// ---------- Boucle ----------
const clock = new THREE.Clock();
let time = 0;
function loop() {
  const dt = Math.min(clock.getDelta(), 1 / 20);
  time += dt;
  if (mode === 'menu') menu.update(dt, time);
  else if (game) game.update(dt, time);
  composer.render(dt);
  requestAnimationFrame(loop);
}

// ---------- Fondus ----------
const fade = $('#fade');
async function fadeOut() {
  fade.classList.add('on');
  await wait(950);
}
async function fadeIn() {
  await nextFrame();
  await nextFrame();
  fade.classList.remove('on');
}

// ---------- Accueil ----------
async function loadLogo() {
  const holder = $('#logo');
  try {
    const res = await fetch('logo.svg');
    let svg = await res.text();
    svg = svg.replace(/<style>[\s\S]*?<\/style>/, ''); // les polices sont déjà chargées par la page
    holder.innerHTML = svg;
  } catch (e) {
    holder.innerHTML = '<h1 style="font-family:Cinzel Decorative,serif;font-size:64px;text-align:center">The Lost Castle</h1>';
  }
}

async function boot() {
  await loadLogo();
  await Promise.race([document.fonts.ready, wait(2500)]);
  requestAnimationFrame(loop);
  await wait(250);
  $('#loader').classList.add('done');
  await fadeIn();
  await wait(500);
  $('#logo').classList.add('show');
  await wait(1500);
  const btn = $('#play-btn');
  btn.disabled = false;
  btn.classList.add('show');
  $('#menu').classList.add('ready');
}

$('#play-btn').addEventListener('click', async (e) => {
  const btn = e.currentTarget;
  if (btn.disabled) return;
  btn.disabled = true;
  await fadeOut();
  $('#menu').classList.add('hidden');
  if (!game) {
    $('#loader').textContent = 'Le château s\'éveille…';
    $('#loader').classList.remove('done');
    await nextFrame();
    game = new Game(renderer, { mobile });
    game.resize(innerWidth, innerHeight);
  }
  menu.dispose();
  mode = 'game';
  renderPass.scene = game.scene;
  renderPass.camera = game.camera;
  setBloom(0.75, 0.55, 0.78);
  // les lumières et le décor du donjon sont statiques : on calcule les ombres une seule fois
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  game.start();
  // compile les shaders pendant l'écran noir
  renderer.compile(game.scene, game.camera);
  composer.render(0);
  $('#loader').classList.add('done');
  await fadeIn();
});

$('#replay-btn').addEventListener('click', async (e) => {
  const btn = e.currentTarget;
  if (btn.disabled) return;
  btn.disabled = true;
  await fadeOut();
  game.start();
  await fadeIn();
  btn.disabled = false;
});

// Accès console pour les tests automatisés (index.html?debug)
if (location.search.includes('debug')) window.__lostCastle = { get game() { return game; } };

boot();
