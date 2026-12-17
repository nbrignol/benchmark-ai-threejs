// Low-poly props built from Three.js primitives.
import * as THREE from 'three';
import { glowTexture, rng } from './textures.js';

const flat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.85, ...extra });

const M = {
  iron: flat('#2c2a30', { metalness: 0.6, roughness: 0.5 }),
  wood: flat('#5a3820'),
  bone: flat('#d9cfb4', { roughness: 0.7 }),
  boneDark: new THREE.MeshBasicMaterial({ color: '#0b0806' }),
  stone: flat('#6b6878'),
  stoneDark: flat('#4b4856'),
  cloth: flat('#8c1d2a', { roughness: 0.95 }),
  gold: flat('#d7a640', { metalness: 0.7, roughness: 0.35 }),
  wax: flat('#efe3c4', { roughness: 0.6 }),
};

const glowTex = glowTexture('rgba(255,200,120,1)', 'rgba(255,140,40,0.35)');

function shadowAll(obj, cast = true, receive = true) {
  obj.traverse((o) => { if (o.isMesh) { o.castShadow = cast; o.receiveShadow = receive; } });
  return obj;
}

// ---------- flame (layered low-poly cones, animated) ----------
const flameOuter = new THREE.MeshBasicMaterial({ color: '#ff7a1a', transparent: true, opacity: 0.9 });
const flameInner = new THREE.MeshBasicMaterial({ color: '#ffe38a' });
flameOuter.color.multiplyScalar(2.2); // push above 1 so bloom catches it
flameInner.color.multiplyScalar(2.5);

export function makeFlame(scale = 1) {
  const g = new THREE.Group();
  const outer = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.38, 6), flameOuter);
  outer.position.y = 0.19;
  const inner = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.22, 5), flameInner);
  inner.position.y = 0.12;
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#ffae5a', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.85 }));
  halo.scale.setScalar(1.3);
  halo.position.y = 0.18;
  g.add(outer, inner, halo);
  g.scale.setScalar(scale);
  g.userData.seed = Math.random() * 100;
  g.userData.update = (t) => {
    const s = g.userData.seed;
    outer.scale.set(1 + Math.sin(t * 13 + s) * 0.08, 1 + Math.sin(t * 17 + s) * 0.18, 1 + Math.cos(t * 11 + s) * 0.08);
    outer.rotation.y = t * 2 + s;
    outer.rotation.z = Math.sin(t * 7 + s) * 0.08;
    inner.scale.y = 1 + Math.sin(t * 21 + s) * 0.2;
    inner.rotation.y = -t * 3;
    halo.material.opacity = 0.7 + Math.sin(t * 15 + s) * 0.12;
  };
  return g;
}

// ---------- wall torch ----------
export function makeTorch() {
  const g = new THREE.Group();
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.4, 0.05), M.iron);
  plate.position.set(0, 0, 0.025);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.3), M.iron);
  arm.position.set(0, -0.05, 0.17);
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.06, 0.12, 6), M.iron);
  cup.position.set(0, 0.06, 0.3);
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.035, 0.5, 6), M.wood);
  stick.position.set(0, 0.12, 0.3);
  stick.rotation.x = 0.25;
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.055, 0.12, 6), flat('#2a1a10'));
  head.position.set(0, 0.36, 0.36);
  head.rotation.x = 0.25;
  const flame = makeFlame(1.1);
  flame.position.set(0, 0.41, 0.375);
  g.add(plate, arm, cup, stick, head, flame);
  shadowAll(g, false, true);
  flame.traverse((o) => { o.castShadow = false; });
  g.userData.flame = flame;
  g.userData.flamePos = flame.position;
  return g;
}

