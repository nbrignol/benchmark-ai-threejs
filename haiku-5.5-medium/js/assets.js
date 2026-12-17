import * as THREE from 'three';

// ---------- utilitaires ----------

export function rng(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function radialTexture(stops) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [o, col] of stops) grd.addColorStop(o, col);
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

let softTex = null;
export function softTexture() {
  if (!softTex) {
    softTex = radialTexture([
      [0, 'rgba(255,255,255,1)'],
      [0.4, 'rgba(255,255,255,0.55)'],
      [1, 'rgba(255,255,255,0)'],
    ]);
  }
  return softTex;
}

let flameTex = null;
let glowTex = null;
function getFlameTex() {
  if (!flameTex) {
    flameTex = radialTexture([
      [0, 'rgba(255,250,210,1)'],
      [0.25, 'rgba(255,170,60,0.95)'],
      [0.6, 'rgba(255,80,20,0.35)'],
      [1, 'rgba(255,40,0,0)'],
    ]);
  }
  return flameTex;
}
function getGlowTex() {
  if (!glowTex) {
    glowTex = radialTexture([
      [0, 'rgba(255,160,70,0.55)'],
      [1, 'rgba(255,100,30,0)'],
    ]);
  }
  return glowTex;
}

function makeTexture(canvas, repeat, srgb) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------- pierre ----------

// Dessine un mur de blocs avec biseaux clair/sombre : sert de couleur ET de relief (bumpMap).
export function makeStoneCanvas({ size = 512, rows = 5, cols = 4, base = [84, 84, 96], seed = 1 } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d');
  const rand = rng(seed);
  g.fillStyle = '#0c0b10';
  g.fillRect(0, 0, size, size);

  const rowH = size / rows;
  const colW = size / cols;
  const m = Math.max(2, Math.round(size / 96));
  const bev = Math.max(2, Math.round(size / 110));

  const drawBlock = (x, y, col) => {
    g.fillStyle = `rgb(${col[0]},${col[1]},${col[2]})`;
    g.fillRect(x + m, y + m, colW - 2 * m, rowH - 2 * m);
    g.fillStyle = 'rgba(255,240,220,0.16)';
    g.fillRect(x + m, y + m, colW - 2 * m, bev);
    g.fillRect(x + m, y + m, bev, rowH - 2 * m);
    g.fillStyle = 'rgba(0,0,0,0.42)';
    g.fillRect(x + m, y + rowH - m - bev, colW - 2 * m, bev);
    g.fillRect(x + colW - m - bev, y + m, bev, rowH - 2 * m);
    for (let s = 0; s < 6; s++) {
      g.fillStyle = rand() < 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.05)';
      g.beginPath();
      g.arc(x + m + rand() * (colW - 2 * m), y + m + rand() * (rowH - 2 * m), 1 + rand() * size / 120, 0, Math.PI * 2);
      g.fill();
    }
  };

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * colW * 0.5;
    const y = r * rowH;
    for (let k = 0; k < cols; k++) {
      const v = 0.8 + rand() * 0.4;
      const col = base.map((c) => Math.max(0, Math.min(255, Math.round(c * v))));
      const x = k * colW + offset;
      drawBlock(x, y, col);
      drawBlock(x - size, y, col); // gère le retour à la ligne horizontal
    }
  }
  return canvas;
}

export function createStoneMaterial({
  repeat = [1, 1],
  base = [84, 84, 96],
  seed = 1,
  rows = 5,
  cols = 4,
  size = 512,
  bump = 0.035,
  roughness = 0.92,
  flat = false,
} = {}) {
  const canvas = makeStoneCanvas({ size, rows, cols, base, seed });
  return new THREE.MeshStandardMaterial({
    map: makeTexture(canvas, repeat, true),
    bumpMap: makeTexture(canvas, repeat, false),
    bumpScale: bump,
    roughness,
    metalness: 0,
    flatShading: flat,
  });
}

// ---------- torche ----------

export function createTorch({ light = true, shadow = false } = {}) {
  const group = new THREE.Group();
  const iron = new THREE.MeshStandardMaterial({ color: 0x2b2722, roughness: 0.5, metalness: 0.6, flatShading: true });
  const wood = new THREE.MeshStandardMaterial({ color: 0x4d3424, roughness: 0.9, flatShading: true });

  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.5, 0.06), iron);
  plate.position.set(0, 0, 0.03);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.6), iron);
  arm.position.set(0, 0, 0.3);
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.6, 6), wood);
  stick.position.set(0, 0.15, 0.6);
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.07, 0.2, 6, 1, true), iron);
  cup.position.set(0, 0.42, 0.6);
  [plate, arm, stick, cup].forEach((m) => {
    m.castShadow = true;
    group.add(m);
  });

  const flameLocal = new THREE.Vector3(0, 0.62, 0.6);
  const flame = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: getFlameTex(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })
  );
  flame.position.copy(flameLocal);
  flame.scale.set(0.55, 0.8, 1);
  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: getGlowTex(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })
  );
  glow.position.copy(flameLocal);
  glow.scale.set(1.8, 1.8, 1);
  group.add(flame, glow);

  let pl = null;
  if (light) {
    pl = new THREE.PointLight(0xff9440, 6, 9, 2);
    pl.position.set(0, 0.7, 0.7);
    pl.castShadow = shadow;
    if (shadow) {
      pl.shadow.mapSize.set(512, 512);
      pl.shadow.camera.near = 0.1;
      pl.shadow.camera.far = 10;
      pl.shadow.bias = -0.002;
    }
    group.add(pl);
  }

  const base = 6;
  const torch = {
    group,
    light: pl,
    phase: Math.random() * 6,
    flameLocal,
    flamePos(out = new THREE.Vector3()) {
      return group.localToWorld(out.copy(flameLocal));
    },
    update(t) {
      const p = torch.phase;
      const f = 1 + 0.12 * Math.sin(t * 17.3 + p) + 0.08 * Math.sin(t * 29.1 + p * 2.3);
      flame.scale.set(0.55 * f, 0.8 * (0.9 + 0.2 * Math.sin(t * 13 + p)), 1);
      glow.material.opacity = 0.75 + 0.25 * Math.sin(t * 9 + p);
      if (pl) pl.intensity = base * (0.9 + 0.1 * Math.sin(t * 11 + p) + 0.05 * Math.sin(t * 23 + p * 2));
    },
  };
  return torch;
}

