/* The Lost Castle — menu: the lit stone wall behind the logo.
   Real geometry (the same dressed stones as the dungeon, bolder), two torches and a soft light
   that follows the pointer so the relief comes alive under the hand. */
(function () {
  'use strict';
  const LC = window.LC;
  const THREE = window.THREE;
  if (!THREE) return;

  const G = LC.geo, A = LC.assets, PAL = A.PAL;

  const TORCH_POWER = 15;

  class Menu {
    constructor(quality) {
      const rnd = LC.rng(7781);
      const scene = (this.scene = new THREE.Scene());
      scene.background = new THREE.Color(0x05060b);
      this.camera = new THREE.PerspectiveCamera(40, 1, 0.1, 60);
      this.pointer = new THREE.Vector2(0, 0.2);
      this.target = new THREE.Vector2(0, 0.2);
      this.idle = 10;
      this.halfW = 4;
      this.halfH = 2.7;

      const flat = LC.materials.flat();
      const W = 26, HGT = 15, Y0 = -7.5;

      // mortar
      const back = new THREE.Mesh(new THREE.PlaneGeometry(W, HGT), new THREE.MeshLambertMaterial({ color: 0x1c1d26 }));
      back.receiveShadow = true;
      scene.add(back);

      // stones
      const courses = [];
      let sum = 0;
      while (sum < HGT) {
        const h = rnd.range(0.44, 0.62);
        courses.push(h);
        sum += h;
      }
      const variants = [
        G.stone(31, { nx: 3, ny: 2, bevel: 0.055, bevelDepth: 0.16, rough: 0.09 }),
        G.stone(32, { nx: 2, ny: 2, bevel: 0.06, bevelDepth: 0.18, rough: 0.11 }),
        G.stone(33, { nx: 3, ny: 2, bevel: 0.05, bevelDepth: 0.14, rough: 0.07 }),
      ];
      const lists = [[], [], []];
      const tones = [PAL.stone, PAL.stone, PAL.stoneDark, PAL.stoneDark, PAL.stoneLight, PAL.stoneWarm, 0x7b8296];
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
      LC.layStones(W, courses, rnd, (u, y, w, h) => {
        const depth = 0.6;
        const out = rnd() < 0.1 ? rnd.range(0.2, 0.27) : rnd.range(0.085, 0.19);
        e.set(rnd.range(-0.035, 0.035), rnd.range(-0.03, 0.03), rnd.range(-0.012, 0.012));
        m.compose(p.set(u - W / 2, Y0 + y, out - depth / 2), q.setFromEuler(e), s.set(w - 0.035, h - 0.035, depth));
        c.set(rnd.pick(tones)).multiplyScalar(rnd.range(0.74, 1.08));
        lists[Math.floor(rnd() * 3)].push({ m: m.clone(), c: c.clone() });
      }, 0.7, 1.55);
      lists.forEach((list, i) => {
        const mesh = new THREE.InstancedMesh(variants[i], flat, list.length);
        list.forEach((it, k) => {
          mesh.setMatrixAt(k, it.m);
          mesh.setColorAt(k, it.c);
        });
        mesh.castShadow = mesh.receiveShadow = true;
        scene.add(mesh);
      });

      // light
      scene.add(new THREE.HemisphereLight(0x5f78d2, 0x1c1a2c, 0.5));
      this.torches = [];
      for (const side of [-1, 1]) {
        const group = new THREE.Group();
        const torch = A.torch();
        const mesh = new THREE.Mesh(torch.geo, flat);
        group.add(mesh); // no shadow of its own: the flame sits right above it
        const flame = A.flame(0.46, side * 2 + 3);
        flame.position.set(...torch.flame);
        const glow = A.glow(1.5, 0.62, 0.16, 1.7, 0.85);
        glow.position.set(torch.flame[0], torch.flame[1] + 0.14, torch.flame[2]);
        const light = new THREE.PointLight(0xffa25a, TORCH_POWER, 9.5, 1.7);
        light.position.set(0, torch.flame[1] + 0.22, torch.flame[2] + 0.55);
        light.castShadow = true;
        light.shadow.mapSize.set(quality.shadowSize, quality.shadowSize);
        light.shadow.camera.near = 0.1;
        light.shadow.camera.far = 14;
        light.shadow.bias = -0.003;
        light.shadow.normalBias = 0.03;
        light.shadow.radius = 2.5;
        group.add(flame, glow, light);
        group.position.z = 0.33;
        scene.add(group);
        this.torches.push({ group, light, glow, side, phase: side * 1.7 + 2, base: light.position.clone() });
      }
      // the pointer's glow: low over the wall, so every stone edge catches it
      this.hand = new THREE.PointLight(0xffd9ae, 6.5, 6.5, 1.5);
      this.hand.castShadow = true;
      this.hand.shadow.mapSize.set(512, 512);
      this.hand.shadow.camera.near = 0.1;
      this.hand.shadow.camera.far = 6.5;
      this.hand.shadow.bias = -0.003;
      this.hand.shadow.normalBias = 0.03;
      this.hand.shadow.radius = 3;
      scene.add(this.hand);

      // dust in the torchlight
      const n = 160, pos = new Float32Array(n * 3);
      for (let i = 0; i < n * 3; i++) pos[i] = rnd();
      const dg = new THREE.BufferGeometry();
      dg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const dust = new THREE.Points(dg, LC.shaders.dust());
      dust.material.uniforms.uBox.value.set(12, 8, 5);
      dust.material.uniforms.uCam.value.set(0, 0, 3.4);
      dust.position.y = -4;
      dust.frustumCulled = false;
      scene.add(dust);

      const move = (ev) => {
        this.target.set((ev.clientX / window.innerWidth) * 2 - 1, -((ev.clientY / window.innerHeight) * 2 - 1));
        this.idle = 0;
      };
      window.addEventListener('pointermove', move, { passive: true });
      window.addEventListener('pointerdown', move, { passive: true });
    }

    resize(aspect) {
      const cam = this.camera;
      const tan = Math.tan((cam.fov * Math.PI) / 360);
      // never show less than 4.6 m of wall across, so phones in portrait still see the torches
      this.dist = Math.max(7.4, 2.3 / (tan * aspect));
      this.halfH = this.dist * tan;
      this.halfW = this.halfH * aspect;
      cam.aspect = aspect;
      cam.updateProjectionMatrix();
      const portrait = aspect < 0.9;
      const tx = Math.min(this.halfW - 1.05, 4.6);
      const ty = portrait ? this.halfH * 0.7 : 0.35;
      this.torches.forEach((t) => t.group.position.set(t.side * tx, ty - 0.37, 0.33));
    }

    update(dt, t) {
      // without a pointer (or on touch screens between taps) the glow wanders on its own
      this.idle += dt;
      if (this.idle > 3) this.target.set(Math.sin(t * 0.31) * 0.55, 0.15 + Math.sin(t * 0.43 + 1) * 0.4);
      this.pointer.x = LC.damp(this.pointer.x, this.target.x, 4, dt);
      this.pointer.y = LC.damp(this.pointer.y, this.target.y, 4, dt);

      const cam = this.camera;
      const sway = LC.reducedMotion ? 0 : 1;
      cam.position.set(this.pointer.x * 0.28 * sway, this.pointer.y * 0.16 * sway + Math.sin(t * 0.4) * 0.03 * sway, this.dist);
      cam.lookAt(0, 0, 0);

      this.hand.position.set(this.pointer.x * this.halfW * 0.92, this.pointer.y * this.halfH * 0.92, 0.75);
      for (const tc of this.torches) {
        const f = 0.78 + 0.34 * LC.flicker(t, tc.phase);
        tc.light.intensity = TORCH_POWER * f;
        tc.light.position.set(
          tc.base.x + Math.sin(t * 9.1 + tc.phase) * 0.03,
          tc.base.y + Math.sin(t * 12.7 + tc.phase * 2) * 0.04,
          tc.base.z + Math.cos(t * 7.9 + tc.phase) * 0.02
        );
        tc.glow.material.opacity = 0.62 + 0.3 * f;
        tc.glow.scale.setScalar(1.5 + 0.35 * f);
      }
    }
  }

  LC.Menu = Menu;
})();
