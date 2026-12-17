import * as THREE from 'three';
import { makeStoneTextures } from './textures.js';
import { LOW } from './quality.js';

// Le donjon : salle, piliers, torches, autel, squelette, décors, ambiance (poussières).
export const GRID = { cells: 15, size: 2 };
export const HALF = (GRID.cells * GRID.size) / 2;      // 15
export const WALL_H = 6;

const cellOf = (v) => Math.floor((v + HALF) / GRID.size);
const key = (i, j) => i + ',' + j;

// Générateur pseudo-aléatoire déterministe (décor reproductible)
function rng(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }

// Matériau "dessin animé" : facettes plates, couleurs franches
const flat = (color, rough = 0.85, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, flatShading: true, ...extra });
function shadowed(o, cast = true, receive = true) {
  o.traverse((m) => { if (m.isMesh) { m.castShadow = cast; m.receiveShadow = receive; } });
  return o;
}

function makeFloorTextures() {
  const s = 256, c = document.createElement('canvas'), h = document.createElement('canvas');
  c.width = c.height = h.width = h.height = s;
  const x = c.getContext('2d'), y = h.getContext('2d');
  x.fillStyle = '#0c0a09'; x.fillRect(0, 0, s, s);
  y.fillStyle = '#000'; y.fillRect(0, 0, s, s);
  const g = x.createLinearGradient(0, 0, s, s);
  g.addColorStop(0, '#6a6670'); g.addColorStop(1, '#4c4a55');
  x.fillStyle = g; x.fillRect(8, 8, s - 16, s - 16);
  for (let i = 0; i < 1400; i++) {
    x.fillStyle = `rgba(${Math.random() < .5 ? '0,0,0' : '255,240,220'},${Math.random() * .08})`;
    x.fillRect(10 + Math.random() * (s - 20), 10 + Math.random() * (s - 20), 3, 3);
  }
  for (let i = 0; i < 8; i++) { const k = 50 + i * 24, o = 8 + i * 3; y.fillStyle = `rgb(${k},${k},${k})`; y.fillRect(o, o, s - o * 2, s - o * 2); }
  const mk = (cv, srgb) => {
    const t = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.repeat.set(GRID.cells, GRID.cells);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
  };
  return { map: mk(c, true), height: mk(h, false) };
}

// Os entre deux points
function bone(a, b, r, mat) {
  const d = new THREE.Vector3().subVectors(b, a), len = d.length();
  const g = new THREE.Group();
  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 6), mat);
  cyl.position.copy(a).add(b).multiplyScalar(0.5);
  cyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  g.add(cyl);
  for (const p of [a, b]) { const s = new THREE.Mesh(new THREE.IcosahedronGeometry(r * 1.7, 0), mat); s.position.copy(p); g.add(s); }
  return g;
}

