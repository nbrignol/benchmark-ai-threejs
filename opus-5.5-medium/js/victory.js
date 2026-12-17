// "Bravo" screen: three animated magic gems dancing above the message.
import * as THREE from 'three';
import { Gem, Burst } from './gems.js';
import { glowTexture } from './textures.js';

export function startVictory(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  const pr = Math.min(devicePixelRatio, 2);
  renderer.setPixelRatio(pr);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 50);
  camera.position.set(0, 0.4, 6);
  camera.lookAt(0, 0.4, 0);

  const gems = [0, 1, 2].map(() => {
    const g = new Gem({ withLight: false, pixelScale: 300 * pr });
    g.group.scale.setScalar(0);
    scene.add(g.group);
    return g;
  });

  // big soft aura behind the gems
  const aura = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture('rgba(255,90,90,0.9)', 'rgba(255,40,60,0.2)'), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0,
  }));
  aura.scale.setScalar(6);
  aura.position.set(0, 0.9, -1);
  scene.add(aura);

  // rising embers
  const N = 160;
  const pos = new Float32Array(N * 3), spd = new Float32Array(N);
  for (let i = 0; i < N; i++) { pos.set([(Math.random() - 0.5) * 8, Math.random() * 6 - 3, (Math.random() - 0.5) * 3], i * 3); spd[i] = 0.3 + Math.random() * 0.7; }
  const eg = new THREE.BufferGeometry();
  eg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const embers = new THREE.Points(eg, new THREE.PointsMaterial({
    size: 0.06, color: '#ff8a6a', transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false,
    map: glowTexture(), sizeAttenuation: true,
  }));
  scene.add(embers);

  function resize() {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.position.z = camera.aspect < 1 ? 6 / camera.aspect * 0.8 : 6;
    camera.updateProjectionMatrix();
  }
  resize();
  addEventListener('resize', resize);

  const clock = new THREE.Clock();
  let burstsDone = 0;
  const bursts = [];
  function loop() {
    requestAnimationFrame(loop);
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;
    aura.material.opacity = Math.min(1, t / 2) * (0.55 + Math.sin(t * 2) * 0.1);
    gems.forEach((g, i) => {
      // each gem pops in with a little delay, then orbits in a slow dance
      const appear = THREE.MathUtils.clamp((t - 0.4 - i * 0.35) / 0.6, 0, 1);
      const s = appear < 1 ? backOut(appear) : 1;
      const a = t * 0.6 + (i * Math.PI * 2) / 3;
      g.update(t, dt, scene);
      g.group.position.set(Math.sin(a) * 1.5, 1.25 + Math.sin(t * 1.7 + i * 2) * 0.18, Math.cos(a) * 0.7);
      g.group.scale.setScalar(s * 1.25);
      g.spin.rotation.y = t * 1.5 + i;
      if (appear > 0 && burstsDone <= i) {
        burstsDone++;
        bursts.push(new Burst(scene, g.group.position.clone(), { count: 90, speed: 2.4 }));
      }
    });
    for (let i = bursts.length - 1; i >= 0; i--) if (!bursts[i].update(dt)) bursts.splice(i, 1);
    // periodic celebratory burst
    if (Math.floor(t / 2.5) > Math.floor((t - dt) / 2.5) && t > 2) {
      const g = gems[Math.floor(Math.random() * 3)];
      bursts.push(new Burst(scene, g.group.position.clone(), { count: 50, speed: 1.6, color: new THREE.Color(1, 0.6, 0.3) }));
    }
    const p = eg.attributes.position;
    for (let i = 0; i < N; i++) {
      let y = p.getY(i) + spd[i] * dt;
      if (y > 3.5) y = -3;
      p.setY(i, y);
      p.setX(i, p.getX(i) + Math.sin(t + i) * 0.002);
    }
    p.needsUpdate = true;
    renderer.render(scene, camera);
  }
  loop();
}

const backOut = (x) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
