// The dungeon: grid map, geometry, lights, collisions.
import * as THREE from 'three';
import { rng, stoneFace, faceMatrix, floorCell, merge, stoneMaterial } from './stone.js';
import { createTorch, createAltar, createSkeleton, createPillar, createBarrels, createBanner, createRubble } from './props.js';
import { createRuneCircle, createDust, updateFlames } from './effects.js';

export const T = 2;      // cell size (m)
export const H = 3.6;    // wall height

//  # wall   . floor   P start   G gem   A altar (+gem)   C pillar   K skeleton   B barrels
const MAP = [
  '#################',
  '######.....######',
  '######.C.C.######',
  '######..A..######',
  '######.C.C.######',
  '######.....######',
  '########.########',
  '#.....#...#.....#',
  '#.....#...#..K..#',
  '#..G.........B..#',
  '#.....#...#....G#',
  '#..K..#...#.B...#',
  '###.###...###.###',
  '#.......P.......#',
  '#################',
];

const ROWS = MAP.length, COLS = MAP[0].length;
const at = (c, r) => (r < 0 || r >= ROWS || c < 0 || c >= COLS ? '#' : MAP[r][c]);
export const isWall = (c, r) => at(c, r) === '#';
export const isWalkable = (c, r) => '.PG'.includes(at(c, r));
export const cellOf = (x, z) => [Math.round(x / T), Math.round(z / T)];
export const cellCenter = (c, r, y = 0) => new THREE.Vector3(c * T, y, r * T);

/** Straight-line walk test, with a body radius so we don't clip corners. */
export function canWalk(from, to) {
  const dx = to.x - from.x, dz = to.z - from.z;
  const len = Math.hypot(dx, dz);
  if (len < 0.01) return false;
  const nx = -dz / len, nz = dx / len;
  const steps = Math.ceil(len / 0.1);
  for (let i = 0; i <= steps; i++) {
    const k = i / steps;
    const x = from.x + dx * k, z = from.z + dz * k;
    for (const o of [-0.38, 0, 0.38]) {
      const [c, r] = cellOf(x + nx * o, z + nz * o);
      if (!isWalkable(c, r)) return false;
    }
  }
  return true;
}

