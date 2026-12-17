// Textures procédurales générées dans des canvas (aucun fichier image externe).
import * as THREE from 'three';

// ---------- Bruit de valeur simple (fbm) ----------
function makeNoise(seed = 1) {
  const perm = new Uint8Array(512);
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  let s = seed * 9301 + 49297;
  for (let i = 255; i > 0; i--) {
    s = (s * 9301 + 49297) % 233280;
    const j = Math.floor((s / 233280) * (i + 1));
    [p[i], p[j]] = [p[j], p[i]];
  }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  const vals = new Float32Array(256);
  for (let i = 0; i < 256; i++) vals[i] = perm[i] / 255;
  const fade = (t) => t * t * (3 - 2 * t);
  // bruit 2D périodique (period en cellules)
  return function noise(x, y, period = 256) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const x0 = ((xi % period) + period) % period, y0 = ((yi % period) + period) % period;
    const x1 = (x0 + 1) % period, y1 = (y0 + 1) % period;
    const v = (a, b) => vals[perm[(perm[a & 255] + b) & 255]];
    const u = fade(xf), w = fade(yf);
    const a = v(x0, y0) * (1 - u) + v(x1, y0) * u;
    const b = v(x0, y1) * (1 - u) + v(x1, y1) * u;
    return a * (1 - w) + b * w;
  };
}

