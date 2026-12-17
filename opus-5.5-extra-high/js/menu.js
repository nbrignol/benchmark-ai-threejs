/* ==========================================================================
   The Lost Castle — home screen background
   A lit stone wall in relief: individual stones, two flickering torches with
   static shadows (so every block casts a soft shadow), drifting dust and a
   gentle parallax that follows the pointer.
   ========================================================================== */
(function () {
  'use strict';
  const LC = window.LC;

  LC.buildMenu = function () {
    const THREE = window.THREE;
    const A = LC.assets;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#050407');
    scene.fog = new THREE.Fog('#050407', 14, 32);
    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 60);
    camera.position.set(0, 0, 10);
    const mats = A.makeMaterials();
    const updaters = [];

    // ---- the wall ---------------------------------------------------------
    const W = 34, H = 22;
    const runs = [{ origin: [-W / 2, -H / 2, 0], tangent: [1, 0, 0], normal: [0, 0, 1], length: W, height: H }];
    A.buildStoneWalls(runs, mats.inst, 99, { minH: 0.52, maxH: 0.86, minW: 0.8, maxW: 1.75, depthScale: 1.35, gap: 0.07, brightness: 1.05 }).forEach((m) => scene.add(m));
    const back = new THREE.Mesh(new THREE.PlaneGeometry(W + 4, H + 4), new THREE.MeshStandardMaterial({ color: '#0e0b10', roughness: 1 }));
    back.position.z = -0.12;
    back.receiveShadow = true;
    scene.add(back);

    // ---- light -----------------------------------------------------------
    scene.add(new THREE.HemisphereLight('#7884b4', '#2a1d18', 0.4));
    const fill = new THREE.DirectionalLight('#7d8cd8', 0.18);
    fill.position.set(-4, 7, 6);
    scene.add(fill);

    const torches = [-1, 1].map((side, i) => {
      const torch = A.torch(mats, 50 + i * 7);
      torch.group.scale.setScalar(1.35);
      scene.add(torch.group);
      const light = new THREE.PointLight(0xff9548, 22, 16, 2);
      light.castShadow = true;
      const ms = LC.isMobile ? 512 : 1024;
      light.shadow.mapSize.set(ms, ms);
      light.shadow.bias = -0.003;
      light.shadow.normalBias = 0.03;
      light.shadow.camera.near = 0.1;
      light.shadow.camera.far = 25;
      light.shadow.radius = 3;
      scene.add(light);
      return { torch, light, side, base: 22 };
    });
    // warm glow from below the logo (like candles on the floor)
    const under = new THREE.PointLight(0xff8a50, 3, 10, 2);
    under.position.set(0, -5.2, 2.4);
    scene.add(under);

    function placeTorches(aspect) {
      const halfH = Math.tan((camera.fov * Math.PI) / 360) * camera.position.z;
      const halfW = halfH * aspect;
      for (const t of torches) {
        let x, y;
        if (aspect >= 0.9) { x = t.side * LC.clamp(halfW * 0.74, 3.2, 7.2); y = -0.7; }
        else { x = t.side * halfW * 0.58; y = halfH * 0.52; }
        t.torch.group.position.set(x, y, 0);
        t.torch.group.updateMatrixWorld(true);
        t.light.position.copy(t.torch.group.localToWorld(t.torch.lightPos.clone().add(new THREE.Vector3(0, 0, 0.3))));
      }
    }

    // ---- dust motes drifting in the torchlight --------------------------------
    {
      const rng = LC.rng(5);
      const n = 220, pos = new Float32Array(n * 3), seeds = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) {
        pos.set([rng.range(-9, 9), rng.range(-5, 5), rng.range(0.4, 5)], i * 3);
        seeds.set([rng(), rng(), rng(), rng()], i * 4);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 2), 20);
      const dust = new THREE.Points(g, LC.shaders.dustMaterial('#ffd2a8', 0.05, 0.7));
      scene.add(dust);
      updaters.push((t) => { dust.material.uniforms.uTime.value = t; });
    }

    const look = { x: 0, y: 0, tx: 0, ty: 0 };
    window.addEventListener('pointermove', (e) => {
      look.tx = (e.clientX / window.innerWidth) * 2 - 1;
      look.ty = (e.clientY / window.innerHeight) * 2 - 1;
    });

    return {
      scene,
      camera,
      resize(aspect) {
        camera.aspect = aspect;
        // keep the wall filling the view on tall screens
        camera.fov = aspect < 1 ? 55 : 45;
        camera.updateProjectionMatrix();
        placeTorches(aspect);
      },
      update(t, dt) {
        look.x = LC.damp(look.x, look.tx, 2.2, dt);
        look.y = LC.damp(look.y, look.ty, 2.2, dt);
        camera.position.x = look.x * 0.55 + Math.sin(t * 0.21) * 0.12;
        camera.position.y = -look.y * 0.32 + Math.sin(t * 0.17) * 0.08;
        camera.lookAt(0, 0, 0);
        for (const tt of torches) {
          tt.torch.update(t);
          tt.light.intensity = tt.base * (0.78 + 0.34 * tt.torch.flicker);
        }
        under.intensity = 2.6 + LC.noise1(t * 3) * 1.2;
        for (const u of updaters) u(t, dt);
      },
    };
  };
})();
