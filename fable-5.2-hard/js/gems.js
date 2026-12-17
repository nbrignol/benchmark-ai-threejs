/* The Lost Castle — gems: the three magic rubies.
   GemVisual  = the crystal itself (two shader passes), its aura and its orbiting sparks.
   Gem        = a gem waiting in the dungeon: rune circle, column of light, red light, and the collect sequence.
   Victory    = the three gems dancing in front of the camera behind the "Bravo" title. */
(function () {
  'use strict';
  const LC = window.LC;
  const THREE = window.THREE;
  if (!THREE) return;

  const S = LC.shaders, E = LC.ease;
  const GEM_SIZE = 0.3;           // world scale of the unit gem geometry (about 0.43 m tall)
  const GEM_HEIGHT = 1.44;        // height of the unit geometry

  let gemGeo = null, quadGeo = null;
  const shared = () => {
    gemGeo = gemGeo || LC.geo.gem();
    quadGeo = quadGeo || new THREE.PlaneGeometry(1, 1);
  };

  function sparkGeometry(seed, n) {
    const r = LC.rng(seed * 977 + 13);
    const orbit = new Float32Array(n * 4), size = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      orbit[i * 4] = r() * Math.PI * 2;
      orbit[i * 4 + 1] = r.range(0.26, 0.62);
      orbit[i * 4 + 2] = r.range(0.5, 1.9) * r.sign();
      orbit[i * 4 + 3] = r.range(-0.38, 0.46);
      size[i] = r.range(0.018, 0.05);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('aOrbit', new THREE.BufferAttribute(orbit, 4));
    g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    return g;
  }

  function burstGeometry(seed, n) {
    const r = LC.rng(seed * 331 + 7);
    const dir = new Float32Array(n * 3), data = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const u = r() * 2 - 1, a = r() * Math.PI * 2, s = Math.sqrt(1 - u * u);
      dir[i * 3] = s * Math.cos(a);
      dir[i * 3 + 1] = u * 0.8 + 0.25;
      dir[i * 3 + 2] = s * Math.sin(a);
      data[i * 3] = r.range(1.4, 5.2);
      data[i * 3 + 1] = r.range(0.55, 1.5);
      data[i * 3 + 2] = r.range(0.025, 0.085);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('aDir', new THREE.BufferAttribute(dir, 3));
    g.setAttribute('aData', new THREE.BufferAttribute(data, 3));
    return g;
  }

  /* -------------------------------------------------------------- GemVisual */
  class GemVisual {
    constructor(seed, overlay, order) {
      shared();
      const o = order || 0;
      this.root = new THREE.Group();
      this.pivot = new THREE.Group();
      this.back = new THREE.Mesh(gemGeo, S.gem({ back: true, seed, overlay }));
      this.front = new THREE.Mesh(gemGeo, S.gem({ back: false, seed, overlay }));
      this.pivot.add(this.back, this.front);
      this.pivot.scale.setScalar(GEM_SIZE);
      this.aura = new THREE.Mesh(quadGeo, S.aura({ seed, overlay }));
      this.aura.scale.setScalar(1.9);
      this.sparks = new THREE.Points(sparkGeometry(seed + 1, 38), S.sparks({ overlay }));
      this.sparks.frustumCulled = false;
      this.aura.renderOrder = o + 1;
      this.back.renderOrder = o + 2;
      this.front.renderOrder = o + 3;
      this.sparks.renderOrder = o + 4;
      this.root.add(this.aura, this.pivot, this.sparks);
      this.size = 1;
    }
    set energy(v) {
      this.back.material.uniforms.uEnergy.value = v;
      this.front.material.uniforms.uEnergy.value = v;
    }
    set glow(v) {
      this.aura.material.uniforms.uIntensity.value = v;
    }
    set sparkBurst(v) {
      this.sparks.material.uniforms.uBurst.value = v;
    }
    /** Scale of the crystal alone; the aura and the sparks follow more gently. */
    setSize(s) {
      this.size = s;
      this.pivot.scale.setScalar(GEM_SIZE * s);
    }
    setAuraSize(s) {
      this.aura.scale.setScalar(1.9 * s);
      this.sparks.scale.setScalar(s);
    }
  }

  /* -------------------------------------------------------------------- Gem */
  class Gem {
    /**
     * @param spot {x,y,z,radius} from the level
     * @param hudTarget (index, outVector3) => world scale the gem must have when it reaches its HUD slot
     */
    constructor(level, spot, index, hudTarget) {
      const scene = level.scene;
      this.level = level;
      this.scene = scene;
      this.spot = spot;
      this.index = index;
      this.slot = index;          // which HUD slot it will fly to (set when it is touched)
      this.hudTarget = hudTarget;
      this.state = 'idle';
      this.clock = 0;
      this.sinceBurst = -1;
      this.phase = index * 2.1;
      this.spin = 0.7;

      this.visual = new GemVisual(index + 1, false, 0);
      this.visual.root.position.set(spot.x, spot.y, spot.z);
      scene.add(this.visual.root);

      // rune circle under the gem (on the floor, or on whatever the gem floats above)
      const onFloor = spot.y < 1.6;
      this.rune = new THREE.Mesh(quadGeo, S.runes({ seed: index * 3.7 }));
      this.rune.rotation.x = -Math.PI / 2;
      this.rune.position.set(spot.x, onFloor ? 0.035 : spot.y - 0.6, spot.z);
      this.rune.scale.setScalar(onFloor ? 1.85 : 0.95);
      this.rune.renderOrder = 1;
      scene.add(this.rune);

      const beamH = onFloor ? spot.y - 0.1 : 0.5;
      this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.1, onFloor ? 0.6 : 0.34, beamH, 14, 1, true), S.beam({}));
      this.beam.position.set(spot.x, this.rune.position.y + beamH / 2, spot.z);
      this.beam.renderOrder = 1;
      scene.add(this.beam);

      this.light = new THREE.PointLight(0xff2436, 8, 7, 1.6);
      this.light.position.set(spot.x, spot.y + 0.1, spot.z);
      scene.add(this.light);

      this.burst = new THREE.Points(burstGeometry(index, 170), S.burst({}));
      this.burst.frustumCulled = false;
      this.burst.visible = false;
      scene.add(this.burst);

      this.shock = new THREE.Mesh(quadGeo, S.shock());
      this.shock.rotation.x = -Math.PI / 2;
      this.shock.scale.setScalar(5.5);
      this.shock.visible = false;
      this.shock.renderOrder = 2;
      scene.add(this.shock);

      this._from = new THREE.Vector3();
      this._to = new THREE.Vector3();
      this._fwd = new THREE.Vector3();
    }

    /** A point floating in front of the eyes, pulled closer if a wall is in the way. */
    _inFront(camera, out) {
      const f = camera.getWorldDirection(this._fwd);
      const c = camera.position;
      let d = 1.45;
      for (const tryD of [1.45, 1.1, 0.8]) {
        d = tryD;
        if (!this.level.segmentBlocked(c.x, c.z, c.x + f.x * d, c.z + f.z * d, 0.3)) break;
      }
      return out.set(c.x + f.x * d, c.y + f.y * d + 0.04, c.z + f.z * d);
    }

    get collected() {
      return this.state !== 'idle';
    }

    collect() {
      if (this.state !== 'idle') return;
      this.state = 'charge';
      this.clock = 0;
      this._from.copy(this.visual.root.position);
      LC.emit('gem:touch', this);
    }

    update(dt, t, camera, px, pz) {
      const v = this.visual;
      const spot = this.spot;
      this.clock += dt;

      if (this.state === 'idle') {
        const near = LC.smooth(8, 2, Math.hypot(px - spot.x, pz - spot.z));
        v.root.position.y = spot.y + Math.sin(t * 1.5 + this.phase) * 0.08;
        v.pivot.rotation.y += dt * (0.7 + near * 0.9);
        v.pivot.rotation.z = Math.sin(t * 0.9 + this.phase) * 0.09;
        v.energy = 1 + near * 0.45 + 0.12 * Math.sin(t * 3 + this.phase);
        v.glow = 0.9 + near * 0.35;
        this.light.intensity = (7 + near * 3.5) * (0.9 + 0.1 * Math.sin(t * 3.1 + this.phase));
        v.aura.quaternion.copy(camera.quaternion);
      } else if (this.state === 'charge') {
        // the gem wakes up: it glides in front of the player, spins faster and faster, and swells with light
        const k = Math.min(1, this.clock / 0.95);
        v.root.position.lerpVectors(this._from, this._inFront(camera, this._to), E.outCubic(Math.min(1, this.clock / 0.5)));
        this.light.position.copy(v.root.position);
        v.pivot.rotation.y += dt * LC.lerp(2, 24, k * k);
        v.pivot.rotation.z *= 1 - Math.min(1, dt * 6);
        v.setSize(1 + 0.38 * E.outBack(k));
        v.energy = 1.3 + 1.5 * k * k;
        v.glow = 1.1 + 1.3 * k;
        v.sparkBurst = -0.1 * k;
        this.light.intensity = 8 + 16 * k * k;
        v.aura.quaternion.copy(camera.quaternion);
        if (k >= 1) this._explode();
      } else if (this.state === 'fly') {
        // then it shrinks and darts to its slot in the HUD
        const k = Math.min(1, this.clock / 0.95);
        const e = E.inOutCubic(k);
        const targetSize = this.hudTarget(this.slot, this._to);
        v.root.position.lerpVectors(this._from, this._to, e);
        v.root.position.y += Math.sin(Math.PI * e) * 0.3;
        v.pivot.rotation.y += dt * LC.lerp(24, 6, k);
        v.setSize(LC.lerp(1.38, targetSize / (GEM_SIZE * GEM_HEIGHT), e));
        v.setAuraSize(LC.lerp(1, 0.12, e));
        v.energy = LC.lerp(2.6, 1.4, k);
        v.glow = LC.lerp(1.8, 1, k);
        v.sparkBurst = Math.min(1, k * 2.5);
        v.aura.quaternion.copy(camera.quaternion);
        if (k >= 1) {
          v.root.visible = false;
          this.state = 'done';
          LC.emit('gem:landed', this.slot);
        }
      }

      if (this.sinceBurst >= 0) {
        // what the gem leaves behind: sparks, a ring on the floor, the rune circle burning away
        this.sinceBurst += dt;
        const s = this.sinceBurst;
        this.burst.material.uniforms.uT.value = s;
        this.burst.visible = s < 1.6;
        this.shock.material.uniforms.uT.value = Math.min(1, s / 0.9);
        this.shock.visible = s < 0.9;
        this.rune.material.uniforms.uBurn.value = Math.min(1, s / 1.1);
        this.rune.visible = s < 1.1;
        this.beam.material.uniforms.uIntensity.value = Math.max(0, 1 - s / 0.35) * 3;
        this.beam.visible = s < 0.35;
        this.light.intensity = 48 * Math.pow(Math.max(0, 1 - s / 1.3), 2.2);
        if (s > 1.7) {
          this.sinceBurst = -1;
          this.light.visible = false;
        }
      }
    }

    _explode() {
      const v = this.visual;
      this.state = 'fly';
      this.clock = 0;
      this.sinceBurst = 0;
      this._from.copy(v.root.position);
      this.burst.position.copy(v.root.position);
      this.burst.visible = true;
      this.shock.position.set(this.spot.x, this.rune.position.y + 0.01, this.spot.z);
      this.shock.visible = true;
      LC.emit('gem:burst', this.index);
    }

    reset() {
      const v = this.visual;
      this.state = 'idle';
      this.clock = 0;
      this.sinceBurst = -1;
      v.root.visible = true;
      v.root.position.set(this.spot.x, this.spot.y, this.spot.z);
      v.setSize(1);
      v.setAuraSize(1);
      v.sparkBurst = 0;
      v.energy = 1;
      this.rune.visible = this.beam.visible = this.light.visible = true;
      this.light.position.set(this.spot.x, this.spot.y + 0.1, this.spot.z);
      this.rune.material.uniforms.uBurn.value = 0;
      this.beam.material.uniforms.uIntensity.value = 1;
      this.burst.visible = this.shock.visible = false;
    }
  }

  /* ---------------------------------------------------------------- Victory */
  class Victory {
    constructor(camera, hudTarget) {
      shared();
      this.camera = camera;
      this.hudTarget = hudTarget;
      this.group = new THREE.Group();
      this.group.visible = false;
      camera.add(this.group);
      this.active = false;
      this.clock = 0;

      this.dim = new THREE.Mesh(quadGeo, new THREE.MeshBasicMaterial({ color: 0x030308, transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false }));
      this.dim.scale.setScalar(60);
      this.dim.position.z = -3;
      this.dim.renderOrder = 900;

      this.rays = new THREE.Mesh(quadGeo, S.aura({ seed: 9, overlay: true, rays: 2.6 }));
      this.rays.material.uniforms.uColor.value.setRGB(1.0, 0.2, 0.12);
      this.rays.renderOrder = 902;

      this.gems = [];
      for (let i = 0; i < 3; i++) {
        const v = new GemVisual(i + 1, true, 910 + i * 10);
        const burst = new THREE.Points(burstGeometry(20 + i, 90), S.burst({ overlay: true, gravity: 0.5 }));
        burst.frustumCulled = false;
        burst.renderOrder = 950;
        burst.scale.setScalar(0.45);
        this.gems.push({ v, burst, from: new THREE.Vector3(), to: new THREE.Vector3(), fromSize: 0.2, landed: false, sinceLand: -1 });
        this.group.add(v.root, burst);
      }

      const n = 150, r = LC.rng(4242);
      const pos = new Float32Array(n * 3), seed = new Float32Array(n * 3);
      for (let i = 0; i < n * 3; i++) { pos[i] = r(); seed[i] = r(); }
      const cg = new THREE.BufferGeometry();
      cg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      cg.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3));
      this.confetti = new THREE.Points(cg, S.confetti());
      this.confetti.frustumCulled = false;
      this.confetti.renderOrder = 960;

      this.group.add(this.dim, this.rays, this.confetti);
      this._tmp = new THREE.Vector3();
    }

    /** Where the gems settle, in camera space, for the current screen shape. */
    layout() {
      const cam = this.camera;
      const D = 2.4;
      const halfH = D * Math.tan((cam.fov * Math.PI) / 360);
      const halfW = halfH * cam.aspect;
      const k = Math.min(1, halfW / 1.25);
      const spacing = Math.min(0.66, halfW * 0.58);
      this.gemScale = 0.92 * (0.6 + 0.4 * k);
      this.gems.forEach((g, i) => g.to.set((i - 1) * spacing, halfH * 0.43 + (i === 1 ? 0.11 : 0), -D));
      this.rays.position.set(0, halfH * 0.43, -D - 0.2);
      this.rays.scale.setScalar(Math.min(halfW * 2.6, 4.4));
      this.confetti.material.uniforms.uBox.value.set(halfW * 2.2, halfH * 2.2, 1.2);
    }

    start() {
      this.active = true;
      this.clock = 0;
      this.group.visible = true;
      this.layout();
      this.gems.forEach((g, i) => {
        // each gem leaves its slot of the HUD
        const size = this.hudTarget(i, this._tmp);
        g.from.copy(this.camera.worldToLocal(this._tmp));
        g.fromSize = size / (GEM_SIZE * GEM_HEIGHT);
        g.landed = false;
        g.sinceLand = -1;
        g.v.root.position.copy(g.from);
        g.v.setSize(g.fromSize);
        g.v.setAuraSize(0.1);
        g.v.sparkBurst = 1;
        g.v.root.visible = true;
        g.burst.visible = false;
      });
    }

    stop() {
      this.active = false;
      this.group.visible = false;
      this.dim.material.opacity = 0;
      this.confetti.material.uniforms.uAlpha.value = 0;
    }

    update(dt, t) {
      if (!this.active) return;
      this.clock += dt;
      const c = this.clock;
      this.dim.material.opacity = 0.7 * LC.smooth(0, 1.3, c);
      this.rays.material.uniforms.uIntensity.value = 0.55 * LC.smooth(1.2, 2.8, c);
      this.rays.rotation.z = t * 0.05;
      this.confetti.material.uniforms.uAlpha.value = LC.smooth(1.6, 3, c);

      this.gems.forEach((g, i) => {
        const v = g.v;
        const k = LC.clamp01((c - 0.3 - i * 0.24) / 1.25);
        const e = E.inOutCubic(k);
        v.root.position.lerpVectors(g.from, g.to, e);
        // a little swirl on the way
        v.root.position.x += Math.sin(Math.PI * e) * (i - 1 === 0 ? 0.25 : (i - 1) * 0.3);
        v.root.position.y -= Math.sin(Math.PI * e) * 0.28;
        v.setSize(LC.lerp(g.fromSize, this.gemScale, E.outBack(k)));
        v.setAuraSize(LC.lerp(0.1, this.gemScale * 1.15, e));
        v.sparkBurst = 1 - LC.smooth(0.5, 1, k);
        v.pivot.rotation.y += dt * LC.lerp(9, 1.1, e);
        if (k >= 1) {
          if (!g.landed) {
            g.landed = true;
            g.sinceLand = 0;
            g.burst.position.copy(g.to);
            g.burst.visible = true;
            LC.emit('victory:land', i);
          }
          v.root.position.y += Math.sin(t * 1.6 + i * 2.1) * 0.045;
          v.pivot.rotation.z = Math.sin(t * 0.8 + i) * 0.12;
          v.energy = 1.25 + 0.25 * Math.sin(t * 2.4 + i * 2);
          v.glow = 0.95 + 0.18 * Math.sin(t * 2 + i);
        } else {
          v.energy = 1.8;
          v.glow = 1.2;
        }
        if (g.sinceLand >= 0) {
          g.sinceLand += dt;
          g.burst.material.uniforms.uT.value = g.sinceLand;
          if (g.sinceLand > 1.6) {
            g.burst.visible = false;
            g.sinceLand = -1;
          }
        }
      });
    }
  }

  LC.Gem = Gem;
  LC.Victory = Victory;
  LC.GEM_UNIT = GEM_SIZE * GEM_HEIGHT;
})();
