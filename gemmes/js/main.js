// Galerie des gemmes : un renderer, un bloom commun, une grille de gemmes (une par variante).
// Clic -> effet de collecte de la variante -> fondu -> écran « Bravo » de la variante -> retour.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { VARIANT_PATHS } from './variants/index.js';

const $ = (id) => document.getElementById(id);
const canvas = $('gl');
const errBox = $('error');
const logErr = (m, e) => { console.error(m, e); errBox.textContent += `${m}: ${e && e.message || e}\n`; };

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;
const PR = Math.min(devicePixelRatio || 1, 2);
renderer.setPixelRatio(PR);

// ---- scène galerie ----
const scene = new THREE.Scene();
scene.background = new THREE.Color('#090a12');
const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.7, 0.55, 0.85);
composer.addPass(bloom);
composer.addPass(new OutputPass());

// fond discret : poussière flottante
{
  const N = 300, p = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) p.set([(Math.random() - .5) * 26, (Math.random() - .5) * 16, -4 - Math.random() * 6], i * 3);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  scene.add(new THREE.Points(g, new THREE.PointsMaterial({ size: 0.03, color: '#ff9a8a', transparent: true, opacity: .35, depthWrite: false })));
}

// ---- scène « Bravo » (caméra à l'origine, la variante accroche son groupe à la caméra) ----
const vScene = new THREE.Scene();
const vCam = new THREE.PerspectiveCamera(40, 1, 0.05, 100);
vScene.add(vCam);

// échelle des points (taille en px par mètre) partagée avec les variantes
const pointScale = { value: 400 };
const ctx = { THREE, pr: PR, pointScale, renderer, scene, camera, vCam, get aspect() { return camera.aspect; } };

// ---- chargement des variantes ----
const cells = [];
const labels = $('labels');
const root = new THREE.Group();
scene.add(root);

async function loadAll() {
  for (const name of VARIANT_PATHS) {
    try {
      const mod = (await import(`./variants/${name}/index.js`)).default;
      if (mod.init) await mod.init(ctx);
      const cell = new THREE.Group();
      const gem = mod.createGem(ctx);
      cell.add(gem.group);
      cell.rotation.x = mod.tilt || 0; // inclinaison vers le spectateur pour les variantes à décor au sol (cercle runique)
      gem.group.scale.multiplyScalar(mod.scale || 1);
      const pick = new THREE.Mesh(new THREE.SphereGeometry(0.85, 10, 8), new THREE.MeshBasicMaterial({ visible: false }));
      cell.add(pick);
      const div = document.createElement('div'); div.className = 'lbl'; div.textContent = mod.label; labels.appendChild(div);
      const c = { mod, gem, cell, pick, div, state: 'idle' };
      pick.userData.cell = c;
      cells.push(c); root.add(cell);
    } catch (e) { logErr(`variante ${name}`, e); }
  }
  layout();
}

function layout() {
  const n = cells.length || 1, a = camera.aspect;
  const cols = a < 0.8 ? 3 : a < 1.25 ? 4 : Math.min(n, a > 2 ? 6 : 5);
  const rows = Math.ceil(n / cols);
  const sx = 2.5, sy = 2.7;
  cells.forEach((c, i) => {
    const r = Math.floor(i / cols), k = i % cols;
    const inRow = Math.min(cols, n - r * cols);
    c.cell.position.set((k - (inRow - 1) / 2) * sx, ((rows - 1) / 2 - r) * sy, 0);
  });
  const halfH = (rows * sy) / 2 + 0.9, halfW = (cols * sx) / 2 + 0.3;
  const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  camera.position.set(0, 0, Math.max(halfH / t, halfW / (t * a)));
  camera.lookAt(0, 0, 0);
}

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  composer.setPixelRatio(PR); composer.setSize(w, h);
  bloom.resolution.set(w / 2, h / 2);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  vCam.aspect = w / h; vCam.updateProjectionMatrix();
  layout();
  // taille des points : (hauteur écran / 2), compensée par l'éloignement de la caméra en galerie
  pointScale.value = (h * PR) / 2 * (mode === 'bravo' ? 1 : camera.position.z / 3.5);
  cells.forEach((c) => c.mod.resize && c.mod.resize(ctx));
}
addEventListener('resize', resize);

