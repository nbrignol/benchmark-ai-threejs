// Shaders and particle effects: flames, magic gem, rune circle, sparks, dust.
import * as THREE from 'three';

/** Shared point-size scale (pixels per metre at 1 m), set from main on resize. */
export const POINT_SCALE = { value: 300 };

const NOISE = /* glsl */`
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++){ v += a * noise(p); p *= 2.03; a *= 0.5; } return v; }
`;

const UV_VERT = /* glsl */`
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;

/* ------------------------------------------------------------------ flames */

const flameGeo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);

export function createFlame({ width = 0.42, height = 0.75, intensity = 2.2, colA = '#ff4a0a', colB = '#ffc24a' } = {}) {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSeed: { value: Math.random() * 10 },
      uIntensity: { value: intensity },
      uColA: { value: new THREE.Color(colA) },
      uColB: { value: new THREE.Color(colB) },
    },
    vertexShader: UV_VERT,
    fragmentShader: NOISE + /* glsl */`
      uniform float uTime, uSeed, uIntensity;
      uniform vec3 uColA, uColB;
      varying vec2 vUv;
      void main(){
        float t = uTime + uSeed * 10.0;
        float y = vUv.y;
        float n = fbm(vec2(vUv.x * 3.0 + uSeed, y * 3.2 - t * 2.8));
        float x = vUv.x - 0.5 + (n - 0.5) * 0.38 * y;
        float w = 0.30 * pow(max(1.0 - y, 0.0), 0.8) * smoothstep(-0.05, 0.2, y);
        float body = smoothstep(w, w * 0.15, abs(x));
        body *= smoothstep(0.98, 0.3, y + (n - 0.5) * 0.55);
        float core = smoothstep(w * 0.6, 0.0, abs(x)) * smoothstep(0.55, 0.1, y);
        vec3 col = mix(uColA, uColB, smoothstep(0.05, 0.9, body));
        col = mix(col, vec3(1.0, 0.96, 0.82), core * 0.85);
        gl_FragColor = vec4(col * uIntensity * body, body);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    fog: false,
  });
  const mesh = new THREE.Mesh(flameGeo, mat);
  mesh.scale.set(width, height, 1);
  mesh.renderOrder = 5;
  return mesh;
}

/** Turn every flame toward the camera around Y and advance its time. */
const _w = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
export function updateFlames(flames, camera, t) {
  for (const f of flames) {
    f.getWorldPosition(_w);
    let yaw = Math.atan2(camera.position.x - _w.x, camera.position.z - _w.z);
    if (f.parent) {
      f.parent.getWorldQuaternion(_q);
      yaw -= _e.setFromQuaternion(_q, 'YXZ').y;
    }
    f.rotation.y = yaw;
    f.material.uniforms.uTime.value = t;
  }
}

/* ------------------------------------------------------------------ gem */

export function createGemGeometry() {
  const pts = [
    new THREE.Vector2(0.0, -0.46),
    new THREE.Vector2(0.17, -0.2),
    new THREE.Vector2(0.31, 0.04),
    new THREE.Vector2(0.24, 0.17),
    new THREE.Vector2(0.0, 0.2),
  ];
  const g = new THREE.LatheGeometry(pts, 8);
  return g.toNonIndexed();
}

