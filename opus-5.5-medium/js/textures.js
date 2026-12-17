// Procedural textures (color + normal maps) drawn on canvases.
import * as THREE from 'three';

export function rng(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return [c, c.getContext('2d', { willReadFrequently: true })];
}

// Draw a block with a stepped bevel into the height canvas.
function bevelBlock(h, x, y, w, hh, steps, base) {
  for (let i = 0; i < steps; i++) { // stepped bevel
    const v = Math.round(base * (0.45 + 0.55 * (i + 1) / steps));
    h.fillStyle = `rgb(${v},${v},${v})`;
    const r = Math.min(6, w / 4, hh / 4);
    roundRect(h, x + i * 0.9, y + i * 0.9, w - i * 1.8, hh - i * 1.8, Math.max(1, r - i));
    h.fill();
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// Add noise to both canvases and build a normal map from the height canvas.
function finish(colorCtx, heightCtx, size, rand, { noise = 18, hNoise = 10, strength = 2.2 } = {}) {
  const col = colorCtx.getImageData(0, 0, size, size);
  const hei = heightCtx.getImageData(0, 0, size, size);
  const hd = new Float32Array(size * size);
  for (let i = 0; i < size * size; i++) {
    const n = (rand() - 0.5);
    const k = i * 4;
    col.data[k] = clamp(col.data[k] + n * noise);
    col.data[k + 1] = clamp(col.data[k + 1] + n * noise);
    col.data[k + 2] = clamp(col.data[k + 2] + n * noise);
    hd[i] = (hei.data[k] + (rand() - 0.5) * hNoise) / 255;
  }
  colorCtx.putImageData(col, 0, 0);

  const [nc, nctx] = canvas(size);
  const nimg = nctx.createImageData(size, size);
  const at = (x, y) => hd[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (at(x - 1, y) - at(x + 1, y)) * strength;
      const dy = (at(x, y - 1) - at(x, y + 1)) * strength;
      const l = Math.hypot(dx, dy, 1);
      const k = (y * size + x) * 4;
      nimg.data[k] = (dx / l * 0.5 + 0.5) * 255;
      nimg.data[k + 1] = (-dy / l * 0.5 + 0.5) * 255; // flip Y for OpenGL convention
      nimg.data[k + 2] = (1 / l * 0.5 + 0.5) * 255;
      nimg.data[k + 3] = 255;
    }
  }
  nctx.putImageData(nimg, 0, 0);
  return nc;
}
const clamp = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);

function toTex(c, srgb, repeat = 1) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Irregular stone bricks (cartoon, blue-grey).
export function stoneWall({ size = 512, seed = 7, rows = 6, tint = [92, 98, 118] } = {}) {
  const rand = rng(seed);
  const [cc, c] = canvas(size);
  const [hc, h] = canvas(size);
  c.fillStyle = '#1b1c24'; c.fillRect(0, 0, size, size);
  h.fillStyle = '#000'; h.fillRect(0, 0, size, size);
  const rowH = size / rows;
  for (let r = 0; r < rows; r++) {
    let x = -rand() * 60;
    while (x < size) {
      const w = 60 + rand() * 70;
      const gap = 4;
      const shade = 0.75 + rand() * 0.4;
      const warm = rand() * 10;
      const col = tint.map((v, i) => Math.round(v * shade + (i === 0 ? warm : 0)));
      const draw = (ox) => {
        const bx = x + ox + gap / 2, by = r * rowH + gap / 2, bw = w - gap, bh = rowH - gap;
        c.fillStyle = `rgb(${col})`;
        roundRect(c, bx, by, bw, bh, 7); c.fill();
        // top highlight, bottom shade -> cartoon look
        const grad = c.createLinearGradient(0, by, 0, by + bh);
        grad.addColorStop(0, 'rgba(255,255,255,0.10)'); grad.addColorStop(0.5, 'rgba(255,255,255,0)'); grad.addColorStop(1, 'rgba(0,0,0,0.18)');
        c.fillStyle = grad; roundRect(c, bx, by, bw, bh, 7); c.fill();
        // moss / stains
        if (rand() < 0.25) {
          c.fillStyle = `rgba(70,95,60,${0.15 + rand() * 0.2})`;
          c.beginPath(); c.ellipse(bx + rand() * bw, by + bh, 10 + rand() * 20, 6 + rand() * 8, 0, 0, Math.PI * 2); c.fill();
        }
        bevelBlock(h, bx, by, bw, bh, 10, 200 + rand() * 55);
        // cracks
        if (rand() < 0.3) {
          c.strokeStyle = 'rgba(10,10,16,0.55)'; c.lineWidth = 1.5;
          h.strokeStyle = 'rgb(60,60,60)'; h.lineWidth = 2;
          let px = bx + rand() * bw, py = by + 4;
          c.beginPath(); h.beginPath(); c.moveTo(px, py); h.moveTo(px, py);
          for (let i = 0; i < 4; i++) { px += (rand() - 0.5) * 18; py += bh / 5; c.lineTo(px, py); h.lineTo(px, py); }
          c.stroke(); h.stroke();
        }
      };
      draw(0);
      if (x + w > size) draw(-size); // wrap for tiling
      if (x < 0) draw(size);
      x += w;
    }
  }
  const n = finish(c, h, size, rand, { noise: 16, strength: 3.0 });
  return { map: toTex(cc, true), normalMap: toTex(n, false), heightCanvas: hc };
}