function makeSkeleton() {
  const mat = flat(0xdcd2b8, 0.8);
  const dark = new THREE.MeshBasicMaterial({ color: 0x120e0c });
  const g = new THREE.Group();
  const V = (x, y, z) => new THREE.Vector3(x, y, z);

  // crâne (regarde vers le haut / le joueur)
  const skull = new THREE.Group();
  const cr = new THREE.Mesh(new THREE.IcosahedronGeometry(0.16, 1), mat); cr.scale.set(1, 0.92, 1.08); skull.add(cr);
  for (const sx of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), dark); e.position.set(sx * 0.06, 0.01, 0.125); skull.add(e); }
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.05, 3), dark); nose.position.set(0, -0.045, 0.15); nose.rotation.x = Math.PI; skull.add(nose);
  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.04, 0.11), mat); jaw.position.set(0, -0.14, 0.07); skull.add(jaw);
  skull.position.set(0, 0.17, -0.8); skull.rotation.set(-1.15, 0.35, 0);
  g.add(skull);

  // colonne + côtes
  for (let i = 0; i < 9; i++) { const v = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.07, 6), mat); v.rotation.x = Math.PI / 2; v.position.set(0, 0.05, -0.6 + i * 0.1); g.add(v); }
  for (let i = 0; i < 6; i++) {
    const r = new THREE.Mesh(new THREE.TorusGeometry(0.21 - Math.abs(i - 2) * 0.012, 0.022, 5, 9, Math.PI), mat);
    r.scale.set(1, 0.85, 1); r.position.set(0, 0.04, -0.5 + i * 0.1); g.add(r);
  }
  // bassin
  const pel = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.07, 0.17), mat); pel.position.set(0, 0.05, 0.42); g.add(pel);
  // clavicules / bras
  g.add(bone(V(-0.2, 0.05, -0.5), V(0.2, 0.05, -0.5), 0.02, mat));
  g.add(bone(V(0.2, 0.05, -0.5), V(0.42, 0.05, -0.1), 0.026, mat), bone(V(0.42, 0.05, -0.1), V(0.5, 0.05, 0.3), 0.024, mat));
  g.add(bone(V(-0.2, 0.05, -0.5), V(-0.38, 0.05, -0.15), 0.026, mat), bone(V(-0.38, 0.05, -0.15), V(-0.1, 0.2, -0.2), 0.024, mat));
  // jambes (une pliée)
  g.add(bone(V(0.12, 0.05, 0.46), V(0.16, 0.05, 0.95), 0.032, mat), bone(V(0.16, 0.05, 0.95), V(0.22, 0.05, 1.42), 0.028, mat));
  g.add(bone(V(-0.12, 0.05, 0.46), V(-0.34, 0.05, 0.9), 0.032, mat), bone(V(-0.34, 0.05, 0.9), V(-0.12, 0.05, 1.3), 0.028, mat));
  for (const [x, z] of [[0.24, 1.5], [-0.1, 1.38]]) { const f = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.04, 0.16), mat); f.position.set(x, 0.03, z); g.add(f); }

  // épée brisée à côté
  const sword = new THREE.Group();
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.025, 0.8), flat(0x8c93a0, 0.4, { metalness: 0.5 })); blade.position.z = -0.4;
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.04, 0.05), flat(0x6a4a2a));
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.22, 6), flat(0x4a2e1a)); grip.rotation.x = Math.PI / 2; grip.position.z = 0.13;
  sword.add(blade, guard, grip); sword.position.set(0.85, 0.02, 0.15); sword.rotation.y = 0.35; g.add(sword);

  return shadowed(g);
}

function makeBarrel() {
  const pts = [];
  for (let i = 0; i <= 6; i++) { const t = i / 6; pts.push(new THREE.Vector2(0.42 + 0.12 * Math.sin(t * Math.PI), t * 1.0)); }
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 10), flat(0x6b4426)));
  for (const y of [0.2, 0.8]) { const h = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.025, 4, 10), flat(0x2a2a32, 0.5)); h.rotation.x = Math.PI / 2; h.position.y = y; g.add(h); }
  const top = new THREE.Mesh(new THREE.CircleGeometry(0.42, 10), flat(0x4f331c)); top.rotation.x = -Math.PI / 2; top.position.y = 1.0; g.add(top);
  return shadowed(g);
}

