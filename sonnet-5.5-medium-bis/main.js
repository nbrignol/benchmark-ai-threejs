import * as THREE from 'three';

/* =====================================================================
   THE LOST CASTLE — mini-jeu Three.js
   ===================================================================== */

const $ = (s) => document.querySelector(s);
const canvas = $('#c');
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const clamp = THREE.MathUtils.clamp;
const easeInOut = (t) => t * t * (3 - 2 * t);
const easeOutBack = (t) => { const c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };

/* ---------- textures ---------- */
function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.25, 'rgba(255,255,255,.5)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const GLOW = glowTexture();

/* ---------- brick wall (instanced, in XY plane, front facing +Z) ---------- */
function brickWall(w, h, seed, { jitter = 0.08, light = 1 } = {}) {
  const rnd = mulberry32(seed);
  const bw = 1, bh = 0.5;
  const rows = Math.ceil(h / bh), cols = Math.ceil(w / bw) + 1;
  const geo = new THREE.BoxGeometry(bw * 0.95, bh * 0.88, 0.5);
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, flatShading: true });
  const mesh = new THREE.InstancedMesh(geo, mat, rows * cols);
  mesh.receiveShadow = true;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3(), col = new THREE.Color();
  let i = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = -w / 2 + (c - 0.5) * bw + (r % 2 ? 0.5 : 0) + (rnd() - 0.5) * 0.03;
      const y = r * bh + bh / 2;
      const z = (rnd() - 0.5) * jitter * 2 + (rnd() < 0.08 ? jitter * 1.6 : 0);
      e.set((rnd() - 0.5) * 0.03, (rnd() - 0.5) * 0.04, (rnd() - 0.5) * 0.025);
      q.setFromEuler(e);
      s.set(0.9 + rnd() * 0.2, 0.92 + rnd() * 0.16, 1);
      p.set(x, y, z);
      m.compose(p, q, s);
      mesh.setMatrixAt(i, m);
      col.setHSL(0.6 + rnd() * 0.08 - (rnd() < 0.2 ? 0.5 : 0), 0.06 + rnd() * 0.1, (0.2 + rnd() * 0.16) * light);
      if (rnd() < 0.2) col.setHSL(0.09, 0.12, (0.2 + rnd() * 0.1) * light); // warmer stones
      mesh.setColorAt(i, col);
      i++;
    }
  }
  const g = new THREE.Group();
  g.add(mesh);
  const back = new THREE.Mesh(new THREE.BoxGeometry(w + 1, h, 0.3), new THREE.MeshStandardMaterial({ color: 0x0c0a12, roughness: 1 }));
  back.position.set(0, h / 2, -0.2);
  back.receiveShadow = true;
  g.add(back);
  return g;
}

/* ---------- torch ---------- */
function makeTorch({ intensity = 30, shadow = false } = {}) {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x4a3020, roughness: 1, flatShading: true });
  const iron = new THREE.MeshStandardMaterial({ color: 0x2a2a33, roughness: 0.6, metalness: 0.6, flatShading: true });
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.34, 0.06), iron); plate.position.set(0, 0.1, 0.03); g.add(plate);
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.75, 6), wood);
  stick.position.set(0, 0.3, 0.2); stick.rotation.x = 0.4; g.add(stick);
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.07, 0.16, 6), iron);
  cup.position.set(0, 0.64, 0.33); cup.rotation.x = 0.4; g.add(cup);
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xff8a20, transparent: true, opacity: 0.95, fog: false });
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.5, 6), flameMat);
  flame.position.set(0, 0.95, 0.36); g.add(flame);
  const core = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.3, 5), new THREE.MeshBasicMaterial({ color: 0xffe9a0, fog: false }));
  core.position.set(0, 0.86, 0.36); g.add(core);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: 0xff9a40, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }));
  glow.scale.setScalar(1.9); glow.position.set(0, 0.95, 0.4); g.add(glow);
  const L = new THREE.PointLight(0xff9040, intensity, 20, 2);
  L.position.set(0, 1.0, 0.7);
  if (shadow) {
    L.castShadow = true;
    L.shadow.mapSize.set(512, 512);
    L.shadow.camera.near = 0.4; L.shadow.camera.far = 22;
    L.shadow.bias = -0.003; L.shadow.normalBias = 0.04;
  }
  g.add(L);
  const phase = Math.random() * 100;
  g.userData.update = (t) => {
    const f = 1 + 0.12 * Math.sin(t * 11 + phase) + 0.09 * Math.sin(t * 23 + phase * 2) + 0.06 * Math.sin(t * 41 + phase * 3);
    L.intensity = intensity * f;
    flame.scale.set(1 - (f - 1) * 0.5, f, 1 - (f - 1) * 0.5);
    flame.rotation.z = Math.sin(t * 9 + phase) * 0.12;
    core.scale.y = f;
    glow.scale.setScalar(1.8 + (f - 1) * 2);
  };
  g.userData.flamePos = new THREE.Vector3(0, 1.05, 0.36);
  return g;
}