function fbm(noise, x, y, octaves, basePeriod) {
  let sum = 0, amp = 0.5, freq = 1, norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += amp * noise(x * freq, y * freq, basePeriod * freq);
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

function canvas(size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return c;
}

// Convertit une carte de hauteur (Float32Array) en normal map tileable.
function heightToNormal(height, size, strength = 2) {
  const c = canvas(size);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const h = (x, y) => height[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (h(x + 1, y) - h(x - 1, y)) * strength;
      const dy = (h(x, y + 1) - h(x, y - 1)) * strength;
      let nx = -dx, ny = -dy, nz = 1;
      const l = Math.hypot(nx, ny, nz);
      nx /= l; ny /= l; nz /= l;
      const i = (y * size + x) * 4;
      img.data[i] = (nx * 0.5 + 0.5) * 255;
      img.data[i + 1] = (ny * 0.5 + 0.5) * 255;
      img.data[i + 2] = (nz * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// ---------- Pierre : grain, taches, fissures ----------
export function createStoneTextures(size = 256, seed = 3) {
  const noise = makeNoise(seed);
  const noise2 = makeNoise(seed + 17);
  const height = new Float32Array(size * size);
  const c = canvas(size);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = fbm(noise, (x / size) * 8, (y / size) * 8, 5, 8);
      const m = fbm(noise2, (x / size) * 3, (y / size) * 3, 3, 3);
      // petits trous / grain
      const pit = Math.random() < 0.012 ? -0.25 : 0;
      const hgt = n * 0.8 + m * 0.4 + pit;
      height[y * size + x] = hgt;
      let v = 0.62 + (n - 0.5) * 0.55 + (m - 0.5) * 0.35 + pit * 0.6;
      v = Math.max(0.15, Math.min(1, v));
      // légère teinte : lichen bleuâtre / ocre
      const warm = (m - 0.5) * 0.18;
      const i = (y * size + x) * 4;
      img.data[i] = Math.min(255, v * (232 + warm * 120));
      img.data[i + 1] = Math.min(255, v * (226 + warm * 40));
      img.data[i + 2] = Math.min(255, v * (222 - warm * 90));
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  // fissures fines
  ctx.strokeStyle = 'rgba(30,24,22,0.45)';
  ctx.lineWidth = 1;
  for (let k = 0; k < 7; k++) {
    let x = Math.random() * size, y = Math.random() * size;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0; s < 6; s++) {
      x += (Math.random() - 0.5) * 34;
      y += (Math.random() - 0.5) * 34;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;
  const normalMap = heightToNormal(height, size, 3.2);
  return { map, normalMap };
}

// ---------- Bois : veines verticales ----------
export function createWoodTexture(size = 256) {
  const noise = makeNoise(42);
  const c = canvas(size);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = fbm(noise, (x / size) * 4, (y / size) * 40, 4, 4);
      const grain = Math.sin((x / size) * 60 + n * 10) * 0.5 + 0.5;
      const v = 0.55 + grain * 0.25 + (n - 0.5) * 0.4;
      const i = (y * size + x) * 4;
      img.data[i] = v * 255;
      img.data[i + 1] = v * 215;
      img.data[i + 2] = v * 175;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  // jointures de planches
  ctx.fillStyle = 'rgba(25,15,10,0.6)';
  for (let k = 1; k < 4; k++) ctx.fillRect((k * size) / 4 - 1, 0, 2, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// ---------- Halo radial (lueurs, particules) ----------
export function createGlowTexture(size = 128, inner = 'rgba(255,255,255,1)', mid = 'rgba(255,255,255,0.35)') {
  const c = canvas(size);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner);
  g.addColorStop(0.25, mid);
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------- Anneau (onde de choc) ----------
export function createRingTexture(size = 256) {
  const c = canvas(size);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.30, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.55, 'rgba(255,255,255,0.9)');
  g.addColorStop(0.7, 'rgba(255,255,255,0.35)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------- Bannière : tissu bleu nuit, bordure dorée, emblème gemme ----------
export function createBannerTexture() {
  const w = 128, h = 256;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, w, h);
  // forme en queue d'aronde
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(w, 0);
  ctx.lineTo(w, h);
  ctx.lineTo(w / 2, h * 0.84);
  ctx.lineTo(0, h);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#2b2c6e');
  g.addColorStop(1, '#16163d');
  ctx.fillStyle = g;
  ctx.fill();
  // bordure dorée
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#d6a74e';
  ctx.beginPath();
  ctx.moveTo(8, 6);
  ctx.lineTo(w - 8, 6);
  ctx.lineTo(w - 8, h - 18);
  ctx.lineTo(w / 2, h * 0.84 - 12);
  ctx.lineTo(8, h - 18);
  ctx.closePath();
  ctx.stroke();
  // emblème : château + gemme
  ctx.fillStyle = '#e8c06a';
  const cx = w / 2, cy = 100;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 34);
  ctx.lineTo(cx + 24, cy - 8);
  ctx.lineTo(cx, cy + 34);
  ctx.lineTo(cx - 24, cy - 8);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#b3243d';
  ctx.beginPath();
  ctx.moveTo(cx, cy - 22);
  ctx.lineTo(cx + 14, cy - 6);
  ctx.lineTo(cx, cy + 20);
  ctx.lineTo(cx - 14, cy - 6);
  ctx.closePath();
  ctx.fill();
  // petites étoiles
  ctx.fillStyle = '#e8c06a';
  for (const [x, y] of [[30, 160], [98, 160], [64, 182]]) {
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------- Rosace (vitrail) ----------
export function createRoseWindowTexture(size = 256) {
  const c = canvas(size);
  const ctx = c.getContext('2d');
  const r = size / 2;
  ctx.translate(r, r);
  ctx.fillStyle = '#0a0a14';
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  const colors = ['#5b7cff', '#3fb7d8', '#8b5cf6', '#4f6bd8', '#2fa4c8', '#7a4fe0'];
  for (let ring = 3; ring >= 1; ring--) {
    const rr = (r - 10) * (ring / 3);
    const n = ring * 6;
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, rr, a0 + 0.04, a1 - 0.04);
      ctx.closePath();
      ctx.fillStyle = colors[(i + ring) % colors.length];
      ctx.globalAlpha = 0.85;
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = '#0a0a14';
  ctx.lineWidth = 6;
  for (let ring = 1; ring <= 3; ring++) {
    ctx.beginPath();
    ctx.arc(0, 0, (r - 10) * (ring / 3), 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = '#ffd36e';
  ctx.beginPath();
  ctx.arc(0, 0, 14, 0, Math.PI * 2);
  ctx.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
