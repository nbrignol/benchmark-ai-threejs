// sonnet-5.5-medium-by-step : lathe 6 facettes, shader à tourbillon interne (bruit 3D) + éclats + fresnel, halo, 16 étincelles (Points),
// collecte = vol vers la caméra + flash + fondu, burst de 90 points + onde de choc au sol.
// Bravo : 3 gemmes (une grosse au centre) qui rebondissent, rayons de lumière tournants, confettis qui montent.
import * as THREE from 'three';
import { GEM_VERT, GEM_FRAG, makeGemGeometry, glowTexture } from './gems.js';

const geo = makeGemGeometry(), glow = glowTexture();

function makeGem(i, withLight = false) {
  const mat = new THREE.ShaderMaterial({ vertexShader: GEM_VERT, fragmentShader: GEM_FRAG, transparent: true,
    uniforms: { uTime: { value: 0 }, uFlash: { value: 0 }, uAlpha: { value: 1 }, uSeed: { value: i * 7.3 } } });
  const mesh = new THREE.Mesh(geo, mat); mesh.scale.setScalar(1.15);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xff2a3a, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.8 }));
  halo.scale.setScalar(2.2);
  const n = 16, sp = new Float32Array(n * 3);
  for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2 + k, r = 0.55 + (k % 3) * 0.12; sp.set([Math.cos(a) * r, Math.sin(k * 1.7) * 0.5, Math.sin(a) * r], k * 3); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  const sparks = new THREE.Points(sg, new THREE.PointsMaterial({ map: glow, color: 0xff6a70, size: 0.1, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  const group = new THREE.Group(); group.add(mesh, halo, sparks);
  return { group, mesh, mat, halo, sparks };
}

function raysTexture() {
  const s = 512, c = document.createElement('canvas'); c.width = c.height = s;
  const x = c.getContext('2d'); x.translate(s / 2, s / 2);
  const n = 16;
  for (let i = 0; i < n; i++) { x.rotate((Math.PI * 2) / n); x.fillStyle = 'rgba(255,255,255,0.5)'; x.beginPath(); x.moveTo(0, 0); x.lineTo(-14, -s / 2); x.lineTo(14, -s / 2); x.closePath(); x.fill(); }
  x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'destination-in';
  const g = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, s, s);
  return new THREE.CanvasTexture(c);
}
const easeOutBack = (t) => { const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };

export default {
  id: 'sonnet-5.5-medium-by-step', label: 'sonnet-5.5-medium-by-step',
  bravo: {
    bg: 'radial-gradient(ellipse at center, rgba(70,8,16,.55) 0%, rgba(6,2,3,.9) 80%)',
    html: `<div class="w"><h1>Bravo&nbsp;!</h1><div class="gap"></div><p>Les trois gemmes ont retrouvé leur éclat.</p></div>`,
    css: `
      & .w { position:absolute; inset:0; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:clamp(8px,2vh,22px); padding:4vh 5vw; text-align:center; }
      & .gap { width:min(92vw,680px); height:min(40vh,340px); }
      & h1 { font-size:clamp(56px,13vw,130px); font-weight:700; letter-spacing:.08em; line-height:1; transform:scale(0);
        background:linear-gradient(100deg,#fff 30%,#ffd9a0 48%,#ff9aa4 52%,#fff 70%); background-size:250% 100%; -webkit-background-clip:text; background-clip:text; color:transparent;
        filter:drop-shadow(0 0 18px rgba(255,60,80,.7)) drop-shadow(0 4px 10px rgba(0,0,0,.8)); }
      &.show h1 { animation:bs-in 1.3s cubic-bezier(.2,1.7,.3,1) .2s forwards, bs-shine 3.5s linear 1.5s infinite; }
      & p { font-size:clamp(16px,2.6vh,24px); letter-spacing:.12em; opacity:0; text-shadow:0 2px 10px #000; color:#ffe6d6; }
      &.show p { animation:bs-fade 1.2s ease-out 2s forwards; }
      @keyframes bs-in { from { transform:scale(0) rotate(-6deg); } to { transform:scale(1) rotate(0); } }
      @keyframes bs-shine { from { background-position:150% 0; } to { background-position:-100% 0; } }
      @keyframes bs-fade { to { opacity:1; } }`,
  },
  victoryFov: 38,
  createGem(ctx) {
    const root = new THREE.Group();
    const it = makeGem(Math.floor(Math.random() * 5));
    root.add(it.group);
    it.sparks.material.size = 0.1 * 3.5;
    const fwdLocal = new THREE.Vector3(0, 0.2, 2.2);
    let state = 'idle', p = 0, bursts = [], rings = [], onDone = null;
    const phase = Math.random() * 6;
    const burstFx = () => {
      const n = 90, pp = new Float32Array(n * 3), v = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        const d = new THREE.Vector3(Math.random() - .5, Math.random() - .2, Math.random() - .5).normalize().multiplyScalar(1.5 + Math.random() * 3.2);
        pp.set([it.group.position.x, it.group.position.y, it.group.position.z], i * 3); v.set([d.x, d.y, d.z], i * 3);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pp, 3));
      const pts = new THREE.Points(g, new THREE.PointsMaterial({ map: glow, color: 0xff4455, size: 0.22 * 3.5, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      pts.frustumCulled = false; root.add(pts); bursts.push({ pts, v, age: 0 });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.8, 1.0, 48), new THREE.MeshBasicMaterial({ color: 0xff3a4a, transparent: true, opacity: 0.9, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2; ring.position.set(0, -1.1, 0); root.add(ring); rings.push({ ring, age: 0 });
    };
    return {
      group: root,
      update(t, dt) {
        it.mat.uniforms.uTime.value = t;
        if (state === 'idle') {
          it.group.position.y = Math.sin(t * 1.6 + phase) * 0.12;
          it.mesh.rotation.y = t * 0.9 + phase; it.sparks.rotation.y = -t * 1.2 + phase;
          it.halo.scale.setScalar(2.0 + Math.sin(t * 2.4 + phase) * 0.25);
        } else if (state === 'collecting') {
          p = Math.min(1, p + dt / 1.0);
          const e = p * p * (3 - 2 * p);
          it.group.position.lerpVectors(new THREE.Vector3(), fwdLocal, e * 0.5);
          it.group.position.y += Math.sin(p * Math.PI) * 0.6;
          it.mesh.rotation.y += dt * (6 + p * 22);
          const s = p < 0.35 ? 1.15 + p * 0.9 : 1.5 * (1 - (p - 0.35) / 0.65);
          it.mesh.scale.setScalar(Math.max(0.001, s));
          it.mat.uniforms.uFlash.value = Math.sin(Math.min(1, p * 2.2) * Math.PI) * 0.45;
          it.mat.uniforms.uAlpha.value = 1 - Math.max(0, (p - 0.6) / 0.4);
          it.halo.material.opacity = 0.8 * (1 - p); it.halo.scale.setScalar(2.2 + p * 3); it.sparks.material.opacity = 1 - p;
          if (p >= 1) { state = 'done'; it.group.visible = false; }
        }
        for (let i = bursts.length - 1; i >= 0; i--) {
          const b = bursts[i]; b.age += dt;
          const pos = b.pts.geometry.attributes.position;
          for (let k = 0; k < pos.count; k++) {
            b.v[k * 3 + 1] -= 2.2 * dt;
            pos.array[k * 3] += b.v[k * 3] * dt; pos.array[k * 3 + 1] += b.v[k * 3 + 1] * dt; pos.array[k * 3 + 2] += b.v[k * 3 + 2] * dt;
            b.v[k * 3] *= 0.985; b.v[k * 3 + 2] *= 0.985;
          }
          pos.needsUpdate = true; b.pts.material.opacity = Math.max(0, 1 - b.age / 1.3);
          if (b.age > 1.3) { root.remove(b.pts); b.pts.geometry.dispose(); b.pts.material.dispose(); bursts.splice(i, 1); }
        }
        for (let i = rings.length - 1; i >= 0; i--) {
          const r = rings[i]; r.age += dt; r.ring.scale.setScalar(1 + r.age * 5); r.ring.material.opacity = Math.max(0, 0.9 * (1 - r.age / 0.9));
          if (r.age > 0.9) { root.remove(r.ring); r.ring.geometry.dispose(); r.ring.material.dispose(); rings.splice(i, 1); }
        }
      },
      collect(cb) { if (state !== 'idle') return; state = 'collecting'; p = 0; onDone = cb; burstFx(); setTimeout(() => onDone && onDone(), 600); },
      reset() { state = 'idle'; p = 0; it.group.visible = true; it.group.position.set(0, 0, 0); it.mesh.scale.setScalar(1.15);
        it.mat.uniforms.uFlash.value = 0; it.mat.uniforms.uAlpha.value = 1; it.halo.material.opacity = 0.8; it.sparks.material.opacity = 1; },
    };
  },
  createVictory() {
    const group = new THREE.Group();
    const stage = new THREE.Group(); stage.position.set(0, 0.6, -7); group.add(stage);
    const rayTex = raysTexture();
    const rays = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.MeshBasicMaterial({ map: rayTex, color: 0xff4a55, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
    rays.position.z = -1.5; stage.add(rays);
    const rays2 = rays.clone(); rays2.material = rays.material.clone(); rays2.material.opacity = 0.35; rays2.material.color.set(0xffc070); rays2.scale.setScalar(0.8); stage.add(rays2);
    const defs = [{ x: -1.95, y: -0.1, s: 1.6, delay: 0.5 }, { x: 1.95, y: -0.1, s: 1.6, delay: 0.9 }, { x: 0, y: 0.15, s: 2.3, delay: 1.3 }];
    const gems = defs.map((d, i) => {
      const o = makeGem(i); o.sparks.material.size = 0.14; o.group.position.set(d.x, d.y, 0); o.group.scale.setScalar(0.0001); stage.add(o.group);
      return { ...d, ...o, i };
    });
    const N = 150, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), vel = new Float32Array(N * 2);
    const respawn = (i, fresh) => {
      pos[i * 3] = (Math.random() - 0.5) * 9; pos[i * 3 + 1] = fresh ? (Math.random() - 0.5) * 5 : -2.8; pos[i * 3 + 2] = (Math.random() - 0.5) * 3;
      vel[i * 2] = (Math.random() - 0.5) * 0.3; vel[i * 2 + 1] = 0.4 + Math.random() * 0.9;
      col.set(Math.random() < 0.6 ? [1, 0.25, 0.3] : [1, 0.8, 0.45], i * 3);
    };
    for (let i = 0; i < N; i++) respawn(i, true);
    const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); cg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    stage.add(new THREE.Points(cg, new THREE.PointsMaterial({ map: glow, size: 0.16, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
    return {
      group,
      update(t, dt) {
        rays.rotation.z = t * 0.12; rays2.rotation.z = -t * 0.08;
        const k = Math.min(1, (innerWidth / innerHeight) / 1.9);
        for (const o of gems) {
          const a = THREE.MathUtils.clamp((t - o.delay) / 0.9, 0, 1);
          o.group.scale.setScalar(Math.max(0.0001, easeOutBack(a) * o.s * k));
          o.mat.uniforms.uTime.value = t; o.mat.uniforms.uFlash.value = a > 0 && a < 1 ? (1 - a) * 0.6 : 0;
          o.group.position.x = o.x * k; o.group.position.y = o.y + Math.sin(t * 1.5 + o.i * 2) * 0.14;
          o.mesh.rotation.y = t * 0.9 + o.i; o.mesh.rotation.z = Math.sin(t * 0.8 + o.i) * 0.12; o.sparks.rotation.y = -t * 1.3 + o.i;
          o.halo.scale.setScalar(2.6 + Math.sin(t * 2.4 + o.i) * 0.35);
        }
        const p = cg.attributes.position;
        for (let i = 0; i < N; i++) { p.array[i * 3] += vel[i * 2] * dt; p.array[i * 3 + 1] += vel[i * 2 + 1] * dt; if (p.array[i * 3 + 1] > 3) respawn(i, false); }
        p.needsUpdate = true;
      },
    };
  },
};
