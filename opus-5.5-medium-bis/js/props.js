// Hand-built low-poly assets: torch, altar, skeleton, pillar, barrels, banner, rubble.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { roughBox } from './stone.js';
import { createFlame } from './effects.js';

const propMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85, metalness: 0.05 });
const metalMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.45, metalness: 0.6 });

/** Add a flat colour attribute and drop index/uv so everything merges cleanly. */
function paint(geo, color, matrix) {
  let g = geo.index ? geo.toNonIndexed() : geo;
  if (g.attributes.uv) g.deleteAttribute('uv');
  if (matrix) g.applyMatrix4(matrix);
  const c = new THREE.Color(color);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  if (!g.attributes.normal) g.computeVertexNormals();
  return g;
}

function rb(w, h, d, color, x, y, z, jitter = 0.03, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(1, 1, 1));
  const g = roughBox(w, h, d, color, jitter, m);
  return g.index ? g.toNonIndexed() : g;
}

function mtx(x, y, z, rx = 0, ry = 0, rz = 0, s = 1) {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    typeof s === 'number' ? new THREE.Vector3(s, s, s) : s);
}

function meshOf(geoms, mat = propMat) {
  const m = new THREE.Mesh(mergeGeometries(geoms, false), mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/* ------------------------------------------------------------------ torch */

export function createTorch() {
  const group = new THREE.Group();
  const iron = '#2c2a2e', wood = '#5a3a22', tar = '#1c1512';
  const metal = [
    rb(0.16, 0.32, 0.05, iron, 0, 0, 0.03, 0.01),
    rb(0.05, 0.05, 0.3, iron, 0, -0.08, 0.17, 0.005),
    paint(new THREE.TorusGeometry(0.075, 0.015, 4, 8), iron, mtx(0, 0.08, 0.3, Math.PI / 2)),
  ];
  const lean = -0.32;
  const wooden = [
    paint(new THREE.CylinderGeometry(0.045, 0.028, 0.6, 6), wood, mtx(0, 0.06, 0.3, lean)),
    paint(new THREE.CylinderGeometry(0.08, 0.06, 0.16, 7), tar, mtx(0, 0.38, 0.4, lean)),
  ];
  group.add(meshOf(metal, metalMat), meshOf(wooden));
  group.traverse(o => { o.castShadow = false; });
  const flame = createFlame({ width: 0.42, height: 0.72 });
  flame.position.set(0, 0.42, 0.42);
  group.add(flame);
  const glowAnchor = new THREE.Object3D();
  glowAnchor.position.set(0, 0.62, 0.65);
  group.add(glowAnchor);
  return { group, flame, lightAnchor: glowAnchor };
}

/* ------------------------------------------------------------------ altar */

export function createAltar() {
  const group = new THREE.Group();
  const g = [
    rb(1.75, 0.2, 1.2, '#45414a', 0, 0.1, 0, 0.04),
    rb(1.38, 0.72, 0.86, '#5b5660', 0, 0.56, 0, 0.05),
    rb(0.2, 0.72, 0.2, '#6a6470', -0.72, 0.56, 0.45, 0.03),
    rb(0.2, 0.72, 0.2, '#6a6470', 0.72, 0.56, 0.45, 0.03),
    rb(0.2, 0.72, 0.2, '#6a6470', -0.72, 0.56, -0.45, 0.03),
    rb(0.2, 0.72, 0.2, '#6a6470', 0.72, 0.56, -0.45, 0.03),
    rb(1.62, 0.14, 1.06, '#6c6672', 0, 0.99, 0, 0.03),
    // cloth runner
    rb(0.5, 0.025, 1.1, '#7d1424', 0, 1.075, 0, 0.005),
    rb(0.5, 0.42, 0.025, '#6e1020', 0, 0.86, 0.545, 0.01),
    rb(0.5, 0.42, 0.025, '#6e1020', 0, 0.86, -0.545, 0.01),
    rb(0.5, 0.04, 0.03, '#c9a14a', 0, 0.66, 0.55, 0.005),
    rb(0.5, 0.04, 0.03, '#c9a14a', 0, 0.66, -0.55, 0.005),
  ];
  const candles = [];
  const candleSpots = [[-0.62, 0.32], [0.62, -0.3], [-0.55, -0.35], [0.6, 0.36]];
  candleSpots.forEach(([x, z], i) => {
    const h = 0.16 + (i % 2) * 0.1;
    g.push(paint(new THREE.CylinderGeometry(0.045, 0.05, h, 7), '#e8dcc0', mtx(x, 1.06 + h / 2, z)));
    candles.push(new THREE.Vector3(x, 1.06 + h + 0.005, z));
  });
  group.add(meshOf(g));
  const flames = candles.map(p => {
    const f = createFlame({ width: 0.12, height: 0.22, intensity: 2.6 });
    f.position.copy(p);
    group.add(f);
    return f;
  });
  return { group, flames };
}

/* ------------------------------------------------------------------ skeleton */

function bone(out, a, b, r, color = '#d8cdb2') {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const geo = new THREE.CylinderGeometry(r * 0.8, r * 0.8, len, 5);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  const m = new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1));
  out.push(paint(geo, color, m));
  out.push(paint(new THREE.IcosahedronGeometry(r * 1.5, 0), color, mtx(a.x, a.y, a.z)));
  out.push(paint(new THREE.IcosahedronGeometry(r * 1.5, 0), color, mtx(b.x, b.y, b.z)));
}

