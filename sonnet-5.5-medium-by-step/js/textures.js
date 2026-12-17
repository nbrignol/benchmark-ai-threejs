import * as THREE from 'three';

// Petit PRNG déterministe pour des textures reproductibles
function rng(seed) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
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

// Génère les stones une seule fois (rangées irrégulières) pour réutiliser la même disposition
// dans la carte de couleur et la carte de relief.
function layoutStones(size, rand) {
  const stones = [];
  let y = 0;
  while (y < size) {
    const h = Math.min(size - y, 70 + rand() * 60);
    let x = -rand() * 80;
    while (x < size) {
      const w = 70 + rand() * rand() * 220;
      stones.push({ x, y, w, h, tone: rand() });
      x += w;
    }
    y += h;
  }
  return stones;
}

export function makeStoneTextures(size = 1024) {
  const rand = rng(1337);
  const stones = layoutStones(size, rand);
  const gap = 5;

  const color = document.createElement('canvas');
  const height = document.createElement('canvas');
  color.width = color.height = height.width = height.height = size;
  const c = color.getContext('2d');
  const h = height.getContext('2d');

  c.fillStyle = '#0d0a08'; c.fillRect(0, 0, size, size);   // mortier
  h.fillStyle = '#000';    h.fillRect(0, 0, size, size);

  // Dessine chaque pierre aux 9 positions de tuilage pour un raccord parfait
  const offsets = [-size, 0, size];
  for (const s of stones) {
    for (const ox of offsets) for (const oy of offsets) {
      const x = s.x + ox + gap, y = s.y + oy + gap, w = s.w - gap * 2, hh = s.h - gap * 2;
      if (x > size || y > size || x + w < 0 || y + hh < 0) continue;

      // Couleur : gris-brun chaud/froid selon la pierre
      const v = 78 + s.tone * 60;
      const r = v - 4 + (s.tone > .6 ? 8 : 0), g = v, b = v + 6 + (s.tone < .3 ? 8 : 0);
      c.fillStyle = `rgb(${r|0},${g|0},${b|0})`;
      roundRect(c, x, y, w, hh, 14); c.fill();
      // reflet doux en haut
      const grad = c.createLinearGradient(0, y, 0, y + hh);
      grad.addColorStop(0, 'rgba(255,240,210,.14)'); grad.addColorStop(1, 'rgba(0,0,0,.22)');
      c.fillStyle = grad; roundRect(c, x, y, w, hh, 14); c.fill();

      // Relief : couches concentriques de plus en plus claires (bord arrondi)
      for (let i = 0; i < 9; i++) {
        const inset = i * 2.2;
        const k = 40 + i * 24 + s.tone * 18;
        h.fillStyle = `rgb(${k|0},${k|0},${k|0})`;
        roundRect(h, x + inset, y + inset, w - inset * 2, hh - inset * 2, Math.max(2, 14 - inset)); h.fill();
      }
    }
  }

  // Bruit de grain + fissures sur les deux cartes
  const rand2 = rng(42);
  for (let i = 0; i < 26000; i++) {
    const x = rand2() * size, y = rand2() * size, a = rand2() * .09;
    c.fillStyle = rand2() > .5 ? `rgba(0,0,0,${a})` : `rgba(255,235,200,${a * .6})`;
    c.fillRect(x, y, 2 + rand2() * 3, 2 + rand2() * 3);
  }
  c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = 1.5; h.strokeStyle = 'rgba(0,0,0,.5)'; h.lineWidth = 2;
  for (let i = 0; i < 40; i++) {
    let x = rand2() * size, y = rand2() * size;
    c.beginPath(); h.beginPath(); c.moveTo(x, y); h.moveTo(x, y);
    for (let j = 0; j < 5; j++) { x += (rand2() - .5) * 30; y += rand2() * 22; c.lineTo(x, y); h.lineTo(x, y); }
    c.stroke(); h.stroke();
  }

  const mk = (cv, srgb) => {
    const t = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  return { map: mk(color, true), height: mk(height, false) };
}