export function createGemMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uGlow: { value: 1 },
      uFlash: { value: 0 },
    },
    vertexShader: /* glsl */`
      varying vec3 vView;
      varying vec3 vLocal;
      void main(){
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vView = mv.xyz;
        vLocal = position;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform float uTime, uGlow, uFlash;
      varying vec3 vView;
      varying vec3 vLocal;
      float h31(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
      void main(){
        vec3 n = normalize(cross(dFdx(vView), dFdy(vView)));
        vec3 v = normalize(-vView);
        if (dot(n, v) < 0.0) n = -n;
        float ndv = clamp(dot(n, v), 0.0, 1.0);
        float fres = pow(1.0 - ndv, 2.2);

        // facet identity -> each face gets its own depth & sparkle phase
        float facet = h31(floor(n * 5.0 + 0.5));
        float inner = 0.5 + 0.5 * sin(uTime * 2.2 + vLocal.y * 9.0 + facet * 6.2831);
        float sparkle = pow(max(0.0, sin(uTime * 2.6 + facet * 40.0)), 18.0);

        vec3 deep = vec3(0.18, 0.0, 0.015);
        vec3 mid  = vec3(0.8, 0.01, 0.05);
        vec3 hot  = vec3(1.0, 0.18, 0.2);
        vec3 col = mix(deep, mid, 0.25 + 0.55 * facet + 0.25 * inner);

        // swirling magic inside
        float swirl = sin(vLocal.y * 14.0 - uTime * 3.0 + atan(vLocal.z, vLocal.x) * 3.0);
        col += vec3(1.0, 0.1, 0.18) * smoothstep(0.6, 1.0, swirl) * 0.3;

        vec3 l = normalize(vec3(0.4, 0.9, 0.5));
        float spec = pow(max(dot(reflect(-l, n), v), 0.0), 28.0);
        col += hot * fres * 0.9;
        col += vec3(1.0, 0.6, 0.6) * (spec * 0.9 + sparkle * 1.6);
        col *= uGlow;
        col = mix(col, vec3(1.0, 0.9, 0.9) * 4.0, uFlash);
        gl_FragColor = vec4(col, 1.0);
      }`,
    fog: false,
  });
}

/* ------------------------------------------------------------------ glow sprite */

let glowTex;
export function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.2, 'rgba(255,255,255,0.55)');
  grd.addColorStop(0.5, 'rgba(255,255,255,0.15)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  glowTex = new THREE.CanvasTexture(c);
  glowTex.colorSpace = THREE.SRGBColorSpace;
  return glowTex;
}

export function createGlow(color, size, opacity = 0.6) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture(), color, transparent: true, opacity,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  }));
  s.scale.setScalar(size);
  return s;
}

/* ------------------------------------------------------------------ rune circle */