export function createSkeleton(rand = Math.random) {
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const boneC = '#d8cdb2', dark = '#0d0a08';
  const g = [];
  // skull, slightly turned
  g.push(paint(new THREE.IcosahedronGeometry(0.15, 1), boneC, mtx(0.02, 0.14, -0.82, -0.3, 0.4, 0.2, new THREE.Vector3(1, 0.92, 1.15))));
  g.push(paint(new THREE.IcosahedronGeometry(0.038, 0), dark, mtx(-0.05, 0.2, -0.7)));
  g.push(paint(new THREE.IcosahedronGeometry(0.038, 0), dark, mtx(0.07, 0.2, -0.71)));
  g.push(paint(new THREE.BoxGeometry(0.15, 0.045, 0.1), boneC, mtx(0.03, 0.04, -0.66, 0.2, 0.4, 0)));
  // spine
  for (let i = 0; i < 9; i++) {
    g.push(paint(new THREE.BoxGeometry(0.06, 0.05, 0.05), boneC, mtx(Math.sin(i * 0.6) * 0.02, 0.04, -0.6 + i * 0.075, 0, i * 0.3, 0)));
  }
  // ribs (arcs over the spine, a bit collapsed)
  for (let i = 0; i < 5; i++) {
    const r = 0.18 - i * 0.012;
    const t = new THREE.TorusGeometry(r, 0.016, 4, 10, Math.PI);
    g.push(paint(t, boneC, mtx(0, 0.02, -0.52 + i * 0.075, 0, 0, (rand() - 0.5) * 0.3, new THREE.Vector3(1, 0.55, 1))));
  }
  // pelvis
  g.push(paint(new THREE.BoxGeometry(0.32, 0.07, 0.14), boneC, mtx(0, 0.04, 0.1)));
  // arms
  bone(g, V(-0.2, 0.04, -0.52), V(-0.34, 0.03, -0.22), 0.022);
  bone(g, V(-0.34, 0.03, -0.22), V(-0.3, 0.03, 0.08), 0.018);
  bone(g, V(0.2, 0.04, -0.52), V(0.42, 0.03, -0.36), 0.022);
  bone(g, V(0.42, 0.03, -0.36), V(0.6, 0.03, -0.5), 0.018);
  g.push(paint(new THREE.BoxGeometry(0.07, 0.025, 0.08), boneC, mtx(-0.29, 0.02, 0.16)));
  g.push(paint(new THREE.BoxGeometry(0.07, 0.025, 0.08), boneC, mtx(0.66, 0.02, -0.55, 0, 0.6, 0)));
  // legs
  bone(g, V(-0.1, 0.04, 0.14), V(-0.18, 0.04, 0.58), 0.026);
  bone(g, V(-0.18, 0.04, 0.58), V(-0.2, 0.03, 0.98), 0.02);
  bone(g, V(0.1, 0.04, 0.14), V(0.26, 0.04, 0.55), 0.026);
  bone(g, V(0.26, 0.04, 0.55), V(0.44, 0.03, 0.9), 0.02);
  g.push(paint(new THREE.BoxGeometry(0.08, 0.03, 0.14), boneC, mtx(-0.2, 0.02, 1.04)));
  g.push(paint(new THREE.BoxGeometry(0.08, 0.03, 0.14), boneC, mtx(0.47, 0.02, 0.97, 0, 0.5, 0)));
  const group = new THREE.Group();
  group.add(meshOf(g));
  // rusty sword lying beside
  const s = [
    rb(0.06, 0.02, 0.85, '#6d6158', 0, 0.015, 0, 0.005),
    rb(0.28, 0.035, 0.05, '#5a4630', 0, 0.025, 0.45, 0.005),
    paint(new THREE.CylinderGeometry(0.02, 0.02, 0.2, 5), '#3a2618', mtx(0, 0.025, 0.58, Math.PI / 2)),
    paint(new THREE.IcosahedronGeometry(0.035, 0), '#5a4630', mtx(0, 0.025, 0.7)),
  ];
  const sword = meshOf(s, metalMat);
  sword.position.set(-0.62, 0, 0.1);
  sword.rotation.y = 0.35;
  group.add(sword);
  return group;
}

