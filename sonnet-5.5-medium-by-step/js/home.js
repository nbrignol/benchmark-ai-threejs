import * as THREE from 'three';
import { makeStoneTextures } from './textures.js';
import { MAX_DPR } from './quality.js';

// Scène d'accueil : mur de pierre en relief éclairé par des torches vacillantes.
export function startHome(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_DPR));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x0a0706, 5, 13);
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 50);
  camera.position.set(0, 0, 6);

  // Mur
  const tex = makeStoneTextures(1024);
  tex.map.repeat.set(3, 2); tex.height.repeat.set(3, 2);
  const wall = new THREE.Mesh(
    new THREE.PlaneGeometry(22, 14, 220, 140),
    new THREE.MeshStandardMaterial({
      map: tex.map, bumpMap: tex.height, bumpScale: 5,
      displacementMap: tex.height, displacementScale: 0.22, displacementBias: -0.1,
      roughness: 0.92, metalness: 0,
    })
  );
  scene.add(wall);

  // Lumières : ambiance bleutée + 2 torches + lueur qui suit le pointeur
  scene.add(new THREE.HemisphereLight(0x6070a0, 0x1a1210, 0.7));
  const torchL = new THREE.PointLight(0xffa860, 22, 0, 2); torchL.position.set(-4.2, 1.2, 2.2);
  const torchR = new THREE.PointLight(0xff9a50, 22, 0, 2); torchR.position.set(4.2, 0.6, 2.2);
  const glow   = new THREE.PointLight(0xffd9a8, 7, 0, 2); glow.position.set(0, 0, 2);
  scene.add(torchL, torchR, glow);

  // Petites flammes visibles (sprites) pour matérialiser les torches
  const flameTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,240,200,1)'); g.addColorStop(.3, 'rgba(255,160,60,.6)'); g.addColorStop(1, 'rgba(255,100,20,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
  })();
  const mkFlame = (light) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTex, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    s.position.copy(light.position); s.scale.setScalar(1.4); scene.add(s); return s;
  };
  const flames = [mkFlame(torchL), mkFlame(torchR)];

  // Interaction : la lueur suit la souris / le doigt, légère parallaxe caméra
  const target = new THREE.Vector2(0, 0), pos = new THREE.Vector2(0, 0);
  const onMove = (e) => {
    const p = e.touches ? e.touches[0] : e;
    target.set((p.clientX / innerWidth) * 2 - 1, -((p.clientY / innerHeight) * 2 - 1));
  };
  addEventListener('pointermove', onMove);
  addEventListener('touchmove', onMove, { passive: true });
  addEventListener('touchstart', onMove, { passive: true });

  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // en portrait on recule la caméra pour garder du mur visible
    camera.position.z = w / h < 1 ? 6 + (1 - w / h) * 4 : 6;
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize); resize();

  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clock = new THREE.Clock();
  let raf = 0, alive = true;

  const flicker = (t, s) => 0.78 + 0.14 * Math.sin(t * 9 + s) + 0.08 * Math.sin(t * 23 + s * 3) + 0.06 * Math.sin(t * 41 + s * 7);

  function frame() {
    if (!alive) return;
    raf = requestAnimationFrame(frame);
    const t = reduced ? 0 : clock.getElapsedTime();
    pos.lerp(target, 0.06);

    torchL.intensity = 27 * flicker(t, 0);
    torchR.intensity = 27 * flicker(t, 2.1);
    flames[0].scale.setScalar(1.2 + flicker(t, 0) * .5); flames[1].scale.setScalar(1.2 + flicker(t, 2.1) * .5);
    torchL.position.x = -4.2 + Math.sin(t * 1.3) * 0.08; torchR.position.x = 4.2 + Math.sin(t * 1.1 + 1) * 0.08;
    glow.position.set(pos.x * 6, pos.y * 3.6, 1.6);

    camera.position.x = pos.x * 0.35;
    camera.position.y = pos.y * 0.2;
    camera.lookAt(0, 0, 0);
    renderer.render(scene, camera);
  }
  frame();

  // Libère tout (appelé au passage vers l'écran de jeu)
  return function dispose() {
    alive = false; cancelAnimationFrame(raf);
    removeEventListener('resize', resize);
    removeEventListener('pointermove', onMove);
    removeEventListener('touchmove', onMove);
    removeEventListener('touchstart', onMove);
    scene.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); });
    tex.map.dispose(); tex.height.dispose(); flameTex.dispose();
    renderer.dispose();
  };
}