// ---------- altar ----------
export function makeAltar() {
  const g = new THREE.Group();
  const step = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.18, 1.3), M.stoneDark);
  step.position.y = 0.09;
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.75, 0.8), M.stone);
  base.position.y = 0.18 + 0.375;
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.14, 0.95), M.stoneDark);
  top.position.y = 0.93 + 0.07;
  const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.02, 0.97), M.cloth);
  cloth.position.y = 1.08;
  const flap1 = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.02), M.cloth);
  flap1.position.set(0, 0.84, 0.49);
  const flap2 = flap1.clone(); flap2.position.z = -0.49;
  const trim = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 0.03), M.gold);
  trim.position.set(0, 0.6, 0.5);
  // carved rune: small gold diamond
  const rune = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), M.gold);
  rune.position.set(0, 0.55, 0.41);
  rune.scale.set(1, 1.4, 0.3);
  g.add(step, base, top, cloth, flap1, flap2, trim, rune);
  // gold bowl holding the gem
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.1, 0.1, 8), M.gold);
  bowl.position.y = 1.12;
  g.add(bowl);
  // candles
  const flames = [];
  const cand = [[-0.55, 0.3, 0.25], [-0.5, -0.3, 0.18], [0.55, 0.32, 0.2], [0.52, -0.28, 0.3]];
  for (const [x, z, h] of cand) {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, h, 6), M.wax);
    c.position.set(x, 1.07 + h / 2, z);
    g.add(c);
    const f = makeFlame(0.35);
    f.position.set(x, 1.07 + h, z);
    g.add(f);
    flames.push(f);
  }
  shadowAll(g);
  flames.forEach((f) => f.traverse((o) => { o.castShadow = false; o.receiveShadow = false; }));
  g.userData.flames = flames;
  return g;
}

// ---------- skeleton lying on the floor ----------
function bone(len, r = 0.03) {
  const g = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 5), M.bone);
  shaft.rotation.z = Math.PI / 2;
  const k1 = new THREE.Mesh(new THREE.IcosahedronGeometry(r * 1.8, 0), M.bone);
  k1.position.x = -len / 2;
  const k2 = k1.clone(); k2.position.x = len / 2;
  g.add(shaft, k1, k2);
  return g;
}

export function makeSkeleton(seed = 1) {
  const rand = rng(seed);
  const g = new THREE.Group();
  // skull
  const skull = new THREE.Group();
  const cranium = new THREE.Mesh(new THREE.IcosahedronGeometry(0.16, 1), M.bone);
  cranium.scale.set(1, 0.95, 1.1);
  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.12), M.bone);
  jaw.position.set(0, -0.12, 0.06);
  const eye1 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.04, 0), M.boneDark);
  eye1.position.set(-0.055, 0.0, 0.14);
  const eye2 = eye1.clone(); eye2.position.x = 0.055;
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.04, 3), M.boneDark);
  nose.position.set(0, -0.055, 0.16); nose.rotation.x = Math.PI;
  skull.add(cranium, jaw, eye1, eye2, nose);
  skull.position.set(0, 0.15, -0.72);
  skull.rotation.set(-1.2, 0.5, 0.2);
  g.add(skull);
  // spine
  for (let i = 0; i < 7; i++) {
    const v = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.05, 0.06), M.bone);
    v.position.set(Math.sin(i * 0.6) * 0.02, 0.05, -0.5 + i * 0.08);
    v.rotation.y = rand() * 0.4;
    g.add(v);
  }
  // ribs
  for (let i = 0; i < 4; i++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.15 - i * 0.012, 0.016, 4, 8, Math.PI), M.bone);
    rib.position.set(0, 0.06, -0.45 + i * 0.07);
    rib.rotation.set(Math.PI / 2 + 0.2, 0, 0);
    rib.scale.set(1, 1, 0.6);
    g.add(rib);
  }
  // pelvis
  const pelvis = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.035, 4, 7), M.bone);
  pelvis.rotation.x = Math.PI / 2; pelvis.position.set(0, 0.05, 0.08);
  g.add(pelvis);
  // arms
  const a1 = bone(0.32); a1.position.set(-0.22, 0.04, -0.38); a1.rotation.y = 1.2; g.add(a1);
  const a2 = bone(0.28, 0.025); a2.position.set(-0.32, 0.04, -0.12); a2.rotation.y = 2.0; g.add(a2);
  const a3 = bone(0.32); a3.position.set(0.24, 0.04, -0.4); a3.rotation.y = -0.9; g.add(a3);
  const a4 = bone(0.28, 0.025); a4.position.set(0.42, 0.04, -0.55); a4.rotation.y = 0.4; g.add(a4);
  // legs
  const l1 = bone(0.42, 0.035); l1.position.set(-0.1, 0.05, 0.32); l1.rotation.y = Math.PI / 2 - 0.2; g.add(l1);
  const l2 = bone(0.4, 0.03); l2.position.set(-0.2, 0.05, 0.7); l2.rotation.y = Math.PI / 2 + 0.35; g.add(l2);
  const l3 = bone(0.42, 0.035); l3.position.set(0.12, 0.05, 0.32); l3.rotation.y = Math.PI / 2 + 0.15; g.add(l3);
  const l4 = bone(0.4, 0.03); l4.position.set(0.3, 0.05, 0.66); l4.rotation.y = Math.PI / 2 - 0.6; g.add(l4);
  // scattered bones + a rusty sword
  const loose = bone(0.25, 0.025); loose.position.set(0.6, 0.03, 0.1); loose.rotation.y = rand() * 3; g.add(loose);
  const sword = new THREE.Group();
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.012, 0.8), flat('#8a8a94', { metalness: 0.7, roughness: 0.45 }));
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.03, 0.04), M.iron); guard.position.z = 0.42;
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.16, 5), M.wood); grip.rotation.x = Math.PI / 2; grip.position.z = 0.52;
  sword.add(blade, guard, grip);
  sword.position.set(-0.5, 0.02, 0.1); sword.rotation.y = 0.5;
  g.add(sword);
  shadowAll(g);
  return g;
}

