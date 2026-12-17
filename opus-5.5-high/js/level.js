// Le donjon : carte ASCII -> grille, construction des murs, sols, plafond et décor.
import * as THREE from 'three';
import {
  getShared, makeRng, stoneColor, createTorch, createAltar, createSkeleton, createPillar,
  createBarrel, createCrate, createSarcophagus, createBanner, createChandelier, createRoseWindow,
} from './assets.js';

export const CELL = 2;
export const WALL_H = 3.6;

// #: mur  .: sol  P: départ  G: gemme  t: torche (sur le mur voisin)  b: bannière (mur voisin)
// A: autel  S: squelette  C: pilier  B: tonneaux  K: caisses  X: sarcophage  h: lustre
const MAP = [
  '#####################',
  '#######.t.A.t.#######',
  '#######b..G..b#######',
  '#######.......#######',
  '##########.##########',
  '#.t..#####.#####..t.#',
  '#SG..##t.....t##B..B#',
  '#....##.C...C.##...K#',
  '#b........h........b#',
  '#....##.C...C.##B...#',
  '#t.X.##t.....t##..GB#',
  '#....#####.#####KK.B#',
  '##########.##########',
  '##########t##########',
  '##########.##########',
  '##########P##########',
  '#####################',
];

const BLOCKING = new Set(['#', 'A', 'S', 'C', 'B', 'K', 'X']);
const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // N, E, S, W

// Ordre de priorité des torches qui projettent des ombres
const SHADOW_PRIORITY = ['2,5', '8,1', '7,10', '18,5', '13,6', '10,13', '12,1', '1,10', '7,6', '13,10'];

export class Level {
  constructor() {
    this.map = MAP;
    this.h = MAP.length;
    this.w = MAP[0].length;
    MAP.forEach((row, j) => {
      if (row.length !== this.w) console.warn(`Ligne ${j} de la carte : ${row.length} colonnes au lieu de ${this.w}`);
    });
    this.group = new THREE.Group();
    this.torches = [];
    this.animated = [];
    this.gemCells = [];
    this.start = { i: 1, j: 1 };
    this.rng = makeRng(2024);
  }

  char(i, j) {
    if (j < 0 || j >= this.h || i < 0 || i >= this.w) return '#';
    return this.map[j][i];
  }
  isWall(i, j) { return this.char(i, j) === '#'; }
  isWalkable(i, j) { return !BLOCKING.has(this.char(i, j)); }
  cellOf(x, z) { return { i: Math.round(x / CELL), j: Math.round(z / CELL) }; }
  center(i, j, y = 0) { return new THREE.Vector3(i * CELL, y, j * CELL); }

  wallDir(i, j) {
    for (const [dx, dz] of DIRS) if (this.isWall(i + dx, j + dz)) return [dx, dz];
    return [0, -1];
  }

