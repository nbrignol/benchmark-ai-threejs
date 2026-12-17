// Modèles low poly procéduraux : pierres, torches, autel, squelette, piliers, tonneaux...
import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import {
  createStoneTextures, createWoodTexture, createGlowTexture,
  createBannerTexture, createRoseWindowTexture,
} from './textures.js';

// Générateur pseudo-aléatoire déterministe (le donjon est identique à chaque partie)
export function makeRng(seed = 1234) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- Matériaux partagés ----------
let shared = null;
export function getShared() {
  if (shared) return shared;
  const stone = createStoneTextures(256, 3);
  const wood = createWoodTexture();
  const glow = createGlowTexture();
  shared = {
    glowTex: glow,
    stoneMat: new THREE.MeshStandardMaterial({
      map: stone.map, normalMap: stone.normalMap, normalScale: new THREE.Vector2(0.9, 0.9),
      roughness: 0.92, metalness: 0, flatShading: true,
    }),
    floorMat: new THREE.MeshStandardMaterial({
      map: stone.map, normalMap: stone.normalMap, normalScale: new THREE.Vector2(0.7, 0.7),
      roughness: 0.85, metalness: 0, flatShading: true,
    }),
    mortarMat: new THREE.MeshStandardMaterial({ color: 0x15110f, roughness: 1 }),
    woodMat: new THREE.MeshStandardMaterial({ map: wood, color: 0x9a6a42, roughness: 0.85, flatShading: true }),
    darkWoodMat: new THREE.MeshStandardMaterial({ map: wood, color: 0x4a3324, roughness: 0.9, flatShading: true }),
    ironMat: new THREE.MeshStandardMaterial({ color: 0x3a3a44, metalness: 0.75, roughness: 0.45, flatShading: true }),
    boneMat: new THREE.MeshStandardMaterial({ color: 0xe6dcc2, roughness: 0.75, flatShading: true }),
    clothRedMat: new THREE.MeshStandardMaterial({ color: 0x6e1322, roughness: 1, flatShading: true, side: THREE.DoubleSide }),
    goldMat: new THREE.MeshStandardMaterial({ color: 0xe0a948, metalness: 0.85, roughness: 0.32, flatShading: true }),
    candleMat: new THREE.MeshStandardMaterial({ color: 0xf4e7c9, roughness: 0.6, emissive: 0x3a2008, emissiveIntensity: 0.6 }),
    holeMat: new THREE.MeshBasicMaterial({ color: 0x060404 }),
    charMat: new THREE.MeshStandardMaterial({ color: 0x24160e, roughness: 1, flatShading: true }),
    stoneGeos: null,
  };
  const rng = makeRng(99);
  shared.stoneGeos = [0, 1, 2, 3].map(() => makeStoneGeometry(rng));
  return shared;
}

// Cube chanfreiné irrégulier (enveloppe convexe de 24 points) : rendu "pierre taillée" low poly.
export function makeStoneGeometry(rng, chamfer = 0.13, jitter = 0.045) {
  const pts = [];
  const a = 0.5, b = 0.5 - chamfer;
  const j = () => (rng() - 0.5) * 2 * jitter;
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    pts.push(new THREE.Vector3(sx * a + j(), sy * b + j(), sz * b + j()));
    pts.push(new THREE.Vector3(sx * b + j(), sy * a + j(), sz * b + j()));
    pts.push(new THREE.Vector3(sx * b + j(), sy * b + j(), sz * a + j()));
  }
  const geo = new ConvexGeometry(pts);
  addBoxUV(geo, rng());
  return geo;
}

