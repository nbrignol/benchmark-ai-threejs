// Effets : particules d'explosion, braises des torches, poussière flottante, onde de choc, rayon de lumière.
import * as THREE from 'three';
import { pointScale } from './gems.js';
import { createRingTexture } from './textures.js';

const particleVertex = /* glsl */`
  uniform float uScale;
  attribute float aSize;
  attribute float aAlpha;
  attribute vec3 aColor;
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    vAlpha = aAlpha;
    vColor = aColor;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * uScale / max(-mv.z, 0.05);
    gl_Position = projectionMatrix * mv;
  }`;
const particleFragment = /* glsl */`
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c);
    float a = smoothstep(0.5, 0.0, d);
    a = a * a * vAlpha;
    if (a < 0.003) discard;
    gl_FragColor = vec4(vColor * a, a);
  }`;

// Système de particules générique (CPU), rendu en un seul draw call.
export class ParticleSystem {
  constructor(max = 600) {
    this.max = max;
    this.pos = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.col = new Float32Array(max * 3);
    this.size = new Float32Array(max);
    this.alpha = new Float32Array(max);
    this.life = new Float32Array(max);
    this.maxLife = new Float32Array(max);
    this.baseSize = new Float32Array(max);
    this.drag = new Float32Array(max);
    this.lift = new Float32Array(max);
    this.cursor = 0;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    this.points = new THREE.Points(geo, new THREE.ShaderMaterial({
      uniforms: { uScale: pointScale },
      vertexShader: particleVertex,
      fragmentShader: particleFragment,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }));
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
  }

  emit(p, v, color, size, life, drag = 1.5, lift = 0) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.max;
    this.pos.set([p.x, p.y, p.z], i * 3);
    this.vel.set([v.x, v.y, v.z], i * 3);
    this.col.set([color.r, color.g, color.b], i * 3);
    this.baseSize[i] = size;
    this.life[i] = life;
    this.maxLife[i] = life;
    this.drag[i] = drag;
    this.lift[i] = lift;
  }

  update(dt) {
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) {
        this.alpha[i] = 0;
        continue;
      }
      this.life[i] -= dt;
      const k = Math.max(0, this.life[i] / this.maxLife[i]);
      const d = Math.exp(-this.drag[i] * dt);
      const j = i * 3;
      this.vel[j] *= d;
      this.vel[j + 1] = this.vel[j + 1] * d + this.lift[i] * dt;
      this.vel[j + 2] *= d;
      this.pos[j] += this.vel[j] * dt;
      this.pos[j + 1] += this.vel[j + 1] * dt;
      this.pos[j + 2] += this.vel[j + 2] * dt;
      this.alpha[i] = Math.min(1, k * 2.5) * (k > 0.92 ? (1 - k) / 0.08 : 1);
      this.size[i] = this.baseSize[i] * (0.4 + 0.6 * k);
    }
    const a = this.points.geometry.attributes;
    a.position.needsUpdate = true;
    a.aAlpha.needsUpdate = true;
    a.aSize.needsUpdate = true;
    a.aColor.needsUpdate = true;
  }
}

const tmpV = new THREE.Vector3();
const tmpP = new THREE.Vector3();
const tmpC = new THREE.Color();

// Explosion magique de la gemme
export function emitGemBurst(ps, pos) {
  const colors = [new THREE.Color(2.4, 0.25, 0.5), new THREE.Color(2.5, 1.2, 1.5), new THREE.Color(2.2, 0.6, 0.2)];
  for (let i = 0; i < 170; i++) {
    // direction aléatoire sur la sphère
    const u = Math.random() * 2 - 1;
    const th = Math.random() * Math.PI * 2;
    const s = Math.sqrt(1 - u * u);
    const speed = 1.5 + Math.random() * 4.5;
    tmpV.set(s * Math.cos(th) * speed, u * speed * 0.8 + 0.8, s * Math.sin(th) * speed);
    tmpC.copy(colors[i % 3]);
    ps.emit(pos, tmpV, tmpC, 0.05 + Math.random() * 0.09, 0.9 + Math.random() * 1.3, 2.4, 0.9);
  }
  // spirale ascendante
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 6;
    const r = 0.25 + (i / 60) * 0.4;
    tmpP.set(pos.x + Math.cos(a) * r, pos.y - 0.4 + (i / 60) * 0.6, pos.z + Math.sin(a) * r);
    tmpV.set(-Math.sin(a) * 1.2, 1.6 + Math.random(), Math.cos(a) * 1.2);
    tmpC.setRGB(2.5, 0.9, 1.2);
    ps.emit(tmpP, tmpV, tmpC, 0.07, 1.4 + Math.random() * 0.6, 1.0, 0.6);
  }
}

