/* ==========================================================================
   The Lost Castle — dungeon scene
   ========================================================================== */
(function () {
  'use strict';
  const LC = window.LC;

  // Torches that cast (static) shadows — the rest only light.
  const SHADOW_TORCHES = ['3,1', '7,1', '14,1', '1,13', '8,12', '13,10'];
  // Hand-tuned placement of the skeletons (cell -> options)
  const SKELETONS = {
    '12,11': { rot: 0.15, shift: [-0.3, -0.12], helmet: true },
    '15,6': { rot: -2.5, shift: [0.05, 0.1], helmet: false },
  };
  const MOON_HOLE = { x: 16, z: 3 };

  /**
   * Wall faces grouped into straight runs, each described in its own frame:
   * origin (bottom start), tangent (along the run), normal (into the room).
   */
  function computeRuns(level) {
    const C = LC.CELL, half = C / 2, H = LC.WALL_H;
    const runs = [];
    const push = (o, t, n, len) => runs.push({ origin: o, tangent: t, normal: n, length: len, height: H });
    for (const dz of [1, -1]) {
      for (let z = 0; z < level.h; z++) {
        let start = null;
        for (let x = 0; x <= level.w; x++) {
          const face = x < level.w && level.isWall(x, z) && level.isFloor(x, z + dz);
          if (face && start === null) start = x;
          if (!face && start !== null) {
            const minX = start * C - half, maxX = (x - 1) * C + half, pz = z * C + dz * half;
            if (dz === 1) push([minX, 0, pz], [1, 0, 0], [0, 0, 1], maxX - minX);
            else push([maxX, 0, pz], [-1, 0, 0], [0, 0, -1], maxX - minX);
            start = null;
          }
        }
      }
    }
    for (const dx of [1, -1]) {
      for (let x = 0; x < level.w; x++) {
        let start = null;
        for (let z = 0; z <= level.h; z++) {
          const face = z < level.h && level.isWall(x, z) && level.isFloor(x + dx, z);
          if (face && start === null) start = z;
          if (!face && start !== null) {
            const minZ = start * C - half, maxZ = (z - 1) * C + half, px = x * C + dx * half;
            if (dx === 1) push([px, 0, maxZ], [0, 0, -1], [1, 0, 0], maxZ - minZ);
            else push([px, 0, minZ], [0, 0, 1], [-1, 0, 0], maxZ - minZ);
            start = null;
          }
        }
      }
    }
    return runs;
  }

  /** A floor cell that belongs to at least one 2×2 block of floor: a "room" cell. */
  function isRoomCell(level, x, z) {
    for (const [ox, oz] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) {
      if (level.isFloor(x + ox, z + oz) && level.isFloor(x + ox + 1, z + oz) && level.isFloor(x + ox, z + oz + 1) && level.isFloor(x + ox + 1, z + oz + 1)) return true;
    }
    return false;
  }

  LC.buildWorld = function (level) {
    const THREE = window.THREE;
    const C = LC.CELL, H = LC.WALL_H;
    const A = LC.assets;
    const COL = A.COL;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#07060b');
    scene.fog = new THREE.FogExp2('#0b0a14', 0.052);
    const mats = A.makeMaterials();
    const rng = LC.rng(777);
    const updaters = [];
    const lights = [];

    // ---- ambient: cool moonlit sky / warm ground ---------------------------
    scene.add(new THREE.HemisphereLight('#7884b4', '#3b2c25', 0.95));

    // ---- floor slabs (one per grid cell) -----------------------------------
    const floorCells = [];
    for (let z = 0; z < level.h; z++) {
      for (let x = 0; x < level.w; x++) {
        if (!level.isFloor(x, z)) continue;
        let walls = 0;
        for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if (level.isWall(x + dx, z + dz)) walls++;
        floorCells.push({ x: x * C, z: z * C, cx: x, cz: z, shade: 1 - walls * 0.035 });
      }
    }
    A.buildSlabs(floorCells, mats.inst, 11, { y: -0.15, size: C - 0.07, thickness: 0.3, colors: COL.slab }).forEach((m) => scene.add(m));
    const cx = ((level.w - 1) * C) / 2, cz = ((level.h - 1) * C) / 2;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(level.w * C, level.h * C), new THREE.MeshStandardMaterial({ color: '#100d13', roughness: 1 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(cx, -0.1, cz);
    ground.receiveShadow = true;
    scene.add(ground);

    // ---- ceiling slabs + backing (with a broken hole above the altar) -------
    const ceilCells = floorCells.filter((c) => !(c.cx === MOON_HOLE.x && c.cz === MOON_HOLE.z)).map((c) => ({ x: c.x, z: c.z, shade: 1 }));
    A.buildSlabs(ceilCells, mats.inst, 23, { down: true, y: H + 0.15, size: C - 0.03, thickness: 0.3, colors: [COL.ceiling, '#34303a', '#423b45'], castShadow: true }).forEach((m) => scene.add(m));
    const back = [];
    for (const c of ceilCells) back.push(A.transform(new THREE.PlaneGeometry(C, C), [c.x, H + 0.36, c.z], [Math.PI / 2, 0, 0]));
    const backGeo = LC.addons.mergeGeometries(back.map((g) => { g.deleteAttribute('uv'); return g; }));
    const backing = new THREE.Mesh(backGeo, new THREE.MeshStandardMaterial({ color: '#0c0a0f', roughness: 1 }));
    backing.castShadow = true;
    scene.add(backing);

    // wooden beams across the big rooms
    const beams = [];
    const beamRooms = [{ x0: 2, x1: 10, z: [3, 6] }, { x0: 2, x1: 7, z: [12.5, 14.5] }];
    for (const r of beamRooms) {
      for (const bz of r.z) {
        const len = (r.x1 - r.x0 + 1) * C;
        beams.push(A.transform(LC.geo.part(new THREE.BoxGeometry(len, 0.34, 0.38), COL.woodDark, { jitter: 0.03, vary: 0.1 }), [((r.x0 + r.x1) / 2) * C, H - 0.17, bz * C + 0.5]));
        for (const s of [-1, 1]) beams.push(A.transform(LC.geo.part(new THREE.BoxGeometry(0.45, 0.3, 0.42), '#5a5660', { jitter: 0.02 }), [((r.x0 + r.x1) / 2) * C + s * (len / 2 - 0.2), H - 0.48, bz * C + 0.5]));
      }
    }
    const beamMesh = new THREE.Mesh(LC.geo.merge(beams), mats.base);
    beamMesh.castShadow = beamMesh.receiveShadow = true;
    scene.add(beamMesh);

    // ---- walls: dark mortar cores + instanced stones ------------------------
    const cores = [];
    for (let z = 0; z < level.h; z++) {
      for (let x = 0; x < level.w; x++) {
        if (!level.isWall(x, z)) continue;
        let near = false;
        for (let dz = -1; dz <= 1 && !near; dz++) for (let dx = -1; dx <= 1; dx++) if (level.isFloor(x + dx, z + dz)) near = true;
        if (near) cores.push(LC.geo.part(new THREE.BoxGeometry(C, H + 0.6, C), COL.mortar, { pos: [x * C, (H + 0.6) / 2 - 0.12, z * C], vary: 0 }));
      }
    }
    const coreMesh = new THREE.Mesh(LC.geo.merge(cores), mats.base);
    coreMesh.castShadow = coreMesh.receiveShadow = true;
    scene.add(coreMesh);
    A.buildStoneWalls(computeRuns(level), mats.inst, 5).forEach((m) => scene.add(m));

    // ---- archways over the passages between rooms ---------------------------
    for (let z = 0; z < level.h; z++) {
      for (let x = 0; x < level.w; x++) {
        if (!level.isFloor(x, z)) continue;
        const ns = level.isWall(x, z - 1) && level.isWall(x, z + 1) && level.isFloor(x - 1, z) && level.isFloor(x + 1, z);
        const ew = level.isWall(x - 1, z) && level.isWall(x + 1, z) && level.isFloor(x, z - 1) && level.isFloor(x, z + 1);
        if (!ns && !ew) continue;
        const nb = ew ? [[x, z - 1], [x, z + 1]] : [[x - 1, z], [x + 1, z]];
        if (!nb.some(([a, b]) => isRoomCell(level, a, b))) continue;
        const arch = A.arch(mats, x * 31 + z);
        arch.position.set(x * C, 0, z * C);
        arch.rotation.y = ew ? 0 : Math.PI / 2;
        arch.castShadow = arch.receiveShadow = true;
        scene.add(arch);
      }
    }

    // ---- wall decorations: torches, banners, door ---------------------------
    let bannerIdx = 0;
    for (const d of level.wallDecor) {
      const g = new THREE.Group();
      g.position.set(d.x * C + d.dir[0] * (C / 2), 0, d.z * C + d.dir[1] * (C / 2));
      g.rotation.y = Math.atan2(d.dir[0], d.dir[1]);
      scene.add(g);
      if (d.type === 'torch') {
        const torch = A.torch(mats, d.x * 7 + d.z * 3 + 1);
        torch.group.position.y = 2.2;
        g.add(torch.group);
        g.updateMatrixWorld(true);
        const lp = torch.group.localToWorld(torch.lightPos.clone().add(new THREE.Vector3(0, 0, 0.25)));
        const light = new THREE.PointLight(0xff9548, 18, 13, 2);
        light.position.copy(lp);
        if (SHADOW_TORCHES.includes(d.x + ',' + d.z)) {
          light.castShadow = true;
          light.shadow.mapSize.set(LC.isMobile ? 256 : 512, LC.isMobile ? 256 : 512);
          light.shadow.bias = -0.004;
          light.shadow.normalBias = 0.035;
          light.shadow.camera.near = 0.15;
          light.shadow.camera.far = 16;
          light.shadow.radius = 2;
        }
        scene.add(light);
        lights.push(light);
        const base = 17 + (d.x * 13 + d.z * 7) % 4;
        updaters.push((t) => {
          torch.update(t);
          light.intensity = base * (0.8 + 0.32 * torch.flicker);
        });
      } else if (d.type === 'banner') {
        const b = A.banner(mats, d.x * 5 + d.z, bannerIdx++ % 2 ? COL.clothBlue : COL.clothRed);
        g.add(b);
        const ph = d.x * 1.3;
        updaters.push((t) => { b.rotation.x = Math.sin(t * 0.8 + ph) * 0.012; });
      } else if (d.type === 'door') {
        g.add(A.door(mats, d.x * 11 + d.z));
      }
    }

    // ---- props --------------------------------------------------------------
    const gemsCfg = [];
    for (const p of level.props) {
      const X = p.x * C, Z = p.z * C;
      if (p.type === 'altar') {
        const altar = A.altar(mats);
        // face the open side
        let dir = [0, 1];
        for (const d of [[0, 1], [0, -1], [1, 0], [-1, 0]]) if (level.isWall(p.x - d[0], p.z - d[1]) && level.isWalkable(p.x + d[0], p.z + d[1])) { dir = d; break; }
        altar.group.position.set(X, 0, Z);
        altar.group.rotation.y = Math.atan2(dir[0], dir[1]);
        scene.add(altar.group);
        updaters.push((t) => altar.update(t));
        const candle = new THREE.PointLight(0xffb066, 5, 6, 2);
        candle.position.set(X + dir[0] * 0.2, 1.75, Z + dir[1] * 0.2);
        scene.add(candle);
        updaters.push((t) => { candle.intensity = 4.2 + LC.noise1(t * 11) * 1.6; });
        gemsCfg.push({ x: X - dir[0] * 0.2, z: Z - dir[1] * 0.2, y: 2.0, radius: 2.35, approach: { x: p.x + dir[0], z: p.z + dir[1] } });
      } else if (p.type === 'pillar') {
        const m = A.pillar(mats, p.x * 1.7 + p.z);
        m.position.set(X, 0, Z);
        scene.add(m);
      } else if (p.type === 'skeleton') {
        const cfg = SKELETONS[p.x + ',' + p.z] || { rot: rng() * 6, shift: [0, 0], helmet: rng() < 0.5 };
        const s = A.skeleton(mats, p.x * 13 + p.z, cfg.helmet);
        s.rotation.y = cfg.rot;
        s.position.set(X + cfg.shift[0], 0.005, Z + cfg.shift[1]);
        s.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
        scene.add(s);
      } else if (p.type === 'barrels') {
        const b = A.barrels(mats, p.x * 3 + p.z * 5);
        b.position.set(X, 0, Z);
        scene.add(b);
      } else if (p.type === 'crates') {
        const c = A.crates(mats, p.x * 7 + p.z * 2);
        c.position.set(X, 0, Z);
        scene.add(c);
      } else if (p.type === 'rubble') {
        const r = A.rubble(mats, p.x * 5 + p.z * 9);
        r.position.set(X, 0, Z);
        scene.add(r);
      }
    }

    // ---- moonlight through the broken ceiling ------------------------------
    {
      const hx = MOON_HOLE.x * C, hz = MOON_HOLE.z * C;
      const moon = new THREE.SpotLight(0xa9bdff, 7, 0, 0.13, 0.5, 0);
      moon.position.set(hx, 13, hz + 5);
      moon.target.position.set(hx, 0.9, hz - 1.4);
      moon.castShadow = true;
      moon.shadow.mapSize.set(1024, 1024);
      moon.shadow.camera.near = 4;
      moon.shadow.camera.far = 24;
      moon.shadow.bias = -0.0006;
      moon.shadow.normalBias = 0.02;
      scene.add(moon, moon.target);
      lights.push(moon);

      // fake volumetric shaft
      const top = new THREE.Vector3(hx, H + 0.3, hz + 0.3);
      const dir = moon.target.position.clone().sub(moon.position).normalize();
      const len = (H + 0.3) / -dir.y;
      const bh = len;
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.3, bh, 18, 1, true), LC.shaders.beamMaterial('#8fa8ff', 0.22, bh, 0.35, 0.1));
      beam.position.copy(top).addScaledVector(dir, len / 2);
      beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().negate());
      beam.renderOrder = 2;
      scene.add(beam);
      updaters.push((t) => { beam.material.uniforms.uTime.value = t; });

      // shaft through the ceiling and a starry sky above it
      const shaft = [];
      for (const [px, pz, ry] of [[hx, hz - C / 2, 0], [hx, hz + C / 2, Math.PI], [hx - C / 2, hz, Math.PI / 2], [hx + C / 2, hz, -Math.PI / 2]]) {
        shaft.push(LC.geo.part(new THREE.PlaneGeometry(C, 3, 2, 3), '#2c2932', { pos: [px, H + 1.6, pz], rot: [0, ry, 0], jitter: 0.12, vary: 0.15 }));
      }
      const shaftMesh = new THREE.Mesh(LC.geo.merge(shaft), mats.base);
      scene.add(shaftMesh);
      const sky = new THREE.Mesh(new THREE.PlaneGeometry(C, C), LC.shaders.skyMaterial());
      sky.rotation.x = Math.PI / 2;
      sky.position.set(hx, H + 3.05, hz);
      scene.add(sky);
      updaters.push((t) => { sky.material.uniforms.uTime.value = t; });
      // broken slab bits around the hole
      const bits = [];
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        bits.push(LC.geo.part(new THREE.DodecahedronGeometry(rng.range(0.12, 0.25), 0), COL.ceiling, { pos: [hx + Math.cos(a) * 0.95, H + 0.05, hz + Math.sin(a) * 0.95], rot: [rng() * 3, rng() * 3, 0], scale: [1, 0.6, 1] }));
      }
      // fallen pieces on the floor
      for (let i = 0; i < 5; i++) {
        const s = rng.range(0.05, 0.12);
        bits.push(LC.geo.part(new THREE.DodecahedronGeometry(s, 0), rng.pick(COL.stones), { pos: [hx + rng.range(-0.8, 0.8), s * 0.5, hz + rng.range(-0.3, 0.8)], rot: [rng() * 3, rng() * 3, 0], scale: [1, 0.6, 1] }));
      }
      const bitsMesh = new THREE.Mesh(LC.geo.merge(bits), mats.base);
      bitsMesh.castShadow = bitsMesh.receiveShadow = true;
      scene.add(bitsMesh);

      // dust glittering in the moonbeam
      const n = 90, pos = new Float32Array(n * 3), seeds = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) {
        const k = rng();
        const p = top.clone().addScaledVector(dir, k * len);
        pos.set([p.x + rng.range(-0.9, 0.9), p.y, p.z + rng.range(-0.9, 0.9)], i * 3);
        seeds.set([rng(), rng(), rng(), rng()], i * 4);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));
      const motes = new THREE.Points(g, LC.shaders.dustMaterial('#cfe0ff', 0.05, 1.6));
      motes.renderOrder = 5;
      scene.add(motes);
      updaters.push((t) => { motes.material.uniforms.uTime.value = t; });
    }

    // ---- floating dust everywhere -------------------------------------------
    {
      const n = 320, pos = new Float32Array(n * 3), seeds = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) {
        const c = floorCells[Math.floor(rng() * floorCells.length)];
        pos.set([c.x + rng.range(-1, 1), rng.range(0.3, 3.6), c.z + rng.range(-1, 1)], i * 3);
        seeds.set([rng(), rng(), rng(), rng()], i * 4);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, 2, cz), 40);
      const dust = new THREE.Points(g, LC.shaders.dustMaterial('#ffd9b0', 0.035, 0.55));
      dust.renderOrder = 5;
      scene.add(dust);
      updaters.push((t) => { dust.material.uniforms.uTime.value = t; });
    }

    // ---- gems ---------------------------------------------------------------
    const sparks = new LC.SparkPool(scene, 700);
    for (const gd of level.gems) if (!gd.altar) gemsCfg.push({ x: gd.x * C, z: gd.z * C, y: 1.3, radius: 1.05, approach: { x: gd.x, z: gd.z } });
    // stable order: nearest to the start first
    const sw = level.toWorld(level.start.x, level.start.z);
    gemsCfg.sort((a, b) => Math.hypot(a.x - sw.x, a.z - sw.z) - Math.hypot(b.x - sw.x, b.z - sw.z));
    const gems = gemsCfg.map((g, i) => new LC.Gem(Object.assign({ scene, seed: i * 2.37 + 0.5, sparks, floorY: 0 }, g)));

    // ---- floor markers (hover + destination) --------------------------------
    const hover = new THREE.Mesh(new THREE.PlaneGeometry(C * 0.96, C * 0.96), LC.shaders.tileMaterial('#ffcf8a'));
    hover.rotation.x = -Math.PI / 2;
    hover.position.y = 0.06;
    hover.visible = false;
    hover.renderOrder = 1;
    scene.add(hover);
    const dest = new THREE.Mesh(new THREE.PlaneGeometry(C * 0.9, C * 0.9), LC.shaders.destMaterial('#ffd59a'));
    dest.rotation.x = -Math.PI / 2;
    dest.position.y = 0.065;
    dest.visible = false;
    dest.renderOrder = 1;
    scene.add(dest);

    return {
      scene,
      level,
      gems,
      sparks,
      hover,
      dest,
      lights,
      update(t, dt) {
        for (const u of updaters) u(t, dt);
        for (const g of gems) g.update(t, dt);
        sparks.update(t);
        hover.material.uniforms.uTime.value = t;
        dest.material.uniforms.uTime.value = t;
      },
      reset() {
        gems.forEach((g) => g.reset());
        sparks.clear();
        hover.visible = dest.visible = false;
      },
    };
  };
})();
