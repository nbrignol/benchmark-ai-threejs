import * as THREE from 'three';
import { radialTexture, softTexture } from './shim.js'; // [gemmes] textures extraites de assets.js ; level.js (niveau) non repris
const GEM_CELLS = [], cellToWorld = () => new THREE.Vector3();

const RUBY = new THREE.Color(1.0, 0.16, 0.25);
const RUBY_SOFT = new THREE.Color(1.0, 0.35, 0.4);
const GOLD = new THREE.Color(1.0, 0.85, 0.45);

// ---------- particules (un seul Points, additif) ----------

export class Particles {
  constructor(scene, max = 900) {
    this.max = max;
    this.geo = new THREE.BufferGeometry();
    this.positions = new Float32Array(max * 3);
    this.colors = new Float32Array(max * 3);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.colors, 3).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.PointsMaterial({
      size: 0.18,
      map: softTexture(),
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });
    this.points = new THREE.Points(this.geo, mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.items = new Array(max).fill(null);
    this.free = Array.from({ length: max }, (_, i) => max - 1 - i);
  }

  emit(pos, vel, life, color) {
    if (!this.free.length) return;
    const i = this.free.pop();
    this.items[i] = { p: pos.clone(), v: vel.clone(), life, max: life, c: color };
  }

  update(dt) {
    const drag = Math.exp(-dt * 2.2);
    const P = this.positions;
    const C = this.colors;
    for (let i = 0; i < this.max; i++) {
      const it = this.items[i];
      if (!it) continue;
      it.life -= dt;
      if (it.life <= 0) {
        this.items[i] = null;
        this.free.push(i);
        C[i * 3] = C[i * 3 + 1] = C[i * 3 + 2] = 0;
        continue;
      }
      it.v.multiplyScalar(drag);
      it.v.y -= 1.4 * dt;
      it.p.addScaledVector(it.v, dt);
      P[i * 3] = it.p.x;
      P[i * 3 + 1] = it.p.y;
      P[i * 3 + 2] = it.p.z;
      const k = it.life / it.max;
      const k2 = k * k;
      C[i * 3] = it.c.r * k2;
      C[i * 3 + 1] = it.c.g * k2;
      C[i * 3 + 2] = it.c.b * k2;
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
  }
}

// Explosion de particules (rubis + éclats dorés)
export function burst(particles, pos, count = 60) {
  const dir = new THREE.Vector3();
  for (let k = 0; k < count; k++) {
    dir.set(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5).normalize();
    const speed = 1.5 + Math.random() * 3;
    particles.emit(pos, dir.clone().multiplyScalar(speed), 0.9 + Math.random() * 0.7, Math.random() < 0.3 ? GOLD : RUBY);
  }
}

// ---------- gemme : shader custom ----------

const gemVert = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vWorld;
  varying vec3 vLocal;
  void main() {
    vLocal = position;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorld = wp.xyz;
    vNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const gemFrag = /* glsl */ `
  uniform float uTime;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform float uCollect;
  varying vec3 vNormal;
  varying vec3 vWorld;
  varying vec3 vLocal;

  float hash(vec3 p) {
    return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
  }

  void main() {
    vec3 N = normalize(vNormal);
    vec3 V = normalize(cameraPosition - vWorld);
    float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
    float fres = pow(1.0 - ndv, 2.4);
    float facet = 0.5 + 0.5 * dot(N, normalize(vec3(0.35, 0.8, 0.45)));
    float band = 0.5 + 0.5 * sin(vLocal.y * 16.0 - uTime * 3.2 + sin(vLocal.x * 7.0 + uTime) * 1.5);
    float spark = step(0.992, hash(floor(vWorld * 45.0 + vec3(0.0, uTime * 6.0, 0.0))));

    vec3 col = mix(uColorA, uColorB, facet);
    col += fres * vec3(1.0, 0.55, 0.6) * 0.9;
    col += band * 0.12 * uColorB;
    col += spark * vec3(1.0, 0.9, 0.9);
    col *= 0.9 + 0.1 * sin(uTime * 2.0);
    col *= 1.0 + uCollect * 1.5;
    gl_FragColor = vec4(col, 1.0);
  }
`;

let haloTex = null;
function getHaloTex() {
  if (!haloTex) {
    haloTex = radialTexture([
      [0, 'rgba(255,70,90,0.9)'],
      [0.3, 'rgba(255,30,60,0.35)'],
      [1, 'rgba(255,0,0,0)'],
    ]);
  }
  return haloTex;
}

export function createGem(home) {
  const group = new THREE.Group();
  const mat = new THREE.ShaderMaterial({
    vertexShader: gemVert,
    fragmentShader: gemFrag,
    uniforms: {
      uTime: { value: 0 },
      uColorA: { value: new THREE.Color(0.35, 0.0, 0.05) },
      uColorB: { value: new THREE.Color(1.0, 0.18, 0.28) },
      uCollect: { value: 0 },
    },
  });
  const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), mat);
  mesh.scale.set(0.85, 1.35, 0.85);
  group.add(mesh);

  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: getHaloTex(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })
  );
  group.add(halo);

  const light = new THREE.PointLight(0xff2a40, 1.2, 4.5, 2);
  group.add(light);

  group.position.copy(home);
  return {
    group,
    mesh,
    mat,
    halo,
    light,
    home: home.clone(),
    base: home.clone(),
    phase: Math.random() * Math.PI * 2,
    state: 'idle',
    cell: null,
    spark: 0,
    ct: 0,
    burst: false,
    p0: null,
  };
}

