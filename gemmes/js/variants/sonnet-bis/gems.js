// [gemmes] extrait tel quel de sonnet-5.5-medium-bis/main.js : glowTexture (l.31-41), classe Sparks (l.119-163), gemme magique (l.164-246).
import * as THREE from 'three';

function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.25, 'rgba(255,255,255,.5)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export const GLOW = glowTexture();

/* ---------- sparks / embers (additive points) ---------- */
export class Sparks {
  constructor(max, size) {
    this.max = max; this.i = 0;
    this.pos = new Float32Array(max * 3).fill(-999);
    this.vel = new Float32Array(max * 3);
    this.base = new Float32Array(max * 3);
    this.col = new Float32Array(max * 3);
    this.life = new Float32Array(max);
    this.ttl = new Float32Array(max).fill(1);
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    const mat = new THREE.PointsMaterial({ size, map: GLOW, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, fog: false });
    this.points = new THREE.Points(this.geo, mat);
    this.points.frustumCulled = false;
  }
  emit(p, n, color, speed, up = 0, gravity = 1) {
    const c = new THREE.Color(color);
    for (let k = 0; k < n; k++) {
      const i = this.i++ % this.max, j = i * 3;
      this.pos[j] = p.x; this.pos[j + 1] = p.y; this.pos[j + 2] = p.z;
      const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u), sp = speed * (0.35 + Math.random() * 0.65);
      this.vel[j] = Math.cos(a) * r * sp; this.vel[j + 1] = u * sp + up; this.vel[j + 2] = Math.sin(a) * r * sp;
      this.base[j] = c.r; this.base[j + 1] = c.g; this.base[j + 2] = c.b;
      this.ttl[i] = 0.7 + Math.random() * 0.9; this.life[i] = this.ttl[i];
      this.gravity = gravity;
    }
  }
  update(dt) {
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) continue;
      const j = i * 3;
      this.life[i] -= dt;
      if (this.life[i] <= 0) { this.pos[j + 1] = -999; continue; }
      this.pos[j] += this.vel[j] * dt; this.pos[j + 1] += this.vel[j + 1] * dt; this.pos[j + 2] += this.vel[j + 2] * dt;
      const d = Math.pow(0.04, dt); this.vel[j] *= d; this.vel[j + 2] *= d; this.vel[j + 1] = this.vel[j + 1] * d - (this.gravity ?? 1) * 1.2 * dt;
      const f = Math.min(1, (this.life[i] / this.ttl[i]) * 1.6);
      this.col[j] = this.base[j] * f; this.col[j + 1] = this.base[j + 1] * f; this.col[j + 2] = this.base[j + 2] * f;
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
  }
}

/* ---------- magic gem ---------- */
const gemVert = /* glsl */`
varying vec3 vView;
varying vec3 vObj;
void main(){
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vView = mv.xyz;
  vObj = position;
  gl_Position = projectionMatrix * mv;
}`;
const gemFrag = /* glsl */`
uniform float uTime;
uniform float uBoost;
varying vec3 vView;
varying vec3 vObj;
float hash(vec3 p){ p = fract(p * 0.3183099 + .1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x){
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
void main(){
  vec3 n = normalize(cross(dFdx(vView), dFdy(vView)));
  vec3 v = normalize(-vView);
  if (dot(n, v) < 0.0) n = -n;
  vec3 l = normalize(vec3(0.4, 0.8, 0.6));
  float fres = pow(1.0 - max(dot(n, v), 0.0), 2.2);
  float facet = 0.5 + 0.5 * dot(n, l);
  // swirling inner magic
  float sw = noise(vObj * 5.0 + vec3(0.0, uTime * 0.9, uTime * 0.4));
  sw += 0.5 * noise(vObj * 11.0 - vec3(uTime * 0.7, 0.0, 0.0));
  float bands = smoothstep(0.55, 1.1, sw);
  vec3 deep = vec3(0.35, 0.0, 0.06);
  vec3 mid  = vec3(0.95, 0.06, 0.16);
  vec3 hot  = vec3(1.0, 0.28, 0.36);
  vec3 col = mix(deep, mid, facet);
  col += bands * vec3(1.0, 0.2, 0.25) * 0.5;
  float pulse = 0.85 + 0.15 * sin(uTime * 3.0 + vObj.y * 6.0);
  col += fres * hot * 0.75 * pulse;
  vec3 h = normalize(l + v);
  col += pow(max(dot(n, h), 0.0), 40.0) * vec3(1.0, 0.9, 0.9) * 0.9;
  float sp = step(0.93, noise(vObj * 22.0 + floor(uTime * 3.0)));
  col += sp * vec3(1.0, 0.8, 0.85) * 1.2;
  col *= 1.0 + uBoost * 1.5;
  col += uBoost * vec3(1.0, 0.5, 0.5);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const gemGeo = new THREE.LatheGeometry([
  new THREE.Vector2(0.001, -0.5), new THREE.Vector2(0.3, 0.0), new THREE.Vector2(0.3, 0.07),
  new THREE.Vector2(0.18, 0.25), new THREE.Vector2(0.001, 0.25),
], 6);

export function makeGem({ light = true } = {}) {
  const g = new THREE.Group();
  const mat = new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uBoost: { value: 0 } }, vertexShader: gemVert, fragmentShader: gemFrag });
  const mesh = new THREE.Mesh(gemGeo, mat);
  mesh.scale.set(1.15, 1.35, 1.15);
  g.add(mesh);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: 0xff1c3c, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }));
  halo.scale.setScalar(2.4); g.add(halo);
  const N = 14;
  const orbitGeo = new THREE.BufferGeometry();
  orbitGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
  const orbit = new THREE.Points(orbitGeo, new THREE.PointsMaterial({ size: 0.1, map: GLOW, color: 0xff6070, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  orbit.frustumCulled = false; g.add(orbit);
  let L = null;
  if (light) { L = new THREE.PointLight(0xff2a3a, 9, 8, 2); g.add(L); }
  g.userData = { mat, mesh, halo, orbit, N, light: L, phase: Math.random() * 6.28, baseLight: 9 };
  return g;
}
export function updateGem(g, t) {
  const u = g.userData;
  u.mat.uniforms.uTime.value = t + u.phase;
  u.mesh.rotation.y = t * 0.9 + u.phase;
  u.halo.material.opacity = 0.75 + 0.25 * Math.sin(t * 3 + u.phase);
  const pos = u.orbit.geometry.attributes.position;
  for (let i = 0; i < u.N; i++) {
    const a = t * (0.9 + (i % 3) * 0.35) + i * 2.1, r = 0.5 + 0.1 * Math.sin(t * 2 + i);
    pos.setXYZ(i, Math.cos(a) * r, Math.sin(t * 1.7 + i * 1.3) * 0.45, Math.sin(a) * r);
  }
  pos.needsUpdate = true;
  if (u.light) u.light.intensity += (u.baseLight * (0.85 + 0.15 * Math.sin(t * 3 + u.phase)) - u.light.intensity) * 0.15;
}
