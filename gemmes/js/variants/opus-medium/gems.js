// Magic red gems: faceted shader, halo, orbiting sparks, collection burst.
import * as THREE from 'three';
import { glowTexture } from './textures.js';

const haloTex = glowTexture('rgba(255,120,130,1)', 'rgba(255,30,60,0.35)');

// Brilliant-cut gem profile, lathed into 8 facets.
const gemGeometry = (() => {
  const pts = [
    new THREE.Vector2(0.0, -0.42),
    new THREE.Vector2(0.27, -0.02),
    new THREE.Vector2(0.3, 0.04),
    new THREE.Vector2(0.18, 0.18),
    new THREE.Vector2(0.0, 0.18),
  ];
  const g = new THREE.LatheGeometry(pts, 8);
  return g.toNonIndexed();
})();

const gemVert = /* glsl */`
  varying vec3 vView;
  varying vec3 vLocal;
  void main() {
    vLocal = position;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vView = mv.xyz;
    gl_Position = projectionMatrix * mv;
  }
`;
const gemFrag = /* glsl */`
  uniform float uTime;
  uniform float uSeed;
  uniform float uGlow;
  varying vec3 vView;
  varying vec3 vLocal;
  float hash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
  void main() {
    // Faceted normal from screen-space derivatives (true low-poly look)
    vec3 n = normalize(cross(dFdx(vView), dFdy(vView)));
    vec3 v = normalize(-vView);
    float ndv = abs(dot(n, v));
    float fres = pow(1.0 - ndv, 2.5);

    vec3 deep = vec3(0.28, 0.0, 0.03);
    vec3 ruby = vec3(1.0, 0.05, 0.16);
    vec3 hot  = vec3(1.0, 0.55, 0.45);

    // Per-facet random value -> each facet has its own shimmer
    float f = hash(floor(n * 5.0 + uSeed));
    float shimmer = 0.5 + 0.5 * sin(uTime * 2.3 + f * 30.0);
    // Inner magic bands running through the stone
    float band = 0.5 + 0.5 * sin(vLocal.y * 22.0 - uTime * 3.0 + sin(vLocal.x * 14.0 + uTime) * 1.5);

    vec3 col = mix(deep, ruby, 0.35 + 0.65 * ndv * (0.6 + 0.4 * shimmer));
    col += ruby * band * 0.35;
    col += hot * fres * 1.6;
    // Sparkles on facets
    float spark = pow(max(0.0, sin(uTime * 4.0 + f * 60.0)), 24.0);
    col += vec3(1.0, 0.85, 0.85) * spark * 2.5;
    // Light from a fake key light (top)
    col += vec3(1.0, 0.6, 0.5) * pow(max(0.0, dot(n, normalize(vec3(0.3, 1.0, 0.5)))), 8.0) * 0.8;

    gl_FragColor = vec4(col * uGlow, 1.0);
  }
`;

const sparkVert = /* glsl */`
  attribute float aSize;
  attribute float aPhase;
  uniform float uTime;
  uniform float uScale;
  varying float vAlpha;
  void main() {
    vec3 p = position;
    float a = uTime * (0.8 + aPhase * 0.6) + aPhase * 6.2831;
    float r = 0.45 + 0.15 * sin(uTime * 1.3 + aPhase * 10.0);
    p = vec3(cos(a) * r, p.y + sin(uTime * 2.0 + aPhase * 7.0) * 0.12, sin(a) * r);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vAlpha = 0.5 + 0.5 * sin(uTime * 5.0 + aPhase * 20.0);
    gl_PointSize = aSize * uScale / -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;
const pointFrag = /* glsl */`
  uniform vec3 uColor;
  varying float vAlpha;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c);
    float a = smoothstep(0.5, 0.0, d);
    a *= a;
    gl_FragColor = vec4(uColor * (1.0 + a * 2.0), a * vAlpha);
  }