// Animation de repos : flottement, rotation, halo pulsant
export function animateGem(g, t, dt) {
  const ph = g.phase;
  g.group.position.y = g.base.y + Math.sin(t * 1.7 + ph) * 0.16;
  g.mesh.rotation.y += dt * 0.9;
  g.mesh.rotation.x = Math.sin(t * 0.8 + ph) * 0.15;
  g.mat.uniforms.uTime.value = t;
  const pulse = 0.5 + 0.5 * Math.sin(t * 2.2 + ph);
  g.halo.material.opacity = 0.35 + 0.25 * pulse;
  g.halo.scale.setScalar(2.0 + 0.4 * pulse);
  g.light.intensity = 1.0 + 0.8 * pulse;
}

// ---------- système de gemmes du niveau ----------

const easeOut = (k) => 1 - Math.pow(1 - k, 3);

export class GemSystem {
  constructor({ scene, camera, particles }) {
    this.camera = camera;
    this.particles = particles;
    this.gems = GEM_CELLS.map(({ i, j }) => {
      const g = createGem(cellToWorld(i, j).setY(1.35));
      g.cell = { i, j };
      scene.add(g.group);
      return g;
    });
    this.total = this.gems.length;
    this.count = 0;
  }

  find(i, j) {
    return this.gems.find((g) => g.state === 'idle' && g.cell.i === i && g.cell.j === j) || null;
  }

  collect(g) {
    if (g.state !== 'idle') return;
    g.state = 'collect';
    g.ct = 0;
    g.burst = false;
    g.p0 = g.group.position.clone();
    this.count++;
  }

  reset() {
    for (const g of this.gems) {
      g.state = 'idle';
      g.group.visible = true;
      g.group.scale.setScalar(1);
      g.base.copy(g.home);
      g.mat.uniforms.uCollect.value = 0;
      g.ct = 0;
      g.burst = false;
    }
    this.count = 0;
  }

  update(dt, t) {
    for (const g of this.gems) {
      if (g.state === 'idle') {
        animateGem(g, t, dt);
        g.spark += dt;
        while (g.spark > 0.06) {
          g.spark -= 0.06;
          this.sparkle(g.group.position);
        }
      } else if (g.state === 'collect') {
        this.animateCollect(g, dt, t);
      }
    }
  }

  sparkle(p) {
    const pos = p.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.7));
    const vel = new THREE.Vector3((Math.random() - 0.5) * 0.3, 0.1 + Math.random() * 0.25, (Math.random() - 0.5) * 0.3);
    this.particles.emit(pos, vel, 0.8, RUBY_SOFT);
  }

  // Point de destination : juste devant et en bas-gauche de la caméra (vers le HUD)
  targetPoint() {
    const cam = this.camera;
    const fwd = new THREE.Vector3();
    cam.getWorldDirection(fwd);
    const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
    return cam.position.clone().addScaledVector(fwd, 1.4).addScaledVector(right, -0.7).addScaledVector(up, -0.35);
  }

  animateCollect(g, dt, t) {
    g.ct += dt;
    g.mat.uniforms.uTime.value = t;
    const T1 = 0.35;
    const T2 = 1.5;
    if (g.ct < T1) {
      const k = easeOut(g.ct / T1);
      g.group.scale.setScalar(1 + 0.4 * k);
      g.group.position.y = g.base.y + 0.5 * k;
      g.mat.uniforms.uCollect.value = k;
      g.mesh.rotation.y += dt * 12;
      g.light.intensity = 1.2 + 4 * k;
      return;
    }
    if (!g.burst) {
      g.burst = true;
      g.p0.copy(g.group.position);
      burst(this.particles, g.group.position, 60);
    }
    const k = Math.min((g.ct - T1) / (T2 - T1), 1);
    const e = k * k * k;
    g.group.position.lerpVectors(g.p0, this.targetPoint(), e);
    g.group.scale.setScalar(1.4 * (1 - e) + 0.02);
    g.mesh.rotation.y += dt * 14;
    g.mat.uniforms.uCollect.value = 1 - e;
    g.halo.material.opacity = 0.6 * (1 - e);
    g.light.intensity = 5 * (1 - e);
    if (k >= 1) {
      g.state = 'done';
      g.group.visible = false;
    }
  }
}
