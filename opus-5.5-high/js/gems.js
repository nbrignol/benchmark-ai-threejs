// Gemmes magiques : géométrie facettée + shaders (cœur animé, fresnel, scintillement),
// halo, étincelles en orbite, cercle runique au sol, animation de collecte.
import * as THREE from 'three';
import { getShared } from './assets.js';

export const pointScale = { value: 400 }; // mis à jour au resize (hauteur écran en px / 2)

const NOISE_GLSL = /* glsl */`
  float hash13(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  float vnoise(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash13(i + vec3(0,0,0)), hash13(i + vec3(1,0,0)), f.x),
                   mix(hash13(i + vec3(0,1,0)), hash13(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(hash13(i + vec3(0,0,1)), hash13(i + vec3(1,0,1)), f.x),
                   mix(hash13(i + vec3(0,1,1)), hash13(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  float fbm(vec3 p) {
    float s = 0.0, a = 0.5;
    for (int i = 0; i < 4; i++) { s += a * vnoise(p); p *= 2.03; a *= 0.5; }
    return s;
  }
`;

// Géométrie de gemme taille "brillant" low poly, facettes plates
let gemGeo = null;
function getGemGeometry() {
  if (gemGeo) return gemGeo;
  const pts = [[0.0001, -0.5], [0.33, -0.02], [0.35, 0.04], [0.22, 0.2], [0.0001, 0.2]]
    .map(([x, y]) => new THREE.Vector2(x, y));
  const g = new THREE.LatheGeometry(pts, 8).toNonIndexed();
  g.computeVertexNormals();
  gemGeo = g;
  return g;
}

function createGemMaterial(transparent = false) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uGlow: { value: 1 },
      uFlash: { value: 0 },
      uOpacity: { value: 1 },
      uSeed: { value: Math.random() * 10 },
    },
    vertexShader: /* glsl */`
      varying vec3 vNw; varying vec3 vWorld; varying vec3 vLocal;
      void main() {
        vLocal = position;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        vNw = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */`
      uniform float uTime; uniform float uGlow; uniform float uFlash; uniform float uOpacity; uniform float uSeed;
      varying vec3 vNw; varying vec3 vWorld; varying vec3 vLocal;
      ${NOISE_GLSL}
      void main() {
        vec3 n = normalize(vNw);
        vec3 v = normalize(cameraPosition - vWorld);
        float ndv = clamp(abs(dot(n, v)), 0.0, 1.0);
        float fres = pow(1.0 - ndv, 2.5);

        // "réfraction" : un nuage magique tourbillonne à l'intérieur
        vec3 r = refract(-v, n, 0.62);
        vec3 q = r * 1.6 + vLocal * 2.8 + uSeed;
        float swirl = fbm(q + vec3(0.0, -uTime * 0.55, uTime * 0.25));
        float veins = 1.0 - abs(fbm(q * 1.8 + vec3(uTime * 0.35, 0.0, -uTime * 0.2)) * 2.0 - 1.0);
        veins = pow(veins, 8.0);

        vec3 deep = vec3(0.16, 0.0, 0.025);
        vec3 ruby = vec3(0.95, 0.02, 0.1);
        vec3 pink = vec3(1.0, 0.22, 0.38);
        vec3 col = mix(deep, ruby, smoothstep(0.28, 0.72, swirl));
        col += pink * veins * 1.1;

        // éclat des facettes
        vec3 refl = reflect(-v, n);
        float spec = pow(max(dot(refl, normalize(vec3(0.4, 1.0, 0.35))), 0.0), 22.0)
                   + pow(max(dot(refl, normalize(vec3(-0.7, 0.45, -0.4))), 0.0), 38.0) * 0.8;
        float facetId = hash13(floor(n * 6.0 + 0.5) + uSeed);
        float twinkle = pow(0.5 + 0.5 * sin(uTime * 2.6 + facetId * 40.0), 14.0);
        col += vec3(1.0, 0.75, 0.8) * (spec * 1.1 + twinkle * 0.7);
        col += vec3(1.0, 0.1, 0.25) * fres * 1.3;

        // anneaux de runes qui montent le long de la gemme
        float band = smoothstep(0.93, 1.0, sin(vLocal.y * 28.0 - uTime * 3.2));
        col += vec3(1.0, 0.3, 0.45) * band * 0.4;

        float pulse = 0.88 + 0.12 * sin(uTime * 2.3 + uSeed);
        col *= uGlow * pulse * 0.8;
        col += vec3(1.0, 0.85, 0.9) * uFlash;
        gl_FragColor = vec4(col, uOpacity);
      }`,
    transparent,
  });
}

// Étincelles en orbite (tout calculé dans le vertex shader)
function createSparkles(count = 28, radius = 0.55) {
  const geo = new THREE.BufferGeometry();
  const seeds = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    seeds[i * 4] = Math.random() * Math.PI * 2;
    seeds[i * 4 + 1] = radius * (0.55 + Math.random() * 0.6);
    seeds[i * 4 + 2] = Math.random() * 1.6;
    seeds[i * 4 + 3] = (0.5 + Math.random()) * (Math.random() < 0.5 ? -1 : 1);
  }
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uSize: { value: 0.07 }, uScale: pointScale, uOpacity: { value: 1 } },
    vertexShader: /* glsl */`
      uniform float uTime; uniform float uSize; uniform float uScale;
      attribute vec4 aSeed;
      varying float vAlpha;
      void main() {
        float a = aSeed.x + uTime * aSeed.w;
        float h = mod(aSeed.z + uTime * 0.28 * abs(aSeed.w), 1.6) - 0.8;
        float rad = aSeed.y * (1.0 - abs(h) * 0.35);
        vec3 p = vec3(cos(a) * rad, h, sin(a) * rad);
        vAlpha = (1.0 - abs(h) / 0.8) * (0.45 + 0.55 * sin(uTime * 7.0 + aSeed.x * 13.0));
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = uSize * uScale / -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform float uOpacity;
      varying float vAlpha;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float d = length(c);
        float core = smoothstep(0.5, 0.0, d);
        float star = max(0.0, 1.0 - abs(c.x) * 12.0) * smoothstep(0.5, 0.0, abs(c.y))
                   + max(0.0, 1.0 - abs(c.y) * 12.0) * smoothstep(0.5, 0.0, abs(c.x));
        float a = (core * core + star * 0.6) * max(vAlpha, 0.0) * uOpacity;
        gl_FragColor = vec4(vec3(1.0, 0.55, 0.7) * 2.2 * a, a);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  return new THREE.Points(geo, mat);
}

