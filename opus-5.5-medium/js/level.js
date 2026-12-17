// Dungeon level: grid map -> meshes, props, lights.
import * as THREE from 'three';
import { stoneWall, floorTiles, wood, rng } from './textures.js';
import { makeTorch, makeAltar, makeSkeleton, makePillar, makeBanner, makeRubble } from './assets.js';
import { Gem } from './gems.js';

export const CELL = 2;
export const WALL_H = 3.4;

// # wall · T wall with torch · B wall with banner · . floor · P start
// G gem · A altar (with a gem) · S skeleton · O pillar · r rubble
const MAP = [
  '###T######T####',
  '#....#..r.....#',
  '#.G..B..O..O..#',
  'T....#........T',
  '#.S.......A...#',
  '#r...#........#',
  '##.###..O..O..#',
  '#....##.###B###',
  'T......r#.....#',
  '#..O....#..G..#',
  '#...S.......S.T',
  '#.P.....#....r#',
  '#####T###B#####',
];

export class Level {
  constructor(scene) {
    this.scene = scene;
    this.h = MAP.length;
    this.w = MAP[0].length;
    this.grid = MAP.map((r) => r.split(''));
    this.gems = [];
    this.flames = [];
    this.torchLights = [];
    this.floorMeshes = [];
    this.start = new THREE.Vector2(1, 1);
    this.build();
  }

  cell(x, z) { return (this.grid[z] && this.grid[z][x]) || '#'; }
  isWall(x, z) { return '#TB'.includes(this.cell(x, z)); }
  isBlocked(x, z) { return '#TBASO'.includes(this.cell(x, z)); }
  center(x, z) { return new THREE.Vector3(x * CELL + CELL / 2, 0, z * CELL + CELL / 2); }
  toCell(p) { return [Math.floor(p.x / CELL), Math.floor(p.z / CELL)]; }

