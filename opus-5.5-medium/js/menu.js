// Home screen background: a lit stone wall in relief, with a warm flickering light following the pointer.
import * as THREE from 'three';
import { stoneWall } from './textures.js';

export function createMenu(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#06070c');
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 50);
  camera.position.set(0, 0, 9);

  const tex = stoneWall({ size: 1024, rows: 9, seed: 11 });
  const disp = new THREE.CanvasTexture(tex.heightCanvas);
  for (const t of [tex.map, tex.normalMap, disp]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 1.3); }
  const mat = new THREE.MeshStandardMaterial({
    map: tex.map, normalMap: tex.normalMap, normalScale: new THREE.Vector2(1.6, 1.6),
    displacementMap: disp, displacementScale: 0.28, roughness: 0.92, metalness: 0,
  });
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(24, 15, 320, 200), mat);
  scene.add(wall);

  scene.add(new THREE.HemisphereLight('#3a4870', '#0b0a10', 0.35));
  const warm = new THREE.PointLight('#ffa060', 38, 14, 1.6);
  warm.position.set(0, 0, 3);
  scene.add(warm);
  const warm2 = new THREE.PointLight('#ff7a30', 25, 12, 1.8);
  warm2.position.set(-6, -3, 2.5);
  scene.add(warm2);
  const cool = new THREE.PointLight('#5a7cff', 18, 14, 1.8);
  cool.position.set(6, 4, 3);
  scene.add(cool);

  const target = new THREE.Vector2(-2.5, 1.4);
  const cur = target.clone();
  const onMove = (e) => {
    const p = e.touches ? e.touches[0] : e;
    target.set((p.clientX / innerWidth - 0.5) * 7, -(p.clientY / innerHeight - 0.5) * 4);
  };
  addEventListener('pointermove', onMove);

  function resize() {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    // keep the wall covering the screen on portrait screens
    camera.position.z = camera.aspect < 1 ? 9 / Math.max(camera.aspect, 0.5) * 0.75 : 9;
    camera.updateProjectionMatrix();
  }
  resize();
  addEventListener('resize', resize);

  let running = true;
  const clock = new THREE.Clock();
  function loop() {
    if (!running) return;
    requestAnimationFrame(loop);
    const t = clock.getElapsedTime();
    cur.lerp(target, 0.04);
    const flick = 1 + Math.sin(t * 11) * 0.06 + Math.sin(t * 23.7) * 0.04 + Math.sin(t * 5.3) * 0.05;
    warm.position.set(cur.x, cur.y, 2.6 + Math.sin(t * 2) * 0.15);
    warm.intensity = 38 * flick;
    warm2.intensity = 25 * (1 + Math.sin(t * 9.1 + 1) * 0.08);
    camera.position.x = cur.x * 0.05;
    camera.position.y = cur.y * 0.05;
    camera.lookAt(0, 0, 0);
    renderer.render(scene, camera);
  }
  loop();

  return {
    dispose() {
      running = false;
      removeEventListener('pointermove', onMove);
      removeEventListener('resize', resize);
      renderer.dispose();
      mat.dispose();
      wall.geometry.dispose();
    },
  };
}