function addBoxUV(geo, offset = 0) {
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const ax = Math.abs(nor.getX(i)), ay = Math.abs(nor.getY(i)), az = Math.abs(nor.getZ(i));
    let u, v;
    if (ax >= ay && ax >= az) { u = pos.getZ(i); v = pos.getY(i); }
    else if (ay >= az) { u = pos.getX(i); v = pos.getZ(i); }
    else { u = pos.getX(i); v = pos.getY(i); }
    uv[i * 2] = u * 0.5 + 0.5 + offset;
    uv[i * 2 + 1] = v * 0.5 + 0.5 + offset * 0.7;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

// Couleurs de pierre : gris bleutés froids (contraste avec la lumière chaude des torches)
export function stoneColor(rng, target = new THREE.Color(), base = 'wall') {
  const r = rng();
  if (base === 'floor') {
    target.setHSL(0.07 + rng() * 0.05, 0.08 + rng() * 0.08, 0.26 + rng() * 0.12);
  } else if (r < 0.07) {
    target.setHSL(0.28 + rng() * 0.08, 0.16, 0.28 + rng() * 0.06); // mousse
  } else if (r < 0.2) {
    target.setHSL(0.07 + rng() * 0.04, 0.16, 0.34 + rng() * 0.08); // ocre
  } else {
    target.setHSL(0.66 + rng() * 0.08, 0.07 + rng() * 0.08, 0.32 + rng() * 0.14);
  }
  return target;
}

function mesh(geo, mat, { cast = true, receive = true } = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = cast;
  m.receiveShadow = receive;
  return m;
}

// ---------- Flamme (shader) ----------
const flameGeo = (() => {
  const pts = [[0, 0], [0.08, 0.05], [0.1, 0.13], [0.075, 0.24], [0.035, 0.34], [0, 0.44]]
    .map(([x, y]) => new THREE.Vector2(Math.max(x, 0.0001), y));
  return new THREE.LatheGeometry(pts, 7);
})();

export function createFlameMaterial(edge = 0xff5a1a, core = 0xffd27a, intensity = 2.6) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSeed: { value: Math.random() * 100 },
      uEdge: { value: new THREE.Color(edge) },
      uCore: { value: new THREE.Color(core) },
      uIntensity: { value: intensity },
    },
    vertexShader: /* glsl */`
      uniform float uTime; uniform float uSeed;
      varying float vH; varying vec3 vN; varying vec3 vV;
      void main() {
        vec3 p = position;
        float h = clamp(p.y / 0.44, 0.0, 1.0);
        vH = h;
        p.x += (sin(uTime * 9.0 + uSeed + p.y * 14.0) * 0.03 + sin(uTime * 15.0 + uSeed * 2.0) * 0.015) * h;
        p.z += cos(uTime * 7.0 + uSeed + p.y * 11.0) * 0.025 * h;
        p.y *= 1.0 + 0.14 * sin(uTime * 11.0 + uSeed) + 0.06 * sin(uTime * 23.0 + uSeed * 3.0);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uEdge; uniform vec3 uCore; uniform float uIntensity;
      varying float vH; varying vec3 vN; varying vec3 vV;
      void main() {
        float f = abs(dot(normalize(vN), normalize(vV)));
        float core = clamp(f * f * (1.15 - vH), 0.0, 1.0);
        vec3 col = mix(uEdge, uCore, core);
        float a = smoothstep(0.05, 0.7, f) * (1.0 - smoothstep(0.55, 1.0, vH) * 0.8);
        gl_FragColor = vec4(col * uIntensity * a, a);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

export function createFlame(scale = 1, withGlow = true) {
  const g = new THREE.Group();
  const outer = new THREE.Mesh(flameGeo, createFlameMaterial(0xff4a12, 0xffa040, 2.4));
  const inner = new THREE.Mesh(flameGeo, createFlameMaterial(0xffa040, 0xfff4c8, 3.2));
  inner.scale.setScalar(0.6);
  inner.position.y = 0.01;
  g.add(outer, inner);
  const mats = [outer.material, inner.material];
  let glow = null;
  if (withGlow) {
    glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: getShared().glowTex, color: 0xff7a30, transparent: true, opacity: 0.55,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    glow.scale.setScalar(1.3);
    glow.position.y = 0.16;
    g.add(glow);
  }
  g.scale.setScalar(scale);
  g.userData.update = (t) => {
    for (const m of mats) m.uniforms.uTime.value = t;
    if (glow) {
      const s = 1.2 + Math.sin(t * 13 + mats[0].uniforms.uSeed.value) * 0.08 + Math.sin(t * 7.3) * 0.05;
      glow.scale.setScalar(s);
    }
  };
  return g;
}

// ---------- Torche murale ----------
// Repère local : le mur est en z = 0, la torche sort vers +z.
export function createTorch({ lightIntensity = 14, distance = 9 } = {}) {
  const S = getShared();
  const g = new THREE.Group();
  const plate = mesh(new THREE.BoxGeometry(0.2, 0.36, 0.05), S.ironMat, { cast: false });
  plate.position.set(0, 0, 0.025);
  const arm = mesh(new THREE.BoxGeometry(0.05, 0.05, 0.32), S.ironMat, { cast: false });
  arm.position.set(0, -0.08, 0.17);
  const cup = mesh(new THREE.CylinderGeometry(0.085, 0.055, 0.12, 7), S.ironMat, { cast: false });
  cup.position.set(0, -0.06, 0.33);
  g.add(plate, arm, cup);

  const pivot = new THREE.Group();
  pivot.position.set(0, -0.1, 0.33);
  pivot.rotation.x = 0.28;
  const stick = mesh(new THREE.CylinderGeometry(0.05, 0.032, 0.6, 6), S.woodMat, { cast: false });
  stick.position.y = 0.22;
  const head = mesh(new THREE.CylinderGeometry(0.08, 0.06, 0.16, 7), S.charMat, { cast: false });
  head.position.y = 0.54;
  const flame = createFlame(1.05);
  flame.position.y = 0.6;
  flame.rotation.x = -0.28;
  pivot.add(stick, head, flame);
  g.add(pivot);

  // Position monde de la flamme (repère local de la torche)
  const flameLocal = new THREE.Vector3(0, 0.6, 0).applyEuler(pivot.rotation).add(pivot.position);
  const light = new THREE.PointLight(0xff9448, lightIntensity, distance, 2);
  light.position.copy(flameLocal).add(new THREE.Vector3(0, 0.12, 0.12));
  g.add(light);

  const seed = Math.random() * 100;
  g.userData = {
    light,
    flameLocal,
    baseIntensity: lightIntensity,
    update(t) {
      flame.userData.update(t);
      const f = 0.86 + Math.sin(t * 10.3 + seed) * 0.06 + Math.sin(t * 23.1 + seed * 2.1) * 0.045 + Math.sin(t * 4.7 + seed * 0.7) * 0.05;
      light.intensity = this.baseIntensity * f;
    },
  };
  return g;
}

// ---------- Bougie ----------
export function createCandle(h = 0.22, r = 0.04) {
  const S = getShared();
  const g = new THREE.Group();
  const body = mesh(new THREE.CylinderGeometry(r, r * 1.08, h, 7), S.candleMat);
  body.position.y = h / 2;
  const flame = createFlame(0.32, true);
  flame.position.y = h + 0.005;
  flame.children[2] && (flame.children[2].material.opacity = 0.4);
  g.add(body, flame);
  g.userData.update = (t) => flame.userData.update(t);
  return g;
}

// ---------- Autel ----------
// Repère local : mur en z = -1 (bord de la case), face avant vers +z.
export function createAltar(rng) {
  const S = getShared();
  const g = new THREE.Group();
  const geos = S.stoneGeos;
  const step = mesh(geos[0], S.stoneMat);
  step.scale.set(1.9, 0.18, 1.35);
  step.position.set(0, 0.09, -0.3);
  const step2 = mesh(geos[1], S.stoneMat);
  step2.scale.set(1.6, 0.16, 1.1);
  step2.position.set(0, 0.25, -0.35);
  const body = mesh(geos[2], S.stoneMat);
  body.scale.set(1.3, 0.75, 0.75);
  body.position.set(0, 0.7, -0.4);
  const top = mesh(geos[3], S.stoneMat);
  top.scale.set(1.55, 0.14, 0.95);
  top.position.set(0, 1.12, -0.4);
  for (const m of [step, step2, body, top]) m.material = S.stoneMat;
  const tint = (m, c) => { m.material = S.stoneMat.clone(); m.material.color.set(c); };
  tint(step, 0x8a8494); tint(step2, 0x9b93a6); tint(body, 0xa49cae); tint(top, 0xb9b1c2);
  g.add(step, step2, body, top);

  // Nappe rouge avec liseré doré
  const runner = mesh(new THREE.BoxGeometry(0.52, 0.02, 0.98), S.clothRedMat);
  runner.position.set(0, 1.2, -0.4);
  const hang = mesh(new THREE.BoxGeometry(0.52, 0.62, 0.02), S.clothRedMat);
  hang.position.set(0, 0.9, 0.085);
  const trim = mesh(new THREE.BoxGeometry(0.54, 0.04, 0.03), S.goldMat);
  trim.position.set(0, 0.6, 0.09);
  const emblem = mesh(new THREE.OctahedronGeometry(0.07, 0), S.goldMat);
  emblem.scale.set(1, 1.4, 0.3);
  emblem.position.set(0, 0.92, 0.1);
  g.add(runner, hang, trim, emblem);

  // Bougies
  const candles = [];
  const spots = [[-0.6, 0.26], [-0.48, 0.18], [0.52, 0.22], [0.62, 0.3], [-0.62, 0.12]];
  spots.forEach(([x, h], i) => {
    const c = createCandle(h, 0.035 + (i % 2) * 0.01);
    c.position.set(x, 1.19, -0.4 + (i % 2 ? 0.18 : -0.12));
    g.add(c);
    candles.push(c);
  });
  // Calice
  const cup = new THREE.Group();
  const bowl = mesh(new THREE.CylinderGeometry(0.07, 0.03, 0.08, 7), S.goldMat);
  bowl.position.y = 0.17;
  const stem = mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.1, 5), S.goldMat);
  stem.position.y = 0.08;
  const foot = mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.03, 7), S.goldMat);
  foot.position.y = 0.015;
  cup.add(bowl, stem, foot);
  cup.position.set(0.22, 1.19, -0.5);
  g.add(cup);

  g.userData.update = (t) => candles.forEach((c) => c.userData.update(t));
  return g;
}

// ---------- Rosace (vitrail lumineux) ----------
export function createRoseWindow() {
  const S = getShared();
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ map: createRoseWindowTexture(), toneMapped: true });
  mat.color.setScalar(1.5);
  const glass = new THREE.Mesh(new THREE.CircleGeometry(0.72, 24), mat);
  const frame = mesh(new THREE.TorusGeometry(0.76, 0.09, 5, 24), S.stoneMat, { cast: false });
  frame.material = S.stoneMat.clone();
  frame.material.color.set(0x9a92a8);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: S.glowTex, color: 0x4a6cff, transparent: true, opacity: 0.35,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  glow.scale.setScalar(3.2);
  glow.position.z = 0.1;
  g.add(glass, frame, glow);
  return g;
}

// ---------- Squelette assis contre le mur ----------
// Repère local : mur en z = -1, le squelette regarde vers +z.
export function createSkeleton() {
  const S = getShared();
  const g = new THREE.Group();
  const v = (x, y, z) => new THREE.Vector3(x, y, z);
  const UP = new THREE.Vector3(0, 1, 0);
  const knobGeo = new THREE.IcosahedronGeometry(1, 0);

  function bone(a, b, r = 0.022) {
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    const shaft = mesh(new THREE.CylinderGeometry(r, r * 0.85, len, 5), S.boneMat);
    shaft.position.copy(a).addScaledVector(dir, 0.5);
    shaft.quaternion.setFromUnitVectors(UP, dir.normalize());
    g.add(shaft);
    for (const p of [a, b]) {
      const k = mesh(knobGeo, S.boneMat);
      k.scale.setScalar(r * 1.75);
      k.position.copy(p);
      g.add(k);
    }
  }

  // Bassin
  const pelvis = mesh(new THREE.IcosahedronGeometry(0.13, 0), S.boneMat);
  pelvis.scale.set(1.25, 0.6, 0.85);
  pelvis.position.set(0, 0.13, -0.62);
  g.add(pelvis);

  // Colonne vertébrale (penchée vers le mur)
  const spineA = v(0, 0.18, -0.66), spineB = v(0.02, 0.8, -0.86);
  for (let i = 0; i <= 9; i++) {
    const p = spineA.clone().lerp(spineB, i / 9);
    const vert = mesh(new THREE.BoxGeometry(0.06, 0.035, 0.05), S.boneMat);
    vert.position.copy(p);
    vert.rotation.x = -0.33;
    g.add(vert);
  }

  // Cage thoracique
  const chest = new THREE.Group();
  chest.position.set(0.01, 0.52, -0.74);
  chest.rotation.x = -0.33;
  for (let i = 0; i < 5; i++) {
    const r = 0.15 - Math.abs(i - 1.5) * 0.018;
    const rib = mesh(new THREE.TorusGeometry(r, 0.014, 4, 10, Math.PI * 1.5), S.boneMat);
    rib.rotation.set(Math.PI / 2 + 0.25, 0, -Math.PI * 0.25);
    rib.scale.set(1, 0.78, 1);
    rib.position.set(0, i * 0.055, 0.06);
    chest.add(rib);
  }
  const sternum = mesh(new THREE.BoxGeometry(0.035, 0.22, 0.02), S.boneMat);
  sternum.position.set(0, 0.11, 0.18);
  chest.add(sternum);
  g.add(chest);

  // Clavicules
  bone(v(-0.17, 0.78, -0.82), v(0.17, 0.78, -0.82), 0.015);

  // Crâne
  const head = new THREE.Group();
  head.position.set(0.04, 0.93, -0.8);
  head.rotation.set(0.45, -0.25, 0.32);
  const skull = mesh(new THREE.SphereGeometry(0.12, 8, 6), S.boneMat);
  skull.scale.set(0.92, 0.95, 1.08);
  const face = mesh(new THREE.BoxGeometry(0.15, 0.1, 0.08), S.boneMat);
  face.position.set(0, -0.06, 0.07);
  const jaw = mesh(new THREE.BoxGeometry(0.13, 0.035, 0.09), S.boneMat);
  jaw.position.set(0, -0.135, 0.075);
  jaw.rotation.x = 0.25;
  const eyeGeo = new THREE.IcosahedronGeometry(0.033, 0);
  const eyeL = new THREE.Mesh(eyeGeo, S.holeMat);
  eyeL.position.set(-0.042, -0.01, 0.105);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.042;
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.035, 3), S.holeMat);
  nose.position.set(0, -0.06, 0.116);
  nose.rotation.x = Math.PI;
  head.add(skull, face, jaw, eyeL, eyeR, nose);
  g.add(head);

  // Bras droit posé sur le genou, bras gauche pendant
  bone(v(0.17, 0.77, -0.82), v(0.23, 0.46, -0.62), 0.02);
  bone(v(0.23, 0.46, -0.62), v(0.17, 0.36, -0.32), 0.017);
  bone(v(-0.17, 0.77, -0.82), v(-0.27, 0.42, -0.74), 0.02);
  bone(v(-0.27, 0.42, -0.74), v(-0.33, 0.07, -0.58), 0.017);
  for (const [x, y, z, ry] of [[0.17, 0.35, -0.26, 0.2], [-0.35, 0.035, -0.52, -0.4]]) {
    const hand = mesh(new THREE.BoxGeometry(0.07, 0.02, 0.09), S.boneMat);
    hand.position.set(x, y, z);
    hand.rotation.y = ry;
    g.add(hand);
  }

  // Jambes : une repliée, une tendue
  bone(v(0.1, 0.13, -0.6), v(0.15, 0.36, -0.26), 0.026);
  bone(v(0.15, 0.36, -0.26), v(0.17, 0.06, 0.08), 0.022);
  bone(v(-0.1, 0.13, -0.6), v(-0.18, 0.08, -0.14), 0.026);
  bone(v(-0.18, 0.08, -0.14), v(-0.24, 0.06, 0.32), 0.022);
  for (const [x, z, ry] of [[0.18, 0.16, 0.1], [-0.25, 0.4, -0.15]]) {
    const foot = mesh(new THREE.BoxGeometry(0.08, 0.04, 0.16), S.boneMat);
    foot.position.set(x, 0.03, z);
    foot.rotation.y = ry;
    g.add(foot);
  }

  // Épée rouillée au sol
  const sword = new THREE.Group();
  const rust = new THREE.MeshStandardMaterial({ color: 0x6b6a70, metalness: 0.6, roughness: 0.55, flatShading: true });
  const blade = mesh(new THREE.BoxGeometry(0.07, 0.012, 0.85), rust);
  blade.position.z = 0.45;
  const tip = mesh(new THREE.ConeGeometry(0.05, 0.12, 4), rust);
  tip.rotation.set(Math.PI / 2, Math.PI / 4, 0);
  tip.scale.set(1, 1, 0.25);
  tip.position.z = 0.93;
  const guard = mesh(new THREE.BoxGeometry(0.28, 0.03, 0.04), S.ironMat);
  const grip = mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.16, 5), S.darkWoodMat);
  grip.rotation.x = Math.PI / 2;
  grip.position.z = -0.1;
  const pommel = mesh(new THREE.IcosahedronGeometry(0.035, 0), S.goldMat);
  pommel.position.z = -0.19;
  sword.add(blade, tip, guard, grip, pommel);
  sword.position.set(0.5, 0.025, -0.35);
  sword.rotation.y = 0.5;
  g.add(sword);

  // Os épars
  bone(v(-0.6, 0.03, 0.2), v(-0.35, 0.03, 0.45), 0.02);
  const skull2 = mesh(new THREE.SphereGeometry(0.08, 7, 5), S.boneMat);
  skull2.position.set(-0.62, 0.07, 0.5);
  skull2.rotation.set(0.3, 1, 0.6);
  g.add(skull2);
  return g;
}

// ---------- Pilier ----------
export function createPillar(height, rng) {
  const S = getShared();
  const g = new THREE.Group();
  const mat = S.stoneMat.clone();
  mat.color.set(0x8c8598);
  const base = mesh(S.stoneGeos[0], mat);
  base.scale.set(1.15, 0.35, 1.15);
  base.position.y = 0.17;
  const base2 = mesh(S.stoneGeos[1], mat);
  base2.scale.set(0.95, 0.2, 0.95);
  base2.position.y = 0.42;
  const shaft = mesh(new THREE.CylinderGeometry(0.34, 0.38, height - 1.0, 8, 4), mat);
  shaft.position.y = 0.5 + (height - 1.0) / 2;
  // irrégularités low poly
  const p = shaft.geometry.attributes.position;
  const phase = rng() * 6;
  for (let i = 0; i < p.count; i++) {
    // fonction de la position uniquement : pas de fissure sur les sommets dupliqués
    const k = 1 + 0.035 * Math.sin(Math.atan2(p.getZ(i), p.getX(i)) * 3 + p.getY(i) * 4 + phase);
    p.setX(i, p.getX(i) * k);
    p.setZ(i, p.getZ(i) * k);
  }
  shaft.geometry.computeVertexNormals();
  const cap = mesh(S.stoneGeos[2], mat);
  cap.scale.set(1.0, 0.3, 1.0);
  cap.position.y = height - 0.45;
  const cap2 = mesh(S.stoneGeos[3], mat);
  cap2.scale.set(1.2, 0.28, 1.2);
  cap2.position.y = height - 0.16;
  g.add(base, base2, shaft, cap, cap2);
  return g;
}

// ---------- Tonneau ----------
const barrelGeo = (() => {
  const pts = [[0.0001, 0], [0.3, 0], [0.35, 0.2], [0.37, 0.42], [0.35, 0.64], [0.3, 0.84], [0.0001, 0.84]]
    .map(([x, y]) => new THREE.Vector2(x, y));
  return new THREE.LatheGeometry(pts, 12);
})();
export function createBarrel() {
  const S = getShared();
  const g = new THREE.Group();
  g.add(mesh(barrelGeo, S.woodMat));
  for (const [y, r] of [[0.16, 0.345], [0.68, 0.34]]) {
    const band = mesh(new THREE.TorusGeometry(r, 0.02, 4, 12), S.ironMat);
    band.rotation.x = Math.PI / 2;
    band.position.y = y;
    g.add(band);
  }
  return g;
}

// ---------- Caisse ----------
export function createCrate(size = 0.8) {
  const S = getShared();
  const g = new THREE.Group();
  const box = mesh(new THREE.BoxGeometry(size, size, size), S.woodMat);
  box.position.y = size / 2;
  g.add(box);
  const t = 0.07;
  const e = size / 2;
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const post = mesh(new THREE.BoxGeometry(t, size + 0.01, t), S.darkWoodMat);
    post.position.set(x * (e - t / 2 + 0.01), size / 2, z * (e - t / 2 + 0.01));
    g.add(post);
  }
  for (const y of [0.04, size - 0.04]) {
    for (const [sx, sz] of [[1, 0], [0, 1]]) {
      for (const s of [-1, 1]) {
        const bar = mesh(new THREE.BoxGeometry(sx ? size + 0.02 : t, t, sz ? size + 0.02 : t), S.darkWoodMat);
        bar.position.set(sz ? s * (e + 0.005) : 0, y, sx ? s * (e + 0.005) : 0);
        g.add(bar);
      }
    }
  }
  return g;
}

// ---------- Sarcophage ----------
export function createSarcophagus() {
  const S = getShared();
  const g = new THREE.Group();
  const mat = S.stoneMat.clone();
  mat.color.set(0x847d90);
  const body = mesh(S.stoneGeos[1], mat);
  body.scale.set(0.95, 0.7, 1.8);
  body.position.y = 0.35;
  const lid = mesh(S.stoneGeos[2], mat);
  lid.scale.set(1.05, 0.2, 1.9);
  lid.position.set(0.12, 0.78, 0.1);
  lid.rotation.y = 0.12;
  const cross = mesh(new THREE.BoxGeometry(0.1, 0.04, 0.8), S.goldMat);
  cross.position.set(0.12, 0.9, 0.1);
  cross.rotation.y = 0.12;
  const crossB = mesh(new THREE.BoxGeometry(0.42, 0.04, 0.1), S.goldMat);
  crossB.position.set(0.15, 0.9, -0.12);
  crossB.rotation.y = 0.12;
  g.add(body, lid, cross, crossB);
  return g;
}

// ---------- Bannière murale ----------
// Repère local : mur en z = -1
export function createBanner() {
  const S = getShared();
  const g = new THREE.Group();
  const geo = new THREE.PlaneGeometry(0.85, 1.7, 1, 8);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getY(i) * 3.2) * 0.03);
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({
    map: createBannerTexture(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 1, flatShading: true,
  });
  const cloth = mesh(geo, mat);
  cloth.position.set(0, 2.05, -0.74);
  const rod = mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.05, 6), S.ironMat);
  rod.rotation.z = Math.PI / 2;
  rod.position.set(0, 2.92, -0.74);
  const k1 = mesh(new THREE.IcosahedronGeometry(0.045, 0), S.goldMat);
  k1.position.set(-0.54, 2.92, -0.74);
  const k2 = k1.clone();
  k2.position.x = 0.54;
  g.add(cloth, rod, k1, k2);
  return g;
}

// ---------- Chaîne ----------
const linkGeo = new THREE.TorusGeometry(0.035, 0.011, 4, 8);
export function createChain(from, to) {
  const S = getShared();
  const g = new THREE.Group();
  const dir = new THREE.Vector3().subVectors(to, from);
  const len = dir.length();
  dir.normalize();
  const n = Math.max(2, Math.floor(len / 0.06));
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  for (let i = 0; i < n; i++) {
    const l = new THREE.Mesh(linkGeo, S.ironMat);
    l.castShadow = true;
    l.position.copy(from).addScaledVector(dir, (i + 0.5) * (len / n));
    l.quaternion.copy(q);
    l.rotateY((i % 2) * Math.PI / 2);
    l.scale.set(1, 1.4, 1);
    g.add(l);
  }
  return g;
}

// ---------- Lustre ----------
export function createChandelier(ceilingY) {
  const S = getShared();
  const g = new THREE.Group();
  const y = 2.75;
  const ring = mesh(new THREE.TorusGeometry(0.6, 0.035, 4, 18), S.ironMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = y;
  g.add(ring);
  const candles = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const c = createCandle(0.14 + (i % 3) * 0.03, 0.03);
    c.position.set(Math.cos(a) * 0.6, y + 0.02, Math.sin(a) * 0.6);
    g.add(c);
    candles.push(c);
  }
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5;
    g.add(createChain(new THREE.Vector3(Math.cos(a) * 0.58, y, Math.sin(a) * 0.58), new THREE.Vector3(0, y + 0.5, 0)));
  }
  g.add(createChain(new THREE.Vector3(0, y + 0.5, 0), new THREE.Vector3(0, ceilingY, 0)));
  const light = new THREE.PointLight(0xffb066, 7, 9, 2);
  light.position.y = y + 0.1;
  g.add(light);
  g.userData.update = (t) => {
    candles.forEach((c) => c.userData.update(t));
    light.intensity = 7 * (0.92 + Math.sin(t * 8.3) * 0.04 + Math.sin(t * 13.7) * 0.04);
  };
  return g;
}