// Cercle runique au sol
export function createRuneCircle() {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uOpacity: { value: 1 } },
    vertexShader: /* glsl */`
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`
      uniform float uTime; uniform float uOpacity;
      varying vec2 vUv;
      float h11(float x) { return fract(sin(x * 12.9898) * 43758.5453); }
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        float a = atan(p.y, p.x);
        float ring1 = smoothstep(0.022, 0.0, abs(r - 0.86));
        float ring2 = smoothstep(0.014, 0.0, abs(r - 0.66));
        float ring3 = smoothstep(0.01, 0.0, abs(r - 0.3));
        // runes : segments pseudo-aléatoires qui tournent entre les deux anneaux
        float rot = a / 6.28318 + uTime * 0.03;
        float idx = floor(rot * 28.0);
        float f = fract(rot * 28.0);
        float hh = h11(idx);
        float band = step(0.7, r) * step(r, 0.82);
        float rr = (r - 0.7) / 0.12;
        float glyph = band * step(0.2, f) * step(f, 0.8) * (step(hh, 0.5) * step(abs(rr - 0.5), 0.35) * step(abs(f - 0.5), 0.08)
                    + step(0.5, hh) * step(abs(rr - (0.2 + hh * 0.5)), 0.08)
                    + step(0.75, hh) * step(abs(f - rr), 0.1));
        // étoile à 6 branches au centre (tourne en sens inverse)
        float a2 = a - uTime * 0.25;
        float star = smoothstep(0.02, 0.0, abs(r * cos(mod(a2, 1.0472) - 0.5236) - 0.26)) * step(r, 0.66);
        float glow = exp(-r * 3.5) * 0.45;
        float v = ring1 + ring2 * 0.8 + ring3 * 0.5 + glyph * 0.9 + star * 0.6 + glow;
        float pulse = 0.65 + 0.35 * sin(uTime * 1.8);
        vec3 col = vec3(1.0, 0.12, 0.28) * v * pulse * 1.6;
        gl_FragColor = vec4(col * uOpacity * smoothstep(1.0, 0.9, r), 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 2.1), mat);
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.03;
  m.renderOrder = 2;
  return m;
}

const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
const _tmp = new THREE.Vector3();
const easeInBack = (t) => t * t * (2.7 * t - 1.7);

export class Gem {
  constructor({ light = true, ring = true, sparkles = true, transparent = false, hover = 1.3 } = {}) {
    this.root = new THREE.Group();
    this.float = new THREE.Group();
    this.float.position.y = hover;
    this.hover = hover;
    this.root.add(this.float);

    this.spin = new THREE.Group();
    this.float.add(this.spin);
    this.material = createGemMaterial(transparent);
    this.mesh = new THREE.Mesh(getGemGeometry(), this.material);
    this.mesh.scale.setScalar(0.62);
    this.spin.add(this.mesh);

    this.halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: getShared().glowTex, color: 0xff2550, transparent: true, opacity: 0.5,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    this.halo.scale.setScalar(1.9);
    this.float.add(this.halo);

    this.sparkles = sparkles ? createSparkles() : null;
    if (this.sparkles) this.float.add(this.sparkles);

    this.ring = ring ? createRuneCircle() : null;
    if (this.ring) this.root.add(this.ring);

    this.light = null;
    if (light) {
      this.light = new THREE.PointLight(0xff2a55, 3, 6, 2);
      this.light.position.y = hover;
      this.root.add(this.light);
    }

    this.phase = Math.random() * Math.PI * 2;
    this.state = 'idle';
    this.t = 0;
    this.onBurst = null;
  }