export function createRuneCircle(size, color = '#ff2a40') {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(color) }, uIntensity: { value: 1 } },
    vertexShader: UV_VERT,
    fragmentShader: /* glsl */`
      uniform float uTime, uIntensity;
      uniform vec3 uColor;
      varying vec2 vUv;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float line(float d, float w){ return smoothstep(w, 0.0, abs(d)); }
      void main(){
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        float ang = atan(p.y, p.x);
        float v = 0.0;
        v += line(r - 0.93, 0.018);
        v += line(r - 0.72, 0.012);
        // rune band
        float a01 = ang / 6.28318 + 0.5 + uTime * 0.015;
        float seg = floor(a01 * 26.0);
        float f = fract(a01 * 26.0);
        float h = hash(vec2(seg, 3.0));
        float band = step(0.765, r) * step(r, 0.885);
        float glyph = line(f - 0.5 - (h - 0.5) * 0.4, 0.05) * step(0.3, h);
        glyph += line(r - 0.825 - (h - 0.5) * 0.09, 0.01) * step(0.2, f) * step(f, 0.8);
        glyph += line(r - 0.79, 0.008) * step(0.6, h) * step(0.45, f);
        v += glyph * band;
        // hexagram
        float a1 = mod(ang + uTime * 0.08, 2.0944) - 1.0472;
        float a2 = mod(ang + 1.0472 - uTime * 0.08, 2.0944) - 1.0472;
        float star = line(r * cos(a1) - 0.36, 0.012) + line(r * cos(a2) - 0.36, 0.012);
        v += star * step(r, 0.72);
        v += line(r - 0.2, 0.01);
        float glow = exp(-abs(r - 0.93) * 12.0) * 0.35 + exp(-r * 4.0) * 0.25;
        float pulse = 0.75 + 0.25 * sin(uTime * 1.7);
        float fade = smoothstep(1.0, 0.94, r);
        vec3 col = uColor * (v + glow) * pulse * uIntensity * fade;
        gl_FragColor = vec4(col, 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
  m.rotation.x = -Math.PI / 2;
  return m;
}

/* ------------------------------------------------------------------ particles */

const POINT_VERT = /* glsl */`
  attribute float aSize;
  attribute float aAlpha;
  attribute vec3 aColor;
  uniform float uScale;
  varying vec3 vColor;
  varying float vAlpha;
  void main(){
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * uScale / max(-mv.z, 0.1);
    vColor = aColor; vAlpha = aAlpha;
    gl_Position = projectionMatrix * mv;
  }`;
const POINT_FRAG = /* glsl */`
  varying vec3 vColor;
  varying float vAlpha;
  void main(){
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.0, d);
    a = a * a;
    gl_FragColor = vec4(vColor * a * vAlpha, a * vAlpha);
  }`;

export class Particles {
  constructor(max = 800) {
    this.max = max;
    this.pos = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.col = new Float32Array(max * 3);
    this.size = new Float32Array(max);
    this.alpha = new Float32Array(max);
    this.life = new Float32Array(max);
    this.maxLife = new Float32Array(max);
    this.drag = new Float32Array(max);
    this.grav = new Float32Array(max);
    this.baseSize = new Float32Array(max);
    this.cursor = 0;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    this.material = new THREE.ShaderMaterial({
      uniforms: { uScale: POINT_SCALE },
      vertexShader: POINT_VERT, fragmentShader: POINT_FRAG,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(g, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 10;
  }
  emit(p, v, color, { life = 1, size = 0.1, drag = 1.5, grav = 0 } = {}) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.max;
    this.pos.set([p.x, p.y, p.z], i * 3);
    this.vel.set([v.x, v.y, v.z], i * 3);
    this.col.set([color.r, color.g, color.b], i * 3);
    this.life[i] = life; this.maxLife[i] = life;
    this.baseSize[i] = size; this.drag[i] = drag; this.grav[i] = grav;
  }
  update(dt) {
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) { this.alpha[i] = 0; continue; }
      this.life[i] -= dt;
      const k = Math.max(0, 1 - this.drag[i] * dt);
      const j = i * 3;
      this.vel[j] *= k; this.vel[j + 1] = this.vel[j + 1] * k + this.grav[i] * dt; this.vel[j + 2] *= k;
      this.pos[j] += this.vel[j] * dt; this.pos[j + 1] += this.vel[j + 1] * dt; this.pos[j + 2] += this.vel[j + 2] * dt;
      const f = Math.max(0, this.life[i] / this.maxLife[i]);
      this.alpha[i] = Math.min(1, f * 2.5) * (0.8 + 0.2 * Math.sin(this.life[i] * 40 + i));
      this.size[i] = this.baseSize[i] * (0.4 + 0.6 * f);
    }
    const a = this.points.geometry.attributes;
    a.position.needsUpdate = a.aColor.needsUpdate = a.aSize.needsUpdate = a.aAlpha.needsUpdate = true;
  }
}

/* ------------------------------------------------------------------ dust */

export function createDust(count, min, max, color = '#ffd9a8') {
  const pos = new Float32Array(count * 3);
  const seed = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = THREE.MathUtils.lerp(min.x, max.x, Math.random());
    pos[i * 3 + 1] = THREE.MathUtils.lerp(min.y, max.y, Math.random());
    pos[i * 3 + 2] = THREE.MathUtils.lerp(min.z, max.z, Math.random());
    seed[i] = Math.random();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uScale: POINT_SCALE, uColor: { value: new THREE.Color(color) }, uHeight: { value: max.y - min.y }, uMinY: { value: min.y } },
    vertexShader: /* glsl */`
      attribute float aSeed;
      uniform float uTime, uScale, uHeight, uMinY;
      varying float vA;
      void main(){
        vec3 p = position;
        float t = uTime * (0.05 + aSeed * 0.08);
        p.x += sin(t * 6.0 + aSeed * 30.0) * 0.4;
        p.z += cos(t * 5.0 + aSeed * 17.0) * 0.4;
        p.y = uMinY + mod(p.y - uMinY + t * 1.5, uHeight);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = (0.5 + aSeed) * 0.035 * uScale / max(-mv.z, 0.1);
        vA = (0.35 + 0.65 * sin(uTime * (0.5 + aSeed) + aSeed * 20.0) * 0.5 + 0.5) * smoothstep(14.0, 2.0, -mv.z);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uColor;
      varying float vA;
      void main(){
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.0, d) * vA * 0.55;
        gl_FragColor = vec4(uColor * a, a);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  return pts;
}
