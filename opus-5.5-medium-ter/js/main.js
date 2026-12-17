import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { buildLevel, canWalk, cellOf, cellCenter, isWalkable, isWall, T } from './level.js';
import { Gem, createShowcase } from './gems.js';
import { Particles, POINT_SCALE } from './effects.js';
import { createMenu } from './menu.js';

const mobile = matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad/i.test(navigator.userAgent);
const $ = id => document.getElementById(id);

/* ------------------------------------------------------------------ renderer */
const canvas = $('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.5 : 1.75));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false; // the dungeon is static: render shadows on demand
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.2;

const menu = createMenu();
const composer = new EffectComposer(renderer);
const renderPass = new RenderPass(menu.scene, menu.camera);
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.6, 0.5, 0.85);
composer.addPass(renderPass);
composer.addPass(bloom);
composer.addPass(new OutputPass());

let activeCamera = menu.camera;
const _size = new THREE.Vector2();
function updatePointScale() {
  renderer.getDrawingBufferSize(_size);
  POINT_SCALE.value = (_size.y * 0.5) / Math.tan(THREE.MathUtils.degToRad(activeCamera.fov / 2));
}

/* ------------------------------------------------------------------ game state */
let level, camera, gems, particles, overParticles, showcase, marker;
let state = 'menu';
let collected = 0;
const player = { pos: new THREE.Vector3(), yaw: 0, pitch: -0.06, move: null, bob: 0 };
const icons = [...document.querySelectorAll('.gem-icon')];

