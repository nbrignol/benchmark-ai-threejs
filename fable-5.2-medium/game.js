import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const $ = id => document.getElementById(id);
window.addEventListener('error', e => { const el = $('err'); el.style.display = 'block'; el.textContent = 'Erreur : ' + e.message; });

/* ───────────────────────── Utilitaires ───────────────────────── */
const V3 = THREE.Vector3, UP = new V3(0, 1, 0);
let _s = 20261217;
const rand = () => { _s |= 0; _s = _s + 0x6D2B79F5 | 0; let t = Math.imul(_s ^ _s >>> 15, 1 | _s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const rr = (a, b) => a + rand() * (b - a);
const pick = a => a[Math.floor(rand() * a.length)];
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = t => t * t * (3 - 2 * t);
const outBack = t => { const c = 1.9; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
const COARSE = matchMedia('(pointer: coarse)').matches;

const TIME = { value: 0 };      // uniform partagé
const PSCALE = { value: 600 };  // échelle des particules (px)

const lam = (color, o = {}) => new THREE.MeshLambertMaterial({ color, flatShading: true, ...o });
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
function M(geo, mat, x = 0, y = 0, z = 0, parent, shadow = true) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z);
  m.castShadow = shadow; m.receiveShadow = true; if (parent) parent.add(m); return m;
}

/* ───────────────────────── Rendu ───────────────────────── */
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, COARSE ? 1.5 : 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;           // décor statique : ombres calculées une fois
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.25;

const BG = new THREE.Color(0x0a0913);

/* ───────────────────────── Pierres ───────────────────────── */
// Bloc biseauté : face avant (+z) en retrait, pour accrocher la lumière.
function bevelGeo(inset = 0.1, zmid = 0.15) {
  const ring = (sx, sy, z) => [[-sx, -sy, z], [sx, -sy, z], [sx, sy, z], [-sx, sy, z]];
  const A = ring(.5, .5, -.5), B = ring(.5, .5, zmid), C = ring(.5 - inset, .5 - inset * 1.5, .5);
  const pos = [];
  const quad = (a, b, c, d) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad(A[i], A[j], B[j], B[i]); quad(B[i], B[j], C[j], C[i]); }
  quad(C[0], C[1], C[2], C[3]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
const brickGeo = bevelGeo(0.1, 0.1), slabGeo = bevelGeo(0.07, 0.0);
const stoneMat = lam(0xffffff);

function stone(items, p, u, v, n, sx, sy, sz, h, s, l) {
  const m = new THREE.Matrix4().makeBasis(u, v, n).scale(new V3(sx, sy, sz)).setPosition(p);
  items.push({ m, c: new THREE.Color().setHSL(h, s, l) });
}
const PAT_A = [[1, 1], [.7, 1.3], [1.3, .7]], PAT_B = [[.5, 1, .5], [.6, .8, .6], [.45, 1.1, .45]];
// Panneau de mur de 2 m de large : rangées de pierres en quinconce, profondeur aléatoire.
function brickPanel(items, origin, u, n, rows, rowH, pMin, pMax) {
  for (let r = 0; r < rows; r++) {
    let s = 0;
    for (const w of pick(r % 2 ? PAT_B : PAT_A)) {
      const d = rr(pMin, pMax);
      const p = origin.clone().addScaledVector(u, s + w / 2).addScaledVector(UP, (r + .5) * rowH).addScaledVector(n, d / 2 - 0.05);
      stone(items, p, u, UP, n, w - 0.045, rowH - 0.045, d, rr(.62, .72), rr(.08, .2), rr(.34, .5));
      s += w;
    }
  }
}
function instanced(geo, mat, items, cast = false) {
  const im = new THREE.InstancedMesh(geo, mat, items.length);
  items.forEach((it, i) => { im.setMatrixAt(i, it.m); im.setColorAt(i, it.c); });
  im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true;
  im.castShadow = cast; im.receiveShadow = true; im.frustumCulled = false;
  return im;
}

/* ───────────────────────── Particules ───────────────────────── */
function ptsMat(body, rgb) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: TIME, uScale: PSCALE, uT: { value: 0 }, uA: { value: 1 }, uColor: { value: new THREE.Color(...rgb) } },
    vertexShader: `attribute float aSeed; uniform float uTime, uScale, uT, uA; varying float vAlpha;
      void main(){ vec3 p = position; float size = 0.05; vAlpha = 1.0; float s = aSeed;
        ${body}
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
        gl_PointSize = size * uScale / max(0.1, -mv.z); }`,
    fragmentShader: `uniform vec3 uColor; varying float vAlpha;
      void main(){ float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5)); gl_FragColor = vec4(uColor * a * a * vAlpha, 1.0); }`,
    blending: THREE.AdditiveBlending, depthWrite: false, transparent: true
  });
}
function points(n, mat, posFn) {
  const pos = new Float32Array(n * 3), seed = new Float32Array(n);
  for (let i = 0; i < n; i++) { const p = posFn ? posFn(i) : [0, 0, 0]; pos.set(p, i * 3); seed[i] = rand(); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const o = new THREE.Points(g, mat); o.frustumCulled = false; return o;
}
const emberMat = ptsMat(`
  float t = fract(uTime * (0.25 + s * 0.35) + s * 7.0);
  p += vec3(sin(s * 40.0 + t * 6.0) * 0.14 * t, t * 1.0, cos(s * 23.0 + t * 5.0) * 0.14 * t);
  size = 0.05 * (1.0 - t); vAlpha = 1.0 - t;`, [3.0, 1.0, 0.25]);
const sparkMat = ptsMat(`
  float a = s * 44.0 + uTime * (0.5 + s);
  float r = 0.32 + 0.3 * fract(s * 13.0);
  p = vec3(cos(a) * r, sin(uTime * (0.8 + s * 1.6) + s * 30.0) * 0.38, sin(a) * r) * uA;
  float tw = pow(0.5 + 0.5 * sin(uTime * (3.0 + 5.0 * fract(s * 5.0)) + s * 90.0), 3.0);
  size = (0.03 + 0.07 * tw) * uA; vAlpha = 0.25 + tw;`, [2.6, 0.5, 0.6]);

/* ───────────────────────── Torche ───────────────────────── */
const ironMat = lam(0x25232b), woodMat = lam(0x5b3a22);
const torches = [];
function flameMat(seed, gain) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: TIME, uSeed: { value: seed }, uGain: { value: gain } },
    vertexShader: `uniform float uTime, uSeed; varying float vH;
      void main(){ vH = position.y + 0.5; vec3 p = position;
        p.x += sin(uTime * 9.0 + vH * 6.0 + uSeed) * 0.22 * vH;
        p.z += cos(uTime * 7.0 + vH * 5.0 + uSeed * 2.0) * 0.22 * vH;
        p.y += sin(uTime * 13.0 + uSeed) * 0.12 * vH;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `uniform float uGain; varying float vH;
      void main(){ vec3 c = mix(vec3(1.0, 0.72, 0.22), vec3(1.0, 0.2, 0.03), smoothstep(0.0, 0.9, vH)); gl_FragColor = vec4(c * uGain, 1.0); }`
  });
}
const flameGeo = new THREE.ConeGeometry(0.5, 1, 6, 4);
// Torche murale ; +z local = normale du mur. Base de l'applique à y = 0.
function makeTorch(parent, x, y, z, yaw, intensity = 26, shadow = true) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = yaw; parent.add(g);
  const seed = rand() * 50;
  M(box(.14, .34, .06), ironMat, 0, 0, .2, g, false);
  M(box(.05, .05, .2), ironMat, 0, 0, .3, g, false);
  const h = M(new THREE.CylinderGeometry(.04, .028, .56, 6), woodMat, 0, .14, .4, g, false); h.rotation.x = .32;
  M(new THREE.CylinderGeometry(.1, .05, .1, 6), ironMat, 0, .42, .49, g, false);
  const f1 = M(flameGeo, flameMat(seed, 2.4), 0, .64, .5, g, false); f1.scale.set(.2, .4, .2);
  const f2 = M(flameGeo, flameMat(seed + 3, 4.5), 0, .57, .5, g, false); f2.scale.set(.11, .24, .11);
  g.add(points(9, emberMat, () => [rr(-.04, .04), .62, .5 + rr(-.04, .04)]));
  const light = new THREE.PointLight(0xff9a45, intensity, 15, 1.7);
  light.position.set(0, .7, .62); g.add(light);
  if (shadow) { light.castShadow = true; light.shadow.mapSize.set(512, 512); light.shadow.camera.near = .12; light.shadow.camera.far = 16; light.shadow.bias = -0.006; light.shadow.normalBias = 0.04; }
  const t = { g, light, seed, base: intensity }; torches.push(t); return t;
}

/* ───────────────────────── Scène d'accueil ───────────────────────── */
const menuScene = new THREE.Scene(); menuScene.background = BG;
const menuCam = new THREE.PerspectiveCamera(50, 1, .1, 50); menuCam.position.set(0, 0, 6);
let menuTorches, menuGlow;
{
  const items = [];
  for (let i = -6; i < 6; i++) brickPanel(items, new V3(i * 2, -4.67, 0), new V3(1, 0, 0), new V3(0, 0, 1), 14, .667, .12, .42);
  menuScene.add(instanced(brickGeo, stoneMat, items, true));
  M(new THREE.PlaneGeometry(26, 11), lam(0x2b2936), 0, 0, 0.02, menuScene, false);
  menuScene.add(new THREE.HemisphereLight(0x53608f, 0x1a1420, .4));
  menuTorches = [makeTorch(menuScene, -3.4, -.4, .3, 0, 9), makeTorch(menuScene, 3.4, -.4, .3, 0, 9)];
  menuGlow = new THREE.PointLight(0xffc9a0, 2.5, 7, 1.6); menuGlow.position.set(0, 0, 1.3); menuScene.add(menuGlow);
}
const pointer = { x: 0, y: 0, active: false };
addEventListener('pointermove', e => { pointer.x = e.clientX / innerWidth * 2 - 1; pointer.y = -(e.clientY / innerHeight * 2 - 1); pointer.active = true; });

/* ───────────────────────── Niveau ───────────────────────── */
const CS = 2, H = 4, EYE = 1.6;
// # mur · sol  P départ  G gemme  A autel  K squelette  O pilier  B tonneaux/caisses
const MAP = [
  '#############',
  '#...#..G..#K#',
  '#.G.#..A..#G#',
  '#...#.....#.#',
  '##.##O...O#.#',
  '#.........#.#',
  '#..B#.....#.#',
  '#####O...O..#',
  '#...#.....#.#',
  '#.P.......#.#',
  '#...#B....#.#',
  '#############'
];
const ROWS = MAP.length, COLS = MAP[0].length;
const cellAt = (c, r) => (r < 0 || r >= ROWS || c < 0 || c >= COLS) ? '#' : MAP[r][c];
const walkable = ch => ch === '.' || ch === 'G' || ch === 'P';
const occludes = ch => ch === '#' || ch === 'O';
const cx = c => (c + .5) * CS, cz = r => (r + .5) * CS;

const scene = new THREE.Scene(); scene.background = BG; scene.fog = new THREE.FogExp2(0x0a0913, 0.038);
const camera = new THREE.PerspectiveCamera(70, 1, .05, 60); camera.rotation.order = 'YXZ';
scene.add(new THREE.HemisphereLight(0x6672a8, 0x2a2030, .75));
const lantern = new THREE.PointLight(0xaab4ff, 1.6, 7, 1.4); scene.add(lantern);

const gemCells = []; let startCell = [2, 9], altarCell = null;
{
  const bricks = [], slabs = [], ceil = [], backs = [];
  const X = new V3(1, 0, 0), Z = new V3(0, 0, 1), NZ = new V3(0, 0, -1), DOWN = new V3(0, -1, 0);
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const ch = MAP[r][c];
    if (ch === '#') {
      if (DIRS.some(([dx, dz]) => cellAt(c + dx, r + dz) !== '#'))
        backs.push({ m: new THREE.Matrix4().makeScale(CS, H + .3, CS).setPosition(cx(c), H / 2, cz(r)), c: new THREE.Color(0x2b2936) });
      continue;
    }
    if (ch === 'G') gemCells.push([c, r]);
    if (ch === 'P') startCell = [c, r];
    if (ch === 'A') altarCell = [c, r];
    const l = rr(.3, .42), hue = rr(.6, .7);
    stone(slabs, new V3(cx(c), -.08 + rr(-.035, 0), cz(r)), X, NZ, UP, CS - .045, CS - .045, .16, hue, rr(.06, .16), l);
    if (ch !== 'A') stone(ceil, new V3(cx(c), H + .08, cz(r)), X, Z, DOWN, CS - .05, CS - .05, .16, hue, .1, l * .7);
    for (const [dx, dz] of DIRS) {
      if (cellAt(c + dx, r + dz) !== '#') continue;
      const n = new V3(-dx, 0, -dz), u = new V3().crossVectors(UP, n);
      const origin = new V3(cx(c) + dx * CS / 2, 0, cz(r) + dz * CS / 2).addScaledVector(u, -CS / 2);
      brickPanel(bricks, origin, u, n, 8, H / 8, .1, .22);
    }
  }
  scene.add(instanced(brickGeo, stoneMat, bricks));
  scene.add(instanced(slabGeo, stoneMat, slabs));
  scene.add(instanced(slabGeo, stoneMat, ceil));
  scene.add(instanced(box(1, 1, 1), lam(0xffffff), backs, true));
  const dark = lam(0x2b2936);
  const under = M(new THREE.PlaneGeometry(COLS * CS, ROWS * CS), dark, COLS, -.1, ROWS, scene, false); under.rotation.x = -Math.PI / 2;
}

/* Décor */
const stoneDark = lam(0x4a4860), stoneLight = lam(0x6b6884), boneMat = lam(0xddd5bf), steelMat = lam(0x8a8fa0);
function wallYaw(dx, dz) { return Math.atan2(-dx, -dz); } // orientation d'un objet fixé au mur situé du côté (dx,dz)
function onWall(c, r, dx, dz, y) { return [cx(c) + dx * CS / 2, y, cz(r) + dz * CS / 2, wallYaw(dx, dz)]; }

// Torches : [colonne, rangée, direction du mur]
for (const [c, r, dx, dz] of [[2, 8, 0, -1], [5, 2, -1, 0], [9, 2, 1, 0], [7, 10, 0, 1], [1, 5, -1, 0], [11, 5, 1, 0]])
  makeTorch(scene, ...onWall(c, r, dx, dz, 1.95));

function pillar(c, r) {
  const g = new THREE.Group(); g.position.set(cx(c), 0, cz(r)); scene.add(g);
  M(box(1.15, .3, 1.15), stoneDark, 0, .15, 0, g); M(box(.95, .16, .95), stoneLight, 0, .38, 0, g);
  M(new THREE.CylinderGeometry(.36, .4, H - .92, 8), stoneLight, 0, H / 2, 0, g);
  M(box(.95, .16, .95), stoneLight, 0, H - .38, 0, g); M(box(1.15, .3, 1.15), stoneDark, 0, H - .15, 0, g);
}
function props(c, r) {
  const g = new THREE.Group(); g.position.set(cx(c), 0, cz(r)); g.rotation.y = rr(0, 6); scene.add(g);
  const wood = lam(0x6a4526), wood2 = lam(0x4f331c);
  const b = M(new THREE.CylinderGeometry(.34, .34, .95, 8), wood, -.38, .475, -.3, g);
  for (const y of [.2, .75]) M(new THREE.CylinderGeometry(.36, .36, .07, 8), ironMat, -.38, y, -.3, g);
  M(box(.85, .85, .85), wood2, .42, .425, .25, g).rotation.y = .3;
  M(box(.9, .09, .9), wood, .42, .85, .25, g).rotation.y = .3;
  M(box(.5, .5, .5), wood, .38, 1.15, .22, g).rotation.y = -.25;
  const b2 = M(new THREE.CylinderGeometry(.26, .26, .7, 8), wood2, -.2, .26, .55, g); b2.rotation.z = Math.PI / 2;
}
function banner(c, r, dx, dz, color) {
  const [x, y, z, yaw] = onWall(c, r, dx, dz, 3.35);
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = yaw; scene.add(g);
  const s = new THREE.Shape(); s.moveTo(-.45, 0); s.lineTo(.45, 0); s.lineTo(.45, -1.6); s.lineTo(0, -1.25); s.lineTo(-.45, -1.6); s.closePath();
  M(new THREE.ShapeGeometry(s), lam(color, { side: THREE.DoubleSide }), 0, 0, .3, g, false);
  const d = new THREE.Shape(); d.moveTo(0, -.35); d.lineTo(.2, -.65); d.lineTo(0, -.95); d.lineTo(-.2, -.65); d.closePath();
  M(new THREE.ShapeGeometry(d), lam(0xd9c9a0), 0, 0, .31, g, false);
  M(new THREE.CylinderGeometry(.03, .03, 1.15, 5), ironMat, 0, .02, .3, g, false).rotation.z = Math.PI / 2;
}
function skeleton(c, r) {
  const g = new THREE.Group(); g.position.set(cx(c), .02, cz(r) + .1); g.rotation.y = .22; scene.add(g);
  const ball = (x, y, z, rad) => M(new THREE.IcosahedronGeometry(rad, 0), boneMat, x, y, z, g);
  const bone = (a, b, rad = .026) => {
    const A = new V3(...a), B = new V3(...b);
    const m = M(new THREE.CylinderGeometry(rad, rad, A.distanceTo(B), 5), boneMat, 0, 0, 0, g);
    m.position.copy(A).lerp(B, .5); m.quaternion.setFromUnitVectors(UP, B.clone().sub(A).normalize());
    ball(...a, rad * 1.7); ball(...b, rad * 1.7);
  };
  // Tête vers +z (vers la gemme), allongé sur le dos
  const skull = ball(0, .13, .62, .14); skull.scale.set(1, 1.05, 1.2); skull.rotation.set(.3, .5, 0);
  M(box(.13, .06, .1), boneMat, .01, .06, .5, g);
  const eye = new THREE.MeshBasicMaterial({ color: 0x0b0a10 });
  M(new THREE.IcosahedronGeometry(.036, 0), eye, -.05, .235, .6, g, false); M(new THREE.IcosahedronGeometry(.036, 0), eye, .055, .235, .62, g, false);
  for (let i = 0; i < 6; i++) M(box(.06, .05, .07), boneMat, 0, .04, .4 - i * .1, g);
  for (let i = 0; i < 4; i++) { const rib = M(new THREE.TorusGeometry(.15 - i * .008, .018, 4, 7, Math.PI), boneMat, 0, .03, .34 - i * .1, g); rib.rotation.y = rr(-.08, .08); }
  M(box(.28, .07, .13), boneMat, 0, .05, -.2, g);
  bone([-.1, .04, -.25], [-.2, .04, -.62]); bone([-.2, .04, -.62], [-.12, .04, -.98]);
  bone([.1, .04, -.25], [.3, .1, -.55]); bone([.3, .1, -.55], [.16, .04, -.86]);
  bone([-.19, .05, .38], [-.44, .04, .16], .022); bone([-.44, .04, .16], [-.52, .04, -.18], .022);
  bone([.19, .05, .38], [.34, .04, .68], .022); bone([.34, .04, .68], [.22, .04, .96], .022);
  // Épée rouillée
  const s = new THREE.Group(); s.position.set(-.62, .03, .3); s.rotation.y = -.5; g.add(s);
  M(box(.06, .015, .78), steelMat, 0, 0, 0, s); M(box(.24, .03, .05), ironMat, 0, 0, -.41, s); M(box(.035, .03, .16), woodMat, 0, 0, -.5, s);
}
function altar(c, r) {
  const g = new THREE.Group(); g.position.set(cx(c), 0, cz(r)); scene.add(g);
  M(box(1.8, .18, 1.5), stoneDark, 0, .09, 0, g); M(box(1.5, .18, 1.2), stoneLight, 0, .27, 0, g);
  M(box(1.05, .62, .78), stoneDark, 0, .67, 0, g); M(box(1.5, .16, 1.02), stoneLight, 0, 1.06, 0, g);
  const rune = new THREE.MeshBasicMaterial({ color: new THREE.Color(.5, 1.1, 2.4) });
  const d = M(box(.2, .2, .02), rune, 0, .68, .4, g, false); d.rotation.z = Math.PI / 4;
  for (const x of [-.32, .32]) M(box(.05, .05, .02), rune, x, .68, .4, g, false).rotation.z = Math.PI / 4;
  const gold = lam(0xc9973a);
  M(new THREE.LatheGeometry([[.001, 0], [.09, 0], [.02, .04], [.02, .14], [.1, .2], [.12, .3]].map(p => new THREE.Vector2(...p)), 6), lam(0xc9973a, { side: THREE.DoubleSide }), 0, 1.14, 0, g);
  const wax = lam(0xe6dcc0), fl = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 1.6, .5) });
  for (const [x, z, h] of [[-.55, .25, .3], [-.42, .32, .18], [.52, .22, .24], [.58, -.3, .32]]) {
    M(new THREE.CylinderGeometry(.04, .045, h, 6), wax, x, 1.14 + h / 2, z, g);
    const f = M(new THREE.ConeGeometry(.025, .09, 5), fl, x, 1.14 + h + .06, z, g, false);
  }
  // Puits de lune : trou dans le plafond, grille, rayon et poussières
  const x = cx(c), z = cz(r);
  M(new THREE.CylinderGeometry(1.05, 1.05, 2.4, 8, 1, true), lam(0x24222e, { side: THREE.BackSide }), x, H + 1.2, z, scene, false);
  const sky = M(new THREE.CircleGeometry(1.05, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(.75, 1.05, 2.0), fog: false }), x, H + 2.4, z, scene, false); sky.rotation.x = Math.PI / 2;
  for (const o of [-.5, 0, .5]) { M(box(2, .07, .07), ironMat, x, H + .02, z + o, scene); M(box(.07, .07, 2), ironMat, x + o, H + .02, z, scene); }
  const moon = new THREE.SpotLight(0x9fbaff, 150, 14, .4, .75, 1.4);
  moon.position.set(x, H + 4.5, z); moon.target.position.set(x, 0, z); scene.add(moon, moon.target);
  moon.castShadow = true; moon.shadow.mapSize.set(1024, 1024); moon.shadow.camera.near = 1; moon.shadow.camera.far = 12; moon.shadow.bias = -0.002;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(.8, 1.5, H, 20, 1, true), new THREE.ShaderMaterial({
    vertexShader: `varying vec3 vN, vV; varying float vY;
      void main(){ vY = uv.y; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec3 vN, vV; varying float vY;
      void main(){ float f = pow(abs(dot(normalize(vN), normalize(vV))), 2.0); gl_FragColor = vec4(vec3(0.35, 0.5, 1.0) * f * (0.12 + 0.5 * vY * vY), 1.0); }`,
    blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, side: THREE.DoubleSide }));
  shaft.position.set(x, H / 2, z); scene.add(shaft);
  const dust = points(70, ptsMat(`
    p.y = fract(s * 9.0 - uTime * 0.02 * (0.5 + s)) * 4.0;
    p.x += sin(uTime * 0.3 + s * 50.0) * 0.15; p.z += cos(uTime * 0.25 + s * 31.0) * 0.15;
    size = 0.025 + 0.03 * s; vAlpha = 0.5 + 0.5 * sin(uTime + s * 20.0);`, [.5, .7, 1.4]),
    () => { const a = rr(0, 6.28), d = Math.sqrt(rand()) * 1.0; return [Math.cos(a) * d, 0, Math.sin(a) * d]; });
  dust.position.set(x, 0, z); scene.add(dust);
}
for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
  const ch = MAP[r][c];
  if (ch === 'O') pillar(c, r); else if (ch === 'B') props(c, r); else if (ch === 'K') skeleton(c, r); else if (ch === 'A') altar(c, r);
}
banner(9, 5, 1, 0, 0x7a1626); banner(5, 6, -1, 0, 0x7a1626); banner(2, 1, 0, -1, 0x2b3a7a);

/* ───────────────────────── Gemmes ───────────────────────── */
const gemGeo = new THREE.LatheGeometry([[.001, -.42], [.27, .06], [.17, .24], [.001, .24]].map(p => new THREE.Vector2(...p)), 6);
gemGeo.translate(0, .06, 0);
function gemMat() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: TIME, uGain: { value: 1 } },
    vertexShader: `varying vec3 vView, vObj;
      void main(){ vObj = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vView = mv.xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uTime, uGain; varying vec3 vView, vObj;
      void main(){
        vec3 N = normalize(cross(dFdx(vView), dFdy(vView)));
        vec3 V = normalize(-vView);
        float ndv = abs(dot(N, V));
        float fres = pow(1.0 - ndv, 3.0);
        vec3 R = reflect(-V, N);
        // scintillement interne : chaque facette "réfracte" une bande de lumière mouvante
        float facet = 0.5 + 0.5 * sin(dot(R, vec3(3.1, 4.7, 5.3)) * 3.0 + uTime * 2.2);
        float glint = pow(max(dot(R, normalize(vec3(0.3, 0.9, 0.4))), 0.0), 14.0);
        float core = smoothstep(0.34, 0.0, length(vObj * vec3(1.0, 0.7, 1.0)));
        float pulse = 0.5 + 0.5 * sin(uTime * 3.0 - vObj.y * 14.0);
        vec3 deep = vec3(0.22, 0.0, 0.03), mid = vec3(0.95, 0.03, 0.1), hot = vec3(1.0, 0.4, 0.38);
        vec3 col = mix(deep, mid, facet * 0.75 + core * 0.25);
        col += mid * core * (0.4 + pulse) * 0.5;
        col += hot * (fres * 0.6 + glint * 0.9 + pow(facet, 8.0) * 0.3);
        gl_FragColor = vec4(col * 1.1 * uGain, 1.0); }`
  });
}
const quadVS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
function haloMat() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: TIME, uGain: { value: 1 } }, vertexShader: quadVS,
    fragmentShader: `uniform float uTime, uGain; varying vec2 vUv;
      void main(){ vec2 p = vUv * 2.0 - 1.0; float r = length(p), a = atan(p.y, p.x);
        float glow = exp(-r * r * 8.0) * 0.3 + exp(-r * 3.0) * 0.07;
        float rays = pow(abs(sin(a * 3.0 + uTime * 0.5)), 14.0) * exp(-r * 3.2) + pow(abs(sin(a * 5.0 - uTime * 0.35 + 1.0)), 24.0) * exp(-r * 4.5) * 0.7;
        gl_FragColor = vec4(vec3(1.0, 0.07, 0.16) * (glow + rays * 0.7) * smoothstep(1.0, 0.55, r) * uGain, 1.0); }`,
    blending: THREE.AdditiveBlending, depthWrite: false, transparent: true
  });
}
function ringMat() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: TIME, uGain: { value: 1 } }, vertexShader: quadVS,
    fragmentShader: `uniform float uTime, uGain; varying vec2 vUv;
      void main(){ vec2 p = vUv * 2.0 - 1.0; float r = length(p), a = atan(p.y, p.x);
        float rings = smoothstep(0.03, 0.0, abs(r - 0.86)) + smoothstep(0.02, 0.0, abs(r - 0.5));
        float dash = step(0.45, fract(a / 6.2832 * 14.0 + uTime * 0.08)) * smoothstep(0.07, 0.04, abs(r - 0.68));
        float tri = smoothstep(0.02, 0.0, abs(cos(floor(0.5 + (a - uTime * 0.2) / 2.0944) * 2.0944 - (a - uTime * 0.2)) * r - 0.25));
        float glow = exp(-r * r * 4.0) * 0.25;
        float pulse = 0.7 + 0.3 * sin(uTime * 2.0);
        gl_FragColor = vec4(vec3(1.0, 0.1, 0.18) * (rings + dash * 0.7 + tri * 0.6 * step(r, 0.5) + glow) * pulse * uGain * step(r, 1.0), 1.0); }`,
    blending: THREE.AdditiveBlending, depthWrite: false, transparent: true
  });
}
const haloGeo = new THREE.PlaneGeometry(2.2, 2.2);
const burstBody = `
  float e = 1.0 - pow(1.0 - uT, 3.0);
  p = position * e * (0.9 + s * 1.6); p.y += 0.5 * e - 1.4 * uT * uT * s;
  size = (0.05 + 0.1 * s) * (1.0 - uT); vAlpha = 1.0 - uT * uT;`;
function gemVisual(parent) {
  const group = new THREE.Group(); parent.add(group);
  const mat = gemMat(), hmat = haloMat();
  const mesh = new THREE.Mesh(gemGeo, mat); group.add(mesh);
  const halo = new THREE.Mesh(haloGeo, hmat); group.add(halo);
  const sparks = points(26, sparkMat); group.add(sparks);
  return { group, mesh, halo, mat, hmat };
}
const gems = gemCells.map(([c, r], i) => {
  const home = new V3(cx(c), 1.25, cz(r));
  const g = gemVisual(scene); g.home = home; g.i = i; g.state = 'idle'; g.t = 0;
  g.light = new THREE.PointLight(0xff2244, 3.2, 6, 1.6); g.group.add(g.light);
  g.ring = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.8), ringMat()); g.ring.rotation.x = -Math.PI / 2; g.ring.position.set(home.x, .03, home.z); scene.add(g.ring);
  g.burst = points(70, ptsMat(burstBody, [3.0, 0.5, 0.6]), () => new V3().randomDirection().toArray()); g.burst.visible = false; scene.add(g.burst);
  return g;
});

/* Marqueurs de dalle */
function markerMat(rgb) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: TIME, uA: { value: 0 }, uRipple: { value: 0 }, uColor: { value: new THREE.Color(...rgb) } }, vertexShader: quadVS,
    fragmentShader: `uniform float uTime, uA, uRipple; uniform vec3 uColor; varying vec2 vUv;
      void main(){ vec2 p = abs(vUv - 0.5) * 2.0; float d = max(p.x, p.y), r = length(vUv - 0.5) * 2.0;
        float frame = smoothstep(0.80, 0.86, d) * smoothstep(0.96, 0.9, d);
        float corner = frame * step(0.5, min(p.x, p.y));
        float rip = uRipple * smoothstep(0.12, 0.0, abs(fract(uTime * 0.9) * 0.85 - r)) * (1.0 - fract(uTime * 0.9));
        float a = frame * 0.25 + corner * (0.7 + 0.3 * sin(uTime * 5.0)) + 0.05 + rip * 0.8 + uRipple * exp(-r * r * 6.0) * 0.25;
        gl_FragColor = vec4(uColor * a * uA, 1.0); }`,
    blending: THREE.AdditiveBlending, depthWrite: false, transparent: true
  });
}
function marker(rgb) { const m = new THREE.Mesh(new THREE.PlaneGeometry(CS, CS), markerMat(rgb)); m.rotation.x = -Math.PI / 2; m.position.y = .035; m.visible = false; scene.add(m); return m; }
const hoverMk = marker([1.0, .75, .4]), targetMk = marker([1.3, .9, .4]), badMk = marker([1.4, .15, .15]);
targetMk.material.uniforms.uRipple.value = 1;

/* ───────────────────────── Scène de fin ───────────────────────── */
const finaleScene = new THREE.Scene();
const finaleCam = new THREE.PerspectiveCamera(35, 1, .1, 50); finaleCam.position.z = 6;
const veil = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshBasicMaterial({ color: 0x06040a, transparent: true, opacity: 0, depthWrite: false }));
veil.position.z = -4; finaleScene.add(veil);
const fGems = [0, 1, 2].map(() => { const g = gemVisual(finaleScene); g.group.scale.setScalar(0); return g; });
const fountain = points(150, ptsMat(`
  float t = fract(uTime * (0.08 + 0.12 * s) + s * 11.0);
  p.x = position.x * uA + sin(uTime * 0.7 + s * 40.0) * 0.15; p.y = -2.2 + t * 4.6; p.z = position.z;
  float tw = pow(0.5 + 0.5 * sin(uTime * (2.0 + 6.0 * fract(s * 7.0)) + s * 70.0), 2.0);
  size = 0.03 + 0.07 * tw; vAlpha = sin(t * 3.1416) * (0.3 + tw) * uT;`, [2.4, 0.6, 0.5]), () => [rr(-1, 1), 0, rr(-2, 1)]);
finaleScene.add(fountain);
let fLayout = { sp: 1.4, y: .9, s: 1.5 };

/* ───────────────────────── Post-traitement ───────────────────────── */
const rt = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: COARSE ? 0 : 4 });
const composer = new EffectComposer(renderer, rt);
const mainPass = new RenderPass(menuScene, menuCam);
const finalePass = new RenderPass(finaleScene, finaleCam); finalePass.clear = false; finalePass.clearDepth = true; finalePass.enabled = false;
const bloom = new UnrealBloomPass(new THREE.Vector2(2, 2), .65, .55, 1.0);
composer.addPass(mainPass); composer.addPass(finalePass); composer.addPass(bloom); composer.addPass(new OutputPass());

function resize() {
  const w = innerWidth, h = innerHeight, a = w / h;
  renderer.setSize(w, h, false); composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h);
  for (const cam of [camera, menuCam, finaleCam]) { cam.aspect = a; cam.updateProjectionMatrix(); }
  camera.fov = a < 1 ? 82 : 70; camera.updateProjectionMatrix();
  PSCALE.value = h * renderer.getPixelRatio() * .72;
  // accueil : torches de part et d'autre du logo (au-dessus en portrait)
  const hh = Math.tan(25 * Math.PI / 180) * 6, hw = hh * a;
  const tx = clamp(hw * (a < 1 ? .6 : .8), .7, 4.6), ty = a < 1 ? hh * .42 : -.5;
  menuTorches[0].g.position.set(-tx, ty, .3); menuTorches[1].g.position.set(tx, ty, .3);
  // fin : trois gemmes en arc, au-dessus du texte
  const fh = Math.tan(17.5 * Math.PI / 180) * 6, fw = fh * a;
  fLayout = { sp: Math.min(1.45, fw * .6), y: fh * .34, s: clamp(fw * .9, .8, 1.35) };
  fountain.material.uniforms.uA.value = fw;
  renderer.shadowMap.needsUpdate = true;
}
addEventListener('resize', resize); resize();

/* ───────────────────────── Son (WebAudio, discret) ───────────────────────── */
let AC = null;
function tone(freq, delay, dur, type = 'sine', vol = .12) {
  if (!AC) return; const t = AC.currentTime + delay, o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.value = freq; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  o.connect(g).connect(AC.destination); o.start(t); o.stop(t + dur + .05);
}
const sfx = {
  step: () => { tone(70 + rand() * 20, 0, .09, 'sine', .1); tone(140, 0, .04, 'triangle', .03); },
  no: () => tone(110, 0, .16, 'triangle', .07),
  gem: () => [880, 1318.5, 1760, 2637].forEach((f, i) => tone(f, i * .08, .9, 'sine', .1)),
  pop: i => { tone([523.25, 659.25, 783.99][i], 0, 1.2, 'triangle', .1); tone([1046.5, 1318.5, 1568][i], .03, 1.4, 'sine', .08); },
  win: () => [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, 0, 2.6, 'sine', .06))
};

/* ───────────────────────── État du jeu ───────────────────────── */
let mode = 'menu', collected = 0, finaleT = -1, hintShown = false;
const player = { x: 0, z: 0, yaw: 0, pitch: 0, move: null, bob: 0, stepPhase: 0 };
function resetGame() {
  collected = 0; finaleT = -1; finalePass.enabled = false; veil.material.opacity = 0;
  player.x = cx(startCell[0]); player.z = cz(startCell[1]); player.yaw = -Math.PI / 2; player.pitch = -.06; player.move = null;
  for (const g of gems) { g.state = 'idle'; g.t = 0; g.group.visible = true; g.ring.visible = true; g.burst.visible = false; g.mat.uniforms.uGain.value = 1; g.hmat.uniforms.uGain.value = 1; g.ring.material.uniforms.uGain.value = 1; g.light.intensity = 3.2; }
  for (const g of fGems) g.group.scale.setScalar(0);
  document.querySelectorAll('#hud svg').forEach(s => s.classList.remove('got'));
  $('count').textContent = '0 / 3'; $('bravo').classList.remove('on');
  targetMk.visible = hoverMk.visible = badMk.visible = false;
}

/* Grille : visibilité et trajectoire rectiligne */
function pathClear(ax, az, bx, bz) {
  const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / .1), R = .3;
  for (let i = 0; i <= n; i++) {
    const t = n ? i / n : 0, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
    for (const [ox, oz] of [[-R, -R], [R, -R], [R, R], [-R, R]])
      if (!walkable(cellAt(Math.floor((x + ox) / CS), Math.floor((z + oz) / CS)))) return false;
  }
  return true;
}
function sightClear(ax, az, bx, bz) {
  const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / .1);
  for (let i = 0; i < n; i++) { const t = i / n; if (occludes(cellAt(Math.floor((ax + (bx - ax) * t) / CS), Math.floor((az + (bz - az) * t) / CS)))) return false; }
  return true;
}
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function pickCell(px, py) {
  ndc.set(px / innerWidth * 2 - 1, -(py / innerHeight * 2 - 1)); ray.setFromCamera(ndc, camera);
  const o = ray.ray.origin, d = ray.ray.direction; if (d.y > -.03) return null;
  const t = -o.y / d.y, hx = o.x + d.x * t, hz = o.z + d.z * t;
  const c = Math.floor(hx / CS), r = Math.floor(hz / CS), ch = cellAt(c, r);
  if (ch === '#' || !sightClear(o.x, o.z, hx, hz)) return null;
  const here = Math.abs(cx(c) - player.x) < .05 && Math.abs(cz(r) - player.z) < .05;
  return { c, r, here, ok: walkable(ch) && !here && pathClear(player.x, player.z, cx(c), cz(r)) };
}

/* Entrées : glisser = regarder, clic/tap = se déplacer */
let drag = null;
canvas.addEventListener('pointerdown', e => {
  if (mode !== 'game') return; canvas.setPointerCapture(e.pointerId);
  drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, moved: false };
});
canvas.addEventListener('pointermove', e => {
  if (mode !== 'game') return;
  if (drag && drag.id === e.pointerId) {
    if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 8) { drag.moved = true; hoverMk.visible = false; }
    if (drag.moved) {
      const k = (camera.fov * Math.PI / 180) / innerHeight * 1.15;
      player.yaw += (e.clientX - drag.x) * k; player.pitch = clamp(player.pitch + (e.clientY - drag.y) * k, -1.15, 1.0);
    }
    drag.x = e.clientX; drag.y = e.clientY;
  } else if (e.pointerType === 'mouse') hover(e.clientX, e.clientY);
});
function hover(x, y) {
  const p = finaleT < 0 ? pickCell(x, y) : null;
  hoverMk.visible = !!(p && p.ok); canvas.style.cursor = p && p.ok ? 'pointer' : 'grab';
  if (p && p.ok) hoverMk.position.set(cx(p.c), .035, cz(p.r));
}
function endDrag(e) {
  if (!drag || drag.id !== e.pointerId) return; const d = drag; drag = null;
  if (mode !== 'game' || d.moved || finaleT >= 0 || e.type === 'pointercancel') return;
  const p = pickCell(e.clientX, e.clientY); if (!p || p.here) return;
  if (!p.ok) { badMk.position.set(cx(p.c), .035, cz(p.r)); badMk.visible = true; badMk.userData.t = .6; sfx.no(); return; }
  const tx = cx(p.c), tz = cz(p.r), len = Math.hypot(tx - player.x, tz - player.z);
  player.move = { fx: player.x, fz: player.z, tx, tz, len, t: 0, dur: Math.max(.45, len / 3.4 + .25), yaw: Math.atan2(-(tx - player.x), -(tz - player.z)) };
  targetMk.position.set(tx, .035, tz); targetMk.visible = true; hoverMk.visible = false;
  if (hintShown) { $('hint').classList.remove('on'); }
}
canvas.addEventListener('pointerup', endDrag); canvas.addEventListener('pointercancel', endDrag);
canvas.addEventListener('contextmenu', e => e.preventDefault());

function collect(g) {
  g.state = 'collecting'; g.t = 0; g.from = g.group.position.clone();
  g.burst.position.copy(g.group.position); g.burst.visible = true; sfx.gem();
}
function hudGot() {
  document.querySelectorAll('#hud svg')[collected].classList.add('got'); collected++;
  $('count').textContent = collected + ' / 3';
}

/* ───────────────────────── Boucle ───────────────────────── */
const fwd = new V3(), tmp = new V3();
function updateGame(dt) {
  const t = TIME.value, p = player;
  if (p.move) {
    const m = p.move; m.t = Math.min(1, m.t + dt / m.dur); const e = smooth(m.t);
    p.x = m.fx + (m.tx - m.fx) * e; p.z = m.fz + (m.tz - m.fz) * e;
    if (!drag || !drag.moved) {
      const dy = ((m.yaw - p.yaw + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
      p.yaw += dy * Math.min(1, dt * 5); p.pitch += (-.08 - p.pitch) * Math.min(1, dt * 2.5);
    }
    const ph = e * m.len * 1.7; p.bob = Math.sin(ph * Math.PI) * .045 * Math.sin(m.t * Math.PI);
    if (Math.floor(ph) !== p.stepPhase) { p.stepPhase = Math.floor(ph); sfx.step(); }
    if (m.t >= 1) { p.move = null; p.bob = 0; targetMk.visible = false; }
  }
  if (finaleT >= 0) p.yaw += dt * .12;
  camera.position.set(p.x, EYE + p.bob, p.z); camera.rotation.set(p.pitch, p.yaw, 0);
  lantern.position.copy(camera.position);
  camera.getWorldDirection(fwd);

  for (const tc of torches) tc.light.intensity = tc.base * (.84 + .1 * Math.sin(t * 11 + tc.seed) + .06 * Math.sin(t * 23.7 + tc.seed * 3));
  if (badMk.visible) { badMk.userData.t -= dt; badMk.material.uniforms.uA.value = clamp(badMk.userData.t * 3, 0, 1); if (badMk.userData.t <= 0) badMk.visible = false; }
  hoverMk.material.uniforms.uA.value = .55; targetMk.material.uniforms.uA.value = 1;

  for (const g of gems) {
    if (g.state === 'gone') continue;
    g.halo.quaternion.copy(camera.quaternion);
    if (g.state === 'idle') {
      g.group.position.set(g.home.x, g.home.y + Math.sin(t * 1.6 + g.i * 2.1) * .12, g.home.z);
      g.group.scale.setScalar(1); g.mesh.rotation.y = t * .9 + g.i; g.mesh.rotation.z = Math.sin(t * .7 + g.i) * .12;
      g.light.intensity = 3.2 + Math.sin(t * 3 + g.i) * .6;
      if (Math.hypot(g.home.x - p.x, g.home.z - p.z) < .85) collect(g);
    } else {
      g.t = Math.min(1, g.t + dt / 1.25); const k = g.t;
      tmp.copy(camera.position).addScaledVector(fwd, 1.15).y -= .1;
      g.group.position.lerpVectors(g.from, tmp, smooth(clamp(k / .8, 0, 1))); g.group.position.y += Math.sin(clamp(k / .8, 0, 1) * Math.PI) * .25;
      g.group.scale.setScalar((1 - .35 * smooth(Math.min(1, k / .8))) * (1 - smooth(clamp((k - .78) / .22, 0, 1))));
      g.mesh.rotation.y += dt * (2 + k * 26);
      const flash = Math.sin(k * Math.PI);
      g.light.intensity = 3.2 + flash * 12; g.mat.uniforms.uGain.value = 1 + flash * .35; g.hmat.uniforms.uGain.value = 1 + flash * .5;
      g.ring.material.uniforms.uGain.value = 1 - k; g.burst.material.uniforms.uT.value = k;
      if (k > .78 && !g.counted) { g.counted = true; hudGot(); }
      if (k >= 1) {
        g.state = 'gone'; g.counted = false; g.group.visible = g.ring.visible = g.burst.visible = false;
        if (collected === 3 && gems.every(o => o.state === 'gone')) startFinale();
      }
    }
  }

  if (finaleT >= 0) {
    finaleT += dt;
    veil.material.opacity = Math.min(.82, finaleT * .7); fountain.material.uniforms.uT.value = clamp(finaleT - 1, 0, 1);
    fGems.forEach((g, i) => {
      const k = clamp((finaleT - .7 - i * .4) / .8, 0, 1);
      if (k > 0 && !g.popped) { g.popped = true; sfx.pop(i); }
      const x = (i - 1) * fLayout.sp, arc = i === 1 ? .22 : 0;
      g.group.position.set(x, fLayout.y + arc * fLayout.s + Math.sin(t * 1.5 + i * 1.3) * .07 + (1 - smooth(k)) * -1.2, 0);
      g.group.scale.setScalar(k > 0 ? outBack(k) * fLayout.s * (i === 1 ? 1.15 : 1) : 0);
      g.mesh.rotation.y = t * 1.3 + i * 2; g.mesh.rotation.z = Math.sin(t + i) * .15;
      g.hmat.uniforms.uGain.value = 1 + .3 * Math.sin(t * 2.5 + i);
    });
  }
}
function startFinale() {
  finaleT = 0; finalePass.enabled = true; fGems.forEach(g => g.popped = false);
  $('bravo').classList.add('on'); $('hint').classList.remove('on'); hoverMk.visible = false; canvas.style.cursor = 'default';
  setTimeout(sfx.win, 1500);
}
function updateMenu(dt) {
  const t = TIME.value, hh = Math.tan(25 * Math.PI / 180) * 6, hw = hh * menuCam.aspect;
  const gx = pointer.active ? pointer.x * hw : Math.sin(t * .4) * hw * .5, gy = pointer.active ? pointer.y * hh : Math.cos(t * .31) * hh * .4;
  menuGlow.position.x += (gx - menuGlow.position.x) * Math.min(1, dt * 4); menuGlow.position.y += (gy - menuGlow.position.y) * Math.min(1, dt * 4);
  menuCam.position.x = Math.sin(t * .18) * .22 + (pointer.active ? pointer.x * .12 : 0); menuCam.position.y = Math.cos(t * .14) * .12; menuCam.lookAt(0, 0, 0);
  for (const tc of menuTorches) tc.light.intensity = tc.base * (.84 + .1 * Math.sin(t * 11 + tc.seed) + .06 * Math.sin(t * 23.7 + tc.seed * 3));
}

const clock = new THREE.Clock(); let frames = 0;
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), .05); TIME.value += dt;
  if (mode === 'menu') updateMenu(dt); else updateGame(dt);
  if (frames < 3) renderer.shadowMap.needsUpdate = true;
  composer.render(); frames++;
  if (frames === 2) $('fade').classList.remove('on');
});

/* ───────────────────────── Transitions ───────────────────────── */
const wait = ms => new Promise(r => setTimeout(r, ms));
async function fadeThrough(fn) { $('fade').classList.add('on'); await wait(850); fn(); frames = 0; await wait(250); }
$('play').addEventListener('click', async () => {
  if (mode !== 'menu') return; $('play').disabled = true;
  try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {}
  $('menu').style.opacity = 0;
  await fadeThrough(() => {
    mode = 'game'; $('menu').style.display = 'none'; resetGame();
    mainPass.scene = scene; mainPass.camera = camera; $('hud').classList.add('on'); canvas.style.cursor = 'grab';
  });
  if (!COARSE) $('hint').textContent = 'Cliquez sur une dalle pour avancer · Glissez pour regarder autour';
  $('hint').classList.add('on'); setTimeout(() => { hintShown = true; }, 1500); setTimeout(() => $('hint').classList.remove('on'), 9000);
});
$('replay').addEventListener('click', async () => { $('bravo').classList.remove('on'); await fadeThrough(resetGame); canvas.style.cursor = 'grab'; });

// accès debug pour les tests
window.__game = { player, gems, pickCell, get mode() { return mode; }, camera, cx, cz };