// ---------- pillar ----------
export function makePillar(height) {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.3, 0.9), M.stoneDark);
  base.position.y = 0.15;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, height - 0.6, 8), M.stone);
  shaft.position.y = height / 2;
  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.3, 0.9), M.stoneDark);
  cap.position.y = height - 0.15;
  g.add(base, shaft, cap);
  return shadowAll(g);
}

// ---------- hanging banner ----------
export function makeBanner() {
  const g = new THREE.Group();
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.0, 5), M.gold);
  rod.rotation.z = Math.PI / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-0.4, 0); shape.lineTo(0.4, 0); shape.lineTo(0.4, -1.3); shape.lineTo(0, -1.05); shape.lineTo(-0.4, -1.3); shape.closePath();
  const cloth = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshStandardMaterial({ color: '#7a1624', roughness: 1, side: THREE.DoubleSide }));
  cloth.position.z = 0.01;
  // gold emblem: a small gem shape
  const em = new THREE.Shape();
  em.moveTo(0, -0.3); em.lineTo(0.16, -0.5); em.lineTo(0, -0.8); em.lineTo(-0.16, -0.5); em.closePath();
  const emblem = new THREE.Mesh(new THREE.ShapeGeometry(em), new THREE.MeshStandardMaterial({ color: '#d7a640', metalness: 0.6, roughness: 0.4 }));
  emblem.position.z = 0.015;
  g.add(rod, cloth, emblem);
  return shadowAll(g, false, true);
}

// ---------- rubble ----------
export function makeRubble(seed) {
  const rand = rng(seed);
  const g = new THREE.Group();
  const n = 3 + Math.floor(rand() * 4);
  for (let i = 0; i < n; i++) {
    const r = 0.06 + rand() * 0.12;
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), rand() < 0.5 ? M.stone : M.stoneDark);
    m.position.set((rand() - 0.5) * 0.6, r * 0.6, (rand() - 0.5) * 0.6);
    m.rotation.set(rand() * 3, rand() * 3, rand() * 3);
    g.add(m);
  }
  return shadowAll(g);
}
