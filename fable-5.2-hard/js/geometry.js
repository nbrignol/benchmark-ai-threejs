/* The Lost Castle — geometry: low-poly building blocks.
   Everything is non-indexed (flat facets) and carries a `color` attribute, so whole
   groups of props can be merged into a single mesh with a single material. */
(function () {
  'use strict';
  const LC = window.LC;
  const THREE = window.THREE;
  if (!THREE) return;

  const G = (LC.geo = {});
  const mergeGeometries = window.THREE_ADDONS.mergeGeometries;

  const _c = new THREE.Color();
  const _m = new THREE.Matrix4();
  const _q = new THREE.Quaternion();
  const _e = new THREE.Euler();
  const _p = new THREE.Vector3();
  const _s = new THREE.Vector3();
  const _a = new THREE.Vector3();
  const _b = new THREE.Vector3();
  const _n = new THREE.Vector3();

  function ihash(a, b, c, d) {
    let h = Math.imul(a | 0, 73856093) ^ Math.imul(b | 0, 19349663) ^ Math.imul(c | 0, 83492791) ^ Math.imul(d | 0, 49979687);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  }

  /** Non-indexed, position + normal only. */
  function clean(geo) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (g.attributes.uv) g.deleteAttribute('uv');
    g.computeVertexNormals();
    return g;
  }
  G.clean = clean;

  /** Apply a transform given as {x,y,z, rx,ry,rz, s | sx,sy,sz}. */
  G.xf = function (geo, t) {
    if (!t) return geo;
    _p.set(t.x || 0, t.y || 0, t.z || 0);
    _e.set(t.rx || 0, t.ry || 0, t.rz || 0, t.order || 'XYZ');
    _q.setFromEuler(_e);
    const s = t.s === undefined ? 1 : t.s;
    _s.set((t.sx === undefined ? 1 : t.sx) * s, (t.sy === undefined ? 1 : t.sy) * s, (t.sz === undefined ? 1 : t.sz) * s);
    geo.applyMatrix4(_m.compose(_p, _q, _s));
    return geo;
  };

  /**
   * Paint a geometry with one colour. Brightness varies a little per flat face
   * (faces that share a plane share a tone, so quads stay uniform).
   */
  G.paint = function (geo, hex, jitter) {
    jitter = jitter === undefined ? 0.07 : jitter;
    _c.set(hex);
    const pos = geo.attributes.position;
    const col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i += 3) {
      _a.fromBufferAttribute(pos, i);
      _b.fromBufferAttribute(pos, i + 1);
      _n.fromBufferAttribute(pos, i + 2);
      _b.sub(_a);
      _n.sub(_a).crossVectors(_b, _n).normalize();
      const d = _n.dot(_a);
      const k = 1 + (ihash(Math.round(_n.x * 9), Math.round(_n.y * 9), Math.round(_n.z * 9), Math.round(d * 23)) - 0.5) * 2 * jitter;
      for (let v = 0; v < 3; v++) {
        col[(i + v) * 3] = _c.r * k;
        col[(i + v) * 3 + 1] = _c.g * k;
        col[(i + v) * 3 + 2] = _c.b * k;
      }
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return geo;
  };

  /** clean + transform + paint, the usual way to make one piece of a prop. */
  G.part = function (geo, hex, t, jitter) {
    return G.paint(G.xf(clean(geo), t), hex, jitter);
  };

  G.merge = function (parts) {
    const g = mergeGeometries(parts, false);
    parts.forEach((p) => p.dispose());
    g.computeBoundingSphere();
    return g;
  };

  /* ---------------------------------------------------------------- primitives */
  G.box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  G.cyl = (rt, rb, h, seg, open) => new THREE.CylinderGeometry(rt, rb, h, seg || 8, 1, !!open);
  G.cone = (r, h, seg) => new THREE.ConeGeometry(r, h, seg || 6);
  G.ico = (r, detail) => new THREE.IcosahedronGeometry(r, detail || 0);
  G.torus = (r, tube, rs, ts, arc) => new THREE.TorusGeometry(r, tube, rs || 4, ts || 8, arc === undefined ? Math.PI * 2 : arc);
  G.lathe = (pts, seg) => new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), seg || 8);

  /** A cylinder running from p1 to p2 (arrays [x,y,z]). */
  G.limb = function (p1, p2, r, seg, r2) {
    _a.set(p1[0], p1[1], p1[2]);
    _b.set(p2[0], p2[1], p2[2]);
    const len = _a.distanceTo(_b);
    const g = new THREE.CylinderGeometry(r2 === undefined ? r : r2, r, len, seg || 5);
    _n.subVectors(_b, _a).normalize();
    _q.setFromUnitVectors(_p.set(0, 1, 0), _n);
    _p.addVectors(_a, _b).multiplyScalar(0.5);
    g.applyMatrix4(_m.compose(_p, _q, _s.set(1, 1, 1)));
    return g;
  };

  /** Irregular rock: a dodecahedron whose corners are pushed around consistently. */
  G.rock = function (r, seed, squash) {
    const g = clean(new THREE.DodecahedronGeometry(r, 0));
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      _a.fromBufferAttribute(pos, i);
      const kx = Math.round(_a.x * 50), ky = Math.round(_a.y * 50), kz = Math.round(_a.z * 50);
      const k = 0.72 + 0.56 * ihash(kx, ky, kz, seed);
      pos.setXYZ(i, _a.x * k, _a.y * k * (squash || 0.8), _a.z * k);
    }
    g.computeVertexNormals();
    return g;
  };

  /**
   * Hand-cut stone block in the unit cube, dressed face towards +Z:
   * a chamfered rim, then a slightly hammered front made of a small grid of facets.
   * Used (scaled per instance) for wall stones, floor slabs and ceiling slabs.
   */
  G.stone = function (seed, o) {
    o = o || {};
    const rnd = LC.rng(seed);
    const nx = o.nx || 2, ny = o.ny || 2;
    const b = o.bevel === undefined ? 0.07 : o.bevel;
    const bd = o.bevelDepth === undefined ? 0.2 : o.bevelDepth;
    const rough = o.rough === undefined ? 0.12 : o.rough;
    const tris = [];
    const tri = (a, b2, c) => tris.push(a[0], a[1], a[2], b2[0], b2[1], b2[2], c[0], c[1], c[2]);
    const quad = (a, b2, c, d, flip) => {
      if (flip) { tri(a, b2, d); tri(b2, c, d); } else { tri(a, b2, c); tri(a, c, d); }
    };

    // front grid
    const P = [];
    for (let j = 0; j <= ny; j++) {
      P.push([]);
      for (let i = 0; i <= nx; i++) {
        const inner = i > 0 && i < nx, innerY = j > 0 && j < ny;
        const x = -0.5 + b + ((1 - 2 * b) * i) / nx + (inner ? rnd.range(-0.1, 0.1) / nx : 0);
        const y = -0.5 + b + ((1 - 2 * b) * j) / ny + (innerY ? rnd.range(-0.1, 0.1) / ny : 0);
        P[j].push([x, y, 0.5 - rough * rnd()]);
      }
    }
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) quad(P[j][i], P[j][i + 1], P[j + 1][i + 1], P[j + 1][i], rnd() < 0.5);

    // border walk (counter-clockwise seen from +Z) with matching rim points
    const border = [];
    for (let i = 0; i < nx; i++) border.push([i, 0]);
    for (let j = 0; j < ny; j++) border.push([nx, j]);
    for (let i = nx; i > 0; i--) border.push([i, ny]);
    for (let j = ny; j > 0; j--) border.push([0, j]);
    const z1 = 0.5 - bd;
    const rim = (ij) => [-0.5 + ij[0] / nx, -0.5 + ij[1] / ny, z1];
    for (let k = 0; k < border.length; k++) {
      const a = border[k], c = border[(k + 1) % border.length];
      quad(rim(a), rim(c), P[c[1]][c[0]], P[a[1]][a[0]], false);
    }
    // sides
    const C = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]];
    for (let k = 0; k < 4; k++) {
      const a = C[k], c = C[(k + 1) % 4];
      quad([a[0], a[1], -0.5], [c[0], c[1], -0.5], [c[0], c[1], z1], [a[0], a[1], z1], false);
    }
    if (o.back) quad([-0.5, -0.5, -0.5], [-0.5, 0.5, -0.5], [0.5, 0.5, -0.5], [0.5, -0.5, -0.5], false);

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(tris), 3));
    g.computeVertexNormals();
    G.paint(g, 0xffffff, o.jitter === undefined ? 0.09 : o.jitter);
    return g;
  };

  /** Cut gem: flat table, crown of alternating triangles, pointed pavilion. Fits roughly in [-0.62, 0.62] x [-0.82, 0.62]. */
  G.gem = function () {
    const n = 8;
    const table = [], girdle = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, a2 = ((i + 0.5) / n) * Math.PI * 2;
      table.push([Math.cos(a) * 0.36, 0.62, Math.sin(a) * 0.36]);
      girdle.push([Math.cos(a2) * 0.62, 0.3, Math.sin(a2) * 0.62]);
    }
    const top = [0, 0.62, 0], apex = [0, -0.82, 0];
    const tris = [];
    const push = (a, b, c) => {
      // keep every facet facing outwards (the shape is convex around the origin)
      _a.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      _b.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
      _n.crossVectors(_a, _b);
      const out = _n.x * (a[0] + b[0] + c[0]) + _n.y * (a[1] + b[1] + c[1] - 0.3) + _n.z * (a[2] + b[2] + c[2]);
      if (out < 0) tris.push(...a, ...c, ...b);
      else tris.push(...a, ...b, ...c);
    };
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      push(top, table[i], table[j]);
      push(table[i], girdle[i], table[j]);
      push(table[j], girdle[i], girdle[j]);
      push(girdle[i], apex, girdle[j]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(tris), 3));
    g.computeVertexNormals();
    return g;
  };

  /** Teardrop for flames; uv.y runs from the base (0) to the tip (1). */
  G.flame = function (r, h) {
    return new THREE.LatheGeometry(
      [[0.001, 0], [0.55, 0.07], [0.7, 0.24], [0.56, 0.48], [0.3, 0.74], [0.001, 1]].map((p) => new THREE.Vector2(p[0] * r, p[1] * h)),
      6
    );
  };
})();