/* ---------- sparks / embers (additive points) ---------- */
class Sparks {
  constructor(max, size) {
    this.max = max; this.i = 0;
    this.pos = new Float32Array(max * 3).fill(-999);
    this.vel = new Float32Array(max * 3);
    this.base = new Float32Array(max * 3);
    this.col = new Float32Array(max * 3);
    this.life = new Float32Array(max);
    this.ttl = new Float32Array(max).fill(1);
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    const mat = new THREE.PointsMaterial({ size, map: GLOW, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, fog: false });
    this.points = new THREE.Points(this.geo, mat);
    this.points.frustumCulled = false;
  }
  emit(p, n, color, speed, up = 0, gravity = 1) {
    const c = new THREE.Color(color);
    for (let k = 0; k < n; k++) {
      const i = this.i++ % this.max, j = i * 3;
      this.pos[j] = p.x; this.pos[j + 1] = p.y; this.pos[j + 2] = p.z;
      const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u), sp = speed * (0.35 + Math.random() * 0.65);
      this.vel[j] = Math.cos(a) * r * sp; this.vel[j + 1] = u * sp + up; this.vel[j + 2] = Math.sin(a) * r * sp;
      this.base[j] = c.r; this.base[j + 1] = c.g; this.base[j + 2] = c.b;
      this.ttl[i] = 0.7 + Math.random() * 0.9; this.life[i] = this.ttl[i];
      this.gravity = gravity;
    }
  }
  update(dt) {
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) continue;
      const j = i * 3;
      this.life[i] -= dt;
      if (this.life[i] <= 0) { this.pos[j + 1] = -999; continue; }
      this.pos[j] += this.vel[j] * dt; this.pos[j + 1] += this.vel[j + 1] * dt; this.pos[j + 2] += this.vel[j + 2] * dt;
      const d = Math.pow(0.04, dt); this.vel[j] *= d; this.vel[j + 2] *= d; this.vel[j + 1] = this.vel[j + 1] * d - (this.gravity ?? 1) * 1.2 * dt;
      const f = Math.min(1, (this.life[i] / this.ttl[i]) * 1.6);
      this.col[j] = this.base[j] * f; this.col[j + 1] = this.base[j + 1] * f; this.col[j + 2] = this.base[j + 2] * f;
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
  }
}