export function buildLevel({ mobile = false } = {}) {
  const rand = rng(1337);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#09080d');
  scene.fog = new THREE.FogExp2('#0d0c14', 0.035);

  const level = { scene, flames: [], lights: [], gemSpots: [], start: null, raycastTargets: [] };

  /* ---------------- walls, floor, ceiling ---------------- */
  const wallGeoms = [], floorGeoms = [], ceilGeoms = [];
  const faces = [];
  const wallCells = [];
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const ch = at(c, r);
      if (ch === '#') {
        let exposed = false;
        for (const [dx, dz] of dirs) {
          if (isWall(c + dx, r + dz)) continue;
          exposed = true;
          const n = new THREE.Vector3(dx, 0, dz);
          const t = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), n);
          const origin = cellCenter(c, r).addScaledVector(n, T / 2).addScaledVector(t, -T / 2);
          stoneFace(wallGeoms, T, H, faceMatrix(origin, n), rand);
          faces.push({ c, r, n, center: cellCenter(c, r).addScaledVector(n, T / 2) });
        }
        if (exposed) wallCells.push([c, r]);
      } else {
        floorCell(floorGeoms, c * T, r * T, T, rand, 0);
        floorCell(ceilGeoms, c * T, r * T, T, rand, H, true);
        if (ch === 'P') level.start = cellCenter(c, r);
      }
    }
  }
  const smat = stoneMaterial();
  const walls = new THREE.Mesh(merge(wallGeoms), smat);
  walls.castShadow = walls.receiveShadow = true;
  const floor = new THREE.Mesh(merge(floorGeoms), smat);
  floor.receiveShadow = true;
  floor.castShadow = true;
  const ceil = new THREE.Mesh(merge(ceilGeoms), smat);
  ceil.receiveShadow = true;
  scene.add(walls, floor, ceil);

  // dark mortar/backing: wall blocks, under-floor, over-ceiling
  const backMat = new THREE.MeshStandardMaterial({ color: '#16141b', roughness: 1 });
  const back = new THREE.InstancedMesh(new THREE.BoxGeometry(T, H + 0.6, T), backMat, wallCells.length);
  wallCells.forEach(([c, r], i) => back.setMatrixAt(i, new THREE.Matrix4().makeTranslation(c * T, H / 2, r * T)));
  back.receiveShadow = true;
  scene.add(back);
  const under = new THREE.Mesh(new THREE.PlaneGeometry(COLS * T, ROWS * T), backMat);
  under.rotation.x = -Math.PI / 2;
  under.position.set((COLS - 1) * T / 2, -0.1, (ROWS - 1) * T / 2);
  const over = under.clone();
  over.rotation.x = Math.PI / 2;
  over.position.y = H + 0.2;
  scene.add(under, over);

  // pick targets: a ground plane + wall blocks (so clicks through walls are rejected)
  const groundProxy = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2));
  groundProxy.updateMatrixWorld();
  level.groundProxy = groundProxy;
  level.raycastTargets = [groundProxy, back];

  /* ---------------- lights ---------------- */
  scene.add(new THREE.HemisphereLight('#8a98e0', '#3a2a22', 1.1));

  // torches: spread over exposed faces, min spacing
  const order = faces.map((f, i) => [rand(), i]).sort((a, b) => a[0] - b[0]).map(x => faces[x[1]]);
  const torches = [];
  for (const f of order) {
    if (torches.length >= (mobile ? 10 : 12)) break;
    if (torches.every(o => o.center.distanceTo(f.center) > 4.6)) torches.push(f);
  }
  const maxShadows = mobile ? 3 : 7;
  torches.forEach((f, i) => {
    const torch = createTorch();
    torch.group.position.copy(f.center).add(new THREE.Vector3(0, 2.05, 0)).addScaledVector(f.n, 0.2);
    torch.group.lookAt(torch.group.position.clone().add(f.n));
    scene.add(torch.group);
    torch.group.updateMatrixWorld(true);
    const light = new THREE.PointLight('#ff9a50', 13, 13, 1.5);
    torch.lightAnchor.getWorldPosition(light.position);
    if (i < maxShadows) {
      light.castShadow = true;
      light.shadow.mapSize.set(mobile ? 256 : 512, mobile ? 256 : 512);
      light.shadow.camera.near = 0.2;
      light.shadow.camera.far = 14;
      light.shadow.bias = -0.004;
      light.shadow.radius = 3;
    }
    scene.add(light);
    level.flames.push(torch.flame);
    level.lights.push({ light, base: light.intensity, phase: rand() * 10 });
  });

  // banners on some free faces
  const banners = [];
  for (const f of order) {
    if (banners.length >= 6) break;
    if (torches.some(o => o.center.distanceTo(f.center) < 2.5)) continue;
    if (banners.some(o => o.center.distanceTo(f.center) < 6)) continue;
    banners.push(f);
    const b = createBanner(banners.length % 2 ? '#5d1020' : '#1d2a55');
    b.position.copy(f.center).add(new THREE.Vector3(0, 3.15, 0)).addScaledVector(f.n, 0.24);
    b.lookAt(b.position.clone().add(f.n));
    scene.add(b);
  }

  /* ---------------- props ---------------- */
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const ch = at(c, r);
      const p = cellCenter(c, r);
      if (ch === 'C') {
        const pil = createPillar(H);
        pil.position.copy(p);
        scene.add(pil);
      } else if (ch === 'K') {
        const s = createSkeleton(rand);
        s.position.copy(p);
        s.rotation.y = rand() * Math.PI * 2;
        scene.add(s);
      } else if (ch === 'B') {
        const b = createBarrels();
        b.position.copy(p);
        b.rotation.y = rand() * Math.PI * 2;
        scene.add(b);
      } else if (ch === 'A') {
        const altar = createAltar();
        altar.group.position.copy(p);
        scene.add(altar.group);
        level.flames.push(...altar.flames);
        const cl = new THREE.PointLight('#ffb070', 6, 6, 1.6);
        cl.position.copy(p).add(new THREE.Vector3(0, 1.6, 0));
        scene.add(cl);
        level.lights.push({ light: cl, base: cl.intensity, phase: 3.3 });
        const rune = createRuneCircle(3.6);
        rune.position.copy(p).add(new THREE.Vector3(0, 0.04, 0));
        scene.add(rune);
        level.rune = rune;
        level.gemSpots.push({ pos: p.clone().setY(1.95), radius: 2.3 });
      } else if (ch === 'G') {
        level.gemSpots.push({ pos: p.clone().setY(1.3), radius: 1.15 });
      }
    }
  }

  // rubble piles along walls
  for (let i = 0, tries = 0; i < 12 && tries < 200; tries++) {
    const f = faces[Math.floor(rand() * faces.length)];
    const fc = cellOf(f.center.x + f.n.x * 0.5, f.center.z + f.n.z * 0.5);
    if (at(fc[0], fc[1]) !== '.') continue;
    const rb = createRubble(rand, 3 + Math.floor(rand() * 5), 0.35);
    const t = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), f.n);
    rb.position.copy(f.center).addScaledVector(f.n, 0.45).addScaledVector(t, (rand() - 0.5) * 1.2);
    scene.add(rb);
    i++;
  }

  /* ---------------- atmosphere ---------------- */
  const dust = createDust(mobile ? 250 : 500, new THREE.Vector3(0, 0.2, 0), new THREE.Vector3((COLS - 1) * T, H - 0.2, (ROWS - 1) * T));
  scene.add(dust);
  level.dust = dust;

  level.update = (t, camera) => {
    for (const l of level.lights) {
      const k = 0.86 + 0.09 * Math.sin(t * 8.3 + l.phase) + 0.05 * Math.sin(t * 21.7 + l.phase * 2.1);
      l.light.intensity = l.base * k;
    }
    updateFlames(level.flames, camera, t);
    if (level.rune) level.rune.material.uniforms.uTime.value = t;
    dust.material.uniforms.uTime.value = t;
  };

  return level;
}