/* ------------------------------------------------------------------ pillar */

export function createPillar(height) {
  const g = [
    rb(0.95, 0.24, 0.95, '#4f4b55', 0, 0.12, 0, 0.04),
    rb(0.8, 0.14, 0.8, '#5c5762', 0, 0.31, 0, 0.03),
    paint(new THREE.CylinderGeometry(0.34, 0.38, height - 0.76, 8, 3), '#625d68', mtx(0, (height) / 2, 0)),
    rb(0.8, 0.14, 0.8, '#5c5762', 0, height - 0.31, 0, 0.03),
    rb(0.95, 0.24, 0.95, '#4f4b55', 0, height - 0.12, 0, 0.04),
  ];
  // jitter the cylinder slightly so it reads as stacked stone
  return meshOf(g);
}

/* ------------------------------------------------------------------ barrels & crates */

function barrelGeo() {
  const pts = [];
  for (let i = 0; i <= 6; i++) {
    const t = i / 6;
    pts.push(new THREE.Vector2(0.3 + Math.sin(t * Math.PI) * 0.06, t * 0.85));
  }
  return new THREE.LatheGeometry(pts, 10);
}

export function createBarrels() {
  const g = [];
  const m = [];
  const spots = [[-0.4, -0.35, 0], [0.38, -0.3, 0.5], [-0.1, 0.45, 1.2]];
  spots.forEach(([x, z, r], i) => {
    if (i === 2) {
      // tipped barrel
      g.push(paint(barrelGeo(), '#6a4528', mtx(x, 0.34, z, 0, r, Math.PI / 2)));
      return;
    }
    g.push(paint(barrelGeo(), i ? '#704a2b' : '#634026', mtx(x, 0, z, 0, r, 0)));
    g.push(paint(new THREE.CircleGeometry(0.34, 10), '#4f331d', mtx(x, 0.851, z, -Math.PI / 2, 0, 0)));
    for (const y of [0.15, 0.7]) m.push(paint(new THREE.TorusGeometry(0.345, 0.018, 3, 10), '#2f2c30', mtx(x, y, z, Math.PI / 2)));
  });
  g.push(rb(0.55, 0.5, 0.55, '#6e5034', 0.5, 0.25, 0.45, 0.03, 0, 0.4, 0));
  const group = new THREE.Group();
  group.add(meshOf(g), meshOf(m, metalMat));
  return group;
}

/* ------------------------------------------------------------------ banner */

export function createBanner(color = '#6b1222') {
  const w = 0.7, h = 1.5;
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, -h); s.lineTo(0, -h + 0.25); s.lineTo(-w / 2, -h); s.closePath();
  const cloth = paint(new THREE.ShapeGeometry(s), color);
  // gold trim + emblem (diamond / gem)
  const e = new THREE.Shape();
  e.moveTo(0, -0.42); e.lineTo(0.16, -0.62); e.lineTo(0, -0.92); e.lineTo(-0.16, -0.62); e.closePath();
  const emblem = paint(new THREE.ShapeGeometry(e), '#c99a3c', mtx(0, 0, 0.004));
  const rod = paint(new THREE.CylinderGeometry(0.025, 0.025, w + 0.2, 6), '#3a2a1c', mtx(0, 0.02, 0.02, 0, 0, Math.PI / 2));
  const trim = rb(w, 0.06, 0.01, '#c99a3c', 0, -0.06, 0.004, 0.002);
  const mesh = meshOf([cloth, emblem, rod, trim]);
  mesh.material = propMat.clone();
  mesh.material.side = THREE.DoubleSide;
  return mesh;
}

/* ------------------------------------------------------------------ rubble */

export function createRubble(rand, count = 5, spread = 0.7) {
  const g = [];
  for (let i = 0; i < count; i++) {
    const s = 0.06 + rand() * 0.12;
    const c = ['#5a5560', '#4c4852', '#66606a'][Math.floor(rand() * 3)];
    g.push(paint(new THREE.DodecahedronGeometry(s, 0), c,
      mtx((rand() - 0.5) * spread * 2, s * 0.5, (rand() - 0.5) * spread * 2, rand() * 3, rand() * 3, rand() * 3, new THREE.Vector3(1, 0.7, 1))));
  }
  return meshOf(g);
}
