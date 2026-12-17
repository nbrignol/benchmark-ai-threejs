/* ==========================================================================
   The Lost Castle — level layout and grid logic
   One character = one cell = one floor slab (LC.CELL metres).
   Cell (x, z) is centred on world (x * CELL, z * CELL).

   #  wall            .  floor            @  start (floor)
   t  wall + torch    f  wall + banner    D  wall + wooden door
   G  floating gem    A  altar (a gem floats above it)
   P  pillar          S  skeleton         B  barrels
   C  crates          r  rubble
   ========================================================================== */
(function () {
  'use strict';
  const LC = window.LC;

  LC.MAP = [
    '#####################',
    '###t#f#t#f####t###t##',
    '##.........###..A..##',
    '##..P...P..###.....##',
    '#t....G....###.....##',
    '##.................##',
    '##..P...P..###.S...##',
    '##........B###....r##',
    '#####.##t############',
    '#####........########',
    '####t.####.G.t#######',
    '##......##..S########',
    '##B.....t############',
    '#t......#############',
    '##..@..C#############',
    '##.C...B#############',
    '###D#################',
  ];

  const WALLS = '#tfD';
  const BLOCKING_PROPS = 'APSBCr';
  const DIRS = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] };

  class Level {
    constructor(rows) {
      this.rows = rows;
      this.h = rows.length;
      this.w = rows[0].length;
      this.start = null;
      this.gems = [];      // { x, z, altar }
      this.props = [];     // { type, x, z }
      this.wallDecor = []; // { type: 'torch'|'banner'|'door', x, z, dir:[dx,dz] } — dir points to the floor
      for (let z = 0; z < this.h; z++) {
        if (rows[z].length !== this.w) throw new Error('Map row ' + z + ' has a wrong length');
        for (let x = 0; x < this.w; x++) {
          const c = rows[z][x];
          if (c === '@') this.start = { x, z };
          else if (c === 'G') this.gems.push({ x, z, altar: false });
          else if (c === 'A') { this.gems.push({ x, z, altar: true }); this.props.push({ type: 'altar', x, z }); }
          else if (c === 'P') this.props.push({ type: 'pillar', x, z });
          else if (c === 'S') this.props.push({ type: 'skeleton', x, z });
          else if (c === 'B') this.props.push({ type: 'barrels', x, z });
          else if (c === 'C') this.props.push({ type: 'crates', x, z });
          else if (c === 'r') this.props.push({ type: 'rubble', x, z });
          else if (c === 't' || c === 'f' || c === 'D') {
            const type = c === 't' ? 'torch' : c === 'f' ? 'banner' : 'door';
            this.wallDecor.push({ type, x, z, dir: this.facing(x, z) });
          }
        }
      }
      // gems are ordered from the start outwards so the seeds are stable
      this.gems.sort((a, b) => Math.hypot(a.x - this.start.x, a.z - this.start.z) - Math.hypot(b.x - this.start.x, b.z - this.start.z));
    }

    char(x, z) { return x < 0 || z < 0 || x >= this.w || z >= this.h ? '#' : this.rows[z][x]; }
    isFloor(x, z) { return WALLS.indexOf(this.char(x, z)) < 0; }
    isWall(x, z) { return !this.isFloor(x, z); }
    isWalkable(x, z) { return this.isFloor(x, z) && BLOCKING_PROPS.indexOf(this.char(x, z)) < 0; }
    floorNeighbours(x, z) {
      let n = 0;
      for (const d of Object.values(DIRS)) if (this.isFloor(x + d[0], z + d[1])) n++;
      return n;
    }
    /** For a decorated wall cell, the direction of the floor it faces (prefers room-like cells). */
    facing(x, z) {
      let best = null, bestScore = -1;
      for (const d of Object.values(DIRS)) {
        const nx = x + d[0], nz = z + d[1];
        if (nx < 0 || nz < 0 || nx >= this.w || nz >= this.h) continue;
        if (WALLS.indexOf(this.rows[nz][nx]) >= 0) continue;
        const score = this.floorNeighbours(nx, nz);
        if (score > bestScore) { bestScore = score; best = d; }
      }
      return best || [0, 1];
    }

    // ---- coordinates -------------------------------------------------------
    toWorld(x, z) { return { x: x * LC.CELL, z: z * LC.CELL }; }
    toCell(X, Z) { return { x: Math.round(X / LC.CELL), z: Math.round(Z / LC.CELL) }; }
    walkableAt(X, Z) { const c = this.toCell(X, Z); return this.isWalkable(c.x, c.z); }

    /** Is the straight segment A→B free for a body of radius r? */
    segmentClear(ax, az, bx, bz, r = 0.32) {
      const len = Math.hypot(bx - ax, bz - az);
      const steps = Math.max(1, Math.ceil(len / 0.1));
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const x = ax + (bx - ax) * t, z = az + (bz - az) * t;
        if (!this.walkableAt(x + r, z + r) || !this.walkableAt(x - r, z + r) ||
            !this.walkableAt(x + r, z - r) || !this.walkableAt(x - r, z - r)) return false;
      }
      return true;
    }

    /** A* over walkable cells (8 directions, no corner cutting). Returns a list of cells or null. */
    findPath(from, to) {
      if (!this.isWalkable(to.x, to.z)) return null;
      const key = (x, z) => z * this.w + x;
      const open = [{ x: from.x, z: from.z, g: 0, f: 0 }];
      const came = new Map();
      const gScore = new Map([[key(from.x, from.z), 0]]);
      const h = (x, z) => { const dx = Math.abs(x - to.x), dz = Math.abs(z - to.z); return Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz); };
      const closed = new Set();
      while (open.length) {
        let bi = 0;
        for (let i = 1; i < open.length; i++) if (open[i].f < open[bi].f) bi = i;
        const cur = open.splice(bi, 1)[0];
        const ck = key(cur.x, cur.z);
        if (cur.x === to.x && cur.z === to.z) {
          const path = [{ x: cur.x, z: cur.z }];
          let k = ck;
          while (came.has(k)) { k = came.get(k); path.unshift({ x: k % this.w, z: Math.floor(k / this.w) }); }
          return path;
        }
        if (closed.has(ck)) continue;
        closed.add(ck);
        for (let dx = -1; dx <= 1; dx++) {
          for (let dz = -1; dz <= 1; dz++) {
            if (!dx && !dz) continue;
            const nx = cur.x + dx, nz = cur.z + dz;
            if (!this.isWalkable(nx, nz)) continue;
            if (dx && dz && (!this.isWalkable(cur.x + dx, cur.z) || !this.isWalkable(cur.x, cur.z + dz))) continue;
            const nk = key(nx, nz);
            const g = cur.g + (dx && dz ? Math.SQRT2 : 1);
            if (gScore.has(nk) && gScore.get(nk) <= g) continue;
            gScore.set(nk, g);
            came.set(nk, ck);
            open.push({ x: nx, z: nz, g, f: g + h(nx, nz) });
          }
        }
      }
      return null;
    }

    /**
     * Waypoints (world coordinates) from the current position to the centre of `goal`.
     * Straight line whenever possible; otherwise an A* path pulled taut so that every
     * leg is still a straight segment.
     */
    route(posX, posZ, goal) {
      const end = this.toWorld(goal.x, goal.z);
      if (this.segmentClear(posX, posZ, end.x, end.z)) return [end];
      const cells = this.findPath(this.toCell(posX, posZ), goal);
      if (!cells) return null;
      const pts = [{ x: posX, z: posZ }].concat(cells.slice(1).map((c) => this.toWorld(c.x, c.z)));
      if (pts.length === 1) pts.push(end);
      const out = [];
      let i = 0;
      while (i < pts.length - 1) {
        let j = pts.length - 1;
        while (j > i + 1 && !this.segmentClear(pts[i].x, pts[i].z, pts[j].x, pts[j].z)) j--;
        out.push(pts[j]);
        i = j;
      }
      return out;
    }

    /** Closest walkable cell to (x, z) — used when clicking a prop, the altar or a gem. */
    nearestWalkable(x, z, fromX, fromZ) {
      if (this.isWalkable(x, z)) return { x, z };
      let best = null, bestD = Infinity;
      for (let r = 1; r <= 3 && !best; r++) {
        for (let dz = -r; dz <= r; dz++) {
          for (let dx = -r; dx <= r; dx++) {
            if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
            const nx = x + dx, nz = z + dz;
            if (!this.isWalkable(nx, nz)) continue;
            // prefer orthogonal neighbours, then whichever is closest to the player
            const d = Math.hypot(dx, dz) * 10 + Math.hypot(nx - fromX, nz - fromZ);
            if (d < bestD) { bestD = d; best = { x: nx, z: nz }; }
          }
        }
      }
      return best;
    }

    /** Does a ray cross a wall cell within `dist` metres? */
    rayBlocked(origin, dir, dist) {
      for (let d = 0; d < dist; d += 0.05) {
        const c = this.toCell(origin.x + dir.x * d, origin.z + dir.z * d);
        if (this.isWall(c.x, c.z)) return true;
      }
      return false;
    }

    /**
     * March a 3D ray through the grid. Returns the floor cell under the click:
     * the slab that was hit, or the last floor cell in front of a wall.
     */
    pick(origin, dir, maxDist = 45) {
      if (dir.y > 0.02) return null; // looking at the ceiling
      const step = 0.04;
      let last = null;
      for (let d = 0; d < maxDist; d += step) {
        const X = origin.x + dir.x * d, Y = origin.y + dir.y * d, Z = origin.z + dir.z * d;
        const c = this.toCell(X, Z);
        if (this.isWall(c.x, c.z)) return last ? { x: last.x, z: last.z, wall: true } : null;
        last = c;
        if (Y <= 0.02) return { x: c.x, z: c.z, wall: false };
      }
      return null;
    }
  }

  LC.Level = Level;
})();