function makeAltar(flames) {
  const stone = flat(0x9a96ac, 0.9), dark = flat(0x2c2a34, 0.9);
  const g = new THREE.Group();
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
  add(new THREE.BoxGeometry(7, 0.2, 3.4), stone, 0, 0.1, 0);       // marches
  add(new THREE.BoxGeometry(6, 0.2, 2.9), stone, 0, 0.3, 0);
  add(new THREE.BoxGeometry(4, 1.05, 1.6), stone, 0, 0.92, 0);     // bloc
  add(new THREE.BoxGeometry(4.4, 0.22, 2.0), stone, 0, 1.55, 0);   // dalle
  for (const x of [-1.2, 0, 1.2]) add(new THREE.BoxGeometry(0.9, 0.6, 0.06), dark, x, 0.95, 0.81); // panneaux gravés
  for (const x of [-1.2, 0, 1.2]) add(new THREE.BoxGeometry(0.5, 0.06, 0.06), flat(0xc9a24a, 0.4, { metalness: 0.6 }), x, 1.25, 0.84);
  // runner rouge
  add(new THREE.BoxGeometry(1.3, 0.03, 1.8), flat(0x7a1f26, 1), 0, 1.68, 0);
  // bougies
  const wax = flat(0xe8dcc0, 0.9);
  for (const [x, z, h] of [[-1.6, 0.4, 0.45], [-1.3, -0.4, 0.3], [1.6, 0.4, 0.38], [1.35, -0.45, 0.5]]) {
    add(new THREE.CylinderGeometry(0.06, 0.07, h, 8), wax, x, 1.66 + h / 2, z);
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.14, 5), new THREE.MeshBasicMaterial({ color: 0xffc060 }));
    f.position.set(x, 1.66 + h + 0.08, z); g.add(f);
    let l = null;                                   // pas de lumière par bougie sur mobile
    if (!LOW) { l = new THREE.PointLight(0xffa850, 5, 6, 2); l.position.set(x, 1.66 + h + 0.2, z); g.add(l); }
    flames.push({ mesh: f, light: l, base: 5, phase: Math.random() * 10, s: 0.6 });
  }
  shadowed(g);
  return g;
}

