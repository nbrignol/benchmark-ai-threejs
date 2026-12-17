import * as THREE from 'three';

// ---------------------------------------------------------------------------
// Donjon : grille 11×11, cellules de 2 unités, centre à l'origine.
// ---------------------------------------------------------------------------
export const GRID = 11;
export const CELL = 2;
export const HALF = (GRID * CELL) / 2; // 11
export const WALL_H = 6.4;

export const cellToWorld = (i, j) => new THREE.Vector3((i - (GRID - 1) / 2) * CELL, 0, (j - (GRID - 1) / 2) * CELL);
export const worldToCell = (x, z) => [
  Math.min(GRID - 1, Math.max(0, Math.floor(x / CELL + GRID / 2))),
  Math.min(GRID - 1, Math.max(0, Math.floor(z / CELL + GRID / 2))),
];

// cellules occupées par des objets (autel, piliers, squelette, caisses)
export const BLOCKED = new Set(['5,1', '2,2', '8,2', '2,8', '8,8', '7,7', '10,10', '10,9', '0,10', '0,9']);
export const isBlocked = (i, j) => BLOCKED.has(i + ',' + j);

// --- petits utilitaires ----------------------------------------------------
let seed = 1337;
const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const rr = (a, b) => a + (b - a) * rnd();

function hash3(x, y, z) {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
}

/** Cube légèrement déformé : donne un aspect « taillé à la main » low poly. */
function roughBox(jitter = 0.07) {
  const g = new THREE.BoxGeometry(1, 1, 1);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = (n) => (hash3(x * 2 + n, y * 2 + n * 3, z * 2 - n) - 0.5) * 2 * jitter;
    p.setXYZ(i, x + k(1), y + k(2), z + k(3));
  }
  g.computeVertexNormals();
  return g;
}

const stoneMat = (opts = {}) => new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0.0, flatShading: true, ...opts });

class Instancer {
  constructor(geo, mat) { this.geo = geo; this.mat = mat; this.items = []; }
  add(pos, scale, color, rot = [0, 0, 0]) { this.items.push({ pos, scale, color, rot }); }
  build(cast = true, receive = true) {
    const m = new THREE.InstancedMesh(this.geo, this.mat, this.items.length);
    const o = new THREE.Object3D(); const c = new THREE.Color();
    this.items.forEach((it, i) => {
      o.position.set(...it.pos); o.scale.set(...it.scale); o.rotation.set(...it.rot); o.updateMatrix();
      m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.set(it.color));
    });
    m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.castShadow = cast; m.receiveShadow = receive;
    return m;
  }
}

function jitterColor(hex, amount = 0.08, sat = 0.04) {
  const c = new THREE.Color(hex); const hsl = {}; c.getHSL(hsl);
  c.setHSL(hsl.h + rr(-sat, sat) * 0.3, Math.max(0, hsl.s + rr(-sat, sat)), Math.min(1, Math.max(0, hsl.l + rr(-amount, amount))));
  return c;
}

// --- textures canvas utilitaires --------------------------------------------
function radialTexture(stops, size = 128) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  const g = cv.getContext('2d');
  const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  stops.forEach(([o, c]) => gr.addColorStop(o, c));
  g.fillStyle = gr; g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// ---------------------------------------------------------------------------
export class Level {
  constructor(sharedUniforms) {
    this.group = new THREE.Group();
    this.uniforms = sharedUniforms;      // { uTime }
    this.flames = [];                    // pour l'animation
    this.torchLights = [];
    this.embers = null;
    this.dust = null;

    this.buildFloor();
    this.buildWalls();
    this.buildCeiling();
    this.buildPillars();
    this.buildAltar();
    this.buildWindow();
    this.buildTorches();
    this.buildSkeleton();
    this.buildProps();
    this.buildBanners();
    this.buildChains();
    this.buildDust();
    this.buildLights();
  }

