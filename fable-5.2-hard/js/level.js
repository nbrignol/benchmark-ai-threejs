/* The Lost Castle — level: the dungeon, built from an ASCII map.
   One character = one 2 m cell = one floor slab. Walls are real stones (instanced),
   props are merged into a single mesh, and the same grid answers every collision question. */
(function () {
  'use strict';
  const LC = window.LC;
  const THREE = window.THREE;
  if (!THREE) return;

  const G = LC.geo, A = LC.assets, S = LC.shaders, PAL = A.PAL;
  const CELL = LC.CELL, H = LC.WALL_H;

  /*  # wall      . floor     P start     1 3 gems (the second one floats above the altar)
      D doorway   G doorway with an iron gate
      A altar     a dais side (candelabra)     p pillar     S skeleton
      B barrels   C crates    R rubble    T treasure chest  b bench                      */
  const MAP = [
    '#################',
    '######..aAa..####',
    '#....#.......#..#',
    '#.1S.#.p...p.#..#',
    '#....D.......D..#',
    '#....#.......#..#',
    '#B...#.p...p.#R.#',
    '##.###.......#..#',
    '##.###.......#..#',
    '##.#####D#####..#',
    '##G#####.###....#',
    '#...###C..#.....#',
    '#.P.###...D..3..#',
    '#..b###B.R#..T..#',
    '#################',
  ];

  // Props that occupy their cell: how far their footprint stays from the cell edge, and whether they hide what is behind.
  const SOLID = {
    A: { inset: 0, tall: false }, a: { inset: 0, tall: false }, p: { inset: 0.5, tall: true },
    S: { inset: 0.12, tall: false }, B: { inset: 0.2, tall: false }, C: { inset: 0.2, tall: false },
    R: { inset: 0.2, tall: false }, T: { inset: 0.3, tall: false }, b: { inset: 0.15, tall: false },
  };

  // side = which wall of the cell carries the torch; pillar torches hang on that face of the pillar.
  const TORCHES = [
    { c: 3, r: 11, side: 'N' },
    { c: 2, r: 8, side: 'W' },
    { c: 4, r: 3, side: 'E' },
    { c: 7, r: 6, side: 'E', pillar: true },
    { c: 11, r: 3, side: 'W', pillar: true },
    { c: 10, r: 8, side: 'S' },
    { c: 15, r: 5, side: 'E' },
    { c: 8, r: 13, side: 'S' },
    { c: 12, r: 10, side: 'N' },
  ];
  const BANNERS = [
    { c: 6, r: 2, side: 'W' }, { c: 12, r: 2, side: 'E' }, { c: 6, r: 7, side: 'W' }, { c: 12, r: 7, side: 'E' },
    { c: 1, r: 4, side: 'W' }, { c: 14, r: 13, side: 'S', hex: 0x2c3f7a }, { c: 12, r: 13, side: 'S', hex: 0x2c3f7a },
  ];
  const CHAINS = [
    { c: 1, r: 13, dx: -0.55, dz: 0.5, len: 1.7 }, { c: 1, r: 12, dx: -0.6, dz: -0.2, len: 2.2 },
    { c: 4, r: 6, dx: 0.5, dz: 0.55, len: 1.5 }, { c: 15, r: 2, dx: 0.5, dz: -0.5, len: 1.9 },
    { c: 9, r: 5, dx: 0, dz: 0, len: 1.1 },
  ];
  const CANDLES = [
    { c: 4, r: 2, dx: 0.55, dz: -0.55 }, { c: 3, r: 4, dx: 0.1, dz: -0.75 }, { c: 11, r: 13, dx: -0.6, dz: 0.55 },
    { c: 15, r: 13, dx: 0.5, dz: 0.5 }, { c: 7, r: 1, dx: 0.1, dz: -0.55 }, { c: 11, r: 1, dx: -0.1, dz: -0.55 },
    { c: 1, r: 11, dx: -0.5, dz: -0.5 },
  ];
  const COBWEBS = [
    { c: 1, r: 11, sx: -1, sz: -1 }, { c: 3, r: 13, sx: 1, sz: 1 }, { c: 1, r: 2, sx: -1, sz: -1 }, { c: 4, r: 6, sx: 1, sz: 1 },
    { c: 15, r: 2, sx: 1, sz: -1 }, { c: 7, r: 13, sx: -1, sz: 1 }, { c: 11, r: 13, sx: -1, sz: 1 }, { c: 12, r: 8, sx: 1, sz: 1 },
  ];

  const COURSES = [0.62, 0.5, 0.56, 0.5, 0.6, 0.52, 0.56, 0.54]; // sums to WALL_H

  const _m = new THREE.Matrix4();
  const _q = new THREE.Quaternion();
  const _e = new THREE.Euler();
  const _p = new THREE.Vector3();
  const _s = new THREE.Vector3();
  const _c = new THREE.Color();

  LC.materials = LC.materials || {};
  /** The one lit material of the game: flat facets, colours baked in vertices / instances. */
  LC.materials.flat = function () {
    return (LC.materials._flat = LC.materials._flat || new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  };

  /**
   * Fill an InstancedMesh with dressed stones covering one straight piece of wall.
   * `place(u, y, w, h)` receives the centre along the run, the centre height and the size of each stone.
   */
  LC.layStones = function (length, courses, rnd, place, wMin, wMax) {
    wMin = wMin || 0.55;
    wMax = wMax || 1.18;
    let y = 0;
    for (let j = 0; j < courses.length; j++) {
      const h = courses[j];
      let u = -0.05 - rnd() * 0.5;
      const end = length + 0.05;
      while (u < end - 0.02) {
        let w = rnd.range(wMin, wMax);
        if (end - (u + w) < 0.38) w = end - u;
        const u0 = Math.max(u, -0.05), u1 = Math.min(u + w, end);
        if (u1 - u0 > 0.12) place((u0 + u1) / 2, y + h / 2, u1 - u0, h, j);
        u += w;
      }
      y += h;
    }
  };

  class Level {
    /** @param {{shadowSize:number, shadowLights:number, liveShadows:boolean}} quality */
    constructor(quality) {
      this.quality = quality;
      this.rows = MAP.length;
      this.cols = MAP[0].length;
      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color(0x05060b);
      this.scene.fog = new THREE.FogExp2(0x070810, 0.034);
      this.torches = [];
      this.gemSpots = [];
      this.start = { x: 0, z: 0, yaw: 0 };
      this.flat = LC.materials.flat();
      this.props = [];
      this.rnd = LC.rng(20261217);

      this._parse();
      this._buildFloorAndCeiling();
      this._buildWalls();
      this._buildProps();
      this._buildLights();
      this._buildAtmosphere();
    }

    /* ------------------------------------------------------------ grid */
    ch(c, r) {
      return r < 0 || r >= this.rows || c < 0 || c >= this.cols ? '#' : MAP[r][c];
    }
    isWall(c, r) {
      return this.ch(c, r) === '#';
    }
    /** A slab the player may stand on. */
    isWalkable(c, r) {
      const k = this.ch(c, r);
      return k !== '#' && !SOLID[k];
    }
    center(c, r) {
      return { x: (c + 0.5) * CELL, z: (r + 0.5) * CELL };
    }
    cellAt(x, z) {
      return { c: Math.floor(x / CELL), r: Math.floor(z / CELL) };
    }

    _parse() {
      this.half = [];
      this.tall = [];
      for (let r = 0; r < this.rows; r++) {
        this.half.push([]);
        this.tall.push([]);
        for (let c = 0; c < this.cols; c++) {
          const k = MAP[r][c];
          const solid = SOLID[k];
          this.half[r].push(k === '#' ? CELL / 2 : solid ? CELL / 2 - solid.inset : 0);
          this.tall[r].push(k === '#' || !!(solid && solid.tall));
          const p = this.center(c, r);
          if (k === 'P') this.start = { x: p.x, z: p.z, yaw: 0 };
          if (k === '1' || k === '3') this.gemSpots.push({ x: p.x, y: 1.22, z: p.z, radius: 1.6, order: +k });
          if (k === 'A') this.gemSpots.push({ x: p.x, y: 2.02, z: p.z + 0.05, radius: CELL + 0.35, order: 2 });
        }
      }
      this.gemSpots.sort((a, b) => a.order - b.order);
    }

    /** True if a disc of radius `rad` at (x, z) touches a wall or a solid prop. */
    pointBlocked(x, z, rad) {
      const c0 = Math.floor(x / CELL), r0 = Math.floor(z / CELL);
      for (let r = r0 - 1; r <= r0 + 1; r++)
        for (let c = c0 - 1; c <= c0 + 1; c++) {
          const half = r < 0 || r >= this.rows || c < 0 || c >= this.cols ? CELL / 2 : this.half[r][c];
          if (!half) continue;
          const dx = Math.max(Math.abs(x - (c + 0.5) * CELL) - half, 0);
          const dz = Math.max(Math.abs(z - (r + 0.5) * CELL) - half, 0);
          if (dx * dx + dz * dz < rad * rad) return true;
        }
      return false;
    }
    /** Can a body of radius `rad` slide in a straight line between two points? */
    segmentBlocked(x0, z0, x1, z1, rad) {
      const len = Math.hypot(x1 - x0, z1 - z0);
      const n = Math.max(1, Math.ceil(len / 0.08));
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        if (this.pointBlocked(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, rad)) return true;
      }
      return false;
    }
    /** Is the line of sight between two points cut by a wall or a pillar? */
    viewBlocked(x0, z0, x1, z1) {
      const len = Math.hypot(x1 - x0, z1 - z0);
      const n = Math.max(1, Math.ceil(len / 0.1));
      for (let i = 0; i < n; i++) {
        const t = i / n;
        const x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
        const c = Math.floor(x / CELL), r = Math.floor(z / CELL);
        if (r < 0 || r >= this.rows || c < 0 || c >= this.cols) return true;
        if (!this.tall[r][c]) continue;
        const half = this.half[r][c];
        if (Math.abs(x - (c + 0.5) * CELL) < half && Math.abs(z - (r + 0.5) * CELL) < half) return true;
      }
      return false;
    }

    /** Where something hangs: on a wall of the cell, or on a face of the pillar standing in it. */
    mount(c, r, side, pillar, out) {
      const p = this.center(c, r);
      const d = pillar ? 0.34 : CELL / 2;
      const s = pillar ? -1 : 1; // on a pillar the normal points away from the cell centre
      const o = out || 0;
      switch (side) {
        case 'N': return { x: p.x, z: p.z - d + s * o, yaw: pillar ? Math.PI : 0, nx: 0, nz: s };
        case 'S': return { x: p.x, z: p.z + d - s * o, yaw: pillar ? 0 : Math.PI, nx: 0, nz: -s };
        case 'W': return { x: p.x - d + s * o, z: p.z, yaw: pillar ? -Math.PI / 2 : Math.PI / 2, nx: s, nz: 0 };
        default: return { x: p.x + d - s * o, z: p.z, yaw: pillar ? Math.PI / 2 : -Math.PI / 2, nx: -s, nz: 0 };
      }
    }

    /* ----------------------------------------------- floor and ceiling */
    _buildFloorAndCeiling() {
      const rnd = this.rnd;
      const cells = [];
      for (let r = 0; r < this.rows; r++) for (let c = 0; c < this.cols; c++) if (!this.isWall(c, r)) cells.push([c, r]);

      // one slab per cell: this is the grid the player clicks on
      const slabGeos = [0, 1, 2].map((i) =>
        G.xf(G.stone(11 + i, { nx: 3, ny: 3, bevel: 0.03, bevelDepth: 0.34, rough: 0.16, jitter: 0.1 }), { rx: -Math.PI / 2 })
      );
      const tones = [0x6d7283, 0x5e6374, 0x777a86, 0x66606a, 0x596270];
      const slabs = slabGeos.map((g) => new THREE.InstancedMesh(g, this.flat, cells.length));
      const counts = [0, 0, 0];
      const thick = 0.24;
      for (const [c, r] of cells) {
        const v = Math.floor(rnd() * 3);
        const p = this.center(c, r);
        _e.set(rnd.range(-0.006, 0.006), Math.floor(rnd() * 4) * (Math.PI / 2), rnd.range(-0.006, 0.006));
        _m.compose(_p.set(p.x, -thick / 2 + rnd.range(-0.012, 0.004), p.z), _q.setFromEuler(_e), _s.set(CELL - 0.05, thick, CELL - 0.05));
        slabs[v].setMatrixAt(counts[v], _m);
        _c.set(rnd.pick(tones)).multiplyScalar(rnd.range(0.82, 1.1));
        slabs[v].setColorAt(counts[v], _c);
        counts[v]++;
      }
      slabs.forEach((m, i) => {
        m.count = counts[i];
        m.receiveShadow = true;
        m.instanceMatrix.needsUpdate = true;
        this.scene.add(m);
      });

      // dark bed under the joints
      const bed = new THREE.Mesh(new THREE.PlaneGeometry(this.cols * CELL, this.rows * CELL), new THREE.MeshBasicMaterial({ color: 0x08090d }));
      bed.rotation.x = -Math.PI / 2;
      bed.position.set((this.cols * CELL) / 2, -0.1, (this.rows * CELL) / 2);
      this.scene.add(bed);

      // ceiling slabs and beams
      const ceilGeo = G.xf(G.stone(21, { nx: 2, ny: 2, bevel: 0.03, bevelDepth: 0.3, rough: 0.2 }), { rx: Math.PI / 2 });
      const ceil = new THREE.InstancedMesh(ceilGeo, this.flat, cells.length);
      const beamGeo = G.paint(G.clean(G.box(CELL, 0.3, 0.3)), 0xffffff, 0.12);
      const beams = new THREE.InstancedMesh(beamGeo, this.flat, cells.length);
      let nb = 0;
      cells.forEach(([c, r], i) => {
        const p = this.center(c, r);
        _m.compose(_p.set(p.x, H + 0.14, p.z), _q.identity(), _s.set(CELL - 0.03, 0.28, CELL - 0.03));
        ceil.setMatrixAt(i, _m);
        _c.set(0x4c4f5e).multiplyScalar(rnd.range(0.75, 1.05));
        ceil.setColorAt(i, _c);
        if (r % 2 === 1) {
          _m.compose(_p.set(p.x, H - 0.13, p.z + rnd.range(-0.03, 0.03)), _q.identity(), _s.set(1, 1, 1));
          beams.setMatrixAt(nb, _m);
          _c.set(PAL.woodDark).multiplyScalar(rnd.range(0.8, 1.15));
          beams.setColorAt(nb++, _c);
        }
      });
      beams.count = nb;
      ceil.receiveShadow = beams.receiveShadow = true;
      this.scene.add(ceil, beams);
    }

    /* ----------------------------------------------------------- walls */
    _buildWalls() {
      const rnd = this.rnd;
      // plain blocks behind the stones: they are the mortar, and they are what casts the shadows
      const cores = [];
      for (let r = 0; r < this.rows; r++)
        for (let c = 0; c < this.cols; c++) {
          if (!this.isWall(c, r)) continue;
          let near = false;
          for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if (!this.isWall(c + dc, r + dr)) near = true;
          if (near) cores.push([c, r]);
        }
      const coreMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(CELL, H, CELL), new THREE.MeshLambertMaterial({ color: PAL.mortar }), cores.length);
      cores.forEach(([c, r], i) => {
        const p = this.center(c, r);
        coreMesh.setMatrixAt(i, _m.makeTranslation(p.x, H / 2, p.z));
      });
      coreMesh.castShadow = true;
      this.scene.add(coreMesh);

      // straight runs of wall faces, one per side
      const runs = [];
      const scan = (outer, inner, has, make) => {
        for (let a = 0; a < outer; a++) {
          let start = -1;
          for (let b = 0; b <= inner; b++) {
            const on = b < inner && has(a, b);
            if (on && start < 0) start = b;
            if (!on && start >= 0) {
              runs.push(make(a, start, b - start));
              start = -1;
            }
          }
        }
      };
      // origin of the run, direction along it, yaw that turns a stone's +Z into the wall normal
      scan(this.rows, this.cols, (r, c) => !this.isWall(c, r) && this.isWall(c, r - 1), (r, c, n) => ({ x: c * CELL, z: r * CELL, ux: 1, uz: 0, yaw: 0, len: n * CELL }));
      scan(this.rows, this.cols, (r, c) => !this.isWall(c, r) && this.isWall(c, r + 1), (r, c, n) => ({ x: c * CELL, z: (r + 1) * CELL, ux: 1, uz: 0, yaw: Math.PI, len: n * CELL }));
      scan(this.cols, this.rows, (c, r) => !this.isWall(c, r) && this.isWall(c - 1, r), (c, r, n) => ({ x: c * CELL, z: r * CELL, ux: 0, uz: 1, yaw: Math.PI / 2, len: n * CELL }));
      scan(this.cols, this.rows, (c, r) => !this.isWall(c, r) && this.isWall(c + 1, r), (c, r, n) => ({ x: (c + 1) * CELL, z: r * CELL, ux: 0, uz: 1, yaw: -Math.PI / 2, len: n * CELL }));

      const variants = [
        G.stone(1, { nx: 2, ny: 2, bevel: 0.06, bevelDepth: 0.22, rough: 0.1 }),
        G.stone(2, { nx: 3, ny: 2, bevel: 0.055, bevelDepth: 0.2, rough: 0.12 }),
        G.stone(3, { nx: 2, ny: 1, bevel: 0.07, bevelDepth: 0.24, rough: 0.08 }),
      ];
      const lists = [[], [], []];
      const tones = [PAL.stone, PAL.stone, PAL.stone, PAL.stoneDark, PAL.stoneLight, 0x7f8698, PAL.stoneWarm];
      for (const run of runs) {
        const nx = Math.sin(run.yaw), nz = Math.cos(run.yaw);
        LC.layStones(run.len, COURSES, rnd, (u, y, w, h, course) => {
          const depth = 0.34;
          const out = rnd.range(0.055, 0.135);   // always proud of the mortar, even where the face is hammered in
          const gap = 0.028;
          _e.set(rnd.range(-0.02, 0.02), run.yaw + rnd.range(-0.012, 0.012), rnd.range(-0.012, 0.012));
          _m.compose(
            _p.set(run.x + run.ux * u + nx * (out - depth / 2), y, run.z + run.uz * u + nz * (out - depth / 2)),
            _q.setFromEuler(_e),
            _s.set(w - gap, h - gap, depth)
          );
          _c.set(rnd.pick(tones)).multiplyScalar(rnd.range(0.86, 1.1));
          if (course < 1) _c.multiply(new THREE.Color(0.8, 0.92, 0.82));        // damp, mossy foot of the walls
          if (course > 6) _c.multiplyScalar(0.84);                              // soot under the ceiling
          lists[Math.floor(rnd() * 3)].push({ m: _m.clone(), c: _c.clone() });
        }, 0.7, 1.5);
      }
      lists.forEach((list, i) => {
        const mesh = new THREE.InstancedMesh(variants[i], this.flat, list.length);
        list.forEach((it, k) => {
          mesh.setMatrixAt(k, it.m);
          mesh.setColorAt(k, it.c);
        });
        mesh.receiveShadow = true;
        this.scene.add(mesh);
      });
      this.stoneCount = lists.reduce((n, l) => n + l.length, 0);
    }

    /* ----------------------------------------------------------- props */
    _add(geo, x, y, z, yaw, s) {
      this.props.push(G.xf(geo, { x, y: y || 0, z, ry: yaw || 0, s: s === undefined ? 1 : s }));
    }

    _buildProps() {
      const rnd = this.rnd;
      this.flames = [];      // {x, y, z, size}
      this.glows = [];
      this.unshadowed = [];  // torches cast no shadow: their own light sits right above them
      const scene = this.scene;

      for (let r = 0; r < this.rows; r++)
        for (let c = 0; c < this.cols; c++) {
          const k = MAP[r][c];
          const p = this.center(c, r);
          if (k === 'D' || k === 'G') {
            const alongZ = this.isWall(c - 1, r) && this.isWall(c + 1, r);
            this._add(A.arch(), p.x, 0, p.z, alongZ ? 0 : Math.PI / 2);
            if (k === 'G') this._add(A.gate(), p.x - 0.72, 0, p.z - 0.36, 1.69); // swung open against the wall
          } else if (k === 'p') {
            this._add(A.pillar(), p.x, 0, p.z, 0);
          } else if (k === 'A') {
            const altar = A.altar();
            this._add(altar.geo, p.x, 0, p.z, 0);
            altar.flames.forEach((f) => this.flames.push({ x: p.x + f[0], y: f[1], z: p.z + f[2], size: 0.1 }));
          } else if (k === 'S') {
            this._add(A.skeleton(), p.x, 0.012, p.z, -Math.PI / 2);
          } else if (k === 'B') {
            this._add(A.barrels(c * 7 + r), p.x, 0, p.z, rnd() * 6);
          } else if (k === 'C') {
            this._add(A.crates(c * 5 + r), p.x, 0, p.z, rnd() * 0.6);
          } else if (k === 'R') {
            this._add(A.rubble(c * 3 + r), p.x, 0, p.z, rnd() * 6);
          } else if (k === 'T') {
            const chest = A.chest();
            this._add(chest.geo, p.x, 0, p.z + 0.25, Math.PI);
            const glow = A.glow(1.6, 1.0, 0.3, 1.5, 0.55);
            glow.position.set(p.x, chest.glow[1], p.z + 0.2);
            scene.add(glow);
            this.glows.push({ sprite: glow, base: 0.55, phase: 4 });
          } else if (k === 'b') {
            this._add(A.bench(), p.x + 0.55, 0, p.z, Math.PI / 2);
            this._add(A.bucket(), p.x - 0.5, 0, p.z + 0.55, 0.4);
          }
        }

      // torches
      const torchY = 2.05;
      TORCHES.forEach((t, i) => {
        const m = this.mount(t.c, t.r, t.side, t.pillar, t.pillar ? 0 : 0.1);
        const torch = A.torch();
        this.unshadowed.push(G.xf(torch.geo, { x: m.x, y: torchY, z: m.z, ry: m.yaw }));
        const f = torch.flame;
        const fx = m.x + m.nx * f[2], fz = m.z + m.nz * f[2], fy = torchY + f[1];
        const flame = A.flame(0.34, i * 2.1);
        flame.position.set(fx, fy, fz);
        scene.add(flame);
        const glow = A.glow(1.5, 0.62, 0.16, 1.5, 0.8);
        glow.position.set(fx, fy + 0.14, fz);
        scene.add(glow);
        // in a one-cell corridor the facing wall is a metre away: a softer light, hung nearer the middle
        const narrow = this.isWall(t.c + Math.round(m.nx), t.r + Math.round(m.nz));
        const off = narrow ? 0.62 : 0.3;
        this.torches.push({
          x: fx, y: fy, z: fz, phase: i * 1.93 + 0.4, glow, flame,
          light: new THREE.Vector3(fx + m.nx * off, fy + 0.22, fz + m.nz * off),
          gain: narrow ? 0.42 : 1,
          shadowW: 0, plain: null,
        });
      });

      BANNERS.forEach((b) => {
        const m = this.mount(b.c, b.r, b.side, false, 0.11);
        this._add(A.banner(b.hex), m.x, 3.55, m.z, m.yaw);
      });
      CHAINS.forEach((ch) => {
        const p = this.center(ch.c, ch.r);
        this._add(A.chain(ch.len), p.x + ch.dx, H - 0.02, p.z + ch.dz, rnd() * 3);
      });
      CANDLES.forEach((cd, i) => {
        const p = this.center(cd.c, cd.r);
        const set = A.candles(40 + i);
        const x = p.x + cd.dx, z = p.z + cd.dz;
        this._add(set.geo, x, 0.005, z, 0);
        set.flames.forEach((f) => this.flames.push({ x: x + f[0], y: f[1] + 0.005, z: z + f[2], size: 0.085 }));
        const glow = A.glow(1.3, 0.6, 0.2, 0.9, 0.5);
        glow.position.set(x, 0.3, z);
        scene.add(glow);
        this.glows.push({ sprite: glow, base: 0.5, phase: i * 1.7 });
      });
      // bones in the cell where the adventure starts
      {
        const p = this.center(1, 13);
        const b = [
          G.part(G.limb([0, 0.03, 0], [0.34, 0.03, 0.1], 0.024), PAL.bone, null, 0.05),
          G.part(G.limb([0.1, 0.03, 0.28], [0.3, 0.03, -0.06], 0.02), PAL.boneShade, null, 0.05),
          G.part(G.ico(0.11, 1), PAL.bone, { x: -0.22, y: 0.1, z: 0.2, sx: 1.1 }, 0.05),
        ];
        this._add(G.merge(b), p.x - 0.35, 0.005, p.z - 0.15, 0.6);
      }

      // moonlit window above the altar
      {
        const m = this.mount(9, 1, 'N', false, 0.13);
        const win = A.window();
        const sill = 2.12;
        this._add(win.geo, m.x, sill, m.z, m.yaw);
        const glass = new THREE.Mesh(win.glass, new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(0.16, 0.3, 0.82), fog: false }));
        glass.position.set(m.x, sill, m.z);
        scene.add(glass);
        const glow = A.glow(0.3, 0.5, 1.3, 3.6, 0.3);
        glow.position.set(m.x, sill + 1.25, m.z + 0.35);
        scene.add(glow);
        this.window = { x: m.x, y: sill, z: m.z };
      }

      // candle flames (emissive only: the bloom does the rest)
      this.flames.forEach((f, i) => {
        const fl = A.flame(f.size, i * 1.31, true);
        fl.position.set(f.x, f.y, f.z);
        scene.add(fl);
      });
      // one soft halo per group of altar candles
      {
        const p = this.center(9, 1);
        for (const dx of [-2.05, -0.74, 0.74, 2.05]) {
          const tallOne = Math.abs(dx) > 1;
          const glow = A.glow(1.4, 0.66, 0.2, tallOne ? 1.2 : 0.7, 0.55);
          glow.position.set(p.x + dx, tallOne ? 1.95 : 1.7, p.z);
          scene.add(glow);
          this.glows.push({ sprite: glow, base: 0.55, phase: dx * 3 });
        }
      }

      const mesh = new THREE.Mesh(G.merge(this.props), this.flat);
      mesh.castShadow = mesh.receiveShadow = true;
      const torchMesh = new THREE.Mesh(G.merge(this.unshadowed), this.flat);
      scene.add(mesh, torchMesh);
      this.props = this.unshadowed = null;

      // cobwebs in a few upper corners
      const webMat = new THREE.LineBasicMaterial({ color: 0xcfd6e6, transparent: true, opacity: 0.16, depthWrite: false });
      COBWEBS.forEach((w) => {
        const p = this.center(w.c, w.r);
        const web = new THREE.LineSegments(A.cobweb(0.95), webMat);
        web.position.set(p.x + w.sx * (CELL / 2 - 0.13), H - 0.03, p.z + w.sz * (CELL / 2 - 0.13));
        web.scale.set(-w.sx, 1, -w.sz);
        scene.add(web);
      });
    }

    /* ---------------------------------------------------------- lights */
    _buildLights() {
      const q = this.quality;
      const scene = this.scene;
      scene.add(new THREE.HemisphereLight(0x6c80ba, 0x2b2a3a, 1.05));

      // a faint lantern that follows the player keeps every corner readable
      this.lantern = new THREE.PointLight(0xb9c4f0, 2.6, 9, 1.5);
      scene.add(this.lantern);

      const TORCH = 0xffa45c;
      this.torchPower = 17;
      this.torches.forEach((t) => {
        t.plain = new THREE.PointLight(TORCH, this.torchPower, 13, 1.55);
        t.plain.position.copy(t.light);
        scene.add(t.plain);
      });
      // a few shadow-casting lights hop to whichever torches are nearest (their number never changes: no shader recompiles)
      this.slots = [];
      for (let i = 0; i < q.shadowLights; i++) {
        const l = new THREE.PointLight(TORCH, 0, 13, 1.55);
        l.castShadow = true;
        l.shadow.mapSize.set(q.shadowSize, q.shadowSize);
        l.shadow.camera.near = 0.12;
        l.shadow.camera.far = 13;
        l.shadow.bias = -0.0035;
        l.shadow.normalBias = 0.035;
        l.shadow.radius = 2.5;
        l.shadow.autoUpdate = false;
        scene.add(l);
        this.slots.push({ light: l, torch: null, w: 0 });
      }
      this._slotTimer = 0;
      this._frame = 0;

      // moonlight through the window, with the shadow of its mullions
      const w = this.window;
      const moon = new THREE.SpotLight(0x9dbbff, 260, 16, 0.5, 0.55, 1.2);
      moon.position.set(w.x, w.y + 1.9, w.z + 0.2);
      moon.target.position.set(w.x, 0, w.z + 4.4);
      moon.castShadow = true;
      moon.shadow.mapSize.set(q.shadowSize, q.shadowSize);
      moon.shadow.camera.near = 0.3;
      moon.shadow.camera.far = 16;
      moon.shadow.bias = -0.002;
      moon.shadow.normalBias = 0.03;
      moon.shadow.autoUpdate = false;
      moon.shadow.needsUpdate = true;
      moon.map = S.windowCookie();
      scene.add(moon, moon.target);
      this.moon = moon;

      // visible shaft of light
      const top = [[w.x - 0.62, w.y + 1.95, w.z + 0.1], [w.x + 0.62, w.y + 1.95, w.z + 0.1], [w.x + 0.62, w.y + 0.05, w.z + 0.1], [w.x - 0.62, w.y + 0.05, w.z + 0.1]];
      const bot = [[w.x - 1.5, 0.03, w.z + 6.2], [w.x + 1.5, 0.03, w.z + 6.2], [w.x + 1.5, 0.03, w.z + 2.3], [w.x - 1.5, 0.03, w.z + 2.3]];
      const pos = [], uv = [];
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        const quad = [top[i], top[j], bot[j], top[i], bot[j], bot[i]];
        const uvs = [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]];
        quad.forEach((v) => pos.push(...v));
        uvs.forEach((v) => uv.push(...v));
      }
      const sg = new THREE.BufferGeometry();
      sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
      sg.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
      const shaft = new THREE.Mesh(sg, S.shaft());
      shaft.renderOrder = 2;
      scene.add(shaft);
    }

    /* ------------------------------------------------------ atmosphere */
    _buildAtmosphere() {
      const rnd = this.rnd;
      // dust
      const n = this.quality.dust;
      const pos = new Float32Array(n * 3);
      for (let i = 0; i < n * 3; i++) pos[i] = rnd();
      const dg = new THREE.BufferGeometry();
      dg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      this.dust = new THREE.Points(dg, S.dust());
      this.dust.frustumCulled = false;
      this.scene.add(this.dust);

      // embers rising from the torches
      const per = 9;
      const ep = new Float32Array(this.torches.length * per * 3);
      const es = new Float32Array(this.torches.length * per * 3);
      this.torches.forEach((t, i) => {
        for (let k = 0; k < per; k++) {
          const o = (i * per + k) * 3;
          ep[o] = t.x + rnd.range(-0.04, 0.04);
          ep[o + 1] = t.y + 0.12;
          ep[o + 2] = t.z + rnd.range(-0.04, 0.04);
          es[o] = rnd();
          es[o + 1] = rnd.range(0.35, 0.8);
          es[o + 2] = rnd.range(0.02, 0.045);
        }
      });
      const eg = new THREE.BufferGeometry();
      eg.setAttribute('position', new THREE.BufferAttribute(ep, 3));
      eg.setAttribute('aSeed', new THREE.BufferAttribute(es, 3));
      const embers = new THREE.Points(eg, S.embers());
      embers.frustumCulled = false;
      this.scene.add(embers);
    }

    /* ---------------------------------------------------------- update */
    /** Flicker the torches and keep the shadow-casting lights on the nearest ones. */
    update(dt, t, px, pz) {
      this.dust.material.uniforms.uCam.value.set(px, 0, pz);
      this.lantern.position.set(px, LC.EYE + 0.25, pz);
      this._frame++;

      // which torches deserve real shadows?
      this._slotTimer -= dt;
      if (this._slotTimer <= 0) {
        this._slotTimer = 0.2;
        const held = new Set(this.slots.map((s) => s.torch).filter(Boolean));
        const ranked = this.torches
          .map((tc) => ({ tc, d: Math.hypot(tc.x - px, tc.z - pz) - (held.has(tc) ? 1.6 : 0) }))
          .sort((a, b) => a.d - b.d)
          .slice(0, this.slots.length)
          .map((o) => o.tc);
        this._wanted = new Set(ranked);
      }
      const wanted = this._wanted;
      const first = this._frame <= 1;
      for (const s of this.slots) {
        if (s.torch && wanted.has(s.torch)) {
          s.w = first ? 1 : Math.min(1, s.w + dt * 2.2);
        } else {
          s.w = Math.max(0, s.w - dt * 2.2);
          if (s.w === 0 || first) {
            if (s.torch) s.torch.shadowW = 0;
            s.torch = null;
            for (const tc of wanted) {
              if (!this.slots.some((o) => o.torch === tc)) {
                s.torch = tc;
                s.light.position.copy(tc.light);
                s.light.shadow.needsUpdate = true;
                if (first) s.w = 1;
                break;
              }
            }
          }
        }
        if (s.torch) s.torch.shadowW = s.w;
      }
      // living shadows: re-render one shadow map per frame with the light trembling a little
      if (this.quality.liveShadows && this.slots.length) {
        const s = this.slots[this._frame % this.slots.length];
        if (s.torch) {
          const tc = s.torch;
          s.light.position.set(
            tc.light.x + Math.sin(t * 9.1 + tc.phase) * 0.022,
            tc.light.y + Math.sin(t * 12.7 + tc.phase * 2) * 0.03,
            tc.light.z + Math.cos(t * 7.9 + tc.phase) * 0.022
          );
          s.light.shadow.needsUpdate = true;
        }
      }

      for (const tc of this.torches) {
        const f = 0.78 + 0.34 * LC.flicker(t, tc.phase);
        tc.f = f;
        tc.plain.intensity = this.torchPower * tc.gain * f * (1 - tc.shadowW);
        tc.glow.material.opacity = 0.62 + 0.3 * f;
        tc.glow.scale.setScalar(1.35 + 0.3 * f);
      }
      for (const s of this.slots) s.light.intensity = s.torch ? this.torchPower * s.torch.gain * s.torch.f * s.w : 0;
      for (const g of this.glows) g.sprite.material.opacity = g.base * (0.8 + 0.3 * LC.flicker(t * 0.8, g.phase));
    }

    /** Distance to the nearest torch (for the crackling sound). */
    nearestTorch(px, pz) {
      let best = 1e9;
      for (const tc of this.torches) best = Math.min(best, Math.hypot(tc.x - px, tc.z - pz));
      return best;
    }
  }

  LC.Level = Level;
})();
