/* ==========================================================================
   The Lost Castle — core helpers
   Classic script: everything lives in the global namespace `LC`.
   `THREE` is only available once main.js has loaded it from the CDN,
   so the helpers below only touch it inside functions called later.
   ========================================================================== */
(function () {
  'use strict';
  const LC = (window.LC = window.LC || {});

  // ---- World constants -----------------------------------------------------
  LC.CELL = 2;      // one grid cell = one floor slab, in metres
  LC.WALL_H = 4;    // ceiling height
  LC.EYE = 1.6;     // camera height

  // ---- Environment -----------------------------------------------------------
  LC.params = new URLSearchParams(location.search);
  LC.isTouch = window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
  LC.isMobile = LC.isTouch || Math.min(screen.width, screen.height) < 700;

  // ---- Random ----------------------------------------------------------------
  // Seeded PRNG (mulberry32) so the procedural assets look identical every run.
  LC.rng = function (seed) {
    let a = seed >>> 0;
    const r = function () {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    r.range = (min, max) => min + r() * (max - min);
    r.int = (min, max) => Math.floor(min + r() * (max - min + 1));
    r.pick = (arr) => arr[Math.floor(r() * arr.length)];
    r.sign = () => (r() < 0.5 ? -1 : 1);
    return r;
  };

  // ---- Math ------------------------------------------------------------------
  LC.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  LC.lerp = (a, b, t) => a + (b - a) * t;
  LC.smooth = (a, b, x) => { const t = LC.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  // frame-rate independent exponential smoothing
  LC.damp = (a, b, lambda, dt) => a + (b - a) * (1 - Math.exp(-lambda * dt));
  LC.angleDiff = (a, b) => {
    let d = (b - a) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return d;
  };
  LC.ease = {
    inOut: (t) => t * t * (3 - 2 * t),
    inCubic: (t) => t * t * t,
    outCubic: (t) => 1 - Math.pow(1 - t, 3),
    inOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    outBack: (t, s = 1.70158) => 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2),
    outElastic: (t) => (t <= 0 ? 0 : t >= 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * (2 * Math.PI) / 3) + 1),
  };
  // smooth 1D value noise in [0,1] — used for torch flicker
  LC.noise1 = function (x) {
    const i = Math.floor(x), f = x - i;
    const h = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
    const u = f * f * (3 - 2 * f);
    return h(i) * (1 - u) + h(i + 1) * u;
  };

  // ---- Geometry helpers --------------------------------------------------------
  // Every prop is built from primitives that are transformed, given a flat colour
  // (with a little per-face variation for the hand-made low-poly look) and merged.
  const geoRng = LC.rng(9001);
  LC.geo = {
    /**
     * Bake a primitive: transform, optional vertex jitter, per-face colour.
     * o: { pos:[x,y,z], rot:[x,y,z], scale:n|[x,y,z], vary:0..1, jitter:metres, seed }
     */
    part(g, color, o = {}) {
      const THREE = window.THREE;
      const { mergeVertices } = LC.addons;
      let geo = g;
      if (o.jitter) {
        // merge shared corners first so jittering keeps the mesh watertight
        geo.deleteAttribute('normal');
        geo.deleteAttribute('uv');
        geo = mergeVertices(geo, 1e-4);
        const p = geo.attributes.position;
        const r = LC.rng(o.seed !== undefined ? o.seed : Math.floor(geoRng() * 1e9));
        for (let i = 0; i < p.count; i++) {
          p.setXYZ(i, p.getX(i) + (r() - 0.5) * o.jitter, p.getY(i) + (r() - 0.5) * o.jitter, p.getZ(i) + (r() - 0.5) * o.jitter);
        }
      }
      if (geo.index) { const ni = geo.toNonIndexed(); geo.dispose(); geo = ni; }
      for (const name of Object.keys(geo.attributes)) if (name !== 'position') geo.deleteAttribute(name);

      const s = o.scale === undefined ? [1, 1, 1] : typeof o.scale === 'number' ? [o.scale, o.scale, o.scale] : o.scale;
      const q = o.quat || new THREE.Quaternion().setFromEuler(new THREE.Euler().fromArray([...(o.rot || [0, 0, 0]), o.order || 'XYZ']));
      const m = new THREE.Matrix4().compose(new THREE.Vector3().fromArray(o.pos || [0, 0, 0]), q, new THREE.Vector3().fromArray(s));
      geo.applyMatrix4(m);
      geo.computeVertexNormals(); // non-indexed => true face normals

      const c = new THREE.Color(color);
      const n = geo.attributes.position.count;
      const col = new Float32Array(n * 3);
      const vary = o.vary === undefined ? 0.06 : o.vary;
      for (let i = 0; i < n; i += 3) {
        const k = 1 + (geoRng() - 0.5) * 2 * vary;
        for (let j = 0; j < 3 && i + j < n; j++) {
          col[(i + j) * 3] = c.r * k;
          col[(i + j) * 3 + 1] = c.g * k;
          col[(i + j) * 3 + 2] = c.b * k;
        }
      }
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      return geo;
    },
    merge(parts) {
      const g = LC.addons.mergeGeometries(parts, false);
      parts.forEach((p) => p.dispose());
      return g;
    },
    /** Transform an already-baked geometry (returns a clone). */
    place(geo, pos, rotY = 0, scale = 1) {
      const THREE = window.THREE;
      const g = geo.clone();
      const m = new THREE.Matrix4().compose(
        new THREE.Vector3().fromArray(pos),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY),
        new THREE.Vector3(scale, scale, scale)
      );
      g.applyMatrix4(m);
      return g;
    },
  };

  /** Radial gradient texture shared by every glow sprite. */
  LC.glowTexture = function () {
    if (LC._glowTex) return LC._glowTex;
    const THREE = window.THREE;
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.18, 'rgba(255,255,255,0.55)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.14)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    LC._glowTex = new THREE.CanvasTexture(c);
    LC._glowTex.colorSpace = THREE.SRGBColorSpace;
    return LC._glowTex;
  };

  /**
   * Additive blending that leaves the alpha channel untouched: only opaque
   * meshes (the gems) mark coverage, which the victory overlay composite uses
   * to hide the dungeon behind them while glows stay purely additive.
   */
  LC.additiveBlend = function () {
    const THREE = window.THREE;
    return {
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.SrcAlphaFactor,
      blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
    };
  };

  /** Additive glow sprite. */
  LC.makeGlow = function (color, size, opacity = 1) {
    const THREE = window.THREE;
    const mat = new THREE.SpriteMaterial({
      map: LC.glowTexture(),
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      ...LC.additiveBlend(),
      fog: false,
    });
    const s = new THREE.Sprite(mat);
    s.scale.set(size, size, size);
    s.renderOrder = 2;
    return s;
  };

  // Point-sprite materials need the drawing-buffer height to size their points.
  LC.pointMaterials = [];
  LC.pointScale = { value: 400 };
})();