  // ---- sol -----------------------------------------------------------------
  buildFloor() {
    const base = new THREE.Mesh(new THREE.BoxGeometry(HALF * 2 + 2, 0.4, HALF * 2 + 2), stoneMat({ color: 0x05040a }));
    base.position.y = -0.3; base.receiveShadow = true; this.group.add(base);

    const inst = new Instancer(roughBox(0.025), stoneMat());
    const palette = [0x4a4a5c, 0x434354, 0x52505f, 0x3c3c4d, 0x4d4a58];
    for (let i = 0; i < GRID; i++) for (let j = 0; j < GRID; j++) {
      const c = cellToWorld(i, j);
      // petites dalles 2x2 par cellule pour plus de détail
      for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) {
        const s = CELL / 2 - 0.05;
        const col = jitterColor(palette[Math.floor(rnd() * palette.length)], 0.04, 0.03);
        // damier discret
        if ((i + j) % 2 === 0) col.multiplyScalar(0.92);
        inst.add([c.x + (a - 0.5) * CELL / 2, -0.06 + rr(-0.025, 0.02), c.z + (b - 0.5) * CELL / 2], [s, 0.2, s], col, [0, rr(-0.01, 0.01), 0]);
      }
    }
    this.group.add(inst.build(false, true));
  }

  // ---- murs ----------------------------------------------------------------
  buildWalls() {
    const inst = new Instancer(roughBox(0.06), stoneMat());
    const palette = [0x55546a, 0x4b4a5f, 0x5d5a6c, 0x504d60, 0x625c66];
    const rowH = 0.8;
    const rows = Math.ceil(WALL_H / rowH);
    const place = (side) => {
      for (let r = 0; r < rows; r++) {
        let t = -HALF - 0.5 - (r % 2) * 0.9;
        while (t < HALF + 0.5) {
          const w = rr(1.4, 2.4);
          const h = rowH - 0.04 + rr(-0.05, 0.05);
          const d = rr(0.6, 0.95);
          const col = jitterColor(palette[Math.floor(rnd() * palette.length)], 0.05, 0.03);
          const y = r * rowH + rowH / 2;
          const along = t + w / 2;
          const out = HALF + d / 2 - rr(0.0, 0.12);
          if (side === 0) inst.add([along, y, -out], [w - 0.05, h, d], col);      // nord
          if (side === 1) inst.add([along, y, out], [w - 0.05, h, d], col);       // sud
          if (side === 2) inst.add([-out, y, along], [d, h, w - 0.05], col);      // ouest
          if (side === 3) inst.add([out, y, along], [d, h, w - 0.05], col);       // est
          t += w;
        }
      }
    };
    for (let s = 0; s < 4; s++) place(s);
    this.group.add(inst.build(true, true));

    // fond sombre derrière les pierres (joints)
    const back = new THREE.Mesh(new THREE.BoxGeometry(HALF * 2 + 6, WALL_H + 2, HALF * 2 + 6), new THREE.MeshStandardMaterial({ color: 0x0b0a12, side: THREE.BackSide, roughness: 1 }));
    back.position.y = WALL_H / 2; this.group.add(back);

    // plinthe : bande de pierres plus grosses et sombres au pied des murs
    const plinth = new Instancer(roughBox(0.05), stoneMat());
    for (let t = -HALF + 1; t < HALF; t += 2.0) {
      const col = jitterColor(0x3a394a, 0.04);
      plinth.add([t, 0.2, -HALF + 0.35], [1.9, 0.5, 0.5], col);
      plinth.add([t, 0.2, HALF - 0.35], [1.9, 0.5, 0.5], col);
      plinth.add([-HALF + 0.35, 0.2, t], [0.5, 0.5, 1.9], col);
      plinth.add([HALF - 0.35, 0.2, t], [0.5, 0.5, 1.9], col);
    }
    this.group.add(plinth.build(true, true));
  }

  // ---- plafond voûté en poutres -------------------------------------------------
  buildCeiling() {
    const ceil = new THREE.Mesh(new THREE.BoxGeometry(HALF * 2 + 2, 0.5, HALF * 2 + 2), stoneMat({ color: 0x1a1824 }));
    ceil.position.y = WALL_H + 0.25; ceil.receiveShadow = true; this.group.add(ceil);

    const wood = stoneMat({ color: 0x3a2a22, roughness: 1 });
    for (let k = -4; k <= 4; k += 2) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(HALF * 2, 0.5, 0.55), wood);
      b.position.set(0, WALL_H - 0.15, k * 2.4); b.castShadow = true; b.receiveShadow = true; this.group.add(b);
    }
    for (const x of [-6, 0, 6]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.45, HALF * 2), wood);
      b.position.set(x, WALL_H - 0.55, 0); b.castShadow = true; b.receiveShadow = true; this.group.add(b);
    }
    // arcs en pierre aux angles (voûte stylisée)
    const arcMat = stoneMat({ color: 0x4b4a5f });
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {
      for (let k = 0; k < 5; k++) {
        const t = k / 4;
        const b = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.7, 1.1), arcMat);
        b.position.set(sx * (HALF - 0.9 - t * 1.6), WALL_H - 0.4 - (1 - t) * 0.9, sz * (HALF - 0.9 - t * 1.6));
        b.rotation.y = Math.PI / 4; b.castShadow = true; this.group.add(b);
      }
    });
  }

  // ---- piliers ------------------------------------------------------------------
  buildPillars() {
    const mat = stoneMat({ color: 0x5a586c });
    const dark = stoneMat({ color: 0x45435a });
    [[2, 2], [8, 2], [2, 8], [8, 8]].forEach(([i, j], idx) => {
      const c = cellToWorld(i, j);
      const broken = idx === 3;
      const H = broken ? 3.1 : WALL_H - 0.3;
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.72, H, 8), mat);
      shaft.position.set(c.x, H / 2, c.z); shaft.castShadow = shaft.receiveShadow = true; this.group.add(shaft);
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.45, 1.8), dark);
      base.position.set(c.x, 0.22, c.z); base.rotation.y = Math.PI / 8; base.castShadow = base.receiveShadow = true; this.group.add(base);
      if (!broken) {
        const cap = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.5, 1.9), dark);
        cap.position.set(c.x, WALL_H - 0.55, c.z); cap.rotation.y = Math.PI / 8; cap.castShadow = true; this.group.add(cap);
      } else {
        // sommet cassé + gravats
        const top = new THREE.Mesh(new THREE.DodecahedronGeometry(0.75, 0), mat);
        top.position.set(c.x, 3.15, c.z); top.scale.set(1, 0.45, 1); top.rotation.set(0.2, 0.5, 0.1); top.castShadow = true; this.group.add(top);
        for (let k = 0; k < 8; k++) {
          const r = new THREE.Mesh(new THREE.DodecahedronGeometry(rr(0.18, 0.42), 0), mat);
          const a = rnd() * Math.PI * 2, d = rr(0.9, 2.1);
          r.position.set(c.x + Math.cos(a) * d, 0.15, c.z + Math.sin(a) * d);
          r.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3); r.castShadow = r.receiveShadow = true; this.group.add(r);
        }
      }
    });
  }

  // ---- autel -----------------------------------------------------------------------
  buildAltar() {
    const g = new THREE.Group();
    const c = cellToWorld(5, 1);
    g.position.copy(c);
    const mat = stoneMat({ color: 0x6a6880 });
    const dark = stoneMat({ color: 0x4a485e });
    const add = (geo, m, x, y, z, ry = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = o.receiveShadow = true; g.add(o); return o; };

    add(new THREE.BoxGeometry(3.8, 0.3, 2.8), dark, 0, 0.15, 0.2);
    add(new THREE.BoxGeometry(3.2, 0.3, 2.3), dark, 0, 0.45, 0.1);
    add(new THREE.BoxGeometry(2.4, 1.1, 1.5), mat, 0, 1.15, 0);
    add(new THREE.BoxGeometry(2.8, 0.22, 1.8), mat, 0, 1.82, 0);
    // colonnettes d'angle
    [[-1.0, -0.6], [1.0, -0.6], [-1.0, 0.6], [1.0, 0.6]].forEach(([x, z]) => add(new THREE.CylinderGeometry(0.14, 0.16, 1.1, 6), dark, x * 1.15, 1.15, z * 1.15));
    // symbole gravé : losange lumineux
    const rune = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), new THREE.MeshBasicMaterial({ color: 0xff3a52 }));
    rune.position.set(0, 1.2, 0.77); rune.scale.set(0.8, 1.3, 0.2); g.add(rune);
    this.altarRune = rune;

    // bougies
    const wax = stoneMat({ color: 0xe9dcc0, roughness: 0.8 });
    [[-1.1, 0.45, 0.5], [1.15, 0.5, 0.4], [-0.7, 0.5, -0.4]].forEach(([x, h, z], k) => {
      add(new THREE.CylinderGeometry(0.07, 0.09, h * 0.8, 6), wax, x, 1.93 + h * 0.4, z);
      this.addFlame(g, new THREE.Vector3(x, 1.93 + h * 0.8 + 0.12, z), 0.35 + k * 0.03, 0.55);
    });
    // livre ouvert & calice
    add(new THREE.BoxGeometry(0.7, 0.07, 0.5), stoneMat({ color: 0x5b2a2a }), 0.2, 1.97, 0.1, 0.3);
    add(new THREE.BoxGeometry(0.62, 0.03, 0.42), stoneMat({ color: 0xd8c9a2 }), 0.2, 2.02, 0.1, 0.3);
    add(new THREE.CylinderGeometry(0.16, 0.08, 0.22, 6), stoneMat({ color: 0xb08d3a, metalness: 0.6, roughness: 0.4 }), -0.3, 2.04, 0.25);
    add(new THREE.CylinderGeometry(0.08, 0.1, 0.08, 6), stoneMat({ color: 0xb08d3a, metalness: 0.6, roughness: 0.4 }), -0.3, 1.97, 0.25);

    this.group.add(g);
  }

  // ---- fenêtre ogivale (lumière lunaire) --------------------------------------------
  buildWindow() {
    const z = -HALF + 0.05;
    const shape = new THREE.Shape();
    const w = 1.5, h0 = 2.2, h1 = 1.4;
    shape.moveTo(-w, 0); shape.lineTo(-w, h0);
    shape.quadraticCurveTo(-w, h0 + h1 * 0.9, 0, h0 + h1);
    shape.quadraticCurveTo(w, h0 + h1 * 0.9, w, h0);
    shape.lineTo(w, 0); shape.closePath();
    const glass = new THREE.Mesh(new THREE.ShapeGeometry(shape, 6), new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: `varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `uniform float uTime; varying vec2 vP;
        void main(){
          float g = smoothstep(0.0, 3.6, vP.y);
          vec3 c = mix(vec3(0.20,0.28,0.75), vec3(0.62,0.74,1.0), g);
          float rays = 0.5 + 0.5*sin(vP.x*9.0 + uTime*0.3);
          c += 0.08 * rays;
          gl_FragColor = vec4(c*1.4, 1.0);
        }`,
    }));
    glass.position.set(0, 1.6, z + 0.12);
    this.group.add(glass);

    // meneaux
    const m = stoneMat({ color: 0x3b3a4e });
    const bar = (w, h, x, y) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.18), m); b.position.set(x, 1.6 + y, z + 0.2); b.castShadow = false; this.group.add(b); };
    bar(0.14, 3.6, 0, 1.8); bar(0.14, 3.6, -0.75, 1.5); bar(0.14, 3.6, 0.75, 1.5);
    bar(3.0, 0.14, 0, 1.3); bar(3.0, 0.14, 0, 2.5);
    // encadrement
    const arch = stoneMat({ color: 0x6d6b82 });
    for (let k = 0; k <= 10; k++) {
      const t = k / 10;
      const a = Math.PI * t;
      const px = -Math.cos(a) * (w + 0.18);
      const py = h0 + Math.sin(a) * (h1 + 0.1) * 1.02;
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.35), arch);
      b.position.set(px, 1.6 + py, z + 0.2); b.rotation.z = a - Math.PI / 2; b.castShadow = true; this.group.add(b);
    }
    for (const sx of [-1, 1]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.42, h0, 0.35), arch);
      b.position.set(sx * (w + 0.18), 1.6 + h0 / 2, z + 0.2); this.group.add(b);
    }
    // faisceau de lumière lunaire
    const beamMat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `uniform float uTime; varying vec2 vUv;
        void main(){
          float edge = smoothstep(0.0,0.25,vUv.x)*smoothstep(1.0,0.75,vUv.x);
          float fall = pow(1.0-vUv.y, 1.3);
          float shimmer = 0.75 + 0.25*sin(uTime*0.7 + vUv.x*8.0 + vUv.y*3.0);
          gl_FragColor = vec4(vec3(0.45,0.6,1.0) * edge * fall * shimmer * 0.16, 1.0);
        }`,
    });
    for (const dx of [-0.9, 0, 0.9]) {
      const beam = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 7.5), beamMat);
      beam.position.set(dx * 1.9, 2.4, z + 3.2);
      beam.rotation.set(-0.32, dx * 0.12, 0);
      // le haut du plan (uv.y = 1) doit être côté fenêtre : on retourne l'échelle
      beam.scale.y = -1;
      this.group.add(beam);
    }
  }

  // ---- flammes ------------------------------------------------------------------------
  addFlame(parent, pos, size = 1, intensity = 1) {
    if (!this.flameMat) {
      this.flameMat = new THREE.ShaderMaterial({
        uniforms: this.uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        vertexShader: `uniform float uTime; attribute float aPhase; varying float vH; varying float vPh;
          void main(){
            vH = position.y; vPh = aPhase;
            vec3 p = position;
            float k = smoothstep(0.0, 1.0, p.y);
            p.x += sin(uTime*11.0 + aPhase*6.0 + p.y*5.0) * 0.07 * k;
            p.z += cos(uTime*9.0 + aPhase*4.0 + p.y*4.0) * 0.07 * k;
            p.y *= 1.0 + 0.12*sin(uTime*17.0 + aPhase*10.0);
            gl_Position = projectionMatrix*modelViewMatrix*vec4(p,1.);
          }`,
        fragmentShader: `varying float vH; varying float vPh;
          void main(){
            float t = clamp(vH, 0.0, 1.0);
            vec3 c = mix(vec3(1.0,0.95,0.6), vec3(1.0,0.38,0.06), t);
            float a = (1.0 - t*t) * 0.95;
            gl_FragColor = vec4(c * a * 1.6, a);
          }`,
      });
    }
    const geo = new THREE.ConeGeometry(0.16, 0.6, 6, 1, true);
    geo.translate(0, 0.3, 0);
    const phase = new Float32Array(geo.attributes.position.count).fill(rnd());
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    const f = new THREE.Mesh(geo, this.flameMat);
    f.position.copy(pos); f.scale.setScalar(size);
    parent.add(f);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: Level.glowTex(), color: 0xff8a3a, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.8 * intensity }));
    sprite.position.copy(pos).add(new THREE.Vector3(0, 0.25 * size, 0)); sprite.scale.setScalar(1.6 * size);
    parent.add(sprite);
    this.flames.push({ mesh: f, sprite, base: size, seed: rnd() * 100 });
  }
  static glowTex() {
    if (!Level._glow) Level._glow = radialTexture([[0, 'rgba(255,255,255,1)'], [0.25, 'rgba(255,255,255,0.45)'], [1, 'rgba(255,255,255,0)']]);
    return Level._glow;
  }

  // ---- torches murales ------------------------------------------------------------------
  buildTorches() {
    const metal = stoneMat({ color: 0x2a2a33, metalness: 0.6, roughness: 0.5 });
    const wood = stoneMat({ color: 0x5a3a24 });
    const spots = [
      { p: [-5.4, -HALF], n: [0, 0, 1], shadow: true },
      { p: [5.4, -HALF], n: [0, 0, 1], shadow: true },
      { p: [-HALF, 1], n: [1, 0, 0] },
      { p: [HALF, 1], n: [-1, 0, 0] },
      { p: [-4, HALF], n: [0, 0, -1] },
      { p: [4, HALF], n: [0, 0, -1] },
      { p: [-HALF, 8], n: [1, 0, 0], dark: true },
      { p: [HALF, -6], n: [-1, 0, 0], dark: true },
    ];
    this.torchLights = [];
    spots.forEach((s, idx) => {
      const g = new THREE.Group();
      const n = new THREE.Vector3(...s.n);
      g.position.set(s.p[0], 3.0, s.p[1]).addScaledVector(n, 0.05);
      g.rotation.y = Math.atan2(n.x, n.z);
      // plaque + anneau + manche incliné + coupe
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.7, 0.12), metal); plate.position.set(0, 0, 0.05); g.add(plate);
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 1.0, 6), wood);
      handle.position.set(0, 0.2, 0.3); handle.rotation.x = -0.35; handle.castShadow = true; g.add(handle);
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.11, 0.26, 7), metal);
      cup.position.set(0, 0.7, 0.45); cup.castShadow = true; g.add(cup);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.03, 4, 8), metal);
      ring.position.set(0, -0.05, 0.22); ring.rotation.x = Math.PI / 2; g.add(ring);
      this.addFlame(g, new THREE.Vector3(0, 0.82, 0.45), 1.5, 1.2);

      if (s.dark) { this.group.add(g); return; }   // torche décorative sans lumière (économie GPU)
      const light = new THREE.PointLight(0xffa04a, 26, 20, 1.6);
      light.position.set(0, 1.0, 0.9);
      light.castShadow = !!s.shadow;
      if (s.shadow) { light.shadow.mapSize.set(1024, 1024); light.shadow.bias = -0.002; light.shadow.radius = 4; light.shadow.camera.near = 0.5; light.shadow.camera.far = 24; }
      g.add(light);
      this.torchLights.push({ light, base: 26, seed: idx * 13.37 });
      this.group.add(g);
    });

    // braises montantes
    const N = 120;
    const pos = new Float32Array(N * 3), seeds = new Float32Array(N), src = new Float32Array(N);
    const world = [];
    this.group.children.forEach((c) => { }); // placeholder pour lisibilité
    const torchWorld = spots.map((s) => new THREE.Vector3(s.p[0] + s.n[0] * 0.45, 3.8, s.p[1] + s.n[2] * 0.45));
    for (let i = 0; i < N; i++) { seeds[i] = rnd(); src[i] = i % torchWorld.length; }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    geo.setAttribute('aSrc', new THREE.BufferAttribute(src, 1));
    const flat = new Float32Array(torchWorld.length * 3);
    torchWorld.forEach((v, i) => v.toArray(flat, i * 3));
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime: this.uniforms.uTime, uSrc: { value: torchWorld }, uPx: { value: 1 } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `uniform float uTime; uniform vec3 uSrc[${torchWorld.length}]; attribute float aSeed; attribute float aSrc; varying float vA;
        void main(){
          float life = fract(uTime*0.18 + aSeed);
          vec3 s = uSrc[int(aSrc+0.5)];
          vec3 p = s + vec3(sin(aSeed*40.0 + uTime*1.3)*0.35*life, life*2.6, cos(aSeed*30.0 + uTime*1.1)*0.35*life);
          vA = (1.0-life) * smoothstep(0.0,0.08,life);
          vec4 mv = modelViewMatrix*vec4(p,1.0);
          gl_Position = projectionMatrix*mv;
          gl_PointSize = (0.03 + aSeed*0.05) * 900.0 / -mv.z;
        }`,
      fragmentShader: `varying float vA; void main(){ vec2 d = gl_PointCoord-0.5; float a = smoothstep(0.5,0.0,length(d))*vA; gl_FragColor = vec4(vec3(1.0,0.55,0.15)*a*2.0, a); }`,
    });
    const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; this.group.add(pts);
  }

  // ---- squelette ------------------------------------------------------------------------------
  buildSkeleton() {
    const g = new THREE.Group();
    const c = cellToWorld(7, 7);
    g.position.set(c.x, 0.05, c.z); g.rotation.y = 0.7;
    const bone = stoneMat({ color: 0xd9d0b4, roughness: 0.85 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x07060a, roughness: 1 });
    const add = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0, sc) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); if (sc) o.scale.set(...sc); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
    const boneGeo = (len, r = 0.045) => new THREE.CylinderGeometry(r, r, len, 5);
    const knob = (x, y, z, r = 0.07) => add(new THREE.IcosahedronGeometry(r, 0), bone, x, y, z);

    // crâne
    add(new THREE.IcosahedronGeometry(0.22, 1), bone, 0, 0.2, -1.1, 0, 0, 0, [1, 0.92, 1.1]);
    add(new THREE.BoxGeometry(0.2, 0.09, 0.18), bone, 0, 0.1, -0.95);                 // mâchoire
    add(new THREE.BoxGeometry(0.07, 0.07, 0.05), dark, -0.08, 0.24, -0.9);            // orbites
    add(new THREE.BoxGeometry(0.07, 0.07, 0.05), dark, 0.08, 0.24, -0.9);
    add(new THREE.BoxGeometry(0.04, 0.06, 0.04), dark, 0, 0.17, -0.89);               // nez
    // colonne + cage thoracique
    for (let i = 0; i < 7; i++) knob(0, 0.07, -0.8 + i * 0.16, 0.06);
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.26 - i * 0.015, 0.025, 4, 7, Math.PI), bone);
      rib.position.set(0, 0.08, -0.72 + i * 0.12); rib.rotation.set(Math.PI / 2 - 0.9 * s * 0, 0, s > 0 ? 0 : Math.PI);
      rib.rotation.x = 0; rib.rotation.y = Math.PI / 2; rib.rotation.z = s > 0 ? 0.3 : Math.PI - 0.3;
      rib.castShadow = true; g.add(rib);
    }
    // bassin
    add(new THREE.BoxGeometry(0.5, 0.1, 0.22), bone, 0, 0.07, 0.32);
    // bras (un replié, un étendu)
    add(boneGeo(0.5), bone, -0.45, 0.06, -0.55, 0, 0, Math.PI / 2 - 0.2);
    add(boneGeo(0.45), bone, -0.85, 0.06, -0.35, 0, 0.9, Math.PI / 2);
    knob(-0.2, 0.06, -0.58); knob(-0.7, 0.06, -0.5);
    add(boneGeo(0.5), bone, 0.45, 0.06, -0.55, 0, 0, Math.PI / 2 + 0.3);
    add(boneGeo(0.45), bone, 0.95, 0.06, -0.7, 0, -0.5, Math.PI / 2);
    // jambes
    add(boneGeo(0.7), bone, -0.2, 0.06, 0.75, Math.PI / 2, 0.15, 0);
    add(boneGeo(0.65), bone, -0.3, 0.06, 1.38, Math.PI / 2, -0.2, 0);
    add(boneGeo(0.7), bone, 0.22, 0.06, 0.7, Math.PI / 2, -0.35, 0);
    add(boneGeo(0.6), bone, 0.5, 0.06, 1.25, Math.PI / 2, 0.5, 0);
    knob(-0.18, 0.06, 1.05); knob(0.3, 0.06, 1.0);
    // vieille épée rouillée + écu brisé
    const sword = new THREE.Group();
    sword.add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.03, 1.5), stoneMat({ color: 0x6d6a66, metalness: 0.7, roughness: 0.5 })));
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 0.08), stoneMat({ color: 0x4a3a2a })); guard.position.z = 0.75; sword.add(guard);
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.3, 5), stoneMat({ color: 0x4a2f20 })); hilt.rotation.x = Math.PI / 2; hilt.position.z = 0.95; sword.add(hilt);
    sword.position.set(-1.4, 0.05, 0.2); sword.rotation.y = 0.5; sword.traverse((o) => { o.castShadow = true; }); g.add(sword);
    const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.45, 0.08, 7), stoneMat({ color: 0x6b2030 }));
    shield.position.set(1.4, 0.07, -0.1); shield.rotation.set(0.15, 0, 0.1); shield.castShadow = shield.receiveShadow = true; g.add(shield);
    const boss = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.12, 6), stoneMat({ color: 0xb08d3a, metalness: 0.6, roughness: 0.4 })); boss.position.set(1.4, 0.15, -0.1); g.add(boss);
    this.group.add(g);
  }

  // ---- accessoires ------------------------------------------------------------------------------
  buildProps() {
    const wood = stoneMat({ color: 0x5b3d28, roughness: 1 });
    const band = stoneMat({ color: 0x2c2b33, metalness: 0.6, roughness: 0.5 });
    const add = (geo, m, x, y, z, ry = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = o.receiveShadow = true; this.group.add(o); return o; };

    // caisses et tonneau (coin sud-est / sud-ouest)
    let c = cellToWorld(10, 9); add(new THREE.BoxGeometry(1.5, 1.4, 1.5), wood, c.x, 0.7, c.z, 0.2); add(new THREE.BoxGeometry(1.0, 0.9, 1.0), wood, c.x - 0.1, 1.85, c.z, 0.7);
    c = cellToWorld(10, 10); add(new THREE.CylinderGeometry(0.62, 0.55, 1.4, 8), wood, c.x, 0.7, c.z);
    add(new THREE.CylinderGeometry(0.66, 0.66, 0.1, 8), band, c.x, 0.4, c.z); add(new THREE.CylinderGeometry(0.66, 0.66, 0.1, 8), band, c.x, 1.0, c.z);
    c = cellToWorld(0, 10); add(new THREE.BoxGeometry(1.6, 1.2, 1.4), wood, c.x, 0.6, c.z, -0.15);
    c = cellToWorld(0, 9); add(new THREE.BoxGeometry(1.2, 0.8, 1.2), wood, c.x + 0.1, 0.4, c.z, 0.3);

    // rochers dispersés
    const rock = stoneMat({ color: 0x4a4859 });
    for (let k = 0; k < 24; k++) {
      const side = Math.floor(rnd() * 4);
      const t = rr(-HALF + 1, HALF - 1), d = rr(0.7, 1.6);
      const x = side === 2 ? -HALF + d : side === 3 ? HALF - d : t;
      const z = side === 0 ? -HALF + d : side === 1 ? HALF - d : t;
      const r = new THREE.Mesh(new THREE.DodecahedronGeometry(rr(0.12, 0.38), 0), rock);
      r.position.set(x, 0.1, z); r.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3); r.scale.y = rr(0.5, 0.9);
      r.castShadow = r.receiveShadow = true; this.group.add(r);
    }
  }

  // ---- bannières déchirées ---------------------------------------------------------------------
  buildBanners() {
    const make = (color) => {
      const s = new THREE.Shape();
      s.moveTo(-0.7, 0); s.lineTo(0.7, 0); s.lineTo(0.7, -3.0); s.lineTo(0.35, -2.55); s.lineTo(0.1, -3.2); s.lineTo(-0.2, -2.6); s.lineTo(-0.45, -3.1); s.lineTo(-0.7, -2.4); s.closePath();
      const geo = new THREE.ShapeGeometry(s);
      const m = new THREE.Mesh(geo, stoneMat({ color, side: THREE.DoubleSide, roughness: 1 }));
      m.castShadow = true; m.receiveShadow = true;
      const emblem = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), stoneMat({ color: 0xc8a050, metalness: 0.4 }));
      emblem.scale.set(0.9, 1.3, 0.2); emblem.position.set(0, -1.1, 0.02); m.add(emblem);
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.7, 5), stoneMat({ color: 0x2c2b33, metalness: 0.6 }));
      rod.rotation.z = Math.PI / 2; rod.position.set(0, 0.04, 0.03); m.add(rod);
      return m;
    };
    const spots = [
      [-9.6, -HALF + 0.12, 0, 0x6b1c2c], [9.6, -HALF + 0.12, 0, 0x6b1c2c],
      [-HALF + 0.12, -4, Math.PI / 2, 0x1f2f5f], [HALF - 0.12, 5, -Math.PI / 2, 0x1f2f5f],
      [-HALF + 0.12, 4.5, Math.PI / 2, 0x6b1c2c], [HALF - 0.12, -2.5, -Math.PI / 2, 0x6b1c2c],
    ];
    spots.forEach(([x, z, ry, col]) => { const b = make(col); b.position.set(x, 5.4, z); b.rotation.y = ry; this.group.add(b); });
  }

  // ---- chaînes suspendues ----------------------------------------------------------------------
  buildChains() {
    const link = new THREE.TorusGeometry(0.09, 0.025, 4, 6);
    const mat = stoneMat({ color: 0x2a2a33, metalness: 0.7, roughness: 0.5 });
    const inst = new THREE.InstancedMesh(link, mat, 4 * 12);
    const o = new THREE.Object3D(); let n = 0;
    [[-3.5, 3], [3.5, -2.5], [-7, -3], [7.5, 2]].forEach(([x, z]) => {
      const len = 6 + Math.floor(rnd() * 3);
      for (let i = 0; i < len; i++) {
        o.position.set(x, WALL_H - 0.4 - i * 0.17, z); o.rotation.set(0, i % 2 ? Math.PI / 2 : 0, 0); o.updateMatrix(); inst.setMatrixAt(n++, o.matrix);
      }
    });
    inst.count = n; inst.castShadow = true; this.group.add(inst);
  }

  // ---- poussière flottante ---------------------------------------------------------------------
  buildDust() {
    const N = 260;
    const pos = new Float32Array(N * 3), seeds = new Float32Array(N);
    for (let i = 0; i < N; i++) { pos.set([rr(-HALF + 1, HALF - 1), rr(0.3, WALL_H - 0.6), rr(-HALF + 1, HALF - 1)], i * 3); seeds[i] = rnd(); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `uniform float uTime; attribute float aSeed; varying float vA;
        void main(){
          vec3 p = position;
          p.x += sin(uTime*0.15 + aSeed*30.0)*0.8;
          p.y += sin(uTime*0.2 + aSeed*20.0)*0.5;
          p.z += cos(uTime*0.13 + aSeed*25.0)*0.8;
          vec4 mv = modelViewMatrix*vec4(p,1.0);
          gl_Position = projectionMatrix*mv;
          gl_PointSize = (0.012 + aSeed*0.022) * 900.0 / -mv.z;
          vA = 0.25 + 0.25*sin(uTime*0.8 + aSeed*50.0);
        }`,
      fragmentShader: `varying float vA; void main(){ float a = smoothstep(0.5,0.0,length(gl_PointCoord-0.5))*vA; gl_FragColor = vec4(vec3(0.85,0.8,0.95)*a, a); }`,
    });
    const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; this.group.add(pts);
  }

  // ---- lumières d'ambiance --------------------------------------------------------------------
  buildLights() {
    const hemi = new THREE.HemisphereLight(0x8394bd, 0x2a2430, 0.6);
    this.group.add(hemi);
    // lumière lunaire froide venant de la fenêtre
    const moon = new THREE.PointLight(0x7f95ff, 30, 24, 1.6);
    moon.position.set(0, 3.6, -HALF + 2.2);
    this.group.add(moon);
    this.moon = moon;
    // lueur de remplissage faible au centre (lisibilité)
    const fill = new THREE.PointLight(0x9aa4ff, 6, 18, 1.5);
    fill.position.set(0, 5.2, 1);
    this.group.add(fill);
  }

  // ---- animation -----------------------------------------------------------------------------------
  update(t) {
    this.torchLights.forEach((tl) => {
      const n = Math.sin(t * 11 + tl.seed) * 0.5 + Math.sin(t * 23 + tl.seed * 2.1) * 0.3 + Math.sin(t * 5.3 + tl.seed) * 0.4;
      tl.light.intensity = tl.base * (1 + n * 0.12);
    });
    this.flames.forEach((f) => {
      const s = f.base * (1 + Math.sin(t * 14 + f.seed) * 0.08);
      f.sprite.material.opacity = 0.65 + Math.sin(t * 17 + f.seed * 3) * 0.12;
      f.sprite.scale.setScalar(1.7 * s);
    });
    if (this.altarRune) this.altarRune.material.color.setHSL(0.99, 1, 0.5 + 0.15 * Math.sin(t * 2));
  }
}