`;

export class Gem {
  constructor({ withLight = true, pixelScale = 300 } = {}) {
    this.group = new THREE.Group();
    this.uniforms = { uTime: { value: 0 }, uSeed: { value: Math.random() * 10 }, uGlow: { value: 1.25 } };
    this.mat = new THREE.ShaderMaterial({ vertexShader: gemVert, fragmentShader: gemFrag, uniforms: this.uniforms });
    this.mesh = new THREE.Mesh(gemGeometry, this.mat);
    this.mesh.castShadow = false; // shadow maps are baked once (static lights)
    this.spin = new THREE.Group();
    this.spin.add(this.mesh);
    this.group.add(this.spin);

    this.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, color: '#ff3355', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.8 }));
    this.halo.scale.setScalar(1.6);
    this.group.add(this.halo);

    // orbiting sparks
    const N = 22;
    const pos = new Float32Array(N * 3), size = new Float32Array(N), phase = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      pos[i * 3 + 1] = (Math.random() - 0.5) * 0.7;
      size[i] = 0.05 + Math.random() * 0.1;
      phase[i] = Math.random();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    g.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    this.sparkUniforms = { uTime: { value: 0 }, uScale: { value: pixelScale }, uColor: { value: new THREE.Color(1.0, 0.35, 0.35) } };
    this.sparks = new THREE.Points(g, new THREE.ShaderMaterial({
      vertexShader: sparkVert, fragmentShader: pointFrag, uniforms: this.sparkUniforms,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.group.add(this.sparks);

    if (withLight) {
      this.light = new THREE.PointLight('#ff2a44', 4, 6, 1.6);
      this.group.add(this.light);
    }
    this.baseY = 0;
    this.state = 'idle';
    this.phase = Math.random() * 10;
  }

  setPosition(x, y, z) { this.group.position.set(x, y, z); this.baseY = y; }

  collect(onDone) {
    if (this.state !== 'idle') return;
    this.state = 'collecting';
    this.ct = 0;
    this.onDone = onDone;
  }

  update(t, dt, scene) {
    this.uniforms.uTime.value = t;
    this.sparkUniforms.uTime.value = t;
    const p = this.phase;
    if (this.state === 'idle') {
      this.group.position.y = this.baseY + Math.sin(t * 1.6 + p) * 0.12;
      this.spin.rotation.y = t * 0.9 + p;
      this.spin.rotation.z = Math.sin(t * 0.7 + p) * 0.15;
      const pulse = 1 + Math.sin(t * 2.5 + p) * 0.12;
      this.halo.scale.setScalar(1.5 * pulse);
      if (this.light) this.light.intensity = 4 * pulse;
    } else if (this.state === 'collecting') {
      this.ct += dt;
      const k = this.ct;
      // rise + accelerating spin, swell, then implode into a flash
      this.group.position.y = this.baseY + easeOut(Math.min(k / 0.7, 1)) * 0.7;
      this.spin.rotation.y += dt * (6 + k * 30);
      let s;
      if (k < 0.45) s = 1 + easeOut(k / 0.45) * 0.6;
      else s = Math.max(0, 1.6 * (1 - easeIn((k - 0.45) / 0.35)));
      this.spin.scale.setScalar(s);
      this.sparks.scale.setScalar(1 + k * 2);
      this.uniforms.uGlow.value = 1.25 + k * 4;
      this.halo.scale.setScalar(1.5 + k * 5);
      this.halo.material.opacity = Math.max(0, 0.8 - Math.max(0, k - 0.6) * 2);
      if (this.light) this.light.intensity = 4 + Math.sin(Math.min(k / 1.0, 1) * Math.PI) * 25;
      if (k >= 0.8 && !this.burst) {
        this.burst = new Burst(scene, this.group.position.clone());
        this.spin.visible = false;
        this.sparks.visible = false;
        if (this.onDone) this.onDone(this.group.position.clone());
      }
      if (k > 1.3) {
        this.state = 'done';
        this.group.visible = false;
      }
    }
    if (this.burst && !this.burst.update(dt)) this.burst = null;
  }
}

// ---------- particle burst ----------
export const burstScale = { value: 300 }; // [gemmes] taille des points réglable (galerie vs écran Bravo)
const burstVert = /* glsl */`
  attribute float aSize;
  uniform float uLife;
  uniform float uPS;
  varying float vAlpha;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vAlpha = 1.0 - uLife;
    gl_PointSize = aSize * (1.0 - uLife * 0.6) * uPS / -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;

export class Burst {
  constructor(scene, origin, { count = 140, speed = 3.2, color = new THREE.Color(1, 0.25, 0.3) } = {}) {
    this.scene = scene;
    this.n = count;
    this.pos = new Float32Array(count * 3);
    this.vel = new Float32Array(count * 3);
    const size = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const v = new THREE.Vector3().randomDirection().multiplyScalar(speed * (0.3 + Math.random()));
      v.y += 1.2;
      this.vel.set([v.x, v.y, v.z], i * 3);
      this.pos.set([origin.x, origin.y, origin.z], i * 3);
      size[i] = 0.06 + Math.random() * 0.18;
    }
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    this.uniforms = { uLife: { value: 0 }, uColor: { value: color }, uPS: burstScale };
    this.points = new THREE.Points(this.geo, new THREE.ShaderMaterial({
      vertexShader: burstVert, fragmentShader: pointFrag, uniforms: this.uniforms,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.life = 0;
    this.duration = 1.6;
  }
  update(dt) {
    this.life += dt;
    const k = this.life / this.duration;
    this.uniforms.uLife.value = Math.min(k, 1);
    for (let i = 0; i < this.n; i++) {
      const j = i * 3;
      this.vel[j + 1] -= 3.5 * dt;
      this.vel[j] *= 0.97; this.vel[j + 1] *= 0.97; this.vel[j + 2] *= 0.97;
      this.pos[j] += this.vel[j] * dt;
      this.pos[j + 1] += this.vel[j + 1] * dt;
      this.pos[j + 2] += this.vel[j + 2] * dt;
    }
    this.geo.attributes.position.needsUpdate = true;
    if (k >= 1) {
      this.scene.remove(this.points);
      this.geo.dispose();
      this.points.material.dispose();
      return false;
    }
    return true;
  }
}

const easeOut = (x) => 1 - Math.pow(1 - x, 3);
const easeIn = (x) => x * x * x;