  // Lance l'animation de collecte : la gemme vient flotter devant le joueur (anchorFn donne
  // ce point en coordonnées monde), tourne de plus en plus vite, implose puis explose.
  collect(onBurst, anchorFn = null) {
    if (this.state !== 'idle') return;
    this.state = 'collecting';
    this.t = 0;
    this.burstDone = false;
    this.onBurst = onBurst;
    this.anchorFn = anchorFn;
    this.startPos = this.float.position.clone();
  }

  // position locale (repère de root) visée pendant la collecte
  collectTarget(target) {
    if (this.anchorFn) return target.copy(this.anchorFn()).sub(this.root.position);
    return target.copy(this.startPos).setY(this.startPos.y + 0.55);
  }

  reset() {
    this.state = 'idle';
    this.t = 0;
    this.root.visible = true;
    this.float.visible = true;
    this.float.scale.setScalar(1);
    this.float.position.set(0, this.hover, 0);
    this.halo.scale.setScalar(this.haloSize || 1.9);
    this.material.uniforms.uGlow.value = 1;
    this.material.uniforms.uFlash.value = 0;
    if (this.ring) this.ring.material.uniforms.uOpacity.value = 1;
    if (this.ring) this.ring.scale.setScalar(1);
    if (this.light) this.light.intensity = 3;
  }

  worldPosition(target = new THREE.Vector3()) {
    return this.mesh.getWorldPosition(target);
  }

  update(time, dt) {
    const u = this.material.uniforms;
    u.uTime.value = time;
    if (this.sparkles) this.sparkles.material.uniforms.uTime.value = time;
    if (this.ring) this.ring.material.uniforms.uTime.value = time;

    if (this.state === 'idle') {
      this.float.position.y = this.hover + Math.sin(time * 1.6 + this.phase) * 0.11;
      this.spin.rotation.y += dt * 0.9;
      this.spin.rotation.z = Math.sin(time * 0.8 + this.phase) * 0.14;
      this.halo.material.opacity = 0.32 + Math.sin(time * 2.3 + this.phase) * 0.08;
      if (this.light) this.light.intensity = 3 + Math.sin(time * 2.3 + this.phase) * 0.6;
      return;
    }

    if (this.state === 'collecting') {
      this.t += dt;
      const t = this.t;
      const RISE = 0.8, IMPLODE = 0.22;
      if (t < RISE) {
        const k = t / RISE;
        const e = easeOutCubic(k);
        this.float.position.lerpVectors(this.startPos, this.collectTarget(_tmp), e);
        this.spin.rotation.y += dt * (1 + k * k * 26);
        this.float.scale.setScalar(1 + e * 0.25);
        u.uGlow.value = 1 + k * 2.2;
        u.uFlash.value = k * k * 0.6;
        this.halo.scale.setScalar(1.9 + e * 1.0);
        this.halo.material.opacity = 0.5 + e * 0.4;
        if (this.light) this.light.intensity = 3 + e * 14;
      } else if (t < RISE + IMPLODE) {
        const k = (t - RISE) / IMPLODE;
        this.float.position.copy(this.collectTarget(_tmp));
        this.spin.rotation.y += dt * 28;
        this.float.scale.setScalar(Math.max(0.02, 1.25 * (1 - easeInBack(k))));
        u.uFlash.value = 0.6 + k * 1.5;
      } else {
        if (!this.burstDone) {
          this.burstDone = true;
          this.float.visible = false;
          const p = new THREE.Vector3();
          this.float.getWorldPosition(p);
          if (this.onBurst) this.onBurst(p);
          if (this.light) this.light.intensity = 40;
        }
        const k = (t - RISE - IMPLODE) / 1.0;
        if (this.light) this.light.intensity = Math.max(0, 40 * (1 - k) * (1 - k));
        if (this.ring) {
          this.ring.material.uniforms.uOpacity.value = Math.max(0, 1 - k) * (1 + Math.sin(k * 30) * 0.3);
          this.ring.scale.setScalar(1 + easeOutCubic(Math.min(1, k)) * 0.6);
        }
        if (k >= 1) {
          this.state = 'done';
          this.root.visible = false;
        }
      }
    }
  }
}

// Gemme "trophée" pour l'écran de victoire (dans l'espace caméra)
export function createTrophyGem() {
  const gem = new Gem({ light: false, ring: false, sparkles: true, transparent: true, hover: 0 });
  gem.haloSize = 1.6;
  gem.halo.scale.setScalar(1.6);
  return gem;
}
