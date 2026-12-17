/* ==========================================================================
   The Lost Castle — procedural low-poly assets
   Everything is generated from primitives: stone walls, slabs, torches,
   altar, skeletons, pillars, barrels, crates, banners, door, rubble.
   Convention for wall-mounted assets: local +Z points into the room,
   the wall surface is the plane z = 0, +Y is up.
   ========================================================================== */
(function () {
  'use strict';
  const LC = window.LC;
  const A = (LC.assets = {});

  // ---- palette ---------------------------------------------------------------
  const COL = {
    stones: ['#6f7283', '#7a7270', '#6c6a78', '#807868', '#646d73', '#76707e'],
    moss: '#5e6c55',
    slab: ['#5d5966', '#625d58', '#575a63', '#67615d'],
    ceiling: '#3b3741',
    mortar: '#17141b',
    bone: '#eadfc4',
    boneDark: '#2b2224',
    iron: '#77737f',
    ironDark: '#4d4955',
    gold: '#d9a441',
    wood: '#8a5a33',
    woodDark: '#5f3c22',
    woodLight: '#a8743f',
    pitch: '#2d2119',
    wax: '#f1e6cc',
    altar: '#8e8798',
    altarDark: '#6f6879',
    clothRed: '#7d1630',
    clothBlue: '#22356a',
    ruby: '#a4142e',
  };
  A.COL = COL;

  // ---- materials (one set per scene, so each scene keeps its compiled programs) --
  A.makeMaterials = function () {
    const THREE = window.THREE;
    return {
      base: new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9, metalness: 0 }),
      metal: new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.5, metalness: 0.3 }),
      cloth: new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1, metalness: 0, side: THREE.DoubleSide }),
      inst: new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true, roughness: 0.94, metalness: 0 }),
    };
  };

  const part = (g, c, o) => LC.geo.part(g, c, o);
  const merge = (parts) => LC.geo.merge(parts);
  function transform(geo, pos, rot, scale) {
    const THREE = window.THREE;
    const s = scale === undefined ? 1 : scale;
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3().fromArray(pos || [0, 0, 0]),
      new THREE.Quaternion().setFromEuler(new THREE.Euler().fromArray(rot || [0, 0, 0])),
      typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3().fromArray(s)
    );
    geo.applyMatrix4(m);
    geo.computeVertexNormals();
    return geo;
  }
  A.transform = transform;
  function mesh(geo, mat, shadows = true) {
    const m = new window.THREE.Mesh(geo, mat);
    m.castShadow = shadows;
    m.receiveShadow = true;
    return m;
  }
  /** A cylinder "bone" between two points with knobbly ends. */
  function bone(a, b, r, color, parts) {
    const THREE = window.THREE;
    const va = new THREE.Vector3().fromArray(a), vb = new THREE.Vector3().fromArray(b);
    const dir = vb.clone().sub(va);
    const len = dir.length();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    const mid = va.clone().add(vb).multiplyScalar(0.5);
    parts.push(part(new THREE.CylinderGeometry(r * 0.8, r * 0.8, len, 5), color, { pos: mid.toArray(), quat: q, vary: 0.05 }));
    parts.push(part(new THREE.IcosahedronGeometry(r * 1.55, 0), color, { pos: va.toArray(), vary: 0.05 }));
    parts.push(part(new THREE.IcosahedronGeometry(r * 1.55, 0), color, { pos: vb.toArray(), vary: 0.05 }));
  }

  // ===========================================================================
  // Stones
  // ===========================================================================
  /**
   * Unit block (-0.5..0.5) whose front face (+Z) is bevelled and slightly domed,
   * with jittered corners: each variant looks hand-cut.
   */
  A.stoneGeometry = function (seed, opts = {}) {
    const THREE = window.THREE;
    const r = LC.rng(seed);
    const jit = opts.jitter === undefined ? 0.05 : opts.jitter;
    const b = opts.bevel === undefined ? 0.15 : opts.bevel;
    const bz = opts.bevelDepth === undefined ? 0.24 : opts.bevelDepth;
    const dome = opts.dome === undefined ? 0.07 : opts.dome;
    const j = (k = 1) => (r() - 0.5) * 2 * jit * k;
    const zf = 0.5, zm = 0.5 - bz, zb = -0.5;
    const F = [[-0.5 + b + j(), -0.5 + b + j(), zf + j(0.4)], [0.5 - b + j(), -0.5 + b + j(), zf + j(0.4)], [0.5 - b + j(), 0.5 - b + j(), zf + j(0.4)], [-0.5 + b + j(), 0.5 - b + j(), zf + j(0.4)]];
    const M = [[-0.5 + j(0.4), -0.5 + j(0.4), zm], [0.5 + j(0.4), -0.5 + j(0.4), zm], [0.5 + j(0.4), 0.5 + j(0.4), zm], [-0.5 + j(0.4), 0.5 + j(0.4), zm]];
    const B = [[-0.5, -0.5, zb], [0.5, -0.5, zb], [0.5, 0.5, zb], [-0.5, 0.5, zb]];
    const C = [(F[0][0] + F[2][0]) / 2 + j(0.6), (F[0][1] + F[2][1]) / 2 + j(0.6), zf + dome];
    const tris = [];
    for (let i = 0; i < 4; i++) {
      const n = (i + 1) % 4;
      tris.push([C, F[i], F[n]]);
      tris.push([F[i], M[i], M[n]], [F[i], M[n], F[n]]);
      tris.push([M[i], B[i], B[n]], [M[i], B[n], M[n]]);
    }
    tris.push([B[0], B[2], B[1]], [B[0], B[3], B[2]]);
    const pos = [];
    const v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), n = new THREE.Vector3(), c = new THREE.Vector3();
    for (const t of tris) {
      v0.fromArray(t[0]); v1.fromArray(t[1]); v2.fromArray(t[2]);
      n.subVectors(v1, v0).cross(c.subVectors(v2, v0));
      c.copy(v0).add(v1).add(v2).multiplyScalar(1 / 3);
      // make every triangle face outwards (the block is convex around the origin)
      if (n.dot(c) < 0) pos.push(...t[0], ...t[2], ...t[1]);
      else pos.push(...t[0], ...t[1], ...t[2]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    if (opts.rotateX) g.rotateX(opts.rotateX);
    return g;
  };

  /** Running-bond layout of stones over a W×H rectangle (local u along, v up). */
  A.layoutStones = function (W, H, r, o = {}) {
    const out = [];
    let v = 0, row = 0;
    const minH = o.minH || 0.4, maxH = o.maxH || 0.66;
    while (v < H - 0.05) {
      let h = row === 0 ? r.range(maxH * 0.9, maxH * 1.15) : r.range(minH, maxH);
      if (H - (v + h) < minH * 0.75) h = H - v;
      let u = -r.range(0, 0.8);
      while (u < W) {
        const w = r.range(o.minW || 0.55, o.maxW || 1.25);
        const u0 = Math.max(0, u), u1 = Math.min(W, u + w);
        if (u1 - u0 > 0.14) out.push({ u: (u0 + u1) / 2, v: v + h / 2, w: u1 - u0, h, d: r.range(0.22, 0.36), row });
        u += w;
      }
      v += h;
      row++;
    }
    return out;
  };

  /**
   * Instanced stone walls for a list of runs.
   * run: { origin:[x,y,z], tangent:[x,y,z], normal:[x,y,z], length, height }
   */
  A.buildStoneWalls = function (runs, mat, seed, opts = {}) {
    const THREE = window.THREE;
    const r = LC.rng(seed);
    const VARIANTS = 4;
    const geos = [];
    for (let i = 0; i < VARIANTS; i++) geos.push(A.stoneGeometry(seed * 7 + i * 13 + 1));
    const buckets = geos.map(() => []);
    const palette = COL.stones.map((c) => new THREE.Color(c));
    const moss = new THREE.Color(COL.moss);
    const Y = new THREE.Vector3(0, 1, 0);
    const basis = new THREE.Matrix4();
    const qBase = new THREE.Quaternion(), qJit = new THREE.Quaternion(), eul = new THREE.Euler();
    const gap = opts.gap || 0.05;
    const embed = 0.1;
    for (const run of runs) {
      const O = new THREE.Vector3().fromArray(run.origin);
      const T = new THREE.Vector3().fromArray(run.tangent);
      const N = new THREE.Vector3().fromArray(run.normal);
      basis.makeBasis(T, Y, N);
      qBase.setFromRotationMatrix(basis);
      const stones = A.layoutStones(run.length, run.height, r, opts);
      for (const s of stones) {
        const d = s.d * (opts.depthScale || 1);
        const p = O.clone().addScaledVector(T, s.u).addScaledVector(Y, s.v).addScaledVector(N, d / 2 - embed + r.range(-0.02, 0.03));
        eul.set(r.range(-0.03, 0.03), r.range(-0.035, 0.035), r.range(-0.03, 0.03));
        qJit.setFromEuler(eul);
        const q = qBase.clone().multiply(qJit);
        const m = new THREE.Matrix4().compose(p, q, new THREE.Vector3(s.w - gap, s.h - gap, d));
        const c = (r() < 0.07 ? moss : r.pick(palette)).clone();
        let k = 0.78 + r() * 0.4;
        // ambient occlusion: darker at the foot of the wall and just under the ceiling
        k *= 0.5 + 0.5 * LC.smooth(0, 1.5, s.v);
        if (run.height > 3) k *= 1 - 0.3 * LC.smooth(run.height - 0.9, run.height, s.v);
        c.multiplyScalar(k * (opts.brightness || 1));
        buckets[Math.floor(r() * VARIANTS)].push({ m, c });
      }
    }
    const meshes = [];
    buckets.forEach((list, i) => {
      if (!list.length) return;
      const im = new THREE.InstancedMesh(geos[i], mat, list.length);
      list.forEach((it, k) => { im.setMatrixAt(k, it.m); im.setColorAt(k, it.c); });
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.castShadow = true;
      im.receiveShadow = true;
      im.computeBoundingSphere();
      meshes.push(im);
    });
    return meshes;
  };

  /** Instanced slabs centred on the given points (floor: face up, ceiling: face down). */
  A.buildSlabs = function (cells, mat, seed, o) {
    const THREE = window.THREE;
    const r = LC.rng(seed);
    const geos = [0, 1, 2].map((i) => A.stoneGeometry(seed + i * 31, { rotateX: o.down ? Math.PI / 2 : -Math.PI / 2, bevel: 0.07, bevelDepth: 0.3, dome: 0.12, jitter: 0.025 }));
    const buckets = geos.map(() => []);
    const palette = o.colors.map((c) => new THREE.Color(c));
    for (const cell of cells) {
      const size = o.size * r.range(0.975, 1.0);
      const m = new THREE.Matrix4().compose(
        new THREE.Vector3(cell.x + r.range(-0.015, 0.015), o.y + r.range(-0.012, 0.012), cell.z + r.range(-0.015, 0.015)),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(r.range(-0.012, 0.012), r.range(-0.02, 0.02), r.range(-0.012, 0.012))),
        new THREE.Vector3(size * r.range(0.985, 1), o.thickness, size * r.range(0.985, 1))
      );
      const c = r.pick(palette).clone().multiplyScalar(r.range(0.8, 1.12) * (cell.shade || 1));
      buckets[Math.floor(r() * geos.length)].push({ m, c });
    }
    const meshes = [];
    buckets.forEach((list, i) => {
      if (!list.length) return;
      const im = new THREE.InstancedMesh(geos[i], mat, list.length);
      list.forEach((it, k) => { im.setMatrixAt(k, it.m); im.setColorAt(k, it.c); });
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.castShadow = !!o.castShadow;
      im.receiveShadow = true;
      im.computeBoundingSphere();
      meshes.push(im);
    });
    return meshes;
  };

  // ===========================================================================
  // Torch
  // ===========================================================================
  let torchGeos = null;
  function torchGeometries() {
    if (torchGeos) return torchGeos;
    const THREE = window.THREE;
    const metal = [], wood = [];
    // wall plate, arm, cup and a little curl
    metal.push(part(new THREE.BoxGeometry(0.15, 0.34, 0.04), COL.ironDark, { pos: [0, 0, 0.02] }));
    metal.push(part(new THREE.BoxGeometry(0.05, 0.05, 0.3), COL.iron, { pos: [0, -0.06, 0.16] }));
    metal.push(part(new THREE.CylinderGeometry(0.075, 0.055, 0.1, 7), COL.iron, { pos: [0, 0.02, 0.31] }));
    metal.push(part(new THREE.TorusGeometry(0.06, 0.012, 4, 8, Math.PI * 1.4), COL.iron, { pos: [0, -0.14, 0.05], rot: [0, Math.PI / 2, 0] }));
    metal.push(part(new THREE.IcosahedronGeometry(0.03, 0), COL.iron, { pos: [0, 0.18, 0.04] }));
    // stick tilted away from the wall
    const tilt = 0.32;
    wood.push(part(new THREE.CylinderGeometry(0.04, 0.028, 0.6, 6), COL.wood, { pos: [0, 0.08, 0.3], rot: [tilt, 0, 0] }));
    // pitch-soaked rag at the top
    const top = [0, 0.08 + Math.cos(tilt) * 0.28, 0.3 + Math.sin(tilt) * 0.28];
    wood.push(part(new THREE.CylinderGeometry(0.068, 0.055, 0.14, 7), COL.pitch, { pos: top, rot: [tilt, 0, 0], jitter: 0.012 }));
    torchGeos = { metal: merge(metal), wood: merge(wood), flameBase: [top[0], top[1] + 0.05, top[2] + 0.02] };
    return torchGeos;
  }

  let flameGeo = null;
  function flameGeometry() {
    if (flameGeo) return flameGeo;
    const THREE = window.THREE;
    const pts = [[0, 0], [0.07, 0.03], [0.105, 0.1], [0.1, 0.18], [0.07, 0.27], [0.032, 0.36], [0, 0.44]].map((p) => new THREE.Vector2(p[0], p[1]));
    flameGeo = new THREE.LatheGeometry(pts, 8);
    return flameGeo;
  }

  /** Flame cluster (outer + inner) with a glow sprite. Local origin = flame base. */
  A.flame = function (scale, seed, glowSize) {
    const THREE = window.THREE;
    const g = new THREE.Group();
    const outer = new THREE.Mesh(flameGeometry(), LC.shaders.flameMaterial('#ff7a1a', '#d6241a', 3.2, 0.44, seed));
    const inner = new THREE.Mesh(flameGeometry(), LC.shaders.flameMaterial('#fff4c2', '#ffb02e', 4.0, 0.44, seed + 1.7));
    inner.scale.setScalar(0.58);
    inner.position.y = 0.01;
    outer.renderOrder = 3;
    inner.renderOrder = 4;
    g.add(outer, inner);
    const glow = LC.makeGlow(0xff8a3a, glowSize || 1.5, 0.55);
    glow.position.y = 0.16;
    g.add(glow);
    g.scale.setScalar(scale);
    const mats = [outer.material, inner.material];
    return {
      group: g,
      glow,
      update(t, flicker) {
        mats[0].uniforms.uTime.value = t;
        mats[1].uniforms.uTime.value = t;
        glow.material.opacity = 0.42 + 0.22 * flicker;
      },
    };
  };

  /** Embers drifting up (GPU animated). */
  A.embers = function (count, seed, size, rise, spread, color) {
    const THREE = window.THREE;
    const r = LC.rng(seed);
    const pos = new Float32Array(count * 3), seeds = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = r.range(-0.05, 0.05);
      pos[i * 3 + 1] = r.range(0, 0.1);
      pos[i * 3 + 2] = r.range(-0.05, 0.05);
      seeds.set([r(), r(), r(), r()], i * 4);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, rise / 2, 0), rise + 0.5);
    const p = new THREE.Points(g, LC.shaders.emberMaterial(color || '#ff8a30', size, rise, spread));
    p.renderOrder = 5;
    return p;
  };

  /** Complete wall torch. Returns { group, lightPos (local), update(t) } */
  A.torch = function (mats, seed) {
    const THREE = window.THREE;
    const tg = torchGeometries();
    const group = new THREE.Group();
    group.add(mesh(tg.metal, mats.metal), mesh(tg.wood, mats.base));
    const flame = A.flame(1, seed * 3.3, 1.7);
    flame.group.position.fromArray(tg.flameBase);
    group.add(flame.group);
    const em = A.embers(12, seed * 17 + 3, 0.05, 0.9, 0.12);
    em.position.fromArray(tg.flameBase);
    group.add(em);
    const lightPos = new THREE.Vector3(tg.flameBase[0], tg.flameBase[1] + 0.2, tg.flameBase[2] + 0.15);
    return {
      group,
      lightPos,
      flicker: 1,
      update(t) {
        const f = LC.noise1(t * 7 + seed * 13) * 0.65 + LC.noise1(t * 17 + seed * 5) * 0.35;
        this.flicker = f;
        flame.update(t, f);
        em.material.uniforms.uTime.value = t;
      },
    };
  };

  // ===========================================================================
  // Altar (front faces +Z, back against the wall at z = -1)
  // ===========================================================================
  A.altar = function (mats) {
    const THREE = window.THREE;
    const stone = [], cloth = [], metal = [];
    stone.push(part(new THREE.BoxGeometry(1.92, 0.18, 1.6), COL.altarDark, { pos: [0, 0.09, -0.15], jitter: 0.02 }));
    stone.push(part(new THREE.BoxGeometry(1.72, 0.16, 1.36), COL.altar, { pos: [0, 0.26, -0.2], jitter: 0.02 }));
    stone.push(part(new THREE.BoxGeometry(1.36, 0.72, 0.96), COL.altar, { pos: [0, 0.69, -0.22], jitter: 0.015 }));
    // pilasters
    for (const sx of [-1, 1]) {
      stone.push(part(new THREE.BoxGeometry(0.18, 0.74, 0.18), COL.altarDark, { pos: [sx * 0.68, 0.7, 0.27] }));
      stone.push(part(new THREE.BoxGeometry(0.24, 0.08, 0.24), COL.altar, { pos: [sx * 0.68, 0.37, 0.27] }));
    }
    // carved front panel + emblem
    stone.push(part(new THREE.BoxGeometry(0.98, 0.42, 0.04), COL.altarDark, { pos: [0, 0.66, 0.27] }));
    stone.push(part(new THREE.OctahedronGeometry(0.11, 0), COL.ruby, { pos: [0, 0.66, 0.3], scale: [1, 1.25, 0.5] }));
    // top slab
    stone.push(part(new THREE.BoxGeometry(1.62, 0.14, 1.16), '#a39cab', { pos: [0, 1.12, -0.2], jitter: 0.015 }));
    // cloth runner draped over the front
    cloth.push(part(new THREE.BoxGeometry(0.56, 0.02, 1.18), COL.clothRed, { pos: [0, 1.2, -0.2] }));
    cloth.push(part(new THREE.BoxGeometry(0.56, 0.52, 0.02), COL.clothRed, { pos: [0, 0.95, 0.4] }));
    cloth.push(part(new THREE.CircleGeometry(0.28, 3), COL.clothRed, { pos: [0, 0.55, 0.41], rot: [0, 0, -Math.PI / 2], scale: [1, 1.15, 1] }));
    metal.push(part(new THREE.BoxGeometry(0.58, 0.035, 0.03), COL.gold, { pos: [0, 0.7, 0.415] }));
    metal.push(part(new THREE.BoxGeometry(0.58, 0.035, 0.03), COL.gold, { pos: [0, 1.17, 0.415] }));
    // candles
    const candles = [[-0.62, -0.55, 0.34], [-0.5, 0.15, 0.22], [-0.66, -0.12, 0.27], [0.55, -0.5, 0.38], [0.64, 0.12, 0.2], [0.48, -0.15, 0.26]];
    const flamePos = [];
    for (const [x, z, h] of candles) {
      stone.push(part(new THREE.CylinderGeometry(0.045, 0.05, h, 7), COL.wax, { pos: [x, 1.19 + h / 2, z], vary: 0.03 }));
      stone.push(part(new THREE.CylinderGeometry(0.075, 0.085, 0.03, 7), COL.wax, { pos: [x, 1.205, z] })); // wax puddle
      flamePos.push([x, 1.19 + h + 0.015, z]);
    }
    const group = new THREE.Group();
    group.add(mesh(merge(stone), mats.base), mesh(merge(cloth), mats.cloth), mesh(merge(metal), mats.metal));
    const flames = flamePos.map((p, i) => {
      const f = A.flame(0.32, 40 + i * 2.1, 0.9);
      f.group.position.fromArray(p);
      group.add(f.group);
      return f;
    });
    return {
      group,
      update(t) { flames.forEach((f, i) => f.update(t, LC.noise1(t * 9 + i * 7))); },
    };
  };

  // ===========================================================================
  // Skeleton lying on the floor — round cartoon skull, not scary
  // ===========================================================================
  A.skeleton = function (mats, seed, withHelmet) {
    const THREE = window.THREE;
    const r = LC.rng(seed);
    const bones = [], metal = [], leather = [];
    const C = COL.bone;
    // skull, built facing +Z then tilted to look up and aside
    const skull = [];
    skull.push(part(new THREE.IcosahedronGeometry(0.19, 1), C, { scale: [1, 0.94, 1.06], vary: 0.04 }));
    skull.push(part(new THREE.BoxGeometry(0.21, 0.11, 0.14), C, { pos: [0, -0.11, 0.08], jitter: 0.02 }));
    skull.push(part(new THREE.IcosahedronGeometry(0.058, 0), COL.boneDark, { pos: [-0.07, -0.005, 0.155] }));
    skull.push(part(new THREE.IcosahedronGeometry(0.058, 0), COL.boneDark, { pos: [0.07, -0.005, 0.155] }));
    skull.push(part(new THREE.TetrahedronGeometry(0.03, 0), COL.boneDark, { pos: [0, -0.075, 0.18] }));
    skull.push(part(new THREE.BoxGeometry(0.14, 0.028, 0.02), '#fbf3df', { pos: [0, -0.145, 0.15] }));
    skull.push(part(new THREE.BoxGeometry(0.19, 0.05, 0.14), C, { pos: [0, -0.2, 0.05], rot: [0.25, 0, 0] }));
    const skullGeo = transform(merge(skull), [-0.82, 0.17, 0.02], [-1.0, 0.5, 0.25]);
    bones.push(skullGeo);
    // spine
    for (let i = 0; i < 8; i++) {
      const x = -0.6 + i * 0.085;
      bones.push(part(new THREE.BoxGeometry(0.06, 0.05, 0.07), C, { pos: [x, 0.045, Math.sin(i * 0.6) * 0.025], rot: [0, 0, 0.2], jitter: 0.01 }));
    }
    // ribs (arcs over the spine)
    for (let i = 0; i < 4; i++) {
      const rad = 0.16 - i * 0.012;
      bones.push(part(new THREE.TorusGeometry(rad, 0.017, 4, 8, Math.PI), C, { pos: [-0.52 + i * 0.085, 0.03, 0], rot: [0, Math.PI / 2, 0], scale: [1, 0.72, 1], vary: 0.03 }));
    }
    bones.push(part(new THREE.BoxGeometry(0.24, 0.025, 0.045), C, { pos: [-0.39, 0.15, 0] }));
    // pelvis
    bones.push(part(new THREE.TorusGeometry(0.1, 0.036, 4, 8), C, { pos: [0.1, 0.06, 0], rot: [Math.PI / 2 - 0.3, 0, Math.PI / 2], scale: [1.35, 1, 1] }));
    // arms: one relaxed, one over the ribs
    bone([-0.56, 0.05, 0.18], [-0.3, 0.04, 0.32], 0.022, C, bones);
    bone([-0.3, 0.04, 0.32], [-0.04, 0.035, 0.36], 0.019, C, bones);
    bone([-0.56, 0.05, -0.18], [-0.33, 0.05, -0.3], 0.022, C, bones);
    bone([-0.33, 0.05, -0.3], [-0.36, 0.17, -0.04], 0.019, C, bones);
    for (let f = 0; f < 4; f++) {
      bones.push(part(new THREE.BoxGeometry(0.07, 0.015, 0.016), C, { pos: [0.03, 0.025, 0.32 + f * 0.022], rot: [0, -0.3 + f * 0.2, 0] }));
      bones.push(part(new THREE.BoxGeometry(0.06, 0.015, 0.016), C, { pos: [-0.38 + f * 0.012, 0.18, 0.0 + f * 0.022], rot: [0, 0.4, 0] }));
    }
    // legs: one straight, one with the knee raised
    bone([0.16, 0.05, 0.09], [0.56, 0.05, 0.16], 0.026, C, bones);
    bone([0.56, 0.05, 0.16], [0.95, 0.04, 0.15], 0.022, C, bones);
    bone([0.16, 0.05, -0.09], [0.52, 0.26, -0.13], 0.026, C, bones);
    bone([0.52, 0.26, -0.13], [0.86, 0.04, -0.15], 0.022, C, bones);
    bones.push(part(new THREE.BoxGeometry(0.16, 0.04, 0.07), C, { pos: [1.02, 0.03, 0.15], jitter: 0.01 }));
    bones.push(part(new THREE.BoxGeometry(0.16, 0.04, 0.07), C, { pos: [0.93, 0.03, -0.16], rot: [0, 0.3, 0], jitter: 0.01 }));
    // scattered extra bones
    bone([-0.2, 0.025, 0.62], [0.12, 0.025, 0.55], 0.018, C, bones);

    if (withHelmet) {
      // dented helmet rolled next to the head
      const h = [];
      h.push(part(new THREE.SphereGeometry(0.21, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), COL.iron, { jitter: 0.015 }));
      h.push(part(new THREE.CylinderGeometry(0.235, 0.235, 0.035, 8), COL.ironDark, { pos: [0, 0.01, 0] }));
      h.push(part(new THREE.BoxGeometry(0.03, 0.2, 0.03), COL.ironDark, { pos: [0, -0.06, 0.22] }));
      h.push(part(new THREE.ConeGeometry(0.035, 0.12, 5), COL.gold, { pos: [0, 0.25, 0] }));
      metal.push(transform(merge(h), [-0.95, 0.19, -0.55], [0.3, 0.6, 1.25]));
    } else {
      // a sword lying beside the skeleton
      const s = [];
      s.push(part(new THREE.BoxGeometry(0.86, 0.016, 0.075), '#9aa0ab', { pos: [0.2, 0, 0] }));
      s.push(part(new THREE.ConeGeometry(0.053, 0.14, 4), '#9aa0ab', { pos: [0.7, 0, 0], rot: [Math.PI / 4, 0, -Math.PI / 2], scale: [1, 1, 0.3] }));
      s.push(part(new THREE.BoxGeometry(0.05, 0.035, 0.32), COL.gold, { pos: [-0.25, 0, 0] }));
      s.push(part(new THREE.IcosahedronGeometry(0.035, 0), COL.gold, { pos: [-0.48, 0, 0] }));
      metal.push(transform(merge(s), [0.12, 0.02, 0.72], [0, 0.18, 0]));
      leather.push(part(new THREE.CylinderGeometry(0.024, 0.024, 0.2, 6), '#4a2c1c', { pos: [-0.35 + 0.12, 0.02, 0.72 + 0.06], rot: [0, 0.18, Math.PI / 2] }));
    }
    const group = new THREE.Group();
    group.add(mesh(merge(bones), mats.base));
    if (metal.length) group.add(mesh(merge(metal), mats.metal));
    if (leather.length) group.add(mesh(merge(leather), mats.base));
    group.rotation.y = r.range(-0.5, 0.5);
    return group;
  };

  // ===========================================================================
  // Pillar
  // ===========================================================================
  A.pillar = function (mats, seed) {
    const THREE = window.THREE;
    const p = [];
    const c = '#7b7684', c2 = '#6a6573';
    p.push(part(new THREE.CylinderGeometry(0.64, 0.7, 0.3, 8), c2, { pos: [0, 0.15, 0], jitter: 0.02, seed }));
    p.push(part(new THREE.CylinderGeometry(0.55, 0.6, 0.16, 8), c, { pos: [0, 0.38, 0], jitter: 0.015, seed: seed + 1 }));
    p.push(part(new THREE.CylinderGeometry(0.42, 0.46, 3.0, 8, 4), c, { pos: [0, 1.96, 0], jitter: 0.035, seed: seed + 2, vary: 0.08 }));
    p.push(part(new THREE.CylinderGeometry(0.6, 0.44, 0.32, 8), c, { pos: [0, 3.6, 0], jitter: 0.02, seed: seed + 3 }));
    p.push(part(new THREE.BoxGeometry(1.32, 0.2, 1.32), c2, { pos: [0, 3.86, 0], jitter: 0.02, seed: seed + 4 }));
    p.push(part(new THREE.TorusGeometry(0.45, 0.04, 4, 8), c2, { pos: [0, 0.98, 0], rot: [Math.PI / 2, 0, 0] }));
    p.push(part(new THREE.TorusGeometry(0.43, 0.04, 4, 8), c2, { pos: [0, 3.35, 0], rot: [Math.PI / 2, 0, 0] }));
    const m = mesh(merge(p), mats.base);
    m.rotation.y = seed;
    return m;
  };

  // ===========================================================================
  // Barrels & crates
  // ===========================================================================
  function barrelGeometry() {
    const THREE = window.THREE;
    const prof = [[0, 0], [0.3, 0], [0.335, 0.2], [0.355, 0.42], [0.335, 0.64], [0.3, 0.84], [0, 0.84]].map((q) => new THREE.Vector2(q[0], q[1]));
    const wood = [part(new THREE.LatheGeometry(prof, 10), COL.wood, { vary: 0.1 })];
    const metal = [];
    for (const [y, rr] of [[0.12, 0.325], [0.72, 0.325], [0.42, 0.36]]) {
      metal.push(part(new THREE.CylinderGeometry(rr + 0.012, rr + 0.012, 0.045, 10, 1, true), COL.ironDark, { pos: [0, y, 0] }));
    }
    wood.push(part(new THREE.CylinderGeometry(0.27, 0.27, 0.012, 10), COL.woodDark, { pos: [0, 0.84, 0] }));
    return { wood: merge(wood), metal: merge(metal) };
  }
  let barrelGeo = null;
  A.barrels = function (mats, seed) {
    const THREE = window.THREE;
    if (!barrelGeo) barrelGeo = barrelGeometry();
    const r = LC.rng(seed);
    const group = new THREE.Group();
    const spots = [[-0.4, 0, -0.35], [0.38, 0, -0.3], [-0.05, 0, 0.38]];
    spots.forEach((s, i) => {
      if (i === 2 && r() < 0.4) return;
      const b = new THREE.Group();
      b.add(mesh(barrelGeo.wood, mats.base), mesh(barrelGeo.metal, mats.metal));
      b.position.set(s[0] + r.range(-0.06, 0.06), 0, s[2] + r.range(-0.06, 0.06));
      b.rotation.y = r() * Math.PI;
      if (i === 2) { b.rotation.z = Math.PI / 2; b.position.y = 0.33; b.position.x -= 0.4; }
      group.add(b);
    });
    return group;
  };

  function crateGeometry(size) {
    const THREE = window.THREE;
    const p = [];
    p.push(part(new THREE.BoxGeometry(size * 0.94, size * 0.94, size * 0.94), COL.woodLight, { vary: 0.1 }));
    const e = size * 0.11, h = size / 2 - e / 2 + 0.005;
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      p.push(part(new THREE.BoxGeometry(size, e, e), COL.woodDark, { pos: [0, a * h, b * h] }));
      p.push(part(new THREE.BoxGeometry(e, size, e), COL.woodDark, { pos: [a * h, 0, b * h] }));
      p.push(part(new THREE.BoxGeometry(e, e, size), COL.woodDark, { pos: [a * h, b * h, 0] }));
    }
    for (const s of [-1, 1]) {
      p.push(part(new THREE.BoxGeometry(size * 1.15, e * 0.8, e * 0.5), COL.wood, { pos: [0, 0, s * (size / 2 + 0.005)], rot: [0, 0, Math.PI / 4] }));
      p.push(part(new THREE.BoxGeometry(e * 0.5, e * 0.8, size * 1.15), COL.wood, { pos: [s * (size / 2 + 0.005), 0, 0], rot: [Math.PI / 4, 0, 0] }));
    }
    return merge(p);
  }
  let crateGeo = null;
  A.crates = function (mats, seed) {
    const THREE = window.THREE;
    if (!crateGeo) crateGeo = crateGeometry(0.8);
    const r = LC.rng(seed);
    const group = new THREE.Group();
    const a = mesh(crateGeo, mats.base);
    a.position.set(r.range(-0.15, 0.1), 0.4, r.range(-0.15, 0.1));
    a.rotation.y = r.range(-0.3, 0.3);
    const b = mesh(crateGeo, mats.base);
    b.scale.setScalar(0.7);
    b.position.set(a.position.x + r.range(-0.08, 0.08), 0.8 + 0.28, a.position.z + r.range(-0.08, 0.08));
    b.rotation.y = r.range(0.3, 1.1);
    const c = mesh(crateGeo, mats.base);
    c.scale.setScalar(0.62);
    c.position.set(0.55, 0.25, 0.5);
    c.rotation.y = r.range(0, 1);
    group.add(a, b, c);
    return group;
  };

  // ===========================================================================
  // Rubble pile
  // ===========================================================================
  A.rubble = function (mats, seed) {
    const THREE = window.THREE;
    const r = LC.rng(seed);
    const p = [];
    for (let i = 0; i < 16; i++) {
      const s = r.range(0.08, 0.32);
      const x = r.range(-0.75, 0.75), z = r.range(-0.75, 0.75);
      const geo = r() < 0.5 ? new THREE.DodecahedronGeometry(s, 0) : new THREE.IcosahedronGeometry(s, 0);
      p.push(part(geo, r.pick(COL.stones), { pos: [x, s * 0.6, z], rot: [r() * 3, r() * 3, r() * 3], scale: [1, r.range(0.6, 1), 1], jitter: s * 0.25, seed: seed + i }));
    }
    // fallen column drum and a broken beam
    p.push(part(new THREE.CylinderGeometry(0.4, 0.42, 0.62, 8), '#7b7684', { pos: [0.2, 0.4, -0.3], rot: [Math.PI / 2, 0.6, 0], jitter: 0.03 }));
    p.push(part(new THREE.BoxGeometry(1.5, 0.22, 0.26), COL.woodDark, { pos: [-0.2, 0.32, 0.25], rot: [0.1, 0.7, 0.35], jitter: 0.02 }));
    return mesh(merge(p), mats.base);
  };

  // ===========================================================================
  // Banner hanging on a wall (local wall-mounted convention)
  // ===========================================================================
  A.banner = function (mats, seed, color) {
    const THREE = window.THREE;
    const r = LC.rng(seed);
    const metal = [], cloth = [];
    metal.push(part(new THREE.CylinderGeometry(0.025, 0.025, 1.3, 6), COL.ironDark, { pos: [0, 3.35, 0.14], rot: [0, 0, Math.PI / 2] }));
    metal.push(part(new THREE.IcosahedronGeometry(0.05, 0), COL.gold, { pos: [-0.67, 3.35, 0.14] }));
    metal.push(part(new THREE.IcosahedronGeometry(0.05, 0), COL.gold, { pos: [0.67, 3.35, 0.14] }));
    for (const s of [-0.5, 0.5]) metal.push(part(new THREE.BoxGeometry(0.03, 0.03, 0.14), COL.ironDark, { pos: [s, 3.35, 0.07] }));
    // cloth: segmented plane, waved, swallowtail + tattered bottom
    const W = 1.0, H = 2.0, sx = 4, sy = 8;
    const g = new THREE.PlaneGeometry(W, H, sx, sy);
    const pa = g.attributes.position;
    for (let i = 0; i < pa.count; i++) {
      const x = pa.getX(i), y = pa.getY(i);
      const t = (H / 2 - y) / H; // 0 top .. 1 bottom
      let ny = y;
      if (t > 0.99) ny += (1 - Math.abs(x) / (W / 2)) * 0.38 + r.range(-0.05, 0.08); // swallowtail notch
      const z = Math.sin(t * 5 + x * 2) * 0.035 * t + t * 0.04;
      pa.setXYZ(i, x * (1 - t * 0.06), ny, z);
    }
    cloth.push(part(g, color, { pos: [0, 3.35 - H / 2 - 0.02, 0.16], vary: 0.07 }));
    // golden border stripes and gem emblem
    cloth.push(part(new THREE.BoxGeometry(0.94, 0.05, 0.012), COL.gold, { pos: [0, 3.18, 0.17] }));
    cloth.push(part(new THREE.CircleGeometry(0.24, 4), COL.gold, { pos: [0, 2.45, 0.205], scale: [0.9, 1.25, 1] }));
    cloth.push(part(new THREE.CircleGeometry(0.15, 4), COL.ruby, { pos: [0, 2.45, 0.215], scale: [0.9, 1.25, 1] }));
    cloth.push(part(new THREE.BoxGeometry(0.03, 1.55, 0.012), COL.gold, { pos: [-0.4, 2.45, 0.18] }));
    cloth.push(part(new THREE.BoxGeometry(0.03, 1.55, 0.012), COL.gold, { pos: [0.4, 2.45, 0.18] }));
    const group = new THREE.Group();
    group.add(mesh(merge(metal), mats.metal), mesh(merge(cloth), mats.cloth));
    return group;
  };

  // ===========================================================================
  // Wooden door with a round top (wall-mounted convention)
  // ===========================================================================
  A.door = function (mats, seed) {
    const THREE = window.THREE;
    const r = LC.rng(seed);
    const wood = [], metal = [], stone = [];
    const DW = 1.5, DH = 2.3, R = DW / 2;
    for (let i = 0; i < 5; i++) {
      const w = DW / 5;
      const x = -DW / 2 + w / 2 + i * w;
      wood.push(part(new THREE.BoxGeometry(w - 0.02, DH, 0.08), i % 2 ? COL.wood : COL.woodDark, { pos: [x, DH / 2, 0.05], jitter: 0.01, vary: 0.08 }));
    }
    const top = new THREE.CircleGeometry(R, 10, 0, Math.PI);
    wood.push(part(top, COL.woodDark, { pos: [0, DH, 0.09], vary: 0.08 }));
    for (const y of [0.45, 1.65]) metal.push(part(new THREE.BoxGeometry(DW + 0.02, 0.09, 0.03), COL.ironDark, { pos: [0, y, 0.1] }));
    metal.push(part(new THREE.TorusGeometry(0.09, 0.015, 4, 8), COL.iron, { pos: [0.45, 1.05, 0.12] }));
    for (let i = 0; i < 6; i++) metal.push(part(new THREE.IcosahedronGeometry(0.025, 0), COL.iron, { pos: [-0.6 + i * 0.24, 0.45, 0.12] }));
    // stone frame: jambs + voussoirs around the arch
    for (const s of [-1, 1]) {
      for (let k = 0; k < 4; k++) stone.push(part(new THREE.BoxGeometry(0.32, DH / 4 - 0.03, 0.3), r.pick(COL.stones), { pos: [s * (R + 0.16), DH / 8 + k * DH / 4, 0.1], jitter: 0.03 }));
    }
    const nV = 9;
    for (let k = 0; k < nV; k++) {
      const a = Math.PI * (k + 0.5) / nV;
      stone.push(part(new THREE.BoxGeometry(0.3, 0.26, 0.32), r.pick(COL.stones), { pos: [Math.cos(a) * (R + 0.15), DH + Math.sin(a) * (R + 0.15), 0.1], rot: [0, 0, a - Math.PI / 2], jitter: 0.02 }));
    }
    stone.push(part(new THREE.BoxGeometry(DW + 0.6, 0.12, 0.5), '#5a5660', { pos: [0, 0.06, 0.12], jitter: 0.02 }));
    const group = new THREE.Group();
    group.add(mesh(merge(wood), mats.base), mesh(merge(metal), mats.metal), mesh(merge(stone), mats.base));
    return group;
  };

  // ===========================================================================
  // Stone archway framing a passage (local: passage along Z, width = 2)
  // ===========================================================================
  A.arch = function (mats, seed) {
    const THREE = window.THREE;
    const r = LC.rng(seed);
    const p = [];
    for (const s of [-1, 1]) {
      let y = 0;
      while (y < 3.0) {
        const h = Math.min(r.range(0.45, 0.65), 3.0 - y);
        p.push(part(new THREE.BoxGeometry(0.34, h - 0.04, 0.6), r.pick(COL.stones), { pos: [s * 0.86, y + h / 2, 0], jitter: 0.03 }));
        y += h;
      }
    }
    for (let k = 0; k < 5; k++) {
      const x = -0.8 + k * 0.4;
      const h = k === 2 ? 0.62 : 0.5;
      p.push(part(new THREE.BoxGeometry(0.38, h, 0.64), r.pick(COL.stones), { pos: [x, 3.0 + h / 2, 0], jitter: 0.025 }));
    }
    return mesh(merge(p), mats.base);
  };
})();