/* ---------- magic gem ---------- */
const gemVert = /* glsl */`
varying vec3 vView;
varying vec3 vObj;
void main(){
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vView = mv.xyz;
  vObj = position;
  gl_Position = projectionMatrix * mv;
}`;
const gemFrag = /* glsl */`
uniform float uTime;
uniform float uBoost;
varying vec3 vView;
varying vec3 vObj;
float hash(vec3 p){ p = fract(p * 0.3183099 + .1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x){
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
void main(){
  vec3 n = normalize(cross(dFdx(vView), dFdy(vView)));
  vec3 v = normalize(-vView);
  if (dot(n, v) < 0.0) n = -n;
  vec3 l = normalize(vec3(0.4, 0.8, 0.6));
  float fres = pow(1.0 - max(dot(n, v), 0.0), 2.2);
  float facet = 0.5 + 0.5 * dot(n, l);
  // swirling inner magic
  float sw = noise(vObj * 5.0 + vec3(0.0, uTime * 0.9, uTime * 0.4));
  sw += 0.5 * noise(vObj * 11.0 - vec3(uTime * 0.7, 0.0, 0.0));
  float bands = smoothstep(0.55, 1.1, sw);
  vec3 deep = vec3(0.35, 0.0, 0.06);
  vec3 mid  = vec3(0.95, 0.06, 0.16);
  vec3 hot  = vec3(1.0, 0.28, 0.36);
  vec3 col = mix(deep, mid, facet);
  col += bands * vec3(1.0, 0.2, 0.25) * 0.5;
  float pulse = 0.85 + 0.15 * sin(uTime * 3.0 + vObj.y * 6.0);
  col += fres * hot * 0.75 * pulse;
  vec3 h = normalize(l + v);
  col += pow(max(dot(n, h), 0.0), 40.0) * vec3(1.0, 0.9, 0.9) * 0.9;
  float sp = step(0.93, noise(vObj * 22.0 + floor(uTime * 3.0)));
  col += sp * vec3(1.0, 0.8, 0.85) * 1.2;
  col *= 1.0 + uBoost * 1.5;
  col += uBoost * vec3(1.0, 0.5, 0.5);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const gemGeo = new THREE.LatheGeometry([
  new THREE.Vector2(0.001, -0.5), new THREE.Vector2(0.3, 0.0), new THREE.Vector2(0.3, 0.07),
  new THREE.Vector2(0.18, 0.25), new THREE.Vector2(0.001, 0.25),
], 6);

function makeGem({ light = true } = {}) {
  const g = new THREE.Group();
  const mat = new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uBoost: { value: 0 } }, vertexShader: gemVert, fragmentShader: gemFrag });
  const mesh = new THREE.Mesh(gemGeo, mat);
  mesh.scale.set(1.15, 1.35, 1.15);
  g.add(mesh);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: 0xff1c3c, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }));
  halo.scale.setScalar(2.4); g.add(halo);
  const N = 14;
  const orbitGeo = new THREE.BufferGeometry();
  orbitGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
  const orbit = new THREE.Points(orbitGeo, new THREE.PointsMaterial({ size: 0.1, map: GLOW, color: 0xff6070, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  orbit.frustumCulled = false; g.add(orbit);
  let L = null;
  if (light) { L = new THREE.PointLight(0xff2a3a, 9, 8, 2); g.add(L); }
  g.userData = { mat, mesh, halo, orbit, N, light: L, phase: Math.random() * 6.28, baseLight: 9 };
  return g;
}
function updateGem(g, t) {
  const u = g.userData;
  u.mat.uniforms.uTime.value = t + u.phase;
  u.mesh.rotation.y = t * 0.9 + u.phase;
  u.halo.material.opacity = 0.75 + 0.25 * Math.sin(t * 3 + u.phase);
  const pos = u.orbit.geometry.attributes.position;
  for (let i = 0; i < u.N; i++) {
    const a = t * (0.9 + (i % 3) * 0.35) + i * 2.1, r = 0.5 + 0.1 * Math.sin(t * 2 + i);
    pos.setXYZ(i, Math.cos(a) * r, Math.sin(t * 1.7 + i * 1.3) * 0.45, Math.sin(a) * r);
  }
  pos.needsUpdate = true;
  if (u.light) u.light.intensity += (u.baseLight * (0.85 + 0.15 * Math.sin(t * 3 + u.phase)) - u.light.intensity) * 0.15;
}

/* =====================================================================
   MENU SCENE : mur de pierre éclairé
   ===================================================================== */
const menuScene = new THREE.Scene();
menuScene.background = new THREE.Color(0x07060c);
const menuCam = new THREE.PerspectiveCamera(50, 1, 0.1, 80);
menuCam.position.set(0, 3.6, 9);
{
  const wall = brickWall(46, 28, 11, { jitter: 0.14, light: 1.15 });
  wall.position.y = -7;
  menuScene.add(wall);
  menuScene.add(new THREE.HemisphereLight(0x5a6aa8, 0x1a1020, 0.7));
}
const menuSweep = new THREE.PointLight(0xffb36b, 26, 16, 2);
menuScene.add(menuSweep);
const menuRim = new THREE.PointLight(0x4a62ff, 14, 30, 2); menuRim.position.set(-9, 9, 4); menuScene.add(menuRim);
const menuTorches = [makeTorch({ intensity: 20 }), makeTorch({ intensity: 20 })];
menuTorches.forEach((t) => menuScene.add(t));
const menuEmbers = new Sparks(120, 0.07); menuScene.add(menuEmbers.points);
let pointerN = { x: 0, y: 0 };
function placeMenuTorches() {
  const visH = 2 * Math.tan(THREE.MathUtils.degToRad(menuCam.fov / 2)) * 9;
  const x = Math.min(visH * menuCam.aspect * 0.43, 7.5);
  menuTorches[0].position.set(-x, 1.6, 0.3); menuTorches[1].position.set(x, 1.6, 0.3);
}

/* =====================================================================
   GAME SCENE : le donjon
   ===================================================================== */
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0a0912);
scene.fog = new THREE.FogExp2(0x0b0914, 0.026);
const cam = new THREE.PerspectiveCamera(72, 1, 0.1, 70);
scene.add(cam);

const ROOM = 10;       // demi-largeur
const CELL = 2;
const EYE = 1.6;
const cellCenter = (i) => i * CELL + 1;                        // i ∈ [-5,4]
const cellIndex = (x) => clamp(Math.floor(x / CELL), -5, 4);
const key = (ix, iz) => ix + ',' + iz;
const blocked = new Set();
const blockAt = (x, z) => blocked.add(key(cellIndex(x), cellIndex(z)));

const stoneMat = new THREE.MeshStandardMaterial({ color: 0x77768a, roughness: 0.95, flatShading: true });
const darkStoneMat = new THREE.MeshStandardMaterial({ color: 0x4a4960, roughness: 1, flatShading: true });
const woodMat = new THREE.MeshStandardMaterial({ color: 0x7a4e2c, roughness: 0.95, flatShading: true });
const ironMat = new THREE.MeshStandardMaterial({ color: 0x33333f, roughness: 0.55, metalness: 0.7, flatShading: true });
const boneMat = new THREE.MeshStandardMaterial({ color: 0xe2d9bd, roughness: 0.8, flatShading: true });

function shadowy(o, cast = true, receive = true) { o.traverse((c) => { if (c.isMesh) { c.castShadow = cast; c.receiveShadow = receive; } }); return o; }

// lights
scene.add(new THREE.HemisphereLight(0x6a78b8, 0x2c1a24, 1.15));
const moon = new THREE.DirectionalLight(0x8aa0ff, 0.5); moon.position.set(-4, 10, 6); scene.add(moon);

// walls
{
  const mk = (x, z, ry, seed) => { const w = brickWall(ROOM * 2, 6.5, seed); w.position.set(x, 0, z); w.rotation.y = ry; scene.add(w); };
  mk(0, -ROOM, 0, 21);
  mk(0, ROOM, Math.PI, 22);
  mk(-ROOM, 0, Math.PI / 2, 23);
  mk(ROOM, 0, -Math.PI / 2, 24);
}
// floor tiles
{
  const base = new THREE.Mesh(new THREE.BoxGeometry(ROOM * 2 + 1, 0.2, ROOM * 2 + 1), new THREE.MeshStandardMaterial({ color: 0x07060b, roughness: 1 }));
  base.position.y = -0.15; base.receiveShadow = true; scene.add(base);
  const rnd = mulberry32(5);
  const geo = new THREE.BoxGeometry(CELL * 0.97, 0.16, CELL * 0.97);
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true }), 100);
  mesh.receiveShadow = true;
  const m = new THREE.Matrix4(), c = new THREE.Color(); let n = 0;
  for (let ix = -5; ix < 5; ix++) for (let iz = -5; iz < 5; iz++) {
    m.makeTranslation(cellCenter(ix), -0.08 + (rnd() - 0.5) * 0.02, cellCenter(iz));
    mesh.setMatrixAt(n, m);
    c.setHSL(0.62 + rnd() * 0.05, 0.08 + rnd() * 0.06, 0.2 + rnd() * 0.1 + ((ix + iz) & 1 ? 0.03 : 0));
    mesh.setColorAt(n, c); n++;
  }
  scene.add(mesh);
}
// ceiling + beams
{
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(ROOM * 2, ROOM * 2), new THREE.MeshStandardMaterial({ color: 0x14121c, roughness: 1 }));
  ceil.rotation.x = Math.PI / 2; ceil.position.y = 6.5; scene.add(ceil);
  for (let i = -4; i <= 4; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(ROOM * 2, 0.45, 0.4), woodMat);
    b.position.set(0, 6.25, i * 2.4); b.castShadow = true; scene.add(b);
  }
  for (const s of [-1, 1]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, ROOM * 2), woodMat);
    b.position.set(s * 6, 6.0, 0); scene.add(b);
  }
}
// pillars
function makePillar() {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.5, 1.5), darkStoneMat); base.position.y = 0.25; g.add(base);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.58, 5.6, 8), stoneMat); shaft.position.y = 3.2; g.add(shaft);
  const cap = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.5, 1.5), darkStoneMat); cap.position.y = 6.25; g.add(cap);
  for (let i = 0; i < 3; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.06, 4, 8), darkStoneMat); r.rotation.x = Math.PI / 2; r.position.y = 1.2 + i * 1.7; g.add(r); }
  return shadowy(g);
}
for (const [x, z] of [[-5, -3], [5, -3], [-5, 3], [5, 3]]) {
  const p = makePillar(); p.position.set(x, 0, z); scene.add(p); blockAt(x, z);
}

// torches
const torches = [];
{
  const defs = [
    [-ROOM, 2.4, -5, Math.PI / 2, false], [-ROOM, 2.4, 4, Math.PI / 2, true],
    [ROOM, 2.4, -5, -Math.PI / 2, true], [ROOM, 2.4, 4, -Math.PI / 2, false],
    [-6.5, 2.4, -ROOM, 0, false], [6.5, 2.4, -ROOM, 0, false],
  ];
  for (const [x, y, z, ry, sh] of defs) {
    const t = makeTorch({ intensity: 26, shadow: sh });
    t.position.set(x, y, z); t.rotation.y = ry; scene.add(t); torches.push(t);
  }
}
const embers = new Sparks(160, 0.07); scene.add(embers.points);
const sparks = new Sparks(500, 0.17); scene.add(sparks.points);

// banners
function makeBanner(color) {
  const s = new THREE.Shape();
  s.moveTo(-0.7, 0); s.lineTo(0.7, 0); s.lineTo(0.7, -2.6); s.lineTo(0, -2.1); s.lineTo(-0.7, -2.6); s.closePath();
  const g = new THREE.Group();
  const m = new THREE.Mesh(new THREE.ShapeGeometry(s), new THREE.MeshStandardMaterial({ color, roughness: 0.9, side: THREE.DoubleSide, flatShading: true }));
  g.add(m);
  const emb = new THREE.Mesh(new THREE.CircleGeometry(0.3, 6), new THREE.MeshStandardMaterial({ color: 0xd9a93a, roughness: 0.5, metalness: 0.5 }));
  emb.position.set(0, -0.9, 0.01); g.add(emb);
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.7, 5), ironMat); rod.rotation.z = Math.PI / 2; rod.position.y = 0.04; g.add(rod);
  g.traverse((c) => { if (c.isMesh) c.receiveShadow = true; });
  return g;
}
for (const [x, z, ry, col] of [[-ROOM + 0.1, -0.5, Math.PI / 2, 0x6b1e30], [ROOM - 0.1, -0.5, -Math.PI / 2, 0x6b1e30], [-3.4, -ROOM + 0.1, 0, 0x2c2a6b], [3.4, -ROOM + 0.1, 0, 0x2c2a6b], [-ROOM + 0.1, 7, Math.PI / 2, 0x2c2a6b]]) {
  const b = makeBanner(col); b.position.set(x, 5.6, z); b.rotation.y = ry; scene.add(b);
}

// altar + rug
{
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 9.6), new THREE.MeshStandardMaterial({ color: 0x5a1a2a, roughness: 1 }));
  rug.rotation.x = -Math.PI / 2; rug.position.set(0, 0.012, -5.2); rug.receiveShadow = true; scene.add(rug);
  const trim = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 9.1), new THREE.MeshStandardMaterial({ color: 0x8a6a2a, roughness: 1 }));
  trim.rotation.x = -Math.PI / 2; trim.position.set(0, 0.008, -5.2); scene.add(trim);
  const rug2 = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 8.8), rug.material); rug2.rotation.x = -Math.PI / 2; rug2.position.set(0, 0.016, -5.2); scene.add(rug2);

  const altar = new THREE.Group();
  const step1 = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.25, 2.2), darkStoneMat); step1.position.y = 0.125; altar.add(step1);
  const step2 = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.25, 1.8), darkStoneMat); step2.position.y = 0.375; altar.add(step2);
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.0, 1.0), stoneMat); body.position.y = 0.5 + 0.5; altar.add(body);
  const top = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.18, 1.3), darkStoneMat); top.position.y = 1.58; altar.add(top);
  const rune = new THREE.Mesh(new THREE.OctahedronGeometry(0.2), new THREE.MeshBasicMaterial({ color: 0xff3050, fog: false }));
  rune.scale.set(1, 1.5, 1); rune.position.set(0, 1.15, 0.52); altar.add(rune);
  altar.userData.rune = rune;
  for (const s of [-1, 1]) {
    const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.35, 6), new THREE.MeshStandardMaterial({ color: 0xe8dcc0, roughness: 0.9 }));
    candle.position.set(s * 1.2, 1.85, 0); altar.add(candle);
    const fl = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.16, 5), new THREE.MeshBasicMaterial({ color: 0xffc860, fog: false }));
    fl.position.set(s * 1.2, 2.1, 0); altar.add(fl);
    const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: 0xffa850, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }));
    gl.scale.setScalar(0.9); gl.position.set(s * 1.2, 2.1, 0); altar.add(gl);
  }
  const candleLight = new THREE.PointLight(0xffa860, 8, 8, 2); candleLight.position.set(0, 2.3, 0.4); altar.add(candleLight);
  altar.userData.candle = candleLight;
  shadowy(altar);
  altar.position.set(0, 0, -9.0);
  scene.add(altar);
  scene.userData.altar = altar;
  blockAt(-1, -9); blockAt(1, -9);
}

// barrels & crates
function makeBarrel() {
  const g = new THREE.Group();
  const b = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.4, 1.0, 8), woodMat); b.position.y = 0.5; g.add(b);
  for (const y of [0.2, 0.8]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.47 - (y < 0.5 ? 0.04 : 0), 0.47 - (y < 0.5 ? 0.04 : 0), 0.07, 8), ironMat); r.position.y = y; g.add(r); }
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.04, 8), new THREE.MeshStandardMaterial({ color: 0x4a2f1a, roughness: 1, flatShading: true })); lid.position.y = 1.0; g.add(lid);
  return shadowy(g);
}
function makeCrate(s = 1) {
  const g = new THREE.Group();
  const b = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), woodMat); b.position.y = s / 2; g.add(b);
  const fm = new THREE.MeshStandardMaterial({ color: 0x3e2a18, roughness: 1, flatShading: true });
  for (const [dx, dz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.1 * s, s * 1.02, 0.1 * s), fm); p.position.set(dx * s * 0.48, s / 2, dz * s * 0.48); g.add(p); }
  for (const y of [0.04, 0.96]) { const p = new THREE.Mesh(new THREE.BoxGeometry(s * 1.02, 0.1 * s, s * 1.02), fm); p.position.y = y * s; g.add(p); }
  return shadowy(g);
}
{
  const place = (o, x, z, ry = 0) => { o.position.set(x, 0, z); o.rotation.y = ry; scene.add(o); blockAt(x, z); };
  place(makeBarrel(), 9, 9); place(makeBarrel(), 9.1, 7.2); place(makeCrate(1.2), -9, 9, 0.2);
  const c2 = makeCrate(0.9); c2.position.set(-9, 1.2, 9); c2.rotation.y = 0.6; scene.add(c2);
  place(makeCrate(1), -9, 7.3, -0.15); place(makeBarrel(), 9, -9);
  // chains hanging
  for (const [x, z, n] of [[-2.5, 1, 7], [3, -2, 6], [0, 5.5, 8]]) {
    for (let i = 0; i < n; i++) {
      const l = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.025, 4, 6), ironMat);
      l.position.set(x, 6.3 - i * 0.2, z); l.rotation.y = i % 2 ? Math.PI / 2 : 0; l.scale.y = 1.4; scene.add(l);
    }
  }
}

// skeleton on the floor
function boneBetween(a, b, r = 0.03) {
  const dir = b.clone().sub(a), len = dir.length();
  const g = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 5), boneMat);
  g.add(shaft);
  for (const s of [-1, 1]) { const k = new THREE.Mesh(new THREE.IcosahedronGeometry(r * 1.8, 0), boneMat); k.position.y = s * len / 2; g.add(k); }
  g.position.copy(a).add(b).multiplyScalar(0.5);
  g.quaternion.setFromUnitVectors(V3(0, 1, 0), dir.normalize());
  return g;
}
function makeSkeleton() {
  const g = new THREE.Group();
  const y = 0.05;
  const skull = new THREE.Mesh(new THREE.IcosahedronGeometry(0.13, 1), boneMat); skull.scale.set(1, 0.92, 1.1); skull.position.set(0, y + 0.1, -0.12); g.add(skull);
  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.12), boneMat); jaw.position.set(0, y + 0.03, -0.2); g.add(jaw);
  for (const s of [-1, 1]) { const eye = new THREE.Mesh(new THREE.IcosahedronGeometry(0.035, 0), new THREE.MeshBasicMaterial({ color: 0x050308 })); eye.position.set(s * 0.05, y + 0.14, -0.235); g.add(eye); }
  g.add(boneBetween(V3(0, y + 0.02, 0.0), V3(0, y + 0.02, 0.85), 0.025));
  for (let i = 0; i < 6; i++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.2 - i * 0.012, 0.022, 4, 8, Math.PI), boneMat);
    rib.position.set(0, y + 0.015, 0.12 + i * 0.1); rib.scale.y = 0.8; g.add(rib);
  }
  const pel = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.07, 0.16), boneMat); pel.position.set(0, y + 0.04, 0.9); g.add(pel);
  g.add(boneBetween(V3(0.09, y + 0.03, 0.92), V3(0.16, y + 0.03, 1.38), 0.035));
  g.add(boneBetween(V3(0.16, y + 0.03, 1.38), V3(0.42, y + 0.03, 1.78), 0.03));
  g.add(boneBetween(V3(-0.09, y + 0.03, 0.92), V3(-0.2, y + 0.03, 1.32), 0.035));
  g.add(boneBetween(V3(-0.2, y + 0.03, 1.32), V3(-0.12, y + 0.03, 1.8), 0.03));
  g.add(boneBetween(V3(0.18, y + 0.03, 0.25), V3(0.42, y + 0.03, 0.45), 0.025));
  g.add(boneBetween(V3(0.42, y + 0.03, 0.45), V3(0.68, y + 0.03, 0.3), 0.022));
  g.add(boneBetween(V3(-0.18, y + 0.03, 0.25), V3(-0.4, y + 0.03, 0.05), 0.025));
  g.add(boneBetween(V3(-0.4, y + 0.03, 0.05), V3(-0.7, y + 0.03, -0.1), 0.022));
  // rusty sword
  const sw = new THREE.Group();
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.02, 0.95), new THREE.MeshStandardMaterial({ color: 0x8a7a6a, roughness: 0.5, metalness: 0.7, flatShading: true })); blade.position.z = 0.4; sw.add(blade);
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.03, 0.05), ironMat); sw.add(guard);
  const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.2, 5), woodMat); hilt.rotation.x = Math.PI / 2; hilt.position.z = -0.12; sw.add(hilt);
  sw.position.set(0.95, 0.03, 0.5); sw.rotation.y = 0.3; g.add(sw);
  g.scale.setScalar(1.35);
  return shadowy(g);
}
{
  const sk = makeSkeleton(); sk.position.set(-7.4, 0.02, 4.0); sk.rotation.y = 0.55; scene.add(sk);
  blockAt(-7, 5);
  // scattered bones
  for (const [x, z, r] of [[-6.2, 6.6, 0.4], [-8.3, 2.6, 1.1], [-5.6, 5.0, 2.0]]) {
    const b = boneBetween(V3(-0.2, 0.04, 0), V3(0.2, 0.04, 0.05), 0.03); b.position.add(V3(x, 0, z)); b.rotation.y = r; shadowy(b); scene.add(b);
  }
}

/* ---------- target markers ---------- */
function makeMarker(color) {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.78, 4, 1, Math.PI / 4), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; g.add(ring);
  const fill = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.9), new THREE.MeshBasicMaterial({ map: GLOW, color, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  fill.rotation.x = -Math.PI / 2; fill.position.y = 0.025; g.add(fill);
  g.userData = { ring, fill };
  g.visible = false;
  scene.add(g);
  return g;
}
const hoverMarker = makeMarker(0xfff0c0);
const targetMarker = makeMarker(0xffc050);
const badMarker = makeMarker(0xff3040);

/* ---------- gems ---------- */
const GEM_CELLS = [[-7, -7], [7, 5], [1, -7]];
let gems = [];
let collected = 0;
function spawnGems() {
  gems.forEach((g) => scene.remove(g.obj));
  gems = GEM_CELLS.map(([x, z]) => {
    const obj = makeGem();
    obj.position.set(x, 1.35, z);
    scene.add(obj);
    return { obj, x, z, state: 'idle', t0: 0, from: V3() };
  });
  collected = 0;
  $('#cnt').textContent = '0';
}

/* =====================================================================
   Player, input
   ===================================================================== */
const player = { x: -1, z: 9, yaw: 0, pitch: 0, moving: false, from: V3(), to: V3(), t0: 0, dur: 1, bob: 0 };
let mode = 'menu'; // menu | play | win

function segmentFree(ax, az, bx, bz) {
  const dist = Math.hypot(bx - ax, bz - az), steps = Math.max(1, Math.ceil(dist / 0.15));
  const start = key(cellIndex(ax), cellIndex(az));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
    const k = key(cellIndex(x), cellIndex(z));
    if (k !== start && blocked.has(k)) return false;
  }
  return true;
}
function moveTo(cx, cz) {
  let tx = cx, tz = cz;
  if (!segmentFree(player.x, player.z, tx, tz)) {
    // stop before the obstacle: last free cell centre along the line
    const dist = Math.hypot(cx - player.x, cz - player.z), steps = Math.ceil(dist / 0.15);
    let found = null;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, x = player.x + (cx - player.x) * t, z = player.z + (cz - player.z) * t;
      const ix = cellIndex(x), iz = cellIndex(z);
      if (blocked.has(key(ix, iz))) break;
      const c = [cellCenter(ix), cellCenter(iz)];
      if (segmentFree(player.x, player.z, c[0], c[1])) found = c;
    }
    if (!found) return false;
    [tx, tz] = found;
  }
  if (Math.hypot(tx - player.x, tz - player.z) < 0.05) return true;
  player.from.set(player.x, 0, player.z); player.to.set(tx, 0, tz);
  player.t0 = clock.elapsedTime;
  player.dur = Math.max(0.35, Math.hypot(tx - player.x, tz - player.z) / 4.4);
  player.moving = true;
  targetMarker.position.set(tx, 0, tz); targetMarker.visible = true;
  hideHint();
  return true;
}

const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const floorPlane = new THREE.Plane(V3(0, 1, 0), 0);
function pickCell(ev) {
  ndc.set((ev.clientX / innerWidth) * 2 - 1, -(ev.clientY / innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, cam);
  const p = V3();
  if (!raycaster.ray.intersectPlane(floorPlane, p)) return null;
  if (Math.abs(p.x) > ROOM || Math.abs(p.z) > ROOM) return null;
  const ix = cellIndex(p.x), iz = cellIndex(p.z);
  return { ix, iz, x: cellCenter(ix), z: cellCenter(iz) };
}

let drag = null;
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  if (mode !== 'play' || drag) return;
  canvas.setPointerCapture(e.pointerId);
  drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, lx: e.clientX, ly: e.clientY, moved: false };
});
canvas.addEventListener('pointermove', (e) => {
  pointerN.x = (e.clientX / innerWidth) * 2 - 1; pointerN.y = (e.clientY / innerHeight) * 2 - 1;
  if (mode !== 'play') return;
  if (drag && e.pointerId === drag.id) {
    if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 8) drag.moved = true;
    if (drag.moved) {
      const k = 0.0042;
      player.yaw -= (e.clientX - drag.lx) * k;
      player.pitch = clamp(player.pitch - (e.clientY - drag.ly) * k, -1.1, 1.1);
      hoverMarker.visible = false;
    }
    drag.lx = e.clientX; drag.ly = e.clientY;
  } else if (e.pointerType === 'mouse') {
    const c = pickCell(e);
    if (c && !blocked.has(key(c.ix, c.iz))) { hoverMarker.position.set(c.x, 0, c.z); hoverMarker.visible = true; }
    else hoverMarker.visible = false;
  }
});
function endDrag(e) {
  if (!drag || e.pointerId !== drag.id) return;
  const d = drag; drag = null;
  if (mode !== 'play' || d.moved || e.type === 'pointercancel') return;
  const c = pickCell(e);
  if (!c) return;
  if (blocked.has(key(c.ix, c.iz)) || !moveTo(c.x, c.z)) {
    badMarker.position.set(c.x, 0, c.z); badMarker.visible = true; badMarker.userData.t = clock.elapsedTime;
  }
}
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);
canvas.addEventListener('pointerleave', () => { if (!drag) hoverMarker.visible = false; });

/* ---------- UI flow ---------- */
const fade = $('#fade'), menuEl = $('#menu'), hud = $('#hud'), hint = $('#hint'), win = $('#win'), flashEl = $('#flash');
let hintTimer = 0;
function showHint() { hint.classList.add('show'); clearTimeout(hintTimer); hintTimer = setTimeout(hideHint, 9000); }
function hideHint() { hint.classList.remove('show'); }
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
function resetGame() {
  player.x = -1; player.z = 9; player.yaw = 0; player.pitch = 0; player.moving = false;
  targetMarker.visible = false; hoverMarker.visible = false; badMarker.visible = false;
  winGems.forEach((g) => cam.remove(g)); winGems = [];
  spawnGems();
}
async function startGame() {
  if (mode !== 'menu' && mode !== 'win') return;
  const fromWin = mode === 'win';
  mode = 'transition';
  fade.classList.remove('off');
  win.classList.remove('show');
  await wait(1000);
  menuEl.classList.add('hidden');
  resetGame();
  activeScene = scene; activeCam = cam;
  hud.classList.add('show');
  await wait(150);
  fade.classList.add('off');
  mode = 'play';
  setTimeout(showHint, 1200);
}
$('#play').addEventListener('click', startGame);
$('#replay').addEventListener('click', startGame);

let winGems = [];
let winT0 = 0;
function showWin() {
  mode = 'win';
  hideHint(); hoverMarker.visible = false; targetMarker.visible = false;
  winGems = [0, 1, 2].map(() => makeGem({ light: false }));
  winGems.forEach((g) => cam.add(g));
  winT0 = clock.elapsedTime;
  win.classList.add('show');
  hud.classList.remove('show');
}

function collectGem(g) {
  g.state = 'flying'; g.t0 = clock.elapsedTime; g.from.copy(g.obj.position);
  sparks.emit(g.obj.position, 90, 0xff3a55, 3.2, 1.2);
  sparks.emit(g.obj.position, 30, 0xffd0d8, 5, 0.5);
  g.obj.userData.light.intensity = 90;
  flashEl.classList.add('on'); requestAnimationFrame(() => requestAnimationFrame(() => flashEl.classList.remove('on')));
}
const tmpV = V3();
function hudTarget(out) {
  const d = 1.4, visH = 2 * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * d, visW = visH * cam.aspect;
  const nx = -1 + (2 * 56) / innerWidth, ny = 1 - (2 * 52) / innerHeight;
  cam.updateMatrixWorld();
  return cam.localToWorld(out.set(nx * visW / 2, ny * visH / 2, -d));
}
function updateGems(t, dt) {
  for (const g of gems) {
    if (g.state === 'idle') {
      g.obj.position.y = 1.35 + Math.sin(t * 1.6 + g.obj.userData.phase) * 0.14;
      updateGem(g.obj, t);
      if (mode === 'play' && Math.hypot(player.x - g.x, player.z - g.z) < 1.5) collectGem(g);
    } else if (g.state === 'flying') {
      const k = clamp((t - g.t0) / 0.95, 0, 1), e = k * k * k;
      hudTarget(tmpV);
      g.obj.position.lerpVectors(g.from, tmpV, e);
      g.obj.position.y += Math.sin(k * Math.PI) * 0.9; // arc
      g.obj.scale.setScalar(1 - 0.85 * e);
      g.obj.userData.mat.uniforms.uBoost.value = 0.6 * (1 - k) + 0.4;
      updateGem(g.obj, t * 3);
      g.obj.userData.mesh.rotation.y += 0.3;
      if (Math.random() < 0.8) sparks.emit(g.obj.position, 2, 0xff5068, 0.8, 0, 0.3);
      if (k >= 1) {
        g.state = 'done'; scene.remove(g.obj);
        collected++; $('#cnt').textContent = String(collected);
        hud.classList.remove('pop'); void hud.offsetWidth; hud.classList.add('pop');
        sparks.emit(tmpV, 26, 0xff6a80, 2.2, 0, 0.2);
        if (collected === GEM_CELLS.length) setTimeout(showWin, 500);
      }
    }
  }
}

/* =====================================================================
   Loop
   ===================================================================== */
let activeScene = menuScene, activeCam = menuCam;
const clock = new THREE.Clock();
const flamePos = V3();

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  for (const c of [menuCam, cam]) { c.aspect = w / h; c.updateProjectionMatrix(); }
  placeMenuTorches();
}
addEventListener('resize', resize);
addEventListener('orientationchange', () => setTimeout(resize, 200));
resize();
spawnGems();

function tick() {
  const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;

  if (activeScene === menuScene) {
    menuTorches.forEach((tc) => { tc.userData.update(t); });
    menuSweep.position.set(Math.sin(t * 0.35) * 6, 3.2 + Math.sin(t * 0.27) * 1.6, 2.4);
    menuCam.position.x += (pointerN.x * 0.7 - menuCam.position.x) * 0.04;
    menuCam.position.y += (3.6 - pointerN.y * 0.4 - menuCam.position.y) * 0.04;
    menuCam.lookAt(0, 3.6, 0);
    for (const tc of menuTorches) if (Math.random() < 0.5) { tc.localToWorld(flamePos.copy(tc.userData.flamePos)); menuEmbers.emit(flamePos, 1, 0xff9a30, 0.35, 1.2, -0.6); }
    menuEmbers.update(dt);
  } else {
    // movement
    if (player.moving) {
      const k = clamp((t - player.t0) / player.dur, 0, 1), e = easeInOut(k);
      player.x = player.from.x + (player.to.x - player.from.x) * e;
      player.z = player.from.z + (player.to.z - player.from.z) * e;
      player.bob += dt * 10;
      if (k >= 1) { player.moving = false; targetMarker.visible = false; }
    }
    const bobY = player.moving ? Math.sin(player.bob) * 0.035 : 0;
    cam.position.set(player.x, EYE + bobY, player.z);
    cam.rotation.set(player.pitch, player.yaw, 0, 'YXZ');

    torches.forEach((tc) => {
      tc.userData.update(t);
      if (Math.random() < 0.45) { tc.localToWorld(flamePos.copy(tc.userData.flamePos)); embers.emit(flamePos, 1, 0xff9a30, 0.35, 1.3, -0.6); }
    });
    const altar = scene.userData.altar;
    altar.userData.candle.intensity = 8 * (1 + 0.1 * Math.sin(t * 17) + 0.07 * Math.sin(t * 29));
    altar.userData.rune.scale.setScalar(1 + 0.15 * Math.sin(t * 2.4));
    altar.userData.rune.rotation.y = t;
    embers.update(dt); sparks.update(dt);

    for (const m of [hoverMarker, targetMarker]) if (m.visible) {
      const p = 0.8 + 0.2 * Math.sin(t * 6);
      m.userData.ring.material.opacity = p; m.userData.fill.material.opacity = 0.3 * p;
      m.userData.ring.rotation.z = 0;
    }
    if (badMarker.visible) {
      const k = (t - badMarker.userData.t) / 0.5;
      if (k >= 1) badMarker.visible = false; else { badMarker.userData.ring.material.opacity = 1 - k; badMarker.userData.fill.material.opacity = 0.5 * (1 - k); }
    }

    updateGems(t, dt);

    if (mode === 'win') {
      const k = clamp((t - winT0) / 1.4, 0, 1);
      const d = 2.6, visH = 2 * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * d, visW = visH * cam.aspect;
      const spacing = Math.min(1.25, visW * 0.3), sc = Math.min(1.5, visW * 0.3);
      winGems.forEach((g, i) => {
        const s = (i - 1);
        const e = easeOutBack(clamp(k * 1.3 - i * 0.12, 0, 1));
        g.position.set(s * spacing, visH * 0.15 + (i === 1 ? 0.25 : 0) + Math.sin(t * 1.8 + i * 1.7) * 0.1, -d);
        g.scale.setScalar(sc * e);
        updateGem(g, t + i * 0.7);
        g.userData.mesh.rotation.y = t * 1.1 + i * 2;
        g.userData.halo.scale.setScalar(1.7 + 0.3 * Math.sin(t * 3 + i));
      });
      if (Math.random() < 0.55) {
        const p = cam.localToWorld(V3((Math.random() - 0.5) * visW * 0.9, visH * (0.15 + (Math.random() - 0.3) * 0.5), -d));
        sparks.emit(p, 3, Math.random() < 0.5 ? 0xff4a60 : 0xffd27a, 0.9, 0.4, 0.5);
      }
    }
  }

  renderer.render(activeScene, activeCam);
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
window.__game = { player, moveTo, get gems() { return gems; }, get mode() { return mode; } }; // debug

// first reveal
window.addEventListener('load', () => setTimeout(() => fade.classList.add('off'), 150));