// ---------- autel ----------

export function createAltar(stoneMat) {
  const group = new THREE.Group();
  const clothMat = new THREE.MeshStandardMaterial({ color: 0x5b1820, roughness: 0.95, flatShading: true });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xb08d3e, roughness: 0.35, metalness: 0.7, flatShading: true });
  const waxMat = new THREE.MeshStandardMaterial({ color: 0xe8dcc0, roughness: 0.7, flatShading: true });

  const base = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.0, 1.1), stoneMat);
  base.position.y = 0.5;
  const top = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.14, 1.35), stoneMat);
  top.position.y = 1.07;
  const cloth = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.8, 0.04), clothMat);
  cloth.position.set(0, 0.5, -0.57);
  const trim = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.06, 0.06), goldMat);
  trim.position.set(0, 0.92, -0.6);
  [base, top, cloth, trim].forEach((m) => {
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
  });

  const flames = [];
  for (const x of [-0.85, 0.85]) {
    const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.45, 6), waxMat);
    candle.position.set(x, 1.37, 0.2);
    group.add(candle);
    const f = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: getFlameTex(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })
    );
    f.position.set(x, 1.7, 0.2);
    f.scale.set(0.3, 0.42, 1);
    group.add(f);
    flames.push(f);
  }

  return {
    group,
    update(t) {
      flames.forEach((f, k) => {
        const s = 0.42 * (0.9 + 0.15 * Math.sin(t * 15 + k * 2));
        f.scale.set(0.3, s, 1);
      });
    },
  };
}

// ---------- pilier ----------

export function createPillar(stoneMat) {
  const group = new THREE.Group();
  const parts = [
    [new THREE.BoxGeometry(1.4, 0.35, 1.4), 0.175],
    [new THREE.CylinderGeometry(0.42, 0.5, 4.25, 8), 2.475],
    [new THREE.BoxGeometry(1.3, 0.4, 1.3), 4.8],
  ];
  for (const [geo, y] of parts) {
    const m = new THREE.Mesh(geo, stoneMat);
    m.position.y = y;
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
  }
  return group;
}

// ---------- squelette (au sol) ----------

export function createSkeleton() {
  const bone = new THREE.MeshStandardMaterial({ color: 0xcdbf9f, roughness: 0.85, flatShading: true });
  const inner = new THREE.Group();
  const add = (geo, x, y, z) => {
    const m = new THREE.Mesh(geo, bone);
    m.position.set(x, y, z);
    m.castShadow = true;
    inner.add(m);
    return m;
  };

  const skull = add(new THREE.SphereGeometry(0.2, 7, 6), 0, 1.72, 0);
  skull.scale.set(1, 1.15, 1.05);
  add(new THREE.BoxGeometry(0.22, 0.08, 0.16), 0, 1.5, 0.06);
  for (let k = 0; k < 6; k++) add(new THREE.SphereGeometry(0.06, 5, 4), 0, 1.35 - k * 0.12, 0);
  for (let k = 0; k < 4; k++) add(new THREE.BoxGeometry(0.06, 0.05, 0.5), 0, 1.25 - k * 0.13, 0);
  add(new THREE.BoxGeometry(0.3, 0.15, 0.2), 0, 0.75, 0);
  add(new THREE.CylinderGeometry(0.05, 0.04, 0.7, 5), -0.1, 0.35, 0);
  add(new THREE.CylinderGeometry(0.05, 0.04, 0.7, 5), 0.1, 0.35, 0);
  add(new THREE.CylinderGeometry(0.035, 0.03, 0.55, 5), 0, 1.1, 0.32).rotation.x = 0.2;
  add(new THREE.CylinderGeometry(0.035, 0.03, 0.55, 5), 0, 1.1, -0.32).rotation.x = -0.2;

  // allongé sur le dos : l'axe vertical devient l'axe X
  inner.rotation.z = Math.PI / 2;
  inner.position.set(0.9, 0.2, 0);

  const group = new THREE.Group();
  group.add(inner);
  return { group };
}