// ---- interactions ----
let mode = 'gallery';       // gallery | collecting | bravo
let active = null, victory = null, vT = 0, shown = null;
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), tmp = new THREE.Vector3();
const hit = (e) => {
  ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const h = ray.intersectObjects(cells.filter((c) => c.state === 'idle').map((c) => c.pick), false)[0];
  return h ? h.object.userData.cell : null;
};
canvas.addEventListener('pointermove', (e) => { if (mode === 'gallery') document.body.classList.toggle('pick', !!hit(e)); });
canvas.addEventListener('pointerdown', (e) => {
  if (mode !== 'gallery') return;
  const c = hit(e); if (!c) return;
  mode = 'collecting'; active = c; c.state = 'collecting';
  document.body.classList.remove('pick');
  let started = false;
  const go = () => { if (started) return; started = true; setTimeout(startBravo, 650); };
  c.gem.collect(go);
  setTimeout(go, 4000); // sécurité si la variante n'appelle pas son callback
});

const fade = (on) => { $('fade').classList.toggle('on', on); return new Promise((r) => setTimeout(r, 750)); };

async function startBravo() {
  await fade(true);
  const c = active, m = c.mod;
  document.body.classList.add('in-bravo');
  const bg = $('bravo-bg'); bg.style.background = (m.bravo && m.bravo.bg) || 'radial-gradient(ellipse at 50% 40%, rgba(60,10,20,.75), rgba(5,3,8,.92) 70%)';
  const scope = `#bravo[data-v="${m.id}"]`;
  let st = $('bravo-style'); if (!st) { st = document.createElement('style'); st.id = 'bravo-style'; document.head.appendChild(st); }
  st.textContent = ((m.bravo && m.bravo.css) || '').replaceAll('&', scope);
  const el = $('bravo'); el.dataset.v = m.id; el.className = ''; el.innerHTML = (m.bravo && m.bravo.html) || '<h1>Bravo !</h1>';
  void el.offsetWidth;
  el.classList.add('active');
  vCam.fov = m.victoryFov || 45; vCam.aspect = innerWidth / innerHeight; vCam.updateProjectionMatrix(); vCam.updateMatrixWorld(true);
  try { victory = m.createVictory(ctx); vCam.add(victory.group); }
  catch (e) { logErr(`victoire ${m.id}`, e); victory = null; }
  vT = 0; mode = 'bravo'; vCam.fov = m.victoryFov || 45;
  renderer.setClearColor(0x000000, 0);
  resize();
  await fade(false);
  requestAnimationFrame(() => requestAnimationFrame(() => { el.classList.add('show'); bg.classList.add('on'); }));
  setTimeout(() => $('back').classList.add('show'), 3200);
}

$('back').addEventListener('click', async () => {
  if (mode !== 'bravo') return;
  $('back').classList.remove('show');
  await fade(true);
  const el = $('bravo'); el.className = ''; el.innerHTML = '';
  $('bravo-bg').classList.remove('on');
  if (victory) { vCam.remove(victory.group); victory.dispose && victory.dispose(); victory = null; }
  document.body.classList.remove('in-bravo');
  active.gem.reset(); active.state = 'idle'; active = null; mode = 'gallery';
  await fade(false);
});

// ---- boucle ----
const clock = new THREE.Clock();
let T = 0;
function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 0.05); T += dt;
  try {
    if (mode === 'bravo') {
      vT += dt;
      if (victory) victory.update(vT, dt);
      renderer.render(vScene, vCam);
    } else {
      for (const c of cells) {
        try { c.gem.update(T, dt); } catch (e) { if (!c.failed) { c.failed = true; logErr(`update ${c.mod.id}`, e); } }
      }
      composer.render(dt);
      for (const c of cells) {
        tmp.copy(c.cell.position).add(new THREE.Vector3(0, -0.95, 0)).project(camera);
        c.div.style.left = ((tmp.x * 0.5 + 0.5) * innerWidth) + 'px';
        c.div.style.top = ((-tmp.y * 0.5 + 0.5) * innerHeight) + 'px';
        c.div.classList.toggle('off', c.state !== 'idle');
      }
    }
  } catch (e) { logErr('frame', e); }
}

resize();
loadAll().then(() => { resize(); frame(); window.__gemmes = { cells, ctx }; });