  build() {
    const { scene, w, h } = this;
    const W = w * CELL, H = h * CELL;

    // ---- materials ----
    const wallTex = stoneWall();
    wallTex.map.repeat.set(1, 1); wallTex.normalMap.repeat.set(1, 1);
    const wallMat = new THREE.MeshStandardMaterial({ map: wallTex.map, normalMap: wallTex.normalMap, normalScale: new THREE.Vector2(1.4, 1.4), roughness: 0.9 });
    const floorTex = floorTiles();
    floorTex.map.repeat.set(w, h); floorTex.normalMap.repeat.set(w, h);
    const floorMat = new THREE.MeshStandardMaterial({ map: floorTex.map, normalMap: floorTex.normalMap, roughness: 0.85 });
    const ceilTex = stoneWall({ seed: 99, rows: 8, tint: [55, 56, 70] });
    ceilTex.map.repeat.set(w / 2, h / 2); ceilTex.normalMap.repeat.set(w / 2, h / 2);
    const ceilMat = new THREE.MeshStandardMaterial({ map: ceilTex.map, normalMap: ceilTex.normalMap, roughness: 1 });
    const woodTex = wood();
    const beamMat = new THREE.MeshStandardMaterial({ map: woodTex.map, roughness: 0.9, flatShading: true });

    // ---- floor & ceiling ----
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, H), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(W / 2, 0, H / 2);
    floor.receiveShadow = true;
    floor.name = 'floor';
    scene.add(floor);
    this.floorMeshes.push(floor);

    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, H), ceilMat);
    ceil.rotation.x = Math.PI / 2;
    ceil.position.set(W / 2, WALL_H, H / 2);
    scene.add(ceil);

    // ---- walls (only blocks touching a floor cell), merged by instancing ----
    const wallGeo = new THREE.BoxGeometry(CELL, WALL_H, CELL);
    const uv = wallGeo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * (WALL_H / CELL) * 0.85);
    const wallCells = [];
    for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) {
      if (!this.isWall(x, z)) continue;
      const touching = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => !this.isWall(x + dx, z + dz) && this.grid[z + dz]?.[x + dx]);
      if (touching) wallCells.push([x, z]);
    }
    const walls = new THREE.InstancedMesh(wallGeo, wallMat, wallCells.length);
    const m = new THREE.Matrix4();
    wallCells.forEach(([x, z], i) => {
      const c = this.center(x, z);
      m.makeTranslation(c.x, WALL_H / 2, c.z);
      walls.setMatrixAt(i, m);
    });
    walls.castShadow = true;
    walls.receiveShadow = true;
    walls.name = 'walls';
    scene.add(walls);
    this.walls = walls;

    // skirting stones along the walls (low-poly detail, breaks the straight lines)
    const rand = rng(5);
    const skirtGeo = new THREE.DodecahedronGeometry(0.22, 0);
    const skirtMat = new THREE.MeshStandardMaterial({ color: '#4a4858', flatShading: true, roughness: 0.95 });
    const skirtPos = [];

    // ---- ceiling beams ----
    for (let z = 1; z < h - 1; z += 2) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(W, 0.28, 0.3), beamMat);
      beam.position.set(W / 2, WALL_H - 0.14, z * CELL + CELL / 2);
      beam.receiveShadow = true;
      scene.add(beam);
    }

    // ---- props ----
    const dirs = [[0, 1], [0, -1], [1, 0], [-1, 0]];
    let torchIndex = 0, skelSeed = 1, rubbleSeed = 1;
    for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) {
      const ch = this.grid[z][x];
      const c = this.center(x, z);
      if (ch === 'P') this.start.set(x, z);

      // wall-mounted props face their first floor neighbour
      if (ch === 'T' || ch === 'B') {
        const d = dirs.find(([dx, dz]) => !this.isWall(x + dx, z + dz) && this.grid[z + dz]?.[x + dx]);
        if (!d) continue;
        const face = new THREE.Vector3(c.x + d[0] * CELL / 2, 0, c.z + d[1] * CELL / 2);
        const rotY = Math.atan2(d[0], d[1]);
        if (ch === 'T') {
          const torch = makeTorch();
          torch.position.set(face.x, 1.75, face.z);
          torch.rotation.y = rotY;
          scene.add(torch);
          this.flames.push(torch.userData.flame);
          const light = new THREE.PointLight('#ff8a3a', 9, 9, 1.5);
          const lp = new THREE.Vector3(0, 0.55, 0.55).applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
          light.position.set(face.x + lp.x, 1.75 + lp.y, face.z + lp.z);
          // only a few torches cast shadows to keep it light on mobile
          if (torchIndex % 3 === 0) {
            light.castShadow = true;
            light.shadow.mapSize.set(512, 512);
            light.shadow.bias = -0.004;
            light.shadow.radius = 3;
            light.shadow.camera.near = 0.1;
            light.shadow.camera.far = 10;
          }
          torchIndex++;
          light.userData.base = light.intensity;
          light.userData.seed = Math.random() * 100;
          scene.add(light);
          this.torchLights.push(light);
        } else {
          const banner = makeBanner();
          banner.position.set(face.x, 2.9, face.z);
          banner.translateOnAxis(new THREE.Vector3(d[0], 0, d[1]), 0.03);
          banner.rotation.y = rotY;
          scene.add(banner);
        }
        continue;
      }
      if (ch === '#' ) continue;

      // random skirting stones on floor cells next to walls
      for (const [dx, dz] of dirs) {
        if (this.isWall(x + dx, z + dz) && rand() < 0.35) {
          const t = (rand() - 0.5) * 1.4;
          skirtPos.push([c.x + dx * 0.92 + (dz ? t : 0), c.z + dz * 0.92 + (dx ? t : 0)]);
        }
      }

      if (ch === 'G') {
        const gem = new Gem();
        gem.setPosition(c.x, 1.25, c.z);
        scene.add(gem.group);
        this.gems.push({ gem, x, z });
      } else if (ch === 'A') {
        const altar = makeAltar();
        altar.position.copy(c);
        scene.add(altar);
        this.flames.push(...altar.userData.flames);
        const gem = new Gem();
        gem.setPosition(c.x, 1.75, c.z);
        scene.add(gem.group);
        this.gems.push({ gem, x, z });
        // soft magical glow on the altar
        const l = new THREE.PointLight('#ff5a70', 3.2, 7, 1.5);
        l.position.set(c.x, 2.4, c.z);
        l.castShadow = true;
        l.shadow.mapSize.set(512, 512);
        l.shadow.bias = -0.004;
        l.shadow.camera.far = 8;
        scene.add(l);
      } else if (ch === 'S') {
        const s = makeSkeleton(skelSeed++);
        s.position.copy(c);
        s.rotation.y = rand() * Math.PI * 2;
        scene.add(s);
      } else if (ch === 'O') {
        const p = makePillar(WALL_H);
        p.position.copy(c);
        scene.add(p);
      } else if (ch === 'r') {
        const r = makeRubble(rubbleSeed++);
        r.position.set(c.x + (rand() - 0.5) * 0.8, 0, c.z + (rand() - 0.5) * 0.8);
        scene.add(r);
      }
    }

    const skirt = new THREE.InstancedMesh(skirtGeo, skirtMat, skirtPos.length);
    const q = new THREE.Quaternion(), s = new THREE.Vector3();
    skirtPos.forEach(([px, pz], i) => {
      q.setFromEuler(new THREE.Euler(rand() * 3, rand() * 3, rand() * 3));
      const k = 0.6 + rand() * 0.9;
      s.set(k, k * 0.8, k);
      m.compose(new THREE.Vector3(px, 0.08, pz), q, s);
      skirt.setMatrixAt(i, m);
    });
    skirt.castShadow = true;
    skirt.receiveShadow = true;
    scene.add(skirt);
  }

  update(t) {
    for (const f of this.flames) f.userData.update(t);
    for (const l of this.torchLights) {
      const s = l.userData.seed;
      l.intensity = l.userData.base * (1 + Math.sin(t * 10 + s) * 0.07 + Math.sin(t * 23 + s * 2) * 0.05 + Math.sin(t * 3.1 + s) * 0.06);
    }
  }
}