  // Le segment [a, b] (plan xz) est-il libre pour un déplacement en ligne droite ?
  lineClear(ax, az, bx, bz, radius = 0.32) {
    const dx = bx - ax, dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 1e-4) return true;
    const nx = -dz / len, nz = dx / len;
    const steps = Math.ceil(len / 0.1);
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const x = ax + dx * t, z = az + dz * t;
      for (const o of [-radius, 0, radius]) {
        const c = this.cellOf(x + nx * o, z + nz * o);
        if (!this.isWalkable(c.i, c.j)) return false;
      }
    }
    return true;
  }

  // Rayon caméra -> case du sol visée (en tenant compte de l'occultation par les murs/décors)
  pickCell(ray) {
    const o = ray.origin, d = ray.direction;
    if (d.y > -0.02) return null;
    const tFloor = -o.y / d.y;
    const step = 0.05;
    const p = new THREE.Vector3();
    for (let t = 0; t <= tFloor; t += step) {
      p.copy(o).addScaledVector(d, t);
      const c = this.cellOf(p.x, p.z);
      const ch = this.char(c.i, c.j);
      if (ch === '#') return null; // on clique sur un mur
      if (BLOCKING.has(ch) && p.y < 1.1) return { i: c.i, j: c.j, walkable: false, point: p.clone() };
    }
    p.copy(o).addScaledVector(d, tFloor);
    const c = this.cellOf(p.x, p.z);
    return { i: c.i, j: c.j, walkable: this.isWalkable(c.i, c.j), point: p };
  }

  build(scene, { maxShadows = 6 } = {}) {
    const S = getShared();
    const rng = this.rng;
    const g = this.group;
    scene.add(g);

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    // ---------- Murs : noyau sombre (mortier) + pierres en relief ----------
    const mortar = [];
    const bricks = [[], [], [], []];
    const brickColors = [[], [], [], []];
    const ROWS = 8;
    const rowH = WALL_H / ROWS;
    const DEPTH = 0.3, OUT = 0.06, EXT = 0.21;

    for (let j = 0; j < this.h; j++) {
      for (let i = 0; i < this.w; i++) {
        if (!this.isWall(i, j)) continue;
        // noyau visible seulement s'il touche une case ouverte (8-voisinage)
        let near = false;
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) if (!this.isWall(i + di, j + dj)) near = true;
        if (!near) continue;
        mortar.push(new THREE.Vector3(i * CELL, WALL_H / 2, j * CELL));

        for (const [dx, dz] of DIRS) {
          if (this.isWall(i + dx, j + dz)) continue;
          // face entre le mur (i,j) et la case ouverte (i+dx, j+dz)
          const tx = -dz, tz = dx;
          const ends = [-1, 1].map((s) => {
            const wallNext = this.isWall(i + s * tx, j + s * tz);
            return wallNext ? 0 : EXT; // coin saillant : on prolonge les pierres
          });
          const start = -CELL / 2 - ends[0];
          const end = CELL / 2 + ends[1];
          const fx = i * CELL + dx * (CELL / 2 + OUT);
          const fz = j * CELL + dz * (CELL / 2 + OUT);
          const yaw = Math.atan2(-tz, tx);
          for (let r = 0; r < ROWS; r++) {
            let x = start;
            let first = true;
            while (x < end - 0.05) {
              let len = first ? 0.3 + rng() * 0.5 : 0.5 + rng() * 0.45;
              first = false;
              if (end - (x + len) < 0.3) len = end - x;
              const c = x + len / 2;
              dummy.position.set(fx + tx * c, r * rowH + rowH / 2, fz + tz * c);
              dummy.position.x += dx * (rng() - 0.5) * 0.05;
              dummy.position.z += dz * (rng() - 0.5) * 0.05;
              dummy.rotation.set((rng() - 0.5) * 0.04, yaw + (rng() - 0.5) * 0.04, (rng() - 0.5) * 0.04);
              dummy.scale.set(len - 0.045, rowH - 0.045 - rng() * 0.02, DEPTH);
              dummy.updateMatrix();
              const v = (rng() * 4) | 0;
              bricks[v].push(dummy.matrix.clone());
              brickColors[v].push(stoneColor(rng, new THREE.Color()));
              x += len;
            }
          }
        }
      }
    }

    const mortarMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(CELL, WALL_H, CELL), S.mortarMat, mortar.length);
    mortar.forEach((p, k) => {
      dummy.position.copy(p);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mortarMesh.setMatrixAt(k, dummy.matrix);
    });
    mortarMesh.receiveShadow = true;
    mortarMesh.castShadow = true;
    g.add(mortarMesh);

    bricks.forEach((list, v) => {
      if (!list.length) return;
      const im = new THREE.InstancedMesh(S.stoneGeos[v], S.stoneMat, list.length);
      list.forEach((m, k) => {
        im.setMatrixAt(k, m);
        im.setColorAt(k, brickColors[v][k]);
      });
      im.castShadow = true;
      im.receiveShadow = true;
      g.add(im);
    });

    // ---------- Sol : dalles biseautées ----------
    const slabs = [[], [], [], []];
    const slabColors = [[], [], [], []];
    for (let j = 0; j < this.h; j++) {
      for (let i = 0; i < this.w; i++) {
        if (this.isWall(i, j)) continue;
        for (const [ox, oz] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) {
          dummy.position.set(i * CELL + ox + (rng() - 0.5) * 0.03, -0.075 + (rng() - 0.5) * 0.025, j * CELL + oz + (rng() - 0.5) * 0.03);
          dummy.rotation.set((rng() - 0.5) * 0.025, (rng() - 0.5) * 0.05, (rng() - 0.5) * 0.025);
          dummy.scale.set(0.95, 0.16, 0.95);
          dummy.updateMatrix();
          const v = (rng() * 4) | 0;
          slabs[v].push(dummy.matrix.clone());
          slabColors[v].push(stoneColor(rng, new THREE.Color(), 'floor'));
        }
      }
    }
    slabs.forEach((list, v) => {
      if (!list.length) return;
      const im = new THREE.InstancedMesh(S.stoneGeos[v], S.floorMat, list.length);
      list.forEach((m, k) => {
        im.setMatrixAt(k, m);
        im.setColorAt(k, slabColors[v][k]);
      });
      im.receiveShadow = true;
      g.add(im);
    });
    const W = this.w * CELL, H = this.h * CELL;
    const under = new THREE.Mesh(new THREE.PlaneGeometry(W, H), S.mortarMat);
    under.rotation.x = -Math.PI / 2;
    under.position.set(W / 2 - CELL / 2, -0.1, H / 2 - CELL / 2);
    under.receiveShadow = true;
    g.add(under);

    // ---------- Plafond + poutres ----------
    const ceilMat = S.stoneMat.clone();
    ceilMat.color.set(0x3a3444);
    ceilMat.map = S.stoneMat.map.clone();
    ceilMat.map.repeat.set(this.w, this.h);
    ceilMat.normalMap = S.stoneMat.normalMap.clone();
    ceilMat.normalMap.repeat.set(this.w, this.h);
    ceilMat.map.needsUpdate = true;
    ceilMat.normalMap.needsUpdate = true;
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, H), ceilMat);
    ceil.rotation.x = Math.PI / 2;
    ceil.position.set(W / 2 - CELL / 2, WALL_H, H / 2 - CELL / 2);
    ceil.receiveShadow = true;
    g.add(ceil);
    const beamGeo = new THREE.BoxGeometry(W, 0.32, 0.36);
    for (let j = 1; j < this.h; j += 2) {
      const beam = new THREE.Mesh(beamGeo, S.darkWoodMat);
      beam.position.set(W / 2 - CELL / 2, WALL_H - 0.16, j * CELL);
      beam.castShadow = true;
      beam.receiveShadow = true;
      g.add(beam);
    }

    // ---------- Décor et objets ----------
    const torchList = [];
    for (let j = 0; j < this.h; j++) {
      for (let i = 0; i < this.w; i++) {
        const ch = this.char(i, j);
        const cx = i * CELL, cz = j * CELL;
        const [dx, dz] = this.wallDir(i, j);
        const yaw = Math.atan2(-dx, -dz);
        const attach = (obj, offset = 0) => {
          const holder = new THREE.Group();
          holder.position.set(cx, 0, cz);
          holder.rotation.y = yaw;
          obj.position.z += offset;
          holder.add(obj);
          g.add(holder);
          return holder;
        };
        switch (ch) {
          case 'P':
            this.start = { i, j };
            break;
          case 'G':
            this.gemCells.push({ i, j });
            break;
          case 't': {
            const torch = createTorch();
            torch.position.set(cx + dx * (CELL / 2 - 0.2), 1.95, cz + dz * (CELL / 2 - 0.2));
            torch.rotation.y = yaw;
            g.add(torch);
            torch.userData.key = `${i},${j}`;
            torchList.push(torch);
            this.animated.push(torch.userData);
            break;
          }
          case 'b':
            attach(createBanner());
            break;
          case 'A': {
            const altar = createAltar(rng);
            attach(altar, 0.02);
            this.animated.push(altar.userData);
            const rose = createRoseWindow();
            rose.position.set(0, 2.55, -0.76);
            attach(rose);
            break;
          }
          case 'S':
            attach(createSkeleton(), 0.1);
            break;
          case 'C': {
            const p = createPillar(WALL_H, rng);
            p.position.set(cx, 0, cz);
            g.add(p);
            break;
          }
          case 'B': {
            const n = 1 + ((rng() * 2) | 0);
            for (let k = 0; k < n + 1; k++) {
              const b = createBarrel();
              const a = rng() * Math.PI * 2;
              b.position.set(cx + Math.cos(a) * 0.45 * (k ? 1 : 0.2), 0, cz + Math.sin(a) * 0.45 * (k ? 1 : 0.2));
              b.rotation.y = rng() * Math.PI;
              if (k === 2) { // un tonneau couché
                b.rotation.set(Math.PI / 2, 0, rng() * Math.PI);
                b.position.y = 0.36;
              }
              g.add(b);
            }
            break;
          }
          case 'K': {
            const c1 = createCrate(0.85);
            c1.position.set(cx + (rng() - 0.5) * 0.4, 0, cz + (rng() - 0.5) * 0.4);
            c1.rotation.y = (rng() - 0.5) * 0.6;
            g.add(c1);
            if (rng() < 0.7) {
              const c2 = createCrate(0.6);
              c2.position.set(c1.position.x + (rng() - 0.5) * 0.2, 0.85, c1.position.z + (rng() - 0.5) * 0.2);
              c2.rotation.y = rng();
              g.add(c2);
            }
            break;
          }
          case 'X': {
            const s = createSarcophagus();
            s.position.set(cx, 0, cz);
            s.rotation.y = 0.15;
            g.add(s);
            break;
          }
          case 'h': {
            const ch2 = createChandelier(WALL_H - 0.3);
            ch2.position.set(cx, 0, cz);
            g.add(ch2);
            this.animated.push(ch2.userData);
            break;
          }
          default:
            break;
        }
      }
    }

    // Ombres : uniquement pour les torches prioritaires (perf + limites de textures)
    torchList.sort((a, b) => {
      const ia = SHADOW_PRIORITY.indexOf(a.userData.key), ib = SHADOW_PRIORITY.indexOf(b.userData.key);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    });
    torchList.forEach((t, k) => {
      const L = t.userData.light;
      if (k < maxShadows) {
        L.castShadow = true;
        L.shadow.mapSize.set(512, 512);
        L.shadow.bias = -0.004;
        L.shadow.normalBias = 0.03;
        L.shadow.camera.near = 0.15;
        L.shadow.camera.far = 11;
        L.shadow.radius = 3;
      }
    });
    this.torches = torchList;
    g.updateMatrixWorld(true);
    this.flameWorld = torchList.map((t) => t.localToWorld(t.userData.flameLocal.clone()));

    this.bounds = {
      min: new THREE.Vector3(0, 0.2, 0),
      max: new THREE.Vector3((this.w - 1) * CELL, WALL_H - 0.3, (this.h - 1) * CELL),
    };
  }

  update(t) {
    for (const a of this.animated) a.update && a.update(t);
  }
}
