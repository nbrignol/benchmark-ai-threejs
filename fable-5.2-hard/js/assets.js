/* The Lost Castle — assets: every prop of the dungeon, modelled in code.
   Builders return a painted geometry in local space (origin on the floor or on the wall plane,
   front towards +Z) plus the anchors the level needs (flames, gem position…). */
(function () {
  'use strict';
  const LC = window.LC;
  const THREE = window.THREE;
  if (!THREE) return;

  const G = LC.geo;
  const A = (LC.assets = {});
  const H = LC.WALL_H;

  const PAL = (A.PAL = {
    stone: 0x878c9b, stoneDark: 0x626777, stoneLight: 0xa1a5b2, stoneWarm: 0x8e8a88, mortar: 0x23242e,
    iron: 0x3d414e, ironLight: 0x5d6475, steel: 0x9aa4b5,
    wood: 0x6e4b2e, woodDark: 0x47301f, woodLight: 0x8f6841,
    bone: 0xe8dfc6, boneShade: 0xc2b596, socket: 0x15100d,
    cloth: 0x94181f, clothDark: 0x5b0f16, gold: 0xd8a23c, goldBright: 0xf4cc63,
    wax: 0xebe2c8, soot: 0x2a211a,
  });

  const part = G.part;

  /* ------------------------------------------------------------------ torch */
  /** Wall torch. Origin on the wall plane, at bracket height. */
  A.torch = function () {
    const p = [
      part(G.box(0.16, 0.38, 0.04), PAL.iron, { z: 0.02 }),
      part(G.box(0.05, 0.05, 0.3), PAL.iron, { y: -0.08, z: 0.17 }),
      part(G.cyl(0.078, 0.078, 0.05, 6), PAL.ironLight, { y: -0.06, z: 0.3 }),
      part(G.cyl(0.032, 0.044, 0.55, 6), PAL.wood, { y: 0.02, z: 0.31, rx: 0.22 }),
      part(G.cyl(0.08, 0.052, 0.15, 6), PAL.soot, { y: 0.31, z: 0.375, rx: 0.22 }),
    ];
    return { geo: G.merge(p), flame: [0, 0.37, 0.39] };
  };

  /* ----------------------------------------------------------------- pillar */
  A.pillar = function () {
    const shaftH = H - 0.84;
    const p = [
      part(G.box(0.98, 0.26, 0.98), PAL.stoneDark, { y: 0.13 }),
      part(G.box(0.82, 0.14, 0.82), PAL.stone, { y: 0.33 }),
      part(G.cyl(0.33, 0.37, shaftH, 8), PAL.stone, { y: 0.4 + shaftH / 2 }, 0.1),
      part(G.cyl(0.41, 0.41, 0.1, 8), PAL.stoneLight, { y: 0.47 }),
      part(G.cyl(0.38, 0.38, 0.1, 8), PAL.stoneLight, { y: H - 0.52 }),
      part(G.box(0.82, 0.14, 0.82), PAL.stone, { y: H - 0.37 }),
      part(G.box(1.02, 0.3, 1.02), PAL.stoneDark, { y: H - 0.15 }),
    ];
    return G.merge(p);
  };

  /* ------------------------------------------------------------------- arch */
  /** Doorway. You walk through along Z; the arch spans X across one cell. */
  A.arch = function () {
    const spring = 2.2, r = 0.74, depth = 0.6;
    const p = [];
    for (const s of [-1, 1]) {
      p.push(part(G.box(0.27, spring, depth), PAL.stone, { x: s * 0.865, y: spring / 2 }));
      p.push(part(G.box(0.36, 0.3, depth + 0.1), PAL.stoneDark, { x: s * 0.84, y: 0.15 }));
      p.push(part(G.box(0.34, 0.14, depth + 0.08), PAL.stoneLight, { x: s * 0.85, y: spring - 0.05 }));
    }
    const shape = new THREE.Shape();
    shape.moveTo(-1, spring);
    shape.lineTo(-r, spring);
    shape.absarc(0, spring, r, Math.PI, 0, true);
    shape.lineTo(1, spring);
    shape.lineTo(1, H);
    shape.lineTo(-1, H);
    shape.closePath();
    const panel = new THREE.ExtrudeGeometry(shape, { depth: depth - 0.1, bevelEnabled: false, curveSegments: 5 });
    p.push(part(panel, PAL.stoneDark, { z: -(depth - 0.1) / 2 }));
    const n = 7;
    for (let k = 0; k < n; k++) {
      const a = (Math.PI * (k + 0.5)) / n;
      const key = k === 3;
      p.push(
        part(G.box(0.37, key ? 0.4 : 0.3, depth + (key ? 0.12 : 0.04)), key ? PAL.stoneLight : PAL.stone, {
          x: Math.cos(a) * (r + (key ? 0.19 : 0.15)),
          y: spring + Math.sin(a) * (r + (key ? 0.19 : 0.15)),
          rz: a - Math.PI / 2,
        }, 0.1)
      );
    }
    return G.merge(p);
  };

  /* ------------------------------------------------------------------ altar */
  /** Altar on its dais (three cells wide) with two candelabra. Origin: floor, centre of the altar cell. */
  A.altar = function () {
    const p = [];
    const flames = [];
    p.push(part(G.box(5.8, 0.22, 1.9), PAL.stoneDark, { y: 0.11 }));
    p.push(part(G.box(2.5, 0.14, 1.5), PAL.stone, { y: 0.29, z: 0.1 }));
    p.push(part(G.box(1.9, 0.16, 1.0), PAL.stoneLight, { y: 0.44 }));
    p.push(part(G.box(1.6, 0.72, 0.78), PAL.stone, { y: 0.88 }));
    for (const x of [-0.5, 0, 0.5]) p.push(part(G.box(0.38, 0.46, 0.04), PAL.stoneDark, { x, y: 0.88, z: 0.385 }));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.push(part(G.box(0.13, 0.72, 0.13), PAL.stoneLight, { x: sx * 0.76, y: 0.88, z: sz * 0.36 }));
    p.push(part(G.box(1.96, 0.15, 1.08), PAL.stoneLight, { y: 1.315 }));
    const top = 1.39;
    // cloth runner with a gold-trimmed flap
    p.push(part(G.box(0.62, 0.025, 1.12), PAL.cloth, { y: top + 0.012 }, 0.04));
    p.push(part(G.box(0.62, 0.42, 0.025), PAL.cloth, { y: top - 0.2, z: 0.56 }, 0.04));
    p.push(part(G.box(0.62, 0.045, 0.032), PAL.gold, { y: top - 0.4, z: 0.562 }));
    p.push(part(G.box(0.15, 0.15, 0.03), PAL.goldBright, { y: top - 0.19, z: 0.578, rz: Math.PI / 4 }));
    // candles
    for (const x of [-0.74, 0.74]) {
      p.push(part(G.cyl(0.085, 0.1, 0.035, 6), PAL.gold, { x, y: top + 0.018 }));
      p.push(part(G.cyl(0.042, 0.046, 0.24, 6), PAL.wax, { x, y: top + 0.155 }));
      flames.push([x, top + 0.28, 0]);
    }
    // chalice and book
    p.push(part(G.lathe([[0.075, 0], [0.07, 0.015], [0.018, 0.035], [0.018, 0.12], [0.075, 0.16], [0.092, 0.25]], 7), PAL.goldBright, { x: 0.4, y: top, z: 0.18 }));
    p.push(part(G.box(0.32, 0.05, 0.23), PAL.clothDark, { x: -0.38, y: top + 0.025, z: 0.16, ry: 0.3 }));
    p.push(part(G.box(0.28, 0.03, 0.2), PAL.wax, { x: -0.38, y: top + 0.062, z: 0.16, ry: 0.3 }));

    // candelabra on both sides of the dais
    for (const s of [-1, 1]) {
      const x = s * 2.05, y0 = 0.22;
      p.push(part(G.cyl(0.2, 0.25, 0.07, 7), PAL.iron, { x, y: y0 + 0.035 }));
      p.push(part(G.cyl(0.028, 0.034, 1.36, 6), PAL.iron, { x, y: y0 + 0.07 + 0.68 }));
      p.push(part(G.ico(0.065), PAL.ironLight, { x, y: y0 + 0.75 }));
      p.push(part(G.box(0.56, 0.035, 0.035), PAL.iron, { x, y: y0 + 1.42 }));
      for (const dx of [-0.26, 0, 0.26]) {
        const lift = dx === 0 ? 0.1 : 0;
        if (lift) p.push(part(G.cyl(0.02, 0.02, 0.1, 5), PAL.iron, { x, y: y0 + 1.47 }));
        p.push(part(G.cyl(0.06, 0.035, 0.035, 6), PAL.ironLight, { x: x + dx, y: y0 + 1.45 + lift }));
        p.push(part(G.cyl(0.03, 0.033, 0.17, 5), PAL.wax, { x: x + dx, y: y0 + 1.55 + lift }));
        flames.push([x + dx, y0 + 1.645 + lift, 0]);
      }
    }
    return { geo: G.merge(p), flames, gem: [0, 2.02, 0.05] };
  };

  /* --------------------------------------------------------------- skeleton */
  /** A fallen knight, lying on his back along X (head towards -X), sword and shield beside him. */
  A.skeleton = function () {
    const p = [];
    const B = PAL.bone, BS = PAL.boneShade;
    const bone = (a, b, r, r2) => {
      p.push(part(G.limb(a, b, r, 5, r2), B, null, 0.05));
      p.push(part(G.ico(r * 1.55), BS, { x: a[0], y: a[1], z: a[2] }));
      p.push(part(G.ico(r * 1.45), BS, { x: b[0], y: b[1], z: b[2] }));
    };
    // skull, tilted so the face looks up and a little towards the room
    p.push(part(G.ico(0.15, 1), B, { x: -0.8, y: 0.15, sx: 1.14, sy: 0.96, sz: 0.94 }, 0.05));
    p.push(part(G.box(0.1, 0.075, 0.17), BS, { x: -0.63, y: 0.095, rz: -0.3 }));
    for (const z of [-0.062, 0.062]) p.push(part(G.box(0.07, 0.04, 0.06), PAL.socket, { x: -0.81, y: 0.283, z, rz: 0.08 }, 0));
    p.push(part(G.box(0.035, 0.03, 0.03), PAL.socket, { x: -0.72, y: 0.272 }, 0));
    for (let i = -2; i <= 2; i++) p.push(part(G.box(0.02, 0.03, 0.022), B, { x: -0.655, y: 0.165, z: i * 0.03 }, 0));
    // spine and ribcage
    for (let i = 0; i < 8; i++) p.push(part(G.box(0.075, 0.06, 0.085), BS, { x: -0.52 + i * 0.097, y: 0.055, z: Math.sin(i * 1.7) * 0.012 }));
    for (let i = 0; i < 5; i++) {
      const r = 0.155 - Math.abs(i - 1.5) * 0.014;
      p.push(part(G.torus(r, 0.017, 4, 7, Math.PI), B, { x: -0.44 + i * 0.088, y: 0.04, ry: Math.PI / 2, sy: 0.78 }, 0.04));
    }
    p.push(part(G.box(0.3, 0.022, 0.045), BS, { x: -0.27, y: 0.158 }));
    p.push(part(G.box(0.05, 0.03, 0.42), B, { x: -0.5, y: 0.1 }));
    // pelvis
    p.push(part(G.box(0.11, 0.09, 0.3), B, { x: 0.27, y: 0.07 }));
    for (const z of [-0.15, 0.15]) p.push(part(G.ico(0.075), BS, { x: 0.27, y: 0.075, z }));
    // arms: the right one reaches out, the left one rests along the body
    bone([-0.48, 0.08, 0.2], [-0.2, 0.05, 0.46], 0.022);
    bone([-0.2, 0.05, 0.46], [0.16, 0.04, 0.64], 0.019);
    p.push(part(G.box(0.1, 0.022, 0.075), B, { x: 0.23, y: 0.035, z: 0.67, ry: -0.4 }));
    bone([-0.48, 0.08, -0.2], [-0.14, 0.05, -0.31], 0.022);
    bone([-0.14, 0.05, -0.31], [0.14, 0.04, -0.22], 0.019);
    p.push(part(G.box(0.1, 0.022, 0.075), B, { x: 0.2, y: 0.035, z: -0.2, ry: 0.3 }));
    // legs: one straight, one with the knee up
    bone([0.29, 0.07, 0.12], [0.7, 0.06, 0.2], 0.03, 0.026);
    bone([0.7, 0.06, 0.2], [1.08, 0.05, 0.17], 0.024, 0.02);
    p.push(part(G.box(0.05, 0.15, 0.07), B, { x: 1.1, y: 0.1, z: 0.17, rz: -0.2 }));
    bone([0.29, 0.07, -0.12], [0.62, 0.24, -0.28], 0.03, 0.026);
    bone([0.62, 0.24, -0.28], [0.92, 0.05, -0.42], 0.024, 0.02);
    p.push(part(G.box(0.15, 0.04, 0.07), B, { x: 0.99, y: 0.04, z: -0.45, ry: 0.3 }));
    // sword
    const sw = [];
    sw.push(part(G.box(0.8, 0.014, 0.065), PAL.steel, { x: 0.42 }));
    sw.push(part(G.box(0.1, 0.014, 0.045), PAL.steel, { x: 0.86, ry: Math.PI / 4, sx: 0.6 }));
    sw.push(part(G.box(0.045, 0.035, 0.26), PAL.gold, {}));
    sw.push(part(G.cyl(0.018, 0.018, 0.17, 5), PAL.woodDark, { x: -0.1, rz: Math.PI / 2 }));
    sw.push(part(G.ico(0.032), PAL.gold, { x: -0.2 }));
    p.push(G.xf(G.merge(sw), { x: 0.38, y: 0.03, z: 0.78, ry: -0.22 }));
    // round shield
    const sh = [];
    sh.push(part(G.cyl(0.36, 0.36, 0.03, 10), PAL.iron, {}));
    sh.push(part(G.cyl(0.33, 0.33, 0.045, 10), PAL.wood, { y: 0.01 }, 0.1));
    sh.push(part(G.box(0.66, 0.05, 0.07), PAL.ironLight, { y: 0.012 }));
    sh.push(part(G.box(0.07, 0.05, 0.66), PAL.ironLight, { y: 0.012 }));
    sh.push(part(G.ico(0.085), PAL.steel, { y: 0.045, sy: 0.7 }));
    p.push(G.xf(G.merge(sh), { x: -0.25, y: 0.07, z: -0.72, rx: -0.14, rz: 0.08 }));
    return G.xf(G.merge(p), { s: 0.92, x: -0.08 });
  };

  /* ---------------------------------------------------------------- barrels */
  function barrel() {
    const p = [
      part(G.lathe([[0.26, 0], [0.33, 0.22], [0.355, 0.45], [0.33, 0.68], [0.26, 0.9]], 9), PAL.wood, null, 0.12),
      part(G.cyl(0.255, 0.255, 0.03, 9), PAL.woodDark, { y: 0.875 }),
      part(G.cyl(0.34, 0.335, 0.055, 9, true), PAL.iron, { y: 0.2 }),
      part(G.cyl(0.335, 0.34, 0.055, 9, true), PAL.iron, { y: 0.7 }),
    ];
    return G.merge(p);
  }
  A.barrels = function (seed) {
    const r = LC.rng(seed);
    const p = [
      G.xf(barrel(), { x: -0.38, z: -0.32, ry: r() * 6 }),
      G.xf(barrel(), { x: 0.4, z: 0.02, ry: r() * 6, s: 1.08 }),
      G.xf(barrel(), { x: -0.12, z: 0.52, ry: r() * 6, s: 0.8 }),
    ];
    return G.merge(p);
  };

  /* ----------------------------------------------------------------- crates */
  function crate(sz) {
    const h = sz / 2, t = 0.085;
    const p = [part(G.box(sz - 0.04, sz - 0.04, sz - 0.04), PAL.woodLight, { y: h }, 0.1)];
    for (const sx of [-1, 1])
      for (const sz2 of [-1, 1]) {
        p.push(part(G.box(t, sz, t), PAL.woodDark, { x: sx * (h - t / 2), y: h, z: sz2 * (h - t / 2) }));
      }
    for (const sy of [0, 1])
      for (const s of [-1, 1]) {
        p.push(part(G.box(sz, t, t), PAL.woodDark, { y: sy ? sz - t / 2 : t / 2, z: s * (h - t / 2) }));
        p.push(part(G.box(t, t, sz), PAL.woodDark, { y: sy ? sz - t / 2 : t / 2, x: s * (h - t / 2) }));
      }
    p.push(part(G.box(sz * 1.2, t * 0.9, 0.03), PAL.wood, { y: h, z: h - 0.005, rz: Math.PI / 4 }));
    p.push(part(G.box(0.03, t * 0.9, sz * 1.2), PAL.wood, { y: h, x: h - 0.005, rx: Math.PI / 4 }));
    return G.merge(p);
  }
  A.crates = function (seed) {
    const r = LC.rng(seed);
    const p = [
      G.xf(crate(0.82), { x: -0.22, z: -0.2, ry: r.range(-0.2, 0.2) }),
      G.xf(crate(0.56), { x: 0.48, z: 0.36, ry: r.range(0.3, 0.9) }),
      G.xf(crate(0.5), { x: -0.2, y: 0.82, z: -0.22, ry: r.range(0.2, 0.7) }),
    ];
    return G.merge(p);
  };

  /* ----------------------------------------------------------------- rubble */
  A.rubble = function (seed) {
    const r = LC.rng(seed);
    const p = [];
    const cols = [PAL.stone, PAL.stoneDark, PAL.stoneLight, PAL.stoneWarm];
    const n = 9;
    for (let i = 0; i < n; i++) {
      const size = r.range(0.14, 0.42) * (i < 3 ? 1.25 : 1);
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 0.72;
      p.push(part(G.rock(size, seed * 31 + i), r.pick(cols), { x: Math.cos(a) * d, y: size * 0.42, z: Math.sin(a) * d, ry: r() * 6 }, 0.12));
    }
    p.push(part(G.box(0.7, 0.16, 0.5), PAL.stone, { x: 0.15, y: 0.2, z: -0.1, rx: 0.5, ry: r() * 3, rz: 0.2 }, 0.1));
    return G.merge(p);
  };

  /* ------------------------------------------------------------------ chain */
  /** Hangs down from the origin. */
  A.chain = function (len) {
    const p = [];
    const n = Math.round(len / 0.105);
    for (let i = 0; i < n; i++) {
      p.push(part(G.torus(0.045, 0.014, 4, 6), i % 2 ? PAL.iron : PAL.ironLight, { y: -0.06 - i * 0.105, ry: i % 2 ? Math.PI / 2 : 0, sy: 1.35 }, 0.05));
    }
    p.push(part(G.torus(0.085, 0.02, 4, 8), PAL.iron, { y: -0.09 - n * 0.105 - 0.03, ry: n % 2 ? Math.PI / 2 : 0 }));
    return G.merge(p);
  };

  /* ----------------------------------------------------------------- banner */
  /** Hangs on a wall: origin on the wall plane at the pole. */
  A.banner = function (hex) {
    const p = [];
    p.push(part(G.cyl(0.026, 0.026, 1.16, 6), PAL.woodDark, { z: 0.1, rz: Math.PI / 2 }));
    for (const s of [-1, 1]) {
      p.push(part(G.ico(0.05), PAL.gold, { x: s * 0.6, z: 0.1 }));
      p.push(part(G.box(0.04, 0.04, 0.12), PAL.iron, { x: s * 0.5, z: 0.05 }));
    }
    const sh = new THREE.Shape();
    sh.moveTo(-0.45, 0.02);
    sh.lineTo(0.45, 0.02);
    sh.lineTo(0.45, -1.8);
    sh.lineTo(0, -1.48);
    sh.lineTo(-0.45, -1.8);
    sh.closePath();
    p.push(part(new THREE.ExtrudeGeometry(sh, { depth: 0.03, bevelEnabled: false }), hex || PAL.cloth, { z: 0.075 }, 0.03));
    p.push(part(G.box(0.9, 0.05, 0.036), PAL.gold, { y: -0.16, z: 0.092 }));
    p.push(part(G.box(0.9, 0.03, 0.036), PAL.gold, { y: -1.2, z: 0.092 }));
    // emblem: a gold gem
    p.push(part(G.box(0.26, 0.26, 0.036), PAL.goldBright, { y: -0.68, z: 0.094, rz: Math.PI / 4 }));
    p.push(part(G.box(0.12, 0.12, 0.04), hex || PAL.cloth, { y: -0.68, z: 0.096, rz: Math.PI / 4 }, 0));
    return G.merge(p);
  };

  /* ------------------------------------------------------------------- gate */
  /** Iron-bar door, hinged at the origin, 1.4 m wide along +X. */
  A.gate = function () {
    const p = [];
    for (const x of [0.03, 1.4]) p.push(part(G.box(0.07, 2.35, 0.07), PAL.iron, { x, y: 1.175 }));
    for (const y of [0.14, 1.2, 2.3]) p.push(part(G.box(1.4, 0.06, 0.06), PAL.iron, { x: 0.715, y }));
    for (let i = 1; i <= 6; i++) p.push(part(G.cyl(0.024, 0.024, 2.2, 5), PAL.ironLight, { x: 0.03 + i * 0.196, y: 1.2 }));
    p.push(part(G.box(0.16, 0.22, 0.09), PAL.iron, { x: 1.32, y: 1.2 }));
    for (const y of [0.5, 1.9]) p.push(part(G.cyl(0.045, 0.045, 0.16, 6), PAL.ironLight, { x: 0.03, y }));
    return G.merge(p);
  };

  /* ------------------------------------------------------------------ chest */
  A.chest = function () {
    const p = [];
    p.push(part(G.box(0.92, 0.46, 0.56), PAL.wood, { y: 0.23 }, 0.1));
    for (const x of [-0.36, 0, 0.36]) p.push(part(G.box(0.07, 0.48, 0.58), PAL.iron, { x, y: 0.235 }));
    p.push(part(G.box(0.96, 0.06, 0.6), PAL.woodDark, { y: 0.03 }));
    p.push(part(G.box(0.13, 0.15, 0.04), PAL.goldBright, { y: 0.36, z: 0.295 }));
    // open lid, hinged at the back
    const lid = [];
    lid.push(part(G.box(0.92, 0.1, 0.56), PAL.wood, { y: 0.05, z: 0.28 }, 0.1));
    lid.push(part(G.cyl(0.28, 0.28, 0.92, 7, false), PAL.woodLight, { y: 0.08, z: 0.28, rz: Math.PI / 2, sx: 0.42 }, 0.1));
    for (const x of [-0.36, 0, 0.36]) lid.push(part(G.box(0.07, 0.13, 0.58), PAL.iron, { x, y: 0.06, z: 0.28 }));
    p.push(G.xf(G.merge(lid), { y: 0.46, z: -0.28, rx: -1.15 }));
    // treasure
    p.push(part(G.ico(0.36, 1), PAL.gold, { y: 0.4, sy: 0.3, sz: 0.62, sx: 1.1 }, 0.16));
    const r = LC.rng(77);
    for (let i = 0; i < 14; i++) {
      const onFloor = i > 7;
      p.push(part(G.cyl(0.05, 0.05, 0.014, 6), i % 3 ? PAL.goldBright : PAL.gold, {
        x: onFloor ? r.range(-0.8, 0.8) : r.range(-0.34, 0.34),
        y: onFloor ? 0.012 : 0.5 + r() * 0.03,
        z: onFloor ? r.range(0.4, 0.85) : r.range(-0.16, 0.16),
        rx: onFloor ? 0 : r.range(-0.5, 0.5),
        rz: onFloor ? 0 : r.range(-0.5, 0.5),
      }, 0.03));
    }
    p.push(part(G.lathe([[0.06, 0], [0.055, 0.012], [0.016, 0.03], [0.016, 0.1], [0.065, 0.14], [0.08, 0.21]], 6), PAL.goldBright, { x: 0.62, y: 0.045, z: 0.5, rz: 1.5 }));
    return { geo: G.merge(p), glow: [0, 0.62, 0.05] };
  };

  /* ------------------------------------------------------------------ bench */
  A.bench = function () {
    const p = [];
    p.push(part(G.box(1.55, 0.07, 0.6), PAL.woodLight, { y: 0.43 }, 0.1));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.push(part(G.box(0.08, 0.4, 0.08), PAL.woodDark, { x: sx * 0.68, y: 0.2, z: sz * 0.23 }));
    p.push(part(G.box(1.1, 0.05, 0.5), 0x6f6a55, { x: -0.1, y: 0.49, rz: 0.02 }, 0.08));
    p.push(part(G.box(0.3, 0.08, 0.4), 0x7d775f, { x: -0.55, y: 0.54 }, 0.08));
    return G.merge(p);
  };

  A.bucket = function () {
    const p = [
      part(G.cyl(0.19, 0.15, 0.3, 8, true), PAL.wood, { y: 0.15 }, 0.12),
      part(G.cyl(0.15, 0.15, 0.02, 8), PAL.woodDark, { y: 0.02 }),
      part(G.cyl(0.2, 0.19, 0.04, 8, true), PAL.iron, { y: 0.26 }),
      part(G.torus(0.17, 0.012, 4, 8, Math.PI), PAL.iron, { y: 0.29, rx: 0.5 }),
    ];
    return G.merge(p);
  };

  /* ---------------------------------------------------------------- candles */
  A.candles = function (seed) {
    const r = LC.rng(seed);
    const p = [];
    const flames = [];
    const n = 3 + Math.floor(r() * 2);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + r(), d = i ? r.range(0.1, 0.2) : 0;
      const x = Math.cos(a) * d, z = Math.sin(a) * d, h = r.range(0.09, 0.3), rad = r.range(0.03, 0.045);
      p.push(part(G.cyl(rad * 1.9, rad * 2.3, 0.016, 6), PAL.wax, { x, y: 0.008, z }));
      p.push(part(G.cyl(rad * 0.92, rad, h, 6), PAL.wax, { x, y: h / 2, z }, 0.04));
      flames.push([x, h + 0.02, z]);
    }
    return { geo: G.merge(p), flames };
  };

  /* ----------------------------------------------------------------- window */
  /** Gothic window. Origin: centre of the sill on the wall plane. Returns the stone frame and the glowing glass. */
  A.window = function () {
    const p = [];
    const w = 0.62, straight = 1.1, tip = 2.0;
    p.push(part(G.box(1.7, 0.16, 0.34), PAL.stoneLight, { y: -0.08, z: 0.12 }));
    for (const s of [-1, 1]) p.push(part(G.box(0.2, straight + 0.06, 0.26), PAL.stone, { x: s * (w + 0.1), y: straight / 2, z: 0.09 }));
    // arch stones following the two curved sides
    const curve = (t, s) => {
      const u = 1 - t; // quadratic from (s*w, straight) via (s*w, tip - 0.25) to (0, tip)
      return [s * (u * u * w + 2 * u * t * w), u * u * straight + 2 * u * t * (tip - 0.25) + t * t * tip];
    };
    for (const s of [-1, 1])
      for (let k = 0; k < 4; k++) {
        const a = curve(k / 4, s), b = curve((k + 1) / 4, s);
        const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
        const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        // push each stone outwards, away from the middle of the window
        let nx = mx, ny = my - 1.0;
        const nl = Math.hypot(nx, ny);
        nx /= nl; ny /= nl;
        p.push(part(G.box(len + 0.06, 0.2, 0.26), k % 2 ? PAL.stone : PAL.stoneLight, { x: mx + nx * 0.1, y: my + ny * 0.1, z: 0.09, rz: ang }, 0.1));
      }
    p.push(part(G.box(0.26, 0.3, 0.3), PAL.stoneLight, { y: tip + 0.08, z: 0.1 }));
    // mullions
    p.push(part(G.box(0.07, tip - 0.1, 0.07), PAL.iron, { y: (tip - 0.1) / 2, z: 0.04 }, 0.03));
    for (const y of [0.55, 1.1]) p.push(part(G.box(w * 2, 0.06, 0.06), PAL.iron, { y, z: 0.04 }, 0.03));

    const g = new THREE.Shape();
    g.moveTo(-w, 0);
    g.lineTo(w, 0);
    g.lineTo(w, straight);
    g.quadraticCurveTo(w, tip - 0.25, 0, tip);
    g.quadraticCurveTo(-w, tip - 0.25, -w, straight);
    g.closePath();
    const glass = new THREE.ShapeGeometry(g, 6);
    glass.translate(0, 0, 0.012);
    return { geo: G.merge(p), glass };
  };

  /* ---------------------------------------------------------------- cobweb */
  /** Corner web: a fan of thin threads, built as line segments. Origin in the corner, spreading along +X, +Z, -Y. */
  A.cobweb = function (size) {
    const pts = [];
    const spokes = 5, rings = 4;
    const dir = [];
    for (let i = 0; i < spokes; i++) {
      const a = (i / (spokes - 1)) * (Math.PI / 2);
      dir.push([Math.cos(a), -0.55 - 0.3 * Math.sin(a * 2), Math.sin(a)]);
    }
    for (const d of dir) pts.push(0, 0, 0, d[0] * size, d[1] * size, d[2] * size);
    for (let k = 1; k <= rings; k++) {
      const f = (k / rings) * 0.92;
      for (let i = 0; i < spokes - 1; i++) {
        const a = dir[i], b = dir[i + 1], sag = 0.9;
        const mx = ((a[0] + b[0]) / 2) * f * sag, my = ((a[1] + b[1]) / 2) * f * sag - 0.02, mz = ((a[2] + b[2]) / 2) * f * sag;
        pts.push(a[0] * f * size, a[1] * f * size, a[2] * f * size, mx * size, my * size, mz * size);
        pts.push(mx * size, my * size, mz * size, b[0] * f * size, b[1] * f * size, b[2] * f * size);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts), 3));
    return g;
  };

  /* ----------------------------------------------------------------- flames */
  const FLAME_OUT = { base: [2.0, 0.78, 0.12], tip: [1.5, 0.2, 0.03] };
  const FLAME_IN = { base: [2.4, 1.9, 0.8], tip: [2.2, 1.1, 0.2] };
  let flameGeo = null;
  /** Animated low-poly flame: an orange teardrop around a white-hot core. */
  A.flame = function (size, phase, simple) {
    flameGeo = flameGeo || G.flame(0.5, 1);
    const g = new THREE.Group();
    const inner = new THREE.Mesh(flameGeo, LC.shaders.flame({ phase: phase + 1.7, base: FLAME_IN.base, tip: simple ? FLAME_OUT.base : FLAME_IN.tip }));
    if (simple) {
      inner.scale.set(size * 0.6, size, size * 0.6);
      g.add(inner);
      return g;
    }
    // the outer flame only shows its far side, so the white-hot core stays visible inside it
    const outer = new THREE.Mesh(flameGeo, LC.shaders.flame({ phase, base: FLAME_OUT.base, tip: FLAME_OUT.tip }));
    outer.material.side = THREE.BackSide;
    outer.scale.set(size * 0.78, size, size * 0.78);
    inner.scale.set(size * 0.42, size * 0.62, size * 0.42);
    inner.position.y = size * 0.03;
    g.add(outer, inner);
    return g;
  };

  /** Additive round glow, always facing the camera. */
  A.glow = function (r, g, b, size, opacity) {
    const m = new THREE.SpriteMaterial({
      map: LC.shaders.glowTexture(),
      color: new THREE.Color().setRGB(r, g, b),
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      opacity: opacity === undefined ? 1 : opacity,
      fog: false,
    });
    const s = new THREE.Sprite(m);
    s.scale.setScalar(size);
    return s;
  };
})();
