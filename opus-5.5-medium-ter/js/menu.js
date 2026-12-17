// Title screen: a lit stone wall in relief, two torches and a warm light following the pointer.
import * as THREE from 'three';
import { rng, stoneFace, faceMatrix, merge, stoneMaterial } from './stone.js';
import { createTorch } from './props.js';
import { updateFlames, Particles, createDust } from './effects.js';

export function createMenu() {
  const rand = rng(42);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#050407');
  const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 100);
  camera.position.set(0, 0, 9);

  const geoms = [];
  stoneFace(geoms, 44, 30, faceMatrix(new THREE.Vector3(-22, -15, 0), new THREE.Vector3(0, 0, 1)), rand, {
    rowMin: 0.8, rowMax: 1.25, wMin: 1.2, wMax: 2.5, gap: 0.1, depth: 0.6, jitter: 0.18,
  });
  const wall = new THREE.Mesh(merge(geoms), stoneMaterial());
  wall.castShadow = wall.receiveShadow = true;
  scene.add(wall);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(60, 40), new THREE.MeshStandardMaterial({ color: '#0e0c10', roughness: 1 }));
  back.position.z = -0.2;
  back.receiveShadow = true;
  scene.add(back);

  scene.add(new THREE.HemisphereLight('#6070b8', '#20160f', 0.5));

  const torches = [-1, 1].map(side => {
    const t = createTorch();
    t.group.scale.setScalar(1.7);
    scene.add(t.group);
    const light = new THREE.PointLight('#ffa060', 11, 22, 1.5);
    light.castShadow = true;
    light.shadow.mapSize.set(1024, 1024);
    light.shadow.camera.near = 0.3;
    light.shadow.camera.far = 25;
    light.shadow.bias = -0.003;
    scene.add(light);
    return { ...t, light, side, phase: side * 4 };
  });

  const mouseLight = new THREE.PointLight('#ffe2c0', 7, 14, 1.6);
  mouseLight.position.set(0, 0, 3);
  scene.add(mouseLight);

  const embers = new Particles(300);
  scene.add(embers.points);
  const dust = createDust(160, new THREE.Vector3(-9, -6, 0.5), new THREE.Vector3(9, 6, 6));
  scene.add(dust);

  const pointer = new THREE.Vector2(0, 0.15);
  const smooth = new THREE.Vector2(0, 0.15);
  let dirty = true;
  const tmp = new THREE.Vector3();
  const emberColors = ['#ff9a40', '#ffcc70', '#ff6a20'].map(c => new THREE.Color(c));

  function layout() {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    const halfH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.z;
    const halfW = halfH * camera.aspect;
    const portrait = camera.aspect < 0.9;
    for (const t of torches) {
      const x = t.side * (portrait ? halfW * 0.62 : Math.min(halfW * 0.78, 7.2));
      const y = portrait ? halfH * 0.58 : -0.6;
      t.group.scale.setScalar(portrait ? 1.15 : 1.7);
      t.group.position.set(x, y, 0.45);
      t.group.updateMatrixWorld(true);
      t.lightAnchor.getWorldPosition(t.light.position);
    }
    dirty = true;
  }
  layout();

  return {
    scene, camera,
    layout,
    setPointer(nx, ny) { pointer.set(nx, ny); },
    consumeShadowDirty() { const d = dirty; dirty = false; return d; },
    update(dt, t) {
      smooth.lerp(pointer, 1 - Math.exp(-dt * 4));
      const halfH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.z;
      mouseLight.position.set(smooth.x * halfH * camera.aspect * 0.9, smooth.y * halfH * 0.9, 2.6);
      mouseLight.intensity = 6.5 + Math.sin(t * 3.1) * 0.6;
      camera.position.x = smooth.x * 0.35;
      camera.position.y = smooth.y * 0.25;
      camera.lookAt(0, 0, 0);
      for (const tr of torches) {
        tr.light.intensity = 11 * (0.85 + 0.1 * Math.sin(t * 8 + tr.phase) + 0.05 * Math.sin(t * 19 + tr.phase));
        if (Math.random() < dt * 9) {
          tr.flame.getWorldPosition(tmp);
          tmp.y += 0.6;
          embers.emit(tmp, new THREE.Vector3((Math.random() - 0.5) * 0.3, 0.8 + Math.random() * 0.8, (Math.random() - 0.2) * 0.3),
            emberColors[(Math.random() * 3) | 0], { life: 1.2 + Math.random() * 1.4, size: 0.05 + Math.random() * 0.05, drag: 0.4, grav: 0.2 });
        }
      }
      updateFlames(torches.map(t => t.flame), camera, t);
      embers.update(dt);
      dust.material.uniforms.uTime.value = t;
    },
  };
}