function createMarker() {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color('#ffd27a') }, uTime: { value: 0 }, uAlpha: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: /* glsl */`
      uniform vec3 uColor; uniform float uTime, uAlpha; varying vec2 vUv;
      void main(){
        vec2 p = abs(vUv - 0.5) * 2.0;
        float d = max(p.x, p.y);
        float border = smoothstep(0.8, 0.9, d) * smoothstep(1.0, 0.92, d);
        float corners = step(0.55, min(p.x, p.y)) * border;
        float fill = (1.0 - d) * 0.18;
        float ring = smoothstep(0.03, 0.0, abs(length(vUv - 0.5) * 2.0 - fract(uTime * 0.8) * 0.8)) * 0.5 * (1.0 - fract(uTime * 0.8));
        float pulse = 0.75 + 0.25 * sin(uTime * 5.0);
        vec3 col = uColor * (border * 0.9 + corners * 1.4 + fill + ring) * pulse * uAlpha;
        gl_FragColor = vec4(col, 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(T * 0.9, T * 0.9).rotateX(-Math.PI / 2), mat);
  m.position.y = 0.07;
  m.renderOrder = 4;
  return m;
}

function initGame() {
  level = buildLevel({ mobile });
  camera = new THREE.PerspectiveCamera(mobile && innerWidth < innerHeight ? 78 : 70, innerWidth / innerHeight, 0.05, 80);
  camera.rotation.order = 'YXZ';
  level.scene.add(camera);

  particles = new Particles(900);
  level.scene.add(particles.points);
  overParticles = new Particles(300);
  overParticles.material.depthTest = false;
  overParticles.points.renderOrder = 40;
  level.scene.add(overParticles.points);

  gems = level.gemSpots.map((s, i) => new Gem(level.scene, particles, s, i));
  showcase = createShowcase();
  camera.add(showcase.group);
  const showLight = new THREE.PointLight('#ff3050', 0, 8, 1.5);
  showLight.position.set(0, 0.3, -1.5);
  camera.add(showLight);
  showcase.light = showLight;

  // soft lantern glow around the player for readability
  const lantern = new THREE.PointLight('#ffd6a8', 2.5, 8, 1.4);
  lantern.position.set(0.3, -0.2, 0.2);
  camera.add(lantern);

  marker = createMarker();
  level.scene.add(marker);
  resetGame();
  if (location.search.includes('debug')) window.__dbg = { player, gems };
}

function resetGame() {
  player.pos.copy(level.start);
  player.yaw = 0;
  player.pitch = -0.06;
  player.move = null;
  collected = 0;
  gems.forEach(g => g.reset());
  showcase.stop();
  showcase.light.intensity = 0;
  icons.forEach(i => i.classList.remove('on', 'pop'));
  $('count').textContent = '0';
  $('win').classList.add('hidden');
  $('win').classList.remove('show');
  marker.material.uniforms.uAlpha.value = 0;
}

/* ------------------------------------------------------------------ picking & movement */
const raycaster = new THREE.Raycaster();
raycaster.far = 40;
const ndc = new THREE.Vector2();
const GOOD = new THREE.Color('#ffd27a'), BAD = new THREE.Color('#ff3b3b');
let markerFade = 0;

function pick(x, y) {
  ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const hit = raycaster.intersectObjects(level.raycastTargets, false)[0];
  if (!hit || hit.object !== level.groundProxy) return null;
  const [c, r] = cellOf(hit.point.x, hit.point.z);
  if (isWall(c, r)) return null;
  const center = cellCenter(c, r);
  const [pc, pr] = cellOf(player.pos.x, player.pos.z);
  const here = pc === c && pr === r && player.pos.distanceTo(center) < 0.05;
  const ok = !here && isWalkable(c, r) && canWalk(player.pos, center);
  return { c, r, center, ok, here };
}

function showMarker(p, strong) {
  if (!p || p.here) { markerFade = 0; return; }
  marker.position.x = p.center.x;
  marker.position.z = p.center.z;
  marker.material.uniforms.uColor.value.copy(p.ok ? GOOD : BAD);
  markerFade = strong ? 1.4 : 0.8;
}

function tryMove(x, y) {
  const p = pick(x, y);
  showMarker(p, true);
  if (!p || !p.ok) return;
  const dist = player.pos.distanceTo(p.center);
  player.move = { from: player.pos.clone(), to: p.center, t: 0, dur: 0.25 + dist / 3.6, dist };
  $('hint').classList.add('gone');
}

/* ------------------------------------------------------------------ input */
const ptr = { id: null, sx: 0, sy: 0, lx: 0, ly: 0, drag: false, type: 'mouse' };

canvas.addEventListener('pointerdown', e => {
  if (state !== 'game' || ptr.id !== null) return;
  ptr.id = e.pointerId; ptr.type = e.pointerType;
  ptr.sx = ptr.lx = e.clientX; ptr.sy = ptr.ly = e.clientY; ptr.drag = false;
  canvas.setPointerCapture(e.pointerId);
});

canvas.addEventListener('pointermove', e => {
  if (state === 'menu' || state === 'toGame') {
    menu.setPointer((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    return;
  }
  if (state !== 'game') return;
  if (ptr.id === e.pointerId) {
    const thresh = ptr.type === 'touch' ? 10 : 5;
    if (!ptr.drag && Math.hypot(e.clientX - ptr.sx, e.clientY - ptr.sy) > thresh) ptr.drag = true;
    if (ptr.drag) {
      const sens = ptr.type === 'touch' ? 0.0068 : 0.0042;
      player.yaw += (e.clientX - ptr.lx) * sens;
      player.pitch = THREE.MathUtils.clamp(player.pitch + (e.clientY - ptr.ly) * sens, -0.95, 0.6);
    }
    ptr.lx = e.clientX; ptr.ly = e.clientY;
  } else if (e.pointerType === 'mouse' && ptr.id === null) {
    showMarker(pick(e.clientX, e.clientY), false);
  }
});

function endPointer(e, cancel) {
  if (ptr.id !== e.pointerId) return;
  if (!cancel && !ptr.drag && state === 'game') tryMove(e.clientX, e.clientY);
  ptr.id = null;
}
canvas.addEventListener('pointerup', e => endPointer(e, false));
canvas.addEventListener('pointercancel', e => endPointer(e, true));
canvas.addEventListener('contextmenu', e => e.preventDefault());
// menu also reacts to touch position
canvas.addEventListener('touchmove', e => e.preventDefault(), { passive: false });

/* ------------------------------------------------------------------ screens */
const fade = $('fade');
const wait = ms => new Promise(r => setTimeout(r, ms));
async function fadeThrough(fn) {
  fade.classList.remove('out');
  await wait(1000);
  fn();
  await wait(80);
  fade.classList.add('out');
}

$('play').addEventListener('click', () => {
  if (state !== 'menu') return;
  state = 'toGame';
  fadeThrough(() => {
    $('menu').classList.add('hidden');
    $('hud').classList.remove('hidden');
    $('hint').classList.remove('gone');
    renderPass.scene = level.scene;
    renderPass.camera = camera;
    activeCamera = camera;
    updatePointScale();
    renderer.shadowMap.needsUpdate = true;
    state = 'game';
    setTimeout(() => $('hint').classList.add('gone'), 9000);
  });
});

$('replay').addEventListener('click', () => {
  if (state !== 'win') return;
  state = 'toGame';
  fadeThrough(() => {
    resetGame();
    $('hint').classList.remove('gone');
    state = 'game';
    setTimeout(() => $('hint').classList.add('gone'), 6000);
  });
});

function onGemBurst() {
  collected++;
  $('count').textContent = String(collected);
  const icon = icons[collected - 1];
  icon.classList.add('on', 'pop');
  if (collected === gems.length) {
    setTimeout(() => {
      state = 'win';
      markerFade = 0;
      showcase.start(time);
      $('hud').querySelector('#hint').classList.add('gone');
      $('win').classList.remove('hidden');
      requestAnimationFrame(() => $('win').classList.add('show'));
    }, 1300);
  }
}

/* ------------------------------------------------------------------ loop */
const clock = new THREE.Clock();
let time = 0;
const easeInOut = k => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);

function updateGame(dt) {
  // movement
  if (player.move) {
    const m = player.move;
    m.t += dt;
    const k = Math.min(1, m.t / m.dur);
    player.pos.lerpVectors(m.from, m.to, easeInOut(k));
    player.bob = Math.sin(easeInOut(k) * m.dist * 2.6) * 0.035 * Math.sin(k * Math.PI);
    if (k >= 1) { player.move = null; player.bob = 0; }
  }
  camera.position.set(player.pos.x, 1.62 + player.bob, player.pos.z);
  camera.rotation.set(player.pitch, player.yaw, 0);

  // gems
  for (const g of gems) {
    if (g.state === 'idle' && state === 'game') {
      const d = Math.hypot(g.spot.pos.x - player.pos.x, g.spot.pos.z - player.pos.z);
      if (d < g.spot.radius) g.collect(onGemBurst);
    }
    g.update(dt, time, camera);
  }

  // marker
  const mu = marker.material.uniforms;
  mu.uTime.value = time;
  if (player.move) markerFade = Math.max(markerFade, 0.6);
  mu.uAlpha.value += ((markerFade > 0 ? 1 : 0) - mu.uAlpha.value) * Math.min(1, dt * 10);
  if (ptr.type !== 'mouse' || player.move) markerFade -= dt;

  // victory
  showcase.update(time, dt, overParticles);
  if (state === 'win') showcase.light.intensity = Math.min(6, showcase.light.intensity + dt * 6);

  level.update(time, camera);
  particles.update(dt);
  overParticles.update(dt);
}

function frame() {
  const dt = Math.min(clock.getDelta(), 0.05);
  time += dt;
  if (renderPass.scene === menu.scene) {
    menu.update(dt, time);
    if (menu.consumeShadowDirty()) renderer.shadowMap.needsUpdate = true;
  } else {
    updateGame(dt);
  }
  composer.render(dt);
  requestAnimationFrame(frame);
}

function onResize() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.5 : 1.75));
  renderer.setSize(innerWidth, innerHeight);
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.setSize(innerWidth, innerHeight);
  menu.layout();
  if (camera) {
    camera.aspect = innerWidth / innerHeight;
    camera.fov = mobile && innerWidth < innerHeight ? 78 : 70;
    camera.updateProjectionMatrix();
  }
  updatePointScale();
}
addEventListener('resize', onResize);

updatePointScale();
renderer.shadowMap.needsUpdate = true;
requestAnimationFrame(frame);

// Build the dungeon after the menu is on screen, pre-compile its shaders, then enable "Jouer".
setTimeout(async () => {
  initGame();
  camera.position.set(player.pos.x, 1.62, player.pos.z);
  try { await renderer.compileAsync(level.scene, camera); } catch (e) { /* fall back to lazy compile */ }
  const btn = $('play');
  btn.disabled = false;
  btn.querySelector('.btn-label').textContent = 'Jouer';
  fade.classList.add('out');
}, 60);
fade.classList.add('out');
