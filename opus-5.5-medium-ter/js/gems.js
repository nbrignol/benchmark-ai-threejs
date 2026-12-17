// Floating magic gems, their collect animation, and the victory showcase.
import * as THREE from 'three';
import { createGemGeometry, createGemMaterial, createGlow, POINT_SCALE } from './effects.js';

const gemGeo = createGemGeometry();
const RED = new THREE.Color('#ff2340');
const PALETTE = ['#ff2848', '#ff5a6e', '#ffb08a', '#ffffff', '#ff1030'].map(c => new THREE.Color(c));

function sparkleOrbit(count = 26, spread = 1) {
  const seed = new Float32Array(count);
  for (let i = 0; i < count; i++) seed[i] = Math.random();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uScale: POINT_SCALE, uSpread: { value: spread }, uAlpha: { value: 1 } },
    vertexShader: /* glsl */`
      attribute float aSeed;
      uniform float uTime, uScale, uSpread;
      varying float vA;
      void main(){
        float dir = aSeed > 0.5 ? 1.0 : -1.0;
        float ang = uTime * (0.6 + aSeed * 1.2) * dir + aSeed * 40.0;
        float life = fract(aSeed * 7.0 + uTime * (0.18 + aSeed * 0.2));
        float r = (0.32 + aSeed * 0.3 + life * 0.15) * uSpread;
        vec3 p = vec3(cos(ang) * r, (life - 0.5) * 1.3 * uSpread, sin(ang) * r);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = (0.06 + aSeed * 0.06) * uScale / max(-mv.z, 0.1);
        vA = sin(life * 3.14159);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform float uAlpha;
      varying float vA;
      void main(){
        vec2 q = gl_PointCoord - 0.5;
        float d = length(q);
        float star = max(smoothstep(0.08, 0.0, abs(q.x)) , smoothstep(0.08, 0.0, abs(q.y))) * smoothstep(0.5, 0.0, d);
        float a = (smoothstep(0.5, 0.0, d) * 0.7 + star) * vA * uAlpha;
        gl_FragColor = vec4(vec3(1.0, 0.3, 0.35) * a * 1.3, a);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  return pts;
}

const ease = t => 1 - Math.pow(1 - THREE.MathUtils.clamp(t, 0, 1), 3);

export class Gem {
  constructor(scene, particles, spot, index) {
    this.particles = particles;
    this.spot = spot;
    this.index = index;
    this.phase = index * 2.1;
    this.group = new THREE.Group();
    this.mat = createGemMaterial();
    this.mesh = new THREE.Mesh(gemGeo, this.mat);
    this.halo = createGlow(RED, 1.6, 0.35);
    this.core = createGlow(new THREE.Color('#ff3050'), 0.6, 0.5);
    this.sparkles = sparkleOrbit();
    this.group.add(this.halo, this.mesh, this.core, this.sparkles);
    scene.add(this.group);
    this.light = new THREE.PointLight(RED, 3, 6, 1.5);
    scene.add(this.light);
    this.reset();
  }

  reset() {
    this.state = 'idle';
    this.ct = 0;
    this.burst = false;
    this.group.visible = true;
    this.group.position.copy(this.spot.pos);
    this.mesh.scale.setScalar(1);
    this.mesh.position.set(0, 0, 0);
    this.halo.scale.setScalar(1.6);
    this.halo.material.opacity = 0.3;
    this.core.material.opacity = 0.5;
    this.mat.uniforms.uFlash.value = 0;
    this.sparkles.material.uniforms.uAlpha.value = 1;
    this.sparkles.material.uniforms.uSpread.value = 1;
    this.light.position.copy(this.spot.pos);
    this.light.intensity = 3;
  }

  collect(onBurst) {
    if (this.state !== 'idle') return;
    this.state = 'collecting';
    this.onBurst = onBurst;
    this.ct = 0;
  }

  explode() {
    const p = new THREE.Vector3();
    this.mesh.getWorldPosition(p);
    const v = new THREE.Vector3();
    for (let i = 0; i < 160; i++) {
      v.randomDirection().multiplyScalar(1.5 + Math.random() * 3.5);
      v.y = Math.abs(v.y) * 0.8 + 0.4;
      this.particles.emit(p, v, PALETTE[i % PALETTE.length], {
        life: 0.8 + Math.random() * 1.1, size: 0.08 + Math.random() * 0.14, drag: 2.2, grav: -0.6,
      });
    }
    // horizontal shock ring
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2;
      v.set(Math.cos(a), 0, Math.sin(a)).multiplyScalar(5);
      this.particles.emit(p, v, PALETTE[i % 3], { life: 0.7, size: 0.12, drag: 3.5, grav: 0 });
    }
  }

  update(dt, t, camera) {
    const u = this.mat.uniforms;
    u.uTime.value = t + this.phase;
    this.sparkles.material.uniforms.uTime.value = t + this.phase;
    if (this.state === 'done') return;

    const bob = Math.sin(t * 1.6 + this.phase) * 0.12;
    this.group.position.y = this.spot.pos.y + bob;
    const pulse = 0.5 + 0.5 * Math.sin(t * 2.4 + this.phase);

    if (this.state === 'idle') {
      this.mesh.rotation.y += dt * 0.9;
      this.mesh.rotation.z = Math.sin(t * 0.8 + this.phase) * 0.12;
      this.halo.material.opacity = 0.25 + 0.15 * pulse;
      this.halo.scale.setScalar(1.5 + 0.2 * pulse);
      this.light.intensity = 2.6 + 1.0 * pulse;
      this.light.position.y = this.group.position.y;
      return;
    }

    // collecting
    this.ct += dt;
    const c = this.ct;
    const rise = ease(c / 0.6);
    this.mesh.position.y = rise * 0.55;
    this.core.position.y = this.mesh.position.y;
    this.mesh.rotation.y += dt * (2 + 26 * rise);
    u.uFlash.value = Math.min(0.75, c * 1.2);
    this.sparkles.material.uniforms.uSpread.value = 1 + rise * 0.6 + Math.max(0, c - 0.6) * 4;
    if (c < 0.6) {
      this.mesh.scale.setScalar(1 + rise * 0.45);
      this.light.intensity = 3 + rise * 14;
      this.halo.scale.setScalar(1.6 + rise * 1.2);
      this.halo.material.opacity = 0.5 + rise * 0.4;
    } else {
      if (!this.burst) {
        this.burst = true;
        this.explode();
        this.onBurst && this.onBurst();
      }
      const k = ease((c - 0.6) / 0.25);
      this.mesh.scale.setScalar(Math.max(0.0001, 1.45 * (1 - k)));
      const f = ease((c - 0.6) / 0.9);
      this.halo.scale.setScalar(2.8 + f * 5);
      this.halo.material.opacity = 0.9 * (1 - f);
      this.core.material.opacity = 0.8 * (1 - k);
      this.sparkles.material.uniforms.uAlpha.value = 1 - f;
      this.light.intensity = 22 * (1 - f);
      if (c > 1.6) {
        this.state = 'done';
        this.group.visible = false;
        this.light.intensity = 0;
      }
    }
  }
}

/** Three gems circling in front of the camera, drawn over everything. */
export function createShowcase() {
  const group = new THREE.Group();
  const gems = [];
  for (let i = 0; i < 3; i++) {
    const holder = new THREE.Group();
    const mat = createGemMaterial();
    mat.depthTest = false;
    const mesh = new THREE.Mesh(gemGeo, mat);
    mesh.renderOrder = 30;
    const halo = createGlow(RED, 1.7, 0.55);
    halo.material.depthTest = false;
    halo.renderOrder = 29;
    const sp = sparkleOrbit(30, 0.9);
    sp.material.depthTest = false;
    sp.renderOrder = 31;
    holder.add(halo, mesh, sp);
    group.add(holder);
    gems.push({ holder, mesh, mat, halo, sp });
  }
  group.position.set(0, -0.15, -2.6);
  group.visible = false;
  let t0 = 0;
  const w = new THREE.Vector3();
  return {
    group,
    start(t) { t0 = t; group.visible = true; },
    stop() { group.visible = false; },
    update(t, dt, particles) {
      if (!group.visible) return;
      const e = t - t0;
      const intro = ease(e / 1.6);
      gems.forEach((g, i) => {
        const a = e * 0.9 + (i / 3) * Math.PI * 2;
        const r = 0.95 * intro;
        g.holder.position.set(Math.sin(a) * r, Math.sin(e * 2.2 + i * 2) * 0.1 + (1 - intro) * -1.2, Math.cos(a) * r * 0.45);
        g.holder.scale.setScalar(0.85 * intro + 0.001);
        g.mesh.rotation.y += dt * 2.2;
        g.mesh.rotation.x = Math.sin(e * 1.3 + i) * 0.25;
        g.mat.uniforms.uTime.value = t + i;
        g.mat.uniforms.uFlash.value = Math.max(0, 0.8 - e * 0.8);
        g.sp.material.uniforms.uTime.value = t + i * 3;
        g.halo.material.opacity = 0.45 + 0.2 * Math.sin(e * 3 + i * 2);
        if (Math.random() < dt * 14) {
          g.mesh.getWorldPosition(w);
          const v = new THREE.Vector3().randomDirection().multiplyScalar(0.4 + Math.random() * 0.5);
          particles.emit(w, v, PALETTE[(Math.random() * 4) | 0], { life: 0.6 + Math.random() * 0.6, size: 0.05 + Math.random() * 0.05, drag: 1.5, grav: 0.3 });
        }
      });
    },
  };
}
