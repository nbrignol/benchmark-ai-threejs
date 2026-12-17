import * as THREE from 'three';
import {
  createStoneMaterial,
  createTorch,
  createAltar,
  createPillar,
  createSkeleton,
  rng,
  softTexture,
} from './assets.js';

// ---------- grille ----------

export const GRID = 9; // 9 x 9 dalles
export const TILE = 2; // taille d'une dalle
export const HALF = (GRID - 1) / 2;
export const ROOM = 10; // demi-taille de la salle (face intérieure des murs)
export const WALL_H = 5;
export const EYE = 1.6;

export const START_CELL = { i: 4, j: 0 };
export const GEM_CELLS = [
  { i: 1, j: 1 },
  { i: 7, j: 1 },
  { i: 4, j: 4 },
];
const PILLAR_CELLS = [
  { i: 2, j: 2 },
  { i: 6, j: 2 },
  { i: 2, j: 6 },
  { i: 6, j: 6 },
];
const ALTAR_CELL = { i: 4, j: 8 };
const BLOCKED = new Set([...PILLAR_CELLS, ALTAR_CELL].map((c) => `${c.i},${c.j}`));

export function cellToWorld(i, j) {
  return new THREE.Vector3((i - HALF) * TILE, 0, (j - HALF) * TILE);
}

export function worldToCell(x, z) {
  return { i: Math.round(x / TILE + HALF), j: Math.round(z / TILE + HALF) };
}

export function isWalkable(i, j) {
  return i >= 0 && j >= 0 && i < GRID && j < GRID && !BLOCKED.has(`${i},${j}`);
}

// ---------- construction du donjon ----------

const SPARK_COLOR = new THREE.Color(1.0, 0.6, 0.2);

