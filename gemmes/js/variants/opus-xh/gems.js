/* ==========================================================================
   The Lost Castle — magic gems, spark bursts and the victory show
   ========================================================================== */
(function () {
  'use strict';
  const LC = window.LC;
  const S = () => LC.shaders;

  // ---------------------------------------------------------------------------
  // Brilliant-cut low-poly gem geometry (shared)
  // ---------------------------------------------------------------------------
  let gemGeo = null;
  LC.gemGeometry = function () {
    if (gemGeo) return gemGeo;
    const THREE = window.THREE;
    const N = 8;
    const ring = (y, r, off) => Array.from({ length: N }, (_, i) => { const a = (i / N) * Math.PI * 2 + off; return [Math.cos(a) * r, y, Math.sin(a) * r]; });
    const half = Math.PI / N;
    const table = ring(0.15, 0.14, 0);
    const crown = ring(0.085, 0.235, half);
    const girdle = ring(0, 0.285, 0);
    const pav = ring(-0.15, 0.16, half);
    const top = [0, 0.15, 0], culet = [0, -0.4, 0];
    const tris = [];
    for (let i = 0; i < N; i++) {
      const n = (i + 1) % N;
      tris.push([top, table[i], table[n]]);
      tris.push([table[i], crown[i], table[n]], [crown[i], crown[n], table[n]]);
      tris.push([girdle[i], crown[i], girdle[n]], [crown[i], girdle[n], crown[n]]);
      tris.push([girdle[i], pav[i], girdle[n]], [pav[i], pav[n], girdle[n]]);
      tris.push([pav[i], culet, pav[n]]);
    }
    const pos = [];
    const v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), nn = new THREE.Vector3(), c = new THREE.Vector3();
    const centre = new THREE.Vector3(0, -0.05, 0);
    for (const t of tris) {
      v0.fromArray(t[0]); v1.fromArray(t[1]); v2.fromArray(t[2]);
      nn.subVectors(v1, v0).cross(c.subVectors(v2, v0));
      c.copy(v0).add(v1).add(v2).multiplyScalar(1 / 3).sub(centre);
      if (nn.dot(c) < 0) pos.push(...t[0], ...t[2], ...t[1]);
      else pos.push(...t[0], ...t[1], ...t[2]);
    }
    gemGeo = new THREE.BufferGeometry();
    gemGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    gemGeo.computeVertexNormals();
    return gemGeo;
  };

  /** Points geometry for sparkles orbiting a gem. */
  function sparkleGeometry(count, seed) {
    const THREE = window.THREE;
    const r = LC.rng(seed);
    const g = new THREE.BufferGeometry();
    const seeds = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) seeds.set([r(), r(), r(), r()], i * 4);
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2);
    return g;
  }

  /** Visual of one gem (stone + halo + orbiting sparkles). */
  function gemVisual(seed, scale) {
    const THREE = window.THREE;
    const root = new THREE.Group();
    const spin = new THREE.Group();
    root.add(spin);
    const mesh = new THREE.Mesh(LC.gemGeometry(), S().gemMaterial(seed));
    mesh.scale.setScalar(scale);
    spin.add(mesh);
    const halo = LC.makeGlow(0xff1030, 2.3 * scale / 1.25, 0.5);
    halo.position.y = -0.05;
    root.add(halo);
    const sparkles = new THREE.Points(sparkleGeometry(26, seed * 31 + 7), S().sparkleMaterial('#ff8090', 0.075));
    sparkles.material.uniforms.uRadius.value = 0.6 * scale / 1.25;
    sparkles.renderOrder = 6;
    root.add(sparkles);
    return { root, spin, mesh, halo, sparkles };
  }

  // ---------------------------------------------------------------------------
  // Spark pool: one-shot bursts animated on the GPU
  // ---------------------------------------------------------------------------
  class SparkPool {
    constructor(scene, max = 600) {
      const THREE = window.THREE;
      this.max = max;
      this.cursor = 0;
      this.time = 0;
      const g = new THREE.BufferGeometry();
      this.aPos = new THREE.BufferAttribute(new Float32Array(max * 3), 3);
      this.aVel = new THREE.BufferAttribute(new Float32Array(max * 3), 3);
      this.aColor = new THREE.BufferAttribute(new Float32Array(max * 3), 3);
      const info = new Float32Array(max * 3);
      for (let i = 0; i < max; i++) info[i * 3] = -1000; // dead
      this.aInfo = new THREE.BufferAttribute(info, 3);
      [this.aPos, this.aVel, this.aColor, this.aInfo].forEach((a) => a.setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('position', this.aPos);
      g.setAttribute('aVel', this.aVel);
      g.setAttribute('aColor', this.aColor);
      g.setAttribute('aInfo', this.aInfo);
      this.points = new THREE.Points(g, S().burstMaterial());
      this.points.frustumCulled = false;
      this.points.renderOrder = 7;
      scene.add(this.points);
      this.rng = LC.rng(4242);
      this.colors = ['#ff1a3a', '#ff4a5e', '#ffc078', '#fff0e0', '#ff7a4a'].map((c) => new THREE.Color(c));
    }
    /** o: { speed:[min,max], up, life:[min,max], size:[min,max], spread (0 = sphere), colors, intensity, delay, radius } */
    emit(pos, count, o = {}) {
      const r = this.rng;
      const sp = o.speed || [1, 3], life = o.life || [0.6, 1.4], size = o.size || [0.05, 0.12];
      const cols = o.colors || this.colors;
      const I = o.intensity || 2.5;
      for (let n = 0; n < count; n++) {
        const i = this.cursor;
        this.cursor = (this.cursor + 1) % this.max;
        // random direction (optionally a horizontal ring)
        let dx, dy, dz;
        if (o.ring) { const a = r() * Math.PI * 2; dx = Math.cos(a); dz = Math.sin(a); dy = r.range(0.1, 0.5); }
        else { const u = r() * 2 - 1, a = r() * Math.PI * 2, s = Math.sqrt(1 - u * u); dx = s * Math.cos(a); dy = u; dz = s * Math.sin(a); }
        const v = r.range(sp[0], sp[1]);
        const rad = o.radius || 0.05;
        this.aPos.setXYZ(i, pos.x + (r() - 0.5) * rad * 2, pos.y + (r() - 0.5) * rad * 2, pos.z + (r() - 0.5) * rad * 2);
        this.aVel.setXYZ(i, dx * v, dy * v + (o.up || 0), dz * v);
        const c = cols[Math.floor(r() * cols.length)];
        this.aColor.setXYZ(i, c.r * I, c.g * I, c.b * I);
        this.aInfo.setXYZ(i, this.time + (o.delay ? r() * o.delay : 0), r.range(life[0], life[1]), r.range(size[0], size[1]));
      }
      this.aPos.needsUpdate = this.aVel.needsUpdate = this.aColor.needsUpdate = this.aInfo.needsUpdate = true;
    }
    update(t) {
      this.time = t;
      this.points.material.uniforms.uTime.value = t;
    }
    clear() {
      for (let i = 0; i < this.max; i++) this.aInfo.setX(i, -1000);
      this.aInfo.needsUpdate = true;
    }
  }
  LC.SparkPool = SparkPool;

  // ---------------------------------------------------------------------------
  // A collectable gem in the dungeon
  // ---------------------------------------------------------------------------
  class Gem {
    /**
     * opts: { scene, x, z, y, seed, radius, approach:{x,z} (cell), sparks: SparkPool, floorY }
     */
    constructor(opts) {
      const THREE = window.THREE;
      this.o = opts;
      this.seed = opts.seed;
      this.baseY = opts.y;
      this.radius = opts.radius;
      this.approach = opts.approach;
      this.home = new THREE.Vector3(opts.x, opts.y, opts.z);

      const v = gemVisual(opts.seed, 1.25);
      Object.assign(this, v);
      this.root.position.copy(this.home);
      opts.scene.add(this.root);

      this.light = new THREE.PointLight(0xff1838, 0, 7.5, 2);
      this.light.position.copy(this.home);
      opts.scene.add(this.light);
      this.lightBase = 4.5;

      // rune circle on the floor and a faint pillar of light
      this.rune = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.9), S().runeMaterial('#ff2440'));
      this.rune.rotation.x = -Math.PI / 2;
      this.rune.position.set(opts.x, (opts.floorY || 0) + 0.055, opts.z);
      this.rune.renderOrder = 1;
      opts.scene.add(this.rune);

      const bh = Math.max(0.5, opts.y - (opts.floorY || 0));
      this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.5, bh, 14, 1, true), S().beamMaterial('#ff2a44', 0.5, bh, 0.02, 0.85));
      this.beam.position.set(opts.x, (opts.floorY || 0) + bh / 2, opts.z);
      this.beam.renderOrder = 2;
      opts.scene.add(this.beam);

      this.shock = new THREE.Mesh(new THREE.PlaneGeometry(5, 5), S().shockMaterial('#ff3a50'));
      this.shock.rotation.x = -Math.PI / 2;
      this.shock.position.set(opts.x, (opts.floorY || 0) + 0.06, opts.z);
      this.shock.visible = false;
      this.shock.renderOrder = 1;
      opts.scene.add(this.shock);

      this.reset();
    }

    reset() {
      this.state = 'idle';
      this.k = 0;
      this.spinSpeed = 0.9;
      this.root.visible = true;
      this.root.position.copy(this.home);
      this.root.scale.setScalar(1);
      this.mesh.visible = true;
      this.mesh.material.uniforms.uFlash.value = 0;
      this.halo.material.opacity = 0.5;
      this.halo.scale.setScalar(2.3);
      this.sparkles.material.uniforms.uOpacity.value = 1;
      this.rune.visible = this.beam.visible = true;
      this.rune.material.uniforms.uOpacity.value = 1;
      this.beam.material.uniforms.uOpacity.value = 0.55;
      this.shock.visible = false;
      this.light.intensity = this.lightBase;
    }

    /** Start the pickup animation. cb: { onBurst() } */
    collect(camera, cb) {
      if (this.state !== 'idle') return;
      this.state = 'collecting';
      this.k = 0;
      this.cam = camera;
      this.cb = cb || {};
      this.burstDone = false;
      this.startPos = this.root.position.clone();
    }

    update(t, dt) {
      const u = this.mesh.material.uniforms;
      u.uTime.value = t;
      this.sparkles.material.uniforms.uTime.value = t;
      this.rune.material.uniforms.uTime.value = t;
      this.beam.material.uniforms.uTime.value = t;
      if (this.state === 'gone') return;

      if (this.state === 'idle') {
        const bob = Math.sin(t * 1.6 + this.seed * 2.1);
        this.root.position.y = this.baseY + bob * 0.12;
        this.spin.rotation.y += dt * this.spinSpeed;
        this.spin.rotation.z = Math.sin(t * 0.7 + this.seed) * 0.12;
        const p = 0.5 + 0.5 * Math.sin(t * 2.3 + this.seed * 7);
        this.halo.material.opacity = 0.38 + 0.2 * p;
        this.light.intensity = this.lightBase * (0.8 + 0.35 * p);
        this.light.position.y = this.root.position.y;
        return;
      }

      // ---- collecting ----
      this.k += dt;
      const k = this.k;
      const E = LC.ease;
      const THREE = window.THREE;
      if (k < 0.32) {
        // rise and charge up
        const a = E.outCubic(k / 0.32);
        this.root.position.y = this.startPos.y + a * 0.35;
        this.root.scale.setScalar(1 + a * 0.5);
        this.spinSpeed = 0.9 + a * 14;
        u.uFlash.value = a * 0.5;
        this.halo.scale.setScalar(2.3 + a * 1.6);
        this.halo.material.opacity = 0.75 + a * 0.25;
        this.light.intensity = this.lightBase * (1 + a * 3);
        this.sparkles.material.uniforms.uRadius.value = 0.6 + a * 0.5;
        this.rune.material.uniforms.uOpacity.value = 1 + a * 1.5;
      } else if (k < 0.9) {
        // sucked towards the player in a tightening spiral
        const a = E.inCubic((k - 0.32) / 0.58);
        const cam = this.cam;
        const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
        const down = new THREE.Vector3(0, -1, 0).applyQuaternion(cam.quaternion);
        const target = cam.position.clone().addScaledVector(fwd, 0.75).addScaledVector(down, 0.18);
        const from = this.startPos.clone(); from.y += 0.35;
        const p = from.lerp(target, a);
        const sp = (1 - a) * 0.35;
        const ang = k * 18;
        const side = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion);
        p.addScaledVector(side, Math.cos(ang) * sp).y += Math.sin(ang) * sp * 0.6;
        this.root.position.copy(p);
        this.root.scale.setScalar(1.5 - a * 1.25);
        this.spinSpeed = 15 + a * 10;
        u.uFlash.value = 0.5 + a * 0.6;
        this.halo.material.opacity = 1 - a * 0.3;
        this.light.position.copy(p);
        this.rune.material.uniforms.uOpacity.value = 2.5 * (1 - a);
        this.beam.material.uniforms.uOpacity.value = 0.55 * (1 - a);
      } else {
        if (!this.burstDone) {
          this.burstDone = true;
          this.mesh.visible = false;
          this.sparkles.material.uniforms.uOpacity.value = 0;
          this.rune.visible = this.beam.visible = false;
          this.shock.visible = true;
          const sparks = this.o.sparks;
          if (sparks) {
            sparks.emit(this.root.position, 70, { speed: [0.6, 2.2], life: [0.5, 1.1], size: [0.02, 0.05], radius: 0.05 });
            const floor = this.home.clone(); floor.y = 0.2;
            sparks.emit(floor, 60, { ring: true, speed: [1.5, 3.2], up: 1.2, life: [0.8, 1.6], size: [0.06, 0.13], radius: 0.3 });
            sparks.emit(this.home, 40, { speed: [0.3, 1.2], up: 0.8, life: [1.0, 2.0], size: [0.05, 0.1], radius: 0.4, delay: 0.3 });
          }
          if (this.cb.onBurst) this.cb.onBurst();
        }
        const a = LC.clamp((k - 0.9) / 0.9, 0, 1);
        this.shock.material.uniforms.uProgress.value = E.outCubic(a);
        this.halo.material.opacity = Math.max(0, 1 - a * 3);
        this.halo.scale.setScalar(1 + a * 3);
        this.light.intensity = this.lightBase * 6 * Math.max(0, 1 - a * 1.6);
        this.light.position.lerp(this.home, 0.1);
        if (a >= 1) {
          this.state = 'gone';
          this.root.visible = false;
          this.shock.visible = false;
          this.light.intensity = 0;
        }
      }
      this.spin.rotation.y += dt * this.spinSpeed;
    }
  }
  LC.Gem = Gem;

  // ---------------------------------------------------------------------------
  // Victory show: rendered in an overlay scene on top of the dungeon
  // ---------------------------------------------------------------------------
  class Victory {
    constructor() {
      const THREE = window.THREE;
      this.scene = new THREE.Scene();
      this.camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
      this.active = false;
      this.depth = 6;

      // darkening of the dungeon behind the show (applied when compositing, see main.js)
      this.veil = 0;

      this.burst = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), S().starburstMaterial());
      this.burst.position.z = -14; // depth-tested: the gems hide the rays behind them
      this.scene.add(this.burst);

      this.gems = [0, 1, 2].map((i) => {
        const v = gemVisual(10 + i * 3.7, 1.35);
        v.root.visible = false;
        this.scene.add(v.root);
        return v;
      });
      this.sparks = new SparkPool(this.scene, 700);
      this.resize(1);
    }

    resize(aspect) {
      this.aspect = aspect;
      this.camera.aspect = aspect;
      this.camera.updateProjectionMatrix();
      const halfH = Math.tan(THREE_deg(this.camera.fov) / 2);
      const sz = 14 * halfH * 2 * Math.max(aspect, 1) * 1.1;
      this.burst.scale.set(sz, sz, 1);
      const halfW = halfH * this.depth * aspect;
      this.spacing = Math.min(1.7, halfW * 0.6);
      this.gemScale = aspect < 0.8 ? 0.75 : 1;
    }

    start(t) {
      this.active = true;
      this.t0 = t;
      this.entered = [false, false, false];
      this.gems.forEach((g) => (g._burst = false));
      this.nextRain = 0;
      this.gems.forEach((g) => { g.root.visible = false; g.root.scale.setScalar(0.001); });
      this.sparks.clear();
    }

    stop() {
      this.active = false;
      this.veil = 0;
      this.burst.material.uniforms.uOpacity.value = 0;
      this.gems.forEach((g) => (g.root.visible = false));
      this.sparks.clear();
    }

    update(t, dt) {
      this.sparks.update(t);
      if (!this.active) return;
      const k = t - this.t0;
      this.veil = Math.min(0.8, k * 0.8);
      const bu = this.burst.material.uniforms;
      bu.uTime.value = t;
      bu.uOpacity.value = LC.smooth(0.3, 1.8, k) * 0.55;
      this.burst.rotation.z = k * 0.05;

      const halfH = Math.tan(THREE_deg(this.camera.fov) / 2) * this.depth;
      const yC = -halfH * 0.06;
      this.gems.forEach((g, i) => {
        const tIn = 0.5 + i * 0.28;
        if (k < tIn) return;
        const e = Math.min(1, (k - tIn) / 1.1);
        if (!this.entered[i]) {
          this.entered[i] = true;
          g.root.visible = true;
        }
        // a row of three gems dancing in a wave, each circling gently on the spot
        const e2 = LC.ease.outCubic(e);
        const centre = i === 1;
        const orbit = k * 0.9 + i * 2.1;
        const x = (i - 1) * this.spacing + Math.cos(orbit) * 0.12;
        const z = -this.depth + Math.sin(orbit) * 0.25;
        const y = yC + (centre ? 0.22 : 0) + Math.sin(k * 1.8 + i * 1.3) * 0.15 + (1 - e2) * 1.2;
        g.root.position.set(x, y, z);
        g.root.scale.setScalar(Math.max(0.001, LC.ease.outElastic(e)) * this.gemScale * (centre ? 1.15 : 1));
        g.spin.rotation.y = k * 1.6 + i;
        g.spin.rotation.z = Math.sin(k * 0.9 + i) * 0.2;
        g.mesh.material.uniforms.uTime.value = t;
        g.mesh.material.uniforms.uFlash.value = Math.max(0, 1 - e * 3) * 0.8;
        g.mesh.material.uniforms.uGlow.value = 1.05;
        g.sparkles.material.uniforms.uTime.value = t;
        g.halo.material.opacity = 0.42 + 0.15 * Math.sin(k * 3 + i);
        if (e < 1 && !g._burst) { g._burst = true; this.sparks.emit(g.root.position, 60, { speed: [0.8, 2.6], life: [0.6, 1.3], size: [0.06, 0.14] }); }
      });

      // golden / ruby sparkle rain
      if (k > 0.6 && t > this.nextRain) {
        this.nextRain = t + 0.07;
        const halfW = halfH * this.aspect;
        const p = new window.THREE.Vector3((Math.random() * 2 - 1) * halfW * 1.1, halfH * 1.05, -this.depth - Math.random() * 2);
        this.sparks.emit(p, 2, { speed: [0.05, 0.3], up: -0.6, life: [2.5, 4.0], size: [0.07, 0.16], intensity: 2.2 });
      }
    }
  }
  function THREE_deg(d) { return (d * Math.PI) / 180; }
  LC.Victory = Victory;
})();
