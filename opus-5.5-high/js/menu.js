// Écran d'accueil : mur de pierre en relief éclairé par une lumière chaude qui suit le pointeur,
// deux torches et des braises.
import * as THREE from 'three';
import { getShared, makeRng, stoneColor, createTorch } from './assets.js';
import { ParticleSystem, Embers, createDust } from './fx.js';

export class Menu {
  constructor({ mobile }) {
    this.mobile = mobile;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x060509);
    this.camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.1, 50);
    this.camera.position.set(0, 0, 7);

    const S = getShared();
    const rng = makeRng(77);

    // ---------- Mur de pierres ----------
    const mortar = new THREE.Mesh(new THREE.PlaneGeometry(40, 24), S.mortarMat);
    mortar.position.z = -0.12;
    mortar.receiveShadow = true;
    this.scene.add(mortar);

    const lists = [[], [], [], []];
    const colors = [[], [], [], []];
    const dummy = new THREE.Object3D();
    const rowH = 0.46;
    for (let r = -16; r <= 16; r++) {
      let x = -15 + (r % 2 ? 0 : -0.4) + rng() * 0.2;
      while (x < 15) {
        const len = 0.75 + rng() * 0.55;
        dummy.position.set(x + len / 2, r * rowH, 0.05 + rng() * 0.07);
        dummy.rotation.set((rng() - 0.5) * 0.05, (rng() - 0.5) * 0.06, (rng() - 0.5) * 0.04);
        dummy.scale.set(len - 0.05, rowH - 0.05, 0.34);
        dummy.updateMatrix();
        const v = (rng() * 4) | 0;
        lists[v].push(dummy.matrix.clone());
        colors[v].push(stoneColor(rng, new THREE.Color()));
        x += len;
      }
    }
    lists.forEach((list, v) => {
      const im = new THREE.InstancedMesh(S.stoneGeos[v], S.stoneMat, list.length);
      list.forEach((m, k) => {
        im.setMatrixAt(k, m);
        im.setColorAt(k, colors[v][k]);
      });
      im.castShadow = true;
      im.receiveShadow = true;
      this.scene.add(im);
    });

    // ---------- Lumières ----------
    this.scene.add(new THREE.HemisphereLight(0x5664a8, 0x1a120e, 0.25));
    const moon = new THREE.DirectionalLight(0x8090d8, 0.5);
    moon.position.set(-6, 8, 6);
    moon.castShadow = true;
    moon.shadow.mapSize.set(1024, 1024);
    Object.assign(moon.shadow.camera, { left: -12, right: 12, top: 9, bottom: -9, near: 1, far: 30 });
    moon.shadow.bias = -0.0015;
    this.scene.add(moon);

    this.glow = new THREE.PointLight(0xffa860, 22, 14, 2);
    this.glow.position.set(0, 0.8, 2.4);
    this.glow.castShadow = true;
    this.glow.shadow.mapSize.set(mobile ? 512 : 1024, mobile ? 512 : 1024);
    this.glow.shadow.bias = -0.003;
    this.glow.shadow.camera.near = 0.2;
    this.glow.shadow.camera.far = 14;
    this.scene.add(this.glow);

    // ---------- Torches ----------
    this.torches = [-1, 1].map(() => {
      const t = createTorch({ lightIntensity: 12, distance: 8 });
      t.position.z = 0.2;
      this.scene.add(t);
      return t;
    });

    this.ps = new ParticleSystem(260);
    this.scene.add(this.ps.points);
    this.emberSources = [new THREE.Vector3(), new THREE.Vector3()];
    this.embers = new Embers(this.ps, this.emberSources);

    this.dust = createDust(mobile ? 120 : 240, new THREE.Vector3(-8, -5, 0.5), new THREE.Vector3(8, 5, 4));
    this.scene.add(this.dust);

    // ---------- Pointeur ----------
    this.target = new THREE.Vector2(0, 0.25);
    this.pointer = new THREE.Vector2(0, 0.25);
    this.lastInput = -10;
    this.time = 0;
    this.onPointer = (e) => {
      this.target.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
      this.lastInput = this.time;
    };
    window.addEventListener('pointermove', this.onPointer);
    window.addEventListener('pointerdown', this.onPointer);

    this.resize(innerWidth, innerHeight);
  }

  dispose() {
    window.removeEventListener('pointermove', this.onPointer);
    window.removeEventListener('pointerdown', this.onPointer);
  }

  visibleHalf() {
    const h = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * this.camera.position.z;
    return { w: h * this.camera.aspect, h };
  }

  resize(w, h) {
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const vh = this.visibleHalf();
    const portrait = w / h < 0.9;
    const x = THREE.MathUtils.clamp(vh.w * 0.8, 1.0, 5.2);
    this.torches.forEach((t, i) => {
      t.position.x = (i ? 1 : -1) * x;
      t.position.y = portrait ? -vh.h * 0.62 : -0.25;
      t.updateMatrixWorld(true);
      this.emberSources[i].copy(t.localToWorld(t.userData.flameLocal.clone()));
    });
  }

  update(dt, t) {
    this.time = t;
    // sans interaction, la lumière flâne doucement
    if (t - this.lastInput > 4) {
      this.target.set(Math.sin(t * 0.31) * 0.55, 0.15 + Math.sin(t * 0.47) * 0.35);
    }
    this.pointer.lerp(this.target, 1 - Math.exp(-dt * 2.5));
    const vh = this.visibleHalf();
    const flicker = 0.9 + Math.sin(t * 9.1) * 0.05 + Math.sin(t * 17.3) * 0.04;
    this.glow.position.set(this.pointer.x * vh.w * 0.85, this.pointer.y * vh.h * 0.85, 2.3);
    this.glow.intensity = 22 * flicker;

    this.camera.position.x = this.pointer.x * 0.25;
    this.camera.position.y = this.pointer.y * 0.15;
    this.camera.lookAt(0, 0, 0);

    this.torches.forEach((tc) => tc.userData.update(t));
    this.embers.update(dt);
    this.ps.update(dt);
    this.dust.material.uniforms.uTime.value = t;
  }
}