// Braises qui s'échappent des torches
export class Embers {
  constructor(ps, sources) {
    this.ps = ps;
    this.sources = sources; // Vector3[] positions monde des flammes
    this.acc = 0;
  }
  update(dt) {
    this.acc += dt * this.sources.length * 5;
    while (this.acc > 1) {
      this.acc -= 1;
      const src = this.sources[(Math.random() * this.sources.length) | 0];
      tmpP.set(src.x + (Math.random() - 0.5) * 0.12, src.y + 0.15, src.z + (Math.random() - 0.5) * 0.12);
      tmpV.set((Math.random() - 0.5) * 0.25, 0.5 + Math.random() * 0.6, (Math.random() - 0.5) * 0.25);
      tmpC.setRGB(2.2, 0.7 + Math.random() * 0.4, 0.15);
      this.ps.emit(tmpP, tmpV, tmpC, 0.025 + Math.random() * 0.025, 0.8 + Math.random() * 1.2, 0.6, 0.15);
    }
  }
}

// Poussière en suspension (animée dans le shader)
export function createDust(count, min, max) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3);
  const seed = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = min.x + Math.random() * (max.x - min.x);
    pos[i * 3 + 1] = min.y + Math.random() * (max.y - min.y);
    pos[i * 3 + 2] = min.z + Math.random() * (max.z - min.z);
    seed[i] = Math.random() * 100;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uScale: pointScale },
    vertexShader: /* glsl */`
      uniform float uTime; uniform float uScale;
      attribute float aSeed;
      varying float vA;
      void main() {
        vec3 p = position;
        p.x += sin(uTime * 0.13 + aSeed) * 0.5;
        p.y += sin(uTime * 0.09 + aSeed * 1.7) * 0.35;
        p.z += cos(uTime * 0.11 + aSeed * 0.6) * 0.5;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vA = (0.35 + 0.65 * (sin(uTime * 0.7 + aSeed * 3.0) * 0.5 + 0.5)) * smoothstep(14.0, 3.0, -mv.z);
        gl_PointSize = 0.022 * uScale / max(-mv.z, 0.2);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      varying float vA;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.0, d) * vA * 0.35;
        gl_FragColor = vec4(vec3(1.0, 0.86, 0.68) * a, a);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  return pts;
}

// Onde de choc (sprite annulaire qui s'agrandit)
let ringTex = null;
export class Shockwaves {
  constructor(scene) {
    ringTex = ringTex || createRingTexture();
    this.items = [];
    this.scene = scene;
  }
  spawn(pos, color = 0xff3a6a, size = 5, duration = 0.8) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({
      map: ringTex, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    s.position.copy(pos);
    s.scale.setScalar(0.1);
    s.renderOrder = 6;
    this.scene.add(s);
    this.items.push({ s, t: 0, size, duration });
  }
  update(dt) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.t += dt;
      const k = it.t / it.duration;
      if (k >= 1) {
        this.scene.remove(it.s);
        it.s.material.dispose();
        this.items.splice(i, 1);
        continue;
      }
      const e = 1 - Math.pow(1 - k, 3);
      it.s.scale.setScalar(0.1 + e * it.size);
      it.s.material.opacity = (1 - k) * (1 - k) * 1.4;
    }
  }
}

// Colonne de lumière magique au moment de la collecte
export class LightBeams {
  constructor(scene) {
    this.scene = scene;
    this.items = [];
    this.geo = new THREE.CylinderGeometry(0.28, 0.28, 6, 16, 1, true);
    this.geo.translate(0, 3, 0);
  }
  spawn(pos) {
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uOpacity: { value: 0 } },
      vertexShader: /* glsl */`
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */`
        uniform float uTime; uniform float uOpacity;
        varying vec2 vUv;
        void main() {
          float fade = smoothstep(0.0, 0.15, vUv.y) * (1.0 - smoothstep(0.35, 1.0, vUv.y));
          float stripes = 0.6 + 0.4 * sin(vUv.x * 62.83 * 2.0 + uTime * 6.0 - vUv.y * 10.0);
          vec3 col = vec3(1.6, 0.35, 0.6) * fade * stripes * uOpacity;
          gl_FragColor = vec4(col, 1.0);
        }`,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const m = new THREE.Mesh(this.geo, mat);
    m.position.set(pos.x, 0, pos.z);
    m.renderOrder = 4;
    this.scene.add(m);
    this.items.push({ m, t: 0 });
  }
  update(dt) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.t += dt;
      const k = it.t / 1.6;
      if (k >= 1) {
        this.scene.remove(it.m);
        it.m.material.dispose();
        this.items.splice(i, 1);
        continue;
      }
      const grow = Math.min(1, k * 6);
      it.m.scale.set(0.3 + grow * 0.9 - k * 0.6, 0.4 + grow * 0.6, 0.3 + grow * 0.9 - k * 0.6);
      it.m.material.uniforms.uOpacity.value = grow * (1 - k) * (1 - k) * 0.8;
      it.m.material.uniforms.uTime.value += dt;
    }
  }
}
