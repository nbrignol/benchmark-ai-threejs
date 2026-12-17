// Low-poly procedural stonework: relief walls and floor slabs.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash3(x, y, z) {
  const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return h - Math.floor(h);
}

const _v = new THREE.Vector3();
const _c = new THREE.Color();

/**
 * One rough stone: a box whose corners are pushed around deterministically
 * (hash of world position, so shared corners stay welded), with a vertex colour.
 */
function block(w, h, d, matrix, color, jitter) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.deleteAttribute('uv');
  g.applyMatrix4(matrix);
  const p = g.attributes.position;
  const cols = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    _v.fromBufferAttribute(p, i);
    const kx = Math.round(_v.x * 1000) / 1000, ky = Math.round(_v.y * 1000) / 1000, kz = Math.round(_v.z * 1000) / 1000;
    const a = hash3(kx, ky, kz), b = hash3(ky + 3.1, kz, kx), c = hash3(kz, kx + 7.7, ky);
    _v.x += (a - 0.5) * jitter;
    _v.y += (b - 0.5) * jitter;
    _v.z += (c - 0.5) * jitter;
    p.setXYZ(i, _v.x, _v.y, _v.z);
    const k = 0.9 + 0.2 * a;
    cols[i * 3] = color.r * k;
    cols[i * 3 + 1] = color.g * k;
    cols[i * 3 + 2] = color.b * k;
  }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  g.computeVertexNormals();
  return g;
}

const WALL_PALETTE = ['#6b6670', '#5f5a63', '#746c66', '#57545e', '#6d665f', '#4f4c57', '#7a7270'].map(c => new THREE.Color(c));

/**
 * Fill a rectangular face (local x in [0,width], y in [0,height], z = outward normal)
 * with courses of rough stones, pushed into `out`.
 */
export function stoneFace(out, width, height, matrix, rand, o = {}) {
  const rowMin = o.rowMin ?? 0.36, rowMax = o.rowMax ?? 0.56;
  const wMin = o.wMin ?? 0.45, wMax = o.wMax ?? 0.95;
  const gap = o.gap ?? 0.05, depth = o.depth ?? 0.26, jitter = o.jitter ?? 0.06;
  const palette = o.palette ?? WALL_PALETTE;
  const m = new THREE.Matrix4();
  let y = 0;
  let row = 0;
  while (y < height - 0.05) {
    let rh = rowMin + rand() * (rowMax - rowMin);
    if (height - (y + rh) < rowMin * 0.6) rh = height - y;
    let x = row % 2 ? -rand() * wMin : 0;
    while (x < width - 0.02) {
      let sw = wMin + rand() * (wMax - wMin);
      if (width - (x + sw) < wMin * 0.5) sw = width - x;
      const x0 = Math.max(0, x), x1 = Math.min(width, x + sw);
      const w = x1 - x0 - gap, h = rh - gap;
      if (w > 0.08) {
        const d = depth * (0.75 + rand() * 0.5);
        const cx = (x0 + x1) / 2, cy = y + rh / 2;
        m.makeTranslation(cx, cy, d / 2 - depth * 0.45);
        m.premultiply(matrix);
        const base = palette[Math.floor(rand() * palette.length)];
        _c.copy(base);
        // grime: darker near the floor, slightly lighter up high
        const grime = THREE.MathUtils.clamp(0.72 + (cy / height) * 0.38, 0.7, 1.1);
        _c.multiplyScalar(grime * (0.85 + rand() * 0.3));
        if (rand() < 0.08) _c.lerp(new THREE.Color('#4d5a44'), 0.35); // moss
        out.push(block(w, h, d, m, _c, jitter));
      }
      x += sw;
    }
    y += rh;
    row++;
  }
}

/** Basis matrix for a face whose outward normal is n (horizontal), origin at `origin`. */
export function faceMatrix(origin, n) {
  const up = new THREE.Vector3(0, 1, 0);
  const t = new THREE.Vector3().crossVectors(up, n).normalize();
  const m = new THREE.Matrix4().makeBasis(t, up, n);
  m.setPosition(origin);
  return m;
}

const FLOOR_PALETTE = ['#5c5650', '#544f4c', '#625a52', '#4b4846', '#5a5458'].map(c => new THREE.Color(c));

/** Flagstones for one grid cell centred at (cx, cz), size `size`. */
export function floorCell(out, cx, cz, size, rand, y = 0, flip = false) {
  const split = rand();
  const parts = [];
  const h = size / 2;
  if (split < 0.45) parts.push([cx, cz, size, size]);
  else if (split < 0.75) {
    const horizontal = rand() < 0.5;
    if (horizontal) { parts.push([cx, cz - h / 2, size, h]); parts.push([cx, cz + h / 2, size, h]); }
    else { parts.push([cx - h / 2, cz, h, size]); parts.push([cx + h / 2, cz, h, size]); }
  } else {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push([cx + sx * h / 2, cz + sz * h / 2, h, h]);
  }
  const m = new THREE.Matrix4();
  for (const [x, z, w, d] of parts) {
    const th = 0.14;
    const lift = (rand() - 0.5) * 0.03;
    m.makeTranslation(x, y + (flip ? th / 2 : -th / 2) + lift, z);
    _c.copy(FLOOR_PALETTE[Math.floor(rand() * FLOOR_PALETTE.length)]).multiplyScalar(0.85 + rand() * 0.3);
    out.push(block(w - 0.07, th, d - 0.07, m, _c, 0.035));
  }
}

export function merge(geoms) {
  const g = mergeGeometries(geoms, false);
  geoms.forEach(x => x.dispose());
  return g;
}

export const stoneMaterial = () =>
  new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.92, metalness: 0.0 });

/** Small helper for props: a rough box with flat colour. */
export function roughBox(w, h, d, color, jitter = 0.04, matrix = new THREE.Matrix4()) {
  return block(w, h, d, matrix, new THREE.Color(color), jitter);
}
