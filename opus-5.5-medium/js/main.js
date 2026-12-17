// Entry point: screens, game setup, main loop.
import * as THREE from 'three';
import { createMenu } from './menu.js';
import { Level, CELL, WALL_H } from './level.js';
import { Player } from './player.js';
import { createComposer, createDust } from './fx.js';
import { startVictory } from './victory.js';

const $ = (s) => document.querySelector(s);
const fade = $('#fade');
const menuEl = $('#menu');
const hud = $('#hud');
const skipMenu = new URLSearchParams(location.search).has('play');

// ---------------- home screen ----------------
let menu = null;
if (!skipMenu) {
  menu = createMenu($('#menu-bg'));
  const reveal = () => requestAnimationFrame(() => {
    fade.classList.add('out');
    setTimeout(() => menuEl.classList.add('ready'), 300);
  });
  // wait for the fonts so the logo fades in already well-formed (but never block too long)
  Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1500))]).then(reveal);
} else {
  menuEl.remove();
  startGame();
}

$('#play')?.addEventListener('click', () => {
  fade.classList.remove('out'); // fade to black
  setTimeout(() => {
    menu?.dispose();
    menuEl.remove();
    startGame();
  }, 1150);
});

$('#replay').addEventListener('click', () => {
  fade.classList.remove('out');
  setTimeout(() => { location.search = '?play'; }, 1100);
});

// ---------------- game ----------------
function startGame() {
  const canvas = $('#game');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#07080f');
  scene.fog = new THREE.FogExp2('#0b0d18', 0.055);
  scene.add(new THREE.HemisphereLight('#6a7cc0', '#1a1620', 0.8));
  scene.add(new THREE.AmbientLight('#2a2440', 0.35));

  const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.05, 80);
  const level = new Level(scene);
  const player = new Player(camera, canvas, level, scene);
  const dust = createDust(scene, level.w * CELL, level.h * CELL, WALL_H);
  const { composer, resize: resizeComposer } = createComposer(renderer, scene, camera);

  // The lights and the shadow casters (walls, props) never move:
  // render the shadow maps once instead of every frame.
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight, false);
    resizeComposer();
  });

  // debug helper: ?play&at=x,z,yawDegrees places the player (used for screenshots)
  const at = new URLSearchParams(location.search).get('at');
  if (at) {
    const [x, z, yaw] = at.split(',').map(Number);
    player.pos.copy(level.center(x, z));
    player.yaw = THREE.MathUtils.degToRad(yaw || 0);
  }

  hud.classList.remove('hidden');
  const hint = $('#hint');
  player.onFirstMove = () => setTimeout(() => hint.classList.add('gone'), 2500);

  let collected = 0;
  let finished = false;
  const total = level.gems.length;

  function onCollected(worldPos) {
    const slot = document.querySelectorAll('.slot')[collected];
    collected++;
    const n = collected;
    // flash
    const flash = $('#flash');
    flash.classList.add('on');
    setTimeout(() => flash.classList.remove('on'), 120);
    // a gem icon flies from the 3D position to its HUD slot
    const p = worldPos.clone().project(camera);
    const sx = (p.x * 0.5 + 0.5) * innerWidth, sy = (-p.y * 0.5 + 0.5) * innerHeight;
    const fly = document.createElement('div');
    fly.className = 'fly-gem';
    fly.innerHTML = '<svg viewBox="0 0 40 48" width="36" height="44"><path d="M20 2 L36 16 L20 46 L4 16 Z" fill="#e01838" stroke="#ffb3a8" stroke-width="2" stroke-linejoin="round"/><path d="M4 16 L36 16 M12 16 L20 46 L28 16 M12 16 L20 2 L28 16" fill="none" stroke="#ffb3a8" stroke-width="1.5"/></svg>';
    const onScreen = p.z < 1 && Math.abs(p.x) < 1.2 && Math.abs(p.y) < 1.2;
    fly.style.left = (onScreen ? sx : innerWidth / 2) + 'px';
    fly.style.top = (onScreen ? sy : innerHeight / 2) + 'px';
    fly.style.transform = 'scale(1.8)';
    document.body.appendChild(fly);
    const r = slot.getBoundingClientRect();
    requestAnimationFrame(() => requestAnimationFrame(() => {
      fly.style.left = r.left + r.width / 2 + 'px';
      fly.style.top = r.top + r.height / 2 + 'px';
      fly.style.transform = 'scale(0.75) rotate(360deg)';
      fly.style.opacity = '0';
    }));
    setTimeout(() => {
      fly.remove();
      slot.classList.add('filled');
      $('#count').textContent = n;
      if (n === total) win();
    }, 900);
  }

  function win() {
    finished = true;
    player.enabled = false;
    player.hover.visible = false;
    setTimeout(() => {
      hud.style.opacity = '0';
      const v = $('#victory');
      v.classList.remove('hidden');
      startVictory($('#victory-canvas'));
      requestAnimationFrame(() => requestAnimationFrame(() => v.classList.add('show')));
    }, 1200);
  }

  // debug helper: ?play&win shows the victory screen directly
  if (new URLSearchParams(location.search).has('win')) {
    document.querySelectorAll('.slot').forEach((el) => el.classList.add('filled'));
    $('#count').textContent = total;
    win();
  }

  const clock = new THREE.Clock();
  function loop() {
    requestAnimationFrame(loop);
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;
    player.update(dt);
    level.update(t);
    dust(t);
    for (const { gem } of level.gems) {
      if (gem.state === 'idle' && !finished) {
        const dx = gem.group.position.x - player.pos.x, dz = gem.group.position.z - player.pos.z;
        if (Math.hypot(dx, dz) < CELL * 1.05) gem.collect(onCollected);
      }
      gem.update(t, dt, scene);
    }
    composer.render();
  }
  loop();

  // fade in from black
  requestAnimationFrame(() => fade.classList.add('out'));
}