export function buildLevel({ scene, particles }) {
  const root = new THREE.Group();
  scene.add(root);

  const wallMat = createStoneMaterial({ repeat: [4, 2], base: [74, 74, 88], seed: 11, rows: 5, cols: 4 });
  const floorMat = createStoneMaterial({ repeat: [1, 1], base: [80, 72, 78], seed: 5, rows: 2, cols: 2, size: 256, bump: 0.02 });
  const ceilMat = createStoneMaterial({ repeat: [4, 4], base: [40, 40, 52], seed: 21, rows: 4, cols: 4, size: 256, bump: 0.03 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x0a0a10, roughness: 1 });

  // sol : une dalle instanciée par case de la grille
  const tileGeo = new THREE.BoxGeometry(TILE - 0.06, 0.12, TILE - 0.06);
  const floor = new THREE.InstancedMesh(tileGeo, floorMat, GRID * GRID);
  floor.receiveShadow = true;
  const m4 = new THREE.Matrix4();
  const col = new THREE.Color();
  const rand = rng(42);
  let n = 0;
  for (let i = 0; i < GRID; i++) {
    for (let j = 0; j < GRID; j++) {
      const p = cellToWorld(i, j);
      m4.makeTranslation(p.x, -0.06, p.z);
      floor.setMatrixAt(n, m4);
      col.setScalar(0.7 + rand() * 0.45);
      floor.setColorAt(n, col);
      n++;
    }
  }
  floor.instanceMatrix.needsUpdate = true;
  floor.instanceColor.needsUpdate = true;
  root.add(floor);

  const base = new THREE.Mesh(new THREE.PlaneGeometry(ROOM * 2 + 4, ROOM * 2 + 4), darkMat);
  base.rotation.x = -Math.PI / 2;
  base.position.y = -0.13;
  root.add(base);

  // murs (épaisseur 1, face intérieure à +/-ROOM)
  const H = WALL_H;
  const addBox = (sx, sy, sz, x, y, z, mat) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    root.add(m);
    return m;
  };
  addBox(ROOM * 2 + 2, H, 1, 0, H / 2, -ROOM - 0.5, wallMat);
  addBox(ROOM * 2 + 2, H, 1, 0, H / 2, ROOM + 0.5, wallMat);
  addBox(1, H, ROOM * 2 + 2, -ROOM - 0.5, H / 2, 0, wallMat);
  addBox(1, H, ROOM * 2 + 2, ROOM + 0.5, H / 2, 0, wallMat);

  // plafond sombre
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(ROOM * 2, ROOM * 2), ceilMat);
  ceil.rotation.x = Math.PI / 2;
  ceil.position.y = H;
  root.add(ceil);

  // piliers
  for (const c of PILLAR_CELLS) {
    const p = createPillar(wallMat);
    p.position.copy(cellToWorld(c.i, c.j));
    root.add(p);
  }

  // autel au fond de la salle
  const altar = createAltar(wallMat);
  altar.group.position.copy(cellToWorld(ALTAR_CELL.i, ALTAR_CELL.j));
  root.add(altar.group);

  // squelette au sol (décor, non bloquant)
  const skel = createSkeleton();
  skel.group.position.set(6, 0, 2);
  skel.group.rotation.y = 0.6;
  root.add(skel.group);

  // torches sur les murs
  const spots = [
    { x: -ROOM + 0.05, z: -4, ry: Math.PI / 2, light: true, shadow: true },
    { x: ROOM - 0.05, z: 4, ry: -Math.PI / 2, light: true, shadow: false },
    { x: -3, z: ROOM - 0.05, ry: Math.PI, light: true, shadow: false },
    { x: 3, z: ROOM - 0.05, ry: Math.PI, light: true, shadow: false },
    { x: -3, z: -ROOM + 0.05, ry: 0, light: false, shadow: false },
    { x: 3, z: -ROOM + 0.05, ry: 0, light: false, shadow: false },
  ];
  const torches = spots.map((s, k) => {
    const t = createTorch({ light: s.light, shadow: s.shadow });
    t.group.position.set(s.x, 2.6, s.z);
    t.group.rotation.y = s.ry;
    t.phase = k * 1.7;
    root.add(t.group);
    return t;
  });

  // lumière globale : ambiance bleutée du ciel + fond chaud, et un fill directionnel sans ombre
  scene.add(new THREE.HemisphereLight(0x9aa8e0, 0x3a2a2a, 1.6));
  const fill = new THREE.DirectionalLight(0xdfe6ff, 1.2);
  fill.position.set(4, 8, 6);
  scene.add(fill);
  const moon = new THREE.SpotLight(0xa9bcff, 60, 0, Math.PI / 4, 0.7, 1.6);
  moon.position.set(0, WALL_H - 0.1, -2);
  moon.target.position.set(0, 0, 2);
  scene.add(moon, moon.target);

  // poussière dans l'air
  const MOTES = 120;
  const motePos = new Float32Array(MOTES * 3);
  const moteBase = [];
  for (let k = 0; k < MOTES; k++) {
    const b = {
      x: (rand() - 0.5) * ROOM * 1.8,
      y: 0.5 + rand() * 3.5,
      z: (rand() - 0.5) * ROOM * 1.8,
      ph: rand() * 6.28,
    };
    moteBase.push(b);
    motePos.set([b.x, b.y, b.z], k * 3);
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3).setUsage(THREE.DynamicDrawUsage));
  const motes = new THREE.Points(
    moteGeo,
    new THREE.PointsMaterial({
      color: 0xffd7a0,
      size: 0.07,
      map: softTexture(),
      transparent: true,
      opacity: 0.6,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  root.add(motes);

  scene.updateMatrixWorld(true);

  // ---------- mise à jour par frame ----------
  const sparkTimers = torches.map(() => 0.2);
  function update(t, dt) {
    torches.forEach((tr, k) => {
      tr.update(t);
      sparkTimers[k] -= dt;
      if (sparkTimers[k] <= 0) {
        sparkTimers[k] = 0.18 + Math.random() * 0.4;
        const p = tr.flamePos();
        particles.emit(
          p,
          new THREE.Vector3((Math.random() - 0.5) * 0.4, 0.6 + Math.random() * 0.9, (Math.random() - 0.5) * 0.4),
          0.9 + Math.random() * 0.5,
          SPARK_COLOR
        );
      }
    });
    altar.update(t);
    for (let k = 0; k < MOTES; k++) {
      const b = moteBase[k];
      motePos[k * 3] = b.x + Math.sin(t * 0.12 + b.ph) * 0.4;
      motePos[k * 3 + 1] = b.y + Math.sin(t * 0.3 + b.ph) * 0.25;
      motePos[k * 3 + 2] = b.z + Math.cos(t * 0.1 + b.ph) * 0.4;
    }
    moteGeo.attributes.position.needsUpdate = true;
  }

  return { update, torches };
}
