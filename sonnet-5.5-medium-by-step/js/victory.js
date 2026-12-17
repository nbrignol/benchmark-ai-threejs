import * as THREE from 'three';
import { MAX_DPR } from './quality.js';
import { GEM_VERT, GEM_FRAG, makeGemGeometry, glowTexture } from './gems.js';

// Écran « Bravo » : les 3 gemmes apparaissent en rebondissant, tournent, scintillent, sous des rayons de lumière.
function raysTexture() {
  const s = 512, c = document.createElement('canvas'); c.width = c.height = s;
  const x = c.getContext('2d'); x.translate(s / 2, s / 2);
  const n = 16;
  for (let i = 0; i < n; i++) {
    x.rotate((Math.PI * 2) / n);
    x.fillStyle = 'rgba(255,255,255,0.5)';
    x.beginPath(); x.moveTo(0, 0); x.lineTo(-14, -s / 2); x.lineTo(14, -s / 2); x.closePath(); x.fill();
  }
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.globalCompositeOperation = 'destination-in';
  const g = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, s, s);
  return new THREE.CanvasTexture(c);
}

export function startVictory(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, MAX_DPR));
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 50);
  camera.position.set(0, 0, 7);

  const geo = makeGemGeometry(), glow = glowTexture(), rayTex = raysTexture();

  const rays = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.MeshBasicMaterial({ map: rayTex, color: 0xff4a55, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
  rays.position.z = -1.5; scene.add(rays);
  const rays2 = rays.clone(); rays2.material = rays.material.clone(); rays2.material.opacity = 0.35; rays2.material.color.set(0xffc070); rays2.scale.setScalar(0.8); scene.add(rays2);

  const defs = [{ x: -1.95, y: -0.1, s: 1.6, delay: 0.5 }, { x: 1.95, y: -0.1, s: 1.6, delay: 0.9 }, { x: 0, y: 0.15, s: 2.3, delay: 1.3 }];
  const gems = defs.map((d, i) => {
    const mat = new THREE.ShaderMaterial({ vertexShader: GEM_VERT, fragmentShader: GEM_FRAG, transparent: true,
      uniforms: { uTime: { value: 0 }, uFlash: { value: 0 }, uAlpha: { value: 1 }, uSeed: { value: i * 7.3 } } });
    const mesh = new THREE.Mesh(geo, mat);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xff2a3a, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.85 }));
    const n = 18, sp = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2, r = 0.7 + (k % 3) * 0.15; sp.set([Math.cos(a) * r, Math.sin(k * 1.9) * 0.6, Math.sin(a) * r], k * 3); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    const sparks = new THREE.Points(sg, new THREE.PointsMaterial({ map: glow, color: 0xff8a90, size: 0.14, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    const g = new THREE.Group(); g.add(mesh, halo, sparks); g.position.set(d.x, d.y, 0); g.scale.setScalar(0.0001);
    scene.add(g);
    return { ...d, g, mesh, mat, halo, sparks, i };
  });

  // confettis lumineux qui montent
  const N = 150, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), vel = new Float32Array(N * 2);
  const respawn = (i, fresh) => {
    pos[i * 3] = (Math.random() - 0.5) * 9; pos[i * 3 + 1] = fresh ? (Math.random() - 0.5) * 5 : -2.8; pos[i * 3 + 2] = (Math.random() - 0.5) * 3;
    vel[i * 2] = (Math.random() - 0.5) * 0.3; vel[i * 2 + 1] = 0.4 + Math.random() * 0.9;
    const c = Math.random() < 0.6 ? [1, 0.25, 0.3] : [1, 0.8, 0.45]; col.set(c, i * 3);
  };
  for (let i = 0; i < N; i++) respawn(i, true);
  const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); cg.setAttribute('color', new THREE.BufferAttribute(col, 3));
  scene.add(new THREE.Points(cg, new THREE.PointsMaterial({ map: glow, size: 0.16, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));

  let w = 0, h = 0;
  function resize() {
    const nw = canvas.clientWidth, nh = canvas.clientHeight;
    if (!nw || !nh || (nw === w && nh === h)) return;
    w = nw; h = nh; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }

  const easeOutBack = (t) => { const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
  const clock = new THREE.Clock();
  let raf = 0, alive = true;
  function frame() {
    if (!alive) return;
    raf = requestAnimationFrame(frame);
    resize();
    const t = clock.getElapsedTime(), dt = Math.min(clock.getDelta(), 0.05);
    rays.rotation.z = t * 0.12; rays2.rotation.z = -t * 0.08;
    const k = Math.min(1, camera.aspect / 1.9);          // resserre les gemmes sur écrans étroits
    for (const o of gems) {
      const a = THREE.MathUtils.clamp((t - o.delay) / 0.9, 0, 1);
      o.g.scale.setScalar(Math.max(0.0001, easeOutBack(a) * o.s * k));
      o.mat.uniforms.uTime.value = t;
      o.mat.uniforms.uFlash.value = a > 0 && a < 1 ? (1 - a) * 0.6 : 0;
      o.g.position.x = o.x * k;
      o.g.position.y = o.y + Math.sin(t * 1.5 + o.i * 2) * 0.14;
      o.mesh.rotation.y = t * 0.9 + o.i; o.mesh.rotation.z = Math.sin(t * 0.8 + o.i) * 0.12;
      o.sparks.rotation.y = -t * 1.3 + o.i;
      o.halo.scale.setScalar(2.6 + Math.sin(t * 2.4 + o.i) * 0.35);
    }
    const p = cg.attributes.position;
    for (let i = 0; i < N; i++) {
      p.array[i * 3] += vel[i * 2] * (1 / 60); p.array[i * 3 + 1] += vel[i * 2 + 1] * (1 / 60);
      if (p.array[i * 3 + 1] > 3) respawn(i, false);
    }
    p.needsUpdate = true;
    renderer.render(scene, camera);
  }
  frame();

  return function dispose() {
    alive = false; cancelAnimationFrame(raf);
    scene.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); });
    geo.dispose(); glow.dispose(); rayTex.dispose(); renderer.dispose();
  };
}