// Large floor flagstones.
export function floorTiles({ size = 512, seed = 21 } = {}) {
  const rand = rng(seed);
  const [cc, c] = canvas(size);
  const [hc, h] = canvas(size);
  c.fillStyle = '#16151b'; c.fillRect(0, 0, size, size);
  h.fillStyle = '#000'; h.fillRect(0, 0, size, size);
  const n = 2, s = size / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const shade = 0.8 + rand() * 0.3;
    const col = [78, 74, 82].map((v) => Math.round(v * shade));
    const bx = i * s + 4, by = j * s + 4, bw = s - 8, bh = s - 8;
    c.fillStyle = `rgb(${col})`; roundRect(c, bx, by, bw, bh, 10); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.05)'; roundRect(c, bx + 6, by + 6, bw - 12, bh - 12, 8); c.fill();
    bevelBlock(h, bx, by, bw, bh, 10, 220 + rand() * 35);
    for (let k = 0; k < 2; k++) if (rand() < 0.6) {
      c.strokeStyle = 'rgba(8,8,12,0.6)'; c.lineWidth = 1.5; h.strokeStyle = 'rgb(80,80,80)'; h.lineWidth = 2;
      let px = bx + rand() * bw, py = by + rand() * bh;
      c.beginPath(); h.beginPath(); c.moveTo(px, py); h.moveTo(px, py);
      for (let q = 0; q < 5; q++) { px += (rand() - 0.5) * 40; py += (rand() - 0.5) * 40; c.lineTo(px, py); h.lineTo(px, py); }
      c.stroke(); h.stroke();
    }
  }
  const nm = finish(c, h, size, rand, { noise: 14, strength: 2.4 });
  return { map: toTex(cc, true), normalMap: toTex(nm, false) };
}

// Wood planks (for torches, beams, doors).
export function wood({ size = 256, seed = 3 } = {}) {
  const rand = rng(seed);
  const [cc, c] = canvas(size);
  c.fillStyle = '#4a2f1d'; c.fillRect(0, 0, size, size);
  for (let i = 0; i < 60; i++) {
    c.strokeStyle = `rgba(${30 + rand() * 40},${18 + rand() * 20},${10},${0.3 + rand() * 0.4})`;
    c.lineWidth = 1 + rand() * 3;
    const y = rand() * size;
    c.beginPath(); c.moveTo(0, y);
    c.bezierCurveTo(size * 0.3, y + (rand() - 0.5) * 12, size * 0.6, y + (rand() - 0.5) * 12, size, y);
    c.stroke();
  }
  return { map: toTex(cc, true) };
}

// Soft radial glow sprite.
export function glowTexture(inner = 'rgba(255,255,255,1)', mid = 'rgba(255,255,255,0.25)') {
  const [cc, c] = canvas(128);
  const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, inner);
  g.addColorStop(0.25, mid);
  g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(cc);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