export function buildDungeon(scene) {
  const blocked = new Set();
  const flames = [];
  const disposables = [];

  // ---------- Sol ----------
  const floorTex = makeFloorTextures(); disposables.push(floorTex.map, floorTex.height);
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(HALF * 2, HALF * 2),
    new THREE.MeshStandardMaterial({ map: floorTex.map, bumpMap: floorTex.height, bumpScale: 3, roughness: .85 })
  );
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);

  // ---------- Murs ----------
  const wallTex = makeStoneTextures(1024); disposables.push(wallTex.map, wallTex.height);
  wallTex.map.repeat.set(5, 1.6); wallTex.height.repeat.set(5, 1.6);
  const wallMat = new THREE.MeshStandardMaterial({ map: wallTex.map, bumpMap: wallTex.height, bumpScale: 4, roughness: .9 });
  for (const [x, z, ry] of [[0, -HALF, 0], [0, HALF, Math.PI], [-HALF, 0, Math.PI / 2], [HALF, 0, -Math.PI / 2]]) {
    const w = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, WALL_H), wallMat);
    w.position.set(x, WALL_H / 2, z); w.rotation.y = ry; w.receiveShadow = true; scene.add(w);
  }
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), flat(0x14110f, 1));
  ceiling.rotation.x = Math.PI / 2; ceiling.position.y = WALL_H; ceiling.receiveShadow = true; scene.add(ceiling);

  // poutres du plafond
  const wood = flat(0x3a2616);
  for (let z = -10; z <= 10; z += 5) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(HALF * 2, 0.5, 0.6), wood); b.position.set(0, WALL_H - 0.25, z); scene.add(shadowed(b));
  }

  // ---------- Piliers engagés ----------
  const pStone = flat(0x6a6676, 0.9), pCap = flat(0x57535f, 0.9);
  function pillar(x, z, nx, nz) {            // (nx,nz) = normale vers l'intérieur
    const g = new THREE.Group();
    const rot = Math.atan2(nx, nz);
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.2, WALL_H, 0.5), pStone); body.position.y = WALL_H / 2; g.add(body);
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.35, 0.7), pCap); base.position.y = 0.175; g.add(base);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.35, 0.7), pCap); cap.position.y = WALL_H - 0.4; g.add(cap);
    g.position.set(x - nx * 0.25, 0, z - nz * 0.25); g.rotation.y = rot; scene.add(shadowed(g));
  }
  const E = HALF;
  for (const z of [-9, 0, 9]) { pillar(-E, z, 1, 0); pillar(E, z, -1, 0); }
  for (const x of [-10, -6, 6, 10]) pillar(x, -E, 0, 1);
  for (const x of [-9, 0, 9]) pillar(x, E, 0, -1);

  // ---------- Torches ----------
  let shadowCount = 0;
  const glowTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,230,170,1)'); gr.addColorStop(.35, 'rgba(255,150,50,.5)'); gr.addColorStop(1, 'rgba(255,100,20,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
  })(); disposables.push(glowTex);
  const iron = flat(0x2a2a30, 0.5, { metalness: 0.4 });
  function torch(x, z, nx, nz, shadow) {
    const g = new THREE.Group();
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.5), iron); arm.position.set(0, 0, 0.25); g.add(arm);
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.6, 6), flat(0x4a2e1a)); stick.position.set(0, 0.2, 0.5); g.add(stick);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.06, 0.16, 7), iron); cup.position.set(0, 0.55, 0.5); g.add(cup);
    const fl = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.38, 6), new THREE.MeshBasicMaterial({ color: 0xffa23a })); fl.position.set(0, 0.8, 0.5); g.add(fl);
    const core = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.22, 5), new THREE.MeshBasicMaterial({ color: 0xfff0b0 })); core.position.set(0, 0.74, 0.5); g.add(core);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    sp.position.set(0, 0.8, 0.5); sp.scale.setScalar(1.3); g.add(sp);
    g.position.set(x, 2.3, z); g.rotation.y = Math.atan2(nx, nz);
    scene.add(g);
    const light = new THREE.PointLight(0xffa04a, 40, 0, 2);
    light.position.set(x + nx * 0.5, 3.2, z + nz * 0.5);
    if (shadow && (!LOW || shadowCount++ < 2)) {   // mobile : 2 torches avec ombres, cartes plus petites
      light.castShadow = true; light.shadow.mapSize.set(LOW ? 256 : 512, LOW ? 256 : 512);
      light.shadow.bias = -0.004; light.shadow.normalBias = 0.03; light.shadow.camera.near = 0.3; light.shadow.camera.far = 45;
    }
    scene.add(light);
    flames.push({ mesh: fl, core, sprite: sp, light, base: 40, phase: Math.random() * 10, s: 1 });
  }
  torch(-E + 0.5, -9, 1, 0, true);  torch(E - 0.5, -9, -1, 0, false);
  torch(-E + 0.5, 9, 1, 0, false);  torch(E - 0.5, 9, -1, 0, true);
  torch(-6, -E + 0.5, 0, 1, true);  torch(6, -E + 0.5, 0, 1, true);

  // ---------- Autel (mur du fond) + bannières ----------
  const altar = makeAltar(flames); altar.position.set(0, 0, -12);
  scene.add(altar);
  for (const x of [-2, 0, 2]) blocked.add(key(cellOf(x), cellOf(-12)));
  for (const x of [-3, 3]) {
    const ban = new THREE.Group();
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 3.6, 1, 4), flat(0x6a1b24, 1, { side: THREE.DoubleSide }));
    cloth.position.y = -0.1; ban.add(cloth);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.1, 0.06), flat(0xc9a24a, 0.4, { metalness: 0.6 })); trim.position.y = 1.75; ban.add(trim);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.8, 0.5, 3), flat(0x6a1b24, 1)); tip.rotation.z = Math.PI; tip.scale.z = 0.01; tip.position.y = -2.1; ban.add(tip);
    ban.position.set(x * 1.0, 3.9, -E + 0.08); ban.scale.setScalar(1); scene.add(ban);
  }

  // ---------- Squelette ----------
  const skeleton = makeSkeleton(); skeleton.position.set(4, 0, 6); skeleton.rotation.y = 2.2;
  scene.add(skeleton); blocked.add(key(cellOf(4), cellOf(6)));

  // ---------- Barils, caisses, gravats ----------
  for (const [x, z, s] of [[-13.4, 12.6, 1], [-13.4, 10.6, 0.9], [-12.2, 13.6, 1.05], [13.2, 13, 1], [13.4, -3, 0.95]]) {
    const b = makeBarrel(); b.position.set(x, 0, z); b.scale.setScalar(s); scene.add(b);
    blocked.add(key(cellOf(x), cellOf(z)));
  }
  const crate = shadowed(new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.2, 1.2), flat(0x5a3d22)));
  crate.position.set(-13.2, 0.6, -1.2); crate.rotation.y = 0.3; scene.add(crate); blocked.add(key(cellOf(-13.2), cellOf(-1.2)));
  const crate2 = crate.clone(); crate2.scale.setScalar(0.7); crate2.position.set(-13.3, 1.5, -1.0); crate2.rotation.y = -0.4; scene.add(crate2);

  const r = rng(7), rubbleMat = flat(0x6c6878, 0.95);
  for (let i = 0; i < 36; i++) {
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.1 + r() * 0.22, 0), rubbleMat);
    const side = r() < 0.5, along = (r() - 0.5) * 26;
    m.position.set(side ? (r() < .5 ? -1 : 1) * (12.5 + r() * 2) : along, 0.08, side ? along : (r() < .5 ? -1 : 1) * (12.5 + r() * 2));
    m.rotation.set(r() * 3, r() * 3, r() * 3); m.scale.y = 0.6; scene.add(shadowed(m));
  }

  // ---------- Poussières en suspension ----------
  const N = 260, pos = new Float32Array(N * 3), rr = rng(99);
  for (let i = 0; i < N; i++) { pos[i * 3] = (rr() - .5) * 28; pos[i * 3 + 1] = rr() * 5.5; pos[i * 3 + 2] = (rr() - .5) * 28; }
  const dustGeo = new THREE.BufferGeometry(); dustGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0xffd9a0, map: glowTex, size: 0.09, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  scene.add(dust);

  // ---------- Éclairage d'ambiance ----------
  scene.add(new THREE.HemisphereLight(0x7f8fc8, 0x3a2c22, 1.7));
  const altarGlow = new THREE.PointLight(0x8fa0ff, 14, 0, 2); altarGlow.position.set(0, 4.2, -9.5); scene.add(altarGlow);
  scene.background = new THREE.Color(0x07060a);
  scene.fog = new THREE.Fog(0x090812, 12, 44);

  function update(t) {
    for (const f of flames) {
      const k = 0.8 + 0.12 * Math.sin(t * 9 + f.phase) + 0.07 * Math.sin(t * 23 + f.phase * 3) + 0.05 * Math.sin(t * 41 + f.phase * 7);
      if (f.light) f.light.intensity = f.base * k;
      f.mesh.scale.set(0.9 + (k - 0.8) * 1.5, 0.8 + k * 0.4, 0.9 + (k - 0.8) * 1.5);
      if (f.core) f.core.scale.setScalar(0.8 + k * 0.3);
      if (f.sprite) f.sprite.scale.setScalar(1.0 + k * 0.5);
    }
    const p = dustGeo.attributes.position;
    for (let i = 0; i < N; i++) {
      p.array[i * 3 + 1] += 0.002 + 0.001 * Math.sin(t + i);
      p.array[i * 3] += 0.0015 * Math.sin(t * 0.5 + i * 1.7);
      if (p.array[i * 3 + 1] > 5.6) p.array[i * 3 + 1] = 0.1;
    }
    p.needsUpdate = true;
  }

  return {
    floor, update,
    isBlocked: (x, z) => blocked.has(key(cellOf(x), cellOf(z))),
    dispose() { disposables.forEach((d) => d.dispose()); },
  };
}
